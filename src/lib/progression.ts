/**
 * Player progression: XP, levels, titles and achievements.
 *
 * Kept sober deliberately. The reward for playing QRILLION is finding out that
 * cyclocarbon exists, not a confetti animation. Titles are earned slowly and
 * read like standing in a field rather than game ranks.
 */

export interface LevelBand {
  level: number;
  xpRequired: number;
  title: string;
}

/**
 * Level thresholds. Growth is roughly quadratic: each level costs more than
 * the last, so the later titles mean something.
 */
export const LEVELS: LevelBand[] = [
  { level: 1, xpRequired: 0, title: 'Curious Mind' },
  { level: 2, xpRequired: 600, title: 'Curious Mind' },
  { level: 3, xpRequired: 1_600, title: 'Atom Hunter' },
  { level: 4, xpRequired: 3_200, title: 'Atom Hunter' },
  { level: 5, xpRequired: 5_500, title: 'Particle Seeker' },
  { level: 6, xpRequired: 8_600, title: 'Particle Seeker' },
  { level: 7, xpRequired: 12_600, title: 'Field Theorist' },
  { level: 8, xpRequired: 17_600, title: 'Field Theorist' },
  { level: 9, xpRequired: 23_700, title: 'Quantum Explorer' },
  { level: 10, xpRequired: 31_000, title: 'Quantum Explorer' },
  { level: 11, xpRequired: 39_600, title: 'Theoretical Thinker' },
  { level: 12, xpRequired: 49_600, title: 'Theoretical Thinker' },
  { level: 13, xpRequired: 61_100, title: 'Event Horizon' },
  { level: 14, xpRequired: 74_200, title: 'Event Horizon' },
  { level: 15, xpRequired: 89_000, title: 'Singularity' },
];

export function levelFor(xp: number): LevelBand {
  let band = LEVELS[0]!;
  for (const b of LEVELS) if (xp >= b.xpRequired) band = b;
  return band;
}

/** XP into the current level, and XP needed to finish it. */
export function levelProgress(xp: number): { into: number; span: number; next: LevelBand | null } {
  const current = levelFor(xp);
  const next = LEVELS.find((b) => b.level === current.level + 1) ?? null;
  if (!next) return { into: 1, span: 1, next: null };
  return {
    into: xp - current.xpRequired,
    span: next.xpRequired - current.xpRequired,
    next,
  };
}

/**
 * XP from a finished run.
 *
 * Score carries most of it, with a modest completion bonus so that finishing
 * a hard run is always worth more than abandoning an easy one, and a streak
 * multiplier that rewards returning without punishing a missed day too harshly.
 */
export function xpForGame(totalScore: number, roundsAnswered: number, streak: number): number {
  const base = totalScore;
  const completion = roundsAnswered * 10;
  const streakBonus = Math.min(streak, 30) * 5;
  return Math.round(base + completion + streakBonus);
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  xpReward: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-descent', name: 'First Descent', description: 'Complete your first Daily Deep Dive.', icon: 'compass', xpReward: 200 },
  { id: 'deep-water', name: 'Deep Water', description: 'Score 400 or more in a single run.', icon: 'waves', xpReward: 400 },
  { id: 'abyssal', name: 'Abyssal', description: 'Score 550 or more in a single run.', icon: 'anchor', xpReward: 800 },
  { id: 'perfect-rarity', name: 'Vanishingly Rare', description: 'Earn a rarity of 95 or more on any answer.', icon: 'sparkles', xpReward: 500 },
  { id: 'trap-dodger', name: 'Trap Dodger', description: 'Complete a run without naming a single textbook answer.', icon: 'shield', xpReward: 600 },
  { id: 'streak-7', name: 'Seven Days Down', description: 'Maintain a seven-day streak.', icon: 'flame', xpReward: 400 },
  { id: 'streak-30', name: 'A Month in the Dark', description: 'Maintain a thirty-day streak.', icon: 'flame', xpReward: 1500 },
  { id: 'polymath', name: 'Polymath', description: 'Score in all six disciplines.', icon: 'atom', xpReward: 500 },
  { id: 'chemist', name: 'Bond Angle', description: 'Answer 25 chemistry rounds correctly.', icon: 'flask', xpReward: 300 },
  { id: 'physicist', name: 'Least Action', description: 'Answer 25 physics rounds correctly.', icon: 'orbit', xpReward: 300 },
  { id: 'quantum', name: 'Coherent', description: 'Answer 25 quantum rounds correctly.', icon: 'waves', xpReward: 300 },
  { id: 'mathematician', name: 'Q.E.D.', description: 'Answer 25 mathematics rounds correctly.', icon: 'sigma', xpReward: 300 },
  { id: 'astronomer', name: 'Light Years', description: 'Answer 25 astronomy rounds correctly.', icon: 'telescope', xpReward: 300 },
  { id: 'curious', name: 'Serendipity', description: 'Answer 25 curiosities rounds correctly.', icon: 'lightbulb', xpReward: 300 },
  { id: 'speed-descent', name: 'Fast Light', description: 'Answer all seven rounds inside the full-credit window.', icon: 'zap', xpReward: 700 },
  { id: 'expedition', name: 'Expedition', description: 'Complete fifty runs.', icon: 'map', xpReward: 1000 },
];

