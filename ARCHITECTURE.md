# QRILLION — architecture

Why the system is shaped the way it is. Decisions are recorded with the
reasoning behind them, including the ones that went against the brief's
suggested stack, so a future maintainer can tell a deliberate choice from an
accident.

---

## 1. The single rule everything serves

> The rarer your scientifically correct answer, the more points you earn.

Two consequences drive almost every other decision:

- **Difficulty and rarity must never be confused.** Difficulty is a property
  of the *question* (depth tier 1–7, set by the author). Rarity is a property
  of the *answer* (how few people name it). They are stored in different
  fields, computed by different code, and displayed separately.
- **The answer set is the game.** If a player can see the pool, there is no
  game. The pool therefore never leaves the server — not in a payload, not in
  an autocomplete, not in a validation message, not in an error.

---

## 2. Stack

| Layer | Choice | Reasoning |
| --- | --- | --- |
| Framework | Next.js 15, App Router | One deployable, one type system, and route handlers that share the engine code with the test suite with no duplication. |
| Language | TypeScript, `strict` | The scoring engine has a dozen numeric concepts that must not be mixed up. Types are the cheapest way to stop that. |
| Styling | Tailwind 4 | Design tokens live in `@theme` in one file; a component cannot invent a colour without it being obvious in review. |
| Motion | Framer Motion | Declarative, and it honours `prefers-reduced-motion` without per-component work. |
| ORM | Prisma 7.10.1, pinned | Driver adapters make SQLite-in-development and Postgres-in-production the same code path. |
| Database | SQLite (dev), PostgreSQL (prod) | See below. |
| Auth | Self-hosted, Node `crypto` | See below. |

### Prisma 7 specifically, and pinned

`npm install prisma` at build time resolved to `8.0.0-rc.45`, published under
the `latest` tag, which removed `prisma validate` outright. Both `prisma` and
`@prisma/client` are pinned to the exact version `7.10.1`. A range would let
a release candidate back in.

Prisma 7 also moves connection configuration out of `schema.prisma` and into
`prisma.config.ts` plus a runtime adapter. The adapter belongs in the
`PrismaClient` constructor; the config file carries only the schema path,
migrations path and datasource URL.

### SQLite in development, PostgreSQL in production

The brief suggested PostgreSQL. The build environment had no PostgreSQL and
no running Docker daemon, and the brief also says to ask before creating
paid infrastructure. Rather than block, the schema is written to be portable
and the adapter is selected at runtime from `DATABASE_PROVIDER`.

Portability costs something specific, and it is worth naming: **no
PostgreSQL-only Prisma types.** No `enum`, no `Json` columns, no scalar
lists. Structured values are stored as JSON text in `String` columns and
parsed at the boundary. That is a real trade — the database cannot validate
those shapes — accepted so that one schema, one migration history and one
test suite serve both targets.

### Self-hosted authentication instead of Supabase Auth

Supabase Auth needs the owner's account and project credentials, which the
brief forbids assuming. More importantly, the whole stack should be runnable
and verifiable from a clean checkout with no external account.

What is implemented, in `src/lib/auth.ts`:

- scrypt (N=16384, r=8, p=1, 64-byte key) with a per-user random salt
- opaque 32-byte session tokens; **only their SHA-256 is stored**, so a
  database leak does not hand over live sessions
- httpOnly, SameSite=Lax cookies, Secure in production
- `crypto.timingSafeEqual` wherever a secret is compared
- a dummy verification on the login path when the user does not exist, so
  response timing does not reveal whether an account is there

---

## 3. Server authority

Three things the client is never trusted with, enforced in `src/lib/game.ts`:

1. **When a round started.** `servedAt` and `deadlineAt` are written on the
   first serve and never extended. Re-requesting a round — a refresh, a
   reconnect, a second tab — returns the *original* deadline. Reloading
   cannot buy time.
2. **Whether an answer is correct.** The pool is loaded inside the request,
   matched against, and discarded. `PublicRound` deliberately omits even the
   pool *size*, because that narrows the search.
3. **What a round is worth.** Scores are computed server-side and frozen into
   `snapshotJson` on the round.

