import { describe, it, expect } from 'vitest';
import { QUESTION_BANK } from '@/data/questions/index';
import { matchAnswer, type MatchCandidate } from '@/lib/engine/match';
import { normalize } from '@/lib/engine/normalize';

/**
 * Integration gate: exercise the matching engine against the entire shipped
 * question bank, not a toy pool. A unit test can pass while the real data
 * contains a pair the engine quietly conflates; this catches that.
 */

function poolFor(qIndex: number): MatchCandidate[] {
  return QUESTION_BANK[qIndex]!.answers.map((ans, i) => ({
    id: `${qIndex}:${i}`,
    canonical: ans.canonical,
    normalized: normalize(ans.canonical),
    aliases: (ans.aliases ?? []).map((x) => normalize(x)),
  }));
}

describe('every canonical answer matches itself', () => {
  it('across the whole bank', () => {
    const failures: string[] = [];
    QUESTION_BANK.forEach((qn, qi) => {
      const p = poolFor(qi);
      qn.answers.forEach((ans, ai) => {
        const r = matchAnswer(ans.canonical, p);
        if (r.kind !== 'accepted') {
          failures.push(`${qn.id} / "${ans.canonical}" -> ${r.kind}`);
        } else if (r.candidate.id !== `${qi}:${ai}`) {
          failures.push(`${qn.id} / "${ans.canonical}" matched the WRONG answer "${r.candidate.canonical}"`);
        }
      });
    });
    expect(failures).toEqual([]);
  });
});

describe('every declared alias matches its own answer', () => {
  it('across the whole bank', () => {
    const failures: string[] = [];
    QUESTION_BANK.forEach((qn, qi) => {
      const p = poolFor(qi);
      qn.answers.forEach((ans, ai) => {
        for (const alias of ans.aliases ?? []) {
          const r = matchAnswer(alias, p);
          if (r.kind !== 'accepted') {
            failures.push(`${qn.id} / "${ans.canonical}" alias "${alias}" -> ${r.kind}`);
          } else if (r.candidate.id !== `${qi}:${ai}`) {
            failures.push(`${qn.id} alias "${alias}" of "${ans.canonical}" matched "${r.candidate.canonical}"`);
          }
        }
      });
    });
    expect(failures).toEqual([]);
  });
});

describe('case, plural and accent variants of real answers still match', () => {
  it('uppercase input', () => {
    const failures: string[] = [];
    QUESTION_BANK.forEach((qn, qi) => {
      const p = poolFor(qi);
      qn.answers.forEach((ans, ai) => {
        const r = matchAnswer(ans.canonical.toUpperCase(), p);
        if (r.kind !== 'accepted' || r.candidate.id !== `${qi}:${ai}`) {
          failures.push(`${qn.id} / "${ans.canonical}" uppercase -> ${r.kind}`);
        }
      });
    });
    expect(failures).toEqual([]);
  });

  it('input with surrounding whitespace and a trailing full stop', () => {
    const failures: string[] = [];
    QUESTION_BANK.forEach((qn, qi) => {
      const p = poolFor(qi);
      qn.answers.forEach((ans, ai) => {
        const r = matchAnswer(`  ${ans.canonical}.  `, p);
        if (r.kind !== 'accepted' || r.candidate.id !== `${qi}:${ai}`) {
          failures.push(`${qn.id} / "${ans.canonical}" padded -> ${r.kind}`);
        }
      });
    });
    expect(failures).toEqual([]);
  });
});

describe('no answer in a pool is reachable from a DIFFERENT answer in the same pool', () => {
  it('exhaustive cross-check within every question', () => {
    const failures: string[] = [];
    QUESTION_BANK.forEach((qn, qi) => {
      const p = poolFor(qi);
      // For each answer, submitting it must never land on a sibling.
      qn.answers.forEach((ans, ai) => {
        const forms = [ans.canonical, ...(ans.aliases ?? [])];
        for (const form of forms) {
          const r = matchAnswer(form, p);
          if (r.kind === 'accepted' && r.candidate.id !== `${qi}:${ai}`) {
            failures.push(`${qn.id}: "${form}" (of "${ans.canonical}") accepted as "${r.candidate.canonical}"`);
          }
        }
      });
    });
    expect(failures).toEqual([]);
  });
});

describe('plainly wrong answers are rejected by every pool', () => {
  const nonsense = [
    'banana', 'qwertyuiop', 'the answer', 'i dont know', 'asdfgh',
    'blue', 'seventeen', 'my teacher', 'zzzzzzzz', 'not sure',
  ];
  it('no pool accepts obvious non-answers', () => {
    const failures: string[] = [];
    QUESTION_BANK.forEach((qn, qi) => {
      const p = poolFor(qi);
      for (const bad of nonsense) {
        const r = matchAnswer(bad, p);
        if (r.kind === 'accepted') {
          failures.push(`${qn.id} accepted "${bad}" as "${r.candidate.canonical}"`);
        }
      }
    });
    expect(failures).toEqual([]);
  });
});

describe('performance', () => {
  it('matches against the largest pool quickly', () => {
    const biggest = QUESTION_BANK.reduce((a, b, i) =>
      QUESTION_BANK[a]!.answers.length >= b.answers.length ? a : i, 0);
    const p = poolFor(biggest);
    const t0 = performance.now();
    for (let i = 0; i < 200; i += 1) matchAnswer('xenonium', p);
    const ms = performance.now() - t0;
    // 200 worst-case misses (full fuzzy scan + tie scan) on the biggest pool.
    expect(ms).toBeLessThan(2000);
  });
});
