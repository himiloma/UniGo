// Account routes: sign-in by emailed code (simulated), session, profile, live poll,
// points ledger and the starting-point setting.
import { Hono } from 'hono';
import {
  CODE_MAX_ATTEMPTS, CODE_TTL_MINUTES, DAILY_REPORT_POINTS_CAP, DISPLAY_NAME_MAX, isValidEmail, normaliseEmail, roleForEmail,
} from '../../shared/constants';
import type {
  LedgerEntry, LedgerReason, LedgerResponse, LiveResponse, MeResponse, OkResponse, RequestCodeRequest, RequestCodeResponse,
  SetStartingPointRequest, StartingPointsResponse, UpdateMeRequest, UserResponse, VerifyCodeRequest, VerifyCodeResponse,
} from '../../shared/types';
import { defaultStartingPoint, findStartingPoint, startingPoints } from '../catalog';
import { bumpVersion, countActiveWalletItems, getBalance, getVersion, grantWelcome, pointsFromReportsToday } from '../db';
import { ApiError, badRequest, iso, readJson, requireUser, type AppEnv } from '../http';
import { endSession, findUser, startSession, toUser, type UserRow } from '../session';

export const auth = new Hono<AppEnv>();

interface CodeRow {
  id: number;
  code: string;
  attempts: number;
  expires_at: number;
}

function readEmail(value: unknown): string {
  const email = typeof value === 'string' ? normaliseEmail(value) : '';
  if (!isValidEmail(email)) throw badRequest('Enter a valid email address');
  return email;
}

function newCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
  return String(n).padStart(6, '0');
}

// POST /api/auth/request-code — issue a 6-digit code (replaces any earlier unused code).
auth.post('/auth/request-code', async (c) => {
  const { db, now } = c.var;
  const email = readEmail((await readJson<RequestCodeRequest>(c)).email);
  const code = newCode();
  const expiresAt = now + CODE_TTL_MINUTES * 60_000;
  db.run('DELETE FROM login_codes WHERE email = ? AND used_at IS NULL', email);
  db.run('INSERT INTO login_codes (email, code, created_at, expires_at) VALUES (?, ?, ?, ?)', email, code, now, expiresAt);
  bumpVersion(db); // lets /demo show the newest codes live
  return c.json<RequestCodeResponse>({ email, role: roleForEmail(email), expiresAt: iso(expiresAt), demoCode: code });
});

// POST /api/auth/verify — check the code, create the account on first sign-in, start a session.
auth.post('/auth/verify', async (c) => {
  const { db, now } = c.var;
  const body = await readJson<VerifyCodeRequest>(c);
  const email = readEmail(body.email);
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  if (code.length !== 6) throw badRequest('Enter the 6-digit code');

  const row = db.get<CodeRow>(
    'SELECT id, code, attempts, expires_at FROM login_codes WHERE email = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1',
    email,
  );
  if (!row || row.expires_at <= now) throw new ApiError('CODE_EXPIRED', 'That code has expired. Request a new one.');
  if (row.attempts >= CODE_MAX_ATTEMPTS) throw new ApiError('TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Request a new code.');
  if (row.code !== code) {
    db.run('UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?', row.id);
    throw new ApiError('INVALID_CODE', "That code doesn't match. Check it and try again.");
  }
  db.run('UPDATE login_codes SET used_at = ? WHERE id = ?', now, row.id);

  let userRow = db.get<UserRow>('SELECT * FROM users WHERE email = ?', email);
  const isNewUser = !userRow;
  if (!userRow) {
    userRow = {
      id: crypto.randomUUID(),
      email,
      role: roleForEmail(email),
      display_name: null,
      starting_point_id: defaultStartingPoint.id,
      created_at: now,
    };
    db.run(
      'INSERT INTO users (id, email, role, display_name, starting_point_id, created_at) VALUES (?, ?, ?, NULL, ?, ?)',
      userRow.id, userRow.email, userRow.role, userRow.starting_point_id, userRow.created_at,
    );
    if (userRow.role === 'hku') grantWelcome(db, userRow.id, now);
  }
  startSession(c, userRow.id);
  bumpVersion(db);
  return c.json<VerifyCodeResponse>({ user: toUser(userRow), isNewUser });
});

