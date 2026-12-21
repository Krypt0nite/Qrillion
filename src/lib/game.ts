import { db } from './db';
import { normalize } from './engine/normalize';
import { matchAnswer, toPublic, type MatchCandidate, type PublicMatchResult } from './engine/match';
import {
  scoreAnswer, alternativesForReveal, SCORING, ROUNDS_PER_GAME,
  type AnswerStat, type ScoreSnapshot,
} from './engine/scoring';
import { dayKey, dailyRun, buildRun, disciplineRun, expertRun, randomSeed, seedFrom } from './daily';
import { levelFor, xpForGame, nextStreak, earnedAchievements, type RoundFact } from './progression';
import type { Discipline } from '../data/questions/types';

/**
 * The game service: all authority over timing, validation and scoring lives
 * here, never in the client.
 *
 * The three rules the client cannot be trusted with:
 *   1. WHEN a round started. The deadline is written server-side when the
 *      question is served, and every submission is judged against it.
 *   2. WHETHER an answer is correct. The client never receives the pool.
 *   3. WHAT a round is worth. Scores are computed here and frozen.
 */

export type GameMode = 'daily' | 'discipline' | 'endless' | 'expert';

// ---------------------------------------------------------------- shaping

/** Exactly what a client may see about the round it is currently playing. */
export interface PublicRound {
  index: number;
  total: number;
  questionId: string;
  prompt: string;
  discipline: string;
  difficulty: number;
  inclusion: string;
  exclusion: string;
  /** Server deadline as an epoch ms, so the client clock cannot drift it. */
  deadlineAt: number;
  /** Milliseconds remaining right now, per the server. */
  remainingMs: number;
  roundMs: number;
  fullCreditMs: number;
  attempts: number;
  status: string;
  /** Pool size is NOT included: it would narrow the search for the player. */
}

/** What a client may see after a round is resolved. */
export interface RevealPayload {
  index: number;
  answered: boolean;
  expired: boolean;
  yourAnswer: string | null;
  canonical: string | null;
  description: string | null;
  sources: Array<{ label: string; url: string }>;
  rarity: number | null;
  matchingSharePercent: number | null;
  /** True when matchingShare comes from the prior because nobody has played. */
  shareIsEstimated: boolean;
  points: number;
  basePoints: number | null;
  timeFactor: number | null;
  wasTrap: boolean;
  alternatives: string[];
  elapsedMs: number | null;
}

function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

// ---------------------------------------------------------------- creation

function runFor(mode: GameMode, seed: number, topic?: Discipline) {
  switch (mode) {
    case 'daily': return dailyRun(dayKey());
    case 'discipline': return topic ? disciplineRun(topic, seed) : buildRun(seed);
    case 'expert': return expertRun(seed);
    case 'endless': return buildRun(seed);
    default: return buildRun(seed);
  }
}

export interface StartResult {
  gameId: string;
  mode: GameMode;
  totalRounds: number;
  resumed: boolean;
}

/**
 * Start a run, or resume the one already in progress.
 *
 * For `daily` the unique (userId, mode, dayKey) constraint guarantees one run
 * per player per day: a second request returns the existing game rather than
 * handing out a fresh set of chances at the same leaderboard.
 */
export async function startGame(
  userId: string, mode: GameMode, topic?: Discipline,
): Promise<StartResult> {
  const key = mode === 'daily' ? dayKey() : null;

  if (key) {
    const existing = await db.game.findUnique({
      where: { userId_mode_dayKey: { userId, mode, dayKey: key } },
      include: { rounds: true },
    });
    if (existing) {
      return {
        gameId: existing.id,
        mode,
        totalRounds: existing.rounds.length,
        resumed: true,
      };
    }
  }

  const seed = key ? seedFrom(`qrillion:daily:${key}`) : randomSeed();
  const questions = runFor(mode, seed, topic);
  if (questions.length === 0) throw new Error('could not build a run');

  const game = await db.game.create({
    data: {
      userId,
      mode,
      dayKey: key,
      seed: String(seed),
      topic: topic ?? null,
      scoringVersion: SCORING.version,
      status: 'active',
      rounds: {
        create: questions.map((q, i) => ({
          index: i,
          questionId: q.id,
          status: 'pending',
        })),
      },
    },
    include: { rounds: true },
  });

  return { gameId: game.id, mode, totalRounds: game.rounds.length, resumed: false };
}

