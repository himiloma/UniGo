// /campus/b/:buildingId — floor tabs, floor plan with areas coloured by level, list of the floor's areas.
// The plan itself is drawn by FloorPlan (shared with the Report & Earn building picker).
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { CrowdBadge, EmptyState, ErrorRetry, Page, Skeleton, SkeletonGroup, SkeletonList, Tabs } from '../../ui';
import { FloorPlan } from './FloorPlan';
import { AreaRow, Legend } from './parts';
import './campus.css';

export default function BuildingPage() {
  const { buildingId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const q = useLiveQuery(() => api.campus.building(buildingId), [buildingId]);
  const [activeId, setActiveId] = useState<string | null>(null); // area under the pointer or keyboard focus
  const building = q.data?.building;

  if (q.loading) {
    return (
      <Page title="Building" back="/campus">
        <SkeletonGroup>
          <Skeleton width="50%" height={28} />
          <Skeleton height={260} radius={16} />
        </SkeletonGroup>
        <SkeletonList rows={3} />
      </Page>
    );
  }
  if (q.error || !building) {
    return (
      <Page title="Building" back="/campus">
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </Page>
    );
  }

  const floor = building.floorPlans.find((f) => f.id === params.get('floor')) ?? building.floorPlans[0];
  return (
    <Page title={building.name} back="/campus" backLabel="Back to campus map">
      <p className="campus-summary">
        <CrowdBadge level={building.level} typical={!building.hasLive} />
        <span>{building.hasLive ? 'Average of its areas' : 'Typical for this time'}</span>
      </p>

      {!floor ? (
        <EmptyState icon="map" title="No areas here yet" message="This building has no study or eating areas listed." />
      ) : (
        <>
          {building.floorPlans.length > 1 ? (
            <Tabs
              tabs={building.floorPlans.map((f) => ({ id: f.id, label: f.label }))}
              value={floor.id}
              onChange={(id) => setParams({ floor: id }, { replace: true })}
              label="Floor"
            />
          ) : (
            <h2 className="campus-heading campus-heading--floor">{floor.label}</h2>
          )}

          <FloorPlan floor={floor} activeId={activeId} onActive={setActiveId} />
          <Legend />

          <section aria-labelledby="campus-floor-areas">
            <h2 className="campus-heading" id="campus-floor-areas">Areas on {floor.label}</h2>
            <ul>
              {floor.areas.map((a) => (
                <li
                  key={a.id}
                  onPointerEnter={() => setActiveId(a.id)}
                  onPointerLeave={() => setActiveId(null)}
                  onFocus={() => setActiveId(a.id)}
                  onBlur={() => setActiveId(null)}
                >
                  <AreaRow area={a} showBuilding={false} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Page>
  );
}
