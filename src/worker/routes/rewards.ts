// Rewards routes: catalogue with per-user availability, redeem for a voucher.
import { Hono } from 'hono';
import { REWARD_LIMIT_DAYS, VOUCHER_VALID_DAYS } from '../../shared/constants';
import type { RedeemRewardResponse, Reward, RewardDetailResponse, RewardView, RewardsResponse, User } from '../../shared/types';
import { findReward, rewards as catalogue } from '../catalog';
import { addLedger, bumpVersion, getBalance, type Db } from '../db';
import { ApiError, iso, notFound, requireHku, requireUser, type AppEnv } from '../http';
import { createWalletItem } from '../walletItems';

export const rewards = new Hono<AppEnv>();

const DAY_MS = 86_400_000;

/** When the user may redeem this reward again (ms), or null when it is available now. */
function nextAvailableAt(db: Db, userId: string, rewardId: string, now: number): number | null {
  const last = db.get<{ t: number | null }>(
    "SELECT MAX(created_at) AS t FROM wallet_items WHERE user_id = ? AND type = 'voucher' AND source_id = ?",
    userId, rewardId,
  )?.t;
  const next = last == null ? null : last + REWARD_LIMIT_DAYS * DAY_MS;
  return next !== null && next > now ? next : null;
}

function toView(db: Db, user: User, reward: Reward, balance: number, now: number): RewardView {
  const isHku = user.role === 'hku';
  const next = isHku ? nextAvailableAt(db, user.id, reward.id, now) : null;
  const shortBy = Math.max(0, reward.cost - balance);
  return { ...reward, canRedeem: isHku && shortBy === 0 && next === null, shortBy, nextAvailableAt: next === null ? null : iso(next) };
}

const balanceOf = (db: Db, user: User) => (user.role === 'hku' ? getBalance(db, user.id) : 0);

// GET /api/rewards -> RewardsResponse
rewards.get('/rewards', (c) => {
  const user = requireUser(c);
  const { db, now } = c.var;
  const balance = balanceOf(db, user);
  return c.json<RewardsResponse>({ balance, rewards: catalogue.map((r) => toView(db, user, r, balance, now)) });
});

// GET /api/rewards/:rewardId -> RewardDetailResponse
rewards.get('/rewards/:rewardId', (c) => {
  const user = requireUser(c);
  const { db, now } = c.var;
  const reward = findReward(c.req.param('rewardId'));
  if (!reward) throw notFound('Reward');
  const balance = balanceOf(db, user);
  return c.json<RewardDetailResponse>({ balance, reward: toView(db, user, reward, balance, now) });
});

// POST /api/rewards/:rewardId/redeem -> RedeemRewardResponse
rewards.post('/rewards/:rewardId/redeem', (c) => {
  const user = requireHku(c);
  const { db, now } = c.var;
  const reward = findReward(c.req.param('rewardId'));
  if (!reward) throw notFound('Reward');

  const item = db.tx(() => {
    const next = nextAvailableAt(db, user.id, reward.id, now);
    if (next !== null) {
      throw new ApiError('REWARD_LIMIT', `You can redeem this reward once every ${REWARD_LIMIT_DAYS} days`, { nextAvailableAt: iso(next) });
    }
    const shortBy = reward.cost - getBalance(db, user.id);
    if (shortBy > 0) throw new ApiError('INSUFFICIENT_POINTS', `Need ${shortBy} more pts`, { shortBy });

    const created = createWalletItem(db, {
      userId: user.id,
      type: 'voucher',
      sourceId: reward.id,
      title: reward.title,
      subtitle: reward.subtitle,
      bonusPoints: 0,
      validUntil: now + (reward.validDays || VOUCHER_VALID_DAYS) * DAY_MS,
    }, now);
    addLedger(db, user.id, -reward.cost, 'redeem', created.id, `Redeemed · ${reward.title}`, now);
    bumpVersion(db);
    return created;
  });

  return c.json<RedeemRewardResponse>({ item, balance: getBalance(db, user.id) });
});