// ---------------------------------------------------------------- serving

/**
 * Serve a round and start its clock.
 *
 * The deadline is written on first serve and never extended. Re-requesting
 * the same round (a refresh, a reconnect) returns the ORIGINAL deadline, so
 * reloading the page cannot buy more time.
 */
export async function serveRound(
  userId: string, gameId: string, index: number,
): Promise<PublicRound> {
  const game = await db.game.findUnique({
    where: { id: gameId },
    include: { rounds: { orderBy: { index: 'asc' } } },
  });
  if (!game || game.userId !== userId) throw new Error('game not found');
  if (game.status !== 'active') throw new Error('game is already complete');

  const round = game.rounds.find((r) => r.index === index);
  if (!round) throw new Error('round not found');

  // Rounds must be played in order; otherwise a client could open all seven
  // at once and start every clock in parallel.
  const prior = game.rounds.filter((r) => r.index < index);
  if (prior.some((r) => r.status === 'pending' || r.status === 'active')) {
    throw new Error('finish the previous round first');
  }

  const question = await db.question.findUnique({ where: { id: round.questionId } });
  if (!question) throw new Error('question missing from database');

  let servedAt = round.servedAt;
  let deadlineAt = round.deadlineAt;

  if (!servedAt || !deadlineAt) {
    servedAt = new Date();
    // Reading time is granted before the clock starts, exactly once.
    deadlineAt = new Date(servedAt.getTime() + SCORING.readingMs + SCORING.roundMs);
    await db.round.update({
      where: { id: round.id },
      data: { servedAt, deadlineAt, status: 'active' },
    });
  }

  const remainingMs = Math.max(0, deadlineAt.getTime() - Date.now());

  return {
    index: round.index,
    total: game.rounds.length,
    questionId: question.id,
    prompt: question.prompt,
    discipline: question.discipline,
    difficulty: question.difficulty,
    inclusion: question.inclusionCriteria,
    exclusion: question.exclusionCriteria,
    deadlineAt: deadlineAt.getTime(),
    remainingMs,
    roundMs: SCORING.roundMs,
    fullCreditMs: SCORING.fullCreditMs,
    attempts: round.attempts,
    status: round.status,
  };
}

// ---------------------------------------------------------------- submitting

export interface SubmitResult extends PublicMatchResult {
  /** Present only once the round is resolved. */
  reveal?: RevealPayload;
  expired?: boolean;
  attemptsRemaining?: null; // attempts are unlimited; the clock is the limit
}

/** Load the pool for matching and scoring. Never leaves the server. */
async function loadPool(questionId: string): Promise<{
  candidates: MatchCandidate[];
  stats: AnswerStat[];
  byId: Map<string, { canonical: string; description: string; sourcesJson: string }>;
}> {
  const rows = await db.answer.findMany({ where: { questionId } });
  const candidates: MatchCandidate[] = rows.map((r) => ({
    id: r.id,
    canonical: r.canonical,
    normalized: r.normalized,
    aliases: parseJson<string[]>(r.aliasesJson, []),
  }));
  const stats: AnswerStat[] = rows.map((r) => ({
    id: r.id,
    canonical: r.canonical,
    prior: r.priorFamiliarity,
    realPicks: r.realPicks,
    isTrap: r.isTrap,
    trapPoints: r.trapPoints,
  }));
  const byId = new Map(rows.map((r) => [r.id, {
    canonical: r.canonical, description: r.description, sourcesJson: r.sourcesJson,
  }]));
  return { candidates, stats, byId };
}

/**
 * Submit an answer.
 *
 * Attempts are unlimited and wrong answers never subtract points; the clock
 * is the only pressure, exactly as specified.
 */
