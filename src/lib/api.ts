import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from './db';
import { currentUser, type SessionUser } from './auth';

/** Shared helpers for every API route: shape, errors, auth, rate limiting. */

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, code?: string) {
  return NextResponse.json({ ok: false, error: { message, code } }, { status });
}

/** Never leak an internal error message or stack to the client. */
export function serverError(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  // These are expected, user-caused conditions and are safe to pass through.
  const safe = [
    'game not found', 'round not found', 'game is already complete',
    'finish the previous round first', 'round has not been served',
    'round has not expired yet', 'could not build a run',
    // Arena
    'match not found', 'no match with that code', 'that match is full',
    'that match has already started', 'that match has already finished',
    'you are not in this match', 'only the host can start the match',
    'a match needs at least two players', 'no round is running',
    'could not create a match',
  ];
  if (safe.includes(message)) return fail(message, 409);
  console.error('[qrillion]', e);
  return fail('Something went wrong.', 500);
}

export async function requireUser(): Promise<SessionUser | NextResponse> {
  const user = await currentUser();
  if (!user) return fail('Sign in to continue.', 401, 'unauthenticated');
  return user;
}

export function isResponse(x: unknown): x is NextResponse {
  return x instanceof NextResponse;
}

/** Parse and validate a JSON body. */
export async function body<T extends z.ZodTypeAny>(
  req: Request, schema: T,
): Promise<z.infer<T> | NextResponse> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail('Expected a JSON body.', 400);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail(first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Invalid request.', 400);
  }
  return parsed.data;
}

/**
 * Fixed-window rate limiter backed by the database.
 *
 * Database-backed rather than in-memory because Next.js route handlers can run
 * in more than one process, and an in-memory counter would then protect
 * nothing. A fixed window is coarse but adequate here: the limits exist to
 * stop brute-forcing and answer-enumeration, not to shape traffic precisely.
 */
export async function rateLimit(
  key: string, limit: number, windowMs: number,
): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const now = new Date();
  try {
    const row = await db.rateLimit.findUnique({ where: { key } });

    if (!row || row.windowEnd.getTime() <= now.getTime()) {
      await db.rateLimit.upsert({
        where: { key },
        create: { key, count: 1, windowEnd: new Date(now.getTime() + windowMs) },
        update: { count: 1, windowEnd: new Date(now.getTime() + windowMs) },
      });
      return { allowed: true, retryAfterMs: 0 };
    }

    if (row.count >= limit) {
      return { allowed: false, retryAfterMs: row.windowEnd.getTime() - now.getTime() };
    }

    await db.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
    return { allowed: true, retryAfterMs: 0 };
  } catch {
    // A limiter outage must not take the whole API down with it.
    return { allowed: true, retryAfterMs: 0 };
  }
}

export function tooMany(retryAfterMs: number) {
  return NextResponse.json(
    { ok: false, error: { message: 'Too many requests. Slow down.', code: 'rate_limited' } },
    { status: 429, headers: { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) } },
  );
}

/** Best-effort client identity for rate-limit keys. */
export function clientKey(req: Request, prefix: string): string {
  const fwd = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = fwd || req.headers.get('x-real-ip') || 'local';
  return `${prefix}:${ip}`;
}

// ---------------------------------------------------------------- schemas

export const emailSchema = z.string().trim().toLowerCase()
  .min(3, 'Enter an email address.')
  .max(254, 'That email address is too long.')
  .email('Enter a valid email address.');

export const passwordSchema = z.string()
  .min(10, 'Use at least 10 characters.')
  .max(200, 'That password is too long.');

export const displayNameSchema = z.string().trim()
  .min(2, 'Use at least 2 characters.')
  .max(32, 'Use at most 32 characters.')
  .regex(/^[\p{L}\p{N} _.'-]+$/u, 'Letters, numbers, spaces and - _ . \' only.');

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(200),
});

export const startSchema = z.object({
  mode: z.enum(['daily', 'discipline', 'endless', 'expert']),
  topic: z.enum(['chemistry', 'physics', 'quantum', 'mathematics', 'astronomy', 'curiosities']).optional(),
});

export const submitSchema = z.object({
  gameId: z.string().min(1).max(64),
  index: z.number().int().min(0).max(49),
  answer: z.string().max(200),
  confirmedSuggestion: z.string().max(200).optional(),
});

export const roundSchema = z.object({
  gameId: z.string().min(1).max(64),
  index: z.number().int().min(0).max(49),
});
