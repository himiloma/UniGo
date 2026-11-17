// Realtime by polling (DECISIONS §1): GET /api/live every 2.5 s.
// - useLive()       -> { version, balance, walletActiveCount }
// - useLiveQuery()  -> fetch data and refetch it silently whenever the live version changes
import { createContext, useCallback, useContext, useEffect, useRef, useState, type DependencyList, type ReactNode } from 'react';
import { LIVE_POLL_MS } from '../shared/constants';
import { api } from './api';
import { useSession } from './session';

interface Live {
  /** Increases whenever any data changes on the server. 0 until the first poll. */
  version: number;
  balance: number;
  walletActiveCount: number;
  /** Poll right now (e.g. straight after your own write). */
  refresh: () => void;
}

const LiveContext = createContext<Live | null>(null);

export function LiveProvider({ children }: { children: ReactNode }) {
  const { user, setUser } = useSession();
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = user?.id ?? null;
  const [state, setState] = useState({ version: 0, balance: 0, walletActiveCount: 0 });

  const poll = useCallback(() => {
    api
      .live()
      .then((live) => {
        setState((prev) =>
          prev.version === live.version && prev.balance === live.balance && prev.walletActiveCount === live.walletActiveCount
            ? prev
            : { version: live.version, balance: live.balance, walletActiveCount: live.walletActiveCount },
        );
        // The server no longer knows this session (demo reset, expiry, signed out in another tab):
        // ask /api/me for the truth so the router leaves the signed-in screens.
        if (userIdRef.current !== null && live.userId !== userIdRef.current) {
          const seen = userIdRef.current;
          api.me
            .get()
            .then(async (me) => {
              if (userIdRef.current !== seen || me.user?.id === seen) return;
              // After a demo reset an automatic visitor gets a fresh account instead of the Welcome screen.
              let manual = false;
              try { manual = localStorage.getItem('unigo.manualSignIn') === '1'; } catch { /* private mode */ }
              setUser(me.user ?? (manual ? null : (await api.auth.demo()).user));
            })
            .catch(() => undefined);
        }
      })
      .catch(() => undefined); // a missed poll is fine; the next one catches up
  }, [setUser]);

  useEffect(() => {
    poll();
    const timer = setInterval(() => !document.hidden && poll(), LIVE_POLL_MS);
    const onVisible = () => !document.hidden && poll();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [poll, user?.id]); // re-poll at once when the signed-in user changes

  return <LiveContext.Provider value={{ ...state, refresh: poll }}>{children}</LiveContext.Provider>;
}

export function useLive(): Live {
  const live = useContext(LiveContext);
  if (!live) throw new Error('useLive must be used inside <LiveProvider>');
  return live;
}

export interface LiveQuery<T> {
  data: T | undefined;
  /** Set only when there is no data to show (first load failed). */
  error: unknown;
  /** true during the first load for the current deps. */
  loading: boolean;
  /** Refetch now, keeping the current data on screen. */
  reload: () => void;
}

/**
 * Load data for a screen and keep it fresh.
 *
 *   const q = useLiveQuery(() => api.campus.area(areaId), [areaId]);
 *   if (q.loading) return <Skeleton … />;
 *   if (q.error) return <ErrorRetry error={q.error} onRetry={q.reload} />;
 *
 * Refetches silently when the live version changes; a failed background refetch keeps the old data.
 */
export function useLiveQuery<T>(fetcher: () => Promise<T>, deps: DependencyList): LiveQuery<T> {
  const { version } = useLive();
  const [state, setState] = useState<{ data: T | undefined; error: unknown; loading: boolean }>({
    data: undefined, error: undefined, loading: true,
  });
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const depsKey = JSON.stringify(deps);
  const shownKey = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fresh = shownKey.current !== depsKey;
    if (fresh) setState({ data: undefined, error: undefined, loading: true });
    fetcherRef.current().then(
      (data) => {
        if (cancelled) return;
        shownKey.current = depsKey;
        setState({ data, error: undefined, loading: false });
      },
      (error: unknown) => {
        if (cancelled) return;
        setState((prev) => (prev.data === undefined ? { data: undefined, error, loading: false } : prev));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [depsKey, version, nonce]);

  const reload = useCallback(() => {
    setState((prev) => (prev.data === undefined ? { data: undefined, error: undefined, loading: true } : prev));
    setNonce((n) => n + 1);
  }, []);

  return { ...state, reload };
}
