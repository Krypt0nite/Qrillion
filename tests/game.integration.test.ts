import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '@/lib/db';
import { startGame, serveRound, submitAnswer, expireRound, gameSummary } from '@/lib/game';
import { hashPassword, verifyPassword } from '@/lib/auth';
import { SCORING, ROUNDS_PER_GAME } from '@/lib/engine/scoring';
import { dayKey } from '@/lib/daily';

/**
 * Phase 5 / Phase 7 gate: the whole game loop against a real database.
 *
 * These tests go through the service layer rather than HTTP, so they exercise
 * exactly the code the routes call, including every database write.
 */

let userId = '';
let otherUserId = '';

/** The answers for a question, straight from the database. Test-only. */
async function poolFor(questionId: string) {
  return db.answer.findMany({ where: { questionId }, orderBy: { priorFamiliarity: 'asc' } });
}

/** Rewind a round's clock to simulate elapsed time without waiting for it. */
async function rewind(gameId: string, index: number, byMs: number) {
  const r = await db.round.findFirst({ where: { gameId, index } });
  if (!r?.servedAt || !r.deadlineAt) throw new Error('round not served');
  await db.round.update({
    where: { id: r.id },
    data: {
      servedAt: new Date(r.servedAt.getTime() - byMs),
      deadlineAt: new Date(r.deadlineAt.getTime() - byMs),
    },
  });
}

beforeAll(async () => {
  const u = await db.user.create({
    data: { email: 'player@test.local', passwordHash: await hashPassword('a-long-enough-password'), displayName: 'Test Player' },
  });
  userId = u.id;
  const o = await db.user.create({
    data: { email: 'other@test.local', passwordHash: await hashPassword('another-long-password'), displayName: 'Other Player' },
  });
  otherUserId = o.id;
});

describe('database seeded correctly', () => {
  it('holds the whole question bank', async () => {
    expect(await db.question.count()).toBeGreaterThanOrEqual(100);
    expect(await db.answer.count()).toBeGreaterThanOrEqual(2000);
  });
  it('every question has at least one answer', async () => {
    const qs = await db.question.findMany({ include: { _count: { select: { answers: true } } } });
    expect(qs.filter((q) => q._count.answers === 0).map((q) => q.id)).toEqual([]);
  });
  it('flags small sets', async () => {
    expect(await db.question.count({ where: { isSmallSet: true } })).toBeGreaterThan(0);
  });
  it('loaded the achievements', async () => {
    expect(await db.achievement.count()).toBeGreaterThanOrEqual(16);
  });
});

describe('password hashing', () => {
  it('verifies a correct password and rejects a wrong one', async () => {
    const h = await hashPassword('correct horse battery staple');
    expect(await verifyPassword('correct horse battery staple', h)).toBe(true);
    expect(await verifyPassword('wrong horse battery staple', h)).toBe(false);
  });
  it('produces a different hash each time for the same password', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });
  it('never throws on a malformed stored hash', async () => {
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('x', '')).toBe(false);
  });
});

describe('starting a run', () => {
  it('creates seven rounds', async () => {
    const g = await startGame(userId, 'endless');
    expect(g.totalRounds).toBe(ROUNDS_PER_GAME);
    const rounds = await db.round.findMany({ where: { gameId: g.gameId } });
    expect(rounds.length).toBe(ROUNDS_PER_GAME);
    expect(rounds.every((r) => r.status === 'pending')).toBe(true);
  });

  it('freezes the scoring version at creation', async () => {
    const g = await startGame(userId, 'endless');
    const game = await db.game.findUnique({ where: { id: g.gameId } });
    expect(game?.scoringVersion).toBe(SCORING.version);
  });

  it('gives one daily run per player per day, and resumes it', async () => {
    const first = await startGame(userId, 'daily');
    expect(first.resumed).toBe(false);
    const second = await startGame(userId, 'daily');
    expect(second.resumed).toBe(true);
    expect(second.gameId).toBe(first.gameId);

    const count = await db.game.count({ where: { userId, mode: 'daily', dayKey: dayKey() } });
    expect(count).toBe(1);
  });

  it('gives two different players the SAME daily questions', async () => {
    const a = await startGame(userId, 'daily');
    const b = await startGame(otherUserId, 'daily');
    const ra = await db.round.findMany({ where: { gameId: a.gameId }, orderBy: { index: 'asc' } });
    const rb = await db.round.findMany({ where: { gameId: b.gameId }, orderBy: { index: 'asc' } });
    expect(ra.map((r) => r.questionId)).toEqual(rb.map((r) => r.questionId));
  });
});

