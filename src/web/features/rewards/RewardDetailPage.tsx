import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { RedeemRewardResponse } from '../../../shared/types';
import { api, errorMessage } from '../../api';
import { formatDate, formatPoints } from '../../format';
import { useLive, useLiveQuery } from '../../live';
import { Button, ErrorRetry, Icon, Page, ResultScreen, Skeleton, SkeletonGroup } from '../../ui';
import './rewards.css';

/** Shown after a successful redemption. It lives in the history entry that replaced the detail screen. */
function Redeemed({ item, balance }: RedeemRewardResponse) {
  return (
    <ResultScreen
      icon="gift"
      title="Reward redeemed"
      message={`${item.title} is in your Wallet. Show the code to staff when you use it.`}
      actions={
        <>
          <Button to={`/wallet/${item.id}`} replace icon={<Icon name="wallet" size={20} />}>View in Wallet</Button>
          <Button variant="secondary" to="/rewards" replace>Done</Button>
        </>
      }
    >
      <div className="rewards-voucher">
        <p className="rewards-voucher__label">Voucher code</p>
        <p className="rewards-voucher__code">{item.code}</p>
        <p className="rewards-voucher__meta">Valid until {formatDate(item.validUntil)}</p>
      </div>
      <p className="rewards-voucher__balance">New balance: {formatPoints(balance)}</p>
    </ResultScreen>
  );
}

export default function RewardDetailPage() {
  const { rewardId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const live = useLive();
  const q = useLiveQuery(() => api.rewards.get(rewardId), [rewardId]);
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redeemed = (location.state as { redeemed?: RedeemRewardResponse } | null)?.redeemed;
  if (redeemed) return <Redeemed {...redeemed} />;

  if (q.loading) {
    return (
      <Page title="Reward" back="/rewards">
        <SkeletonGroup>
          <Skeleton height={168} radius={16} />
          <Skeleton width="90%" />
          <Skeleton width="60%" />
          <Skeleton height={148} radius={16} />
        </SkeletonGroup>
      </Page>
    );
  }
  if (q.error || !q.data) {
    return (
      <Page title="Reward" back="/rewards">
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </Page>
    );
  }

  const { reward, balance } = q.data;
  const limited = reward.nextAvailableAt !== null;
  const short = reward.shortBy > 0;

  const redeem = async () => {
    setRedeeming(true);
    setError(null);
    try {
      const result = await api.rewards.redeem(reward.id);
      live.refresh();
      // Replace this entry so Back from the result cannot return to a live Confirm button.
      navigate(location.pathname, { replace: true, state: { redeemed: result } });
    } catch (err) {
      setError(errorMessage(err));
      q.reload(); // balance or weekly limit changed elsewhere: show the matching disabled state
      setRedeeming(false);
    }
  };

  return (
    <Page
      title="Reward"
      back="/rewards"
      footer={
        <>
          {error && <p className="rewards-detail__error" role="alert">{error}</p>}
          {limited ? (
            <Button disabled>Available again {formatDate(reward.nextAvailableAt!)}</Button>
          ) : short ? (
            <Button disabled>Need {reward.shortBy} more pts</Button>
          ) : (
            <Button loading={redeeming} onClick={redeem}>Redeem for {formatPoints(reward.cost)}</Button>
          )}
          {limited && <p className="rewards-detail__hint">You redeemed this in the last 7 days. Each reward can be redeemed once a week.</p>}
          {!limited && short && <p className="rewards-detail__hint">Report crowd levels to earn 10 points each.</p>}
        </>
      }
    >
      <section className="rewards-hero">
        <p className="rewards-hero__tag">{reward.categoryLabel}</p>
        <p className="rewards-hero__value">{reward.valueLabel}</p>
        <h2 className="rewards-hero__title">{reward.title}</h2>
        <p className="rewards-hero__subtitle">{reward.subtitle}</p>
      </section>

      <p className="rewards-detail__description">{reward.description}</p>

      <dl className="rewards-summary">
        <div className="rewards-summary__row">
          <dt>Cost</dt>
          <dd>{formatPoints(reward.cost)}</dd>
        </div>
        <div className="rewards-summary__row">
          <dt>Your balance</dt>
          <dd>{formatPoints(balance)}</dd>
        </div>
        <div className="rewards-summary__row rewards-summary__row--total">
          <dt>Balance after</dt>
          <dd>{short ? 'Not enough points' : formatPoints(balance - reward.cost)}</dd>
        </div>
      </dl>

      <h2 className="rewards__heading">Terms</h2>
      <p className="rewards-detail__terms">{reward.terms}</p>
    </Page>
  );
}
