// /campus/b/:buildingId — floor tabs, floor plan with areas coloured by level, list of the floor's areas.
// A floor with a `planImage` (Chi Wah 1/F) draws its areas over that picture; the others use a block plan.
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CROWD_LABELS } from '../../../shared/constants';
import type { AreaOnPlan, FloorDetail } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { CrowdBadge, EmptyState, ErrorRetry, Page, Skeleton, SkeletonGroup, SkeletonList, Tabs } from '../../ui';
import { AreaRow, Legend, LevelMark, ShapeLink, crowdVar, placeOnPlan } from './parts';
import './campus.css';

const areaLabel = (a: AreaOnPlan) =>
  `${a.name}: ${a.crowd.level} ${CROWD_LABELS[a.crowd.level]}${a.crowd.source === 'typical' ? ', typical for this time' : ''}`;

/** Simple plan drawn from rectangles: reportable areas coloured by level, fixtures in grey. */
function BlockPlan({ floor }: { floor: FloorDetail }) {
  const [width, height] = floor.planViewBox;
  return (
    <div className="campus-plan" style={{ aspectRatio: `${width} / ${height}` }}>
      {floor.fixtures.map((f) => (
        <span key={f.id} className="campus-plan__fixture" style={placeOnPlan(f.rect, floor.planViewBox)}>{f.name}</span>
      ))}
      <ul>
        {floor.areas.map((a) => (
          <li key={a.id}>
            <Link
              to={`/campus/area/${a.id}`}
              className={`campus-plan__area${a.crowd.source === 'typical' ? ' is-typical' : ''}`}
              style={{ ...placeOnPlan(a.rect, floor.planViewBox), ...crowdVar(a.crowd.level) }}
              aria-label={areaLabel(a)}
              data-testid={`campus-area-${a.id}`}
            >
              <span className="campus-plan__name">{a.name}</span>
              <LevelMark level={a.crowd.level} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A picture of the floor with one tappable, crowd-tinted outline per reportable area. */
function ImagePlan({ floor, image, activeId, onActive }: {
  floor: FloorDetail;
  image: string;
  activeId: string | null;
  onActive: (id: string | null) => void;
}) {
  const [width, height] = floor.planViewBox;
  const active = floor.areas.find((a) => a.id === activeId);
  return (
    <figure className="campus-photo">
      <div className="campus-photo__canvas" style={{ aspectRatio: `${width} / ${height}` }}>
        <img className="campus-photo__img" src={image} alt="" width={width} height={height} draggable={false} />
        <ul>
          {floor.areas.map((a) => {
            if (!a.points) return null;
            const [bx, by] = a.badge ?? [a.rect.x + a.rect.w / 2, a.rect.y + a.rect.h / 2];
            const typical = a.crowd.source === 'typical';
            return (
              <li key={a.id}>
                <ShapeLink
                  to={`/campus/area/${a.id}`}
                  box={a.rect}
                  points={a.points}
                  viewBox={floor.planViewBox}
                  className={`campus-photo__zone${typical ? ' is-typical' : ''}${a.id === activeId ? ' is-active' : ''}`}
                  style={crowdVar(a.crowd.level)}
                  label={areaLabel(a)}
                  testId={`campus-area-${a.id}`}
                  onActive={(on) => onActive(on ? a.id : null)}
                >
                  <span
                    className="campus-photo__badge"
                    style={{ left: `${((bx - a.rect.x) / a.rect.w) * 100}%`, top: `${((by - a.rect.y) / a.rect.h) * 100}%` }}
                  >
                    {a.crowd.level}
                  </span>
                </ShapeLink>
              </li>
            );
          })}
        </ul>
      </div>
      <figcaption className="campus-photo__caption">
        <span className="campus-photo__hint" aria-hidden="true">
          {active ? `${active.name} · ${active.crowd.level} ${CROWD_LABELS[active.crowd.level]}` : 'Tap a coloured area to open it'}
        </span>
        {floor.planNote && <span>{floor.planNote}</span>}
      </figcaption>
    </figure>
  );
}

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

          {floor.planImage
            ? <ImagePlan floor={floor} image={floor.planImage} activeId={activeId} onActive={setActiveId} />
            : <BlockPlan floor={floor} />}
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