describe('serving a round', () => {
  it('starts the clock and returns the prompt without the answers', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);

    expect(r.prompt.length).toBeGreaterThan(5);
    expect(r.inclusion.length).toBeGreaterThan(5);
    expect(r.remainingMs).toBeGreaterThan(0);
    expect(r.roundMs).toBe(SCORING.roundMs);
    expect(r.fullCreditMs).toBe(SCORING.fullCreditMs);

    // Nothing in the payload may hint at the pool.
    const json = JSON.stringify(r).toLowerCase();
    expect(json).not.toContain('canonical');
    expect(json).not.toContain('answers');
    expect(json).not.toContain('poolsize');
  });

  it('does not extend the deadline when the same round is re-served', async () => {
    const g = await startGame(userId, 'endless');
    const first = await serveRound(userId, g.gameId, 0);
    await new Promise((r) => setTimeout(r, 60));
    const second = await serveRound(userId, g.gameId, 0);
    expect(second.deadlineAt).toBe(first.deadlineAt);
    expect(second.remainingMs).toBeLessThan(first.remainingMs);
  });

  it('grants reading time before the clock starts', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    expect(r.remainingMs).toBeGreaterThan(SCORING.roundMs);
    expect(r.remainingMs).toBeLessThanOrEqual(SCORING.roundMs + SCORING.readingMs);
  });

  it('refuses to serve rounds out of order', async () => {
    const g = await startGame(userId, 'endless');
    await expect(serveRound(userId, g.gameId, 3)).rejects.toThrow(/previous round/);
  });

  it('refuses to serve another player\u2019s game', async () => {
    const g = await startGame(userId, 'endless');
    await expect(serveRound(otherUserId, g.gameId, 0)).rejects.toThrow(/not found/);
  });
});

