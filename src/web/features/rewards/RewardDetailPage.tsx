// /rewards/:rewardId — reward details with "Confirm redemption" (prototype P2-7).
// The same route shows the outcome: "Reward redeemed" (P2-9, kept in the history entry that replaced the
// details) or "Unable to redeem" (P2-8, at ?failed=points or ?failed=limit when the server refuses).
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { POINTS_PER_REPORT, REWARD_LIMIT_DAYS } from '../../../shared/constants';
import type { RedeemRewardResponse, RewardView } from '../../../shared/types';
import { ApiError, api, errorMessage } from '../../api';
import { formatDate, formatPoints } from '../../format';
import { useLive, useLiveQuery } from '../../live';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { VoteButton, VotePage, VoteResult } from '../report/kit';
import './rewards.css';

/** P2-9: shown after a successful redemption. */
function Redeemed({ item, balance, cost }: RedeemRewardResponse & { cost: number | null }) {
  return (
    <VotePage title="Rewards" back="/rewards" footer={<VoteButton to="/home" replace>Done</VoteButton>}>
      <VoteResult
        tone="success"
        title="Reward redeemed"
        message={<>Show this code at the counter to use your voucher. You can also find it in <Link to={`/wallet/${item.id}`}>Wallet</Link>.</>}
      >
        <div className="rewards-voucher">
          <svg className="rewards-voucher__edge" aria-hidden="true"><rect x="0.75" y="0.75" rx="11.25" /></svg>
          <p className="rewards-voucher__title">{item.title}</p>
          <p className="rewards-voucher__code">{item.code}</p>
          <p className="rewards-voucher__meta">Valid until {formatDate(item.validUntil)}</p>
        </div>
        <dl className="report-rows report-rows--grey">
          {cost !== null && (
            <div className="report-rows__row">
              <dt>Points used</dt>
              <dd>−{formatPoints(cost)}</dd>
            </div>
          )}
          <div className="report-rows__row report-rows__row--total">
            <dt>New balance</dt>
            <dd>{formatPoints(balance)}</dd>
          </div>
        </dl>
      </VoteResult>
    </VotePage>
  );
}

/** P2-8: the server refused the redemption (too few points, or redeemed in the last 7 days). */
function Failed({ reward, balance, reason }: { reward: RewardView; balance: number; reason: 'points' | 'limit' }) {
  return (
    <VotePage
      title="Rewards"
      back={`/rewards/${reward.id}`}
      footer={
        <>
          <VoteButton to="/rewards" replace>Choose another reward</VoteButton>
          <VoteButton variant="secondary" to="/home" replace>Done</VoteButton>
        </>
      }
    >
      {reason === 'points' ? (
        <VoteResult tone="warning" title="Unable to redeem" message={`You don’t have enough points for ${reward.title}.`}>
          <dl className="report-rows">
            <div className="report-rows__row">
              <dt>Required</dt>
              <dd>{formatPoints(reward.cost)}</dd>
            </div>
            <div className="report-rows__row">
              <dt>Your balance</dt>
              <dd>{formatPoints(balance)}</dd>
            </div>
            <div className="report-rows__row report-rows__row--total">
              <dt>Still needed</dt>
              <dd className="report-rows__short">{formatPoints(reward.shortBy)}</dd>
            </div>
          </dl>
          <p className="rewards-tip">Tip: each accepted report earns {POINTS_PER_REPORT} points.</p>
        </VoteResult>
      ) : (
        <VoteResult tone="warning" title="Unable to redeem" message={`You already redeemed ${reward.title} in the last ${REWARD_LIMIT_DAYS} days.`}>
          <dl className="report-rows">
            <div className="report-rows__row">
              <dt>Limit</dt>
              <dd>Once every {REWARD_LIMIT_DAYS} days</dd>
            </div>
            <div className="report-rows__row">
              <dt>Your balance</dt>
              <dd>{formatPoints(balance)}</dd>
            </div>
            <div className="report-rows__row report-rows__row--total">
              <dt>Available again</dt>
              <dd className="report-rows__short">{reward.nextAvailableAt ? formatDate(reward.nextAvailableAt) : '—'}</dd>
            </div>
          </dl>
          <p className="rewards-tip">Tip: you can still redeem other rewards with your points.</p>
        </VoteResult>
      )}
    </VotePage>
  );
}

