import { describe, it, expect } from 'vitest';
import { matchAnswer, editDistance, isExclusivePair, toPublic, type MatchCandidate } from '@/lib/engine/match';
import { normalize } from '@/lib/engine/normalize';

/** Build a pool the way the server does, from canonical + alias strings. */
function pool(...entries: Array<[string, ...string[]]>): MatchCandidate[] {
  return entries.map(([canonical, ...aliases], i) => ({
    id: `a${i}`,
    canonical,
    normalized: normalize(canonical),
    aliases: aliases.map((x) => normalize(x)),
  }));
}

const PARTICLES = pool(
  ['Tau neutrino', 'nu tau'],
  ['Electron', 'e-'],
  ['Muon', 'mu lepton'],
  ['Photon', 'gamma'],
  ['Omega baryon', 'omega minus'],
  ['Higgs boson', 'higgs'],
);

const ELEMENTS = pool(
  ['Radium', 'Ra'],
  ['Radon', 'Rn'],
  ['Aluminium', 'Al', 'aluminum'],
  ['Caesium', 'Cs', 'cesium'],
  ['Tungsten', 'W', 'wolfram'],
  ['Technetium', 'Tc'],
);

describe('exact canonical matching', () => {
  it('accepts the canonical form', () => {
    const r = matchAnswer('Tau neutrino', PARTICLES);
    expect(r.kind).toBe('accepted');
    if (r.kind === 'accepted') {
      expect(r.candidate.canonical).toBe('Tau neutrino');
      expect(r.via).toBe('canonical');
    }
  });
  it('is case and spacing insensitive', () => {
    expect(matchAnswer('  TAU   NEUTRINO ', PARTICLES).kind).toBe('accepted');
    expect(matchAnswer('tau-neutrino', PARTICLES).kind).toBe('accepted');
  });
  it('accepts a greek glyph form', () => {
    expect(matchAnswer('\u03A9 baryon', PARTICLES).kind).toBe('accepted');
  });
  it('accepts a plural', () => {
    expect(matchAnswer('electrons', PARTICLES).kind).toBe('accepted');
  });
});

describe('alias matching', () => {
  it('accepts a declared alias', () => {
    const r = matchAnswer('nu tau', PARTICLES);
    expect(r.kind).toBe('accepted');
    if (r.kind === 'accepted') expect(r.via).toBe('alias');
  });
  it('accepts a chemical symbol', () => {
    const r = matchAnswer('Tc', ELEMENTS);
    expect(r.kind).toBe('accepted');
    if (r.kind === 'accepted') expect(r.candidate.canonical).toBe('Technetium');
  });
  it('accepts both UK and US element spellings', () => {
    expect(matchAnswer('aluminum', ELEMENTS).kind).toBe('accepted');
    expect(matchAnswer('aluminium', ELEMENTS).kind).toBe('accepted');
    expect(matchAnswer('cesium', ELEMENTS).kind).toBe('accepted');
    expect(matchAnswer('caesium', ELEMENTS).kind).toBe('accepted');
  });
  it('accepts a historical alias', () => {
    const r = matchAnswer('wolfram', ELEMENTS);
    expect(r.kind).toBe('accepted');
    if (r.kind === 'accepted') expect(r.candidate.canonical).toBe('Tungsten');
  });
});

describe('COLLISION SAFETY — a different real term is never accepted', () => {
  it('never bridges radium and radon', () => {
    const r = matchAnswer('radon', pool(['Radium', 'Ra']));
    expect(r.kind).not.toBe('accepted');
    if (r.kind === 'suggest') throw new Error('must not even suggest radium for radon');
  });
  it('never bridges proton and photon', () => {
    const r = matchAnswer('proton', pool(['Photon', 'gamma']));
    expect(r.kind).toBe('rejected');
  });
  it('never bridges muon and gluon', () => {
    expect(matchAnswer('gluon', pool(['Muon'])).kind).toBe('rejected');
    expect(matchAnswer('muon', pool(['Gluon'])).kind).toBe('rejected');
  });
  it('never bridges nitrite and nitrate', () => {
    expect(matchAnswer('nitrite', pool(['Nitrate'])).kind).toBe('rejected');
    expect(matchAnswer('nitrate', pool(['Nitrite'])).kind).toBe('rejected');
  });
  it('never bridges alkane, alkene and alkyne', () => {
    expect(matchAnswer('alkene', pool(['Alkane'])).kind).toBe('rejected');
    expect(matchAnswer('alkyne', pool(['Alkene'])).kind).toBe('rejected');
  });
  it('never bridges ferrous and ferric', () => {
    expect(matchAnswer('ferric', pool(['Ferrous'])).kind).toBe('rejected');
  });
  it('never bridges fluorine and fluorene', () => {
    expect(matchAnswer('fluorene', pool(['Fluorine'])).kind).toBe('rejected');
  });
  it('never bridges neutron and neutrino', () => {
    expect(matchAnswer('neutrino', pool(['Neutron'])).kind).toBe('rejected');
  });
  it('never bridges graphite and graphene', () => {
    expect(matchAnswer('graphene', pool(['Graphite'])).kind).toBe('rejected');
  });
  it('never bridges the SI prefixes zetta and zepto', () => {
    expect(matchAnswer('zepto', pool(['Zetta'])).kind).toBe('rejected');
    expect(matchAnswer('yocto', pool(['Yotta'])).kind).toBe('rejected');
  });
  it('never bridges hertz and henry', () => {
    expect(matchAnswer('henry', pool(['Hertz'])).kind).toBe('rejected');
  });
  it('never bridges nova variants', () => {
    expect(matchAnswer('kilonova', pool(['Hypernova'])).kind).toBe('rejected');
  });
  it('rejects a short word one edit from a pool entry', () => {
    // length <= 5 gets zero fuzzy tolerance
    expect(matchAnswer('moon', pool(['Muon'])).kind).toBe('rejected');
    expect(matchAnswer('gray', pool(['Gram'])).kind).toBe('rejected');
  });
  it('isExclusivePair is symmetric and ignores identity', () => {
    expect(isExclusivePair('radium', 'radon')).toBe(true);
    expect(isExclusivePair('radon', 'radium')).toBe(true);
    expect(isExclusivePair('radium', 'radium')).toBe(false);
    expect(isExclusivePair('radium', 'electron')).toBe(false);
  });
});

