// Pair devices: owns the pairing state (kept in localStorage so it survives reloads) and runs the
// mirror engine while paired. usePair() is what the Pair screen and the Paired pill talk to.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PairMember, PairStatus } from '../../shared/types';
import { ApiError, api, setWriteMirror } from '../api';
import { useLive } from '../live';
import { useSession } from '../session';
import { useToast } from '../ui';
import { MirrorEngine } from './engine';

const DEVICE_KEY = 'unigo.pair.device';
const ROOM_KEY = 'unigo.pair.room';
const PEER_AWAY_MS = 6000;

interface Room {
  pairId: string;
  status: PairStatus;
  code: string;
  /** ISO time a waiting room stops accepting the other device. */
  expiresAt: string | null;
}

interface Pair {
  status: PairStatus | 'off';
  /** The number being waited on / paired with. */
  code: string | null;
  expiresAt: string | null;
  /** false when the other device has not been heard from for a few seconds. */
  peerOnline: boolean;
  /** Open or join the room for this number. Throws ApiError (e.g. PAIR_CODE_IN_USE). */
  join: (code: string) => Promise<void>;
  /** Cancel waiting, or unpair; ends the room on both devices. */
  leave: () => Promise<void>;
}

const PairContext = createContext<Pair | null>(null);

function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    // Not crypto.randomUUID(): it is missing on plain-http LAN addresses (phone -> laptop dev server).
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function loadRoom(): Room | null {
  try {
    return JSON.parse(localStorage.getItem(ROOM_KEY) ?? 'null') as Room | null;
  } catch {
    return null;
  }
}

export function PairProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const live = useLive();
  const navigate = useNavigate();
  const toast = useToast();
  // The engine outlives renders; it reads the latest of these through a ref.
  const latest = useRef({ session, live, navigate, toast });
  latest.current = { session, live, navigate, toast };

  const [room, setRoomState] = useState<Room | null>(loadRoom);
  const [peerOnline, setPeerOnline] = useState(true);
  const cursor = useRef(-1); // -1 after a reload: old events are of no use, the heartbeat catches us up

  const setRoom = useCallback((next: Room | null) => {
    if (next) localStorage.setItem(ROOM_KEY, JSON.stringify(next));
    else localStorage.removeItem(ROOM_KEY);
    setRoomState(next);
  }, []);

  const pairId = room?.pairId ?? null;
  const status = room?.status ?? 'off';
  const member = useMemo<PairMember | null>(() => (pairId ? { pairId, deviceId: deviceId() } : null), [pairId]);

  /** Session sharing: become the user the other device is signed in as (no-op when it has none). */
  const adopt = useCallback(async (who: PairMember) => {
    const { user } = await api.pair.adopt(who);
    if (user && user.id !== latest.current.session.user?.id) latest.current.session.setUser(user);
  }, []);

  // Waiting: ask until the other device has joined (or the two minutes are over).
  useEffect(() => {
    if (!member || !room || status !== 'waiting') return;
    let stopped = false;
    const check = async () => {
      try {
        const res = await api.pair.events(member, -1);
        if (stopped || res.status !== 'paired') return;
        await adopt(member).catch(() => undefined);
        if (!stopped) setRoom({ ...room, status: 'paired', expiresAt: null });
      } catch (err) {
        if (!stopped && err instanceof ApiError && err.code === 'PAIR_GONE') setRoom(null);
      }
    };
    const timer = setInterval(check, 500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [member, status]); // eslint-disable-line react-hooks/exhaustive-deps -- `room` only changes with these

  // Paired: mirror.
  useEffect(() => {
    if (!member || status !== 'paired') return;
    const engine = new MirrorEngine({
      member,
      cursor: cursor.current,
      navigate: (to, options) => (typeof to === 'number' ? latest.current.navigate(to) : latest.current.navigate(to, options)),
      refreshLive: () => latest.current.live.refresh(),
      userId: () => latest.current.session.user?.id ?? null,
      adopt: () => adopt(member),
      signOut: () => latest.current.session.signOut(),
      onGone: () => {
        setRoom(null);
        latest.current.toast('Devices unpaired');
      },
      onPeerSeen: (msAgo) => setPeerOnline(msAgo !== null && msAgo < PEER_AWAY_MS),
    });
    cursor.current = -1;
    setPeerOnline(true);
    setWriteMirror(engine);
    engine.start();
    return () => {
      engine.stop();
      setWriteMirror(null);
    };
  }, [member, status, adopt, setRoom]);

  const join = useCallback(async (code: string) => {
    const res = await api.pair.join(code, deviceId());
    const { user, setUser } = latest.current.session;
    if (res.user && res.user.id !== user?.id) setUser(res.user); // signed in as the first device's user
    cursor.current = res.cursor;
    setRoom({ pairId: res.pairId, status: res.status, code, expiresAt: res.expiresAt });
  }, [setRoom]);

  const leave = useCallback(async () => {
    if (member) await api.pair.leave(member).catch(() => undefined);
    setRoom(null);
  }, [member, setRoom]);

  const value = useMemo<Pair>(
    () => ({ status, code: room?.code ?? null, expiresAt: room?.expiresAt ?? null, peerOnline, join, leave }),
    [status, room?.code, room?.expiresAt, peerOnline, join, leave],
  );
  return <PairContext.Provider value={value}>{children}</PairContext.Provider>;
}

export function usePair(): Pair {
  const pair = useContext(PairContext);
  if (!pair) throw new Error('usePair must be used inside <PairProvider>');
  return pair;
}