export default function RewardDetailPage() {
  const { rewardId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const live = useLive();
  const q = useLiveQuery(() => api.rewards.get(rewardId), [rewardId]);
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redeemed = (location.state as { redeemed?: RedeemRewardResponse } | null)?.redeemed;
  if (redeemed) return <Redeemed {...redeemed} cost={q.data?.reward.cost ?? null} />;

  if (q.loading) {
    return (
      <VotePage title="Reward Details" back="/rewards">
        <div className="rewards-state">
          <SkeletonGroup>
            <Skeleton height={160} radius={12} />
            <Skeleton width="70%" height={24} />
            <Skeleton width="90%" />
            <Skeleton height={150} radius={12} />
          </SkeletonGroup>
        </div>
      </VotePage>
    );
  }
  if (q.error || !q.data) {
    return (
      <VotePage title="Reward Details" back="/rewards">
        <div className="rewards-state"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
      </VotePage>
    );
  }

  const { reward, balance } = q.data;
  const limited = reward.nextAvailableAt !== null;
  const short = reward.shortBy > 0;

  // The refusal screens stay truthful after a reload: they show only while the reason still holds.
  const failed = params.get('failed');
  if (failed === 'limit' && limited) return <Failed reward={reward} balance={balance} reason="limit" />;
  if (failed === 'points' && short) return <Failed reward={reward} balance={balance} reason="points" />;

  const redeem = async () => {
    setRedeeming(true);
    setError(null);
    try {
      const result = await api.rewards.redeem(reward.id);
      live.refresh();
      // Replace this entry so Back from the result cannot return to a live Confirm button.
      navigate(location.pathname, { replace: true, state: { redeemed: result } });
    } catch (err) {
      setRedeeming(false);
      const code = err instanceof ApiError ? err.code : null;
      if (code === 'INSUFFICIENT_POINTS' || code === 'REWARD_LIMIT') {
        await q.reload(); // the refusal screen reads the balance and the limit from the server
        setParams({ failed: code === 'REWARD_LIMIT' ? 'limit' : 'points' });
      } else {
        setError(errorMessage(err));
      }
    }
  };

  return (
    <VotePage
      title="Reward Details"
      back="/rewards"
      footer={
        <>
          {error && <p className="rewards-detail__error" role="alert">{error}</p>}
          <VoteButton loading={redeeming} onClick={redeem}>Confirm redemption · {formatPoints(reward.cost)}</VoteButton>
        </>
      }
    >
      <div className="rewards-detail">
        <div className="rewards-hero">
          <p className="rewards-hero__value">{reward.valueLabel}</p>
          <p className="rewards-hero__kind">{reward.kindLabel}</p>
        </div>

        <div className="rewards-detail__copy">
          <h2 className="rewards-detail__title">{reward.title}</h2>
          <p className="rewards-detail__description">{reward.description}</p>
        </div>

        <dl className="report-rows">
          <div className="report-rows__row">
            <dt>Cost</dt>
            <dd>{formatPoints(reward.cost)}</dd>
          </div>
          <div className="report-rows__row">
            <dt>Valid for</dt>
            <dd>{reward.validDays} days after redemption</dd>
          </div>
          <div className="report-rows__row">
            <dt>Your balance</dt>
            <dd>{formatPoints(balance)}</dd>
          </div>
          <div className="report-rows__row report-rows__row--total">
            <dt>Balance after</dt>
            {short
              ? <dd className="report-rows__short">Not enough points</dd>
              : <dd className="report-rows__good">{formatPoints(balance - reward.cost)}</dd>}
          </div>
        </dl>

        <p className="rewards-detail__terms">{reward.terms}</p>
      </div>
    </VotePage>
  );
}
