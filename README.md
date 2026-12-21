# QRILLION

**Think beyond the known.**
*Knowledge is common. Obscurity is an art.*

A scientific rarity game. You are asked open-ended questions with dozens of
correct answers — *name a carbon allotrope*, *name a quantum number that
labels a subatomic particle* — and the rarer your correct answer, the more it
is worth. Everyone can say *diamond*. Almost nobody says *cyclocarbon*.

- **Six fields:** chemistry, physics, quantum mechanics, mathematics,
  astronomy & cosmology, scientific curiosities.
- **166 questions, 3,396 accepted answers**, each with a one-or-two-sentence
  explanation and a citable source. Mean pool: 20.5 answers a question, and
  the depth tiers are level — 18/21/26/25/26/25/25 from tier 1 to tier 7 —
  so no round of the daily run repeats sooner than any other.
- Depth runs from “name a state of matter” to “name an exact solution of
  Einstein’s field equations” — written in the register of a JEE Advanced or
  graduate qualifier paper, but always as a one-liner.
- **Daily Deep Dive:** seven rounds, one per depth tier, the same seven
  prompts for every player in the world that day.
- **60 seconds a round, the first 40 free of any deduction.** Unlimited
  attempts. A wrong answer never subtracts points.
- **Multiplayer Arena:** up to eight players, one shared clock per round, so
  nobody's connection can lengthen a round for them.

---

## Running it

Requires Node 20 or newer. No API key, no external account and no paid
service is needed for anything in this repository.

```bash
npm install

cp .env.example .env          # then open it, see below
npm run db:push               # create the SQLite schema
npm run seed                  # load the question bank and achievements

npm run dev                   # http://localhost:3000
```

### Environment

`.env.example` lists every variable. Only one needs a value you must
generate:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Put that in `AUTH_SECRET`. The defaults for everything else work as they are.

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_PROVIDER` | `sqlite` | `sqlite` or `postgresql` |
| `DATABASE_URL` | `file:./prisma/qrillion.db` | |
| `AUTH_SECRET` | *(none — you must set it)* | 48 random bytes |
| `SESSION_DAYS` | `30` | |
| `APP_URL` | `http://localhost:3000` | |
| `WIKIMEDIA_USER_AGENT` | a generic tool identifier | Carries no personal data by design |

Never commit `.env`. It is in `.gitignore`.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, flat config |
| `npm test` | Full suite — 219 tests |
| `npm run data:index` | Regenerate [`QUESTION_BANK.md`](QUESTION_BANK.md), the topic-and-concept catalogue |
| `npm run db:push` | Apply the schema |
| `npm run seed` | Load the bank. Idempotent, and **preserves live submission counts** |
| `npm run data:verify` | The dataset gate: pool integrity, collisions, sources, coverage |
| `npm run a11y:contrast` | WCAG AA contrast audit of the palette, 22 real pairings |
| `npm run priors:fetch` | Refresh familiarity priors from Wikimedia. Resumable |

### The end-to-end gate

```bash
npm run build
npx next start -p 3100 &
npx tsx scripts/e2e-smoke.ts http://127.0.0.1:3100
```

66 checks over real HTTP: authentication, answer-set leakage, deadline
integrity, scoring, score stability, leaderboards, rate limiting. It refuses
to touch rate-limit counters on any host that is not this machine.

---

## How scoring works

Rarity is **not** raw live frequency — that would make the first player's
score meaningless and the hundredth player's score different for the same
answer. Instead each answer's frequency is smoothed:

```
effective = ((prior x 200) + realPicks) / (200 + totalPlayers)
```

The prior is a documented familiarity proxy (curated weights, blended with
Wikimedia pageview data where an article exists). At zero players the score
is entirely the prior; after a few hundred it is almost entirely real
behaviour, with no discontinuity in between.

Rarity is then `-ln(frequency)` stretched across that pool's own observed
range, so every prompt uses the full 10–100 point span. Pools under 20
answers are damped, because "rarest of six" is not "rarest of sixty".

**Difficulty and rarity are separate throughout.** Difficulty is a property
of the question (depth tier 1–7). Rarity is a property of the answer.

A **textbook trap** — correct, but the answer almost everyone gives — is
capped at 15 points, and is always scoped to one prompt. *Diamond* is a trap
when the question asks for a carbon allotrope and is not a trap anywhere
else.

A finished run keeps the score it was given. Later submissions by other
players change future scoring, never a score already awarded.

---

## How answers are matched

> Normalization may only remove **notation** — case, accents, hyphens, Greek
> glyphs, a plural "s", a leading "the". Never **meaning**.

`Schrödinger` → `schrodinger`, `α-particle` → `alpha particle`,
`Aluminium` ↔ `Aluminum`. But `Nitrite` is never `Nitrate`.

Matching runs exact canonical → exact alias → explicitly confirmed
suggestion → strict fuzzy. The fuzzy pass can only **suggest**, and the
suggestion must be confirmed by the player before it counts. Words of five
characters or fewer get no fuzzy tolerance at all, because at that length one
edit is the distance between *Radium* and *Radon*.

Around fifty groups of look-alikes that mean different things —
Proton/Photon, Alkane/Alkene/Alkyne, Muon/Gluon, Ferrous/Ferric — are
hard-vetoed from ever bridging, at any distance.

**The answer set never reaches the browser.** Not in a payload, not in an
autocomplete, not in a validation message. There is no autocomplete on the
answer field for exactly this reason.

---

## Project layout

```
prisma/schema.prisma      14 models, portable across SQLite and Postgres
src/data/reference/       elements, particles, SI units, named reactions
src/data/questions/       the question bank, derived from the reference data
src/lib/engine/           normalize · match · scoring
src/lib/                  auth · daily · game · progression · api
src/lib/arena.ts          multiplayer: one clock per room, server-advanced
src/app/api/              20 route handlers
src/app/                  16 screens
scripts/                  seed · verify-dataset · score-report · priors · e2e
tests/                    219 tests
```

---

## Status

Working and verified end to end: registration and sign-in, the Daily Deep
Dive, all seven rounds, the countdown, unlimited retries, alias and symbol
recognition, collision safety, rarity scoring, score accumulation, results,
both leaderboards, deterministic daily challenges, score sharing, the
Multiplayer Arena, the test suite and the production build.

**This is not claimed to be production ready.** Nothing has been deployed, no
PostgreSQL instance has ever been connected to, there is no backup story or
monitoring.

Read [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) before deploying anything, and
[`DEPLOYMENT.md`](DEPLOYMENT.md) for the procedure the code is written to
support — which marks, step by step, what has actually been verified and
what is still blocked for want of a PostgreSQL server.
[`PROJECT_PROGRESS.md`](PROJECT_PROGRESS.md) records every phase with the
commands that were run and what they actually said.
[`ARCHITECTURE.md`](ARCHITECTURE.md) explains why the system is shaped the
way it is.
