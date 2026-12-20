/**
 * Refresh familiarity priors from the Wikimedia Pageviews API.
 *
 *   npm run priors:fetch            # incremental, uses the cache
 *   npm run priors:fetch -- --force # ignore the cache and refetch everything
 *
 * No API key and no account are required; the endpoint is public. The
 * User-Agent is a generic tool identifier and carries no personal data.
 *
 * IMPORTANT, and the reason this writes a separate signal rather than
 * overwriting the curated prior: a Wikipedia pageview count is NOT a
 * probability that a player names that answer. It is a proxy for cultural
 * familiarity, and a biased one -- "Mercury" collects traffic from the planet
 * and the Roman god, "Tau" from the mathematical constant. The seed step
 * therefore BLENDS this signal with the hand-curated prior on a log scale and
 * records the result as priorSource = "blended"; it never substitutes one for
 * the other. Answers whose article cannot be resolved keep the curated value
 * and are reported at the end.
 */
import fs from 'node:fs';
import path from 'node:path';
import { QUESTION_BANK } from '../src/data/questions/index.js';

const OUT = path.join('src', 'data', 'priors.json');
const UA = process.env.WIKIMEDIA_USER_AGENT ?? 'qrillion-dataset-builder/0.1';
const FORCE = process.argv.includes('--force');

const CONCURRENCY = 4;
const RETRIES = 2;

interface Entry { views: number; fetchedAt: string; resolved: boolean }
type Cache = Record<string, Entry>;

const cache: Cache = (!FORCE && fs.existsSync(OUT))
  ? JSON.parse(fs.readFileSync(OUT, 'utf8'))
  : {};

/** Last 12 complete months, as the API's YYYYMMDD00 bounds. */
function window12(): [string, string] {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth(), 1));
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}0100`;
  return [fmt(start), fmt(end)];
}

const [FROM, TO] = window12();

async function fetchViews(title: string): Promise<Entry> {
  const article = encodeURIComponent(title.replace(/ /g, '_'));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/`
    + `en.wikipedia/all-access/all-agents/${article}/monthly/${FROM}/${TO}`;

  for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
      });
      if (res.status === 404) {
        return { views: 0, fetchedAt: new Date().toISOString(), resolved: false };
      }
      if (res.status === 429) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json() as { items?: Array<{ views: number }> };
      const items = body.items ?? [];
      if (items.length === 0) {
        return { views: 0, fetchedAt: new Date().toISOString(), resolved: false };
      }
      // Mean monthly views over the window, so one viral month cannot dominate.
      const total = items.reduce((n, it) => n + (it.views ?? 0), 0);
      return {
        views: Math.round(total / items.length),
        fetchedAt: new Date().toISOString(),
        resolved: true,
      };
    } catch (e) {
      if (attempt === RETRIES) {
        return { views: 0, fetchedAt: new Date().toISOString(), resolved: false };
      }
      await sleep(800 * (attempt + 1));
    }
  }
  return { views: 0, fetchedAt: new Date().toISOString(), resolved: false };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const titles = new Set<string>();
  for (const qn of QUESTION_BANK) {
    for (const ans of qn.answers) if (ans.wiki) titles.add(ans.wiki);
  }

  const todo = [...titles].filter((t) => FORCE || !(t in cache));
  console.log(`${titles.size} distinct article titles; ${todo.length} to fetch`);
  console.log(`window: ${FROM} .. ${TO}`);
  if (todo.length === 0) {
    console.log('nothing to do (use --force to refetch)');
    return;
  }

  let done = 0;
  let failed = 0;
  const queue = [...todo];

  async function worker() {
    for (;;) {
      const title = queue.shift();
      if (!title) return;
      const entry = await fetchViews(title);
      cache[title] = entry;
      done += 1;
      if (!entry.resolved) failed += 1;
      if (done % 25 === 0 || done === todo.length) {
        process.stdout.write(`\r  ${done}/${todo.length} fetched, ${failed} unresolved   `);
        fs.writeFileSync(OUT, JSON.stringify(cache, null, 0));
      }
      await sleep(60); // stay well inside the public rate limit
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  fs.writeFileSync(OUT, JSON.stringify(cache, null, 0));

  console.log('\n');
  const unresolved = Object.entries(cache).filter(([, v]) => !v.resolved).map(([k]) => k);
  const resolved = Object.values(cache).filter((v) => v.resolved);
  console.log(`resolved   : ${resolved.length}`);
  console.log(`unresolved : ${unresolved.length}  (these keep their curated prior)`);
  if (unresolved.length) {
    console.log('  ' + unresolved.slice(0, 40).join('\n  '));
    if (unresolved.length > 40) console.log(`  ... and ${unresolved.length - 40} more`);
  }
  const views = resolved.map((v) => v.views).sort((a, b) => a - b);
  if (views.length) {
    console.log(`\nmonthly views: min ${views[0]}  median ${views[Math.floor(views.length / 2)]}  max ${views[views.length - 1]}`);
  }
  console.log(`\nwritten to ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