describe('submitting answers', () => {
  it('accepts a correct answer and reveals the science', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    const pool = await poolFor(r.questionId);
    const rare = pool[0]!;

    const res = await submitAnswer(userId, g.gameId, 0, rare.canonical);
    expect(res.accepted).toBe(true);
    expect(res.reveal).toBeDefined();
    expect(res.reveal!.canonical).toBe(rare.canonical);
    expect(res.reveal!.description).not.toBeNull();
    expect(res.reveal!.description!.length).toBeGreaterThan(10);
    expect(res.reveal!.points).toBeGreaterThan(0);
    expect(res.reveal!.rarity).toBeGreaterThanOrEqual(0);
    expect(res.reveal!.alternatives.length).toBeGreaterThan(0);
    expect(res.reveal!.alternatives).not.toContain(rare.canonical);
  });

  it('rejects a wrong answer, costs no points, and leaks nothing', async () => {
    const g = await startGame(userId, 'endless');
    await serveRound(userId, g.gameId, 0);

    const res = await submitAnswer(userId, g.gameId, 0, 'definitely not a real answer');
    expect(res.accepted).toBe(false);
    expect(res.reveal).toBeUndefined();
    expect(Object.keys(res).sort()).toEqual(['accepted']);

    const round = await db.round.findFirst({ where: { gameId: g.gameId, index: 0 } });
    expect(round?.status).toBe('active');
    expect(round?.points).toBeNull();
  });

  it('allows unlimited attempts until the clock stops it', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    for (let i = 0; i < 6; i += 1) {
      const res = await submitAnswer(userId, g.gameId, 0, `wrong guess ${i}`);
      expect(res.accepted).toBe(false);
    }
    const pool = await poolFor(r.questionId);
    const res = await submitAnswer(userId, g.gameId, 0, pool[0]!.canonical);
    expect(res.accepted).toBe(true);

    const round = await db.round.findFirst({ where: { gameId: g.gameId, index: 0 } });
    expect(round?.attempts).toBe(7);
  });

  it('scores a rare answer well above a textbook trap', async () => {
    // chem.allotrope-carbon: Diamond is flagged a trap, Cyclocarbon is rare.
    const gA = await startGame(userId, 'endless');
    const trapRound = await db.round.findFirst({ where: { gameId: gA.gameId, index: 0 } });
    // Point both games at the same known question for a fair comparison.
    await db.round.update({ where: { id: trapRound!.id }, data: { questionId: 'chem.allotrope-carbon' } });
    await serveRound(userId, gA.gameId, 0);
    const trap = await submitAnswer(userId, gA.gameId, 0, 'Diamond');

    const gB = await startGame(userId, 'endless');
    const rareRound = await db.round.findFirst({ where: { gameId: gB.gameId, index: 0 } });
    await db.round.update({ where: { id: rareRound!.id }, data: { questionId: 'chem.allotrope-carbon' } });
    await serveRound(userId, gB.gameId, 0);
    const rare = await submitAnswer(userId, gB.gameId, 0, 'Cyclocarbon');

    expect(trap.accepted).toBe(true);
    expect(rare.accepted).toBe(true);
    expect(trap.reveal!.wasTrap).toBe(true);
    expect(trap.reveal!.points).toBe(SCORING.trapPoints);
    expect(rare.reveal!.points).toBeGreaterThan(trap.reveal!.points * 3);
  });

  it('accepts an alias and a chemical symbol', async () => {
    const g = await startGame(userId, 'endless');
    const round = await db.round.findFirst({ where: { gameId: g.gameId, index: 0 } });
    await db.round.update({ where: { id: round!.id }, data: { questionId: 'chem.element-noble' } });
    await serveRound(userId, g.gameId, 0);
    const res = await submitAnswer(userId, g.gameId, 0, 'Kr');
    expect(res.accepted).toBe(true);
    expect(res.reveal!.canonical).toBe('Krypton');
  });

  it('offers a correction for a typo and accepts it only once confirmed', async () => {
    const g = await startGame(userId, 'endless');
    const round = await db.round.findFirst({ where: { gameId: g.gameId, index: 0 } });
    await db.round.update({ where: { id: round!.id }, data: { questionId: 'chem.element-lanthanide' } });
    await serveRound(userId, g.gameId, 0);

    const first = await submitAnswer(userId, g.gameId, 0, 'Gadolinum');
    expect(first.accepted).toBe(false);
    expect(first.suggestion).toBe('Gadolinium');

    const second = await submitAnswer(userId, g.gameId, 0, 'Gadolinum', first.suggestion);
    expect(second.accepted).toBe(true);
  });

  it('treats a duplicate submission as idempotent, not as a second score', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    const pool = await poolFor(r.questionId);

    const first = await submitAnswer(userId, g.gameId, 0, pool[0]!.canonical);
    const again = await submitAnswer(userId, g.gameId, 0, pool[0]!.canonical);

    expect(first.accepted).toBe(true);
    expect(again.accepted).toBe(true);
    expect(again.reveal!.points).toBe(first.reveal!.points);

    const game = await db.game.findUnique({ where: { id: g.gameId } });
    expect(game!.totalScore).toBe(first.reveal!.points);
  });

  it('refuses a submission from another player', async () => {
    const g = await startGame(userId, 'endless');
    await serveRound(userId, g.gameId, 0);
    await expect(submitAnswer(otherUserId, g.gameId, 0, 'anything')).rejects.toThrow(/not found/);
  });
});

