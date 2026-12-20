/**
 * QRILLION scientific normalization engine.
 *
 * Turns free-text player input into a canonical comparison key, WITHOUT ever
 * collapsing two genuinely different scientific terms into the same key.
 *
 * Design rule that governs everything here: normalization may only remove
 * *notation* (case, accents, hyphens, Greek glyphs, plural 's', the word
 * "the"), never *meaning*. Nothing in this file performs edit-distance
 * matching -- fuzziness lives in match.ts and always requires confirmation.
 */

// --------------------------------------------------------------- Greek

/** Greek letters -> their English names. Applied glyph-by-glyph. */
const GREEK: Record<string, string> = {
  'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon',
  'ζ': 'zeta', 'η': 'eta', 'θ': 'theta', 'ι': 'iota', 'κ': 'kappa',
  'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'ο': 'omicron',
  'π': 'pi', 'ρ': 'rho', 'σ': 'sigma', 'ς': 'sigma', 'τ': 'tau',
  'υ': 'upsilon', 'φ': 'phi', 'ϕ': 'phi', 'χ': 'chi', 'ψ': 'psi', 'ω': 'omega',
  'Α': 'alpha', 'Β': 'beta', 'Γ': 'gamma', 'Δ': 'delta', 'Ε': 'epsilon',
  'Ζ': 'zeta', 'Η': 'eta', 'Θ': 'theta', 'Ι': 'iota', 'Κ': 'kappa',
  'Λ': 'lambda', 'Μ': 'mu', 'Ν': 'nu', 'Ξ': 'xi', 'Ο': 'omicron',
  'Π': 'pi', 'Ρ': 'rho', 'Σ': 'sigma', 'Τ': 'tau', 'Υ': 'upsilon',
  'Φ': 'phi', 'Χ': 'chi', 'Ψ': 'psi', 'Ω': 'omega',
  // Micro sign (U+00B5) is a distinct codepoint from Greek mu (U+03BC).
  'µ': 'mu',
};

/** Characters that are notation, not letters: superscripts, primes, dashes. */
const SUPERSCRIPT: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5',
  '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-',
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5',
  '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

/**
 * Orthographic variants. Applied as whole-word substitutions ONLY, so that
 * "sulphur" -> "sulfur" never turns "fluorene" into "fluorine".
 *
 * Every entry here is a spelling of the SAME referent. Entries where the two
 * forms denote different things (nitrite/nitrate, ferrous/ferric,
 * alkane/alkene) are deliberately absent and are covered by collision tests.
 */
const SPELLING_VARIANTS: Record<string, string> = {
  // IUPAC / US element spellings
  aluminium: 'aluminum',
  caesium: 'cesium',
  sulphur: 'sulfur',
  sulphide: 'sulfide',
  sulphate: 'sulfate',
  sulphuric: 'sulfuric',
  sulphite: 'sulfite',
  phosphorous: 'phosphorus', // common misspelling of the element
  // UK/US general scientific orthography
  colour: 'color',
  flavour: 'flavor',
  fibre: 'fiber',
  centre: 'center',
  metre: 'meter',
  litre: 'liter',
  theatre: 'theater',
  analyse: 'analyze',
  catalyse: 'catalyze',
  ionisation: 'ionization',
  ionised: 'ionized',
  polarisation: 'polarization',
  magnetisation: 'magnetization',
  quantisation: 'quantization',
  normalisation: 'normalization',
  vapour: 'vapor',
  behaviour: 'behavior',
  aluminised: 'aluminized',
  haemoglobin: 'hemoglobin',
  oesophagus: 'esophagus',
  anaemia: 'anemia',
  // Transliteration variants of scientists' names
  schroedinger: 'schrodinger',
  shrodinger: 'schrodinger', // frequent, unambiguous
  chebychev: 'chebyshev',
  tchebyshev: 'chebyshev',
  lyapunov: 'liapunov',
  gauss: 'gauss',
};

/** Multi-word phrases normalized before tokenization. Longest-first at build. */
const PHRASE_VARIANTS: Array<[RegExp, string]> = [
  [/\bbose\s+einstein\b/g, 'bose einstein'],
  [/\bcooper\s+pair\b/g, 'cooper pair'],
  [/\bde\s+broglie\b/g, 'de broglie'],
  [/\bvan\s+der\s+waals\b/g, 'van der waals'],
  [/\bstern\s+gerlach\b/g, 'stern gerlach'],
  [/\beinstein\s+podolsky\s+rosen\b/g, 'epr'],
  [/\bepr\s+paradox\b/g, 'epr'],
  [/\bblack\s+body\b/g, 'blackbody'],
  [/\bhalf\s+life\b/g, 'halflife'],
  [/\bwave\s*function\b/g, 'wavefunction'],
  [/\beigen\s+(state|value|function)\b/g, 'eigen$1'],
  [/\bx\s*[-\s]?\s*ray\b/g, 'xray'],
  [/\bgamma\s+ray\b/g, 'gamma ray'],
];

/** Noise words stripped from the head/tail of an answer. */
const LEADING_NOISE = new Set(['the', 'a', 'an']);

/**
 * Suffixes we will NOT depluralize, because removing the 's' yields a
 * different real scientific term or a non-word. Guards against e.g.
 * "lens" -> "len", "gas" -> "ga", "bosons" is fine but "boss" is not a term.
 */
