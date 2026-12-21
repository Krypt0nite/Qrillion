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
      // Guests are excluded from every board. They are trivially cheap to
      // create, so counting them would turn the leaderboard into a measure of
      // how many times someone pressed "play without an account".
      const users = await db.user.findMany({
        where: { isGuest: false },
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
        // A guest has no rank, because a guest is not on the board.
        if (!me.isGuest) {
          const ahead = await db.user.count({ where: { isGuest: false, xp: { gt: me.xp } } });
          yourRank = ahead + 1;
        }
      }
      return ok({
        scope, rows, yourRank,
        total: await db.user.count({ where: { isGuest: false } }),
        guestExcluded: me?.isGuest === true,
      });
    }

    const games = await db.game.findMany({
      where: { mode: 'daily', dayKey: day, status: 'complete', user: { isGuest: false } },
      orderBy: [{ totalScore: 'desc' }, { finishedAt: 'asc' }],
      take: limit,
      include: { user: { select: { id: true, displayName: true, level: true, title: true } } },
    });

    const rows = games.map((g, i) => ({
      rank: i + 1, displayName: g.user.displayName, score: g.totalScore,
      level: g.user.level, title: g.user.title, isYou: me?.id === g.user.id,
    }));

    let yourRank: number | null = null;
    if (me && !me.isGuest) {
      const mine = await db.game.findUnique({
        where: { userId_mode_dayKey: { userId: me.id, mode: 'daily', dayKey: day } },
      });
      if (mine && mine.status === 'complete') {
        const ahead = await db.game.count({
          where: {
            mode: 'daily', dayKey: day, status: 'complete',
            user: { isGuest: false }, totalScore: { gt: mine.totalScore },
          },
        });
        yourRank = ahead + 1;
      }
    }

    const total = await db.game.count({
      where: { mode: 'daily', dayKey: day, status: 'complete', user: { isGuest: false } },
    });

    return ok({ scope, day, rows, yourRank, total, guestExcluded: me?.isGuest === true });
  } catch (e) {
    return serverError(e);
  }
}
