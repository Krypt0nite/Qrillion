import crypto from 'node:crypto';
import { db } from './db';
import { matchAnswer, toPublic, type MatchCandidate, type PublicMatchResult } from './engine/match';
import { scoreAnswer, SCORING, type AnswerStat } from './engine/scoring';
import { buildRun, disciplineRun, randomSeed } from './daily';
import type { Discipline } from '../data/questions/types';

/**
 * Multiplayer Arena.
 *
 * The fairness problem, stated plainly: every player in a match must get
 * exactly the same amount of time on exactly the same question, and no
 * player's network may change anyone's score — including their own.
 *
 * How that is achieved here:
 *
 *   - **One deadline per round, for the whole room.** `roundEndsAt` is
 *     written once when the round opens and is the same row every player
 *     reads. A slow connection costs you your own seconds, never anybody
 *     else's, and cannot extend the round for you.
 *   - **The round advances from the clock, not from a client.** Any poll
 *     that arrives after the deadline advances the match. There is no "next
 *     round" button a host could press early, and no scheduler to go down.
 *   - **Scoring is the single-player engine, unchanged.** Rarity comes from
 *     the same smoothed model, so an arena point means the same thing a
 *     daily point does.
 *
 * Transport is polling rather than WebSockets. That is a deliberate trade:
 * a socket server is a second process to run, supervise and scale, and this
 * application has to be deployable as one Next.js build. A round lasts a
 * minute; a 1.5-second poll is indistinguishable from a push at that
 * timescale, and it degrades gracefully instead of disconnecting.
 */

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
const LOBBY_TTL_MS = 2 * 60 * 60 * 1000;
/**
 * How far past its deadline a running match may sit before it is written off.
 *
 * Because the match is advanced by whoever polls it, a room everybody walked
 * away from has nothing left to move it on and would otherwise stay
 * `running` for ever. Ten minutes is comfortably longer than any real round
 * plus a reconnect, and short enough that the table does not fill with
 * ghosts.
 */
const STALE_RUNNING_MS = 10 * 60 * 1000;
export const MAX_PLAYERS = 8;

function newCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}

function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

/**
 * Write off rooms nobody is polling any more.
 *
 * Cheap, idempotent and opportunistic: it runs on the paths a player is
 * already waiting on a round trip for, which is why no cron job is needed.
 */
export async function sweepAbandoned(): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_RUNNING_MS);
  const [running, lobbies] = await Promise.all([
    db.match.updateMany({
      where: { status: 'running', roundEndsAt: { lt: cutoff } },
      data: { status: 'abandoned', roundEndsAt: null },
    }),
    db.match.deleteMany({
      where: { status: 'lobby', createdAt: { lt: new Date(Date.now() - LOBBY_TTL_MS) } },
    }),
  ]);
  return running.count + lobbies.count;
}

interface RoundResult {
  round: number;
  answer: string;
  canonical: string | null;
  rarity: number;
  points: number;
  answered: boolean;
}

interface MatchQuestion {
  id: string;
  prompt: string;
  discipline: string;
  difficulty: number;
  inclusion: string;
  exclusion: string;
}

// ------------------------------------------------------------------ create

export async function createMatch(
  userId: string, topic?: Discipline, roundCount = 7,
): Promise<{ matchId: string; code: string }> {
  // Opening a room is a natural moment to tidy: the player is already
  // waiting on a round trip, and the lobby list they are about to see is
  // exactly what the sweep keeps honest.
  await sweepAbandoned();

  const seed = randomSeed();
  const questions = (topic ? disciplineRun(topic, seed) : buildRun(seed))
    .slice(0, roundCount);
  if (questions.length === 0) throw new Error('could not build a run');

  const payload: MatchQuestion[] = questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    discipline: q.discipline,
    difficulty: q.difficulty,
    inclusion: q.inclusion,
    exclusion: q.exclusion,
  }));

  // A collision is vanishingly unlikely but not impossible, so retry rather
  // than hand the player an error they cannot act on.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = newCode();
    try {
      const m = await db.match.create({
        data: {
          code,
          hostUserId: userId,
          status: 'lobby',
          topic: topic ?? null,
          seed: String(seed),
          scoringVersion: SCORING.version,
          roundCount: payload.length,
          currentRound: -1,
          questionsJson: JSON.stringify(payload),
          players: { create: { userId, ready: true } },
        },
      });
      return { matchId: m.id, code: m.code };
    } catch {
      // unique violation on `code`: try another
    }
  }
  throw new Error('could not create a match');
}

