// Rewards routes: catalogue with per-user availability, redeem for a voucher.
// STUB: every handler answers 501 NOT_IMPLEMENTED. The owning feature agent fills them in;
// keep the export name and the paths — they are the contract in docs/API.md.
import { Hono } from 'hono';
import { notImplemented, type AppEnv } from '../http';

export const rewards = new Hono<AppEnv>();

// GET /api/rewards -> RewardsResponse
rewards.get('/rewards', () => {
  throw notImplemented();
});

// GET /api/rewards/:rewardId -> RewardDetailResponse
rewards.get('/rewards/:rewardId', () => {
  throw notImplemented();
});

// POST /api/rewards/:rewardId/redeem -> RedeemRewardResponse
rewards.post('/rewards/:rewardId/redeem', () => {
  throw notImplemented();
});
