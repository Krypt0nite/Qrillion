/**
 * Clears player data from a D1 database, leaving the question bank intact.
 *
 *   npm run cf:reset:local
 *
 * The end-to-end gate registers accounts and deliberately trips the rate
 * limiter, so a second run against the same database fails on leftover
 * RateLimit rows. `scripts/e2e-smoke.ts` resets its own limits through Prisma,
 * which reaches the local SQLite file and not D1, so this does the same job
 * over wrangler.
 *
 * Refuses --remote outright. Wiping the users of a deployed instance is not
 * something a test helper should be able to do by a typo.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

if (process.argv.includes('--remote')) {
  console.error('Refusing to run against --remote: this deletes every user account.');
  console.error('If you really mean to reset production, do it by hand and know why.');
  process.exit(1);
}

// Child tables first: D1 does not enforce the FK order for us here.
const TABLES = [
  'RateLimit', 'Session', 'MatchPlayer', 'Match', 'Round', 'Game',
  'UserAchievement', 'DisciplineMastery', 'User',
];

const sql = TABLES.map((t) => `DELETE FROM "${t}";`).join('\n');

// Via a file, not --command. On Windows `shell: true` concatenates argv without
// quoting, so semicolons and double quotes in an inline statement are eaten by
// cmd before wrangler ever sees them.
const dir = join('.wrangler', 'seed');
const file = join(dir, 'reset.sql');
mkdirSync(dir, { recursive: true });
writeFileSync(file, sql + '\n', 'utf8');

execFileSync('npx', [
  'wrangler', 'd1', 'execute', 'qrillion', '--local', '--yes',
  '--file', file.split('\\').join('/'),
], { stdio: 'pipe', shell: process.platform === 'win32', maxBuffer: 16 * 1024 * 1024 });

console.log(`Cleared player data from local D1: ${TABLES.join(', ')}.`);
console.log('The question bank, answers and achievements were left untouched.');
