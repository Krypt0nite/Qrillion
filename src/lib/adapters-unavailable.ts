/**
 * Stand-in for the Node-only Prisma adapters in the Cloudflare build.
 *
 * `src/lib/db.ts` imports every adapter statically, so that the Node path -
 * the dev server, the seed and dataset scripts, and the Vitest suite - keeps
 * working exactly as it did. Two of those adapters cannot exist in a Worker:
 * better-sqlite3 is a native module workerd will not load, and pg opens raw
 * TCP sockets.
 *
 * next.config.mjs aliases both to this file when CF_BUILD=1. The branch that
 * would construct them is unreachable on workerd, because there
 * `getCloudflareContext().env.DB` always yields a binding and the D1 client is
 * used instead.
 *
 * These throw rather than returning a dummy, so that if that reasoning is ever
 * wrong the failure is immediate and names itself, instead of surfacing later
 * as a confusing null from a half-built client.
 */
function unavailable(name: string): never {
  throw new Error(
    `${name} is not available on Cloudflare Workers. This build aliases the ` +
    `Node-only Prisma adapters away; reaching this code means src/lib/db.ts ` +
    `failed to detect the D1 binding. Check that wrangler.jsonc still declares ` +
    `a d1_databases entry bound as "DB".`,
  );
}

export class PrismaBetterSqlite3 {
  constructor() {
    unavailable('PrismaBetterSqlite3');
  }
}

export class PrismaPg {
  constructor() {
    unavailable('PrismaPg');
  }
}
