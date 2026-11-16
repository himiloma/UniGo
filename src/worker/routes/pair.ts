// Pair devices: two browsers type the same 6-digit number and then mirror each other
// (the presenter's phone drives, the big screen follows). The server only keeps the room, shares
// the session between the two devices and relays their events; what an event means is the
// client's business (src/web/pair/).
import { Hono } from 'hono';
import { PAIR_IDLE_HOURS, PAIR_WAIT_SECONDS } from '../../shared/constants';
import type {
  OkResponse, PairAdoptResponse, PairEvent, PairEventsResponse, PairJoinRequest, PairJoinResponse, PairMember, PairSendRequest,
  PairStatus,
} from '../../shared/types';
import type { Db } from '../db';
import { ApiError, badRequest, iso, readJson, type AppEnv, type Ctx } from '../http';
import { findUser, startSession } from '../session';

export const pair = new Hono<AppEnv>();

const WAIT_MS = PAIR_WAIT_SECONDS * 1000;
const IDLE_MS = PAIR_IDLE_HOURS * 3_600_000;
const EVENT_TTL_MS = 30_000; // a device that was away longer catches up from the heartbeat instead
const SEEN_EVERY_MS = 2_000; // polls arrive every 250 ms; do not write a row for each
const MAX_BATCH = 100;
const MAX_EVENT_CHARS = 32_000;

interface RoomRow {
  id: string;
  code: string;
  status: PairStatus;
  expires_at: number;
  last_active_at: number;
}
interface DeviceRow {
  pair_id: string;
  device_id: string;
  user_id: string | null;
  last_seen_at: number;
}

const gone = () => new ApiError('PAIR_GONE', 'This pairing has ended. Pair the devices again.');

function endRoom(db: Db, pairId: string): void {
  db.run('DELETE FROM pair_events WHERE pair_id = ?', pairId);
  db.run('DELETE FROM pair_devices WHERE pair_id = ?', pairId);
  db.run('DELETE FROM pair_rooms WHERE id = ?', pairId);
}

function endExpiredRooms(db: Db, now: number): void {
  for (const room of db.all<{ id: string }>('SELECT id FROM pair_rooms WHERE expires_at <= ?', now)) endRoom(db, room.id);
}

function readDeviceId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(value)) throw badRequest('Invalid device id');
  return value;
}

function maxSeq(db: Db): number {
  return db.get<{ seq: number }>('SELECT COALESCE(MAX(seq), 0) AS seq FROM pair_events')!.seq;
}

/**
 * The caller's room, its own device row and the other device's (if any). Throws PAIR_GONE for an
 * unknown, ended or expired room. Also notes who the caller is signed in as right now, which is
 * what the other device adopts (session sharing).
 */
function loadMember(c: Ctx, input: Partial<PairMember>): { room: RoomRow; me: DeviceRow; peer: DeviceRow | undefined } {
  const { db, now, user } = c.var;
  const deviceId = readDeviceId(input.deviceId);
  const room = typeof input.pairId === 'string' ? db.get<RoomRow>('SELECT * FROM pair_rooms WHERE id = ?', input.pairId) : undefined;
  if (!room) throw gone();
  if (room.expires_at <= now) {
    endRoom(db, room.id);
    throw gone();
  }
  const devices = db.all<DeviceRow>('SELECT * FROM pair_devices WHERE pair_id = ?', room.id);
  const me = devices.find((d) => d.device_id === deviceId);
  if (!me) throw gone();
  const userId = user?.id ?? null;
  if (me.user_id !== userId || now - me.last_seen_at >= SEEN_EVERY_MS) {
    db.run('UPDATE pair_devices SET user_id = ?, last_seen_at = ? WHERE pair_id = ? AND device_id = ?', userId, now, room.id, deviceId);
    me.user_id = userId;
    me.last_seen_at = now;
  }
  return { room, me, peer: devices.find((d) => d.device_id !== deviceId) };
}

// POST /api/pair/join — the first device with a number opens a waiting room, the second one joins it.
pair.post('/pair/join', async (c) => {
  const { db, now, user } = c.var;
  const body = await readJson<PairJoinRequest>(c);
  const deviceId = readDeviceId(body.deviceId);
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  if (code.length !== 6) throw badRequest('Enter a 6-digit number');

  endExpiredRooms(db, now);
  const room = db.get<RoomRow>('SELECT * FROM pair_rooms WHERE code = ?', code);
  const members = room ? db.all<DeviceRow>('SELECT * FROM pair_devices WHERE pair_id = ?', room.id) : [];
  const alreadyIn = members.some((d) => d.device_id === deviceId);
  if (room?.status === 'paired' && !alreadyIn) {
    throw new ApiError('PAIR_CODE_IN_USE', 'That number is already in use by two other devices. Choose a different one.');
  }

  // A device is in one room at a time: joining a new number ends whatever it was in before.
  for (const old of db.all<{ pair_id: string }>('SELECT pair_id FROM pair_devices WHERE device_id = ?', deviceId)) {
    if (old.pair_id !== room?.id) endRoom(db, old.pair_id);
  }

  if (!room) {
    const pairId = crypto.randomUUID();
    db.run(
      "INSERT INTO pair_rooms (id, code, status, created_at, expires_at, last_active_at) VALUES (?, ?, 'waiting', ?, ?, ?)",
      pairId, code, now, now + WAIT_MS, now,
    );
    db.run(
      'INSERT INTO pair_devices (pair_id, device_id, user_id, joined_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
      pairId, deviceId, user?.id ?? null, now, now,
    );
    return c.json<PairJoinResponse>({ pairId, status: 'waiting', expiresAt: iso(now + WAIT_MS), user, cursor: maxSeq(db) });
  }

  if (alreadyIn) {
    // Same device, same number again (double submit, or a reload that lost its state).
    return c.json<PairJoinResponse>({
      pairId: room.id, status: room.status, expiresAt: room.status === 'waiting' ? iso(room.expires_at) : null, user, cursor: maxSeq(db),
    });
  }

  // Second device: the room is now full. Session sharing: the joiner becomes the first device's
  // user when there is one; otherwise the first device adopts the joiner's (POST /pair/adopt).
  const first = members[0]!;
  const firstUser = first.user_id ? findUser(db, first.user_id) : null;
  let joined = user;
  if (firstUser && firstUser.id !== user?.id) {
    startSession(c, firstUser.id);
    joined = firstUser;
  }
  db.run("UPDATE pair_rooms SET status = 'paired', expires_at = ?, last_active_at = ? WHERE id = ?", now + IDLE_MS, now, room.id);
  db.run(
    'INSERT INTO pair_devices (pair_id, device_id, user_id, joined_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
    room.id, deviceId, joined?.id ?? null, now, now,
  );
  return c.json<PairJoinResponse>({ pairId: room.id, status: 'paired', expiresAt: null, user: joined, cursor: maxSeq(db) });
});

