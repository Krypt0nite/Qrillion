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

### 7. Pageview priors: 107 answers still fall back to a curated prior

**Resolved as far as Wikimedia allows.** `src/data/priors.json` holds every
article title the bank references: 2,380 resolved to real monthly pageview
figures and 93 have no Wikipedia article at all, so there is nothing left to
fetch. The last seed blended **3,289 of 3,396** answers with pageview signal
and left 107 on their curated prior.

That remainder is not a fetch failure. It is answers whose wiki handle
genuinely has no article, plus a few the seeder declined to blend. Every such
answer still carries a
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

### Cloudflare port: audit findings from the OpenNext toolchain

`npm audit` reports **9 vulnerabilities (5 moderate, 4 high)**, all of them on
one path introduced by the Cloudflare port:

```
terser  <-  @node-minify/terser  <-  @opennextjs/aws  <-  @opennextjs/cloudflare
```

There were none before this port. They are not fixable from here: the chain is
pinned by `@opennextjs/aws`, and `npm audit fix --force` would downgrade
`@opennextjs/cloudflare` below the version that makes the Prisma D1 client work
at all.

**Scope, stated precisely:** terser is a minifier that runs at build time. It
does not execute in the deployed Worker and is not in any request path. A
compromise there would be a compromise of the build machine, not of a player's
session. That is a real risk and a smaller one than the bare count suggests.

`@opennextjs/cloudflare` is a runtime dependency rather than a dev one because
`src/lib/db.ts` imports `getCloudflareContext` from it. The heavy
`@opennextjs/aws` subtree underneath it is build-only.

**Workaround:** none needed for the deployed Worker. Watch for an
`@opennextjs/aws` release that moves off the vulnerable terser range.

### Cloudflare port: OpenNext is not fully supported on Windows

The build prints `OpenNext is not fully compatible with Windows` and then
`EINVAL: invalid argument, copyfile ... [externals]_node:buffer_...`, because
NTFS forbids a colon in a filename. The Worker it produced still passed all 66
end-to-end checks, so the file it failed to copy was not load-bearing in this
configuration.

That is an observation about one build, not a guarantee. **Build releases on
Linux or WSL**, where the step does not arise. See `DEPLOYMENT.md`.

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

### 16. Five question pairs duplicate each other

`tests/dedup.test.ts` compares every pair of questions in the bank by prompt
wording and by symmetric answer-pool overlap (Jaccard). It found five genuine
duplicates, all of which predate the test:

| pair | prompt | pool Jaccard |
|---|---|---|
| `phys.dimensionless-number` / `exam.cur.dimensionless-number` | 0.40 | **0.91** |
| `phys.si-derived` / `found.si-unit-person` | 0.18 | 0.68 |
| `phys.decay-mode` / `exam.phys.radiation-decay` | 0.67 | 0.45 |
| `astro.transient-event` / `exam.astro.transient` | **1.00** | 0.41 |
| `qm.entanglement-concept` / `exam.qm.information` | 0.56 | 0.37 |

A sixth, `exam.astro.observatory` / `astro.telescope-observatory`, asks the same
thing at tiers 4 and 7 and sits just under the pool threshold.

Why it matters: a player can meet both halves of a pair in one week and be
scored on two different rarity scales for the same knowledge, because priors and
`realPicks` are per question.

Why it is not fixed here: resolving it means retiring or rewriting one prompt
from each pair, which changes ids that live scheduling and player history point
at. It needs its own migration, not a side effect of adding questions.

Each pair is exempted **by name, with its reason**, in `tests/dedup.test.ts`, so
the gate still fails on any NEW duplication. Four further pairs are exempted as
genuine subset or intrinsic-overlap relations (every synthetic element also
lacks a stable isotope); those are not defects and are listed below.

---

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
- **Subset questions are not duplicates.** `chem.element-actinide` shares 100
  percent of its pool with `chem.element-any`, because every actinide is an
  element. Containment is by design: the broader prompt says it is broader, and
  each question carries its own priors and its own submission counts. The dedup
  gate therefore scores pairs symmetrically, so containment scores low.
- **168 aliases are no-ops** — the normalizer already folds them. That is
  evidence the engine works, not redundancy to clean up.
