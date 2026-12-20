import { describe, it, expect } from 'vitest';
import { normalize, sameAnswer } from '@/lib/engine/normalize';

describe('case, whitespace, punctuation', () => {
  it('folds case and collapses whitespace', () => {
    expect(normalize('  TAU   Neutrino ')).toBe('tau neutrino');
  });
  it('treats hyphen and space alike', () => {
    expect(normalize('tau-neutrino')).toBe(normalize('tau neutrino'));
  });
  it('strips possessives', () => {
    expect(normalize("Schrödinger's cat")).toBe('schrodinger cat');
    expect(normalize('Schrodingers cat')).toBe('schrodinger cat');
  });
  it('drops leading articles but not a lone article-like word', () => {
    expect(normalize('the electron')).toBe('electron');
    expect(normalize('An alpha particle')).toBe('alpha particle');
  });
  it('is idempotent', () => {
    for (const s of ['Ångström', 'α-particle', "Schrödinger's cat", 'Nuclei']) {
      expect(normalize(normalize(s))).toBe(normalize(s));
    }
  });
});

describe('unicode and diacritics', () => {
  it('removes diacritics', () => {
    expect(normalize('Ångström')).toBe('angstrom');
    expect(normalize('Schrödinger')).toBe('schrodinger');
    expect(normalize('Poincaré')).toBe('poincare');
    expect(normalize('Møller')).toBe('moller');
    expect(normalize('Gödel')).toBe('godel');
    expect(normalize('Łukasiewicz')).toBe('lukasiewicz');
  });
  it('normalizes compatibility forms', () => {
    expect(normalize('ﬁbre')).toBe('fiber');
  });
});

describe('greek letters', () => {
  it('converts greek glyphs to english names', () => {
    expect(normalize('α-particle')).toBe('alpha particle');
    expect(normalize('β decay')).toBe('beta decay');
    expect(normalize('Ω baryon')).toBe('omega baryon');
    expect(normalize('μ-meson')).toBe('mu meson');
  });
  it('keeps adjacent greek letters separate', () => {
    expect(normalize('αβ')).toBe('alpha beta');
  });
  it('treats the micro sign and greek mu identically', () => {
    expect(normalize('\u00B5on')).toBe(normalize('\u03BCon'));
  });
  it('matches a typed-out greek name to its glyph', () => {
    expect(sameAnswer('α particle', 'alpha particle')).toBe(true);
  });
});

describe('spelling variants', () => {
  it('unifies UK/US element spellings', () => {
    expect(sameAnswer('aluminium', 'aluminum')).toBe(true);
    expect(sameAnswer('caesium', 'cesium')).toBe(true);
    expect(sameAnswer('sulphur', 'sulfur')).toBe(true);
    expect(sameAnswer('sulphuric acid', 'sulfuric acid')).toBe(true);
  });
  it('unifies general orthography', () => {
    expect(sameAnswer('colour charge', 'color charge')).toBe(true);
    expect(sameAnswer('centre of mass', 'center of mass')).toBe(true);
  });
  it('applies variants only as whole words', () => {
    // "sulphur"->"sulfur" must not corrupt an unrelated token
    expect(normalize('phosphorus')).toBe('phosphorus');
  });
});

describe('plurals', () => {
  it('singularizes regular plurals', () => {
    expect(sameAnswer('quarks', 'quark')).toBe(true);
    expect(sameAnswer('neutrinos', 'neutrino')).toBe(true);
    expect(sameAnswer('galaxies', 'galaxy')).toBe(true);
  });
  it('singularizes irregular scientific plurals', () => {
    expect(sameAnswer('nuclei', 'nucleus')).toBe(true);
    expect(sameAnswer('spectra', 'spectrum')).toBe(true);
    expect(sameAnswer('quanta', 'quantum')).toBe(true);
    expect(sameAnswer('matrices', 'matrix')).toBe(true);
  });
  it('refuses to mangle words that merely end in s', () => {
    expect(normalize('gas')).toBe('gas');
    expect(normalize('lens')).toBe('lens');
    expect(normalize('mass')).toBe('mass');
    expect(normalize('nucleus')).toBe('nucleus');
    expect(normalize('analysis')).toBe('analysis');
    expect(normalize('higgs')).toBe('higgs');
  });
});

describe('COLLISION SAFETY — near-identical terms must stay distinct', () => {
  const collisions: Array<[string, string]> = [
    ['proton', 'photon'],
    ['alkane', 'alkene'],
    ['alkene', 'alkyne'],
    ['alkane', 'alkyne'],
    ['nitrite', 'nitrate'],
    ['sulfite', 'sulfate'],
    ['muon', 'gluon'],
    ['radium', 'radon'],
    ['fluorine', 'fluorene'],
    ['ferrous', 'ferric'],
    ['neutron', 'neutrino'],
    ['boson', 'baryon'],
    ['lepton', 'nucleon'],
    ['isotope', 'isotone'],
    ['isotope', 'isobar'],
    ['selenium', 'cerium'],
    ['phosphorus trichloride', 'phosphorus pentachloride'],
    ['chlorate', 'chlorite'],
    ['chloride', 'chlorate'],
    ['osmium', 'osmium tetroxide'],
    ['adiabatic', 'diabatic'],
    ['covalent', 'coherent'],
    ['fission', 'fusion'],
    ['anode', 'cathode'],
    ['cation', 'anion'],
    ['mole', 'molecule'],
    ['affinity', 'infinity'],
    ['hadron', 'hadrons collider'],
  ];
  for (const [a, b] of collisions) {
    it(`"${a}" !== "${b}"`, () => {
      expect(normalize(a)).not.toBe(normalize(b));
      expect(sameAnswer(a, b)).toBe(false);
    });
  }
});

describe('degenerate input', () => {
  it('returns empty for empty-ish input', () => {
    expect(normalize('')).toBe('');
    expect(normalize('   ')).toBe('');
    expect(normalize('!!!')).toBe('');
    expect(normalize('---')).toBe('');
  });
  it('never reports empty strings as equal answers', () => {
    expect(sameAnswer('', '')).toBe(false);
    expect(sameAnswer('!!', '??')).toBe(false);
  });
  it('tolerates non-strings', () => {
    expect(normalize(undefined as unknown as string)).toBe('');
    expect(normalize(null as unknown as string)).toBe('');
  });
});
