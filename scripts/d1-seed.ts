/**
 * Seeds the question bank into Cloudflare D1.
 *
 *   npm run cf:seed:local      # the local miniflare D1
 *   npm run cf:seed:remote     # the real one, over the network
 *
 * Why this exists rather than `npm run seed`: Prisma cannot reach D1 over the
 * network. D1 is driven either through a Worker binding or through wrangler,
 * so the seed has to become SQL.
 *
 * Rather than reimplement the prior-blending arithmetic in SQL and let the two
 * drift apart, this runs the real seeder against a throwaway SQLite file and
 * then dumps the four reference tables out of it. Whatever `npm run seed`
 * computes is exactly what lands in D1, by construction.
 *
 * User data is never touched: only Question, Answer, QuestionStat and
 * Achievement are dumped, and the conflict clauses below deliberately preserve
 * `Answer.realPicks` and `QuestionStat.totalPlayers`, matching the Node
 * seeder's promise that reseeding never discards live player data.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

const REMOTE = process.argv.includes('--remote');
const LOCAL = process.argv.includes('--local');

if (REMOTE === LOCAL) {
  console.error('Pass exactly one of --local or --remote.');
  process.exit(1);
}

const DB_NAME = 'qrillion';
const WORK = join('.wrangler', 'seed');
const SCRATCH = join(WORK, 'scratch.db');
/** Statements per file. Keeps each chunk comfortably inside D1's limits. */
const CHUNK = 400;

// ---------------------------------------------------------------- scratch DB

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });

const env = {
  ...process.env,
  DATABASE_PROVIDER: 'sqlite',
  DATABASE_URL: `file:./${SCRATCH.split('\\').join('/')}`,
};

const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { env, stdio: 'inherit', shell: process.platform === 'win32' });

console.log('Building a scratch SQLite database with the real seeder...');
run('npx', ['prisma', 'db', 'push']);
run('npx', ['tsx', 'scripts/seed.ts']);

if (!existsSync(SCRATCH)) {
  console.error(`Expected ${SCRATCH} to exist after seeding. Aborting.`);
  process.exit(1);
}

// ------------------------------------------------------------------- dumping

const sdb = new Database(SCRATCH, { readonly: true });

/** SQL literal for a value read out of SQLite. */
function lit(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'bigint') return String(v);
  if (v instanceof Date) return String(v.getTime());
  if (Buffer.isBuffer(v)) return `X'${v.toString('hex')}'`;
  // Doubling the quote is the only escape SQLite string literals need.
  return `'${String(v).split("'").join("''")}'`;
}

const cols = (table: string): string[] =>
  (sdb.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name);

/**
 * One upsert per row.
 *
 * `preserve` names the columns that must survive a reseed - the live counters.
 * They are written on first insert and never overwritten afterwards.
 */
function dump(table: string, conflict: string[], preserve: string[] = []): string[] {
  const c = cols(table);
  const rows = sdb.prepare(`SELECT * FROM "${table}"`).all() as Record<string, unknown>[];
  const quoted = c.map((x) => `"${x}"`).join(', ');
  const target = conflict.map((x) => `"${x}"`).join(', ');
  const updatable = c.filter((x) => !conflict.includes(x) && !preserve.includes(x));
  const setClause = updatable.map((x) => `"${x}" = excluded."${x}"`).join(', ');

  return rows.map((r) => {
    const values = c.map((x) => lit(r[x])).join(', ');
    const onConflict = setClause
      ? `ON CONFLICT(${target}) DO UPDATE SET ${setClause}`
      : `ON CONFLICT(${target}) DO NOTHING`;
    return `INSERT INTO "${table}" (${quoted}) VALUES (${values}) ${onConflict};`;
  });
}

const statements: string[] = [
  ...dump('Question', ['id']),
  ...dump('Answer', ['questionId', 'normalized'], ['realPicks']),
  ...dump('QuestionStat', ['questionId'], ['totalPlayers']),
  ...dump('Achievement', ['id']),
];

const counts = {
  Question: sdb.prepare('SELECT COUNT(*) n FROM "Question"').get() as { n: number },
  Answer: sdb.prepare('SELECT COUNT(*) n FROM "Answer"').get() as { n: number },
  Achievement: sdb.prepare('SELECT COUNT(*) n FROM "Achievement"').get() as { n: number },
};
sdb.close();

console.log();
console.log(`Dumped ${statements.length} statements: ` +
  `${counts.Question.n} questions, ${counts.Answer.n} answers, ${counts.Achievement.n} achievements.`);

// ------------------------------------------------------------------ applying

for (const f of readdirSync(WORK)) {
  if (f.startsWith('chunk-')) unlinkSync(join(WORK, f));
}

const chunks: string[] = [];
for (let i = 0; i < statements.length; i += CHUNK) {
  const file = join(WORK, `chunk-${String(chunks.length).padStart(3, '0')}.sql`);
  writeFileSync(file, statements.slice(i, i + CHUNK).join('\n') + '\n', 'utf8');
  chunks.push(file);
}

const where = REMOTE ? '--remote' : '--local';
console.log(`Applying ${chunks.length} chunks to D1 ${where}...`);
console.log();

let applied = 0;
for (const [i, file] of chunks.entries()) {
  process.stdout.write(`  chunk ${i + 1}/${chunks.length} ... `);
  try {
    execFileSync('npx', [
      'wrangler', 'd1', 'execute', DB_NAME, where,
      '--file', file.split('\\').join('/'),
      '--yes',
    ], { stdio: 'pipe', shell: process.platform === 'win32', maxBuffer: 32 * 1024 * 1024 });
    applied += 1;
    console.log('ok');
  } catch (e) {
    console.log('FAILED');
    const err = e as { stdout?: Buffer; stderr?: Buffer };
    console.error(String(err.stderr ?? err.stdout ?? e).slice(-2000));
    console.error(`\nStopped at ${file}. Nothing after it was applied.`);
    process.exit(1);
  }
}

console.log();
console.log(`D1 seed complete: ${applied}/${chunks.length} chunks applied ${where}.`);
console.log('Live submission counts were preserved: realPicks and totalPlayers are');
console.log('written on first insert only and are never overwritten by a reseed.');