describe('server-authoritative timing', () => {
  it('awards full points inside the full-credit window', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    await rewind(g.gameId, 0, SCORING.readingMs + 20_000); // 20s elapsed
    const pool = await poolFor(r.questionId);
    const res = await submitAnswer(userId, g.gameId, 0, pool[0]!.canonical);
    expect(res.accepted).toBe(true);
    expect(res.reveal!.timeFactor).toBe(1);
    expect(res.reveal!.points).toBe(res.reveal!.basePoints);
  });

  it('reduces points for a late answer', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    await rewind(g.gameId, 0, SCORING.readingMs + 52_000); // 52s elapsed
    const pool = await poolFor(r.questionId);
    const res = await submitAnswer(userId, g.gameId, 0, pool[0]!.canonical);
    expect(res.accepted).toBe(true);
    expect(res.reveal!.timeFactor).toBeLessThan(1);
    expect(res.reveal!.timeFactor).toBeGreaterThan(SCORING.lateFloor - 0.01);
    expect(res.reveal!.points).toBeLessThan(res.reveal!.basePoints!);
    expect(res.reveal!.points).toBeGreaterThan(0);
  });

  it('refuses a correct answer submitted after the deadline', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    const pool = await poolFor(r.questionId);
    await rewind(g.gameId, 0, SCORING.readingMs + SCORING.roundMs + 5_000);

    const res = await submitAnswer(userId, g.gameId, 0, pool[0]!.canonical);
    expect(res.accepted).toBe(false);
    expect(res.expired).toBe(true);
    expect(res.reveal!.points).toBe(0);

    const round = await db.round.findFirst({ where: { gameId: g.gameId, index: 0 } });
    expect(round?.status).toBe('expired');
  });

  it('reloading the page cannot buy more time', async () => {
    const g = await startGame(userId, 'endless');
    await serveRound(userId, g.gameId, 0);
    await rewind(g.gameId, 0, SCORING.readingMs + SCORING.roundMs + 1_000);
    const again = await serveRound(userId, g.gameId, 0);
    expect(again.remainingMs).toBe(0);
  });

  it('refuses to expire a round whose clock is still running', async () => {
    const g = await startGame(userId, 'endless');
    await serveRound(userId, g.gameId, 0);
    await expect(expireRound(userId, g.gameId, 0)).rejects.toThrow(/not expired/);
  });

  it('expires a round once its deadline has truly passed', async () => {
    const g = await startGame(userId, 'endless');
    await serveRound(userId, g.gameId, 0);
    await rewind(g.gameId, 0, SCORING.readingMs + SCORING.roundMs + 1_000);
    const reveal = await expireRound(userId, g.gameId, 0);
    expect(reveal.expired).toBe(true);
    expect(reveal.points).toBe(0);
    // An expired round still teaches: it shows what could have been named.
    expect(reveal.alternatives.length).toBeGreaterThan(0);
  });
});

