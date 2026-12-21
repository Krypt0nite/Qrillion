import { db } from '@/lib/db';
import { dayKey } from '@/lib/daily';
import { currentUser } from '@/lib/auth';
import { ok, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Leaderboards.
 *
 * `scope=daily` ranks today's completed daily runs; `scope=alltime` ranks by
 * lifetime XP. Only display names are exposed, never email addresses.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const scope = url.searchParams.get('scope') === 'alltime' ? 'alltime' : 'daily';
    const day = url.searchParams.get('day') ?? dayKey();
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 25), 1), 100);

    const me = await currentUser();

    if (scope === 'alltime') {
      const users = await db.user.findMany({
        orderBy: [{ xp: 'desc' }, { createdAt: 'asc' }],
        take: limit,
        select: { id: true, displayName: true, xp: true, level: true, title: true },
      });
      const rows = users.map((u, i) => ({
        rank: i + 1, displayName: u.displayName, score: u.xp,
        level: u.level, title: u.title, isYou: me?.id === u.id,
      }));

      let yourRank: number | null = null;
      if (me) {
        const ahead = await db.user.count({ where: { xp: { gt: me.xp } } });
        yourRank = ahead + 1;
      }
      return ok({ scope, rows, yourRank, total: await db.user.count() });
    }

    const games = await db.game.findMany({
      where: { mode: 'daily', dayKey: day, status: 'complete' },
      orderBy: [{ totalScore: 'desc' }, { finishedAt: 'asc' }],
      take: limit,
      include: { user: { select: { id: true, displayName: true, level: true, title: true } } },
    });

    const rows = games.map((g, i) => ({
      rank: i + 1, displayName: g.user.displayName, score: g.totalScore,
      level: g.user.level, title: g.user.title, isYou: me?.id === g.user.id,
    }));

    let yourRank: number | null = null;
    if (me) {
      const mine = await db.game.findUnique({
        where: { userId_mode_dayKey: { userId: me.id, mode: 'daily', dayKey: day } },
      });
      if (mine && mine.status === 'complete') {
        const ahead = await db.game.count({
          where: { mode: 'daily', dayKey: day, status: 'complete', totalScore: { gt: mine.totalScore } },
        });
        yourRank = ahead + 1;
      }
    }

    const total = await db.game.count({
      where: { mode: 'daily', dayKey: day, status: 'complete' },
    });

    return ok({ scope, day, rows, yourRank, total });
  } catch (e) {
    return serverError(e);
  }
}
