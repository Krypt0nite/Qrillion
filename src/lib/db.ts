import { PrismaClient } from '@/generated/prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaPg } from '@prisma/adapter-pg';

/**
 * Single Prisma client for the whole app.
 *
 * Prisma 7 connects through a driver adapter chosen here, which is what lets
 * the same schema and the same query code run on SQLite in development and on
 * PostgreSQL in production. Switching is a two-line .env change plus
 * `npm run db:use:postgres`.
 */
const provider = process.env.DATABASE_PROVIDER ?? 'sqlite';
const url = process.env.DATABASE_URL ?? 'file:./prisma/qrillion.db';

function makeClient(): PrismaClient {
  const adapter = provider === 'postgresql'
    ? new PrismaPg({ connectionString: url })
    : new PrismaBetterSqlite3({ url });
  return new PrismaClient({ adapter });
}

// Next.js hot-reloads modules in dev; without this the process accumulates one
// connection pool per reload until the database refuses new connections.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db: PrismaClient = globalForPrisma.prisma ?? makeClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
