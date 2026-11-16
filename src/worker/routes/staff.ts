// Staff (merchant) routes: PIN check, look up a code, redeem it (idempotent).
// STUB: every handler answers 501 NOT_IMPLEMENTED. The owning feature agent fills them in;
// keep the export name and the paths — they are the contract in docs/API.md.
import { Hono } from 'hono';
import { notImplemented, type AppEnv } from '../http';

export const staff = new Hono<AppEnv>();

// POST /api/staff/pin -> OkResponse
staff.post('/staff/pin', () => {
  throw notImplemented();
});

// POST /api/staff/lookup -> StaffLookupResponse
staff.post('/staff/lookup', () => {
  throw notImplemented();
});

// POST /api/staff/redeem -> StaffRedeemResponse
staff.post('/staff/redeem', () => {
  throw notImplemented();
});
