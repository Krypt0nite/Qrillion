import { cookies } from 'next/headers';
import { createGuest, currentUser, sessionCookieOptions } from '@/lib/auth';
import { ok, serverError, rateLimit, tooMany, clientKey } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Start playing without an account.
 *
 * Creates a credential-less User row and signs the browser in to it. From
 * here down nothing else in the application knows the difference: the daily
 * run, the server-authoritative clock, scoring and reveals all work exactly as
 * they do for a registered player.
 *
 * Idempotent on an existing session. If the caller already has one - guest or
 * registered - it is returned untouched rather than silently abandoning a run
 * in progress by issuing a second identity.
 */
export async function POST(req: Request) {
  try {
    const existing = await currentUser();
    if (existing) return ok(existing);

    // Tighter than registration: a guest costs nothing to create, which is
    // exactly why it needs a ceiling.
    const limit = await rateLimit(clientKey(req, 'guest'), 10, 15 * 60_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);

    const guest = await createGuest();
    const jar = await cookies();
    jar.set({ ...sessionCookieOptions(), value: guest.token });

    return ok({
      id: guest.id,
      email: null,
      isGuest: true,
      displayName: guest.displayName,
      xp: 0,
      level: 1,
      title: 'Curious Mind',
      streakCurrent: 0,
      streakBest: 0,
    }, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}
