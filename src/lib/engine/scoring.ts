/**
 * QRILLION rarity and scoring engine.
 *
 * Design commitments:
 *
 *  - Cold start must work. With zero players the engine must still produce
 *    sensible, well-spread scores, so live frequency alone is unusable.
 *    A Bayesian prior carries the system until real data outweighs it.
 *
 *  - Rarity is measured WITHIN a question's own pool. "How rare is tau
 *    neutrino" is meaningless in the abstract; it is only meaningful against
 *    the other answers to the same prompt.
 *
 *  - Difficulty and rarity are orthogonal. A depth-7 prompt can have an
 *    obvious answer; a depth-1 prompt can have an obscure one. Nothing in
 *    this file reads `difficulty`.
 *
 *  - A completed round never changes. Everything used to compute a score is
 *    captured in a ScoreSnapshot at submit time, so later submissions by
 *    other players cannot retroactively move a score that was already shown.
 */

export interface ScoringConfig {
  /** Bump whenever any number here changes; stored on every Game and Round. */
  version: string;

  /**
   * Virtual sample size N: how many imaginary players the prior is worth.
   * Real submissions outweigh the prior once they exceed N. 200 means a
   * question needs a few hundred real players before live data dominates.
   */
  virtualSampleSize: number;

  minPoints: number;
  maxPoints: number;

  /**
   * Curve exponent applied to normalised rarity before scaling to points.
   * 1 is linear. Above 1 pushes mid-rarity answers down, making the top of
   * the range harder to reach.
   */
  curveExponent: number;

  /** Pools smaller than this get their rarity spread compressed. */
  smallSetThreshold: number;

  /** Fixed award for an answer flagged as a textbook trap for THIS prompt. */
  trapPoints: number;

  // ---- timing (server-authoritative) ----
  /** Full credit window. An answer landed at or before this keeps 100%. */
  fullCreditMs: number;
  /** Total time allowed. After this the round is expired and scores zero. */
  roundMs: number;
  /** Multiplier at exactly roundMs. Decay from fullCreditMs is linear to here. */
  lateFloor: number;
  /** Reading time before the clock starts. */
  readingMs: number;
}

/**
 * The live configuration.
 *
 * Timing follows the product rule: a 60-second round, with no deduction at all
 * for the first 40 seconds, then a linear taper to 60% of earned points at the
 * 60-second mark.
 */
export const SCORING: ScoringConfig = {
  version: '2026.12.21-1',
  virtualSampleSize: 200,
  minPoints: 10,
  maxPoints: 100,
  curveExponent: 1.15,
  smallSetThreshold: 20,
  trapPoints: 15,
  fullCreditMs: 40_000,
  roundMs: 60_000,
  lateFloor: 0.6,
  readingMs: 3_000,
};

// ---------------------------------------------------------------- inputs

/** One answer's live state, as the scorer needs it. */
export interface AnswerStat {
  id: string;
  canonical: string;
  /**
   * Unnormalised familiarity weight from the dataset. The scorer normalises
   * these within the pool, so the absolute scale does not matter.
   */
  prior: number;
  /** How many real players have given this answer to this question. */
  realPicks: number;
  /** Trap flag, scoped to this question. */
  isTrap: boolean;
  /** Per-answer override of SCORING.trapPoints. */
  trapPoints?: number | null;
}

export interface ScoreInput {
  questionId: string;
  /** Every answer in the question's pool. Rarity is relative to this set. */
  pool: AnswerStat[];
  /** The accepted answer's id. */
  answerId: string;
  /** Players who have produced an accepted answer to this question. */
  totalPlayers: number;
  /** Server-measured milliseconds from clock start to the accepted answer. */
  elapsedMs: number;
  config?: ScoringConfig;
}

/**
 * Everything used to produce a score, frozen at submit time. Stored as JSON on
 * the Round so a completed score is reproducible and immutable.
 */
