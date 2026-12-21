/**
 * Refresh familiarity priors from the Wikimedia Pageviews API.
 *
 *   npm run priors:fetch              # incremental, resumes from the cache
 *   npm run priors:fetch -- --force   # refetch everything
 *
 * No API key and no account are required; both endpoints are public. The
 * User-Agent is a generic tool identifier and carries no personal data.
 *
 * Two correctness rules this script exists to enforce:
 *
 *  1. A transient failure is NEVER cached as "this article does not exist".
 *     The first version of this script did exactly that: under rate limiting
 *     it recorded HTTP 429 as unresolved, so hundreds of real articles were
 *     permanently marked missing and silently fell back to the curated prior
 *     with no trace. Only a definitive 404 is cached as absent; 429 and 5xx
 *     are left out of the cache entirely so the next run retries them.
 *
 *  2. Redirects are resolved first. The Pageviews API does not follow
 *     redirects -- it reports zero for a redirect title -- so every title is
 *     canonicalised through the MediaWiki query API before any pageview
 *     request is made. That also collapses 1000+ lookups into ~22 batched
 *     calls.
 *
 * A pageview count is a proxy for cultural familiarity, not a probability
 * that a player names that answer, and a biased one: "Mercury" collects
 * traffic from the planet and the god alike. The seed step therefore BLENDS
 * this signal with the hand-curated prior and records priorSource="blended".
 * It never substitutes one for the other.
 */
import fs from 'node:fs';
import path from 'node:path';
import { QUESTION_BANK } from '../src/data/questions/index.js';

const OUT = path.join('src', 'data', 'priors.json');
const UA = process.env.WIKIMEDIA_USER_AGENT ?? 'qrillion-dataset-builder/0.1';
const FORCE = process.argv.includes('--force');

/** Serial by design. The public endpoints rate-limit aggressively. */
const DELAY_MS = 140;
const REDIRECT_BATCH = 50;
const MAX_BACKOFF_MS = 30_000;

type Status = 'ok' | 'absent';

interface Entry {
  /** Mean monthly views over the window. 0 when absent. */
  views: number;
  /** Title the pageviews were actually read from, after redirect resolution. */
  canonical: string;
  status: Status;
  fetchedAt: string;
  /** Kept for the seed step, which reads `resolved`. */
  resolved: boolean;
}

type Cache = Record<string, Entry>;

function loadCache(): Cache {
  if (FORCE || !fs.existsSync(OUT)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(OUT, 'utf8')) as Cache;
    // Drop entries written by the buggy version: anything unresolved with no
    // explicit status cannot be trusted to mean "absent".
    const clean: Cache = {};
    let dropped = 0;
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v === 'object' && (v.status === 'ok' || v.status === 'absent')) {
        clean[k] = v;
      } else {
        dropped += 1;
      }
    }
    if (dropped > 0) {
      console.log(`discarded ${dropped} cache entries from the earlier run `
        + '(they could not distinguish a missing article from a rate-limit failure)');
    }
    return clean;
  } catch {
    return {};
  }
}

