import { describe, it, expect } from 'vitest';
import {
  scoreAnswer, effectiveFrequency, timeFactor, smallSetDamping,
  alternativesForReveal, SCORING, type AnswerStat, type ScoringConfig,
} from '@/lib/engine/scoring';

const C: ScoringConfig = SCORING;

/** A realistic pool: one very familiar answer, a middle, and a rare tail. */
function particlePool(overrides: Partial<Record<string, Partial<AnswerStat>>> = {}): AnswerStat[] {
  const base: AnswerStat[] = [
    { id: 'electron', canonical: 'Electron', prior: 40, realPicks: 0, isTrap: false },
    { id: 'photon', canonical: 'Photon', prior: 25, realPicks: 0, isTrap: false },
    { id: 'muon', canonical: 'Muon', prior: 10, realPicks: 0, isTrap: false },
    { id: 'top', canonical: 'Top quark', prior: 4, realPicks: 0, isTrap: false },
    { id: 'tauneutrino', canonical: 'Tau neutrino', prior: 1, realPicks: 0, isTrap: false },
    { id: 'gluon', canonical: 'Gluon', prior: 0.4, realPicks: 0, isTrap: false },
  ];
  return base.map((p) => ({ ...p, ...(overrides[p.id] ?? {}) }));
}

const score = (answerId: string, pool = particlePool(), totalPlayers = 0, elapsedMs = 1000) =>
  scoreAnswer({ questionId: 'q', pool, answerId, totalPlayers, elapsedMs });

// ---------------------------------------------------------------- cold start

describe('cold start — zero players', () => {
  it('produces a score with no live data at all', () => {
    const s = score('tauneutrino');
    expect(s.totalPlayers).toBe(0);
    expect(s.points).toBeGreaterThan(0);
    expect(Number.isFinite(s.rarity)).toBe(true);
  });

  it('falls back exactly to the normalised prior', () => {
    const s = score('electron');
    expect(s.effectiveFrequency).toBeCloseTo(s.priorNormalised, 10);
  });

  it('ranks rare answers above familiar ones', () => {
    const familiar = score('electron').points;
    const middling = score('muon').points;
    const rare = score('tauneutrino').points;
    const rarest = score('gluon').points;
    expect(rare).toBeGreaterThan(middling);
    expect(middling).toBeGreaterThan(familiar);
    expect(rarest).toBeGreaterThanOrEqual(rare);
  });

  it('spans nearly the whole point range on an undamped pool, with no players', () => {
    // 24 answers, so above smallSetThreshold and not compressed.
    const wide: AnswerStat[] = Array.from({ length: 24 }, (_, i) => ({
      id: `x${i}`, canonical: `X${i}`, prior: 50 / (i + 1), realPicks: 0, isTrap: false,
    }));
    const all = wide.map((p) =>
      scoreAnswer({ questionId: 'q', pool: wide, answerId: p.id, totalPlayers: 0, elapsedMs: 0 }).points);
    expect(Math.min(...all)).toBeLessThanOrEqual(C.minPoints + 5);
    expect(Math.max(...all)).toBeGreaterThanOrEqual(C.maxPoints - 5);
  });

  it('a damped small pool spans a deliberately narrower band', () => {
    // The 6-answer pool is below threshold, so rarity is pulled toward 50 and
    // the point spread narrows. This is the small-set rule, not a defect.
    const all = particlePool().map((p) => score(p.id).points);
    expect(Math.min(...all)).toBeGreaterThan(C.minPoints);
    expect(Math.max(...all)).toBeLessThan(C.maxPoints);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(30);
  });
});

describe('one player and small populations', () => {
  it('handles a single prior submission without blowing up', () => {
    const pool = particlePool({ electron: { realPicks: 1 } });
    const s = score('electron', pool, 1);
    expect(Number.isFinite(s.points)).toBe(true);
    expect(s.points).toBeGreaterThan(0);
  });

  it('one submission barely moves the score away from the prior', () => {
    const cold = score('muon').points;
    const warm = score('muon', particlePool({ muon: { realPicks: 1 } }), 1).points;
    expect(Math.abs(warm - cold)).toBeLessThanOrEqual(2);
  });

  it('is stable across a handful of players', () => {
    for (const n of [1, 2, 5, 10, 25]) {
      const pool = particlePool({ electron: { realPicks: n } });
      const s = score('tauneutrino', pool, n);
      expect(s.points).toBeGreaterThan(0);
      expect(s.points).toBeLessThanOrEqual(C.maxPoints);
    }
  });
});

