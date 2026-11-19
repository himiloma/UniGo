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

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api.me
      .get()
      .then((res) => !cancelled && setUser(res.user))
      .catch(() => undefined) // offline: treated as signed out; Welcome still renders
      .finally(() => !cancelled && setLoading(false));
    // Any 401 (e.g. after a demo reset deleted the account) signs the UI out.
    setUnauthenticatedHandler(() => setUser(null));
    return () => {
      cancelled = true;
      setUnauthenticatedHandler(null);
    };
  }, []);

  const signOut = useCallback(async () => {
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
