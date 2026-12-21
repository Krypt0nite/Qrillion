/**
 * Audits data/drafts/QRILLION_180_Question_Drafts.json against the live bank.
 *
 *   npx tsx scripts/draft-audit.ts
 *
 * Nothing is promoted here. This only reports what is worth editing: which
 * drafts overlap an existing prompt by concept, which have pools too thin to
 * be worth a question, and where they would land by discipline and tier.
 */
import { readFileSync } from 'node:fs';
import { QUESTION_BANK } from '../src/data/questions';
import { normalize } from '../src/lib/engine/normalize';

interface Draft {
  draftId: string; discipline: string; suggestedTier: number;
  family: string; prompt: string; candidateAnswers: string[]; status: string;
}

const raw = JSON.parse(readFileSync('data/drafts/QRILLION_180_Question_Drafts.json', 'utf8'));
const drafts: Draft[] = raw.questions;

const words = (s: string) => new Set(
  s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
    .filter((w) => w.length > 3 && !['name', 'that', 'with', 'from', 'used', 'this'].includes(w)),
);
const jaccard = (a: Set<string>, b: Set<string>) => {
  const inter = [...a].filter((x) => b.has(x)).length;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : inter / union;
};

// Existing canonical+alias sets per question, normalised, for pool overlap.
const existingPools = QUESTION_BANK.map((q) => ({
  id: q.id,
  prompt: q.prompt,
  words: words(q.prompt),
  pool: new Set(q.answers.map((a) => normalize(a.canonical))),
}));

const byDiscipline = new Map<string, number>();
const byTier = new Map<number, number>();
const promptDupes: string[] = [];
const poolDupes: string[] = [];
const thin: string[] = [];

for (const d of drafts) {
  byDiscipline.set(d.discipline, (byDiscipline.get(d.discipline) ?? 0) + 1);
  byTier.set(d.suggestedTier, (byTier.get(d.suggestedTier) ?? 0) + 1);

  if (d.candidateAnswers.length < 12) {
    thin.push(`${d.draftId} (${d.candidateAnswers.length}) ${d.prompt}`);
  }

  const dw = words(d.prompt);
  const dp = new Set(d.candidateAnswers.map((a) => normalize(a)));

  let bestPrompt = { id: '', score: 0, prompt: '' };
  let bestPool = { id: '', score: 0, prompt: '' };
  for (const e of existingPools) {
    const ps = jaccard(dw, e.words);
    if (ps > bestPrompt.score) bestPrompt = { id: e.id, score: ps, prompt: e.prompt };
    const inter = [...dp].filter((x) => e.pool.has(x)).length;
    const os = dp.size === 0 ? 0 : inter / dp.size;
    if (os > bestPool.score) bestPool = { id: e.id, score: os, prompt: e.prompt };
  }
  if (bestPrompt.score >= 0.5) {
    promptDupes.push(`${d.draftId}  ${bestPrompt.score.toFixed(2)}  vs ${bestPrompt.id}\n     draft: ${d.prompt}\n     bank : ${bestPrompt.prompt}`);
  }
  if (bestPool.score >= 0.6) {
    poolDupes.push(`${d.draftId}  ${(bestPool.score * 100).toFixed(0)}% of pool already in ${bestPool.id}\n     draft: ${d.prompt}`);
  }
}

const n = drafts.length;
console.log('='.repeat(64));
console.log('QRILLION draft audit');
console.log('='.repeat(64));
console.log(`drafts            : ${n}`);
console.log(`candidate answers : ${drafts.reduce((s, d) => s + d.candidateAnswers.length, 0)}`);
console.log(`mean pool         : ${(drafts.reduce((s, d) => s + d.candidateAnswers.length, 0) / n).toFixed(1)}`);
console.log();
console.log('by discipline:');
for (const [k, v] of [...byDiscipline].sort()) console.log(`  ${k.padEnd(14)} ${v}`);
console.log();
console.log('by suggested tier:');
for (const [k, v] of [...byTier].sort((a, b) => a[0] - b[0])) console.log(`  tier ${k}  ${v}`);
console.log();
console.log(`PROMPT overlap >= 0.50 with an existing question: ${promptDupes.length}`);
for (const x of promptDupes) console.log('  ' + x);
console.log();
console.log(`ANSWER-POOL overlap >= 60% with an existing question: ${poolDupes.length}`);
for (const x of poolDupes) console.log('  ' + x);
console.log();
console.log(`pools under 12 candidates: ${thin.length}`);
for (const x of thin.slice(0, 15)) console.log('  ' + x);