export interface ScoreSnapshot {
  scoringVersion: string;
  questionId: string;
  answerId: string;
  canonical: string;
  poolSize: number;

  priorNormalised: number;
  realPicks: number;
  totalPlayers: number;
  virtualSampleSize: number;
  effectiveFrequency: number;

  rarityRaw: number;
  rarityDamped: number;
  rarity: number;

  isTrap: boolean;
  basePoints: number;

  elapsedMs: number;
  fullCreditMs: number;
  roundMs: number;
  timeFactor: number;

  points: number;
  /** Share of submissions matching this answer, for display. */
  matchingShare: number;
  smallSetDamping: number;
}

// ---------------------------------------------------------------- core

/** Normalise the pool's priors so they sum to 1. */
function normalisedPriors(pool: AnswerStat[]): Map<string, number> {
  const total = pool.reduce((n, p) => n + Math.max(0, p.prior), 0);
  const m = new Map<string, number>();
  if (total <= 0) {
    // No usable priors: treat every answer as equally likely rather than
    // dividing by zero.
    const flat = pool.length > 0 ? 1 / pool.length : 0;
    for (const p of pool) m.set(p.id, flat);
    return m;
  }
  for (const p of pool) m.set(p.id, Math.max(0, p.prior) / total);
  return m;
}

/**
 * Bayesian-smoothed frequency.
 *
 *   effective = (prior * N + realPicks) / (N + totalPlayers)
 *
 * With no players this is exactly the prior. As totalPlayers grows past N the
 * observed data takes over. Clamped away from 0 so the log below is finite.
 */
export function effectiveFrequency(
  priorNormalised: number,
  realPicks: number,
  totalPlayers: number,
  n: number,
): number {
  const denom = n + Math.max(0, totalPlayers);
  if (denom <= 0) return Math.max(priorNormalised, 1e-9);
  const f = (priorNormalised * n + Math.max(0, realPicks)) / denom;
  return Math.min(1, Math.max(f, 1e-9));
}

/**
 * Map effective frequencies within a pool to rarity 0..100.
 *
 * Uses -ln(frequency), because familiarity spans orders of magnitude: the gap
 * between 40% and 20% matters as much as the gap between 2% and 1%. The result
 * is then stretched across the pool's own observed range, so the rarest answer
 * to a prompt approaches 100 and the most familiar approaches 0.
 */
function rarityWithinPool(
  freqs: Map<string, number>,
  answerId: string,
): number {
  const values = [...freqs.values()].map((f) => -Math.log(f));
  const mine = -Math.log(freqs.get(answerId)!);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo < 1e-12) {
    // Every answer equally likely: nobody is rarer than anybody.
    return 50;
  }
  return (100 * (mine - lo)) / (hi - lo);
}

/**
 * Compress rarity toward the middle for small pools.
 *
 * With four valid answers, calling one of them "97/100 rare" would be a lie:
 * a quarter of players will find it. The damping factor scales the distance
 * from 50, so a 4-answer pool spans roughly 30..70 instead of 0..100.
 */
export function smallSetDamping(poolSize: number, threshold: number): number {
  if (poolSize >= threshold) return 1;
  if (poolSize <= 1) return 0;
  return Math.sqrt(poolSize / threshold);
}

/**
 * Time multiplier.
 *
 *   elapsed <= fullCreditMs          -> 1.0   (no deduction at all)
 *   fullCreditMs < elapsed < roundMs -> linear taper down to lateFloor
 *   elapsed >= roundMs               -> 0     (the round has expired)
 */
export function timeFactor(elapsedMs: number, c: ScoringConfig): number {
  const t = Math.max(0, elapsedMs);
  if (t <= c.fullCreditMs) return 1;
  if (t >= c.roundMs) return 0;
  const span = c.roundMs - c.fullCreditMs;
  if (span <= 0) return c.lateFloor;
  const through = (t - c.fullCreditMs) / span;
  return 1 - through * (1 - c.lateFloor);
}

