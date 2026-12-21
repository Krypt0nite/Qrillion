import { db } from '@/lib/db';
import { requireUser, isResponse, ok, serverError } from '@/lib/api';
import { levelProgress } from '@/lib/progression';
import { MAX_GAME_POINTS } from '@/lib/engine/scoring';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;

    const [games, mastery, achievements, allAchievements] = await Promise.all([
      db.game.findMany({
        where: { userId: user.id, status: 'complete' },
        orderBy: { finishedAt: 'desc' },
        take: 30,
        select: { id: true, mode: true, dayKey: true, totalScore: true, finishedAt: true },
      }),
      db.disciplineMastery.findMany({ where: { userId: user.id } }),
      db.userAchievement.findMany({
        where: { userId: user.id }, include: { achievement: true },
      }),
      db.achievement.findMany({ orderBy: { xpReward: 'asc' } }),
    ]);

    const best = games.reduce((n, g) => Math.max(n, g.totalScore), 0);
    const unlocked = new Set(achievements.map((a) => a.achievementId));

    const ahead = await db.user.count({ where: { xp: { gt: user.xp } } });

    return ok({
      user: { ...user, progress: levelProgress(user.xp) },
      personalBest: best,
      maxScore: MAX_GAME_POINTS,
      gamesPlayed: await db.game.count({ where: { userId: user.id, status: 'complete' } }),
      globalRank: ahead + 1,
      history: games,
      mastery: mastery.sort((a, b) => b.xp - a.xp),
      achievements: allAchievements.map((a) => ({
        id: a.id, name: a.name, description: a.description,
        icon: a.icon, xpReward: a.xpReward, unlocked: unlocked.has(a.id),
        unlockedAt: achievements.find((x) => x.achievementId === a.id)?.unlockedAt ?? null,
      })),
    });
  } catch (e) {
    return serverError(e);
  }
}
