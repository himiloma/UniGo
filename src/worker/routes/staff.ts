// Staff (merchant) routes: PIN check, look up a code, redeem it (idempotent).
import { Hono } from 'hono';
import { DEMO_STAFF_PIN } from '../../shared/constants';
import type { OkResponse, StaffCodeRequest, StaffItem, StaffLookupResponse, StaffPinRequest, StaffRedeemResponse } from '../../shared/types';
import { addLedger, bumpVersion, type Db } from '../db';
import { ApiError, badRequest, iso, readJson, type AppEnv, type Ctx } from '../http';
import { findWalletRowByCode, toWalletItem, type WalletRow } from '../walletItems';

export const staff = new Hono<AppEnv>();

function checkPin(pin: unknown): void {
  const given = typeof pin === 'string' || typeof pin === 'number' ? String(pin).trim() : '';
  if (given !== DEMO_STAFF_PIN) throw new ApiError('INVALID_PIN', 'Wrong PIN. Try again.');
}

/** Check the PIN, then find the wallet row for the code in the body. */
async function readItem(c: Ctx): Promise<WalletRow> {
  const body = await readJson<StaffCodeRequest>(c);
  checkPin(body.pin);
  if (typeof body.code !== 'string' || !body.code.trim()) throw badRequest('Enter a code');
  const row = findWalletRowByCode(c.var.db, body.code);
  if (!row) throw new ApiError('NOT_FOUND', 'No coupon or voucher with that code');
  return row;
}

function toStaffItem(db: Db, row: WalletRow, now: number): StaffItem {
  const item = toWalletItem(row, now);
  const holder = db.get<{ display_name: string | null }>('SELECT display_name FROM users WHERE id = ?', row.user_id);
  return {
    code: item.code,
    type: item.type,
    title: item.title,
    subtitle: item.subtitle,
    placeName: item.placeName,
    holderName: holder?.display_name || 'Student',
    status: item.status,
    validUntil: item.validUntil,
    usedAt: item.usedAt,
    bonusPoints: item.bonusPoints,
  };
}

// POST /api/staff/pin -> OkResponse
staff.post('/staff/pin', async (c) => {
  checkPin((await readJson<StaffPinRequest>(c)).pin);
  return c.json<OkResponse>({ ok: true });
});

// POST /api/staff/lookup -> StaffLookupResponse
staff.post('/staff/lookup', async (c) => {
  const row = await readItem(c);
  return c.json<StaffLookupResponse>({ item: toStaffItem(c.var.db, row, c.var.now) });
});

// POST /api/staff/redeem -> StaffRedeemResponse
staff.post('/staff/redeem', async (c) => {
  const { db, now } = c.var;
  const row = await readItem(c);

  if (row.status === 'used') {
    return c.json<StaffRedeemResponse>({ item: toStaffItem(db, row, now), alreadyUsed: true });
  }
  if (row.valid_until < now) throw new ApiError('ITEM_EXPIRED', `This ${row.type} expired on ${iso(row.valid_until).slice(0, 10)}`);

  db.tx(() => {
    db.run("UPDATE wallet_items SET status = 'used', used_at = ? WHERE id = ? AND status = 'active'", now, row.id);
    if (row.bonus_points > 0) {
      addLedger(db, row.user_id, row.bonus_points, 'coupon_used', row.id, `Coupon used · ${row.title}`, now);
    }
    bumpVersion(db);
  });

  const used: WalletRow = { ...row, status: 'used', used_at: now };
  return c.json<StaffRedeemResponse>({ item: toStaffItem(db, used, now), alreadyUsed: false });
});