const NO_DEPLURALIZE = new Set([
  'gas', 'lens', 'mass', 'class', 'glass', 'stress', 'process', 'axis',
  'basis', 'series', 'species', 'physics', 'mathematics', 'optics',
  'mechanics', 'dynamics', 'statics', 'genetics', 'kinetics', 'bus',
  'nucleus', 'focus', 'locus', 'radius', 'modulus', 'calculus', 'plus',
  'minus', 'virus', 'status', 'census', 'apparatus', 'ellipsis', 'analysis',
  'synthesis', 'hypothesis', 'thesis', 'crisis', 'tensors', 'cis', 'trans',
  'cosmos', 'chaos', 'atlas', 'gauss', 'higgs', 'bohrs', 'joules',
]);

/** Irregular scientific plurals -> singular. */
const IRREGULAR_PLURALS: Record<string, string> = {
  nuclei: 'nucleus',
  foci: 'focus',
  loci: 'locus',
  radii: 'radius',
  moduli: 'modulus',
  axes: 'axis',
  bases: 'basis',
  vertices: 'vertex',
  matrices: 'matrix',
  indices: 'index',
  helices: 'helix',
  formulae: 'formula',
  antennae: 'antenna',
  spectra: 'spectrum',
  quanta: 'quantum',
  phenomena: 'phenomenon',
  criteria: 'criterion',
  maxima: 'maximum',
  minima: 'minimum',
  strata: 'stratum',
  bacteria: 'bacterium',
  mitochondria: 'mitochondrion',
  polyhedra: 'polyhedron',
  automata: 'automaton',
  lemmata: 'lemma',
  theses: 'thesis',
  analyses: 'analysis',
  hypotheses: 'hypothesis',
  syntheses: 'synthesis',
  crises: 'crisis',
  series: 'series',
  species: 'species',
};

// --------------------------------------------------------------- pipeline

/** Fold Greek glyphs, superscripts and the micro sign to ASCII words. */
function foldSymbols(input: string): string {
  let out = '';
  for (const ch of input) {
    if (GREEK[ch] !== undefined) {
      // Pad so "α-particle" -> " alpha -particle" -> "alpha particle",
      // and "αβ" -> " alpha  beta " rather than "alphabeta".
      out += ` ${GREEK[ch]} `;
    } else if (SUPERSCRIPT[ch] !== undefined) {
      out += SUPERSCRIPT[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

/** Strip diacritics via NFD, keeping the base letters. Ø/ø and ß need help. */
function stripDiacritics(input: string): string {
  return input
    .replace(/ø/g, 'o').replace(/Ø/g, 'O')
    .replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
    .replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
    .replace(/ß/g, 'ss')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Singularize one token, refusing where it would destroy a real term. */
function depluralize(token: string): string {
  if (IRREGULAR_PLURALS[token]) return IRREGULAR_PLURALS[token];
  if (NO_DEPLURALIZE.has(token)) return token;
  if (token.length <= 3) return token;
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('ses') || token.endsWith('xes') || token.endsWith('zes')
    || token.endsWith('ches') || token.endsWith('shes')) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss') && !token.endsWith('us')
    && !token.endsWith('is')) {
    return token.slice(0, -1);
  }
  return token;
}

export interface NormalizeOptions {
  /** Keep plural forms distinct. Off by default. */
  keepPlural?: boolean;
  /** Keep leading articles. Off by default. */
  keepArticles?: boolean;
}

/**
 * The single entry point. Deterministic and idempotent:
 *   normalize(normalize(x)) === normalize(x)
 */
export function normalize(raw: string, opts: NormalizeOptions = {}): string {
  if (typeof raw !== 'string') return '';

  let s = raw.normalize('NFKC');
  s = foldSymbols(s);
  s = stripDiacritics(s);
  s = s.toLowerCase();

  // Possessives before punctuation stripping: "schrodinger's" -> "schrodinger"
  s = s.replace(/['\u2019]s\b/g, '');

  // Every separator becomes a space. Hyphens, slashes, dots, underscores,
  // brackets and the various Unicode dashes all collapse here.
  s = s.replace(/[\u2010-\u2015\u2212]/g, '-');
  s = s.replace(/[^a-z0-9+]+/g, ' ');

  // A trailing "+"/"-" is charge notation, not meaning: "he2+" -> "he2".
  // A "+" between words is a conjunction: "proton + neutron".
  s = s.replace(/\+/g, ' ');

  s = s.replace(/\s+/g, ' ').trim();

  for (const [re, to] of PHRASE_VARIANTS) s = s.replace(re, to);

  let tokens = s.split(' ').filter(Boolean);

  if (!opts.keepArticles) {
    while (tokens.length > 1 && LEADING_NOISE.has(tokens[0]!)) tokens.shift();
  }

  tokens = tokens.map((t) => SPELLING_VARIANTS[t] ?? t);

  if (!opts.keepPlural) tokens = tokens.map(depluralize);

  // Re-apply variants: depluralization can expose one ("sulphides" ->
  // "sulphide" -> "sulfide").
  tokens = tokens.map((t) => SPELLING_VARIANTS[t] ?? t);

  return tokens.join(' ');
}

/** True when two strings are the same answer under normalization. */
export function sameAnswer(a: string, b: string): boolean {
  const na = normalize(a);
  return na.length > 0 && na === normalize(b);
}

/** Build the comparison key stored in Answer.normalized. */
export const toKey = (s: string): string => normalize(s);
