/**
 * Generates the D1 migration SQL from prisma/schema.prisma.
 *
 *   npm run cf:migrate
 *
 * D1 is SQLite, which is the one piece of luck in this port: the schema that
 * has run locally since day one needs no provider change at all.
 *
 * Prisma cannot talk to D1 over the network, so `prisma migrate` is not usable
 * here. The supported route is `prisma migrate diff`, which compares two
 * schema states and writes plain SQL that wrangler then applies.
 *
 * This writes `prisma/migrations/0001_init.sql` from empty. For a later schema
 * change, keep a copy of the previous schema and diff against it rather than
 * from empty, or you will emit CREATE TABLE statements for tables that exist.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join('prisma', 'migrations');
const OUT = join(DIR, '0001_init.sql');

const npx = (args: string[]): string =>
  execFileSync('npx', args, {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 32 * 1024 * 1024,
  });

mkdirSync(DIR, { recursive: true });

if (existsSync(OUT)) {
  const existing = readFileSync(OUT, 'utf8');
  console.log(`${OUT} already exists (${existing.length} bytes).`);
  console.log('Delete it to regenerate, or diff against the previous schema for a change.');
} else {
  console.log('Generating initial migration from an empty database...');
  const sql = npx([
    'prisma', 'migrate', 'diff',
    '--from-empty',
    '--to-schema', 'prisma/schema.prisma',
    '--script',
  ]);
  writeFileSync(OUT, sql, 'utf8');
  const tables = [...sql.matchAll(/CREATE TABLE "([^"]+)"/g)].map((m) => m[1]);
  console.log(`Wrote ${OUT}: ${sql.length} bytes, ${tables.length} tables.`);
  console.log(`  ${tables.join(', ')}`);
}

console.log();
console.log('Apply it with:');
console.log('  npx wrangler d1 execute qrillion --local  --file=./prisma/migrations/0001_init.sql');
console.log('  npx wrangler d1 execute qrillion --remote --file=./prisma/migrations/0001_init.sql');
