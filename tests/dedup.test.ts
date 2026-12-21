import { describe, expect, it } from 'vitest';
import { QUESTION_BANK } from '../src/data/questions/index';
import { normalize } from '../src/lib/engine/normalize';

/**
 * Near-duplicate detection across the whole bank.
 *
 * Two prompts are a problem when a player cannot tell them apart, or when one
 * pool is mostly a subset of another: both make the rarity scale meaningless,
 * because the same answer would carry two different frequencies.
 *
 * Neither measure is an automatic reject. Short prompts of the form "Name a
 * type of X" collide on word overlap no matter how unrelated the subjects are,
 * so a flag means "a human looked at this", recorded in REVIEWED below with
 * the reason. An unreviewed flag fails.
 */

// Pool similarity is measured symmetrically (Jaccard), not as a fraction of
// the smaller pool. A narrow filter over a shared reference table -- every
// actinide is an element -- is a SUBSET, not a duplicate: the broader prompt
// says so in its own wording, the two carry different priors, and rarity is
// computed per question. Containment therefore has to score low, and only
// mutual resemblance scores high.
const POOL_JACCARD = 0.6;

// Prompt wording alone proves nothing: "Name a type of cloud" and "Name a type
// of wave" collide on the only two long words they have. A wording collision
// counts only when the pools also share real ground.
const PROMPT_JACCARD = 0.5;
const PROMPT_MIN_POOL_JACCARD = 0.2;

/**
 * Pairs a human has examined, with the reason. Order-independent.
 *
 * Two kinds appear here, and the distinction is the point:
 *
 *   ACCEPTED  - a subset relation, or an overlap forced by the subject itself.
 *               Nearly every synthetic element also lacks a stable isotope;
 *               that is nuclear physics, not careless authoring.
 *
 *   DEBT      - genuine duplication that predates this test and is recorded in
 *               KNOWN_ISSUES.md. Exempted so the gate still protects against
 *               NEW duplication, not to make the problem invisible.
 */
const REVIEWED: Array<[string, string, string]> = [
  // --- accepted
  ['phys.particle-elementary', 'phys.particle-boson',
    'ACCEPTED: subset. Every elementary boson is an elementary particle; the broader prompt says so. Pool Jaccard 0.29.'],
  ['chem.element-synthetic', 'chem.element-no-stable-isotope',
    'ACCEPTED: intrinsic. Synthetic elements have no stable isotopes, as a fact about nuclei. Inflating either pool to separate them would mean inventing elements.'],
  ['chem.element-synthetic', 'chem.element-post1950',
    'ACCEPTED: intrinsic. Elements first made after 1950 are almost exactly the synthetic ones. Same reason.'],
  ['math.fields-medal-area', 'found.math-branch',
    'ACCEPTED: tier 7 against tier 1 over the same subject at different depth. Pool Jaccard 0.26, flagged on wording.'],

  // --- debt, logged in KNOWN_ISSUES.md
  ['phys.dimensionless-number', 'exam.cur.dimensionless-number',
    'DEBT: pool Jaccard 0.91. Effectively the same question twice, in two disciplines. Needs one of the two reworked or removed.'],
  ['phys.si-derived', 'found.si-unit-person',
    'DEBT: pool Jaccard 0.68. Most coherent derived SI units are named after people, so the two prompts land on almost the same list.'],
  ['astro.transient-event', 'exam.astro.transient',
    'DEBT: identical prompt wording (Jaccard 1.00), pool Jaccard 0.41. One of the pair should go.'],
  ['phys.decay-mode', 'exam.phys.radiation-decay',
    'DEBT: prompt 0.67, pool Jaccard 0.45, 83 percent of the smaller pool shared.'],
  ['qm.entanglement-concept', 'exam.qm.information',
    'DEBT: prompt 0.56, pool Jaccard 0.37. Quantum information asked twice at adjacent depth.'],
  ['exam.astro.observatory', 'astro.telescope-observatory',
    'DEBT: the tier 4 and tier 7 observatory prompts ask the same thing. Below the pool threshold now, kept listed because it belongs with the group above.'],
];

const reviewed = new Set(REVIEWED.map(([x, y]) => [x, y].sort().join('|')));

const significantWords = (s: string): Set<string> =>
  new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2));

const jaccard = (x: Set<string>, y: Set<string>): number => {
  let shared = 0;
  for (const v of x) if (y.has(v)) shared += 1;
  return shared / (x.size + y.size - shared);
};

describe('bank-wide duplication', () => {
  const pools = new Map(
    QUESTION_BANK.map((q) => [q.id, new Set(q.answers.map((an) => normalize(an.canonical)))]),
  );
  const prompts = new Map(QUESTION_BANK.map((q) => [q.id, significantWords(q.prompt)]));

  it('has no unreviewed near-duplicate prompt or answer pool', () => {
    const unreviewed: string[] = [];

    for (let i = 0; i < QUESTION_BANK.length; i += 1) {
      for (let j = i + 1; j < QUESTION_BANK.length; j += 1) {
        const a = QUESTION_BANK[i]!.id;
        const b = QUESTION_BANK[j]!.id;
        if (reviewed.has([a, b].sort().join('|'))) continue;

        const pj = jaccard(prompts.get(a)!, prompts.get(b)!);

        const pa = pools.get(a)!;
        const pb = pools.get(b)!;
        let shared = 0;
        for (const v of pa) if (pb.has(v)) shared += 1;
        const poolJ = shared / (pa.size + pb.size - shared);
        const contained = shared / Math.min(pa.size, pb.size);

        const duplicate = poolJ >= POOL_JACCARD
          || (pj >= PROMPT_JACCARD && poolJ >= PROMPT_MIN_POOL_JACCARD);

        if (duplicate) {
          unreviewed.push(
            `${a} vs ${b}: prompt=${pj.toFixed(2)} poolJaccard=${poolJ.toFixed(2)} contained=${(contained * 100).toFixed(0)}% (${shared} shared)`,
          );
        }
      }
    }

    expect(unreviewed, unreviewed.join('\n')).toEqual([]);
  });

  it('gives every question a unique id', () => {
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const q of QUESTION_BANK) {
      if (seen.has(q.id)) duplicates.push(q.id);
      seen.add(q.id);
    }
    expect(duplicates).toEqual([]);
  });

  it('never repeats a normalized canonical answer within one pool', () => {
    const offenders: string[] = [];
    for (const q of QUESTION_BANK) {
      const seen = new Set<string>();
      for (const an of q.answers) {
        const key = normalize(an.canonical);
        if (seen.has(key)) offenders.push(`${q.id}: ${an.canonical}`);
        seen.add(key);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps every reviewed exemption pointing at questions that still exist', () => {
    const ids = new Set(QUESTION_BANK.map((q) => q.id));
    const stale = REVIEWED
      .flatMap(([x, y]) => [x, y])
      .filter((id) => !ids.has(id));
    expect(stale, `stale exemptions: ${stale.join(', ')}`).toEqual([]);
  });
});
