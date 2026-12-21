# QRILLION — known issues

Unresolved problems, with their workarounds where one exists. Nothing here is
hidden in a commit message or a code comment; if it is a real limitation, it
is on this page.

Last updated: 2026-12-21.

---

## Blocking production deployment

### 1. No deployment has ever been attempted

**Status:** unverified, not failed.

The application builds (`npx next build`, 24 routes) and runs
(`npx next start`, verified by 66 HTTP checks). It has never been deployed
anywhere. No hosting target is configured, no domain, no HTTPS termination,
no process supervision, no log aggregation and no uptime monitoring.

The brief forbids creating paid infrastructure without asking, so none was
created. **The claim "production ready" is not made.**

### 2. No production database has been provisioned or tested

Development runs on SQLite. The PostgreSQL adapter is wired and the schema
avoids every PostgreSQL-only Prisma type precisely so it can move, but
*no Postgres instance has ever been connected to*. The environment had
neither PostgreSQL installed nor a running Docker daemon.

**Before going live:** stand up Postgres, set `DATABASE_PROVIDER=postgresql`
and `DATABASE_URL`, run `npx prisma db push`, run `npm run seed`, then run
`npx tsx scripts/e2e-smoke.ts` against it. The smoke test refuses to clear
rate-limit counters on any non-local host, so run it against a staging
instance, never production.

### 3. No backup or restore procedure

Not designed, not written, not tested.

### 4. `AUTH_SECRET` rotation is undefined

The variable exists and is generated per environment. Nothing documents or
implements what happens to live sessions when it changes.

---

## Functional gaps

### 5. Multiplayer Arena polls rather than pushes

The Arena is built and tested, but its transport is a 1.5-second poll of
`/api/arena/state`, not a WebSocket. At a one-minute round this is
indistinguishable from a push and it degrades rather than disconnecting — but
it is one request per player per 1.5 seconds, and the poll is also what
advances the match.

Rooms everybody walked away from are swept: `sweepAbandoned()` writes off a
running match ten minutes past its deadline and deletes lobbies older than
two hours. It runs opportunistically, on the paths a player is already
waiting on a round trip for, so there is still no cron job — which does mean
a dead room lingers until *somebody* opens the Arena.

### 6. Tier depth — resolved

**Closed.** The bank is now level across every depth tier: 18, 21, 26, 25,
26, 25 and 25 questions at tiers 1 to 7, over 166 questions and 3,396
answers. No round of the daily run repeats sooner than any other, which was
the actual complaint behind this entry — round one used to recur about every
ten days while round five did not recur for a month.

Mean pool size is 20.5 answers. The shallow tiers were filled without
shortening their tails: a tier-1 prompt still offers twenty-odd answers
almost nobody picks, which is what makes an easy prompt worth playing.

### 7. Pageview priors: 248 answers still fall back to a curated prior

**Resolved as far as Wikimedia allows.** `src/data/priors.json` holds every
article title the bank referenced at the last fetch: 2,246 resolved to real
monthly pageview figures and 85 have no Wikipedia article at all. The last
seed blended **3,148 of 3,396** answers with pageview signal and left 248 on
their curated prior.

Most of that remainder is the newest tier-7 set, whose titles were added
after the fetch and are picked up by the next run. The rest are answers whose
wiki handle genuinely has no article. Every such answer still carries a
hand-set curated prior, and the seeder records `priorSource` as `curated` or
`blended` per answer, so the split is inspectable in the database. Scoring is
correct either way; the blended answers are simply better calibrated. The
cold-start distribution has not moved through any of this recalibration:
min 10, median 50, max 100, zero flat pools.

**If the bank grows:** `npm run priors:fetch` is resumable and additive. It
skips everything already cached and only a definitive 404 is cached as
absent, so new titles are picked up without refetching. Run it, then
`npm run seed`. Seeding preserves `realPicks` and `totalPlayers`, so this is
safe at any time.

### 8. `DailyChallenge` model is unused

Daily runs are derived deterministically from the date, so nothing needs to
be stored. The model is dead weight in the schema.

---

## Quality assurance not yet done

### 9. No browser-driven test

Every page returns 200 and contains its expected content, and the full API is
verified over real HTTP. But no automated test drives an actual browser, so
hydration errors, layout breakage at specific breakpoints, and interaction
bugs would not be caught by CI.

The responsive layout has been authored against standard breakpoints and
reviewed in markup, not observed in a rendering engine.

### 10. No screen-reader or automated accessibility audit

Structural work is in place: a skip link, visible focus outlines everywhere,
`prefers-reduced-motion` honoured, ARIA on meters and the round timer, the
timer announced coarsely rather than ten times a second, `aria-pressed` on
toggles, and `aria-current` on the active nav item.

**Colour contrast is now measured**, not merely intended: `npm run
a11y:contrast` checks 22 real pairings against the WCAG 2.1 AA floors and
passes. It caught a genuine failure on first run — `--color-ink-3`, which
carries every hint and eyebrow in the interface, read 4.13:1 on a panel
against a 4.5:1 requirement, and was lightened to `#727da2`.

Still outstanding: nothing has been driven with a screen reader, and no
automated tool (axe, Lighthouse) has been run against a live page.

### 11. No load testing

The rate limits (5 registrations / 15 min per IP, 40 submissions / 20 s per
player, 120 round serves / minute) are reasoned rather than measured. The
database-backed limiter adds a write per request on hot paths, which has not
been profiled.

---

## Smaller things

### 12. The rate limiter is a fixed window

Coarse by design — the limits exist to stop brute-forcing and answer
enumeration, not to shape traffic precisely. A determined attacker can send
two full windows' worth of traffic across a window boundary. A sliding
window would fix it.

### 13. The limiter fails open

If the `RateLimit` table is unreachable, `rateLimit()` returns `allowed`. A
limiter outage that takes the whole API down with it would be the worse
failure, but this is a deliberate trade and should be revisited if abuse
appears.

### 14. One ESLint rule is suppressed, in one place

`react-hooks/set-state-in-effect` is disabled on the session fetch in
`src/components/Session.tsx`. The rule cannot see that `refresh` only sets
state after an `await`. Every other instance of this rule was fixed
structurally rather than suppressed.

### 15. `next lint` is gone

Next 16 removes it. The project uses a flat `eslint.config.mjs` and
`npm run lint` calls the ESLint CLI directly. Noted because the Next
documentation still references the old command in places.

---

## Not issues, recorded to prevent re-litigation

- **`prisma db push --force-reset` was removed, not worked around.** Prisma 7
  refuses that flag for AI agents without explicit human consent. The test
  harness deletes its database file before pushing, so the destructive flag
  bought nothing.
- **55 question pools have fewer than 20 answers.** This is expected, not a
  defect. The scoring engine damps rarity in small pools by
  `sqrt(poolSize / 20)` precisely because of it. Pools below 9 answers carry
  a written justification, enforced by the dataset gate.
- **168 aliases are no-ops** — the normalizer already folds them. That is
  evidence the engine works, not redundancy to clean up.