/** Score one accepted answer. Pure: same input, same output, always. */
export function scoreAnswer(input: ScoreInput): ScoreSnapshot {
  const c = input.config ?? SCORING;
  const { pool, answerId, totalPlayers, elapsedMs } = input;

  const answer = pool.find((p) => p.id === answerId);
  if (!answer) {
    throw new Error(`scoreAnswer: answer ${answerId} is not in the pool for ${input.questionId}`);
  }

  const priors = normalisedPriors(pool);
  const freqs = new Map<string, number>();
  for (const p of pool) {
    freqs.set(p.id, effectiveFrequency(
      priors.get(p.id) ?? 0, p.realPicks, totalPlayers, c.virtualSampleSize,
    ));
  }

  const rarityRaw = rarityWithinPool(freqs, answerId);
  const damping = smallSetDamping(pool.length, c.smallSetThreshold);
  const rarityDamped = 50 + (rarityRaw - 50) * damping;
  const rarity = Math.round(Math.min(100, Math.max(0, rarityDamped)));

  // Base points from the rarity curve.
  const span = c.maxPoints - c.minPoints;
  const shaped = Math.pow(rarity / 100, c.curveExponent);
  let basePoints = Math.round(c.minPoints + span * shaped);

  // A trap is correct but heavily drilled: it pays a flat, low award instead
  // of its rarity score. Scoped to this question only.
  const isTrap = Boolean(answer.isTrap);
  if (isTrap) basePoints = answer.trapPoints ?? c.trapPoints;

  const tf = timeFactor(elapsedMs, c);
  const points = Math.max(0, Math.round(basePoints * tf));

  // Share of real submissions that matched this answer, for the reveal screen.
  // Falls back to the prior when nobody has played yet, and is labelled as
  // such by `totalPlayers === 0` in the snapshot.
  const matchingShare = totalPlayers > 0
    ? answer.realPicks / totalPlayers
    : (priors.get(answerId) ?? 0);

  return {
    scoringVersion: c.version,
    questionId: input.questionId,
    answerId,
    canonical: answer.canonical,
    poolSize: pool.length,

    priorNormalised: priors.get(answerId) ?? 0,
    realPicks: answer.realPicks,
    totalPlayers,
    virtualSampleSize: c.virtualSampleSize,
    effectiveFrequency: freqs.get(answerId)!,

    rarityRaw,
    rarityDamped,
    rarity,

    isTrap,
    basePoints,

    elapsedMs,
    fullCreditMs: c.fullCreditMs,
    roundMs: c.roundMs,
    timeFactor: tf,

    points,
    matchingShare,
    smallSetDamping: damping,
  };
}

/**
 * Two or three other valid answers to show at reveal, chosen to be more
 * interesting than the player's own: rarer where possible, never the trap
 * answers, never the whole pool.
 */
export function alternativesForReveal(
  pool: AnswerStat[],
  answerId: string,
  totalPlayers: number,
  count = 3,
  c: ScoringConfig = SCORING,
): string[] {
  const priors = normalisedPriors(pool);
  const scored = pool
    .filter((p) => p.id !== answerId && !p.isTrap)
    .map((p) => ({
      canonical: p.canonical,
      f: effectiveFrequency(priors.get(p.id) ?? 0, p.realPicks, totalPlayers, c.virtualSampleSize),
    }))
    .sort((x, y) => x.f - y.f);

  // Take from the rare end, but not always the single rarest, so the reveal
  // does not become a cheat sheet for the same answer every time.
  return scored.slice(0, Math.min(count * 2, scored.length))
    .slice(0, count)
    .map((x) => x.canonical);
}

/** Maximum a single round can award, for "x / 700" style totals. */
export const MAX_ROUND_POINTS = SCORING.maxPoints;
export const ROUNDS_PER_GAME = 7;
export const MAX_GAME_POINTS = MAX_ROUND_POINTS * ROUNDS_PER_GAME;
