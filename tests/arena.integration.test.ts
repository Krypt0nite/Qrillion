import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '../src/lib/db';
import { hashPassword } from '../src/lib/auth';
import {
  createMatch, joinMatch, setReady, startMatch, matchState,
  submitArenaAnswer, leaveMatch, openLobbies, sweepAbandoned, MAX_PLAYERS,
} from '../src/lib/arena';
import { SCORING } from '../src/lib/engine/scoring';

/**
 * Arena integration tests.
 *
 * The thing worth testing here is not "does a room work" but "is the room
 * fair": one deadline for everybody, no way to answer twice, no way to see
 * somebody else's answer while the round is live, and no way for a client to
 * advance the match early.
 *
 * Time is manipulated by back-dating `roundEndsAt` in the database rather
 * than by sleeping, so the suite stays fast and deterministic.
 */

let alice = '';
let bob = '';
let carol = '';

async function makeUser(tag: string): Promise<string> {
  const u = await db.user.create({
    data: {
      email: `arena-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.local`,
      displayName: `Arena ${tag}`,
      passwordHash: await hashPassword('a-sufficiently-long-passphrase'),
    },
  });
  return u.id;
}

/** Pull a genuinely accepted answer for the question now running. */
async function anAnswerFor(matchId: string, userId: string): Promise<string> {
  const s = await matchState(userId, matchId);
  const rows = await db.answer.findMany({
    where: { questionId: s.question!.id }, take: 5,
  });
  return rows[0]!.canonical;
}

async function anotherAnswerFor(matchId: string, userId: string): Promise<string> {
  const s = await matchState(userId, matchId);
  const rows = await db.answer.findMany({
    where: { questionId: s.question!.id }, take: 5,
  });
  return rows[1]!.canonical;
}

/** Push the room's deadline into the past, as if the clock had run out. */
async function expireRound(matchId: string): Promise<void> {
  await db.match.update({
    where: { id: matchId },
    data: { roundEndsAt: new Date(Date.now() - 1_000) },
  });
}

beforeAll(async () => {
  alice = await makeUser('alice');
  bob = await makeUser('bob');
  carol = await makeUser('carol');
});

describe('arena: opening and joining', () => {
  it('creates a room with a code and puts the host in it, ready', async () => {
    const { matchId, code } = await createMatch(alice);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);

    const s = await matchState(alice, matchId);
    expect(s.status).toBe('lobby');
    expect(s.players).toHaveLength(1);
    expect(s.isHost).toBe(true);
    expect(s.players[0]!.ready).toBe(true);
    expect(s.roundCount).toBe(7);
  });

  it('issues codes from an alphabet with no look-alike characters', async () => {
    const codes: string[] = [];
    for (let i = 0; i < 6; i += 1) codes.push((await createMatch(alice)).code);
    for (const c of codes) expect(c).not.toMatch(/[ILO01]/);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('lets a second player join by code, case-insensitively', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code.toLowerCase());

    const s = await matchState(bob, matchId);
    expect(s.players).toHaveLength(2);
    expect(s.isHost).toBe(false);
    expect(s.players.find((p) => p.isYou)!.ready).toBe(false);
  });

  it('is idempotent: joining twice does not duplicate a player', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await joinMatch(bob, code);
    const s = await matchState(alice, matchId);
    expect(s.players).toHaveLength(2);
  });

  it('refuses an unknown code', async () => {
    await expect(joinMatch(bob, 'ZZZZZZ')).rejects.toThrow('no match with that code');
  });

  it('refuses a player who is not in the room', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await expect(matchState(carol, matchId)).rejects.toThrow('you are not in this match');
  });

  it('caps the room', async () => {
    const { matchId, code } = await createMatch(alice);
    const ids: string[] = [];
    for (let i = 0; i < MAX_PLAYERS - 1; i += 1) {
      const u = await makeUser(`fill${i}`);
      ids.push(u);
      await joinMatch(u, code);
    }
    expect((await matchState(alice, matchId)).players).toHaveLength(MAX_PLAYERS);

    const onePlayerTooMany = await makeUser('overflow');
    await expect(joinMatch(onePlayerTooMany, code)).rejects.toThrow('that match is full');
  });
});