Rounds must also be played in order, otherwise a client could open all seven
at once and start every clock in parallel.

`POST /api/game/round`, not `GET`, because serving a round has a side effect:
it starts the clock. A `GET` would be cacheable and could be retried by an
intermediary.

---

## 4. Rarity scoring

### Why not live frequency

With live frequency alone, the first player to answer a prompt sees a
meaningless score, and the hundredth sees a different score for the same
answer. Both are unacceptable.

### Bayesian smoothing

```
effective = ((prior x N) + realPicks) / (N + totalPlayers)        N = 200
```

The prior is a documented familiarity proxy; `N` is a virtual sample size
that decays as real data arrives. At zero players the score is entirely the
prior. By a few hundred players it is almost entirely real behaviour. The
transition is continuous, so nobody ever sees a discontinuity.

`N = 200` is configurable in `SCORING`. It is set so that real data dominates
within roughly one day of meaningful traffic on a prompt.

### Priors are familiarity proxies, not answer probabilities

Wikipedia pageviews measure *article interest*, not *how likely somebody is
to name this when asked*. They are used as one signal, blended geometrically
with a curated weight:

```
prior = curated^(1-w) * log10(views + 1)^w          w = 0.45
```

and then normalised **within the question's own pool**. The log compresses
the enormous dynamic range of pageviews; the curated term keeps a famous
article from flattening a pool. Each answer records whether its prior is
`curated` or `blended`.

### Rarity from frequency

Rarity is `-ln(frequency)`, stretched across the range actually observed in
that pool. Using the pool's own range rather than an absolute scale means
every prompt uses the full 10–100 point span, so no prompt is quietly worth
less than another.

Pools below 20 answers are damped by `sqrt(poolSize / 20)`. In a six-answer
pool, "rarest" cannot mean what it means in a sixty-answer pool, and the
score should not pretend otherwise.

### Textbook traps

A trap is **per prompt**, never global. Diamond is a trap when the question
asks for a carbon allotrope; it is not a trap in a question about hardness
scales. Traps are capped at 15 points. No prompt may be mostly traps — the
dataset gate rejects that, because it makes a prompt unscorable.

### Score stability

A completed round keeps the snapshot it was scored with, including the
scoring engine version. Later submissions by other players change the
counters that shape *future* scoring, never a score already given. The
integration suite asserts this under a simulated 500-player surge.

---

## 5. Normalization and matching

### The rule

> Normalization may only remove **notation** — case, accents, hyphens, Greek
> glyphs, a plural "s", a leading "the". It may never remove **meaning**.

So `Schrödinger` → `schrodinger` and `α-particle` → `alpha particle` are
fine. `Nitrite` → `nitrate` would be a catastrophe, and nothing in the
pipeline can produce it.

Spelling variants (Aluminium/Aluminum, Caesium/Cesium, Sulphur/Sulfur) are
applied as **whole-word substitutions only**, never as substring replacement,
which is how a naive implementation turns Fluorene into Fluorine.

A `NO_DEPLURALIZE` set protects words that merely end in "s" — gas, lens,
mass, Higgs.

### Matching order

1. exact canonical
2. exact alias
3. an explicitly confirmed suggestion
4. strict fuzzy — which can only **suggest**, never accept

Step 3 is honoured only if the confirmed string is within edit tolerance of
what was actually typed. Without that check, a client could post
`confirmedSuggestion` for any answer it liked and skip the matcher entirely.

Fuzzy tolerance by length: 0 for words of 5 characters or fewer, 1 up to 9,
2 beyond. **Short words get no tolerance at all**, because at five characters
one edit is the distance between Radium and Radon.

`EXCLUSIVE_GROUPS` holds roughly fifty sets of look-alikes that mean
different things — Proton/Photon, Alkane/Alkene/Alkyne, Muon/Gluon,
Ferrous/Ferric — and hard-vetoes any fuzzy bridge between members, at any
distance. An ambiguity veto suppresses the suggestion entirely when two
candidates tie, because a coin-flip correction is worse than none.

