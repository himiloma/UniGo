import { Link } from 'react-router-dom';
import type { WalletItem } from '../../../shared/types';
import { api } from '../../api';
import { formatDate, formatDateTime, formatPoints } from '../../format';
import { useLive, useLiveQuery } from '../../live';
import { Button, EmptyState, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup, StatusPill } from '../../ui';
import { TYPE_LABELS, itemSource } from './walletItem';
import './wallet.css';

function when(item: WalletItem): string {
  if (item.status === 'used' && item.usedAt) return `Used ${formatDateTime(item.usedAt)}`;
  if (item.status === 'expired') return `Expired ${formatDate(item.validUntil)}`;
  return `Valid until ${formatDate(item.validUntil)}`;
}

/** One design for coupons and vouchers; the tag says which it is. */
function WalletCard({ item }: { item: WalletItem }) {
  const active = item.status === 'active';
  return (
    <li>
      <Link className={`wallet-card${active ? '' : ' is-past'}`} to={`/wallet/${item.id}`}>
        <span className="wallet-card__tile" aria-hidden="true">
          <Icon name={item.type === 'coupon' ? 'percent' : 'gift'} />
        </span>
        <span className="wallet-card__text">
          <span className="wallet-card__source">
            <span className="wallet-card__tag">{TYPE_LABELS[item.type]}</span>
            {itemSource(item)}
          </span>
          <span className="wallet-card__title">{item.title}</span>
          <span className="wallet-card__when">{when(item)}</span>
        </span>
        {active ? (
          <span className="wallet-card__use">Use</span>
        ) : (
          <StatusPill tone="neutral">{item.status === 'used' ? 'Used' : 'Expired'}</StatusPill>
        )}
      </Link>
    </li>
  );
}

const browseActions = (
  <div className="wallet__browse">
    <Button size="sm" to="/rewards" icon={<Icon name="gift" size={18} />}>Rewards</Button>
    <Button size="sm" variant="secondary" to="/beyond" icon={<Icon name="map" size={18} />}>Beyond Campus</Button>
  </div>
);

export default function WalletPage() {
  const { balance } = useLive();
  const q = useLiveQuery(() => api.wallet.list(), []);

  let body;
  if (q.loading) {
    body = (
      <SkeletonGroup>
        <Skeleton height={84} radius={16} />
        <Skeleton width={90} height={22} />
        <Skeleton height={92} radius={16} />
        <Skeleton height={92} radius={16} />
      </SkeletonGroup>
    );
  } else if (q.error || !q.data) {
    body = <ErrorRetry error={q.error} onRetry={q.reload} />;
  } else {
    const active = q.data.items.filter((item) => item.status === 'active');
    const past = q.data.items.filter((item) => item.status !== 'active');
    body = (
      <>
        <section className="wallet-points" aria-label="UniGo points">
          <div>
            <p className="wallet-points__label">UniGo points</p>
            <p className="wallet-points__value">{formatPoints(balance)}</p>
          </div>
          <p className="wallet-points__count">{active.length} active</p>
        </section>

        {q.data.items.length === 0 ? (
          <EmptyState
            icon="wallet"
            title="Your wallet is empty"
            message="Redeem a reward with your points, or claim a free student offer near campus."
            action={browseActions}
          />
        ) : (
          <>
            <h2 className="wallet__heading">Active</h2>
            {active.length === 0 ? (
              <div className="wallet__none">
                <p>Nothing to use right now.</p>
                {browseActions}
              </div>
            ) : (
              <ul className="wallet__list">
                {active.map((item) => <WalletCard key={item.id} item={item} />)}
              </ul>
            )}

            {past.length > 0 && (
              <>
                <h2 className="wallet__heading">Used &amp; expired</h2>
                <ul className="wallet__list">
                  {past.map((item) => <WalletCard key={item.id} item={item} />)}
                </ul>
              </>
            )}
          </>
        )}
      </>
    );
  }

  return <Page title="Wallet" back="/home">{body}</Page>;
}
