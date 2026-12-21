import { z } from 'zod';
import { db } from '@/lib/db';
import {
  ok, fail, body, requireUser, isResponse, rateLimit, tooMany, serverError,
  displayNameSchema, passwordSchema,
} from '@/lib/api';
import {
  hashPassword, verifyPassword, createSession, sessionCookieOptions, SESSION_COOKIE,
} from '@/lib/auth';
import { cookies } from 'next/headers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Account changes: display name, password, and signing out everywhere.
 *
 * A password change requires the current password even though the caller
 * already holds a valid session. That is the point: a session token lifted
 * from a borrowed laptop should not be enough to lock the owner out.
 */

const schema = z.union([
  z.object({
    action: z.literal('rename'),
    displayName: displayNameSchema,
  }),
  z.object({
    action: z.literal('password'),
    currentPassword: z.string().min(1, 'Enter your current password.').max(200),
    newPassword: passwordSchema,
  }),
  z.object({
    action: z.literal('signOutEverywhere'),
  }),
]);

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;

    const limit = await rateLimit(`account:${user.id}`, 10, 10 * 60_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);

    const parsed = await body(req, schema);
    if (parsed instanceof Response) return parsed;

    if (parsed.action === 'rename') {
      await db.user.update({
        where: { id: user.id },
        data: { displayName: parsed.displayName },
      });
      return ok({ displayName: parsed.displayName });
    }

    if (parsed.action === 'password') {
      const row = await db.user.findUnique({ where: { id: user.id } });
      if (!row) return fail('Sign in to continue.', 401);

      const valid = await verifyPassword(parsed.currentPassword, row.passwordHash);
      if (!valid) return fail('That is not your current password.', 403);

      if (parsed.newPassword === parsed.currentPassword) {
        return fail('Choose a password you have not used here before.', 400);
      }

      await db.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(parsed.newPassword) },
      });

      // Every other session is invalidated, then this browser is issued a
      // fresh one. A changed password that leaves old sessions alive is not
      // really a changed password.
      await db.session.deleteMany({ where: { userId: user.id } });
      const token = await createSession(user.id);
      const jar = await cookies();
      jar.set({ ...sessionCookieOptions(), value: token });

      return ok({ changed: true });
    }

    // signOutEverywhere
    await db.session.deleteMany({ where: { userId: user.id } });
    const jar = await cookies();
    jar.delete(SESSION_COOKIE);
    return ok({ signedOut: true });
  } catch (e) {
    return serverError(e);
  }
}
