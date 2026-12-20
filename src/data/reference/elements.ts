/**
 * The 118 chemical elements with the properties QRILLION prompts slice on.
 *
 * Provenance: IUPAC Periodic Table of the Elements (2021 update) for names,
 * symbols, atomic numbers and group/period/block; IUPAC "Discovery of the
 * elements" reports and the Royal Society of Chemistry periodic table for
 * discovery years.
 *
 * `discovered` is the year the element was first *recognised as an element*.
 * 0 marks the elements known since antiquity, which have no attributable year
 * and are therefore excluded from every "discovered before/after YEAR" prompt
 * by explicit rule rather than by accident.
 */

export type ElementCategory =
  | 'alkali metal' | 'alkaline earth metal' | 'transition metal'
  | 'post-transition metal' | 'metalloid' | 'reactive nonmetal'
  | 'halogen' | 'noble gas' | 'lanthanide' | 'actinide' | 'unknown';

export type Occurrence = 'primordial' | 'decay' | 'synthetic';
export type Phase = 'solid' | 'liquid' | 'gas' | 'unknown';

export interface ChemElement {
  z: number;
  symbol: string;
  name: string;
  category: ElementCategory;
  /** Year first recognised as an element; 0 = known since antiquity. */
  discovered: number;
  block: 's' | 'p' | 'd' | 'f';
  group: number | null;
  period: number;
  phase: Phase;
  occurrence: Occurrence;
  /** No stable isotopes. (Bi-209 is observationally stable; see `notes`.) */
  radioactive: boolean;
  notes?: string;
}

