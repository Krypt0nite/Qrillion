import { CHEMISTRY } from './chemistry.js';
import { PHYSICS } from './physics.js';
import { QUANTUM } from './quantum.js';
import { MATHEMATICS } from './mathematics.js';
import { ASTRONOMY } from './astronomy.js';
import { CURIOSITIES } from './curiosities.js';
import { FOUNDATIONS } from './foundations.js';
import type { Discipline, QuestionSpec } from './types.js';

export const QUESTION_BANK: QuestionSpec[] = [
  ...CHEMISTRY, ...PHYSICS, ...QUANTUM,
  ...MATHEMATICS, ...ASTRONOMY, ...CURIOSITIES,
  ...FOUNDATIONS,
];

export function byDiscipline(d: Discipline): QuestionSpec[] {
  return QUESTION_BANK.filter((x) => x.discipline === d);
}

export function byDifficulty(min: number, max: number): QuestionSpec[] {
  return QUESTION_BANK.filter((x) => x.difficulty >= min && x.difficulty <= max);
}

/** Pools below this are flagged `isSmallSet` and get a damped rarity curve. */
export const SMALL_SET_THRESHOLD = 20;

export * from './types.js';