describe('large populations — live data takes over', () => {
  it('an answer nobody actually picks becomes rarer than its prior suggested', () => {
    const cold = score('muon').points;
    // 10000 players, none of whom said muon
    const pool = particlePool({ electron: { realPicks: 9000 }, photon: { realPicks: 1000 } });
    const hot = score('muon', pool, 10000).points;
    expect(hot).toBeGreaterThan(cold);
  });

  it('an answer everybody actually picks becomes common despite a rare prior', () => {
    const cold = score('gluon').points;
    const pool = particlePool({ gluon: { realPicks: 9500 }, electron: { realPicks: 500 } });
    const hot = score('gluon', pool, 10000).points;
    expect(hot).toBeLessThan(cold);
  });

  it('real data outweighs the prior once players exceed N', () => {
    const pool = particlePool({ gluon: { realPicks: 5000 } });
    const s = score('gluon', pool, 5000);
    // observed share is ~1.0; the prior was 0.0077
    expect(s.effectiveFrequency).toBeGreaterThan(0.9);
  });
});

describe('score bounds', () => {
  it('never exceeds maxPoints or drops below zero', () => {
    const cases: Array<[number, number]> = [[0, 0], [1, 1], [10, 3], [1000, 500], [100000, 99999]];
    for (const [total, picks] of cases) {
      for (const p of particlePool()) {
        const pool = particlePool({ [p.id]: { realPicks: picks } });
        const s = score(p.id, pool, total);
        expect(s.points).toBeGreaterThanOrEqual(0);
        expect(s.points).toBeLessThanOrEqual(C.maxPoints);
        expect(s.rarity).toBeGreaterThanOrEqual(0);
        expect(s.rarity).toBeLessThanOrEqual(100);
      }
    }
  });

  it('survives a pool where every prior is zero', () => {
    const pool: AnswerStat[] = [
      { id: 'a', canonical: 'A', prior: 0, realPicks: 0, isTrap: false },
      { id: 'b', canonical: 'B', prior: 0, realPicks: 0, isTrap: false },
    ];
    const s = score('a', pool, 0);
    expect(Number.isFinite(s.points)).toBe(true);
    expect(s.rarity).toBe(50);
  });

  it('survives a single-answer pool', () => {
    const pool: AnswerStat[] = [{ id: 'only', canonical: 'Only', prior: 1, realPicks: 0, isTrap: false }];
    const s = score('only', pool, 0);
    expect(Number.isFinite(s.points)).toBe(true);
  });

  it('throws clearly if the answer is not in the pool', () => {
    expect(() => score('nonexistent')).toThrow(/not in the pool/);
  });
});

// ---------------------------------------------------------------- traps

describe('textbook trap system', () => {
  it('a trap pays the flat trap award, not its rarity score', () => {
    const pool = particlePool({ tauneutrino: { isTrap: true } });
    const s = score('tauneutrino', pool, 0);
    expect(s.isTrap).toBe(true);
    expect(s.basePoints).toBe(C.trapPoints);
    expect(s.points).toBe(C.trapPoints);
  });

  it('a per-answer trap override is honoured', () => {
    const pool = particlePool({ electron: { isTrap: true, trapPoints: 5 } });
    expect(score('electron', pool, 0).points).toBe(5);
  });

  it('the trap flag does not leak to the same term in another pool', () => {
    const trapped = particlePool({ muon: { isTrap: true } });
    const untrapped = particlePool();
    expect(score('muon', trapped, 0).points).toBe(C.trapPoints);
    expect(score('muon', untrapped, 0).points).not.toBe(C.trapPoints);
  });

  it('a trap still reports its true rarity for display', () => {
    const pool = particlePool({ gluon: { isTrap: true } });
    const s = score('gluon', pool, 0);
    expect(s.rarity).toBeGreaterThan(50);
    expect(s.points).toBe(C.trapPoints);
  });
});

