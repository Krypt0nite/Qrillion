import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { db } from './db';

/**
 * Authentication.
 *
 * Self-hosted rather than Supabase Auth, deliberately: Supabase needs the
 * owner's account and project credentials, which cannot be assumed here, and
 * the whole stack should be runnable and verifiable from a clean checkout.
 * The pieces below are the standard ones, implemented with Node's own crypto:
 *
 *   - scrypt password hashing with a per-user random salt
 *   - opaque 32-byte session tokens; only their SHA-256 is stored, so a
 *     database leak does not hand over live sessions
 *   - httpOnly, SameSite=Lax cookies, Secure in production
 *   - constant-time comparison everywhere a secret is checked
 */

const SESSION_COOKIE = 'qrillion_session';
const SCRYPT_N = 16384;
const SCRYPT_r = 8;
const SCRYPT_p = 1;
const KEYLEN = 64;

export const SESSION_DAYS = Number(process.env.SESSION_DAYS ?? 30);

// ---------------------------------------------------------------- passwords

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password.normalize('NFKC'), salt, KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_r, p: SCRYPT_p, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_r}$${SCRYPT_p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  try {
    // A guest has no password hash, so there is nothing to verify against and
    // no password can ever match. Callers still pass a dummy hash when the
    // user is absent, to keep the timing of a failed login flat.
    if (!stored) return false;
    const [scheme, n, r, p, saltB64, keyB64] = stored.split('$');
    if (scheme !== 'scrypt') return false;
    const salt = Buffer.from(saltB64!, 'base64url');
    const expected = Buffer.from(keyB64!, 'base64url');
    const actual = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(
        password.normalize('NFKC'), salt, expected.length,
        { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 },
        (err, key) => (err ? reject(err) : resolve(key)),
      );
    });
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- sessions

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** A display name for a new guest. Not unique, and not required to be. */
function guestName(): string {
  // Four digits from the CSPRNG: enough to tell two guests apart on a
  // leaderboard-less screen, short enough to read aloud.
  const n = crypto.randomInt(1000, 10000);
  return `Guest ${n}`;
}

/**
 * Creates a credential-less account and returns its session token.
 *
 * A guest is an ordinary User row with email and passwordHash null. That is
 * deliberate: every downstream system - games, rounds, server-authoritative
 * timing, scoring, reveals, achievements - then works unchanged, because
 * nothing below the session layer has any idea the account is temporary.
 */
export async function createGuest(): Promise<{ id: string; token: string; displayName: string }> {
  const displayName = guestName();
  const user = await db.user.create({
    data: { displayName, isGuest: true, email: null, passwordHash: null },
  });
  return { id: user.id, token: await createSession(user.id), displayName };
}

export async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({
    data: { userId, tokenHash: sha256(token), expiresAt },
  });
  return token;
}

export interface SessionUser {
  id: string;
  /** Null for a guest: there is no address until the account is claimed. */
  email: string | null;
  /** True while the account has no credentials. Guests are excluded from leaderboards. */
  isGuest: boolean;
  displayName: string;
  xp: number;
  level: number;
  title: string;
  streakCurrent: number;
  streakBest: number;
}

/** Resolve the current request's session, or null. Never throws. */
export async function currentUser(): Promise<SessionUser | null> {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const session = await db.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!session) return null;
    if (session.expiresAt.getTime() < Date.now()) {
      await db.session.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }
    const u = session.user;
    return {
      id: u.id, email: u.email, isGuest: u.isGuest, displayName: u.displayName,
      xp: u.xp, level: u.level, title: u.title,
      streakCurrent: u.streakCurrent, streakBest: u.streakBest,
    };
  } catch {
    return null;
  }
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: sha256(token) } }).catch(() => {});
  }
  jar.delete(SESSION_COOKIE);
}

export function sessionCookieOptions() {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  };
}

export { SESSION_COOKIE };

/** Remove expired rows. Called opportunistically; cheap and idempotent. */
export async function pruneSessions(): Promise<number> {
  const r = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return r.count;
}