// z|symbol|name|category|discovered|block|group|period
const RAW = `
1|H|Hydrogen|reactive nonmetal|1766|s|1|1
2|He|Helium|noble gas|1868|s|18|1
3|Li|Lithium|alkali metal|1817|s|1|2
4|Be|Beryllium|alkaline earth metal|1798|s|2|2
5|B|Boron|metalloid|1808|p|13|2
6|C|Carbon|reactive nonmetal|0|p|14|2
7|N|Nitrogen|reactive nonmetal|1772|p|15|2
8|O|Oxygen|reactive nonmetal|1774|p|16|2
9|F|Fluorine|halogen|1886|p|17|2
10|Ne|Neon|noble gas|1898|p|18|2
11|Na|Sodium|alkali metal|1807|s|1|3
12|Mg|Magnesium|alkaline earth metal|1755|s|2|3
13|Al|Aluminium|post-transition metal|1825|p|13|3
14|Si|Silicon|metalloid|1824|p|14|3
15|P|Phosphorus|reactive nonmetal|1669|p|15|3
16|S|Sulfur|reactive nonmetal|0|p|16|3
17|Cl|Chlorine|halogen|1774|p|17|3
18|Ar|Argon|noble gas|1894|p|18|3
19|K|Potassium|alkali metal|1807|s|1|4
20|Ca|Calcium|alkaline earth metal|1808|s|2|4
21|Sc|Scandium|transition metal|1879|d|3|4
22|Ti|Titanium|transition metal|1791|d|4|4
23|V|Vanadium|transition metal|1801|d|5|4
24|Cr|Chromium|transition metal|1794|d|6|4
25|Mn|Manganese|transition metal|1774|d|7|4
26|Fe|Iron|transition metal|0|d|8|4
27|Co|Cobalt|transition metal|1735|d|9|4
28|Ni|Nickel|transition metal|1751|d|10|4
29|Cu|Copper|transition metal|0|d|11|4
30|Zn|Zinc|transition metal|1746|d|12|4
31|Ga|Gallium|post-transition metal|1875|p|13|4
32|Ge|Germanium|metalloid|1886|p|14|4
33|As|Arsenic|metalloid|1250|p|15|4
34|Se|Selenium|reactive nonmetal|1817|p|16|4
35|Br|Bromine|halogen|1826|p|17|4
36|Kr|Krypton|noble gas|1898|p|18|4
37|Rb|Rubidium|alkali metal|1861|s|1|5
38|Sr|Strontium|alkaline earth metal|1787|s|2|5
39|Y|Yttrium|transition metal|1794|d|3|5
40|Zr|Zirconium|transition metal|1789|d|4|5
41|Nb|Niobium|transition metal|1801|d|5|5
42|Mo|Molybdenum|transition metal|1778|d|6|5
43|Tc|Technetium|transition metal|1937|d|7|5
44|Ru|Ruthenium|transition metal|1844|d|8|5
45|Rh|Rhodium|transition metal|1803|d|9|5
46|Pd|Palladium|transition metal|1802|d|10|5
47|Ag|Silver|transition metal|0|d|11|5
48|Cd|Cadmium|transition metal|1817|d|12|5
49|In|Indium|post-transition metal|1863|p|13|5
50|Sn|Tin|post-transition metal|0|p|14|5
51|Sb|Antimony|metalloid|0|p|15|5
52|Te|Tellurium|metalloid|1782|p|16|5
53|I|Iodine|halogen|1811|p|17|5
54|Xe|Xenon|noble gas|1898|p|18|5
55|Cs|Caesium|alkali metal|1860|s|1|6
56|Ba|Barium|alkaline earth metal|1808|s|2|6
57|La|Lanthanum|lanthanide|1839|f||6
58|Ce|Cerium|lanthanide|1803|f||6
59|Pr|Praseodymium|lanthanide|1885|f||6
60|Nd|Neodymium|lanthanide|1885|f||6
61|Pm|Promethium|lanthanide|1945|f||6
62|Sm|Samarium|lanthanide|1879|f||6
63|Eu|Europium|lanthanide|1896|f||6
64|Gd|Gadolinium|lanthanide|1880|f||6
65|Tb|Terbium|lanthanide|1843|f||6
66|Dy|Dysprosium|lanthanide|1886|f||6
67|Ho|Holmium|lanthanide|1878|f||6
68|Er|Erbium|lanthanide|1843|f||6
69|Tm|Thulium|lanthanide|1879|f||6
70|Yb|Ytterbium|lanthanide|1878|f||6
71|Lu|Lutetium|lanthanide|1907|d|3|6
72|Hf|Hafnium|transition metal|1923|d|4|6
73|Ta|Tantalum|transition metal|1802|d|5|6
74|W|Tungsten|transition metal|1783|d|6|6
75|Re|Rhenium|transition metal|1925|d|7|6
76|Os|Osmium|transition metal|1803|d|8|6
77|Ir|Iridium|transition metal|1803|d|9|6
78|Pt|Platinum|transition metal|1735|d|10|6
79|Au|Gold|transition metal|0|d|11|6
80|Hg|Mercury|transition metal|0|d|12|6
81|Tl|Thallium|post-transition metal|1861|p|13|6
82|Pb|Lead|post-transition metal|0|p|14|6
83|Bi|Bismuth|post-transition metal|1753|p|15|6
84|Po|Polonium|post-transition metal|1898|p|16|6
85|At|Astatine|halogen|1940|p|17|6
86|Rn|Radon|noble gas|1900|p|18|6
87|Fr|Francium|alkali metal|1939|s|1|7
88|Ra|Radium|alkaline earth metal|1898|s|2|7
89|Ac|Actinium|actinide|1899|f||7
90|Th|Thorium|actinide|1829|f||7
91|Pa|Protactinium|actinide|1913|f||7
92|U|Uranium|actinide|1789|f||7
93|Np|Neptunium|actinide|1940|f||7
94|Pu|Plutonium|actinide|1940|f||7
95|Am|Americium|actinide|1944|f||7
96|Cm|Curium|actinide|1944|f||7
97|Bk|Berkelium|actinide|1949|f||7
98|Cf|Californium|actinide|1950|f||7
99|Es|Einsteinium|actinide|1952|f||7
100|Fm|Fermium|actinide|1952|f||7
101|Md|Mendelevium|actinide|1955|f||7
102|No|Nobelium|actinide|1958|f||7
103|Lr|Lawrencium|actinide|1961|d|3|7
104|Rf|Rutherfordium|transition metal|1964|d|4|7
105|Db|Dubnium|transition metal|1970|d|5|7
106|Sg|Seaborgium|transition metal|1974|d|6|7
107|Bh|Bohrium|transition metal|1981|d|7|7
108|Hs|Hassium|transition metal|1984|d|8|7
109|Mt|Meitnerium|unknown|1982|d|9|7
110|Ds|Darmstadtium|unknown|1994|d|10|7
111|Rg|Roentgenium|unknown|1994|d|11|7
112|Cn|Copernicium|post-transition metal|1996|d|12|7
113|Nh|Nihonium|unknown|2004|p|13|7
114|Fl|Flerovium|unknown|1998|p|14|7
115|Mc|Moscovium|unknown|2003|p|15|7
116|Lv|Livermorium|unknown|2000|p|16|7
117|Ts|Tennessine|unknown|2010|p|17|7
118|Og|Oganesson|unknown|2002|p|18|7
`.trim();

const GASES = new Set([1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86]);
const LIQUIDS = new Set([35, 80]);
/** Occur only as decay products or in trace amounts, not primordially. */
const DECAY = new Set([43, 61, 84, 85, 86, 87, 88, 89, 91, 93, 94]);

