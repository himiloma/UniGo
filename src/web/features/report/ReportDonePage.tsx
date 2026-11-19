// /report/:areaId/done — result of a report: points earned, new balance, the area's new level.
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { describeReports } from '../../../shared/crowd';
import type { ReportResult } from '../../../shared/types';
import { api } from '../../api';
import { formatPoints } from '../../format';
import { useLiveQuery } from '../../live';
import { Button, CrowdBadge, ErrorRetry, Page, ResultScreen, Skeleton, SkeletonGroup } from '../../ui';
import './report.css';

export default function ReportDonePage() {
  const { areaId = '' } = useParams();
  // The form passes its result along so this screen shows at once; the query keeps it live and
  // makes it survive a reload.
  const passed = useLocation().state as ReportResult | null;
  const q = useLiveQuery(() => api.reports.latest(areaId), [areaId]);
  const result = q.data ? q.data.result : passed?.report?.areaId === areaId ? passed : null;

  if (!result) {
    if (q.loading) {
      return (
        <Page noBar>
          <SkeletonGroup>
            <span className="report-done__skeleton">
              <Skeleton width={80} height={80} radius={40} />
              <Skeleton width={220} height={32} />
              <Skeleton height={96} radius={16} />
              <Skeleton height={76} radius={16} />
            </span>
          </SkeletonGroup>
        </Page>
      );
    }
    if (q.error) {
      return (
        <Page title="Report" back="/report">
          <ErrorRetry error={q.error} onRetry={q.reload} />
        </Page>
      );
    }
    return <Navigate to={`/report/${areaId}`} replace />; // nothing reported here yet
  }

  const { area, pointsEarned, balance, pointsFromReportsToday, dailyCap } = result;
  const earned = pointsEarned > 0;
  const today = Math.min(pointsFromReportsToday, dailyCap);

  return (
    <ResultScreen
      title="Report submitted"
      message="Thanks for helping other students find a good spot."
      actions={
        <>
          <Button to="/rewards" replace>Redeem rewards</Button>
          <Button variant="secondary" to={`/campus/area/${area.id}`} replace>Back to area</Button>
        </>
      }
    >
      <div className={`report-points${earned ? '' : ' report-points--none'}`}>
        <div className="report-points__row">
          <p className="report-points__earned">
            <strong>+{pointsEarned} points</strong>
            <span>{earned ? 'Earned for this report' : 'Daily limit reached'}</span>
          </p>
          <p className="report-points__balance">
            <span>New balance</span>
            <strong>{formatPoints(balance)}</strong>
          </p>
        </div>
        <p className="report-points__today">
          {earned
            ? `${today} of ${dailyCap} points from reports today`
            : `You’ve already earned today’s ${dailyCap} points from reports. This report still counts towards the crowd level.`}
        </p>
      </div>

      <div className="report-now">
        <div className="report-now__text">
          <p className="report-now__name">{area.name}</p>
          <p className="report-now__meta">{area.buildingShortName} · {area.floorLabel}</p>
          {area.crowd.source === 'live' && <p className="report-now__meta">{describeReports(area.crowd)}</p>}
        </div>
        <div className="report-now__level">
          <span>Now</span>
          <CrowdBadge level={area.crowd.level} typical={area.crowd.source === 'typical'} />
        </div>
      </div>
    </ResultScreen>
  );
}
