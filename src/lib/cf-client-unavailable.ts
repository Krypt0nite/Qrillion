/**
 * Stand-in for the Cloudflare-runtime Prisma client in the Node build.
 *
 * The mirror image of adapters-unavailable.ts. `src/lib/db.ts` imports both
 * generated clients statically so neither runtime needs a dynamic import, but
 * the Cloudflare one carries its query compiler as a `.wasm?module`, which
 * webpack cannot parse at all. next.config.mjs aliases it to this file
 * whenever CF_BUILD is not set.
 *
 * Safe because the branch that constructs it is unreachable off workerd:
 * `getCloudflareContext()` throws there, `d1Binding()` returns null, and the
 * Node client is used instead.
 */
export class PrismaClient {
  constructor() {
    throw new Error(
      'The Cloudflare Prisma client is not available in the Node build. This ' +
      'build aliases it away; reaching this code means src/lib/db.ts found a ' +
      'D1 binding on a runtime that should not have one.',
    );
  }
}
