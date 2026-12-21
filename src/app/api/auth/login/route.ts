import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import { verifyPassword, createSession, sessionCookieOptions } from '@/lib/auth';
import { ok, fail, body, loginSchema, rateLimit, tooMany, clientKey, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    // Per-IP and per-account limits together: the first blunts spraying across
    // many accounts, the second blunts a focused attack on one.
    const byIp = await rateLimit(clientKey(req, 'login-ip'), 20, 15 * 60_000);
    if (!byIp.allowed) return tooMany(byIp.retryAfterMs);

    const parsed = await body(req, loginSchema);
    if (parsed instanceof Response) return parsed;
    const { email, password } = parsed;

    const byAccount = await rateLimit(`login-acct:${email}`, 10, 15 * 60_000);
    if (!byAccount.allowed) return tooMany(byAccount.retryAfterMs);

    const user = await db.user.findUnique({ where: { email } });

    // Always run a verification, even with no such user, so response time does
    // not reveal whether the address exists.
    const DUMMY = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY);

    if (!user || !valid) return fail('Email or password is incorrect.', 401);

    const token = await createSession(user.id);
    const jar = await cookies();
    jar.set({ ...sessionCookieOptions(), value: token });

    return ok({
      id: user.id, email: user.email, isGuest: user.isGuest, displayName: user.displayName,
      xp: user.xp, level: user.level, title: user.title,
      streakCurrent: user.streakCurrent, streakBest: user.streakBest,
    });
  } catch (e) {
    return serverError(e);
  }
}
