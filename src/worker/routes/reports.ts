// Report routes: submit a crowd report, read back the latest result.
// STUB: every handler answers 501 NOT_IMPLEMENTED. The owning feature agent fills them in;
// keep the export name and the paths — they are the contract in docs/API.md.
import { Hono } from 'hono';
import { notImplemented, type AppEnv } from '../http';

export const reports = new Hono<AppEnv>();

// POST /api/reports -> SubmitReportResponse
reports.post('/reports', () => {
  throw notImplemented();
});

// GET /api/reports/latest -> LatestReportResponse  (?areaId=)
reports.get('/reports/latest', () => {
  throw notImplemented();
});
