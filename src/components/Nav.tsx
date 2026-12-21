'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, LogOut, Settings2 } from 'lucide-react';
import { useSession } from '@/components/Session';
import { Mark, Wordmark, cx, Button } from '@/components/ui';

/**
 * The top bar.
 *
 * Hidden entirely during a run: a player mid-round should see the question,
 * the clock and nothing else. That decision lives here rather than in each
 * page so no screen can forget it.
 */

const LINKS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/play', label: 'Play' },
  { href: '/arena', label: 'Arena' },
  { href: '/leaderboard', label: 'Leaderboard' },
  { href: '/history', label: 'History' },
  { href: '/profile', label: 'Profile' },
] as const;

export default function Nav() {
  const { user, loading, signOut } = useSession();
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const [open, setOpen] = React.useState(false);

  // A run owns the whole viewport, and so does an arena room: both have a
  // clock running, and neither should offer a one-click way to lose it.
  const hidden = /^\/play\/[^/]+$/.test(pathname) || /^\/arena\/[^/]+$/.test(pathname);

  if (hidden) return null;

  const active = (href: string) =>
    href === '/play' ? pathname === '/play' : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-void/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link href={user ? '/dashboard' : '/'} className="flex items-center gap-2.5">
          <Mark size={24} />
          <Wordmark />
        </Link>

        {user && (
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active(l.href) ? 'page' : undefined}
                className={cx(
                  'rounded-lg px-3 py-2 text-[0.8rem] font-medium transition-colors duration-200',
                  active(l.href)
                    ? 'bg-white/[0.07] text-ink'
                    : 'text-ink-3 hover:bg-white/[0.04] hover:text-ink-2',
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-3">
          {loading ? null : user ? (
            <>
              <div className="hidden text-right sm:block">
                <p className="text-[0.8rem] leading-tight text-ink">{user.displayName}</p>
                <p className="eyebrow leading-tight">
                  Lv {user.level} · {user.title}
                </p>
              </div>
              <Link
                href="/settings"
                aria-label="Settings"
                className="hidden rounded-lg p-2 text-ink-3 transition-colors hover:bg-white/[0.05] hover:text-ink md:inline-flex"
              >
                <Settings2 size={16} />
              </Link>
              <button
                onClick={() => void signOut()}
                aria-label="Sign out"
                className="hidden rounded-lg p-2 text-ink-3 transition-colors hover:bg-white/[0.05] hover:text-ink md:inline-flex"
              >
                <LogOut size={16} />
              </button>
              <button
                onClick={() => setOpen((v) => !v)}
                aria-label={open ? 'Close menu' : 'Open menu'}
                aria-expanded={open}
                className="rounded-lg p-2 text-ink-2 transition-colors hover:bg-white/[0.05] md:hidden"
              >
                {open ? <X size={18} /> : <Menu size={18} />}
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3 py-2 text-[0.8rem] text-ink-2 transition-colors hover:text-ink"
              >
                Sign in
              </Link>
              <Button
                tone="primary"
                className="px-4 py-2 text-[0.8rem]"
                onClick={() => router.push('/register')}
              >
                Create account
              </Button>
            </>
          )}
        </div>
      </div>

      {user && open && (
        <nav className="border-t border-white/[0.07] bg-abyss/95 px-5 py-3 md:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={cx(
                'block rounded-lg px-3 py-2.5 text-sm transition-colors',
                active(l.href) ? 'bg-white/[0.07] text-ink' : 'text-ink-2',
              )}
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/settings"
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2.5 text-sm text-ink-2"
          >
            Settings
          </Link>
          <button
            onClick={() => void signOut()}
            className="mt-1 block w-full rounded-lg px-3 py-2.5 text-left text-sm text-ink-3"
          >
            Sign out
          </button>
        </nav>
      )}
    </header>
  );
}
