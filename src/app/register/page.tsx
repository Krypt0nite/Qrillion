'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { api, ApiError, type SessionUser } from '@/lib/client';
import { useSession } from '@/components/Session';
import { Button, Field, Mark, Notice, Panel, cx } from '@/components/ui';

/**
 * Registration.
 *
 * The rules shown here mirror the server's zod schema exactly. They are a
 * courtesy, not a gate: the server validates again and is the only thing that
 * decides whether an account is created.
 */

const RULES = [
  { test: (p: string) => p.length >= 10, label: 'At least 10 characters' },
  { test: (p: string) => /[a-zA-Z]/.test(p), label: 'Contains a letter' },
  { test: (p: string) => /[^a-zA-Z]/.test(p), label: 'Contains a number or symbol' },
];

export default function RegisterPage() {
  const router = useRouter();
  const { refresh, user, loading } = useSession();

  const [displayName, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, user, router]);

  const strong = RULES.every((r) => r.test(password));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post<{ user: SessionUser }>('/api/auth/register', {
        email, password, displayName,
      });
      await refresh();
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the account.');
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-md flex-col justify-center px-5 py-14">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.2, 0.7, 0.2, 1] }}
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <Mark size={34} />
          <h1 className="display mt-5 text-2xl text-ink">Create your account</h1>
          <p className="mt-2 text-sm text-ink-3">
            Seven questions a day. The same seven for everyone.
          </p>
        </div>

        <Panel lit className="px-6 py-7">
          <form onSubmit={submit} className="space-y-5" noValidate>
            {error && <Notice>{error}</Notice>}

            <Field
              label="Display name"
              name="displayName"
              autoComplete="nickname"
              required
              maxLength={32}
              value={displayName}
              onChange={(e) => setName(e.target.value)}
              placeholder="How the leaderboard shows you"
              hint="2–32 characters. Letters, numbers, spaces and - _ . ' only."
            />

            <Field
              label="Email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />

            <div>
              <Field
                label="Password"
                type="password"
                name="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
              />
              <ul className="mt-3 space-y-1.5">
                {RULES.map((r) => {
                  const pass = r.test(password);
                  return (
                    <li
                      key={r.label}
                      className={cx(
                        'flex items-center gap-2 text-xs transition-colors duration-300',
                        pass ? 'text-good' : 'text-ink-3',
                      )}
                    >
                      <span
                        className={cx(
                          'flex h-3.5 w-3.5 items-center justify-center rounded-full border',
                          pass ? 'border-good/60 bg-good/15' : 'border-white/15',
                        )}
                      >
                        {pass && <Check size={9} strokeWidth={3} />}
                      </span>
                      {r.label}
                    </li>
                  );
                })}
              </ul>
            </div>

            <Button type="submit" busy={busy} disabled={!strong} className="w-full py-3">
              Create account <ArrowRight size={15} />
            </Button>
          </form>
        </Panel>

        <p className="mt-6 text-center text-sm text-ink-3">
          Already playing?{' '}
          <Link href="/login" className="text-violet-soft transition-colors hover:text-ink">
            Sign in
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
