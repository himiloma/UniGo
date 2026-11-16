// Demo tools routes: info, recent sign-in codes, reset to seed, simulate reports. Public by design.
import { Hono } from 'hono';
import { DEMO_STAFF_PIN, TYPICAL_START_HOUR } from '../../shared/constants';
import { clampLevel, hkHour, typicalLevelAt } from '../../shared/crowd';
import type {
  CrowdLevel, DemoCodesResponse, DemoInfoResponse, DemoResetRequest, DemoResetResponse, DemoSimulateRequest, DemoSimulateResponse,
  Noise,
} from '../../shared/types';
import { areaEntries, findArea } from '../catalog';
import { bumpVersion, getSeededAt, getVersion, resetAll } from '../db';
import { badRequest, iso, notFound, readJson, type AppEnv } from '../http';
import { allAreaSummaries } from '../readings';

export const demo = new Hono<AppEnv>();

const SIM_DEFAULT_COUNT = 5;
const SIM_MAX_COUNT = 20;

const randomInt = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0]! % n;
/** Busier places are louder. */
const noiseFor = (level: number): Noise => (level <= 2 ? 'quiet' : level === 3 ? 'moderate' : 'loud');

// GET /api/demo/info -> DemoInfoResponse
demo.get('/demo/info', (c) => {
  const { db, now } = c.var;
  const count = (table: string) => db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n;
  return c.json<DemoInfoResponse>({
    staffPin: DEMO_STAFF_PIN,
    seededAt: iso(getSeededAt(db)),
    version: getVersion(db),
    counts: { users: count('users'), reports: count('reports'), walletItems: count('wallet_items') },
    areas: allAreaSummaries(db, now),
  });
});

// GET /api/demo/codes -> DemoCodesResponse
demo.get('/demo/codes', (c) => {
  const rows = c.var.db.all<{ email: string; code: string; created_at: number; expires_at: number; used_at: number | null }>(
    'SELECT email, code, created_at, expires_at, used_at FROM login_codes ORDER BY id DESC LIMIT 10',
  );
  return c.json<DemoCodesResponse>({
    codes: rows.map((r) => ({
      email: r.email, code: r.code, createdAt: iso(r.created_at), expiresAt: iso(r.expires_at), used: r.used_at !== null,
    })),
  });
});

// POST /api/demo/reset -> DemoResetResponse
demo.post('/demo/reset', async (c) => {
  const { db, now } = c.var;
  const body = await readJson<DemoResetRequest>(c);
  if (body.keepAccounts !== undefined && typeof body.keepAccounts !== 'boolean') throw badRequest('keepAccounts must be true or false');
  resetAll(db, now, body.keepAccounts === true); // transactional; bumps the version itself
  return c.json<DemoResetResponse>({ ok: true, seededAt: iso(getSeededAt(db)) });
});

// POST /api/demo/simulate -> DemoSimulateResponse
demo.post('/demo/simulate', async (c) => {
  const { db, now } = c.var;
  const body = await readJson<DemoSimulateRequest>(c);

  const count = body.count ?? SIM_DEFAULT_COUNT;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > SIM_MAX_COUNT) {
    throw badRequest(`count must be a whole number from 1 to ${SIM_MAX_COUNT}`);
  }
  const level = body.level ?? null;
  if (level !== null && (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > 5)) {
    throw badRequest('level must be a whole number from 1 to 5');
  }
  if (body.areaId !== undefined && typeof body.areaId !== 'string') throw badRequest('areaId must be text');
  const target = body.areaId ? findArea(body.areaId) : undefined;
  if (body.areaId && !target) throw notFound('Area');

  const hour = hkHour(now);
  const touched = new Set<string>();
  db.tx(() => {
    for (let i = 0; i < count; i++) {
      const { area } = target ?? areaEntries[randomInt(areaEntries.length)]!;
      // Forced level, or the area's typical level for this hour, give or take one.
      const reported: CrowdLevel = level ?? clampLevel(typicalLevelAt(area.typical, hour, TYPICAL_START_HOUR) + randomInt(3) - 1);
      db.run(
        "INSERT INTO reports (area_id, user_id, level, noise, note, source, created_at) VALUES (?, NULL, ?, ?, NULL, 'sim', ?)",
        area.id, reported, noiseFor(reported), now,
      );
      touched.add(area.id);
    }
    bumpVersion(db);
  });

  return c.json<DemoSimulateResponse>({ created: count, areas: allAreaSummaries(db, now).filter((a) => touched.has(a.id)) });
});