const cache = loadCache();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Last 12 complete months as the API's YYYYMMDD00 bounds. */
function window12(): [string, string] {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth(), 1));
  const fmt = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}0100`;
  return [fmt(start), fmt(end)];
}
const [FROM, TO] = window12();

/**
 * One GET with backoff. Returns null for a transient failure, which the
 * caller must treat as "unknown", never as "absent".
 */
async function get(url: string): Promise<Response | null | 'absent'> {
  let backoff = 1000;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let res: Response;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    } catch {
      await sleep(backoff);
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      continue;
    }
    if (res.status === 404) return 'absent';
    if (res.ok) return res;
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000 : backoff;
      await sleep(Math.min(wait, MAX_BACKOFF_MS));
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      continue;
    }
    return null;
  }
  return null;
}

// ------------------------------------------------- step 1: resolve redirects

interface Resolution { canonical: string | null; missing: boolean }

async function resolveTitles(titles: string[]): Promise<Map<string, Resolution>> {
  const out = new Map<string, Resolution>();

  for (let i = 0; i < titles.length; i += REDIRECT_BATCH) {
    const batch = titles.slice(i, i + REDIRECT_BATCH);
    const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1'
      + `&titles=${encodeURIComponent(batch.join('|'))}`;

    const res = await get(url);
    if (res === 'absent' || res === null) {
      // Could not resolve this batch at all: leave them unknown so a later
      // run retries, rather than declaring them missing.
      process.stdout.write(`\r  resolving ${Math.min(i + batch.length, titles.length)}/${titles.length} (batch failed, will retry next run) `);
      await sleep(DELAY_MS * 4);
      continue;
    }

    const body = await res.json() as {
      query?: {
        normalized?: Array<{ from: string; to: string }>;
        redirects?: Array<{ from: string; to: string }>;
        pages?: Record<string, { title: string; missing?: string }>;
      };
    };

    // Chain: requested -> normalized -> redirect -> final page title.
    const step = new Map<string, string>();
    for (const n of body.query?.normalized ?? []) step.set(n.from, n.to);
    for (const r of body.query?.redirects ?? []) step.set(r.from, r.to);

    const pages = Object.values(body.query?.pages ?? {});
    const missingTitles = new Set(pages.filter((p) => p.missing !== undefined).map((p) => p.title));
    const presentTitles = new Set(pages.filter((p) => p.missing === undefined).map((p) => p.title));

    for (const requested of batch) {
      let t = requested;
      for (let hop = 0; hop < 5 && step.has(t); hop += 1) t = step.get(t)!;
      if (presentTitles.has(t)) out.set(requested, { canonical: t, missing: false });
      else if (missingTitles.has(t)) out.set(requested, { canonical: null, missing: true });
      // else: unknown, deliberately left out of the map
    }

    process.stdout.write(`\r  resolving ${Math.min(i + batch.length, titles.length)}/${titles.length}   `);
    await sleep(DELAY_MS * 2);
  }
  return out;
}

// ------------------------------------------------- step 2: pageviews

async function fetchViews(canonical: string): Promise<number | 'absent' | null> {
  const article = encodeURIComponent(canonical.replace(/ /g, '_'));
  const url = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/'
    + `en.wikipedia/all-access/all-agents/${article}/monthly/${FROM}/${TO}`;
  const res = await get(url);
  if (res === 'absent') return 'absent';
  if (res === null) return null;
  try {
    const body = await res.json() as { items?: Array<{ views: number }> };
    const items = body.items ?? [];
    if (items.length === 0) return 'absent';
    const total = items.reduce((n, it) => n + (it.views ?? 0), 0);
    return Math.round(total / items.length);
  } catch {
    return null;
  }
}

// ------------------------------------------------- main

async function main() {
  const titles = new Set<string>();
  for (const qn of QUESTION_BANK) for (const ans of qn.answers) if (ans.wiki) titles.add(ans.wiki);

  const all = [...titles];
  const todo = all.filter((t) => !(t in cache));

  console.log(`${all.length} distinct article titles; ${todo.length} still needed`);
  console.log(`window: ${FROM} .. ${TO}`);
  if (todo.length === 0) {
    console.log('cache is complete (use --force to refetch)');
    report();
    return;
  }

  console.log('\nstep 1/2  resolving redirects in batches');
  const resolved = await resolveTitles(todo);
  console.log(`\n  resolved ${resolved.size}/${todo.length}`);

  console.log('\nstep 2/2  fetching pageviews');
  let done = 0;
  let transient = 0;

  for (const title of todo) {
    const r = resolved.get(title);
    done += 1;

    if (!r) { transient += 1; continue; }           // unknown: retry next run
    if (r.missing || !r.canonical) {
      cache[title] = {
        views: 0, canonical: title, status: 'absent',
        fetchedAt: new Date().toISOString(), resolved: false,
      };
      continue;
    }

    const views = await fetchViews(r.canonical);
    if (views === null) { transient += 1; await sleep(DELAY_MS); continue; }

    cache[title] = views === 'absent'
      ? { views: 0, canonical: r.canonical, status: 'absent', fetchedAt: new Date().toISOString(), resolved: false }
      : { views, canonical: r.canonical, status: 'ok', fetchedAt: new Date().toISOString(), resolved: true };

    if (done % 25 === 0) {
      process.stdout.write(`\r  ${done}/${todo.length}  (${transient} deferred) `);
      fs.writeFileSync(OUT, JSON.stringify(cache, null, 0));
    }
    await sleep(DELAY_MS);
  }

  fs.writeFileSync(OUT, JSON.stringify(cache, null, 0));
  console.log(`\n  ${done}/${todo.length} processed, ${transient} deferred to the next run\n`);
  report();
}

function report() {
  const entries = Object.entries(cache);
  const ok = entries.filter(([, v]) => v.status === 'ok');
  const absent = entries.filter(([, v]) => v.status === 'absent');
  console.log(`cached with pageview data : ${ok.length}`);
  console.log(`confirmed absent (404)    : ${absent.length}  (these keep their curated prior)`);
  if (absent.length) {
    console.log('  ' + absent.slice(0, 25).map(([k]) => k).join('\n  '));
    if (absent.length > 25) console.log(`  ... and ${absent.length - 25} more`);
  }
  const views = ok.map(([, v]) => v.views).sort((a, b) => a - b);
  if (views.length) {
    console.log(`\nmean monthly views: min ${views[0]}  median ${views[Math.floor(views.length / 2)]}  max ${views[views.length - 1]}`);
  }
  console.log(`\nwritten to ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
