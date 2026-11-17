// Who is signed in. Wrap-level provider + useSession() hook.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '../shared/types';
import { api, setUnauthenticatedHandler } from './api';

interface Session {
  /** null when signed out. */
  user: User | null;
  /** true until the first /api/me answer arrives. */
  loading: boolean;
  /** Replace the user after sign-in or a profile change. */
  setUser: (user: User | null) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

/** Set by Sign out (and by tests): show Welcome and the email sign-in instead of entering automatically. */
const MANUAL_KEY = 'unigo.manualSignIn';
function manualSignIn(): boolean {
  try { return localStorage.getItem(MANUAL_KEY) === '1'; } catch { return false; }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    // Visitors go straight to Home on a fresh demo account; the sign-in screens are only shown
    // after an explicit Sign out (which sets MANUAL_KEY), so the email + code flow can still be demoed.
    const enter = async (): Promise<User | null> => {
      const me = await api.me.get();
      if (me.user || manualSignIn()) return me.user;
      return (await api.auth.demo()).user;
    };
    enter()
      .then((u) => !cancelled && setUser(u))
      .catch(() => undefined) // offline: treated as signed out; Welcome still renders
      .finally(() => !cancelled && setLoading(false));
    // Any 401 (e.g. after a demo reset deleted the account) starts a new demo account, or signs the UI out.
    setUnauthenticatedHandler(() => {
      if (manualSignIn()) return setUser(null);
      api.auth.demo().then((res) => !cancelled && setUser(res.user)).catch(() => !cancelled && setUser(null));
    });
    return () => {
      cancelled = true;
      setUnauthenticatedHandler(null);
    };
  }, []);

  const signOut = useCallback(async () => {
    try { localStorage.setItem(MANUAL_KEY, '1'); } catch { /* private mode */ }
    await api.auth.signOut().catch(() => undefined);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, setUser, signOut }), [user, loading, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}

/** Initial shown in avatars: first letter of the display name, else of the email. */
export function userInitial(user: Pick<User, 'displayName' | 'email'>): string {
  return (user.displayName?.trim() || user.email).charAt(0).toUpperCase();
}
