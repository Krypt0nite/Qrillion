import {
  ELEMENTS, ELEMENT_ALIASES, familiarity,
  type ChemElement,
} from '../reference/elements.js';
import { PARTICLES, type Particle } from '../reference/particles.js';
import { REACTIONS, type NamedReaction } from '../reference/reactions.js';
import { SI_BASE, SI_DERIVED, CONSTANTS } from '../reference/si.js';
import type { AnswerSpec, QuestionSpec, Discipline, SourceRef } from './types.js';
import { SRC } from './types.js';

/**
 * Builders that turn a verified reference table into a question's answer pool.
 *
 * Deriving beats retyping: the pool cannot drift from the reference data, the
 * inclusion rule and the filter are literally the same predicate, and a prompt
 * can never accidentally accept an answer that fails its own criteria.
 */

export function elementAnswers(
  filter: (e: ChemElement) => boolean,
  traps: string[] = [],
): AnswerSpec[] {
  const trapSet = new Set(traps.map((t) => t.toLowerCase()));
  return ELEMENTS.filter(filter).map((e) => ({
    canonical: e.name,
    aliases: [e.symbol, ...(ELEMENT_ALIASES[e.name] ?? [])],
    description: describeElement(e),
    sources: [SRC.iupac, SRC.rsc],
    prior: familiarity(e),
    wiki: e.name,
    trap: trapSet.has(e.name.toLowerCase()) || trapSet.has(e.symbol.toLowerCase()),
  }));
}

function describeElement(e: ChemElement): string {
  const when = e.discovered === 0 ? 'known since antiquity' : `first recognised in ${e.discovered}`;
  const occ = e.occurrence === 'synthetic'
    ? 'Synthetic.'
    : e.occurrence === 'decay'
      ? 'Occurs in nature only as a decay product or in traces.'
      : '';
  const rad = e.radioactive ? ' Has no stable isotopes.' : '';
  return `${e.name} (${e.symbol}), atomic number ${e.z}, ${e.category}, ${e.block}-block, period ${e.period} — ${when}. ${occ}${rad}`.replace(/\s+/g, ' ').trim();
}

export function particleAnswers(
  filter: (p: Particle) => boolean,
  priorOf: (p: Particle) => number,
  traps: string[] = [],
): AnswerSpec[] {
  const trapSet = new Set(traps.map((t) => t.toLowerCase()));
  return PARTICLES.filter(filter).map((p) => ({
    canonical: p.name,
    aliases: p.aliases,
    description: p.description,
    sources: [SRC.pdg],
    prior: priorOf(p),
    wiki: p.name,
    trap: trapSet.has(p.name.toLowerCase()),
  }));
}

export function reactionAnswers(
  filter: (r: NamedReaction) => boolean = () => true,
  traps: string[] = [],
): AnswerSpec[] {
  const trapSet = new Set(traps.map((t) => t.toLowerCase()));
  // Tier 1 reactions are drilled in every syllabus, so many players name them;
  // tier 3 appear mostly in specialist courses.
  const priorByTier = { 1: 9, 2: 3, 3: 0.8 } as const;
  return REACTIONS.filter(filter).map((r) => ({
    canonical: r.name,
    aliases: r.aliases,
    description: `${r.description}${r.year ? ` First reported ${r.year}.` : ''}`,
    sources: [SRC.kurti, SRC.goldbook],
    prior: priorByTier[r.tier],
    wiki: r.name,
    trap: trapSet.has(r.name.toLowerCase()),
  }));
}

export function siAnswers(kind: 'base' | 'derived-special', traps: string[] = []): AnswerSpec[] {
  const trapSet = new Set(traps.map((t) => t.toLowerCase()));
  const pool = kind === 'base' ? SI_BASE : SI_DERIVED;
  // Units met daily are named far more often than the katal or the steradian.
  const common = new Set(['Metre', 'Kilogram', 'Second', 'Newton', 'Joule', 'Watt', 'Volt', 'Hertz', 'Pascal', 'Ampere', 'Kelvin', 'Mole', 'Ohm']);
  return pool.map((u) => ({
    canonical: u.name,
    aliases: [u.symbol, ...u.aliases],
    description: `${u.description} Quantity: ${u.quantity}.`,
    sources: [SRC.bipm],
    prior: common.has(u.name) ? 8 : 1.5,
    wiki: u.name,
    trap: trapSet.has(u.name.toLowerCase()),
  }));
}

export function constantAnswers(traps: string[] = []): AnswerSpec[] {
  const trapSet = new Set(traps.map((t) => t.toLowerCase()));
  const common = new Set(['Speed of light in vacuum', 'Planck constant', 'Gravitational constant', 'Avogadro constant', 'Boltzmann constant', 'Elementary charge']);
  return CONSTANTS.map((c) => ({
    canonical: c.name,
    aliases: [c.symbol, ...c.aliases],
    description: `${c.description} Value: ${c.value}.${c.exact ? ' Exact by definition.' : ''}`,
    sources: [SRC.codata],
    prior: common.has(c.name) ? 10 : 1.5,
    wiki: c.name,
    trap: trapSet.has(c.name.toLowerCase()),
  }));
}

/** Assemble a QuestionSpec with less ceremony. */
export function q(
  id: string,
  discipline: Discipline,
  difficulty: QuestionSpec['difficulty'],
  prompt: string,
  inclusion: string,
  exclusion: string,
  answers: AnswerSpec[],
  sources?: SourceRef[],
  notes?: string,
): QuestionSpec {
  return { id, discipline, difficulty, prompt, inclusion, exclusion, answers, sources, notes };
}