describe('typo handling — suggest, never auto-accept', () => {
  it('suggests a correction for a clear typo', () => {
    const r = matchAnswer('neutrno', pool(['Neutrino']));
    expect(r.kind).toBe('suggest');
    if (r.kind === 'suggest') expect(r.suggestion).toBe('Neutrino');
  });
  it('handles a transposition as one edit', () => {
    expect(editDistance('neturino', 'neutrino')).toBe(1);
    const r = matchAnswer('neturino', pool(['Neutrino']));
    expect(r.kind).toBe('suggest');
  });
  it('a suggestion is NOT a point until confirmed', () => {
    const r = matchAnswer('neutrno', pool(['Neutrino']));
    expect(r.kind).not.toBe('accepted');
  });
  it('accepts once the player confirms the suggestion', () => {
    const p = pool(['Neutrino']);
    const first = matchAnswer('neutrno', p);
    expect(first.kind).toBe('suggest');
    if (first.kind !== 'suggest') return;
    const second = matchAnswer('neutrno', p, first.suggestion);
    expect(second.kind).toBe('accepted');
  });
  it('refuses a confirmation that is not near what was typed', () => {
    // a client trying to post any answer with a forged confirmation
    const r = matchAnswer('zzzz', pool(['Neutrino']), 'Neutrino');
    expect(r.kind).not.toBe('accepted');
  });
  it('suggests nothing when two different answers are equally close', () => {
    const p = pool(['Erbium'], ['Terbium']);
    const r = matchAnswer('xerbium', p);
    expect(r.kind).toBe('rejected');
  });
});

describe('rejection and leakage', () => {
  it('rejects empty and punctuation-only input', () => {
    expect(matchAnswer('', PARTICLES).kind).toBe('rejected');
    expect(matchAnswer('   ', PARTICLES).kind).toBe('rejected');
    expect(matchAnswer('???', PARTICLES).kind).toBe('rejected');
  });
  it('rejects absurdly long input without hanging', () => {
    const r = matchAnswer('x'.repeat(5000), PARTICLES);
    expect(r.kind).toBe('rejected');
    if (r.kind === 'rejected') expect(r.reason).toBe('too-long');
  });
  it('rejects a plainly wrong answer', () => {
    expect(matchAnswer('banana', PARTICLES).kind).toBe('rejected');
  });
  it('the public payload leaks no pool information', () => {
    const r = toPublic(matchAnswer('banana', PARTICLES));
    expect(r).toEqual({ accepted: false });
    expect(Object.keys(r)).toEqual(['accepted']);
  });
  it('the public payload for a hit reveals only acceptance', () => {
    const r = toPublic(matchAnswer('Electron', PARTICLES));
    expect(r).toEqual({ accepted: true });
  });
  it('the public payload for a suggestion carries only that one string', () => {
    const r = toPublic(matchAnswer('neutrno', pool(['Neutrino'], ['Electron'], ['Photon'])));
    expect(r.accepted).toBe(false);
    expect(r.suggestion).toBe('Neutrino');
    expect(Object.keys(r).sort()).toEqual(['accepted', 'suggestion']);
  });
  it('tolerates non-string input', () => {
    expect(matchAnswer(undefined as unknown as string, PARTICLES).kind).toBe('rejected');
    expect(matchAnswer(null as unknown as string, PARTICLES).kind).toBe('rejected');
    expect(matchAnswer(42 as unknown as string, PARTICLES).kind).toBe('rejected');
  });
  it('handles an empty pool without throwing', () => {
    expect(matchAnswer('electron', []).kind).toBe('rejected');
  });
});

describe('editDistance', () => {
  it('is zero for identical strings', () => {
    expect(editDistance('abc', 'abc')).toBe(0);
  });
  it('counts single edits', () => {
    expect(editDistance('abc', 'abd')).toBe(1);
    expect(editDistance('abc', 'ab')).toBe(1);
    expect(editDistance('ab', 'abc')).toBe(1);
  });
  it('counts a transposition as one', () => {
    expect(editDistance('ab', 'ba')).toBe(1);
  });
  it('respects the cap', () => {
    expect(editDistance('abcdef', 'zzzzzz', 2)).toBeGreaterThan(2);
  });
  it('handles empty strings', () => {
    expect(editDistance('', '')).toBe(0);
    expect(editDistance('', 'ab', 5)).toBe(2);
    expect(editDistance('ab', '', 5)).toBe(2);
  });
});
