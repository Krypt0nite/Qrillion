'use client';

import Link from 'next/link';
import { UserPlus } from 'lucide-react';
import { useSession } from '@/components/Session';
import { Panel } from '@/components/ui';

/**
 * Shown to a guest, and to nobody else.
 *
 * The honest version of this message matters. A guest's progress is not
 * "temporary" in some vague sense: it is tied to the session cookie in this
 * browser. Clear the cookies, or open the game on a phone instead, and the
 * account is unreachable - not deleted, but there is no way to prove it was
 * yours, because there is no address and no password attached to it.
 *
 * Creating an account claims the SAME row rather than starting a new one, so
 * nothing played as a guest is lost in the process.
 */
export function GuestBanner({ className = '' }: { className?: string }) {
  const { user } = useSession();
  if (!user?.isGuest) return null;

  return (
    <Panel className={`border-accent/25 px-5 py-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-ink-1">
            You are playing as <span className="numeral">{user.displayName}</span>.
          </p>
          <p className="mt-1 text-xs text-ink-3">
            Your scores live in this browser only, and guests are not ranked on
            the leaderboards. Create an account to keep this progress and to
            appear on them — it claims what you have already played rather than
            starting over.
          </p>
        </div>
        <Link
          href="/register"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-accent/40 px-4 py-2 text-sm text-ink-1 transition-colors hover:border-accent/70"
        >
          <UserPlus size={14} /> Keep my progress
        </Link>
      </div>
    </Panel>
  );
}