describe('arena: starting', () => {
  it('only the host may start it', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await setReady(bob, matchId, true);
    await expect(startMatch(bob, matchId)).rejects.toThrow('only the host can start');
  });

  it('refuses to start with one player', async () => {
    const { matchId } = await createMatch(alice);
    await expect(startMatch(alice, matchId)).rejects.toThrow('at least two players');
  });

  it('refuses to start twice', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await setReady(bob, matchId, true);
    await startMatch(alice, matchId);
    await expect(startMatch(alice, matchId)).rejects.toThrow('already started');
  });

  it('opens round 0 with a question and a running clock', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await setReady(bob, matchId, true);
    await startMatch(alice, matchId);

    const s = await matchState(alice, matchId);
    expect(s.status).toBe('running');
    expect(s.currentRound).toBe(0);
    expect(s.question).not.toBeNull();
    expect(s.question!.prompt.length).toBeGreaterThan(10);
    expect(s.remainingMs).toBeGreaterThan(SCORING.roundMs - 5_000);
    expect(s.roundMs).toBe(60_000);
    expect(s.fullCreditMs).toBe(40_000);
  });
});

describe('arena: fairness', () => {
  async function running() {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await setReady(bob, matchId, true);
    await startMatch(alice, matchId);
    return matchId;
  }

  it('gives every player the same question and the same deadline', async () => {
    const matchId = await running();
    const a = await matchState(alice, matchId);
    const b = await matchState(bob, matchId);

    expect(a.question!.id).toBe(b.question!.id);
    // Both read the same stored deadline; the only difference is the few
    // milliseconds between the two reads.
    expect(Math.abs(a.remainingMs - b.remainingMs)).toBeLessThan(2_000);
  });

  it('never ships the answer pool to a player', async () => {
    const matchId = await running();
    const json = JSON.stringify(await matchState(alice, matchId)).toLowerCase();
    for (const leak of ['canonical', 'aliases', 'poolsize', 'normalized', 'istrap']) {
      expect(json).not.toContain(leak);
    }
  });

  it('accepts a correct answer and scores it', async () => {
    const matchId = await running();
    const answer = await anAnswerFor(matchId, alice);

    const res = await submitArenaAnswer(alice, matchId, answer);
    expect(res.accepted).toBe(true);
    expect(res.points).toBeGreaterThan(0);
    expect(res.rarity).toBeGreaterThanOrEqual(0);
    expect(res.canonical).toBe(answer);

    const s = await matchState(alice, matchId);
    expect(s.yourResult!.points).toBe(res.points);
    expect(s.players.find((p) => p.isYou)!.score).toBe(res.points);
  });

  it('locks a player to one scoring answer per round', async () => {
    const matchId = await running();
    const first = await anAnswerFor(matchId, alice);
    const second = await anotherAnswerFor(matchId, alice);

    const one = await submitArenaAnswer(alice, matchId, first);
    const two = await submitArenaAnswer(alice, matchId, second);

    expect(two.locked).toBe(true);
    expect(two.points).toBe(one.points);

    const s = await matchState(alice, matchId);
    expect(s.players.find((p) => p.isYou)!.score).toBe(one.points);
  });

  it('a wrong answer costs nothing and does not lock the round', async () => {
    const matchId = await running();
    const miss = await submitArenaAnswer(alice, matchId, 'zzzz definitely not an answer');
    expect(miss.accepted).toBe(false);
    expect(miss.locked).toBeUndefined();

    const good = await submitArenaAnswer(alice, matchId, await anAnswerFor(matchId, alice));
    expect(good.accepted).toBe(true);
  });

  it('does not reveal what another player answered while the round is live', async () => {
    const matchId = await running();
    await submitArenaAnswer(alice, matchId, await anAnswerFor(matchId, alice));

    const seenByBob = await matchState(bob, matchId);
    const aliceRow = seenByBob.players.find((p) => !p.isYou)!;

    // Bob may see THAT she answered — the tension is the point — but not what.
    expect(aliceRow.answeredThisRound).toBe(true);
    expect(aliceRow.lastRound).toBeNull();
    expect(JSON.stringify(seenByBob)).not.toContain(aliceRow.score > 0 ? '"canonical"' : '"canonical"');
  });

  it('refuses an answer once the shared deadline has passed', async () => {
    const matchId = await running();

    // The answer must be fetched BEFORE the clock is wound on: reading the
    // state is itself what advances the room, so looking it up afterwards
    // would be answering round 1, not a late round 0.
    const answer = await anAnswerFor(matchId, bob);
    await expireRound(matchId);

    const res = await submitArenaAnswer(bob, matchId, answer, undefined, 0);
    expect(res.accepted).toBe(false);
    expect(res.locked).toBe(true);
    expect(res.stale).toBe(true);
    expect(res.points).toBe(0);

    // And nothing was scored for it.
    const s = await matchState(bob, matchId);
    expect(s.players.find((p) => p.isYou)!.score).toBe(0);
  });
});

