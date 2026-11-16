import { Link } from 'react-router-dom';
import type { RewardView } from '../../../shared/types';
import { api } from '../../api';
import { formatDayMonth, formatPoints } from '../../format';
import { useLiveQuery } from '../../live';
import { EmptyState, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup, SkeletonList } from '../../ui';
import './rewards.css';

/** Balance, and progress towards the cheapest reward the user cannot afford yet. */
function BalanceCard({ balance, rewards }: { balance: number; rewards: RewardView[] }) {
  const next = rewards.filter((r) => r.cost > balance).sort((a, b) => a.cost - b.cost)[0];
  const percent = next ? Math.round((balance / next.cost) * 100) : 100;
  const caption = next ? `${formatPoints(next.cost - balance)} to ${next.title}` : 'You have enough points for every reward';
  return (
    <section className="rewards-balance" aria-label="Points balance">
      <p className="rewards-balance__label">Points balance</p>
      <p className="rewards-balance__value">{formatPoints(balance)}</p>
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
        <span className="rewards-row__tile" aria-hidden="true">{reward.valueLabel}</span>
        <span className="rewards-row__main">
          <span className="rewards-row__text">
            <span className="rewards-row__title">{reward.title}</span>
            <span className="rewards-row__subtitle">{blocked ?? reward.subtitle}</span>
          </span>
          <span className="rewards-row__cost">{formatPoints(reward.cost)}</span>
          <Icon name="chevron" size={20} className="rewards-row__chevron" />
        </span>
      </Link>
    </li>
  );
}

export default function RewardsPage() {
  const q = useLiveQuery(() => api.rewards.list(), []);

  let body;
  if (q.loading) {
    body = (
      <>
        <SkeletonGroup>
          <Skeleton height={148} radius={16} />
        </SkeletonGroup>
        <div className="rewards__loading">
          <SkeletonList rows={4} />
        </div>
      </>
    );
  } else if (q.error || !q.data) {
    body = <ErrorRetry error={q.error} onRetry={q.reload} />;
  } else {
    const { balance, rewards } = q.data;
    body = (
      <>
        <BalanceCard balance={balance} rewards={rewards} />
        <h2 className="rewards__heading">Rewards</h2>
        {rewards.length === 0 ? (
          <EmptyState icon="gift" title="No rewards right now" message="Check back soon. Your points stay in your balance." />
        ) : (
          <ul>
            {rewards.map((reward) => <RewardRow key={reward.id} reward={reward} />)}
          </ul>
        )}
        <p className="rewards__note">
          Earn 10 points for every crowd report. <Link to="/report">Report an area</Link>
        </p>
      </>
    );
  }

  return <Page title="Rewards" back="/home">{body}</Page>;
}
