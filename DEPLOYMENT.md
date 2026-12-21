# Deploying QRILLION

**Nothing in this document has been executed.** No instance of this
application has ever been deployed, and no PostgreSQL server has ever been
connected to it. What follows is the procedure the code is written to
support, with each step marked for whether it has actually been verified.

Read [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) first.

---

## What is verified, and what is not

| Step | State |
| --- | --- |
| Production build (`npm run build`) | **Verified.** Succeeds, 34 routes. |
| SQLite schema push and seed | **Verified.** 14 tables, 166 questions, 3,396 answers. |
| Full suite against a real database | **Verified.** 219 tests, SQLite. |
| End-to-end gate over real HTTP | **Verified.** 66 checks against `next start`. |
| Schema accepted by the PostgreSQL provider | **Verified statically.** `prisma validate` with `provider = "postgresql"` reports the schema valid. That is a parser check, not a migration. |
| `prisma db push` against a live PostgreSQL server | **BLOCKED.** No PostgreSQL available in the build environment, and the Docker daemon is not running. Never attempted. |
| The `@prisma/adapter-pg` runtime path | **BLOCKED.** Imported and type-checked, never executed against a server. |
| Anything behind HTTPS, a proxy, or a real domain | **BLOCKED.** Never attempted. |
| Backups, monitoring, log aggregation | **Not built.** |
| Load testing | **Not done.** |

Treat every BLOCKED row as work remaining, not as a formality. The first
real deployment is also the first test of those paths.

---

## 1. Choose the database

The schema is deliberately portable: no PostgreSQL-only Prisma types, no
`enum`, no `Json` column, no scalar lists. Structured values are stored as
JSON text in `String` columns and parsed in the service layer. That is why
the same `schema.prisma` validates under both providers.

For production, PostgreSQL. SQLite is for development and for the test
harness; it has no story for concurrent writers under real load, and the
Arena writes on every poll.

To switch:

1. Set `provider = "postgresql"` in `prisma/schema.prisma`.
2. Set `DATABASE_PROVIDER=postgres` and a `DATABASE_URL` pointing at the
   server. `src/lib/db.ts` selects `@prisma/adapter-pg` from that variable at
   runtime; both adapters are imported statically, so there is no conditional
   `require` to break under a bundler.
3. `npm run db:generate`, then `npm run db:push`.

**Prefer a migration to `db push` for anything holding real data.** `db push`
is a development convenience: it reconciles the database to the schema and
will happily drop a column to do it. This repository has no migration history
yet, so the first production deployment should start one with
`prisma migrate dev --name init` against a scratch database and commit the
result.

## 2. Secrets

Generate a fresh `AUTH_SECRET` for each environment:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Set it through the host's environment or secret manager. Never commit it, and
never place it in a source file. `.env` is in `.gitignore`; keep it there.

Rotating `AUTH_SECRET` invalidates nothing on its own, because session tokens
are random and stored as SHA-256 rather than signed. To force everyone out,
clear the `Session` table.

`WIKIMEDIA_USER_AGENT` is a courtesy identifier sent to Wikimedia by the
dataset scripts only. It is deliberately generic and carries no personal
information; keep it that way.

No other credential is required. Nothing in this repository needs a paid
service or an API key.

## 3. Build and serve

```bash
npm ci
npm run db:generate
npm run build
npm start            # next start, defaults to port 3000
```

`next start` is not a hardened edge. Put a reverse proxy in front of it for
TLS termination, and set `APP_URL` to the public origin — cookies are marked
`Secure` whenever `NODE_ENV` is `production`, so the application will not
sign anyone in over plain HTTP in that mode.

Security headers are set in `next.config.mjs`: `X-Content-Type-Options`,
`X-Frame-Options: DENY` and a `Referrer-Policy`. There is **no Content
Security Policy yet**; adding one is the obvious next hardening step and has
not been done.

## 4. Seed, and keep seeding safe

```bash
npm run seed
```

The seeder is idempotent and non-destructive. It preserves `Answer.realPicks`
and `QuestionStat.totalPlayers`, so re-running it after a content change does
not discard accumulated player data — the last run reported "live submission
counts preserved across reseed: 35". Run it on every deployment that changes
the question bank.

`npm run priors:fetch` is optional and never required at deployment time. It
refreshes Wikimedia pageview priors, is resumable and additive, and only a
definitive 404 is cached. Scoring is correct whether or not it has run; the
blended priors are simply better calibrated.

## 5. Housekeeping the application does not do for you

- **Expired sessions** accumulate. `pruneSessions()` exists in
  `src/lib/auth.ts` but nothing calls it on a schedule. Add a cron.
- **Abandoned Arena rooms** are swept opportunistically by `sweepAbandoned()`
  whenever a match is created or the lobby list is read. On a quiet instance
  that may be rarely. A scheduled call is better.
- **`RateLimit` rows** grow without bound and are never pruned.

None of these will break anything quickly. All three will grow a table
forever if ignored.

## 6. Before calling it production

- Run `prisma migrate` against a staging copy and confirm the migration, not
  just the schema.
- Exercise the Arena with real concurrent clients. Its fairness rests on one
  shared `roundEndsAt` row and a conditional write guarded on `currentRound`;
  that logic has 28 tests against SQLite and has never run against
  PostgreSQL's concurrency.
- Add a Content Security Policy.
- Decide on backups and test a restore.
- Do the accessibility and responsive work listed in `KNOWN_ISSUES.md`: no
  browser-driven test has ever run against this interface. The contrast audit
  (22 pairings, passing) is computed from the CSS tokens, not measured in a
  rendered page.
