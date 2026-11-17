// /campus/area/:areaId/route — walk estimate from the starting point and numbered text steps.
import { Link, useParams } from 'react-router-dom';
import { LOCKED_MESSAGE } from '../../../shared/constants';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, CrowdBadge, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup, SkeletonList } from '../../ui';
import { RouteMiniMap } from './CampusMap';
import { StartingPointBar } from './parts';
import './campus.css';

export default function RoutePage() {
  const { areaId = '' } = useParams();
  const { user } = useSession();
  // The saved starting point is a dep so the route updates at once after "Change".
  const q = useLiveQuery(() => api.campus.route(areaId), [areaId, user?.startingPointId ?? '']);
  const mapQ = useLiveQuery(() => api.campus.map(), []);
  const back = `/campus/area/${areaId}`;

  if (q.loading) {
    return (
      <Page title="Directions" back={back}>
        <SkeletonGroup>
          <Skeleton height={200} radius={16} />
          <Skeleton height={120} radius={16} />
        </SkeletonGroup>
        <SkeletonList rows={4} />
      </Page>
    );
  }
  if (q.error || !q.data) {
    return (
      <Page title="Directions" back={back}>
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </Page>
    );
  }

  const { area, from, walk, steps } = q.data;
  const reportTo = `/report/${area.id}`;
  const footer =
    user?.role === 'hku' ? (
      <Button to={reportTo}>I’ve arrived — report how busy it is</Button>
    ) : (
      <>
        <Button disabled icon={<Icon name="lock" size={20} />}>I’ve arrived — report how busy it is</Button>
        <Link className="campus-hint campus-hint--link" to={reportTo}>{LOCKED_MESSAGE}</Link>
      </>
    );

  return (
    <Page title="Directions" back={back} backLabel={`Back to ${area.name}`} footer={<div className="campus-arrive">{footer}</div>}>
      {mapQ.data ? (
        <RouteMiniMap map={mapQ.data.map} buildings={mapQ.data.buildings} destinationId={area.buildingId} fromId={from.id} />
      ) : (
        mapQ.loading && <div className="campus-mini campus-mini--loading" aria-hidden="true" />
      )}
      <div className="campus-route">
        <div className="campus-route__dest">
          <p className="campus-route__to">
            <span className="campus-route__name">{area.name}</span>
            <span className="campus-route__where">{area.buildingName} · {area.floorLabel}</span>
          </p>
          <CrowdBadge level={area.crowd.level} typical={area.crowd.source === 'typical'} size="sm" />
        </div>
        <p className="campus-route__walk">
          <Icon name="walk" size={24} />
          <span>{walk.label}</span>
        </p>
      </div>
      <StartingPointBar name={from.name} />

      <section aria-labelledby="campus-steps">
        <h2 className="campus-heading" id="campus-steps">Walking steps</h2>
        <ol className="campus-steps">
          {steps.map((step, i) => (
            <li key={i} className="campus-steps__item">
              <span className="campus-steps__num" aria-hidden="true">{i + 1}</span>
              <span className="campus-steps__text">{step}</span>
            </li>
          ))}
        </ol>
      </section>
    </Page>
  );
}