// ---------------------------------------------------------------- timing

describe('time factor — 40s free, taper to 60s', () => {
  it('no deduction anywhere in the first 40 seconds', () => {
    for (const ms of [0, 1, 5_000, 20_000, 39_999, 40_000]) {
      expect(timeFactor(ms, C)).toBe(1);
    }
  });

  it('tapers linearly after 40 seconds', () => {
    const at50 = timeFactor(50_000, C);
    expect(at50).toBeCloseTo(1 - 0.5 * (1 - C.lateFloor), 6);
    expect(at50).toBeLessThan(1);
    expect(at50).toBeGreaterThan(C.lateFloor);
  });

  it('reaches the floor just before the round ends', () => {
    expect(timeFactor(59_999, C)).toBeCloseTo(C.lateFloor, 3);
  });

  it('is zero at and after the deadline', () => {
    expect(timeFactor(60_000, C)).toBe(0);
    expect(timeFactor(99_999, C)).toBe(0);
  });

  it('is monotonically non-increasing', () => {
    let prev = Infinity;
    for (let ms = 0; ms <= 70_000; ms += 500) {
      const f = timeFactor(ms, C);
      expect(f).toBeLessThanOrEqual(prev + 1e-12);
      prev = f;
    }
  });

  it('negative elapsed time is treated as zero', () => {
    expect(timeFactor(-5000, C)).toBe(1);
  });

  it('a full-credit answer keeps every point it earned', () => {
    const fast = score('tauneutrino', particlePool(), 0, 10_000);
    const edge = score('tauneutrino', particlePool(), 0, 40_000);
    expect(fast.points).toBe(edge.points);
    expect(fast.timeFactor).toBe(1);
  });

  it('a late answer is reduced but not wiped out', () => {
    const fast = score('tauneutrino', particlePool(), 0, 10_000).points;
    const late = score('tauneutrino', particlePool(), 0, 55_000).points;
    expect(late).toBeLessThan(fast);
    expect(late).toBeGreaterThan(0);
  });

  it('an expired answer scores nothing', () => {
    expect(score('tauneutrino', particlePool(), 0, 60_001).points).toBe(0);
  });
});

// ---------------------------------------------------------------- small sets

describe('small set damping', () => {
  it('is 1 at or above the threshold', () => {
    expect(smallSetDamping(20, 20)).toBe(1);
    expect(smallSetDamping(118, 20)).toBe(1);
  });
  it('compresses below the threshold', () => {
    expect(smallSetDamping(4, 20)).toBeLessThan(1);
    expect(smallSetDamping(4, 20)).toBeGreaterThan(0);
  });
  it('a 4-answer pool cannot claim extreme rarity', () => {
    const tiny: AnswerStat[] = [
      { id: 'a', canonical: 'A', prior: 50, realPicks: 0, isTrap: false },
      { id: 'b', canonical: 'B', prior: 30, realPicks: 0, isTrap: false },
      { id: 'c', canonical: 'C', prior: 15, realPicks: 0, isTrap: false },
      { id: 'd', canonical: 'D', prior: 5, realPicks: 0, isTrap: false },
    ];
    const rarest = scoreAnswer({ questionId: 'q', pool: tiny, answerId: 'd', totalPlayers: 0, elapsedMs: 0 });
    expect(rarest.rarity).toBeLessThan(85);
    expect(rarest.rarity).toBeGreaterThan(50);
  });
  it('a large pool is not damped', () => {
    const s = score('gluon');
    expect(s.smallSetDamping).toBeLessThan(1); // 6 answers
    const big: AnswerStat[] = Array.from({ length: 40 }, (_, i) => ({
      id: `x${i}`, canonical: `X${i}`, prior: 40 - i, realPicks: 0, isTrap: false,
    }));
    const b = scoreAnswer({ questionId: 'q', pool: big, answerId: 'x39', totalPlayers: 0, elapsedMs: 0 });
    expect(b.smallSetDamping).toBe(1);
  });
});