// GET /api/pair/events?pairId=&deviceId=&after= — polled about four times a second while paired.
pair.get('/pair/events', (c) => {
  const { db, now } = c.var;
  const { room, me, peer } = loadMember(c, { pairId: c.req.query('pairId'), deviceId: c.req.query('deviceId') });
  const after = Number(c.req.query('after') ?? -1);
  if (!Number.isInteger(after)) throw badRequest('Invalid cursor');

  // after < 0 means "from now": a device that just loaded has no use for old events.
  const rows = after < 0
    ? []
    : db.all<{ seq: number; payload: string }>(
        'SELECT seq, payload FROM pair_events WHERE pair_id = ? AND seq > ? AND device_id <> ? ORDER BY seq LIMIT 200',
        room.id, after, me.device_id,
      );
  return c.json<PairEventsResponse>({
    status: room.status,
    events: rows.map((r) => JSON.parse(r.payload) as PairEvent),
    cursor: after < 0 ? maxSeq(db) : rows.length ? rows[rows.length - 1]!.seq : after,
    peerUserId: peer?.user_id ?? null,
    peerSeenMsAgo: peer ? Math.max(0, now - peer.last_seen_at) : null,
  });
});

// POST /api/pair/events — append this device's events for the other one to pick up.
pair.post('/pair/events', async (c) => {
  const { db, now } = c.var;
  const body = await readJson<PairSendRequest>(c);
  const { room, me } = loadMember(c, body);
  if (room.status !== 'paired') throw badRequest('The other device has not joined yet');
  if (!Array.isArray(body.events) || body.events.length > MAX_BATCH) throw badRequest(`Send 1 to ${MAX_BATCH} events`);

  const payloads = body.events.map((event) => {
    const payload = JSON.stringify(event);
    if (!event || typeof event !== 'object' || typeof event.t !== 'string' || payload.length > MAX_EVENT_CHARS) throw badRequest('Invalid event');
    return payload;
  });
  for (const payload of payloads) {
    db.run('INSERT INTO pair_events (pair_id, device_id, payload, created_at) VALUES (?, ?, ?, ?)', room.id, me.device_id, payload, now);
  }
  const active = body.events.some((event) => event.t !== 'hb'); // heartbeats alone do not keep a forgotten room alive
  db.run('DELETE FROM pair_events WHERE pair_id = ? AND created_at < ?', room.id, now - EVENT_TTL_MS);
  if (active && now - room.last_active_at >= 60_000) {
    db.run('UPDATE pair_rooms SET last_active_at = ?, expires_at = ? WHERE id = ?', now, now + IDLE_MS, room.id);
  }
  return c.json<OkResponse>({ ok: true });
});

// POST /api/pair/adopt — sign this device in as the user the other device is signed in as.
pair.post('/pair/adopt', async (c) => {
  const { db, user } = c.var;
  const { peer } = loadMember(c, await readJson<PairMember>(c));
  const peerUser = peer?.user_id ? findUser(db, peer.user_id) : null;
  if (!peerUser || peerUser.id === user?.id) return c.json<PairAdoptResponse>({ user });
  startSession(c, peerUser.id);
  db.run('UPDATE pair_devices SET user_id = ? WHERE pair_id = ? AND device_id <> ?', peerUser.id, peer!.pair_id, peer!.device_id);
  return c.json<PairAdoptResponse>({ user: peerUser });
});

// POST /api/pair/leave — unpair (or cancel waiting). Ends the room for both devices; idempotent.
pair.post('/pair/leave', async (c) => {
  const body = await readJson<PairMember>(c);
  const deviceId = readDeviceId(body.deviceId);
  const member = typeof body.pairId === 'string'
    ? c.var.db.get('SELECT 1 FROM pair_devices WHERE pair_id = ? AND device_id = ?', body.pairId, deviceId)
    : undefined;
  if (member) endRoom(c.var.db, body.pairId!);
  return c.json<OkResponse>({ ok: true });
});