// POST /api/auth/demo — one-tap entry for the class demo: a fresh HKU student account, no email or code.
auth.post('/auth/demo', (c) => {
  const { db, now } = c.var;
  if (c.var.user) return c.json<VerifyCodeResponse>({ user: c.var.user, isNewUser: false });
  const userRow: UserRow = {
    id: crypto.randomUUID(),
    email: `demo-${crypto.randomUUID().slice(0, 8)}@connect.hku.hk`,
    role: 'hku',
    display_name: 'Student',
    starting_point_id: defaultStartingPoint.id,
    created_at: now,
  };
  db.run(
    'INSERT INTO users (id, email, role, display_name, starting_point_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    userRow.id, userRow.email, userRow.role, userRow.display_name, userRow.starting_point_id, userRow.created_at,
  );
  grantWelcome(db, userRow.id, now);
  startSession(c, userRow.id);
  bumpVersion(db);
  return c.json<VerifyCodeResponse>({ user: toUser(userRow), isNewUser: true });
});

// POST /api/auth/signout
auth.post('/auth/signout', (c) => {
  endSession(c);
  return c.json<OkResponse>({ ok: true });
});

// GET /api/me — never 401; user is null when signed out.
auth.get('/me', (c) => c.json<MeResponse>({ user: c.var.user }));

// PATCH /api/me — set the display name.
auth.patch('/me', async (c) => {
  const user = requireUser(c);
  const body = await readJson<UpdateMeRequest>(c);
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim().replace(/\s+/g, ' ') : '';
  if (!displayName || displayName.length > DISPLAY_NAME_MAX) {
    throw badRequest(`Enter a name of 1 to ${DISPLAY_NAME_MAX} characters`);
  }
  c.var.db.run('UPDATE users SET display_name = ? WHERE id = ?', displayName, user.id);
  return c.json<UserResponse>({ user: findUser(c.var.db, user.id)! });
});

// GET /api/live — polled every 2.5 s by every client.
auth.get('/live', (c) => {
  const { db, now, user } = c.var;
  return c.json<LiveResponse>({
    version: getVersion(db),
    balance: user ? getBalance(db, user.id) : 0,
    walletActiveCount: user ? countActiveWalletItems(db, user.id, now) : 0,
    userId: user?.id ?? null,
    serverTime: iso(now),
  });
});

// GET /api/points/ledger — "My activity".
auth.get('/points/ledger', (c) => {
  const { db, now } = c.var;
  const user = requireUser(c);
  const rows = db.all<{ id: number; delta: number; reason: LedgerReason; ref: string | null; label: string; created_at: number }>(
    'SELECT id, delta, reason, ref, label, created_at FROM points_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 50',
    user.id,
  );
  const entries: LedgerEntry[] = rows.map((r) => ({
    id: String(r.id), delta: r.delta, reason: r.reason, label: r.label, ref: r.ref, createdAt: iso(r.created_at),
  }));
  return c.json<LedgerResponse>({
    balance: getBalance(db, user.id),
    pointsFromReportsToday: pointsFromReportsToday(db, user.id, now),
    dailyCap: DAILY_REPORT_POINTS_CAP,
    entries,
  });
});

// GET /api/starting-points — presets + the user's current choice.
auth.get('/starting-points', (c) => {
  const user = requireUser(c);
  return c.json<StartingPointsResponse>({ startingPoints, currentId: user.startingPointId });
});

// PUT /api/me/starting-point
auth.put('/me/starting-point', async (c) => {
  const user = requireUser(c);
  const { startingPointId } = await readJson<SetStartingPointRequest>(c);
  if (typeof startingPointId !== 'string' || !findStartingPoint(startingPointId)) throw badRequest('Unknown starting point');
  c.var.db.run('UPDATE users SET starting_point_id = ? WHERE id = ?', startingPointId, user.id);
  bumpVersion(c.var.db);
  return c.json<UserResponse>({ user: findUser(c.var.db, user.id)! });
});