// ---------------------------------------------------------------- determinism

describe('determinism and snapshots', () => {
  it('the same input always gives the same output', () => {
    const a = score('tauneutrino', particlePool({ muon: { realPicks: 17 } }), 42, 12_345);
    const b = score('tauneutrino', particlePool({ muon: { realPicks: 17 } }), 42, 12_345);
    expect(a).toEqual(b);
  });

  it('a snapshot records every input used', () => {
    const s = score('muon', particlePool(), 7, 9_000);
    expect(s.scoringVersion).toBe(C.version);
    expect(s.virtualSampleSize).toBe(C.virtualSampleSize);
    expect(s.poolSize).toBe(6);
    expect(s.totalPlayers).toBe(7);
    expect(s.elapsedMs).toBe(9_000);
    expect(s.fullCreditMs).toBe(C.fullCreditMs);
    expect(s.roundMs).toBe(C.roundMs);
    for (const k of ['priorNormalised', 'effectiveFrequency', 'rarityRaw', 'timeFactor', 'points']) {
      expect(Number.isFinite((s as unknown as Record<string, number>)[k])).toBe(true);
    }
  });

  it('a later surge of submissions does not alter an already-computed snapshot', () => {
    const atTime = score('muon', particlePool(), 10, 5_000);
    const frozen = { ...atTime };
    // other players pile in afterwards
    score('muon', particlePool({ muon: { realPicks: 5000 } }), 10_000, 5_000);
    expect(atTime).toEqual(frozen);
  });

  it('a config change produces a different version stamp', () => {
    const alt: ScoringConfig = { ...C, version: 'test-2', trapPoints: 1 };
    const s = scoreAnswer({
      questionId: 'q', pool: particlePool({ muon: { isTrap: true } }),
      answerId: 'muon', totalPlayers: 0, elapsedMs: 0, config: alt,
    });
    expect(s.scoringVersion).toBe('test-2');
    expect(s.points).toBe(1);
  });
});

describe('effectiveFrequency', () => {
  it('equals the prior with no players', () => {
    expect(effectiveFrequency(0.25, 0, 0, 200)).toBeCloseTo(0.25, 10);
  });
  it('moves toward the observed share as players arrive', () => {
    const f = effectiveFrequency(0.01, 200, 200, 200);
    expect(f).toBeGreaterThan(0.01);
    expect(f).toBeLessThan(1);
  });
  it('is clamped into (0, 1]', () => {
    expect(effectiveFrequency(0, 0, 0, 200)).toBeGreaterThan(0);
    expect(effectiveFrequency(1, 1000, 1000, 200)).toBeLessThanOrEqual(1);
  });
  it('ignores negative counts', () => {
    expect(effectiveFrequency(0.1, -5, -5, 200)).toBeCloseTo(0.1, 10);
  });
});

describe('reveal alternatives', () => {
  it('returns other valid answers, never the player\u2019s own', () => {
    const alts = alternativesForReveal(particlePool(), 'muon', 0, 3);
    expect(alts).not.toContain('Muon');
    expect(alts.length).toBe(3);
  });
  it('never surfaces a trap as an alternative', () => {
    const pool = particlePool({ gluon: { isTrap: true }, tauneutrino: { isTrap: true } });
    const alts = alternativesForReveal(pool, 'muon', 0, 3);
    expect(alts).not.toContain('Gluon');
    expect(alts).not.toContain('Tau neutrino');
  });
  it('does not reveal the whole pool', () => {
    const alts = alternativesForReveal(particlePool(), 'muon', 0, 3);
    expect(alts.length).toBeLessThan(particlePool().length);
  });
  it('copes when there are fewer alternatives than requested', () => {
    const pool: AnswerStat[] = [
      { id: 'a', canonical: 'A', prior: 1, realPicks: 0, isTrap: false },
      { id: 'b', canonical: 'B', prior: 1, realPicks: 0, isTrap: false },
    ];
    expect(alternativesForReveal(pool, 'a', 0, 3).length).toBe(1);
  });
});
