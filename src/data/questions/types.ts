/** Authoring types for the QRILLION question bank. */

export type Discipline =
  | 'chemistry' | 'physics' | 'quantum'
  | 'mathematics' | 'astronomy' | 'curiosities';

export const DISCIPLINES: Discipline[] = [
  'chemistry', 'physics', 'quantum', 'mathematics', 'astronomy', 'curiosities',
];

export const DISCIPLINE_META: Record<Discipline, {
  label: string; glyph: string; accent: string; blurb: string;
}> = {
  chemistry:   { label: 'Chemistry',   glyph: '\u{1F9EA}', accent: '#7C5CFF', blurb: 'Elements, bonds, mechanisms, named reactions.' },
  physics:     { label: 'Physics',     glyph: '\u269B',     accent: '#38BDF8', blurb: 'Mechanics, fields, thermodynamics, relativity.' },
  quantum:     { label: 'Quantum',     glyph: '\u{1F300}', accent: '#A78BFA', blurb: 'States, measurement, entanglement, interpretation.' },
  mathematics: { label: 'Mathematics', glyph: '\u{1F52C}', accent: '#2DD4BF', blurb: 'Number theory, topology, constants, paradoxes.' },
  astronomy:   { label: 'Astronomy',   glyph: '\u{1FA90}', accent: '#F472B6', blurb: 'Compact objects, galaxies, cosmology, exoplanets.' },
  curiosities: { label: 'Curiosities', glyph: '\u{1F9EC}', accent: '#FBBF24', blurb: 'Strange experiments and counterintuitive results.' },
};

export interface SourceRef {
  label: string;
  url: string;
}

export interface AnswerSpec {
  /** Display form shown at reveal. */
  canonical: string;
  /** Extra accepted spellings. Normalised at build time. */
  aliases?: string[];
  /** One- or two-sentence scientific explanation shown at reveal. */
  description: string;
  sources?: SourceRef[];
  /**
   * Unnormalised familiarity weight: roughly "out of 100 players who answer
   * this prompt, how many would name this?". Need not sum to 100 - the build
   * normalises within the question's pool. Overridden by real pageview data
   * where `npm run priors:fetch` can find an article.
   */
  prior?: number;
  /** Wikipedia article title used to refresh `prior` from real pageviews. */
  wiki?: string;
  /**
   * A "textbook trap": correct, but so heavily drilled that naming it shows
   * recall rather than depth. Scoped to THIS prompt only.
   */
  trap?: boolean;
}

export interface QuestionSpec {
  /** Stable slug, e.g. "chem.element-pre1800". */
  id: string;
  discipline: Discipline;
  /** One-liner, <= 30 words. Enforced by scripts/verify-dataset.ts. */
  prompt: string;
  /** What counts. Shown to the player alongside the prompt. */
  inclusion: string;
  /** What does not count. Shown to the player alongside the prompt. */
  exclusion: string;
  /** Depth tier 1..7. Independent of answer rarity. */
  difficulty: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  sources?: SourceRef[];
  answers: AnswerSpec[];
  notes?: string;
}

/** Default familiarity weight when an author gives none. */
export const DEFAULT_PRIOR = 1;

// --------------------------------------------------------------- helpers

