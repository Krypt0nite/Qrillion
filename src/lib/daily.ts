import crypto from 'node:crypto';
import { QUESTION_BANK } from '../data/questions/index.js';
import type { Discipline, QuestionSpec } from '../data/questions/types.js';
import { ROUNDS_PER_GAME } from './engine/scoring.js';

/**
 * Deterministic run construction.
 *
 * The daily challenge must give every player on earth the same seven prompts
 * in the same order, without storing anything in advance and without any
 * reliance on wall-clock ordering. A seeded PRNG over a date-derived seed does
 * exactly that: the same day always produces the same run, and a different day
 * essentially never repeats one.
 */

/** UTC day key, YYYY-MM-DD. UTC so the challenge rolls over simultaneously. */
export function dayKey(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** 32-bit seed from an arbitrary string. */
export function seedFrom(s: string): number {
  const h = crypto.createHash('sha256').update(s).digest();
  return h.readUInt32BE(0);
}

/**
 * mulberry32: small, fast, well-distributed PRNG with a 32-bit state.
 * Chosen over Math.random because it is seedable and therefore reproducible.
 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: T[], r: () => number): T {
  return items[Math.floor(r() * items.length)]!;
}

/**
 * Build a seven-round descent: one question per depth tier, 1 through 7.
 *
 * The descent is the point of the format, so the tier sequence is fixed and
 * only the choice within each tier is random. Disciplines are spread: a run
 * will not take two questions from the same discipline unless a tier offers
 * nothing else.
 */
export function buildRun(seed: number, restrictTo?: Discipline): QuestionSpec[] {
  const r = rng(seed);
  const chosen: QuestionSpec[] = [];
  const usedDisciplines = new Set<Discipline>();
  const usedIds = new Set<string>();

  for (let tier = 1; tier <= ROUNDS_PER_GAME; tier += 1) {
    let tierPool = QUESTION_BANK.filter(
      (q) => q.difficulty === tier && !usedIds.has(q.id)
        && (!restrictTo || q.discipline === restrictTo),
    );

    // Fall back a tier at a time if a tier is empty for this discipline, so a
    // discipline-restricted run still produces seven rounds.
    let widen = 0;
    while (tierPool.length === 0 && widen < 7) {
      widen += 1;
      tierPool = QUESTION_BANK.filter(
        (q) => Math.abs(q.difficulty - tier) <= widen && !usedIds.has(q.id)
          && (!restrictTo || q.discipline === restrictTo),
      );
    }
    if (tierPool.length === 0) break;

    // Prefer a discipline not yet used in this run.
    const fresh = tierPool.filter((q) => !usedDisciplines.has(q.discipline));
    const from = fresh.length > 0 ? fresh : tierPool;

    const q = pick(from, r);
    chosen.push(q);
    usedIds.add(q.id);
    usedDisciplines.add(q.discipline);
  }

  return chosen;
}

/** The canonical daily run for a UTC day. */
export function dailyRun(key: string = dayKey()): QuestionSpec[] {
  return buildRun(seedFrom(`qrillion:daily:${key}`));
}

/** A run for a single discipline (Discipline Wars). */
export function disciplineRun(d: Discipline, seed: number): QuestionSpec[] {
  return buildRun(seed, d);
}

/** Expert mode: only the deepest tiers, hardest first is NOT the point —
 *  the descent is kept, but the floor is raised to tier 4. */
export function expertRun(seed: number): QuestionSpec[] {
  const r = rng(seed);
  const chosen: QuestionSpec[] = [];
  const usedIds = new Set<string>();
  const tiers = [4, 5, 5, 6, 6, 7, 7];
  for (const tier of tiers) {
    let poolT = QUESTION_BANK.filter((q) => q.difficulty === tier && !usedIds.has(q.id));
    if (poolT.length === 0) {
      poolT = QUESTION_BANK.filter((q) => q.difficulty >= 4 && !usedIds.has(q.id));
    }
    if (poolT.length === 0) break;
    const q = pick(poolT, r);
    chosen.push(q);
    usedIds.add(q.id);
  }
  return chosen;
}

/** A fresh random seed, for modes that are not date-locked. */
export function randomSeed(): number {
  return crypto.randomBytes(4).readUInt32BE(0);
}
