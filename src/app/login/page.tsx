'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { api, ApiError, type SessionUser } from '@/lib/client';
import { useSession } from '@/components/Session';
import { Button, Field, Mark, Notice, Panel } from '@/components/ui';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh, user, loading } = useSession();

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  // `next` is read from the query so a deep link bounces back correctly, but
  // only a same-site path is ever honoured — an absolute URL here would be an
  // open redirect.
  const raw = params.get('next');
  const next = raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/dashboard';

  React.useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, router, next]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post<{ user: SessionUser }>('/api/auth/login', { email, password });
      await refresh();
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in.');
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
          <h1 className="display mt-5 text-2xl text-ink">Welcome back</h1>
          <p className="mt-2 text-sm text-ink-3">
            Today&rsquo;s descent is waiting.
          </p>
        </div>

        <Panel lit className="px-6 py-7">
          <form onSubmit={submit} className="space-y-5" noValidate>
            {error && <Notice>{error}</Notice>}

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

            <Field
              label="Password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
            />

            <Button type="submit" busy={busy} className="w-full py-3">
              Sign in <ArrowRight size={15} />
            </Button>
          </form>
        </Panel>

        <p className="mt-6 text-center text-sm text-ink-3">
          No account yet?{' '}
          <Link href="/register" className="text-violet-soft transition-colors hover:text-ink">
            Create one
          </Link>
        </p>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  // useSearchParams needs a boundary so the shell can still be prerendered.
  return (
    <React.Suspense fallback={null}>
      <LoginForm />
    </React.Suspense>
  );
}
