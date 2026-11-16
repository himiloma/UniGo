// Report routes: submit a crowd report, read back the latest result.
import { Hono } from 'hono';
import {
  DAILY_REPORT_POINTS_CAP, POINTS_PER_REPORT, REPORT_COOLDOWN_MINUTES, REPORT_NOTE_MAX,
} from '../../shared/constants';
import type { CrowdLevel, LatestReportResponse, Noise, ReportResult, SubmitReportRequest, SubmitReportResponse } from '../../shared/types';
import { findArea } from '../catalog';
import { addLedger, bumpVersion, getBalance, pointsFromReportsToday, type Db } from '../db';
import { ApiError, badRequest, iso, notFound, readJson, requireHku, type AppEnv } from '../http';
import { areaSummary } from '../readings';

export const reports = new Hono<AppEnv>();

const NOISES: readonly Noise[] = ['quiet', 'moderate', 'loud'];
const COOLDOWN_MS = REPORT_COOLDOWN_MINUTES * 60_000;

interface ReportRow {
  id: number;
  area_id: string;
  level: CrowdLevel;
  noise: Noise;
  note: string | null;
  points_awarded: number;
  created_at: number;
}

/** When the user last reported this area (ms), or null. */
export function lastReportAt(db: Db, userId: string, areaId: string): number | null {
  return db.get<{ t: number | null }>('SELECT MAX(created_at) AS t FROM reports WHERE user_id = ? AND area_id = ?', userId, areaId)?.t ?? null;
}

/** Areas the user reported within the cooldown window, with the time of the newest report. */
export function recentReportTimes(db: Db, userId: string, now: number): { areaId: string; at: number }[] {
  return db.all<{ areaId: string; at: number }>(
    'SELECT area_id AS areaId, MAX(created_at) AS at FROM reports WHERE user_id = ? AND created_at > ? AND created_at <= ? GROUP BY area_id',
    userId, now - COOLDOWN_MS, now,
  );
}

function toResult(db: Db, userId: string, row: ReportRow, now: number): ReportResult {
  const today = pointsFromReportsToday(db, userId, now);
  return {
    report: { id: String(row.id), areaId: row.area_id, level: row.level, noise: row.noise, note: row.note, createdAt: iso(row.created_at) },
    pointsEarned: row.points_awarded,
    capReached: today >= DAILY_REPORT_POINTS_CAP,
    pointsFromReportsToday: today,
    dailyCap: DAILY_REPORT_POINTS_CAP,
    balance: getBalance(db, userId),
    area: areaSummary(db, row.area_id, now)!,
  };
}

// POST /api/reports -> SubmitReportResponse
reports.post('/reports', async (c) => {
  const user = requireHku(c);
  const { db, now } = c.var;
  const body = await readJson<SubmitReportRequest>(c);

  if (typeof body.areaId !== 'string' || !body.areaId) throw badRequest('Choose an area to report');
  const { level, noise } = body;
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > 5) throw badRequest('Choose a crowd level from 1 to 5');
  if (typeof noise !== 'string' || !NOISES.includes(noise)) throw badRequest('Choose a noise level');
  if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') throw badRequest('Note must be text');
  const note = (body.note ?? '').trim() || null;
  if (note && note.length > REPORT_NOTE_MAX) throw badRequest(`Keep the note to ${REPORT_NOTE_MAX} characters`);

  const entry = findArea(body.areaId);
  if (!entry) throw notFound('Area');
  const areaId = entry.area.id;

  const row = db.tx(() => {
    const last = lastReportAt(db, user.id, areaId);
    if (last !== null && now - last < COOLDOWN_MS) {
      throw new ApiError('REPORT_TOO_SOON', 'You reported this area recently', { nextAllowedAt: iso(last + COOLDOWN_MS) });
    }
    const today = pointsFromReportsToday(db, user.id, now);
    const points = Math.max(0, Math.min(POINTS_PER_REPORT, DAILY_REPORT_POINTS_CAP - today));
    const inserted = db.get<ReportRow>(
      `INSERT INTO reports (area_id, user_id, level, noise, note, source, points_awarded, created_at)
       VALUES (?, ?, ?, ?, ?, 'user', ?, ?)
       RETURNING id, area_id, level, noise, note, points_awarded, created_at`,
      areaId, user.id, level, noise, note, points, now,
    )!;
    if (points > 0) addLedger(db, user.id, points, 'report', areaId, `Report · ${entry.area.name}`, now);
    bumpVersion(db);
    return inserted;
  });

  return c.json<SubmitReportResponse>(toResult(db, user.id, row, now));
});

// GET /api/reports/latest -> LatestReportResponse  (?areaId=)
reports.get('/reports/latest', (c) => {
  const user = requireHku(c);
  const { db, now } = c.var;
  const areaId = c.req.query('areaId');
  if (!areaId) throw badRequest('areaId is required');
  if (!findArea(areaId)) throw notFound('Area');
  const row = db.get<ReportRow>(
    `SELECT id, area_id, level, noise, note, points_awarded, created_at FROM reports
     WHERE user_id = ? AND area_id = ? ORDER BY created_at DESC, id DESC LIMIT 1`,
    user.id, areaId,
  );
  return c.json<LatestReportResponse>({ result: row ? toResult(db, user.id, row, now) : null });
});