export async function submitAnswer(
  userId: string,
  gameId: string,
  index: number,
  rawInput: string,
  confirmedSuggestion?: string,
): Promise<SubmitResult> {
  const game = await db.game.findUnique({
    where: { id: gameId },
    include: { rounds: { orderBy: { index: 'asc' } } },
  });
  if (!game || game.userId !== userId) throw new Error('game not found');

  const round = game.rounds.find((r) => r.index === index);
  if (!round) throw new Error('round not found');
  if (!round.servedAt || !round.deadlineAt) throw new Error('round has not been served');

  // Already resolved: return the existing reveal rather than scoring twice.
  // This is what makes a duplicate submission harmless.
  if (round.status === 'answered' || round.status === 'expired') {
    return {
      accepted: round.status === 'answered',
      expired: round.status === 'expired',
      reveal: await buildReveal(round.id),
    };
  }

  const now = Date.now();

  // ---- server-authoritative expiry ----
  if (now >= round.deadlineAt.getTime()) {
    await db.round.update({
      where: { id: round.id },
      data: { status: 'expired', points: 0, rawInput: rawInput.slice(0, 200) },
    });
    await maybeFinish(game.id);
    return { accepted: false, expired: true, reveal: await buildReveal(round.id) };
  }

  await db.round.update({
    where: { id: round.id },
    data: { attempts: { increment: 1 } },
  });

  const { candidates, stats, byId } = await loadPool(round.questionId);
  const outcome = matchAnswer(rawInput, candidates, confirmedSuggestion);

  if (outcome.kind !== 'accepted') {
    // A miss costs nothing but time, and leaks nothing about the pool.
    return toPublic(outcome);
  }

  // ---- accepted: score it, freeze it ----
  const elapsedMs = Math.max(0, now - (round.servedAt.getTime() + SCORING.readingMs));
  const stat = await db.questionStat.findUnique({ where: { questionId: round.questionId } });
  const totalPlayers = stat?.totalPlayers ?? 0;

  const snapshot: ScoreSnapshot = scoreAnswer({
    questionId: round.questionId,
    pool: stats,
    answerId: outcome.candidate.id,
    totalPlayers,
    elapsedMs,
  });

  // Write the round first, then the aggregate counters. If the counter write
  // fails the player still keeps a correct, fully explained score.
  await db.round.update({
    where: { id: round.id },
    data: {
      status: 'answered',
      rawInput: rawInput.slice(0, 200),
      matchedId: outcome.candidate.id,
      elapsedMs,
      rarity: snapshot.rarity,
      basePoints: snapshot.basePoints,
      timeFactor: snapshot.timeFactor,
      points: snapshot.points,
      snapshotJson: JSON.stringify(snapshot),
    },
  });

  // These two counters shape FUTURE scoring only. Rounds already scored keep
  // their frozen snapshot, which is what makes a completed score stable.
  await db.answer.update({
    where: { id: outcome.candidate.id },
    data: { realPicks: { increment: 1 } },
  });
  await db.questionStat.upsert({
    where: { questionId: round.questionId },
    create: { questionId: round.questionId, totalPlayers: 1 },
    update: { totalPlayers: { increment: 1 } },
  });

  await db.game.update({
    where: { id: game.id },
    data: { totalScore: { increment: snapshot.points } },
  });

  await maybeFinish(game.id);

  return {
    accepted: true,
    reveal: await buildReveal(round.id, byId),
  };
}

/** Mark a round expired because the player let the clock run out. */
export async function expireRound(
  userId: string, gameId: string, index: number,
): Promise<RevealPayload> {
  const game = await db.game.findUnique({
    where: { id: gameId }, include: { rounds: true },
  });
  if (!game || game.userId !== userId) throw new Error('game not found');
  const round = game.rounds.find((r) => r.index === index);
  if (!round) throw new Error('round not found');

  if (round.status === 'pending' || round.status === 'active') {
    // Only honour it if the deadline really has passed, so a client cannot
    // skip a round it finds hard and keep the clock for the next one.
    if (round.deadlineAt && Date.now() >= round.deadlineAt.getTime()) {
      await db.round.update({
        where: { id: round.id }, data: { status: 'expired', points: 0 },
      });
      await maybeFinish(game.id);
    } else {
      throw new Error('round has not expired yet');
    }
  }
  return buildReveal(round.id);
}

