import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Builds a throwaway database for the integration tests, so they never touch
 * the development data and always start from a known, fully seeded state.
 */
const TEST_DB = path.join('prisma', 'test.db');
const TEST_URL = 'file:./prisma/test.db';

export async function setup() {
  for (const f of [TEST_DB, `${TEST_DB}-journal`]) {
    if (fs.existsSync(f)) fs.rmSync(f);
  }
  const env = { ...process.env, DATABASE_URL: TEST_URL, DATABASE_PROVIDER: 'sqlite' };
  const run = (args: string[]) =>
    execFileSync('npx', args, { env, stdio: 'pipe', shell: process.platform === 'win32' });

  // No --force-reset: the database file is deleted above, so this always
  // creates a fresh one. A reset flag would be a destructive operation on
  // whatever database the environment happened to point at.
  run(['prisma', 'db', 'push']);
  run(['tsx', 'scripts/seed.ts']);
}

export async function teardown() {
  // Left on disk on purpose: if a test fails, the database can be inspected.
}
