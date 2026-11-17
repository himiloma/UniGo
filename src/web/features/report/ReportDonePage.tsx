// /report/:areaId/done — "Report submitted" (prototype P2-5): points earned, balance, rewards within reach.
import { Navigate, useLocation, useParams } from 'react-router-dom';
import type { ReportResult } from '../../../shared/types';
import { api } from '../../api';
import { formatPoints } from '../../format';
import { useLiveQuery } from '../../live';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { VoteButton, VotePage, VoteResult } from './kit';
import './report.css';

export default function ReportDonePage() {
  const { areaId = '' } = useParams();
  // The form passes its result along so this screen shows at once; the query keeps it live and
  // makes it survive a reload.
  const passed = useLocation().state as ReportResult | null;
  const q = useLiveQuery(() => api.reports.latest(areaId), [areaId]);
  const rewards = useLiveQuery(() => api.rewards.list(), []);
  const result = q.data ? q.data.result : passed?.report?.areaId === areaId ? passed : null;

  if (!result) {
    if (q.loading) {
      return (
        <VotePage title="Report" back="/report">
          <div className="report-state">
            <SkeletonGroup>
              <span className="report-done__skeleton">
                <Skeleton width={72} height={72} radius={36} />
                <Skeleton width={200} height={26} />
                <Skeleton height={104} radius={12} />
              </span>
            </SkeletonGroup>
          </div>
        </VotePage>
      );
    }
    if (q.error) {
      return (
        <VotePage title="Report" back="/report">
          <div className="report-state"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
        </VotePage>
      );
    }
    return <Navigate to={`/report/${areaId}`} replace />; // nothing reported here yet
  }

  const { pointsEarned, balance, dailyCap } = result;
  const earned = pointsEarned > 0;
  const redeemable = rewards.data ? rewards.data.rewards.filter((r) => r.canRedeem).length : null;

  return (
    <VotePage
      title="Report"
      back="/report"
      footer={
        <>
          <VoteButton to="/rewards" replace>Redeem rewards</VoteButton>
          <VoteButton variant="secondary" to="/home" replace>Back to home</VoteButton>
        </>
      }
    >
      <VoteResult
        tone="success"
        title="Report submitted"
        message="Thanks for helping other students find a good spot. Area conditions have been updated."
      >
        <div className="report-points">
          <div className="report-points__row">
            <p className="report-points__earned">
              <strong>+{pointsEarned} points</strong>
              <span>{earned ? 'Earned for this report' : `Daily limit of ${dailyCap} points reached`}</span>
            </p>
            <p className="report-points__balance">
              <span>Balance</span>
              <strong>{formatPoints(balance)}</strong>
            </p>
          </div>
          {redeemable !== null && (
            <p className="report-points__unlock">
              <span className="report-points__dot" aria-hidden="true" />
              {redeemable === 0
                ? 'No rewards to redeem yet'
                : `You can redeem ${redeemable} reward${redeemable === 1 ? '' : 's'} now`}
            </p>
          )}
        </div>
      </VoteResult>
    </VotePage>
  );
}