describe('arena: advancing and finishing', () => {
  async function running() {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await setReady(bob, matchId, true);
    await startMatch(alice, matchId);
    return matchId;
  }

  it('advances to the next round when the clock runs out, not before', async () => {
    const matchId = await running();
    expect((await matchState(alice, matchId)).currentRound).toBe(0);

    // Still inside the window: reading the state must not move it on.
    expect((await matchState(bob, matchId)).currentRound).toBe(0);

    await expireRound(matchId);
    const after = await matchState(alice, matchId);
    expect(after.currentRound).toBe(1);
    expect(after.remainingMs).toBeGreaterThan(SCORING.roundMs - 5_000);
  });

  it('two simultaneous polls cannot skip a round between them', async () => {
    const matchId = await running();
    await expireRound(matchId);

    const [a, b] = await Promise.all([
      matchState(alice, matchId),
      matchState(bob, matchId),
    ]);
    expect(Math.max(a.currentRound, b.currentRound)).toBe(1);
  });

  it('shows the previous round once it is closed', async () => {
    const matchId = await running();
    const answer = await anAnswerFor(matchId, alice);
    const res = await submitArenaAnswer(alice, matchId, answer);

    await expireRound(matchId);
    const seenByBob = await matchState(bob, matchId);
    const aliceRow = seenByBob.players.find((p) => !p.isYou)!;

    expect(aliceRow.lastRound).not.toBeNull();
    expect(aliceRow.lastRound!.points).toBe(res.points);
    expect(aliceRow.lastRound!.canonical).toBe(answer);
  });

  it('completes after the last round and accumulates the score', async () => {
    const matchId = await running();
    let total = 0;

    for (let r = 0; r < 7; r += 1) {
      const s = await matchState(alice, matchId);
      if (s.status !== 'running') break;
      const answer = await anAnswerFor(matchId, alice);
      const res = await submitArenaAnswer(alice, matchId, answer);
      if (res.accepted) total += res.points ?? 0;
      await expireRound(matchId);
    }

    const end = await matchState(alice, matchId);
    expect(end.status).toBe('complete');
    expect(end.players.find((p) => p.isYou)!.score).toBe(total);
    expect(total).toBeGreaterThan(0);
  });

  it('a finished match refuses further answers', async () => {
    const matchId = await running();
    for (let r = 0; r < 8; r += 1) {
      await expireRound(matchId);
      await matchState(alice, matchId);
    }
    expect((await matchState(alice, matchId)).status).toBe('complete');
    await expect(submitArenaAnswer(alice, matchId, 'anything'))
      .rejects.toThrow('no round is running');
  });
});

describe('arena: leaving and listing', () => {
  it('hands the room to somebody else when the host leaves', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await leaveMatch(alice, matchId);

    const s = await matchState(bob, matchId);
    expect(s.players).toHaveLength(1);
    expect(s.isHost).toBe(true);
  });

  it('removes the room when the last player leaves', async () => {
    const { matchId } = await createMatch(alice);
    await leaveMatch(alice, matchId);
    expect(await db.match.findUnique({ where: { id: matchId } })).toBeNull();
  });

  it('lists waiting rooms but never full or started ones', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);

    const waiting = await openLobbies(50);
    expect(waiting.some((l) => l.code === code)).toBe(true);

    await setReady(bob, matchId, true);
    await startMatch(alice, matchId);

    const afterStart = await openLobbies(50);
    expect(afterStart.some((l) => l.code === code)).toBe(false);
  });
});

describe('arena: abandoned rooms', () => {
  it('writes off a running match nobody has polled for ten minutes', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await setReady(bob, matchId, true);
    await startMatch(alice, matchId);

    // Everybody closed their tab eleven minutes ago.
    await db.match.update({
      where: { id: matchId },
      data: { roundEndsAt: new Date(Date.now() - 11 * 60 * 1000) },
    });

    const swept = await sweepAbandoned();
    expect(swept).toBeGreaterThan(0);

    const after = await db.match.findUnique({ where: { id: matchId } });
    expect(after!.status).toBe('abandoned');

    // And it refuses to take any more answers.
    await expect(submitArenaAnswer(alice, matchId, 'anything'))
      .rejects.toThrow('no round is running');
  });

  it('leaves a healthy running match alone', async () => {
    const { matchId, code } = await createMatch(alice);
    await joinMatch(bob, code);
    await setReady(bob, matchId, true);
    await startMatch(alice, matchId);

    await sweepAbandoned();
    const after = await db.match.findUnique({ where: { id: matchId } });
    expect(after!.status).toBe('running');
  });
});