// ---------------------------------------------------------------- reveal

async function buildReveal(
  roundId: string,
  byId?: Map<string, { canonical: string; description: string; sourcesJson: string }>,
): Promise<RevealPayload> {
  const round = await db.round.findUnique({ where: { id: roundId } });
  if (!round) throw new Error('round not found');

  const base: RevealPayload = {
    index: round.index,
    answered: round.status === 'answered',
    expired: round.status === 'expired',
    yourAnswer: round.rawInput,
    canonical: null,
    description: null,
    sources: [],
    rarity: round.rarity,
    matchingSharePercent: null,
    shareIsEstimated: true,
    points: round.points ?? 0,
    basePoints: round.basePoints,
    timeFactor: round.timeFactor,
    wasTrap: false,
    alternatives: [],
    elapsedMs: round.elapsedMs,
  };

  const { stats } = await loadPool(round.questionId);
  const snapshot = parseJson<ScoreSnapshot | null>(round.snapshotJson, null);

  if (round.matchedId) {
    const info = byId?.get(round.matchedId)
      ?? await db.answer.findUnique({ where: { id: round.matchedId } });
    if (info) {
      base.canonical = info.canonical;
      base.description = info.description;
      base.sources = parseJson(info.sourcesJson, []);
    }
    const stat = stats.find((s) => s.id === round.matchedId);
    base.wasTrap = Boolean(stat?.isTrap);
  }

  if (snapshot) {
    base.matchingSharePercent = Math.round(snapshot.matchingShare * 1000) / 10;
    base.shareIsEstimated = snapshot.totalPlayers === 0;
  }

  // On an expired round, show what they could have had: the rare end of the
  // pool, which is the whole point of the game.
  const stat = await db.questionStat.findUnique({ where: { questionId: round.questionId } });
  base.alternatives = alternativesForReveal(
    stats, round.matchedId ?? '', stat?.totalPlayers ?? 0, 3,
  );

  return base;
}

// ---------------------------------------------------------------- finishing

/** Close the game once no round is still open, and award XP exactly once. */
async function maybeFinish(gameId: string): Promise<void> {
  const game = await db.game.findUnique({
    where: { id: gameId }, include: { rounds: true },
  });
  if (!game || game.status !== 'active') return;
  const open = game.rounds.some((r) => r.status === 'pending' || r.status === 'active');
  if (open) return;

  const total = game.rounds.reduce((n, r) => n + (r.points ?? 0), 0);

  await db.game.update({
    where: { id: gameId },
    data: { status: 'complete', finishedAt: new Date(), totalScore: total },
  });

  await awardProgression(game.userId, gameId);
}