describe('a complete seven-round run', () => {
  it('plays through, scores, and finishes', async () => {
    const g = await startGame(userId, 'endless');
    let expected = 0;

    for (let i = 0; i < ROUNDS_PER_GAME; i += 1) {
      const r = await serveRound(userId, g.gameId, i);
      expect(r.index).toBe(i);

      const pool = await poolFor(r.questionId);
      // Rarest first, so the run exercises high scores.
      const res = await submitAnswer(userId, g.gameId, i, pool[0]!.canonical);
      expect(res.accepted, `round ${i} rejected "${pool[0]!.canonical}"`).toBe(true);
      expected += res.reveal!.points;
    }

    const game = await db.game.findUnique({ where: { id: g.gameId } });
    expect(game?.status).toBe('complete');
    expect(game?.finishedAt).toBeTruthy();
    expect(game?.totalScore).toBe(expected);

    const summary = await gameSummary(userId, g.gameId);
    expect(summary.rounds.length).toBe(ROUNDS_PER_GAME);
    expect(summary.totalScore).toBe(expected);
    expect(summary.maxScore).toBe(SCORING.maxPoints * ROUNDS_PER_GAME);
    expect(summary.rounds.every((r) => r.answered)).toBe(true);
  });

  it('handles a run with a mix of hits, misses and a timeout', async () => {
    const g = await startGame(userId, 'endless');

    for (let i = 0; i < ROUNDS_PER_GAME; i += 1) {
      const r = await serveRound(userId, g.gameId, i);
      if (i === 3) {
        // let this one expire
        await rewind(g.gameId, i, SCORING.readingMs + SCORING.roundMs + 1_000);
        await expireRound(userId, g.gameId, i);
        continue;
      }
      await submitAnswer(userId, g.gameId, i, 'a wrong first guess');
      const pool = await poolFor(r.questionId);
      await submitAnswer(userId, g.gameId, i, pool[0]!.canonical);
    }

    const summary = await gameSummary(userId, g.gameId);
    expect(summary.status).toBe('complete');
    expect(summary.rounds.filter((r) => r.answered).length).toBe(ROUNDS_PER_GAME - 1);
    expect(summary.rounds[3]!.points).toBe(0);
    expect(summary.totalScore).toBeGreaterThan(0);
  });

  it('awards XP and records progression once the run completes', async () => {
    const before = await db.user.findUnique({ where: { id: otherUserId } });
    const g = await startGame(otherUserId, 'endless');
    for (let i = 0; i < ROUNDS_PER_GAME; i += 1) {
      const r = await serveRound(otherUserId, g.gameId, i);
      const pool = await poolFor(r.questionId);
      await submitAnswer(otherUserId, g.gameId, i, pool[0]!.canonical);
    }
    const after = await db.user.findUnique({ where: { id: otherUserId } });
    expect(after!.xp).toBeGreaterThan(before!.xp);

    const mastery = await db.disciplineMastery.findMany({ where: { userId: otherUserId } });
    expect(mastery.length).toBeGreaterThan(0);

    const unlocked = await db.userAchievement.findMany({ where: { userId: otherUserId } });
    expect(unlocked.length).toBeGreaterThan(0);
  });
});

describe('score stability', () => {
  it('a finished round keeps its score when later players answer the same question', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    const pool = await poolFor(r.questionId);
    const target = pool[0]!;

    const first = await submitAnswer(userId, g.gameId, 0, target.canonical);
    const scored = first.reveal!.points;

    // Simulate a surge of other players giving the same answer.
    await db.answer.update({ where: { id: target.id }, data: { realPicks: { increment: 500 } } });
    await db.questionStat.update({
      where: { questionId: r.questionId }, data: { totalPlayers: { increment: 500 } },
    });

    const stored = await db.round.findFirst({ where: { gameId: g.gameId, index: 0 } });
    expect(stored!.points).toBe(scored);

    const summary = await gameSummary(userId, g.gameId);
    expect(summary.rounds[0]!.points).toBe(scored);
  });

  it('records a full snapshot of the inputs behind every score', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    const pool = await poolFor(r.questionId);
    await submitAnswer(userId, g.gameId, 0, pool[0]!.canonical);

    const round = await db.round.findFirst({ where: { gameId: g.gameId, index: 0 } });
    const snap = JSON.parse(round!.snapshotJson!);
    for (const k of ['scoringVersion', 'priorNormalised', 'realPicks', 'totalPlayers',
      'virtualSampleSize', 'effectiveFrequency', 'rarity', 'basePoints', 'timeFactor', 'points']) {
      expect(snap[k], `snapshot is missing ${k}`).toBeDefined();
    }
    expect(snap.scoringVersion).toBe(SCORING.version);
  });

  it('increments the live counters that shape future scoring', async () => {
    const g = await startGame(userId, 'endless');
    const r = await serveRound(userId, g.gameId, 0);
    const pool = await poolFor(r.questionId);
    const target = pool[0]!;

    const beforeAnswer = target.realPicks;
    const beforeStat = (await db.questionStat.findUnique({ where: { questionId: r.questionId } }))!.totalPlayers;

    await submitAnswer(userId, g.gameId, 0, target.canonical);

    const afterAnswer = await db.answer.findUnique({ where: { id: target.id } });
    const afterStat = await db.questionStat.findUnique({ where: { questionId: r.questionId } });
    expect(afterAnswer!.realPicks).toBe(beforeAnswer + 1);
    expect(afterStat!.totalPlayers).toBe(beforeStat + 1);
  });
});