export async function joinMatch(
  userId: string, rawCode: string,
): Promise<{ matchId: string; code: string }> {
  const code = rawCode.trim().toUpperCase();
  const m = await db.match.findUnique({
    where: { code }, include: { players: true },
  });
  if (!m) throw new Error('no match with that code');
  if (m.status === 'complete' || m.status === 'abandoned') {
    throw new Error('that match has already finished');
  }

  const already = m.players.some((p) => p.userId === userId);
  if (!already) {
    if (m.status !== 'lobby') throw new Error('that match has already started');
    if (m.players.length >= MAX_PLAYERS) throw new Error('that match is full');
    await db.matchPlayer.create({ data: { matchId: m.id, userId } });
  }
  return { matchId: m.id, code: m.code };
}

export async function setReady(
  userId: string, matchId: string, ready: boolean,
): Promise<void> {
  await db.matchPlayer.updateMany({
    where: { matchId, userId }, data: { ready, lastSeen: new Date() },
  });
}

export async function leaveMatch(userId: string, matchId: string): Promise<void> {
  const m = await db.match.findUnique({ where: { id: matchId }, include: { players: true } });
  if (!m) return;
  await db.matchPlayer.deleteMany({ where: { matchId, userId } });

  const left = m.players.filter((p) => p.userId !== userId);
  if (left.length === 0) {
    await db.match.delete({ where: { id: matchId } }).catch(() => {});
    return;
  }
  // The host leaving must not strand the room.
  if (m.hostUserId === userId) {
    await db.match.update({
      where: { id: matchId }, data: { hostUserId: left[0]!.userId },
    });
  }
}

// ------------------------------------------------------------------- start

export async function startMatch(userId: string, matchId: string): Promise<void> {
  const m = await db.match.findUnique({ where: { id: matchId }, include: { players: true } });
  if (!m) throw new Error('match not found');
  if (m.hostUserId !== userId) throw new Error('only the host can start the match');
  if (m.status !== 'lobby') throw new Error('that match has already started');
  if (m.players.length < 2) throw new Error('a match needs at least two players');

  await openRound(matchId, 0);
}

/** Open round `index` for everybody at once. */
async function openRound(matchId: string, index: number): Promise<void> {
  await db.match.update({
    where: { id: matchId },
    data: {
      status: 'running',
      currentRound: index,
      roundEndsAt: new Date(Date.now() + SCORING.readingMs + SCORING.roundMs),
    },
  });
}

/**
 * Advance the match if its round has run out.
 *
 * Called from every state read, which is what makes the arena work without a
 * background scheduler: whoever polls first does the work, and the write is
 * conditional on the round still being the one they saw, so two simultaneous
 * polls cannot skip a round between them.
 */
async function advanceIfDue(matchId: string): Promise<void> {
  const m = await db.match.findUnique({ where: { id: matchId } });
  if (!m || m.status !== 'running' || !m.roundEndsAt) return;
  if (Date.now() < m.roundEndsAt.getTime()) return;

  const next = m.currentRound + 1;

  if (next >= m.roundCount) {
    await db.match.updateMany({
      where: { id: matchId, currentRound: m.currentRound, status: 'running' },
      data: { status: 'complete', roundEndsAt: null },
    });
    return;
  }

  // The guard on currentRound is the whole concurrency story: only the first
  // writer moves the match on, the rest match zero rows and do nothing.
  await db.match.updateMany({
    where: { id: matchId, currentRound: m.currentRound, status: 'running' },
    data: {
      currentRound: next,
      roundEndsAt: new Date(Date.now() + SCORING.readingMs + SCORING.roundMs),
    },
  });
}

// ------------------------------------------------------------------- state

export interface ArenaPlayer {
  userId: string;
  displayName: string;
  level: number;
  score: number;
  ready: boolean;
  isYou: boolean;
  isHost: boolean;
  /** Whether they have locked in an answer for the round now running. */
  answeredThisRound: boolean;
  /** Only populated once the round is over, never while it is live. */
  lastRound: { points: number; rarity: number; canonical: string | null } | null;
}

