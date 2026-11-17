import { Link, useNavigate } from 'react-router-dom';
import type { WalletItem } from '../../../shared/types';
import { api } from '../../api';
import { useLive, useLiveQuery } from '../../live';
import { ErrorRetry, Icon, Skeleton, SkeletonGroup } from '../../ui';
import { dateTime, itemSource, shortDate } from './walletItem';
import './wallet.css';

function when(item: WalletItem): string {
  if (item.status === 'used' && item.usedAt) return `Used ${dateTime(item.usedAt)}`;
  if (item.status === 'expired') return `Expired ${shortDate(item.validUntil)}`;
  return `Valid until ${shortDate(item.validUntil)}`;
}

/** One card design for coupons and reward vouchers. */
function WalletCard({ item }: { item: WalletItem }) {
  const active = item.status === 'active';
  return (
    <li>
      <Link className={`wallet-card${active ? '' : ' is-past'}`} to={`/wallet/${item.id}`}>
        <span className="wallet-card__tile" aria-hidden="true">
          {item.type === 'coupon' ? '%' : <Icon name="gift" size={24} />}
        </span>
        <span className="wallet-card__source">{itemSource(item)}</span>
        <span className="wallet-card__title">{item.title}</span>
        <span className="wallet-card__when">{when(item)}</span>
        <span className="wallet-card__pill">{active ? 'Use' : item.status === 'used' ? 'Used' : 'Expired'}</span>
      </Link>
    </li>
  );
}

export function BackIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M21 16L15 22L21 28" strokeWidth="1.8" stroke="currentColor" />
    </svg>
  );
}

export default function WalletPage() {
  const navigate = useNavigate();
  const { balance } = useLive();
  const q = useLiveQuery(() => api.wallet.list(), []);

  let body;
  if (q.loading) {
    body = (
      <div className="wallet__loading">
        <SkeletonGroup>
          <Skeleton height={84} radius={16} />
          <Skeleton width={90} height={22} />
          <Skeleton height={96} radius={14} />
          <Skeleton height={96} radius={14} />
        </SkeletonGroup>
      </div>
    );
  } else if (q.error || !q.data) {
    body = <ErrorRetry error={q.error} onRetry={q.reload} />;
  } else {
    // The API lists newest first. Active items read in the order they were added; past ones stay newest first.
    const active = q.data.items.filter((item) => item.status === 'active').reverse();
    const past = q.data.items.filter((item) => item.status !== 'active');
    // Newest first, so this is the most recent coupon that earned points.
    const earned = past.find((item) => item.status === 'used' && item.bonusPoints > 0);
    body = (
      <>
        <section className="wallet-points" aria-label="UniGo points">
          <p className="wallet-points__label">UniGo points</p>
          <p className="wallet-points__value">{balance.toLocaleString('en-US')}</p>
          <p className="wallet-points__count">
            {active.length} active {active.length === 1 ? 'coupon' : 'coupons'}
          </p>
        </section>
        {earned && <p className="wallet__earned">+{earned.bonusPoints} points for using a coupon</p>}

        <h2 className="wallet__heading">Active</h2>
        {active.length === 0 ? (
          <p className="wallet__none">
            No active coupons. Claim a student offer in <Link to="/beyond">Beyond Campus</Link> or redeem a reward
            in <Link to="/rewards">Rewards</Link>.
          </p>
        ) : (
          <ul className="wallet__list">
            {active.map((item) => <WalletCard key={item.id} item={item} />)}
          </ul>
        )}

        {past.length > 0 && (
          <>
            <h2 className="wallet__heading wallet__heading--past">Used &amp; expired</h2>
            <ul className="wallet__list">
              {past.map((item) => <WalletCard key={item.id} item={item} />)}
            </ul>
          </>
        )}
      </>
    );
  }

  return (
    <div className="wallet-page">
      <header className="wallet-header">
        <button type="button" className="wallet-header__back" onClick={() => navigate('/home')} aria-label="Back">
          <BackIcon />
        </button>
      </header>
      <main className="wallet-body">
        <h1 className="wallet__title">My Wallet</h1>
        {body}
      </main>
    </div>
  );
}
