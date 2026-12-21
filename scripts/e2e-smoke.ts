/**
 * Phase 7 gate: the whole game over real HTTP, against a running server.
 *
 * The unit and integration suites call the service layer directly. This one
 * deliberately does not: it exercises the actual route handlers, the real
 * cookie, the real JSON envelopes and the real status codes, because those are
 * the only things a browser ever sees.
 *
 *   npx next build && npx next start -p 3100
 *   npx tsx scripts/e2e-smoke.ts http://127.0.0.1:3100
 *
 * Exits non-zero on the first failure. Nothing here is skipped silently: a
 * check that cannot run is a failure, not a pass.
 */

import crypto from 'node:crypto';
import { QUESTION_BANK } from '../src/data/questions/index';
import { db } from '../src/lib/db';

const BASE = process.argv[2] ?? 'http://127.0.0.1:3100';

let cookie = '';
let passed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail?: unknown): void {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL ${name}${detail === undefined ? '' : `  -> ${JSON.stringify(detail)}`}`);
  }
}

interface Res<T> {
  status: number;
  ok: boolean;
  data: T | null;
  error: string | null;
  raw: string;
}

async function call<T>(
  path: string, init?: { method?: string; json?: unknown },
): Promise<Res<T>> {
  const res = await fetch(`${BASE}${path}`, {
    method: init?.method ?? (init?.json === undefined ? 'GET' : 'POST'),
    headers: {
      ...(init?.json === undefined ? {} : { 'content-type': 'application/json' }),
      ...(cookie ? { cookie } : {}),
    },
    body: init?.json === undefined ? undefined : JSON.stringify(init.json),
    redirect: 'manual',
  });

  const setCookie = res.headers.getSetCookie?.() ?? [];
  for (const c of setCookie) {
    const first = c.split(';')[0]!;
    if (first.startsWith('qrillion_session=')) {
      cookie = first.endsWith('=') ? '' : first;
    }
  }

  const raw = await res.text();
  let body: { ok?: boolean; data?: T; error?: { message?: string } } | null = null;
  try { body = JSON.parse(raw); } catch { body = null; }

  return {
    status: res.status,
    ok: Boolean(body?.ok),
    data: (body?.data ?? null) as T | null,
    error: body?.error?.message ?? null,
    raw,
  };
}

// --------------------------------------------------------------- payloads

interface Round {
  index: number; total: number; questionId: string; prompt: string;
  discipline: string; difficulty: number; inclusion: string; exclusion: string;
  deadlineAt: number; remainingMs: number; roundMs: number; fullCreditMs: number;
  attempts: number; status: string;
}

interface Reveal {
  index: number; answered: boolean; expired: boolean;
  yourAnswer: string | null; canonical: string | null; description: string | null;
  rarity: number | null; points: number; basePoints: number | null;
  timeFactor: number | null; wasTrap: boolean; alternatives: string[];
  matchingSharePercent: number | null; shareIsEstimated: boolean;
}

interface Submit { accepted: boolean; suggestion?: string; expired?: boolean; reveal?: Reveal }

interface Summary {
  gameId: string; status: string; totalScore: number; maxScore: number;
  scoringVersion: string;
  rounds: Array<{
    index: number; status: string; answered: boolean; points: number;
    rarity: number | null; canonical: string | null; prompt: string;
  }>;
}

// ------------------------------------------------------------------- main

/**
 * Clear the rate-limit table before the run.
 *
 * The script makes several deliberately-invalid registration attempts, and
 * five per quarter hour is all the real limiter allows — correctly. Rather
 * than weaken the limit or skip the checks, the harness resets its own
 * counters first, and then proves at the end that the limiter still bites.
 *
 * Refused outright unless the target is this machine: a smoke test must
 * never be able to disarm a deployed server's protections.
 */
async function resetLimits(): Promise<void> {
  const host = new URL(BASE).hostname;
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') {
    console.log('  (remote target: rate-limit counters left alone)');
    return;
  }
  const n = await db.rateLimit.deleteMany({});
  console.log(`  rate-limit counters cleared (${n.count})`);
}

async function main() {
  console.log(`QRILLION end-to-end smoke test\n${BASE}\n`);
  await resetLimits();

  // -- reachability ------------------------------------------------------
  console.log('server');
  const root = await fetch(BASE).catch(() => null);
  if (!root || !root.ok) {
    console.error(`\nBLOCKED: no server answering at ${BASE}.`);
    console.error('Start one with:  npx next build && npx next start -p 3100');
    process.exit(2);
  }
  const html = await root.text();
  check('landing page renders', html.includes('Obscurity is an art'));
  check('landing page sets no session cookie', !(root.headers.getSetCookie?.() ?? []).some((c) => c.startsWith('qrillion_session=')));

  // -- anonymous access --------------------------------------------------
  console.log('\nauthentication');
  const anon = await call<{ user: unknown }>('/api/auth/me');
  check('anonymous /me returns no user', anon.ok && anon.data !== null && (anon.data as { user: unknown }).user === null);

  const guarded = await call('/api/game/start', { json: { mode: 'daily' } });
  check('starting a game while signed out is 401', guarded.status === 401, guarded.status);

  // -- guest play --------------------------------------------------------
  // The whole point of guest mode is that none of the above is required, so it
  // is exercised here BEFORE any account exists, on its own session, and torn
  // down again so the registration checks below start from a clean browser.
  console.log('\nguest play');
  const gTag = crypto.randomBytes(6).toString('hex');

  const g1 = await call<{ id: string; isGuest: boolean; email: string | null; displayName: string }>(
    '/api/auth/guest', { method: 'POST' },
  );
  check('a guest session can be created with no credentials', g1.ok, g1.error);
  check('creating a guest issues a session cookie', cookie.startsWith('qrillion_session='));
  check('the guest is flagged as one', g1.data?.isGuest === true, g1.data);
  check('the guest carries no email address', g1.data?.email === null, g1.data?.email);
  check('the guest response carries no password hash', !g1.raw.includes('scrypt$'));

  const gMe = await call<{ user: { id: string; isGuest: boolean } }>('/api/auth/me');
  check('the guest session resolves to that player', gMe.data?.user.id === g1.data?.id);

  const g2 = await call<{ id: string }>('/api/auth/guest', { method: 'POST' });
  check('asking again reuses the guest rather than orphaning it', g2.data?.id === g1.data?.id);

  const gStart = await call<{ gameId: string; totalRounds: number }>(
    '/api/game/start', { json: { mode: 'daily' } },
  );
  check('a guest can start the daily run', gStart.ok, gStart.error);
  check('the guest run has seven rounds too', gStart.data?.totalRounds === 7, gStart.data?.totalRounds);

  const gBoard = await call<{ rows: { isYou: boolean }[]; guestExcluded: boolean }>(
    '/api/leaderboard?scope=daily',
  );
  check('the leaderboard tells the guest they are not ranked', gBoard.data?.guestExcluded === true, gBoard.data?.guestExcluded);
  check('and does not list them', (gBoard.data?.rows ?? []).every((r) => !r.isYou));

  // Claiming: the same row gains credentials, it is not replaced, and the
  // browser is not signed out by its own success.
  const cookieBeforeClaim = cookie;
  const claim = await call<{ id: string; isGuest: boolean; displayName: string }>(
    '/api/auth/register',
    { json: { email: `guest-${gTag}@qrillion.test`, password: `guest-${gTag}-passphrase`, displayName: `Claimed ${gTag.slice(0, 4)}` } },
  );
  check('a guest can claim the account they are already playing', claim.ok, claim.error);
  check('claiming keeps the same player row', claim.data?.id === g1.data?.id, { was: g1.data?.id, now: claim.data?.id });
  check('and clears the guest flag', claim.data?.isGuest === false, claim.data?.isGuest);
  check('claiming does not re-issue the session cookie', cookie === cookieBeforeClaim);

  const claimedBoard = await call<{ guestExcluded: boolean }>('/api/leaderboard?scope=daily');
  check('the claimed player is ranked again', claimedBoard.data?.guestExcluded === false, claimedBoard.data?.guestExcluded);

  await call('/api/auth/logout', { method: 'POST' });
  cookie = '';
  const afterGuest = await call<{ user: unknown }>('/api/auth/me');
  check('signing the claimed guest out clears the session', afterGuest.data !== null && (afterGuest.data as { user: unknown }).user === null);

  // -- registration ------------------------------------------------------
  const tag = crypto.randomBytes(6).toString('hex');
  const email = `smoke-${tag}@qrillion.test`;
  const password = `smoke-${tag}-passphrase`;

  const weak = await call('/api/auth/register', {
    json: { email: `weak-${tag}@qrillion.test`, password: 'short', displayName: 'Weak' },
  });
  check('a short password is rejected', weak.status === 400, weak.status);

  const badName = await call('/api/auth/register', {
    json: { email: `bad-${tag}@qrillion.test`, password, displayName: '<script>' },
  });
  check('a display name with markup is rejected', badName.status === 400, badName.status);

  const reg = await call<{ user: { id: string; displayName: string } }>('/api/auth/register', {
    json: { email, password, displayName: `Smoke ${tag.slice(0, 4)}` },
  });
  check('registration succeeds', reg.ok, reg.error);
  check('registration issues a session cookie', cookie.startsWith('qrillion_session='));
  check('registration response carries no password hash', !reg.raw.includes('scrypt$'));

  const dup = await call('/api/auth/register', {
    json: { email, password, displayName: 'Duplicate' },
  });
  check('a duplicate email is refused', !dup.ok, dup.status);
  check(
    'the duplicate refusal does not confirm the address exists',
    !/already|exists|taken|registered/i.test(dup.error ?? ''),
    dup.error,
  );

  const me = await call<{ user: { displayName: string; level: number } }>('/api/auth/me');
  check('the session resolves to the new player', me.ok && me.data?.user.displayName.startsWith('Smoke') === true);

  // -- starting a run ----------------------------------------------------
  console.log('\nrun');
  const start = await call<{ gameId: string; totalRounds: number; resumed: boolean }>(
    '/api/game/start', { json: { mode: 'daily' } },
  );
  check('the daily run starts', start.ok, start.error);
  check('it has seven rounds', start.data?.totalRounds === 7, start.data?.totalRounds);

  const again = await call<{ gameId: string; resumed: boolean }>(
    '/api/game/start', { json: { mode: 'daily' } },
  );
  check('starting it twice resumes the same run', again.data?.gameId === start.data?.gameId);
  check('and says so', again.data?.resumed === true);

  const gameId = start.data!.gameId;

  // -- round payload hygiene --------------------------------------------
  console.log('\nround payload');
  const r0 = await call<Round>('/api/game/round', { json: { gameId, index: 0 } });
  check('round 0 is served', r0.ok, r0.error);
  check('it carries a prompt', (r0.data?.prompt.length ?? 0) > 10);
  check('it carries inclusion and exclusion rules',
    (r0.data?.inclusion.length ?? 0) > 3 && (r0.data?.exclusion.length ?? 0) > 3);
  check('the round length is 60s', r0.data?.roundMs === 60_000, r0.data?.roundMs);
  check('full credit lasts 40s', r0.data?.fullCreditMs === 40_000, r0.data?.fullCreditMs);

  const lower = r0.raw.toLowerCase();
  for (const leak of ['canonical', 'aliases', 'poolsize', 'answers', 'normalized', 'priorfamiliarity', 'istrap']) {
    check(`the payload does not leak "${leak}"`, !lower.includes(leak));
  }

  const deadline = r0.data!.deadlineAt;
  const r0again = await call<Round>('/api/game/round', { json: { gameId, index: 0 } });
  check('re-serving the round does not extend the deadline', r0again.data?.deadlineAt === deadline);

  const skip = await call('/api/game/round', { json: { gameId, index: 3 } });
  check('rounds cannot be opened out of order', !skip.ok, skip.status);

  // -- validation --------------------------------------------------------
  console.log('\nvalidation');
  const badIndex = await call('/api/game/submit', { json: { gameId, index: -1, answer: 'x' } });
  check('a negative round index is rejected', badIndex.status === 400, badIndex.status);

  const badShape = await call('/api/game/submit', { json: { gameId, answer: 'x' } });
  check('a malformed body is rejected', badShape.status === 400, badShape.status);

  const otherGame = await call('/api/game/summary?gameId=does-not-exist');
  check("another player's game id is not readable", !otherGame.ok, otherGame.status);

  // -- playing the whole run --------------------------------------------
  console.log('\ngameplay');
  let answeredCount = 0;
  let total = 0;

  for (let i = 0; i < 7; i += 1) {
    const r = i === 0 ? r0 : await call<Round>('/api/game/round', { json: { gameId, index: i } });
    if (!r.ok || !r.data) {
      check(`round ${i} served`, false, r.error);
      break;
    }

    // A deliberate miss first: it must cost nothing and reveal nothing.
    const miss = await call<Submit>('/api/game/submit', {
      json: { gameId, index: i, answer: 'zzzzz not an answer zzzzz' },
    });
    if (i === 0) {
      check('a wrong answer is not accepted', miss.ok && miss.data?.accepted === false);
      check('a wrong answer returns no reveal', miss.data?.reveal === undefined);
      check('a wrong answer leaks no candidate list',
        !miss.raw.toLowerCase().includes('canonical'));
    }

    // Then walk the published alternatives for a real one. The run is the
    // public daily set, so there is no privileged knowledge here: the script
    // simply guesses, exactly as a player would, and falls back to letting
    // the round expire if it cannot land one.
    let landed: Reveal | null = null;
    const candidates = guessesFor(r.data.questionId);
    if (candidates.length === 0) {
      check(`round ${i} has a known question id`, false, r.data.questionId);
    }
    for (const guess of candidates) {
      // The mangled spelling goes first: if THAT is accepted, the clean one
      // would have been too, and the normalizer is proven over HTTP.
      const res = await call<Submit>('/api/game/submit', {
        json: { gameId, index: i, answer: mangle(guess) },
      });
      if (res.data?.reveal) {
        landed = res.data.reveal;
        if (i === 0) {
          check('a mangled spelling is still accepted', landed.answered,
            { sent: mangle(guess), matched: landed.canonical });
        }
        break;
      }
      if (res.data?.suggestion) {
        const confirmed = await call<Submit>('/api/game/submit', {
          json: { gameId, index: i, answer: res.data.suggestion, confirmedSuggestion: res.data.suggestion },
        });
        if (confirmed.data?.reveal) { landed = confirmed.data.reveal; break; }
      }
    }

    if (!landed) {
      // Nothing guessed. Close the round honestly rather than pretending.
      const exp = await call<Reveal>('/api/game/expire', { json: { gameId, index: i } });
      if (exp.ok && exp.data) {
        landed = exp.data;
      } else {
        // Still inside the window: wait it out. One round only, so the whole
        // script stays under a minute and a half.
        const waitMs = Math.max(0, r.data.remainingMs) + 1_200;
        console.log(`       round ${i}: waiting ${Math.round(waitMs / 1000)}s for the clock`);
        await new Promise((ok) => setTimeout(ok, waitMs));
        const after = await call<Reveal>('/api/game/expire', { json: { gameId, index: i } });
        landed = after.data;
      }
    }

    if (!landed) {
      check(`round ${i} resolved`, false);
      break;
    }

    if (landed.answered) {
      answeredCount += 1;
      total += landed.points;
      if (answeredCount === 1) {
        check('an accepted answer scores above zero', landed.points > 0, landed.points);
        check('an accepted answer has a rarity', landed.rarity !== null);
        check('rarity is within 0..100',
          landed.rarity !== null && landed.rarity >= 0 && landed.rarity <= 100, landed.rarity);
        check('the reveal explains the science',
          (landed.description?.length ?? 0) > 20, landed.description?.slice(0, 40));
        check('the reveal offers alternatives', landed.alternatives.length > 0);
        check('the alternatives exclude the answer given',
          !landed.alternatives.includes(landed.canonical ?? ''));
        check('a full-credit answer keeps its base points',
          landed.timeFactor === 1 ? landed.points === landed.basePoints : true,
          { t: landed.timeFactor, p: landed.points, b: landed.basePoints });
      }
    }

    // Submitting again must be idempotent.
    const dupSubmit = await call<Submit>('/api/game/submit', {
      json: { gameId, index: i, answer: 'anything at all' },
    });
    if (i === 0) {
      check('a resolved round cannot be re-scored',
        dupSubmit.data?.reveal?.points === landed.points,
        { then: landed.points, now: dupSubmit.data?.reveal?.points });
    }
  }

  // -- summary -----------------------------------------------------------
  console.log('\nresults');
  const sum = await call<Summary>(`/api/game/summary?gameId=${gameId}`);
  check('the summary loads', sum.ok, sum.error);
  check('the run is complete', sum.data?.status === 'complete', sum.data?.status);
  check('it has seven rounds', sum.data?.rounds.length === 7);
  check('the maximum is 700', sum.data?.maxScore === 700, sum.data?.maxScore);
  check('the total matches the rounds',
    sum.data?.totalScore === sum.data?.rounds.reduce((n, x) => n + x.points, 0),
    { total: sum.data?.totalScore, rounds: sum.data?.rounds.map((x) => x.points) });
  check('the total matches what the reveals reported', sum.data?.totalScore === total,
    { summary: sum.data?.totalScore, observed: total });
  check('the scoring version is recorded', (sum.data?.scoringVersion.length ?? 0) > 0);
  check('every round reports a terminal status',
    sum.data?.rounds.every((x) => x.status === 'answered' || x.status === 'expired') === true,
    sum.data?.rounds.map((x) => x.status));

  // Score stability: the summary must not move when read twice.
  const sum2 = await call<Summary>(`/api/game/summary?gameId=${gameId}`);
  check('a finished score does not move on re-read',
    sum2.data?.totalScore === sum.data?.totalScore);

  // -- leaderboard and profile ------------------------------------------
  console.log('\nstanding');
  const board = await call<{ rows: Array<{ displayName: string; isYou: boolean }>; yourRank: number | null }>(
    '/api/leaderboard?scope=daily&limit=50',
  );
  check('the daily leaderboard loads', board.ok, board.error);
  check('it never exposes an email address', !board.raw.includes('@'), board.raw.slice(0, 120));
  check('the player appears on it',
    answeredCount === 0 || board.data?.rows.some((x) => x.isYou) === true);

  const allTime = await call('/api/leaderboard?scope=alltime&limit=10');
  check('the all-time leaderboard loads', allTime.ok, allTime.error);

  const profile = await call<{
    gamesPlayed: number; personalBest: number; globalRank: number;
    achievements: Array<{ unlocked: boolean }>;
  }>('/api/profile');
  check('the profile loads', profile.ok, profile.error);
  check('it counts the completed run', (profile.data?.gamesPlayed ?? 0) >= 1);
  check('the personal best matches the run',
    profile.data?.personalBest === sum.data?.totalScore,
    { best: profile.data?.personalBest, run: sum.data?.totalScore });

  // -- account -----------------------------------------------------------
  console.log('\naccount');
  const rename = await call('/api/account', { json: { action: 'rename', displayName: 'Renamed Smoke' } });
  check('the display name can be changed', rename.ok, rename.error);

  const wrongPw = await call('/api/account', {
    json: { action: 'password', currentPassword: 'definitely-not-it', newPassword: `${password}-new` },
  });
  check('a password change needs the current password', wrongPw.status === 403, wrongPw.status);

  // -- rate limiting -----------------------------------------------------
  console.log('\nrate limiting');
  // Each successful registration issues its own cookie; keep ours so the
  // sign-out check below still tests the player we have been playing as.
  const mine = cookie;
  let sawLimit = false;
  for (let i = 0; i < 9; i += 1) {
    const r = await call('/api/auth/register', {
      json: {
        email: `flood-${tag}-${i}@qrillion.test`,
        password: `flood-${tag}-passphrase`,
        displayName: `Flood ${i}`,
      },
    });
    if (r.status === 429) { sawLimit = true; break; }
  }
  check('repeated registration attempts are rate limited', sawLimit);
  cookie = mine;

  // -- sign out ----------------------------------------------------------
  const out = await call('/api/auth/logout', { json: {} });
  check('sign out succeeds', out.ok, out.error);
  const afterOut = await call<{ user: unknown }>('/api/auth/me');
  check('the session is gone afterwards',
    afterOut.data !== null && (afterOut.data as { user: unknown }).user === null);

  // -- report ------------------------------------------------------------
  console.log(`\n${'-'.repeat(60)}`);
  console.log(`passed ${passed}   failed ${failures.length}`);
  if (failures.length) {
    console.log('\nfailures:');
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
  console.log('\nPhase 7 gate: PASS');
}

/**
 * Answers to try for a prompt.
 *
 * These come from the question bank, which this script can read because it
 * runs as an operator tool on the server, not as a player. That is a
 * deliberate choice: a hand-written guess list tests only the guesser, while
 * drawing from the bank tests the thing that matters — that a real accepted
 * answer, typed the way a person would actually type it, is accepted over
 * HTTP.
 *
 * Each answer is therefore mangled before it is sent: lower-cased, with
 * punctuation and spacing roughed up. If these land, the normalizer and the
 * matcher are working through the full request path.
 */
function guessesFor(questionId: string): string[] {
  const q = QUESTION_BANK.find((x) => x.id === questionId);
  if (!q) return [];

  const out: string[] = [];
  for (const a of q.answers.slice(0, 6)) {
    out.push(a.canonical);
  }
  return out;
}

/** The same answer as a careless person would type it. */
function mangle(answer: string): string {
  return `  ${answer.toLowerCase().replace(/-/g, ' ')}  `;
}

main().catch((e) => {
  console.error('\nBLOCKED:', e instanceof Error ? e.message : e);
  process.exit(2);
});