export interface ArenaState {
  matchId: string;
  code: string;
  status: string;
  topic: string | null;
  roundCount: number;
  currentRound: number;
  isHost: boolean;
  canStart: boolean;
  players: ArenaPlayer[];
  /** The question now running. Never carries its answer pool. */
  question: MatchQuestion | null;
  remainingMs: number;
  roundMs: number;
  fullCreditMs: number;
  /** Your own result for the round now running, once you have answered. */
  yourResult: { points: number; rarity: number; canonical: string | null } | null;
  scoringVersion: string;
}

export async function matchState(userId: string, matchId: string): Promise<ArenaState> {
  await advanceIfDue(matchId);

  const m = await db.match.findUnique({
    where: { id: matchId },
    include: { players: { include: { user: true }, orderBy: { joinedAt: 'asc' } } },
  });
  if (!m) throw new Error('match not found');
  if (!m.players.some((p) => p.userId === userId)) throw new Error('you are not in this match');

  await db.matchPlayer.updateMany({
    where: { matchId, userId }, data: { lastSeen: new Date() },
  });

  const questions = parseJson<MatchQuestion[]>(m.questionsJson, []);
  const question = m.currentRound >= 0 ? questions[m.currentRound] ?? null : null;
  const remainingMs = m.roundEndsAt ? Math.max(0, m.roundEndsAt.getTime() - Date.now()) : 0;

  const players: ArenaPlayer[] = m.players.map((p) => {
    const results = parseJson<RoundResult[]>(p.resultsJson, []);
    const here = results.find((r) => r.round === m.currentRound) ?? null;
    const prev = results.find((r) => r.round === m.currentRound - 1) ?? null;

    return {
      userId: p.userId,
      displayName: p.user.displayName,
      level: p.user.level,
      score: p.score,
      ready: p.ready,
      isYou: p.userId === userId,
      isHost: p.userId === m.hostUserId,
      answeredThisRound: Boolean(here),
      // Showing another player's answer mid-round would hand it over. Only
      // the previous round, which is closed, is ever exposed.
      lastRound: prev
        ? { points: prev.points, rarity: prev.rarity, canonical: prev.canonical }
        : null,
    };
  });

  const mine = m.players.find((p) => p.userId === userId)!;
  const myResults = parseJson<RoundResult[]>(mine.resultsJson, []);
  const myHere = myResults.find((r) => r.round === m.currentRound) ?? null;

  return {
    matchId: m.id,
    code: m.code,
    status: m.status,
    topic: m.topic,
    roundCount: m.roundCount,
    currentRound: m.currentRound,
    isHost: m.hostUserId === userId,
    canStart: m.status === 'lobby' && m.players.length >= 2 && m.players.every((p) => p.ready),
    players,
    question,
    remainingMs,
    roundMs: SCORING.roundMs,
    fullCreditMs: SCORING.fullCreditMs,
    yourResult: myHere
      ? { points: myHere.points, rarity: myHere.rarity, canonical: myHere.canonical }
      : null,
    scoringVersion: m.scoringVersion,
  };
}

// ------------------------------------------------------------------ submit

export interface ArenaSubmitResult extends PublicMatchResult {
  locked?: boolean;
  /** The round had already closed; the answer was discarded, not re-aimed. */
  stale?: boolean;
  points?: number;
  rarity?: number;
  canonical?: string | null;
  description?: string | null;
}

