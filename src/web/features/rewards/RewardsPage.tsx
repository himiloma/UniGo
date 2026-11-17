// /rewards — points balance and the reward catalogue (prototype P2-6).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { RewardView } from '../../../shared/types';
import { api } from '../../api';
import { formatDayMonth, formatPoints } from '../../format';
import { useLiveQuery } from '../../live';
import { EmptyState, ErrorRetry, Skeleton, SkeletonGroup, SkeletonList } from '../../ui';
import { RowChevron, VoteChip, VotePage } from '../report/kit';
import './rewards.css';

/** Two letters on a reward's tile, as drawn in the prototype. */
const TILE: Record<string, string> = {
  'cafe-voucher-20': 'CF',
  'printing-credit-10': 'PR',
  'bubble-tea-15-off': 'BT',
  'bookstore-voucher-50': 'BK',
};
const tileOf = (reward: RewardView) => TILE[reward.id] ?? reward.kindLabel.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();

/** Balance, points earned today, and progress towards the cheapest reward the user cannot afford yet. */
function BalanceCard({ balance, today, rewards }: { balance: number; today: number | null; rewards: RewardView[] }) {
  const next = rewards.filter((r) => r.cost > balance).sort((a, b) => a.cost - b.cost)[0];
  const percent = next ? Math.round((balance / next.cost) * 100) : 100;
  const caption = next ? `${formatPoints(next.cost - balance)} to ${next.title}` : 'You have enough points for every reward';
  return (
    <section className="rewards-balance" aria-label="Points balance">
      <p className="rewards-balance__label">Points balance</p>
      <p className="rewards-balance__value">{formatPoints(balance)}</p>
      <p className="rewards-balance__today">{today === null ? ' ' : `+${today} today`}</p>
      <div
        className="rewards-balance__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={caption}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="rewards-balance__caption">{caption}</p>
    </section>
  );
}

function RewardRow({ reward }: { reward: RewardView }) {
  // The weekly limit is the stronger reason: more points would not unlock it.
  const blocked = reward.nextAvailableAt
    ? `Available again ${formatDayMonth(reward.nextAvailableAt)}`
    : reward.shortBy > 0
      ? `Need ${reward.shortBy} more pts`
      : null;
  return (
    <li>
      <Link className={`rewards-row${blocked ? ' is-blocked' : ''}`} to={`/rewards/${reward.id}`}>
        <span className="rewards-row__tile" aria-hidden="true">{tileOf(reward)}</span>
        <span className="rewards-row__text">
          <span className="rewards-row__title">{reward.title}</span>
          <span className="rewards-row__subtitle">{blocked ?? reward.subtitle}</span>
        </span>
        <span className="rewards-row__cost">{formatPoints(reward.cost)}</span>
        <RowChevron />
      </Link>
    </li>
  );
}

export default function RewardsPage() {
  const q = useLiveQuery(() => api.rewards.list(), []);
  const ledger = useLiveQuery(() => api.points.ledger(), []);
  const [category, setCategory] = useState<RewardView['category'] | 'all'>('all');

  let body;
  if (q.loading) {
    body = (
      <div className="rewards-state">
        <SkeletonGroup>
          <Skeleton height={137} radius={12} />
        </SkeletonGroup>
        <SkeletonList rows={4} />
      </div>
    );
  } else if (q.error || !q.data) {
    body = <div className="rewards-state"><ErrorRetry error={q.error} onRetry={q.reload} /></div>;
  } else {
    const { balance, rewards } = q.data;
    // One chip per category present in the data, in first-seen order.
    const categories = [...new Map(rewards.map((r) => [r.category, r.categoryLabel])).entries()];
    const active = categories.some(([id]) => id === category) ? category : 'all';
    const shown = active === 'all' ? rewards : rewards.filter((r) => r.category === active);
    body = (
      <>
        <div className="rewards-balancewrap">
          <BalanceCard balance={balance} today={ledger.data ? ledger.data.pointsFromReportsToday : null} rewards={rewards} />
        </div>
        {categories.length > 0 && (
          <div className="rewards-chips" role="group" aria-label="Filter by category">
            <VoteChip selected={active === 'all'} onClick={() => setCategory('all')}>All</VoteChip>
            {categories.map(([id, label]) => (
              <VoteChip key={id} selected={active === id} onClick={() => setCategory(id)}>{label}</VoteChip>
            ))}
          </div>
        )}
        <h2 className="rewards-label">AVAILABLE REWARDS</h2>
        {rewards.length === 0 ? (
          <EmptyState icon="gift" title="No rewards right now" message="Check back soon. Your points stay in your balance." />
        ) : (
          <ul>
            {shown.map((reward) => <RewardRow key={reward.id} reward={reward} />)}
          </ul>
        )}
      </>
    );
  }

  return <VotePage title="Rewards" back="/home">{body}</VotePage>;
}
