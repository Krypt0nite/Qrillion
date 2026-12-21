import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import { hashPassword, createSession, sessionCookieOptions, pruneSessions } from '@/lib/auth';
import { ok, fail, body, registerSchema, rateLimit, tooMany, clientKey, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const limit = await rateLimit(clientKey(req, 'register'), 5, 15 * 60_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);

    const parsed = await body(req, registerSchema);
    if (parsed instanceof Response) return parsed;
    const { email, password, displayName } = parsed;

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      // Deliberately the same wording a caller would see for any other
      // validation problem on this field, so registration cannot be used to
      // enumerate which addresses already have accounts.
      return fail('That email address cannot be used.', 409);
    }

    const user = await db.user.create({
      data: { email, passwordHash: await hashPassword(password), displayName },
    });

    const token = await createSession(user.id);
    const jar = await cookies();
    jar.set({ ...sessionCookieOptions(), value: token });

    void pruneSessions().catch(() => {});

    return ok({
      id: user.id, email: user.email, displayName: user.displayName,
      xp: user.xp, level: user.level, title: user.title,
      streakCurrent: user.streakCurrent, streakBest: user.streakBest,
    }, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}
