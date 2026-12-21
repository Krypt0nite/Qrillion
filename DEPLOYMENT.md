# Deploying QRILLION to Cloudflare Workers

The target is Cloudflare Workers with D1. The app runs on `workerd`, the
question bank lives in D1, and there is no other infrastructure.

**Deployed and verified live at <https://qrillion.combio-worker.workers.dev>.**
Every step below has been carried out against the real account, and the
66-check end-to-end gate passes against the deployed instance.

Read [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) first.

---

## What is verified, and what is not

| Step | State |
| --- | --- |
| `node:crypto` scrypt on `workerd` | **Verified.** Byte-identical to Node's output at the project's N=16384, r=8, p=1. Password hashes are portable between runtimes. |
| Worker build (`npm run cf:build`) | **Verified.** Turbopack + OpenNext 1.21.2, `.open-next/worker.js` produced. |
| D1 schema migration | **Verified.** All 14 tables created from `prisma/migrations/0001_init.sql`. |
| D1 seed | **Verified.** 3,744 upserts, 166 questions / 3,396 answers / 16 achievements, in 10 chunks. |
| The app running on `workerd` against D1 | **Verified.** Full 66-check end-to-end gate passes: registration, scrypt login, all seven rounds, scoring, both leaderboards, account changes, rate limiting. |
| Node path still intact | **Verified.** 219/219 tests, `next build` succeeds, `eslint` clean. |
| `wrangler d1 create` on the real account | **Done.** D1 `qrillion`, region APAC. |
| `npm run cf:deploy` | **Done.** Version `e618f7fa`, Worker startup 261 ms. |
| Remote schema + seed | **Done.** 30 queries, then 3,744 upserts: 166 / 3,396 / 16. |
| The 66-check gate against the live URL | **Verified.** 66 passed, 0 failed. |
| All 11 page routes live | **Verified.** 10 x 200, unknown path 404. |
| Custom domain, DNS, TLS | **Not done.** Running on the `workers.dev` subdomain. |
| Backups, monitoring beyond Workers' built-in observability | **Not built.** |
| Load testing | **Not done.** |

---

## Before you start

- A Cloudflare account. **The free tier is sufficient** and nothing below
  provisions a billable resource. Workers Free allows 100,000 requests a day;
  D1 Free allows 5 GB of storage and 5 million rows read a day. The seeded
  database is roughly 3,400 rows.
- Wrangler is already a dev dependency; no global install.
- **Build on Linux, or WSL, if you can.** OpenNext prints
  `OpenNext is not fully compatible with Windows` and on this machine the build
  emits `EINVAL: invalid argument, copyfile ... [externals]_node:buffer_...`,
  because NTFS forbids a colon in a filename. The Worker it produced still
  passed all 66 checks, so the dropped file was not load-bearing here — but
  that is an observation about one build, not a guarantee. A Linux build has
  no such step.

## 1. Authenticate wrangler

Two ways. Pick one; do not do both.

**Interactive, and the one to prefer:**

```bash
npx wrangler login
```

This opens a browser, you approve the scopes, and the token is stored by
wrangler outside the repository.

**Non-interactive, for CI:**

Create an API token in the Cloudflare dashboard under *My Profile → API Tokens*
with the *Edit Cloudflare Workers* template, plus **D1: Edit**. Then provide it
as an environment variable:

```bash
export CLOUDFLARE_API_TOKEN=...        # never commit this
export CLOUDFLARE_ACCOUNT_ID=...
```

**Do not put the token in `wrangler.jsonc`, `.env`, or any file in this
repository.** Nothing here reads it from a file, and `.dev.vars` is in
`.gitignore` precisely so that a stray secret cannot be committed.

Confirm it worked:

```bash
npx wrangler whoami
```

## 2. Create the database

```bash
npm run cf:db:create          # wrangler d1 create qrillion
```

It prints a `database_id`. Put it in `wrangler.jsonc`, replacing
`PLACEHOLDER_RUN_cf:db:create`:

```jsonc
"d1_databases": [
  { "binding": "DB", "database_name": "qrillion", "database_id": "<the id>", "migrations_dir": "prisma/migrations" }
]
```

The `database_id` is an identifier, not a credential; committing it is normal
and the Cloudflare docs' own examples do so.

**The binding name `DB` is load-bearing.** `src/lib/db.ts` looks for exactly
that key on the Cloudflare env to decide it is running on `workerd`. Rename it
and the Worker will silently fall through to the Node branch and throw the
message in `src/lib/adapters-unavailable.ts`.

## 3. Migrate and seed

```bash
npx wrangler d1 execute qrillion --remote --file=./prisma/migrations/0001_init.sql
npm run cf:seed:remote
```

The seeder runs the real `npm run seed` into a throwaway SQLite file and dumps
the four reference tables out of it, so whatever the Node seeder computes is
exactly what reaches D1. It is safe to re-run: the conflict clauses preserve
`Answer.realPicks` and `QuestionStat.totalPlayers`, so reseeding after a
content change never discards accumulated player data.

## 4. Deploy

```bash
npm run cf:deploy
```

That builds with Turbopack, bundles with OpenNext and uploads. The first deploy
gives you a `*.workers.dev` URL.

Then **run the gate against the deployed instance**, which is the only thing
that makes it real:

```bash
npx tsx scripts/e2e-smoke.ts https://<your-worker-url>
```

Note that it deliberately trips the rate limiter and registers throwaway
accounts, so run it before you announce the URL, not after.

## 5. A custom domain

In the dashboard, *Workers & Pages → qrillion → Settings → Domains & Routes*,
add the hostname. Cloudflare issues the certificate; if the zone is already in
your account there is nothing to configure in DNS by hand.

Then set `APP_URL` to the public origin. Cookies are marked `Secure` whenever
`NODE_ENV` is `production`, so the application will not sign anyone in over
plain HTTP in that mode.

## 6. Local development against the same stack

```bash
npm run cf:build && npx wrangler dev --port 8788 --local
npm run cf:reset:local         # clears player data between gate runs
npx tsx scripts/e2e-smoke.ts http://127.0.0.1:8788
```

`npm run dev` still runs the plain Node server against local SQLite, untouched.
`npm run cf:dev` runs `next dev` with real Cloudflare bindings instead.

## 7. What this deployment still does not do

- **No Content Security Policy.** `next.config.mjs` sets
  `X-Content-Type-Options`, `X-Frame-Options: DENY` and a `Referrer-Policy`,
  and that is all. Adding a CSP is the obvious next hardening step.
- **Nothing prunes three growing tables.** `pruneSessions()` exists in
  `src/lib/auth.ts` and nothing calls it on a schedule; `RateLimit` rows are
  never pruned; abandoned Arena rooms are swept only opportunistically, when a
  match is created or the lobby list is read. On a quiet instance that may be
  rare. A Cron Trigger is the natural fix and is free.
- **No accessibility or responsive testing has ever run in a browser.** The
  contrast audit (22 pairings, passing) is computed from the CSS tokens, not
  measured in a rendered page.
- **No load testing.** The Arena's fairness rests on one shared `roundEndsAt`
  row and a conditional write guarded on `currentRound`. That has 28 tests
  against SQLite and now passes the gate on D1, but it has never been put under
  genuine concurrency.
