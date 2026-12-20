import { describe, it, expect } from 'vitest';
import { dailyRun, buildRun, seedFrom, rng, dayKey, expertRun, disciplineRun } from '@/lib/daily';
import { ROUNDS_PER_GAME } from '@/lib/engine/scoring';
import { DISCIPLINES } from '@/data/questions/types';

describe('daily determinism', () => {
  it('the same day always yields the same seven prompts in the same order', () => {
    const a = dailyRun('2027-03-14').map((q) => q.id);
    const b = dailyRun('2027-03-14').map((q) => q.id);
    expect(a).toEqual(b);
    expect(a.length).toBe(ROUNDS_PER_GAME);
  });

  it('different days yield different runs', () => {
    const a = dailyRun('2027-03-14').map((q) => q.id).join();
    const b = dailyRun('2027-03-15').map((q) => q.id).join();
    expect(a).not.toBe(b);
  });

  it('produces a full seven rounds for a long stretch of days', () => {
    const short: string[] = [];
    for (let i = 0; i < 400; i += 1) {
      const d = new Date(Date.UTC(2027, 0, 1 + i));
      const run = dailyRun(dayKey(d));
      if (run.length !== ROUNDS_PER_GAME) short.push(dayKey(d));
    }
    expect(short).toEqual([]);
  });

  it('never repeats a question inside one run', () => {
    for (let i = 0; i < 200; i += 1) {
      const run = dailyRun(dayKey(new Date(Date.UTC(2028, 0, 1 + i))));
      expect(new Set(run.map((q) => q.id)).size).toBe(run.length);
    }
  });

  it('descends through the depth tiers in order', () => {
    const run = dailyRun('2027-06-01');
    const tiers = run.map((q) => q.difficulty);
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b));
  });

  it('spreads disciplines rather than stacking one', () => {
    let worst = 0;
    for (let i = 0; i < 120; i += 1) {
      const run = dailyRun(dayKey(new Date(Date.UTC(2029, 0, 1 + i))));
      const counts = new Map<string, number>();
      for (const q of run) counts.set(q.discipline, (counts.get(q.discipline) ?? 0) + 1);
      worst = Math.max(worst, Math.max(...counts.values()));
    }
    // 7 rounds across 6 disciplines: at most a modest amount of doubling up.
    expect(worst).toBeLessThanOrEqual(3);
  });

  it('gives reasonable variety across a year', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 365; i += 1) {
      for (const q of dailyRun(dayKey(new Date(Date.UTC(2030, 0, 1 + i))))) seen.add(q.id);
    }
    expect(seen.size).toBeGreaterThan(50);
  });
});

describe('dayKey', () => {
  it('is UTC and ISO-shaped', () => {
    expect(dayKey(new Date('2027-03-14T23:59:59Z'))).toBe('2027-03-14');
    expect(dayKey(new Date('2027-03-15T00:00:01Z'))).toBe('2027-03-15');
  });
});

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = Array.from({ length: 10 }, rng(12345));
    const r = rng(12345);
    const b = Array.from({ length: 10 }, () => r());
    expect(Array.from({ length: 10 }, rng(12345))).toEqual(a);
    expect(b.length).toBe(10);
  });
  it('stays within [0,1)', () => {
    const r = rng(999);
    for (let i = 0; i < 5000; i += 1) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('different seeds diverge', () => {
    expect(rng(1)()).not.toBe(rng(2)());
  });
});

describe('seedFrom', () => {
  it('is stable and well distributed', () => {
    expect(seedFrom('a')).toBe(seedFrom('a'));
    expect(seedFrom('a')).not.toBe(seedFrom('b'));
    const seeds = new Set(Array.from({ length: 500 }, (_, i) => seedFrom(`d${i}`)));
    expect(seeds.size).toBe(500);
  });
});

describe('other modes', () => {
  it('expert mode stays in the deep tiers', () => {
    const run = expertRun(42);
    expect(run.length).toBe(ROUNDS_PER_GAME);
    for (const q of run) expect(q.difficulty).toBeGreaterThanOrEqual(4);
    expect(new Set(run.map((q) => q.id)).size).toBe(run.length);
  });

  it('a discipline run stays inside its discipline and still fills seven rounds', () => {
    for (const d of DISCIPLINES) {
      const run = disciplineRun(d, 7);
      expect(run.length, `${d} produced ${run.length} rounds`).toBe(ROUNDS_PER_GAME);
      for (const q of run) expect(q.discipline).toBe(d);
      expect(new Set(run.map((q) => q.id)).size).toBe(run.length);
    }
  });

  it('buildRun is deterministic for a seed', () => {
    expect(buildRun(777).map((q) => q.id)).toEqual(buildRun(777).map((q) => q.id));
  });
});
