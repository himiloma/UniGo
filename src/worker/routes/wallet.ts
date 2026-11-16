// Wallet routes: the user's vouchers and coupons.
// STUB: every handler answers 501 NOT_IMPLEMENTED. The owning feature agent fills them in;
// keep the export name and the paths — they are the contract in docs/API.md.
import { Hono } from 'hono';
import { notImplemented, type AppEnv } from '../http';

export const wallet = new Hono<AppEnv>();

// GET /api/wallet -> WalletResponse
wallet.get('/wallet', () => {
  throw notImplemented();
});

// GET /api/wallet/:itemId -> WalletItemResponse
wallet.get('/wallet/:itemId', () => {
  throw notImplemented();
});
