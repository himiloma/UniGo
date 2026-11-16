// Demo tools routes: info, recent sign-in codes, reset to seed, simulate reports.
// STUB: every handler answers 501 NOT_IMPLEMENTED. The owning feature agent fills them in;
// keep the export name and the paths — they are the contract in docs/API.md.
import { Hono } from 'hono';
import { notImplemented, type AppEnv } from '../http';

export const demo = new Hono<AppEnv>();

// GET /api/demo/info -> DemoInfoResponse
demo.get('/demo/info', () => {
  throw notImplemented();
});

// GET /api/demo/codes -> DemoCodesResponse
demo.get('/demo/codes', () => {
  throw notImplemented();
});

// POST /api/demo/reset -> DemoResetResponse
demo.post('/demo/reset', () => {
  throw notImplemented();
});

// POST /api/demo/simulate -> DemoSimulateResponse
demo.post('/demo/simulate', () => {
  throw notImplemented();
});