export async function submitArenaAnswer(
  userId: string,
  matchId: string,
  rawInput: string,
  confirmedSuggestion?: string,
  /**
   * The round the player believes they are answering.
   *
   * Without this, an answer typed in the last moment of a round arrives
   * after the room has moved on and is judged against the NEXT question —
   * one the player has not even read yet. If it happened to be valid there,
   * they would score on a question they never saw. So a stale round is
   * rejected outright rather than quietly re-aimed.
   */
  expectedRound?: number,
): Promise<ArenaSubmitResult> {
  await advanceIfDue(matchId);

  const m = await db.match.findUnique({ where: { id: matchId }, include: { players: true } });
  if (!m) throw new Error('match not found');
  if (m.status !== 'running' || !m.roundEndsAt) throw new Error('no round is running');


  const me = m.players.find((p) => p.userId === userId);
  if (!me) throw new Error('you are not in this match');

  // Read the round index once, up front. If the round rolls over while this
  // request is in flight, the answer still lands on the round the player was
  // actually looking at.
  const round = m.currentRound;

  if (expectedRound !== undefined && expectedRound !== round) {
    // Too late: the room has moved on. Nothing is scored, in either round.
    return { accepted: false, locked: true, points: 0, stale: true };
  }

  const results = parseJson<RoundResult[]>(me.resultsJson, []);
  if (results.some((r) => r.round === round)) {
    const prior = results.find((r) => r.round === round)!;
    return {
      accepted: prior.answered, locked: true,
      points: prior.points, rarity: prior.rarity, canonical: prior.canonical,
    };
  }

  if (Date.now() >= m.roundEndsAt.getTime()) {
    return { accepted: false, locked: true, points: 0 };
  }

  const questions = parseJson<MatchQuestion[]>(m.questionsJson, []);
  const question = questions[round];
  if (!question) throw new Error('round not found');

  const rows = await db.answer.findMany({ where: { questionId: question.id } });
  const candidates: MatchCandidate[] = rows.map((r) => ({
    id: r.id, canonical: r.canonical, normalized: r.normalized,
    aliases: parseJson<string[]>(r.aliasesJson, []),
  }));

  const outcome = matchAnswer(rawInput, candidates, confirmedSuggestion);
  if (outcome.kind !== 'accepted') return toPublic(outcome);

  const stats: AnswerStat[] = rows.map((r) => ({
    id: r.id, canonical: r.canonical, prior: r.priorFamiliarity,
    realPicks: r.realPicks, isTrap: r.isTrap, trapPoints: r.trapPoints,
  }));
  const stat = await db.questionStat.findUnique({ where: { questionId: question.id } });

  // Elapsed is measured from when the round opened for everybody, which is
  // the deadline minus the fixed round length — not from when this player's
  // browser happened to render it.
  const openedAt = m.roundEndsAt.getTime() - SCORING.roundMs - SCORING.readingMs;
  const elapsedMs = Math.max(0, Date.now() - (openedAt + SCORING.readingMs));

  const snapshot = scoreAnswer({
    questionId: question.id,
    pool: stats,
    answerId: outcome.candidate.id,
    totalPlayers: stat?.totalPlayers ?? 0,
    elapsedMs,
  });

  const row = rows.find((r) => r.id === outcome.candidate.id)!;
  const result: RoundResult = {
    round,
    answer: rawInput.slice(0, 200),
    canonical: row.canonical,
    rarity: snapshot.rarity,
    points: snapshot.points,
    answered: true,
  };

  await db.matchPlayer.updateMany({
    where: { matchId, userId },
    data: {
      resultsJson: JSON.stringify([...results, result]),
      score: { increment: snapshot.points },
    },
  });

  // Arena answers feed the same rarity statistics as everything else: an
  // answer is no rarer for having been given in a room of eight.
  await db.answer.update({
    where: { id: outcome.candidate.id }, data: { realPicks: { increment: 1 } },
  });
  await db.questionStat.upsert({
    where: { questionId: question.id },
    create: { questionId: question.id, totalPlayers: 1 },
    update: { totalPlayers: { increment: 1 } },
  });

  return {
    accepted: true,
    points: snapshot.points,
    rarity: snapshot.rarity,
    canonical: row.canonical,
    description: row.description,
  };
}

// ------------------------------------------------------------------ browse

export interface OpenLobby {
  code: string;
  topic: string | null;
  players: number;
  maxPlayers: number;
  hostName: string;
  createdAt: string;
}

/** Lobbies anyone may join. Only rooms still waiting, and never full ones. */
export async function openLobbies(limit = 12): Promise<OpenLobby[]> {
  await sweepAbandoned();

  const rows = await db.match.findMany({
    where: { status: 'lobby', createdAt: { gt: new Date(Date.now() - LOBBY_TTL_MS) } },
    include: { players: { include: { user: { select: { displayName: true } } } } },
    orderBy: { createdAt: 'desc' },
    take: limit * 2,
  });

  return rows
    .filter((m) => m.players.length > 0 && m.players.length < MAX_PLAYERS)
    .slice(0, limit)
    .map((m) => ({
      code: m.code,
      topic: m.topic,
      players: m.players.length,
      maxPlayers: MAX_PLAYERS,
      hostName:
        m.players.find((p) => p.userId === m.hostUserId)?.user.displayName
        ?? m.players[0]!.user.displayName,
      createdAt: m.createdAt.toISOString(),
    }));
}
