import { normalize } from './normalize.js';

/**
 * QRILLION answer matching.
 *
 * The contract this file must never break:
 *
 *   1. A fuzzy match is NEVER silently accepted. If the engine suspects a typo
 *      it returns a `suggest` outcome naming ONE candidate and stops; the
 *      player must confirm. Accepting "proton" when the player typed "photon"
 *      would be worse than rejecting both.
 *   2. The response leaks nothing about the pool. A rejection says only that
 *      the answer was not accepted. It never lists near misses, never reports
 *      how many answers remain, and never confirms that a wrong answer was
 *      "close". The one exception is the explicit suggestion in (1), which
 *      names a string the player themselves almost typed.
 *   3. Matching is exact-first. Fuzzy logic only runs after every exact route
 *      has failed.
 */

export interface MatchCandidate {
  /** Answer.id */
  id: string;
  canonical: string;
  /** normalize(canonical) */
  normalized: string;
  /** Already-normalised accepted alternates. */
  aliases: string[];
}

export type MatchOutcome =
  | { kind: 'accepted'; candidate: MatchCandidate; via: 'canonical' | 'alias'; input: string }
  | { kind: 'suggest'; suggestion: string; candidateId: string; input: string }
  | { kind: 'rejected'; reason: 'empty' | 'unknown' | 'too-long'; input: string };

/** Longest input we will even consider. Guards the edit-distance loop. */
const MAX_INPUT_LENGTH = 120;

/**
 * Damerau-Levenshtein distance, capped. Returns `cap + 1` as soon as the true
 * distance is known to exceed `cap`, so the common case exits early.
 *
 * Transpositions are counted as one edit because "neturon" for "neutron" is a
 * single typing slip, not two.
 */
export function editDistance(a: string, b: string, cap = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > cap) return cap + 1;

  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;

  let prev2: number[] = [];
  let prev: number[] = Array.from({ length: bl + 1 }, (_, i) => i);
  let curr: number[] = new Array(bl + 1);

  for (let i = 1; i <= al; i += 1) {
    curr[0] = i;
    let rowMin = curr[0]!;
    for (let j = 1; j <= bl; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(
        curr[j - 1]! + 1,       // insertion
        prev[j]! + 1,           // deletion
        prev[j - 1]! + cost,    // substitution
      );
      // transposition
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2]! + cost);
      }
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    // Whole row already past the cap: the final value cannot come back under it.
    if (rowMin > cap) return cap + 1;
    prev2 = prev;
    prev = curr;
    curr = new Array(bl + 1);
  }
  return prev[bl]!;
}

/**
 * How many edits we tolerate before suggesting a correction, by token length.
 *
 * Deliberately strict. Scientific vocabulary is dense with one-letter
 * neighbours (radium/radon, muon/gluon, nitrite/nitrate, alkane/alkene), so a
 * generous threshold would turn a wrong answer into a free point. Words of
 * five characters or fewer get no fuzzy matching at all: at that length a
 * single edit is at least as likely to be a different real term as a typo.
 */
function toleranceFor(length: number): number {
  if (length <= 5) return 0;
  if (length <= 9) return 1;
  return 2;
}

/**
 * Terms that must NEVER be reachable from one another by fuzzy matching, even
 * if the edit distance is within tolerance. Each entry is a set of mutually
 * exclusive scientific terms. This is the backstop behind the distance
 * threshold, not a replacement for it.
 */
const EXCLUSIVE_GROUPS: string[][] = [
  ['proton', 'photon', 'phonon', 'polaron'],
  ['neutron', 'neutrino'],
  ['muon', 'gluon', 'meson', 'pion', 'kaon', 'boson', 'baryon', 'hadron', 'lepton', 'nucleon', 'exciton', 'magnon', 'plasmon'],
  ['alkane', 'alkene', 'alkyne', 'alkyl'],
  ['nitrite', 'nitrate'],
  ['sulfite', 'sulfate'],
  ['chlorite', 'chlorate', 'chloride', 'perchlorate', 'hypochlorite'],
  ['bromite', 'bromate', 'bromide'],
  ['iodite', 'iodate', 'iodide'],
  ['phosphite', 'phosphate'],
  ['radium', 'radon', 'rhodium', 'rhenium'],
  ['fluorine', 'fluorene', 'fluorite'],
  ['ferrous', 'ferric'],
  ['cuprous', 'cupric'],
  ['selenium', 'cerium', 'cesium', 'caesium', 'barium', 'berkelium', 'beryllium'],
  ['isotope', 'isotone', 'isobar', 'isomer'],
  ['fission', 'fusion'],
  ['anode', 'cathode'],
  ['cation', 'anion'],
  ['adiabatic', 'diabatic', 'diamagnetic', 'paramagnetic'],
  ['isothermal', 'isobaric', 'isochoric', 'isentropic', 'isenthalpic'],
  ['curium', 'cerium', 'cesium', 'cadmium', 'calcium'],
  ['thorium', 'thulium', 'titanium', 'thallium'],
  ['osmium', 'holmium', 'ossium'],
  ['erbium', 'terbium', 'ytterbium', 'yttrium'],
  ['niobium', 'nobelium'],
  ['iridium', 'indium', 'iodine'],
  ['gallium', 'thallium', 'gadolinium'],
  ['zirconium', 'zinc'],
  ['lutetium', 'lanthanum'],
  ['samarium', 'scandium'],
  ['boson', 'bison'],
  ['graphite', 'graphene'],
  ['alpha decay', 'beta decay', 'gamma decay'],
  ['spiral galaxy', 'barred spiral galaxy', 'elliptical galaxy', 'irregular galaxy', 'lenticular galaxy'],
  ['nova', 'supernova', 'hypernova', 'kilonova'],
  ['white dwarf', 'black dwarf', 'brown dwarf', 'red dwarf'],
  ['hertz', 'henry'],
  ['weber', 'watt'],
  ['siemens', 'sievert'],
  ['gray', 'gram'],
  ['mole', 'molecule', 'molality', 'molarity'],
  ['pico', 'peta', 'pi'],
  ['nano', 'nona'],
  ['zepto', 'zetta'],
  ['yocto', 'yotta'],
  ['ronto', 'ronna'],
  ['quecto', 'quetta'],
  ['atto', 'otto'],
  ['femto', 'fermi'],
  ['deca', 'deci'],
  ['centi', 'cent'],
  ['milli', 'micro', 'mega', 'meta'],
];

