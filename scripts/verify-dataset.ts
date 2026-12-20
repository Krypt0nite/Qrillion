/**
 * Phase 2 verification gate.
 *
 * Checks the question bank for every failure mode that would silently corrupt
 * gameplay or scientific integrity. Exits non-zero on any ERROR, so it can gate
 * a build. WARNINGs are reported but do not fail.
 *
 *   npm run data:verify
 */
import { QUESTION_BANK, SMALL_SET_THRESHOLD } from '../src/data/questions/index.js';
import { DISCIPLINES } from '../src/data/questions/types.js';
import { normalize } from '../src/lib/engine/normalize.js';

let redundantAliases = 0;
const errors: string[] = [];
const warnings: string[] = [];

const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);

const MAX_PROMPT_WORDS = 30;
/** Below this, a prompt must explain in `notes` why its pool is so small. */
const TINY_SET_THRESHOLD = 9;
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

// ---------------------------------------------------------------- questions

const seenIds = new Set<string>();
const seenPrompts = new Map<string, string>();

for (const qn of QUESTION_BANK) {
  const at = `[${qn.id}]`;

  if (seenIds.has(qn.id)) err(`${at} duplicate question id`);
  seenIds.add(qn.id);

  if (!DISCIPLINES.includes(qn.discipline)) err(`${at} unknown discipline "${qn.discipline}"`);
  if (qn.difficulty < 1 || qn.difficulty > 7) err(`${at} difficulty out of range: ${qn.difficulty}`);

  // Prompt shape
  const w = wordCount(qn.prompt);
  if (w > MAX_PROMPT_WORDS) err(`${at} prompt is ${w} words, limit ${MAX_PROMPT_WORDS}`);
  if (w < 3) err(`${at} prompt is suspiciously short (${w} words)`);
  if (!/[.?]$/.test(qn.prompt.trim())) err(`${at} prompt must end in a full stop or question mark`);
  if (qn.prompt.includes('\n')) err(`${at} prompt must be a single line`);

  const promptKey = normalize(qn.prompt);
  if (seenPrompts.has(promptKey)) {
    err(`${at} duplicate prompt text, also in [${seenPrompts.get(promptKey)}]`);
  }
  seenPrompts.set(promptKey, qn.id);

  // Boundary criteria must both be present and meaningful
  if (!qn.inclusion || qn.inclusion.length < 15) err(`${at} inclusion criteria missing or too vague`);
  if (!qn.exclusion || qn.exclusion.length < 15) err(`${at} exclusion criteria missing or too vague`);

  // Provenance
  if (!qn.sources || qn.sources.length === 0) err(`${at} no source reference for the prompt boundary`);
  for (const s of qn.sources ?? []) {
    if (!/^https?:\/\//.test(s.url)) err(`${at} source url is not absolute: ${s.url}`);
    if (!s.label) err(`${at} source missing a label`);
  }

  // ------------------------------------------------------------ answer pool
  if (qn.answers.length === 0) {
    err(`${at} EMPTY answer pool`);
    continue;
  }
  // Under SMALL_SET_THRESHOLD the scoring engine damps the rarity curve, which
  // is handled in data. Prose justification is only demanded for TINY pools,
  // where a careless prompt boundary is the likeliest explanation.
  if (qn.answers.length < TINY_SET_THRESHOLD && !qn.notes) {
    err(`${at} tiny pool (${qn.answers.length}) with no note justifying the boundary`);
  }

  const seenCanon = new Set<string>();
  const seenKeys = new Map<string, string>();
  let trapCount = 0;
  let priorSum = 0;

  for (const ans of qn.answers) {
    const aat = `${at} "${ans.canonical}"`;

    if (!ans.canonical?.trim()) { err(`${at} answer with empty canonical name`); continue; }
    if (!ans.description || ans.description.length < 20) {
      err(`${aat} description missing or too short to explain anything`);
    }

    // Duplicate canonical entries
    const canonLower = ans.canonical.toLowerCase();
    if (seenCanon.has(canonLower)) err(`${aat} duplicate canonical answer`);
    seenCanon.add(canonLower);

    // The matching key must be non-empty and unique within the pool, or two
    // different scientific answers would collapse into one at match time.
    const key = normalize(ans.canonical);
    if (!key) { err(`${aat} normalises to an empty key`); continue; }
    if (seenKeys.has(key)) {
      err(`${aat} normalises to "${key}", colliding with "${seenKeys.get(key)}"`);
    }
    seenKeys.set(key, ans.canonical);

    // Aliases must not collide with another answer in the SAME pool.
    for (const al of ans.aliases ?? []) {
      const ak = normalize(al);
      if (!ak) { err(`${aat} alias "${al}" normalises to empty`); continue; }
      if (ak === key) {
        // Not a defect: the normalisation engine already folds this form
        // (possessive, hyphen, UK/US spelling) onto the canonical key. Worth
        // counting, because the count is evidence the engine is doing its job.
        redundantAliases += 1;
        continue;
      }
      const owner = seenKeys.get(ak);
      if (owner && owner !== ans.canonical) {
        err(`${aat} alias "${al}" collides with answer "${owner}"`);
      }
      seenKeys.set(ak, ans.canonical);
    }

    if (ans.trap) trapCount += 1;
    const p = ans.prior ?? 1;
    if (p < 0) err(`${aat} negative prior`);
    priorSum += p;
  }

  if (priorSum <= 0) err(`${at} total prior weight is zero; rarity would be undefined`);

  // A prompt where almost everything is a trap is a badly scoped prompt.
  if (trapCount > qn.answers.length * 0.5) {
    err(`${at} ${trapCount}/${qn.answers.length} answers flagged as traps — prompt is too narrow`);
  }
  if (qn.answers.length >= 8 && trapCount === 0) {
    warn(`${at} no trap answers flagged in a pool of ${qn.answers.length}`);
  }
}

// ---------------------------------------------------------------- coverage

console.log('='.repeat(64));
console.log('QRILLION dataset verification');
console.log('='.repeat(64));

const totalAnswers = QUESTION_BANK.reduce((n, x) => n + x.answers.length, 0);
console.log(`questions : ${QUESTION_BANK.length}`);
console.log(`answers   : ${totalAnswers}`);
console.log(`mean pool : ${(totalAnswers / QUESTION_BANK.length).toFixed(1)}`);

console.log('\nby discipline:');
for (const d of DISCIPLINES) {
  const qs = QUESTION_BANK.filter((x) => x.discipline === d);
  const ans = qs.reduce((n, x) => n + x.answers.length, 0);
  console.log(`  ${d.padEnd(12)} ${String(qs.length).padStart(3)} questions  ${String(ans).padStart(4)} answers`);
  if (qs.length === 0) err(`discipline "${d}" has no questions`);
}

console.log('\nby difficulty (depth tier):');
for (let i = 1; i <= 7; i += 1) {
  const qs = QUESTION_BANK.filter((x) => x.difficulty === i);
  console.log(`  tier ${i}  ${String(qs.length).padStart(3)} questions`);
  if (qs.length === 0) {
    err(`difficulty tier ${i} has no questions — a 7-round run could not be built`);
  }
}

// Every tier must be fillable from at least two disciplines, or daily runs
// would repeat the same prompt constantly.
for (let i = 1; i <= 7; i += 1) {
  const ds = new Set(QUESTION_BANK.filter((x) => x.difficulty === i).map((x) => x.discipline));
  if (ds.size < 2) warn(`difficulty tier ${i} is drawn from only ${ds.size} discipline(s)`);
}

const smallSets = QUESTION_BANK.filter((x) => x.answers.length < SMALL_SET_THRESHOLD);
console.log(`\nsmall pools (<${SMALL_SET_THRESHOLD}, damped rarity): ${smallSets.length}`);
console.log(`aliases already folded by the normalisation engine (no-ops): ${redundantAliases}`);
console.log(`traps flagged: ${QUESTION_BANK.reduce((n, x) => n + x.answers.filter((y) => y.trap).length, 0)}`);
console.log(`answers with a wiki handle for prior refresh: ${QUESTION_BANK.reduce((n, x) => n + x.answers.filter((y) => y.wiki).length, 0)}/${totalAnswers}`);

// ---------------------------------------------------------------- report

console.log('');
if (warnings.length) {
  console.log(`WARNINGS (${warnings.length}):`);
  for (const m of warnings) console.log('  ! ' + m);
  console.log('');
}
if (errors.length) {
  console.log(`ERRORS (${errors.length}):`);
  for (const m of errors) console.log('  X ' + m);
  console.log('\nFAIL');
  process.exit(1);
}
console.log('PASS — no errors.');