`toPublic()` strips a match result down to `{ accepted }` plus an optional
`{ suggestion }`. Nothing else crosses the wire.

---

## 6. Deterministic daily runs

Every player on earth gets the same seven prompts, with nothing stored in
advance and no reliance on wall-clock ordering.

```
dayKey  = UTC YYYY-MM-DD          (UTC so it rolls over simultaneously)
seed    = SHA-256(`qrillion:daily:${dayKey}`) first 32 bits
rng     = mulberry32(seed)
```

mulberry32 over a hash seed, rather than `Math.random`, because it is
seedable and therefore reproducible. The tier sequence 1→7 is fixed — the
descent is the format — and only the choice within each tier is random, with
disciplines spread across the run.

A `@@unique([userId, mode, dayKey])` constraint on `Game` guarantees one
daily run per player per day at the database level, not merely in
application logic. Starting it again returns the run in progress.

---

## 7. API conventions

Every route answers `{ ok: true, data }` or
`{ ok: false, error: { message, code } }`, which lets one client wrapper
turn the whole surface into "resolves with data, or throws an error whose
message is already safe to show a player".

`serverError()` whitelists the handful of expected, user-caused messages
("round not found", "finish the previous round first") and returns a flat
"Something went wrong." for everything else, logging the real error
server-side. An internal message on a player's screen helps nobody and tells
an attacker something.

Rate limiting is **database-backed**, not in-memory, because Next.js route
handlers can run in more than one process and an in-memory counter would then
protect nothing. A limiter outage fails open — a protection that takes the
whole API down with it is worse than the attack.

Registration answers a deliberately generic "That email address cannot be
used." Saying "already registered" turns the form into an account oracle.

---

## 8. Front-end structure

- `src/lib/client.ts` — the only place the browser talks to the API, plus
  plain mirrors of the server payload types. Mirrors rather than imports, so
  nothing server-only can be pulled into a client bundle.
- `src/components/Session.tsx` — `/api/auth/me`, resolved once per page load.
  This is a *cache*, not a source of truth; every route re-checks the cookie,
  so a forged value in the browser buys access to nothing.
- `src/components/ui.tsx` — one button with four tones, one panel, one field,
  one meter. A component that exists once cannot drift.

### The clock

`Countdown` is driven from the server's `remainingMs` measured against a
local monotonic delta — never the client's wall clock against the server's
deadline. A machine running ten minutes fast should still get a full round.
The component is cosmetic: it calls `onExpire` so the page can *ask* the
server to close the round, and the server refuses if time actually remains.

### Motion

The particle field scales its count to viewport area, caps at 220, stops on
`visibilitychange`, and does not run at all under `prefers-reduced-motion`.
A canvas animating in a background tab is a battery bug.

---

## 9. Data sources

Every scientific claim traces to a public, citable source: IUPAC and the
Gold Book, the Royal Society of Chemistry, the Particle Data Group, BIPM and
CODATA, the Nobel Prize database, the NASA Exoplanet Archive, the Messier
catalogue, OEIS, MathWorld, and the Clay Mathematics Institute.

Pageview priors come from the Wikimedia Pageviews REST API, with titles first
resolved through the MediaWiki redirect API, since Pageviews does not follow
redirects. Both are public and need no credentials. No API key is required
anywhere in this project.

The fetcher caches **only a definitive 404** as "absent". A 429 or a 5xx is
left out of the cache entirely so the next run retries it. The first version
cached transient failures as absences, which silently and permanently marked
real articles as non-existent — the kind of bug that produces a plausible
wrong answer rather than an error.

---

## 10. What is deliberately not here

- **An LLM in the request path.** Scoring must be deterministic and
  explicable. Language models were not used to generate scientific claims.
- **Client-side validation as a gate.** Form hints mirror the server's zod
  schemas as a courtesy; the server validates again and is the only authority.
- **Autocomplete on the answer field.** It would leak the pool, which is the
  one thing the game cannot survive.
- **Multiplayer.** The `Match` and `MatchPlayer` models exist; nothing uses
  them. Fair real-time play needs server-side timing and sync that has not
  been built, and shipping a half-fair version would be worse than none.