/** term -> index of its exclusive group. Built once. */
const EXCLUSIVE_INDEX: Map<string, number> = (() => {
  const m = new Map<string, number>();
  EXCLUSIVE_GROUPS.forEach((group, i) => {
    for (const term of group) m.set(normalize(term), i);
  });
  return m;
})();

/**
 * True when `input` and `target` belong to different members of the same
 * exclusive group, i.e. they are distinct scientific terms that merely look
 * alike. Such a pair must never be fuzzy-bridged.
 */
export function isExclusivePair(input: string, target: string): boolean {
  if (input === target) return false;
  const gi = EXCLUSIVE_INDEX.get(input);
  if (gi === undefined) return false;
  return EXCLUSIVE_INDEX.get(target) === gi;
}

/**
 * Match one submission against a question's pool.
 *
 * `confirmedSuggestion` is the exact string the player was offered and
 * accepted. Passing it bypasses the suggestion step for that string only, so
 * a correction is always an explicit, informed act by the player.
 */
export function matchAnswer(
  rawInput: string,
  pool: MatchCandidate[],
  confirmedSuggestion?: string,
): MatchOutcome {
  const input = typeof rawInput === 'string' ? rawInput : '';

  if (input.length > MAX_INPUT_LENGTH) {
    return { kind: 'rejected', reason: 'too-long', input };
  }

  const key = normalize(input);
  if (!key) return { kind: 'rejected', reason: 'empty', input };

  // ---- 1. exact canonical ------------------------------------------------
  for (const c of pool) {
    if (c.normalized === key) {
      return { kind: 'accepted', candidate: c, via: 'canonical', input };
    }
  }

  // ---- 2. exact alias ----------------------------------------------------
  for (const c of pool) {
    if (c.aliases.includes(key)) {
      return { kind: 'accepted', candidate: c, via: 'alias', input };
    }
  }

  // ---- 3. a previously offered suggestion the player confirmed -----------
  if (confirmedSuggestion) {
    const ck = normalize(confirmedSuggestion);
    for (const c of pool) {
      if (c.normalized === ck || c.aliases.includes(ck)) {
        // Only honour it if the confirmed string really is a near neighbour of
        // what was typed. Otherwise a client could post any answer with any
        // `confirmedSuggestion` and walk straight past the pool.
        const d = editDistance(key, ck, 3);
        if (d <= Math.max(1, toleranceFor(Math.max(key.length, ck.length)))) {
          return { kind: 'accepted', candidate: c, via: 'canonical', input };
        }
      }
    }
  }

  // ---- 4. strict fuzzy: SUGGEST only, never accept -----------------------
  let best: { c: MatchCandidate; target: string; d: number } | null = null;

  for (const c of pool) {
    for (const target of [c.normalized, ...c.aliases]) {
      // Hard veto: distinct scientific terms that look alike.
      if (isExclusivePair(key, target)) continue;

      const tol = toleranceFor(Math.max(key.length, target.length));
      if (tol === 0) continue;

      const d = editDistance(key, target, tol);
      if (d > tol) continue;

      // A one-edit difference confined to the final characters is how most
      // of the -ite/-ate and -ous/-ic pairs differ. Require the shared prefix
      // to be short enough that this is plausibly a typo rather than a
      // different term.
      if (d > 0 && sharedPrefix(key, target) >= target.length - 2 && target.length > 6) {
        continue;
      }

      if (!best || d < best.d) best = { c, target, d };
    }
  }

  if (best && best.d > 0) {
    // Ambiguity veto: if a second, different answer sits at the same distance,
    // we cannot know which was meant, so we suggest nothing at all.
    let ties = 0;
    for (const c of pool) {
      for (const target of [c.normalized, ...c.aliases]) {
        if (isExclusivePair(key, target)) continue;
        const tol = toleranceFor(Math.max(key.length, target.length));
        if (tol === 0) continue;
        if (editDistance(key, target, tol) === best.d && c.id !== best.c.id) ties += 1;
      }
    }
    if (ties === 0) {
      return {
        kind: 'suggest',
        suggestion: best.c.canonical,
        candidateId: best.c.id,
        input,
      };
    }
  }

  return { kind: 'rejected', reason: 'unknown', input };
}

function sharedPrefix(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i += 1;
  return i;
}

/**
 * The only shape the server is allowed to send a client during a live round.
 * Note what is absent: no candidate list, no pool size, no "close" flag.
 */
export interface PublicMatchResult {
  accepted: boolean;
  /** Present only on a `suggest` outcome. */
  suggestion?: string;
}

export function toPublic(outcome: MatchOutcome): PublicMatchResult {
  if (outcome.kind === 'accepted') return { accepted: true };
  if (outcome.kind === 'suggest') return { accepted: false, suggestion: outcome.suggestion };
  return { accepted: false };
}
