'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { api, type SessionUser } from '@/lib/client';

/**
 * Who is signed in, resolved once per page load and shared by every screen.
 *
 * The server is the only authority here; this is a cache of `/api/auth/me`,
 * not a source of truth. Nothing security-relevant is decided from it — a
 * forged value in the browser buys access to no data, because every route
 * re-checks the session cookie.
 */

interface SessionState {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Start a credential-less session, or return the one already held. */
  playAsGuest: () => Promise<SessionUser | null>;
}

const Ctx = React.createContext<SessionState>({
  user: null,
  loading: true,
  refresh: async () => {},
  signOut: async () => {},
  playAsGuest: async () => null,
});

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [loading, setLoading] = React.useState(true);
  const router = useRouter();

  const refresh = React.useCallback(async () => {
    try {
      const data = await api.get<{ user: SessionUser | null }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    // Reading the session from the server on mount is the "subscribe to an
    // external system" case the lint rule exists to allow; it simply cannot
    // see that `refresh` only sets state after an await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const playAsGuest = React.useCallback(async () => {
    // The route is idempotent on an existing session, so a double click
    // cannot abandon a run in progress by issuing a second identity.
    const guest = await api.post<SessionUser>('/api/auth/guest');
    setUser(guest);
    return guest;
  }, []);

  const signOut = React.useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } finally {
      setUser(null);
      router.push('/');
      router.refresh();
    }
  }, [router]);

  const value = React.useMemo(
    () => ({ user, loading, refresh, signOut, playAsGuest }),
    [user, loading, refresh, signOut, playAsGuest],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  return React.useContext(Ctx);
}

/**
 * Sends anyone without a session to the sign-in page, remembering where they
 * were going. Returns the user once there is one, so a page body can simply
 * bail out while `loading` is true.
 */
export function useRequireUser(next?: string): SessionState {
  const session = useSession();
  const router = useRouter();

  React.useEffect(() => {
    if (!session.loading && !session.user) {
      const target = next ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
      router.replace(`/login?next=${encodeURIComponent(target)}`);
    }
  }, [session.loading, session.user, router, next]);

  return session;
}