/** One round's worth of facts, for achievement evaluation. */
export interface RoundFact {
  discipline: string;
  rarity: number;
  points: number;
  wasTrap: boolean;
  elapsedMs: number;
  answered: boolean;
}

export interface AchievementContext {
  totalScore: number;
  rounds: RoundFact[];
  streakCurrent: number;
  gamesCompleted: number;
  disciplinesEverScored: Set<string>;
  correctByDiscipline: Record<string, number>;
  fullCreditMs: number;
}

/** Which achievements the context satisfies. Pure; caller handles dedupe. */
export function earnedAchievements(ctx: AchievementContext): string[] {
  const out: string[] = [];
  const answered = ctx.rounds.filter((r) => r.answered);

  if (ctx.gamesCompleted >= 1) out.push('first-descent');
  if (ctx.gamesCompleted >= 50) out.push('expedition');
  if (ctx.totalScore >= 400) out.push('deep-water');
  if (ctx.totalScore >= 550) out.push('abyssal');
  if (answered.some((r) => r.rarity >= 95)) out.push('perfect-rarity');

  // Only meaningful if the player actually answered every round.
  if (answered.length === ctx.rounds.length && ctx.rounds.length > 0) {
    if (!answered.some((r) => r.wasTrap)) out.push('trap-dodger');
    if (answered.every((r) => r.elapsedMs <= ctx.fullCreditMs)) out.push('speed-descent');
  }

  if (ctx.streakCurrent >= 7) out.push('streak-7');
  if (ctx.streakCurrent >= 30) out.push('streak-30');
  if (ctx.disciplinesEverScored.size >= 6) out.push('polymath');

  const byDiscipline: Record<string, string> = {
    chemistry: 'chemist', physics: 'physicist', quantum: 'quantum',
    mathematics: 'mathematician', astronomy: 'astronomer', curiosities: 'curious',
  };
  for (const [d, id] of Object.entries(byDiscipline)) {
    if ((ctx.correctByDiscipline[d] ?? 0) >= 25) out.push(id);
  }

  return [...new Set(out)];
}

/**
 * Streak update.
 *
 * Playing the same day again changes nothing. Playing the next day extends.
 * Any longer gap resets to 1 rather than 0, because the run just played is
 * itself day one of a new streak.
 */
export function nextStreak(
  lastPlayedDay: string | null,
  today: string,
  current: number,
): { streak: number; changed: boolean } {
  if (lastPlayedDay === today) return { streak: current, changed: false };
  if (!lastPlayedDay) return { streak: 1, changed: true };

  const prev = Date.parse(`${lastPlayedDay}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  const days = Math.round((now - prev) / 86_400_000);

  if (days === 1) return { streak: current + 1, changed: true };
  return { streak: 1, changed: true };
}
