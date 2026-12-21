import { PrismaClient } from '@/generated/prisma/client';
import { PrismaClient as CfPrismaClient } from '@/generated/prisma-cf/client';
import { PrismaD1 } from '@prisma/adapter-d1';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaPg } from '@prisma/adapter-pg';
import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * The Prisma client, on whichever runtime this module finds itself.
 *
 * There are two, and they are not interchangeable:
 *
 *   Node     - the dev server, the seed and dataset scripts, and the Vitest
 *              suite. A module-level singleton over a local SQLite file, or
 *              over PostgreSQL if DATABASE_PROVIDER says so.
 *
 *   workerd  - the deployed Cloudflare Worker, over D1.
 *
 * The awkward part is that a D1 binding is not a connection string. It is an
 * object handed to the Worker per request and it does not exist at module
 * load, so the usual `export const db = new PrismaClient(...)` cannot work
 * there. Rather than convert ten call sites to `await getDb()`, `db` is a
 * proxy that resolves the real client on first property access. By then we are
 * inside a request and the binding exists.
 *
 * The proxy is transparent: `db.user.findUnique(...)` behaves on both runtimes
 * exactly as it did when this was a plain constant.
 *
 * `@prisma/adapter-better-sqlite3` is imported statically here but aliased
 * away for the Worker build in next.config.mjs, because better-sqlite3 is a
 * native module workerd cannot load. The alias is safe precisely because the
 * branch that uses it is unreachable on workerd.
 */

/** Cached per runtime. On workerd, keyed by binding: one isolate, one client. */
let nodeClient: PrismaClient | undefined;
const cfClients = new WeakMap<object, PrismaClient>();

function makeNodeClient(): PrismaClient {
  const provider = process.env.DATABASE_PROVIDER ?? 'sqlite';
  const url = process.env.DATABASE_URL ?? 'file:./prisma/qrillion.db';

  if (provider === 'postgresql') {
    return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  }
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}

/**
 * The D1 binding for this request, or null when not running on workerd.
 *
 * `getCloudflareContext` throws outside a request context, which is exactly
 * what happens under Vitest and in the dataset scripts, so the throw is the
 * signal rather than an error.
 */
function d1Binding(): object | null {
  try {
    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    const binding = env?.DB;
    return binding && typeof binding === 'object' ? (binding as object) : null;
  } catch {
    return null;
  }
}

function resolve(): PrismaClient {
  const binding = d1Binding();

  if (binding) {
    const cached = cfClients.get(binding);
    if (cached) return cached;
    const client = new CfPrismaClient({
      adapter: new PrismaD1(binding as ConstructorParameters<typeof PrismaD1>[0]),
    }) as unknown as PrismaClient;
    cfClients.set(binding, client);
    return client;
  }

  if (!nodeClient) nodeClient = makeNodeClient();
  return nodeClient;
}

// Next.js hot-reloads modules in dev; without this the process accumulates one
// connection pool per reload until the database refuses new connections.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
if (process.env.NODE_ENV !== 'production' && globalForPrisma.prisma) {
  nodeClient = globalForPrisma.prisma;
}

export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = resolve();
    if (process.env.NODE_ENV !== 'production' && client === nodeClient) {
      globalForPrisma.prisma = client;
    }
    const value = Reflect.get(client as object, prop, receiver);
    // Methods must keep their `this`, or Prisma's internals lose the client.
    return typeof value === 'function' ? value.bind(client) : value;
  },
  has(_target, prop) {
    return Reflect.has(resolve() as object, prop);
  },
});
