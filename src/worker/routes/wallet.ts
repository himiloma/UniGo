// Wallet routes: the user's vouchers and coupons.
import { Hono } from 'hono';
import type { WalletItemResponse, WalletResponse } from '../../shared/types';
import { notFound, requireHku, type AppEnv } from '../http';
import { toWalletItem, type WalletRow } from '../walletItems';

export const wallet = new Hono<AppEnv>();

// GET /api/wallet -> WalletResponse
wallet.get('/wallet', (c) => {
  const user = requireHku(c);
  const { db, now } = c.var;
  const rows = db.all<WalletRow>('SELECT * FROM wallet_items WHERE user_id = ? ORDER BY created_at DESC, rowid DESC', user.id);
  return c.json<WalletResponse>({ items: rows.map((row) => toWalletItem(row, now)) });
});

// GET /api/wallet/:itemId -> WalletItemResponse (owner only; anyone else gets NOT_FOUND)
wallet.get('/wallet/:itemId', (c) => {
  const user = requireHku(c);
  const { db, now } = c.var;
  const row = db.get<WalletRow>('SELECT * FROM wallet_items WHERE id = ? AND user_id = ?', c.req.param('itemId'), user.id);
  if (!row) throw notFound('Wallet item');
  return c.json<WalletItemResponse>({ item: toWalletItem(row, now) });
});
