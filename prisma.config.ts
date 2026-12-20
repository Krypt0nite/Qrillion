import 'dotenv/config';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 CLI config. Only the migrate/introspect commands read this; the
 * runtime connection is made by the driver adapter in src/lib/db.ts.
 *
 * Dev  : SQLite  — DATABASE_URL="file:./prisma/qrillion.db"
 * Prod : Postgres — DATABASE_PROVIDER="postgresql" + postgres:// DATABASE_URL,
 *        then `npm run db:use:postgres` flips the provider line in the schema.
 */
export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: { path: path.join('prisma', 'migrations') },
  datasource: { url: process.env.DATABASE_URL ?? 'file:./prisma/qrillion.db' },
});
