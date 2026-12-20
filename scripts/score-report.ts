/**
 * Runs the real scoring engine over the real question bank at cold start and
 * reports the score distribution. Not a test: a readable sanity check that the
 * numbers a player will actually see are sensible.
 *
 *   npx tsx scripts/score-report.ts [questionId]
 */
import { QUESTION_BANK } from '../src/data/questions/index.js';
import { scoreAnswer, SCORING, type AnswerStat } from '../src/lib/engine/scoring.js';

function poolOf(qid: string): AnswerStat[] {
  const qn = QUESTION_BANK.find((x) => x.id === qid)!;
  return qn.answers.map((ans, i) => ({
    id: `${qid}:${i}`,
    canonical: ans.canonical,
    prior: ans.prior ?? 1,
    realPicks: 0,
    isTrap: Boolean(ans.trap),
  }));
}

const only = process.argv[2];

if (only) {
  const pool = poolOf(only);
  const qn = QUESTION_BANK.find((x) => x.id === only)!;
  console.log(`\n${qn.prompt}`);
  console.log(`  include: ${qn.inclusion}`);
  console.log(`  exclude: ${qn.exclusion}`);
  console.log(`  pool ${pool.length}, depth tier ${qn.difficulty}\n`);
  const rows = pool.map((p) =>
    scoreAnswer({ questionId: only, pool, answerId: p.id, totalPlayers: 0, elapsedMs: 0 }));
  rows.sort((a, b) => b.points - a.points);
  console.log('  PTS  RARITY  SHARE   ANSWER');
  for (const r of rows) {
    const trap = r.isTrap ? ' [TRAP]' : '';
    console.log(
      `  ${String(r.points).padStart(3)}  ${String(r.rarity).padStart(6)}  ` +
      `${(r.matchingShare * 100).toFixed(1).padStart(5)}%  ${r.canonical}${trap}`,
    );
  }
  process.exit(0);
}

console.log('='.repeat(70));
console.log('Cold-start score distribution across the whole bank');
console.log(`scoring version ${SCORING.version}, N=${SCORING.virtualSampleSize}, ` +
  `${SCORING.minPoints}-${SCORING.maxPoints} pts`);
console.log('='.repeat(70));
console.log('');
console.log('question                              pool  min  p50  max  traps');
console.log('-'.repeat(70));

const allPoints: number[] = [];
let anomalies = 0;

for (const qn of QUESTION_BANK) {
  const pool = poolOf(qn.id);
  const pts = pool
    .map((p) => scoreAnswer({ questionId: qn.id, pool, answerId: p.id, totalPlayers: 0, elapsedMs: 0 }))
    .map((r) => r.points)
    .sort((a, b) => a - b);
  allPoints.push(...pts);
  const traps = pool.filter((p) => p.isTrap).length;
  const p50 = pts[Math.floor(pts.length / 2)]!;
  const lo = pts[0]!;
  const hi = pts[pts.length - 1]!;

  // A pool whose answers all score within a few points of each other gives the
  // player no reason to think, which is the whole point of the game.
  const flat = hi - lo < 15 && pool.length > 4;
  if (flat) anomalies += 1;

  console.log(
    `${qn.id.padEnd(36)} ${String(pool.length).padStart(4)} ` +
    `${String(lo).padStart(4)} ${String(p50).padStart(4)} ${String(hi).padStart(4)} ` +
    `${String(traps).padStart(6)}${flat ? '   <-- FLAT' : ''}`,
  );
}

allPoints.sort((a, b) => a - b);
const pct = (p: number) => allPoints[Math.floor(allPoints.length * p)]!;
console.log('-'.repeat(70));
console.log(`\nAll ${allPoints.length} answers, cold start:`);
console.log(`  min ${allPoints[0]}   p10 ${pct(0.1)}   p25 ${pct(0.25)}   median ${pct(0.5)}   ` +
  `p75 ${pct(0.75)}   p90 ${pct(0.9)}   max ${allPoints[allPoints.length - 1]}`);
console.log(`  mean ${(allPoints.reduce((a, b) => a + b, 0) / allPoints.length).toFixed(1)}`);
console.log(`\nflat pools (spread < 15 pts): ${anomalies}`);
console.log(`\nA perfect 7-round run scores ${SCORING.maxPoints * 7}.`);
