import 'dotenv/config';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 config. The connection lives here (and in the runtime adapter in
 * src/lib/db.ts) rather than in schema.prisma.
 *
 * Dev  : SQLite  — zero install, DATABASE_URL="file:./qrillion.db"
 * Prod : Postgres — DATABASE_PROVIDER="postgresql" + a postgres:// DATABASE_URL,
 *        then run `npm run db:use:postgres` to flip the schema's provider line.
 */
const provider = process.env.DATABASE_PROVIDER ?? 'sqlite';
const url = process.env.DATABASE_URL ?? 'file:./qrillion.db';

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: { path: path.join('prisma', 'migrations') },
  experimental: { adapter: true },
  // Used by the migrate/push CLI commands (the runtime path uses the adapter below).
  datasource: { url },
  async adapter() {
    if (provider === 'postgresql') {
      const { PrismaPg } = await import('@prisma/adapter-pg');
      return new PrismaPg({ connectionString: url });
    }
    const { PrismaBetterSQLite3 } = await import('@prisma/adapter-better-sqlite3');
    return new PrismaBetterSQLite3({ url });
  },
});
