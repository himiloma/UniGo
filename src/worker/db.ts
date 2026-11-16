// SQLite schema for every feature, seed loader and reset. Runs inside the single Durable Object.
// Times are stored as integer milliseconds since the epoch (UTC).
import { WELCOME_POINTS } from '../shared/constants';
import { hkDayStart } from '../shared/crowd';
import type { LedgerReason } from '../shared/types';
import { areaEntries } from './catalog';

/** Thin synchronous wrapper around the Durable Object's SQLite storage. */
export class Db {
  constructor(private readonly storage: DurableObjectStorage) {}

  /** All rows of a query. Use `?` placeholders for values. */
  all<T>(query: string, ...params: SqlStorageValue[]): T[] {
    return this.storage.sql.exec(query, ...params).toArray() as T[];
  }
  /** First row or undefined. */
  get<T>(query: string, ...params: SqlStorageValue[]): T | undefined {
    return this.all<T>(query, ...params)[0];
  }
  /** Run a statement (or several separated by `;` when there are no params). */
  run(query: string, ...params: SqlStorageValue[]): void {
    this.storage.sql.exec(query, ...params).toArray();
  }
  /** Run `fn` atomically: if it throws, every write inside is rolled back. */
  tx<T>(fn: () => T): T {
    return this.storage.transactionSync(fn);
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id                TEXT PRIMARY KEY,
  email             TEXT NOT NULL UNIQUE,
  role              TEXT NOT NULL CHECK (role IN ('hku','guest')),
  display_name      TEXT,
  starting_point_id TEXT NOT NULL,
  created_at        INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_codes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT NOT NULL,
  code       TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at    INTEGER
);
CREATE INDEX IF NOT EXISTS login_codes_email ON login_codes(email, id);

-- user_id is NULL for seeded and simulated reports.
CREATE TABLE IF NOT EXISTS reports (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  area_id        TEXT NOT NULL,
  user_id        TEXT REFERENCES users(id) ON DELETE CASCADE,
  level          INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
  noise          TEXT NOT NULL CHECK (noise IN ('quiet','moderate','loud')),
  note           TEXT,
  source         TEXT NOT NULL CHECK (source IN ('user','seed','sim')),
  points_awarded INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_area_time ON reports(area_id, created_at);
CREATE INDEX IF NOT EXISTS reports_user_time ON reports(user_id, created_at);

-- Balance = SUM(delta). reason: welcome | report | redeem | coupon_used.
CREATE TABLE IF NOT EXISTS points_ledger (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta      INTEGER NOT NULL,
  reason     TEXT NOT NULL,
  ref        TEXT,
  label      TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_user_time ON points_ledger(user_id, created_at);

-- Redeemed rewards (type voucher, source_id = reward id) and claimed offers (type coupon, source_id = offer id).
-- status is 'active' or 'used' in storage and 'expired' is derived when valid_until has passed.
CREATE TABLE IF NOT EXISTS wallet_items (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('voucher','coupon')),
  source_id    TEXT NOT NULL,
  title        TEXT NOT NULL,
  subtitle     TEXT NOT NULL,
  code         TEXT NOT NULL UNIQUE,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','used')),
  bonus_points INTEGER NOT NULL DEFAULT 0,
  valid_until  INTEGER NOT NULL,
  created_at   INTEGER NOT NULL,
  used_at      INTEGER
);
CREATE INDEX IF NOT EXISTS wallet_user_time ON wallet_items(user_id, created_at);

-- Pair devices (routes/pair.ts). A room holds one device while 'waiting' and two once 'paired'.
-- Not touched by the demo reset, so a paired presenter stays paired.
CREATE TABLE IF NOT EXISTS pair_rooms (
  id             TEXT PRIMARY KEY,
  code           TEXT NOT NULL,
  status         TEXT NOT NULL CHECK (status IN ('waiting','paired')),
  created_at     INTEGER NOT NULL,
  expires_at     INTEGER NOT NULL,   -- waiting: created + 2 min; paired: last activity + 6 h
  last_active_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pair_rooms_code ON pair_rooms(code);

CREATE TABLE IF NOT EXISTS pair_devices (
  pair_id      TEXT NOT NULL,
  device_id    TEXT NOT NULL,
  user_id      TEXT,               -- who this device was signed in as on its last request
  joined_at    INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  PRIMARY KEY (pair_id, device_id)
);
CREATE INDEX IF NOT EXISTS pair_devices_device ON pair_devices(device_id);

-- Short-lived event log: each device polls for the other's rows after its cursor.
CREATE TABLE IF NOT EXISTS pair_events (
  seq        INTEGER PRIMARY KEY AUTOINCREMENT,
  pair_id    TEXT NOT NULL,
  device_id  TEXT NOT NULL,
  payload    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pair_events_room ON pair_events(pair_id, seq);
`;

export function migrate(db: Db): void {
  db.run(SCHEMA);
}

// ── meta: live version + seed time ──

function getMeta(db: Db, key: string): string | undefined {
  return db.get<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)?.value;
}
function setMeta(db: Db, key: string, value: string): void {
  db.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}

export function getVersion(db: Db): number {
  return Number(getMeta(db, 'version') ?? 1);
}

/** Call after EVERY write that changes what any client shows; /api/live makes clients refetch. */
export function bumpVersion(db: Db): number {
  const next = getVersion(db) + 1;
  setMeta(db, 'version', String(next));
  return next;
}

export function getSeededAt(db: Db): number {
  return Number(getMeta(db, 'seeded_at') ?? 0);
}

// ── seed + reset ──

/** Insert the seeded reports relative to `now`, so the map looks alive right after a reset. */
function seedReports(db: Db, now: number): void {
  for (const { area } of areaEntries) {
    for (const r of area.seedReports) {
      db.run(
        "INSERT INTO reports (area_id, user_id, level, noise, note, source, created_at) VALUES (?, NULL, ?, ?, NULL, 'seed', ?)",
        area.id, r.level, r.noise, now - r.minutesAgo * 60_000,
      );
    }
  }
  setMeta(db, 'seeded_at', String(now));
}

/** First start of the Durable Object: seed once. */
export function seedIfEmpty(db: Db, now: number): void {
  if (getMeta(db, 'seeded_at') === undefined) {
    setMeta(db, 'version', '1');
    seedReports(db, now);
  }
}

/**
 * Reset all data to the seed. With keepAccounts, users and sessions survive (so nobody is signed
 * out mid-demo) but their reports, wallet and points are reset to a fresh welcome balance.
 */
export function resetAll(db: Db, now: number, keepAccounts = false): void {
  db.tx(() => {
    db.run('DELETE FROM reports');
    db.run('DELETE FROM wallet_items');
    db.run('DELETE FROM points_ledger');
    db.run('DELETE FROM login_codes');
    if (keepAccounts) {
      for (const u of db.all<{ id: string }>("SELECT id FROM users WHERE role = 'hku'")) grantWelcome(db, u.id, now);
    } else {
      db.run('DELETE FROM sessions');
      db.run('DELETE FROM users');
    }
    seedReports(db, now);
    bumpVersion(db);
  });
}

// ── points ledger ──

export function getBalance(db: Db, userId: string): number {
  return db.get<{ total: number }>('SELECT COALESCE(SUM(delta), 0) AS total FROM points_ledger WHERE user_id = ?', userId)!.total;
}

export function addLedger(
  db: Db, userId: string, delta: number, reason: LedgerReason, ref: string | null, label: string, now: number,
): void {
  db.run(
    'INSERT INTO points_ledger (user_id, delta, reason, ref, label, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    userId, delta, reason, ref, label, now,
  );
}

export function grantWelcome(db: Db, userId: string, now: number): void {
  addLedger(db, userId, WELCOME_POINTS, 'welcome', null, 'Welcome bonus', now);
}

/** Points earned from reports since the start of today (Hong Kong time). */
export function pointsFromReportsToday(db: Db, userId: string, now: number): number {
  return db.get<{ total: number }>(
    "SELECT COALESCE(SUM(delta), 0) AS total FROM points_ledger WHERE user_id = ? AND reason = 'report' AND created_at >= ?",
    userId, hkDayStart(now),
  )!.total;
}

export function countActiveWalletItems(db: Db, userId: string, now: number): number {
  return db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM wallet_items WHERE user_id = ? AND status = 'active' AND valid_until >= ?",
    userId, now,
  )!.n;
}
