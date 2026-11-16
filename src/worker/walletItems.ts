// Wallet items: created by rewards (voucher) and offers (coupon), read by wallet and staff routes.
import type { WalletItem, WalletItemStatus, WalletItemType } from '../shared/types';
import { findOffer, findPlace, findReward } from './catalog';
import type { Db } from './db';
import { iso } from './http';

export interface WalletRow {
  id: string;
  user_id: string;
  type: WalletItemType;
  source_id: string;
  title: string;
  subtitle: string;
  code: string;
  status: 'active' | 'used';
  bonus_points: number;
  valid_until: number;
  created_at: number;
  used_at: number | null;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

function randomChars(n: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** "UNIGO-XXXX-XXXX" */
export function newWalletCode(): string {
  return `UNIGO-${randomChars(4)}-${randomChars(4)}`;
}

/** Accepts any case, with or without dashes/spaces or the UNIGO prefix; returns canonical form or null. */
export function normaliseWalletCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^UNIGO/, '');
  return raw.length === 8 ? `UNIGO-${raw.slice(0, 4)}-${raw.slice(4)}` : null;
}

export function walletStatus(row: Pick<WalletRow, 'status' | 'valid_until'>, now: number): WalletItemStatus {
  if (row.status === 'used') return 'used';
  return row.valid_until < now ? 'expired' : 'active';
}

export function toWalletItem(row: WalletRow, now: number): WalletItem {
  const offer = row.type === 'coupon' ? findOffer(row.source_id) : undefined;
  const place = offer ? findPlace(offer.placeId) : undefined;
  const reward = row.type === 'voucher' ? findReward(row.source_id) : undefined;
  return {
    id: row.id,
    type: row.type,
    sourceId: row.source_id,
    title: row.title,
    subtitle: row.subtitle,
    placeId: place?.id ?? null,
    placeName: place?.name ?? null,
    code: row.code,
    status: walletStatus(row, now),
    validUntil: iso(row.valid_until),
    createdAt: iso(row.created_at),
    usedAt: row.used_at === null ? null : iso(row.used_at),
    bonusPoints: row.bonus_points,
    terms: offer ? offer.terms : reward ? [reward.terms] : [],
  };
}

export function createWalletItem(
  db: Db,
  input: { userId: string; type: WalletItemType; sourceId: string; title: string; subtitle: string; bonusPoints: number; validUntil: number },
  now: number,
): WalletItem {
  const row: WalletRow = {
    id: crypto.randomUUID(),
    user_id: input.userId,
    type: input.type,
    source_id: input.sourceId,
    title: input.title,
    subtitle: input.subtitle,
    code: newWalletCode(),
    status: 'active',
    bonus_points: input.bonusPoints,
    valid_until: input.validUntil,
    created_at: now,
    used_at: null,
  };
  db.run(
    `INSERT INTO wallet_items (id, user_id, type, source_id, title, subtitle, code, status, bonus_points, valid_until, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
    row.id, row.user_id, row.type, row.source_id, row.title, row.subtitle, row.code, row.bonus_points, row.valid_until, row.created_at,
  );
  return toWalletItem(row, now);
}

export function findWalletRowByCode(db: Db, code: string): WalletRow | undefined {
  const canonical = normaliseWalletCode(code);
  return canonical ? db.get<WalletRow>('SELECT * FROM wallet_items WHERE code = ?', canonical) : undefined;
}
