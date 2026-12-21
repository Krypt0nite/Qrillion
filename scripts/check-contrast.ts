/**
 * WCAG contrast audit of the QRILLION palette.
 *
 * Listed in KNOWN_ISSUES as "designed for but not measured", which is not a
 * state a design system should stay in. This measures it.
 *
 * Every pairing below is one that actually occurs in the interface. Each is
 * checked against the WCAG 2.1 contrast minimum for its role:
 *
 *   AA normal text        4.5:1
 *   AA large text (>=24px, or >=19px bold)   3.0:1
 *   AA non-text (UI boundaries, graphs)      3.0:1
 *
 * Exits non-zero if any pairing fails, so it can gate a build.
 */

interface Rgb { r: number; g: number; b: number }

function hex(h: string): Rgb {
  const s = h.replace('#', '');
  return {
    r: parseInt(s.slice(0, 2), 16),
    g: parseInt(s.slice(2, 4), 16),
    b: parseInt(s.slice(4, 6), 16),
  };
}

/** Composite a translucent colour over a background. */
function over(fg: Rgb, bg: Rgb, alpha: number): Rgb {
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
  };
}

function luminance({ r, g, b }: Rgb): number {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// The tokens, exactly as they are declared in src/app/globals.css.
const C = {
  void: hex('#04050a'),
  abyss: hex('#070a14'),
  navy: hex('#0b1020'),
  navy2: hex('#111831'),
  rule: hex('#1d2742'),
  violet: hex('#7c5cff'),
  violetSoft: hex('#a08cff'),
  cyan: hex('#38bdf8'),
  cyanSoft: hex('#7dd3fc'),
  ink: hex('#eef2ff'),
  ink2: hex('#aab4d4'),
  ink3: hex('#727da2'),
  good: hex('#34d399'),
  warn: hex('#fbbf24'),
  bad: hex('#f87171'),
  white: hex('#ffffff'),
};

/**
 * A panel is a translucent gradient over the page, so the real background
 * behind panel text is the composite, not the token. Computed rather than
 * guessed: the gradient runs rgba(17,24,49,.72) to rgba(11,16,32,.68) over
 * the void, and the lighter end is the harder case for dark text.
 */
const PANEL = over(C.navy2, C.void, 0.72);

interface Check {
  what: string;
  fg: Rgb;
  bg: Rgb;
  min: number;
  role: string;
}

const CHECKS: Check[] = [
  // --- body text -------------------------------------------------------
  { what: 'ink on the page', fg: C.ink, bg: C.void, min: 4.5, role: 'normal text' },
  { what: 'ink on a panel', fg: C.ink, bg: PANEL, min: 4.5, role: 'normal text' },
  { what: 'ink-2 secondary on the page', fg: C.ink2, bg: C.void, min: 4.5, role: 'normal text' },
  { what: 'ink-2 secondary on a panel', fg: C.ink2, bg: PANEL, min: 4.5, role: 'normal text' },
  { what: 'ink-3 hint text on the page', fg: C.ink3, bg: C.void, min: 4.5, role: 'normal text' },
  { what: 'ink-3 hint text on a panel', fg: C.ink3, bg: PANEL, min: 4.5, role: 'normal text' },
  { what: 'ink-3 eyebrow on a panel', fg: C.ink3, bg: PANEL, min: 4.5, role: 'normal text' },

  // --- accents on dark -------------------------------------------------
  { what: 'violet-soft accent text on the page', fg: C.violetSoft, bg: C.void, min: 4.5, role: 'normal text' },
  { what: 'violet-soft accent text on a panel', fg: C.violetSoft, bg: PANEL, min: 4.5, role: 'normal text' },
  { what: 'cyan-soft accent text on a panel', fg: C.cyanSoft, bg: PANEL, min: 4.5, role: 'normal text' },
  { what: 'good on its tinted notice', fg: C.good, bg: over(C.good, C.void, 0.07), min: 4.5, role: 'normal text' },
  { what: 'warn on its tinted notice', fg: C.warn, bg: over(C.warn, C.void, 0.07), min: 4.5, role: 'normal text' },
  { what: 'bad on its tinted notice', fg: C.bad, bg: over(C.bad, C.void, 0.07), min: 4.5, role: 'normal text' },

  // --- the primary button ----------------------------------------------
  { what: 'white label on the violet button', fg: C.white, bg: over(C.violet, C.void, 0.9), min: 4.5, role: 'normal text' },

  // --- large display type ----------------------------------------------
  { what: 'violet-soft in a large score numeral', fg: C.violetSoft, bg: PANEL, min: 3.0, role: 'large text' },
  { what: 'warn on the countdown ring', fg: C.warn, bg: PANEL, min: 3.0, role: 'large text' },
  { what: 'bad on the countdown ring', fg: C.bad, bg: PANEL, min: 3.0, role: 'large text' },

  // --- non-text UI -----------------------------------------------------
  { what: 'violet meter fill against its track', fg: C.violet, bg: over(C.white, C.void, 0.07), min: 3.0, role: 'non-text' },
  { what: 'cyan countdown ring against its track', fg: C.cyan, bg: over(C.white, C.void, 0.08), min: 3.0, role: 'non-text' },
  { what: 'focus ring against the page', fg: C.violetSoft, bg: C.void, min: 3.0, role: 'non-text' },
  { what: 'focus ring against a panel', fg: C.violetSoft, bg: PANEL, min: 3.0, role: 'non-text' },
  { what: 'good status dot against a panel', fg: C.good, bg: PANEL, min: 3.0, role: 'non-text' },
];

let failed = 0;

console.log('WCAG 2.1 contrast audit\n');
console.log(`${'pairing'.padEnd(46)} ${'role'.padEnd(12)}  ratio   min   result`);
console.log('-'.repeat(84));

for (const c of CHECKS) {
  const r = ratio(c.fg, c.bg);
  const pass = r >= c.min;
  if (!pass) failed += 1;
  console.log(
    `${c.what.padEnd(46)} ${c.role.padEnd(12)}  ${r.toFixed(2).padStart(5)}  ${c.min.toFixed(1)}   ${pass ? 'pass' : 'FAIL'}`,
  );
}

console.log('-'.repeat(84));
console.log(`${CHECKS.length - failed} pass, ${failed} fail`);

if (failed > 0) {
  console.log('\nContrast audit FAILED.');
  process.exit(1);
}
console.log('\nContrast audit PASS.');
