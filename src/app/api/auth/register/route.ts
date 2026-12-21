import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import {
  hashPassword, createSession, sessionCookieOptions, pruneSessions, currentUser,
} from '@/lib/auth';
import { ok, fail, body, registerSchema, rateLimit, tooMany, clientKey, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    // Claiming a guest account comes through here too, so one honest player
    // who tried the game first and then signed up spends two slots. Shared
    // addresses (households, campus NAT, mobile carriers) multiply that, hence
    // 8 rather than 5. Guest creation has its own tighter ceiling of 10.
    const limit = await rateLimit(clientKey(req, 'register'), 8, 15 * 60_000);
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

    // If a guest is signing up, claim the row they already have rather than
    // making a second one. Their run, score, XP and achievements are attached
    // to that id, and losing them at the exact moment someone decides to
    // commit to the game would be the worst possible time to lose them.
    //
    // The session they are holding stays valid, so the browser is not signed
    // out mid-flow by its own success.
    const session = await currentUser();
    const claiming = session?.isGuest ? session : null;

    const user = claiming
      ? await db.user.update({
        where: { id: claiming.id },
        data: {
          email,
          passwordHash: await hashPassword(password),
          displayName,
          isGuest: false,
        },
      })
      : await db.user.create({
        data: { email, passwordHash: await hashPassword(password), displayName },
      });

    const jar = await cookies();
    if (!claiming) {
      const token = await createSession(user.id);
      jar.set({ ...sessionCookieOptions(), value: token });
    }

    void pruneSessions().catch(() => {});

    return ok({
      id: user.id, email: user.email, isGuest: user.isGuest, displayName: user.displayName,
      xp: user.xp, level: user.level, title: user.title,
      streakCurrent: user.streakCurrent, streakBest: user.streakBest,
    }, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}
