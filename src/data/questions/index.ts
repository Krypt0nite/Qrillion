import { CHEMISTRY } from './chemistry';
import { PHYSICS } from './physics';
import { QUANTUM } from './quantum';
import { MATHEMATICS } from './mathematics';
import { ASTRONOMY } from './astronomy';
import { CURIOSITIES } from './curiosities';
import { FOUNDATIONS } from './foundations';
import { FOUNDATIONS_B } from './foundations-b';
import { EXAM_HALL } from './examhall';
import { EXAM_HALL_B } from './examhall-b';
import { EXAM_HALL_C } from './examhall-c';
import { DEEP_END } from './deep-end';
import { EXPANSION_A } from './expansion-a';
import type { Discipline, QuestionSpec } from './types';

export const QUESTION_BANK: QuestionSpec[] = [
  ...CHEMISTRY, ...PHYSICS, ...QUANTUM,
  ...MATHEMATICS, ...ASTRONOMY, ...CURIOSITIES,
  ...FOUNDATIONS, ...FOUNDATIONS_B,
  ...EXAM_HALL, ...EXAM_HALL_B, ...EXAM_HALL_C,
  ...DEEP_END,
  ...EXPANSION_A,
];

export function byDiscipline(d: Discipline): QuestionSpec[] {
  return QUESTION_BANK.filter((x) => x.discipline === d);
}

export function byDifficulty(min: number, max: number): QuestionSpec[] {
  return QUESTION_BANK.filter((x) => x.difficulty >= min && x.difficulty <= max);
}

/** Pools below this are flagged `isSmallSet` and get a damped rarity curve. */
export const SMALL_SET_THRESHOLD = 20;

export * from './types';
