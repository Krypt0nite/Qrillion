import { describe, it, expect } from 'vitest';
import { db } from '../src/lib/db';
import { createGuest, currentUser, verifyPassword, hashPassword } from '../src/lib/auth';

/**
 * Guest play.
 *
 * The point of a guest is that nothing below the session layer knows it is
 * one, so these tests check the two places where that must NOT be true:
 * credentials, and the leaderboards.
 */
describe('guest accounts', () => {
  it('creates a user row with no credentials', async () => {
    const guest = await createGuest();
    const row = await db.user.findUnique({ where: { id: guest.id } });
    expect(row).not.toBeNull();
    expect(row!.isGuest).toBe(true);
    expect(row!.email).toBeNull();
    expect(row!.passwordHash).toBeNull();
    expect(row!.displayName).toMatch(/^Guest \d{4}$/);
  });

  it('issues a working session token', async () => {
    const guest = await createGuest();
    expect(guest.token.length).toBeGreaterThan(20);
    const session = await db.session.findFirst({ where: { userId: guest.id } });
    expect(session).not.toBeNull();
  });

  it('gives each guest a distinct identity', async () => {
    const a = await createGuest();
    const b = await createGuest();
    expect(a.id).not.toBe(b.id);
    expect(a.token).not.toBe(b.token);
  });

  it('allows many guests despite the unique email constraint', async () => {
    // SQLite treats NULLs as distinct under UNIQUE. If that ever stopped
    // being true, the second guest would throw here rather than at 3am.
    const made = await Promise.all([createGuest(), createGuest(), createGuest()]);
    const rows = await db.user.findMany({ where: { id: { in: made.map((g) => g.id) } } });
    expect(rows).toHaveLength(3);
  });

  it('no password can authenticate a guest', async () => {
    const guest = await createGuest();
    const row = await db.user.findUnique({ where: { id: guest.id } });
    expect(await verifyPassword('', row!.passwordHash)).toBe(false);
    expect(await verifyPassword('password', row!.passwordHash)).toBe(false);
    expect(await verifyPassword('Guest 1234', row!.passwordHash)).toBe(false);
  });

  it('a guest cannot be found by email lookup', async () => {
    await createGuest();
    // The login route resolves users by email. A null email must never match
    // an empty-ish input.
    const byEmpty = await db.user.findUnique({ where: { email: '' } });
    expect(byEmpty).toBeNull();
  });

  it('claiming a guest keeps the same row, its id and its progress', async () => {
    const guest = await createGuest();
    await db.user.update({ where: { id: guest.id }, data: { xp: 420, level: 4 } });

    // What the register route does when it finds a guest session.
    const claimed = await db.user.update({
      where: { id: guest.id },
      data: {
        email: `claim-${guest.id}@example.test`,
        passwordHash: await hashPassword('a-real-password'),
        displayName: 'Claimed Player',
        isGuest: false,
      },
    });

    expect(claimed.id).toBe(guest.id);     // same row: games still point here
    expect(claimed.xp).toBe(420);          // progress survived
    expect(claimed.level).toBe(4);
    expect(claimed.isGuest).toBe(false);
    expect(await verifyPassword('a-real-password', claimed.passwordHash)).toBe(true);
  });

  it('excludes guests from the all-time leaderboard query', async () => {
    const guest = await createGuest();
    await db.user.update({ where: { id: guest.id }, data: { xp: 999_999 } });

    const top = await db.user.findMany({
      where: { isGuest: false },
      orderBy: { xp: 'desc' },
      take: 5,
    });
    expect(top.some((u) => u.id === guest.id)).toBe(false);

    const unfiltered = await db.user.findMany({ orderBy: { xp: 'desc' }, take: 1 });
    expect(unfiltered[0]!.id).toBe(guest.id); // it really would top it
  });

  it('currentUser returns null without a cookie', async () => {
    // Guards the guard: the session helper must not invent an identity.
    expect(await currentUser()).toBeNull();
  });
});