function phaseFor(z: number): Phase {
  if (z >= 104) return 'unknown'; // superheavy, never produced in bulk
  if (GASES.has(z)) return 'gas';
  if (LIQUIDS.has(z)) return 'liquid';
  return 'solid';
}

function occurrenceFor(z: number): Occurrence {
  if (z >= 95) return 'synthetic';
  if (DECAY.has(z)) return 'decay';
  return 'primordial';
}

export const ELEMENTS: ChemElement[] = RAW.split('\n').map((line) => {
  const [z, symbol, name, category, discovered, block, group, period] = line.split('|');
  const num = Number(z);
  return {
    z: num,
    symbol: symbol!,
    name: name!,
    category: category as ElementCategory,
    discovered: Number(discovered),
    block: block as ChemElement['block'],
    group: group ? Number(group) : null,
    period: Number(period),
    phase: phaseFor(num),
    occurrence: occurrenceFor(num),
    radioactive: num === 43 || num === 61 || num >= 84,
    notes: num === 83
      ? 'Bismuth-209 is observationally stable; its alpha decay has a half-life of ~2x10^19 years.'
      : undefined,
  };
});

export const BY_SYMBOL = new Map(ELEMENTS.map((e) => [e.symbol.toLowerCase(), e]));
export const BY_NAME = new Map(ELEMENTS.map((e) => [e.name.toLowerCase(), e]));
export const BY_Z = new Map(ELEMENTS.map((e) => [e.z, e]));

/** Accepted alternate spellings, per element. Kept narrow and deliberate. */
export const ELEMENT_ALIASES: Record<string, string[]> = {
  Aluminium: ['aluminum'],
  Caesium: ['cesium'],
  Sulfur: ['sulphur'],
  Tungsten: ['wolfram'],
  Sodium: ['natrium'],
  Potassium: ['kalium'],
  Iron: ['ferrum'],
  Copper: ['cuprum'],
  Silver: ['argentum'],
  Gold: ['aurum'],
  Mercury: ['hydrargyrum', 'quicksilver'],
  Lead: ['plumbum'],
  Tin: ['stannum'],
  Antimony: ['stibium'],
  Niobium: ['columbium'],
  Roentgenium: ['rontgenium', 'roentgenium'],
};

/**
 * Curated familiarity weights: roughly "out of 100 students asked to name an
 * element, how many would reach for this one?". These are deliberate priors,
 * not measurements. `npm run priors:fetch` overwrites them with real Wikipedia
 * pageview ratios where an article can be resolved; until then they give the
 * Bayesian prior something defensible to start from.
 *
 * Anything not listed falls back to CATEGORY_FAMILIARITY below.
 */
export const ELEMENT_FAMILIARITY: Record<string, number> = {
  H: 95, O: 94, C: 92, N: 80, He: 78, Au: 76, Fe: 74, Na: 70, Cl: 62,
  Ca: 56, Ag: 54, Cu: 52, Al: 50, S: 48, P: 44, K: 44, Mg: 42, Zn: 38,
  Si: 36, U: 36, Pb: 34, Hg: 33, Ne: 32, Li: 32, Ar: 28, F: 28, Ni: 24,
  Sn: 22, Pt: 22, I: 22, Br: 20, Ti: 20, Cr: 18, Mn: 16, Co: 14, Ba: 12,
  Kr: 12, Xe: 12, Ra: 12, W: 11, Pu: 11, B: 11, Be: 10, As: 10, Rn: 9,
  Bi: 8, Sr: 8, Cs: 8, Mo: 7, Zr: 6, Cd: 6, Se: 6, V: 6, Pd: 5, Rb: 5,
  Po: 5, Tc: 5, Th: 5, Ce: 4, La: 4, Nd: 4, Ir: 4, Os: 4, Sb: 4, Te: 3,
  Ga: 3, Ge: 3, In: 3, Tl: 3, Nb: 3, Ta: 3, Re: 2, Rh: 2, Ru: 2, Hf: 2,
  Y: 3, Sc: 3, Ac: 2, Pa: 2, Np: 2, Am: 2, Cm: 2, Fr: 3, At: 3, Og: 4,
};

/** Fallback familiarity by category, for elements absent from the map above. */
export const CATEGORY_FAMILIARITY: Record<ElementCategory, number> = {
  'alkali metal': 6, 'alkaline earth metal': 5, 'transition metal': 4,
  'post-transition metal': 3, metalloid: 3, 'reactive nonmetal': 6,
  halogen: 8, 'noble gas': 8, lanthanide: 1.2, actinide: 1.2, unknown: 1,
};

export function familiarity(e: ChemElement): number {
  return ELEMENT_FAMILIARITY[e.symbol] ?? CATEGORY_FAMILIARITY[e.category];
}