export const SRC = {
  iupac: { label: 'IUPAC Periodic Table of the Elements (2021)', url: 'https://iupac.org/what-we-do/periodic-table-of-elements/' },
  rsc: { label: 'Royal Society of Chemistry — Periodic Table', url: 'https://www.rsc.org/periodic-table' },
  pdg: { label: 'Particle Data Group, Review of Particle Physics', url: 'https://pdg.lbl.gov/' },
  bipm: { label: 'BIPM — The International System of Units (SI), 9th ed.', url: 'https://www.bipm.org/en/publications/si-brochure' },
  codata: { label: 'CODATA Internationally Recommended Values', url: 'https://physics.nist.gov/cuu/Constants/' },
  nobel: { label: 'The Nobel Prize — official laureate database', url: 'https://www.nobelprize.org/prizes/lists/all-nobel-prizes-in-physics/' },
  goldbook: { label: 'IUPAC Compendium of Chemical Terminology (Gold Book)', url: 'https://goldbook.iupac.org/' },
  nasaexo: { label: 'NASA Exoplanet Archive', url: 'https://exoplanetarchive.ipac.caltech.edu/' },
  messier: { label: 'NASA — Messier Catalog', url: 'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/' },
  oeis: { label: 'OEIS — On-Line Encyclopedia of Integer Sequences', url: 'https://oeis.org/' },
  mathworld: { label: 'Wolfram MathWorld', url: 'https://mathworld.wolfram.com/' },
  clay: { label: 'Clay Mathematics Institute — Millennium Problems', url: 'https://www.claymath.org/millennium-problems/' },
  kurti: { label: 'Kurti & Czako, Strategic Applications of Named Reactions', url: 'https://www.sciencedirect.com/book/9780124297852/' },
  jplsat: { label: 'NASA JPL Solar System Dynamics — Planetary Satellite Discovery Circumstances', url: 'https://ssd.jpl.nasa.gov/sats/discovery.html' },
  iauwgsn: { label: 'IAU Working Group on Star Names — Catalog of Star Names', url: 'https://exopla.net/star-names/' },
  dlmf: { label: 'NIST Digital Library of Mathematical Functions', url: 'https://dlmf.nist.gov/' },
  groupnames: { label: 'GroupNames — database of finite groups (University of Bristol)', url: 'https://people.maths.bris.ac.uk/~matyd/GroupNames/' },
  nistphys: { label: 'NIST Physical Reference Data', url: 'https://www.nist.gov/pml/productsservices/physical-reference-data' },
  ned: { label: 'NASA/IPAC Extragalactic Database (NED)', url: 'https://ned.ipac.caltech.edu/' },
  sep: { label: 'Stanford Encyclopedia of Philosophy', url: 'https://plato.stanford.edu/' },
  ads: { label: 'NASA Astrophysics Data System', url: 'https://ui.adsabs.harvard.edu/' },
  // Added for the expansion batches. Every URL below was fetched and returned
  // 200 before it was written here; none is a guess at a plausible address.
  ibmq: { label: 'IBM Quantum Documentation', url: 'https://docs.quantum.ibm.com/guides' },
  openstax: { label: 'OpenStax, University Physics Volume 3', url: 'https://openstax.org/details/books/university-physics-volume-3' },
  wmo: { label: 'WMO International Cloud Atlas', url: 'https://cloudatlas.wmo.int/en/home.html' },
  cern: { label: 'CERN \u2014 Accelerators', url: 'https://home.cern/science/accelerators' },
  planetnames: { label: 'IAU/USGS Gazetteer of Planetary Nomenclature', url: 'https://planetarynames.wr.usgs.gov/' },
  mdc: { label: 'IAU Meteor Data Center', url: 'https://www.ta3.sk/IAUC22DB/MDC2007/' },
  nasauniv: { label: 'NASA Science \u2014 Universe', url: 'https://science.nasa.gov/universe/' },
  iau: { label: 'International Astronomical Union', url: 'https://www.iau.org/' },
  pops: { label: 'Stockholm Convention \u2014 Persistent Organic Pollutants', url: 'https://www.pops.int/TheConvention/ThePOPs/AllPOPs/tabid/2509/Default.aspx' },
  iarc: { label: 'IARC Monographs on the Identification of Carcinogenic Hazards to Humans', url: 'https://monographs.iarc.who.int/' },
} as const satisfies Record<string, SourceRef>;

/** Build an AnswerSpec compactly. */
export function a(
  canonical: string,
  description: string,
  opts: Omit<AnswerSpec, 'canonical' | 'description'> = {},
): AnswerSpec {
  return { canonical, description, ...opts };
}
