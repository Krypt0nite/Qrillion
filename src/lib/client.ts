'use client';

/**
 * The single place the browser talks to the API.
 *
 * Every route answers with `{ ok, data }` or `{ ok: false, error }`, so one
 * wrapper can turn the whole surface into "resolves with data, or throws an
 * ApiError carrying a message that is already safe to show a player".
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type Envelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { message: string; code?: string } };

async function request<T>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      method: rest.method ?? (json === undefined ? 'GET' : 'POST'),
      headers: {
        ...(json === undefined ? {} : { 'content-type': 'application/json' }),
        ...rest.headers,
      },
      body: json === undefined ? rest.body : JSON.stringify(json),
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('No connection to the server.', 0, 'offline');
  }

  let payload: Envelope<T> | null = null;
  try {
    payload = (await res.json()) as Envelope<T>;
  } catch {
    payload = null;
  }

  if (!res.ok || !payload || payload.ok !== true) {
    const message =
      payload && payload.ok === false ? payload.error.message : 'Something went wrong.';
    const code = payload && payload.ok === false ? payload.error.code : undefined;
    throw new ApiError(message, res.status, code);
  }

  return payload.data;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, json?: unknown) => request<T>(path, { json: json ?? {} }),
};

// ------------------------------------------------------------------ types
// Mirrors of the server payloads. Kept as plain interfaces rather than
// imports from the server modules so that nothing server-only is ever pulled
// into a client bundle.

export interface SessionUser {
  id: string;
  email: string | null;
  isGuest: boolean;
  displayName: string;
  xp: number;
  level: number;
  title: string;
  streakCurrent: number;
  streakBest: number;
  lastPlayedDay: string | null;
  createdAt?: string;
  progress?: { into: number; span: number; next: { level: number; title: string } | null };
}

export interface PublicRound {
  index: number;
  total: number;
  questionId: string;
  prompt: string;
  discipline: string;
  difficulty: number;
  inclusion: string;
  exclusion: string;
  deadlineAt: number;
  remainingMs: number;
  roundMs: number;
  fullCreditMs: number;
  attempts: number;
  status: string;
}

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
  shareIsEstimated: boolean;
  points: number;
  basePoints: number | null;
  timeFactor: number | null;
  wasTrap: boolean;
  alternatives: string[];
  elapsedMs: number | null;
}

export interface SubmitResult {
  accepted: boolean;
  suggestion?: string;
  expired?: boolean;
  reveal?: RevealPayload;
}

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
    status: string;
    answered: boolean;
    yourAnswer: string | null;
    canonical: string | null;
    rarity: number | null;
    points: number;
    wasTrap: boolean;
  }>;
}

export interface LeaderRow {
  rank: number;
  displayName: string;
  score: number;
  level: number;
  title: string;
  isYou: boolean;
}

export interface ProfilePayload {
  user: SessionUser;
  personalBest: number;
  maxScore: number;
  gamesPlayed: number;
  globalRank: number;
  history: Array<{
    id: string;
    mode: string;
    dayKey: string | null;
    totalScore: number;
    finishedAt: string | null;
  }>;
  mastery: Array<{
    discipline: string;
    xp: number;
    roundsWon: number;
    bestRarity: number;
  }>;
  achievements: Array<{
    id: string;
    name: string;
    description: string;
    icon: string;
    xpReward: number;
    unlocked: boolean;
    unlockedAt: string | null;
  }>;
}