async function awardProgression(userId: string, gameId: string): Promise<void> {
  const game = await db.game.findUnique({
    where: { id: gameId },
    include: { rounds: { include: { question: true } } },
  });
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!game || !user) return;

  const today = dayKey();
  const streak = game.mode === 'daily'
    ? nextStreak(user.lastPlayedDay, today, user.streakCurrent)
    : { streak: user.streakCurrent, changed: false };

  const facts: RoundFact[] = [];
  for (const r of game.rounds) {
    const snap = parseJson<ScoreSnapshot | null>(r.snapshotJson, null);
    facts.push({
      discipline: r.question.discipline,
      rarity: r.rarity ?? 0,
      points: r.points ?? 0,
      wasTrap: Boolean(snap?.isTrap),
      elapsedMs: r.elapsedMs ?? Number.MAX_SAFE_INTEGER,
      answered: r.status === 'answered',
    });
  }

  const answered = facts.filter((f) => f.answered);
  const gained = xpForGame(game.totalScore, answered.length, streak.streak);
  const newXp = user.xp + gained;
  const band = levelFor(newXp);

  await db.user.update({
    where: { id: userId },
    data: {
      xp: newXp,
      level: band.level,
      title: band.title,
      streakCurrent: streak.streak,
      streakBest: Math.max(user.streakBest, streak.streak),
      lastPlayedDay: game.mode === 'daily' ? today : user.lastPlayedDay,
    },
  });

  // Discipline mastery.
  //
  // `bestRarity` must only ever go up, which a Prisma upsert cannot express:
  // there is no `max` operator. So the existing row is read first and the
  // larger of the two values is written explicitly.
  for (const f of answered) {
    const key = { userId_discipline: { userId, discipline: f.discipline } };
    const existing = await db.disciplineMastery.findUnique({ where: key });
    if (existing) {
      await db.disciplineMastery.update({
        where: key,
        data: {
          xp: { increment: f.points },
          roundsWon: { increment: 1 },
          bestRarity: Math.max(existing.bestRarity, f.rarity),
        },
      });
    } else {
      await db.disciplineMastery.create({
        data: {
          userId, discipline: f.discipline,
          xp: f.points, roundsWon: 1, bestRarity: f.rarity,
        },
      });
    }
  }

  const mastery = await db.disciplineMastery.findMany({ where: { userId } });
  const correctByDiscipline: Record<string, number> = {};
  for (const m of mastery) correctByDiscipline[m.discipline] = m.roundsWon;

  const gamesCompleted = await db.game.count({ where: { userId, status: 'complete' } });

  const earned = earnedAchievements({
    totalScore: game.totalScore,
    rounds: facts,
    streakCurrent: streak.streak,
    gamesCompleted,
    disciplinesEverScored: new Set(mastery.map((m) => m.discipline)),
    correctByDiscipline,
    fullCreditMs: SCORING.fullCreditMs,
  });

  for (const id of earned) {
    const exists = await db.userAchievement.findUnique({
      where: { userId_achievementId: { userId, achievementId: id } },
    });
    if (exists) continue;
    const def = await db.achievement.findUnique({ where: { id } });
    if (!def) continue;
    await db.userAchievement.create({ data: { userId, achievementId: id } });
    await db.user.update({ where: { id: userId }, data: { xp: { increment: def.xpReward } } });
  }

  // Level may have moved again after achievement XP.
  const after = await db.user.findUnique({ where: { id: userId } });
  if (after) {
    const b = levelFor(after.xp);
    if (b.level !== after.level) {
      await db.user.update({ where: { id: userId }, data: { level: b.level, title: b.title } });
    }
  }
}

// ---------------------------------------------------------------- summary

export interface GameSummary {
  gameId: string;
  mode: string;
  dayKey: string | null;
  status: string;
  totalScore: number;
  maxScore: number;
  scoringVersion: string;
  rounds: Array<{
    index: number;
    discipline: string;
    prompt: string;
    /** pending | active | answered | expired — lets a client resume a run. */
    status: string;
    answered: boolean;
    yourAnswer: string | null;
    canonical: string | null;
    rarity: number | null;
    points: number;
    wasTrap: boolean;
  }>;
}

export async function gameSummary(userId: string, gameId: string): Promise<GameSummary> {
  const game = await db.game.findUnique({
    where: { id: gameId },
    include: { rounds: { include: { question: true }, orderBy: { index: 'asc' } } },
  });
  if (!game || game.userId !== userId) throw new Error('game not found');

  const rounds = await Promise.all(game.rounds.map(async (r) => {
    const snap = parseJson<ScoreSnapshot | null>(r.snapshotJson, null);
    let canonical: string | null = null;
    if (r.matchedId) {
      const ans = await db.answer.findUnique({ where: { id: r.matchedId } });
      canonical = ans?.canonical ?? null;
    }
    return {
      index: r.index,
      discipline: r.question.discipline,
      prompt: r.question.prompt,
      status: r.status,
      answered: r.status === 'answered',
      yourAnswer: r.rawInput,
      canonical,
      rarity: r.rarity,
      points: r.points ?? 0,
      wasTrap: Boolean(snap?.isTrap),
    };
  }));

  return {
    gameId: game.id,
    mode: game.mode,
    dayKey: game.dayKey,
    status: game.status,
    totalScore: game.totalScore,
    maxScore: SCORING.maxPoints * game.rounds.length,
    scoringVersion: game.scoringVersion,
    rounds,
  };
}

export { ROUNDS_PER_GAME };
