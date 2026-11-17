// /report — pick where to report. Map view (default): tap a building on the campus map, then an area on its
// floor plan (/report/b/:buildingId). List view (?view=list): search, areas near the starting point, every building.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DAILY_REPORT_POINTS_CAP, POINTS_PER_REPORT } from '../../../shared/constants';
import { walkEstimate } from '../../../shared/geo';
import type { AreaSummary } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { CrowdBadge, EmptyState, ErrorRetry, Icon, ListRow, Page, SearchField, Skeleton, SkeletonGroup, SkeletonList, Tabs } from '../../ui';
import { CampusMapView } from '../campus/CampusMap';
import { Legend } from '../campus/parts';
import './report.css';

const NEAR_COUNT = 3;
type View = 'map' | 'list';
const VIEWS: { id: View; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'list', label: 'List' },
];
const reportBuilding = (buildingId: string) => `/report/b/${buildingId}`;

async function loadPick() {
  const [areas, map, points] = await Promise.all([api.campus.areas(), api.campus.map(), api.startingPoints()]);
  const from = points.startingPoints.find((p) => p.id === points.currentId) ?? null;
  // Buildings nearest first (campus order when the starting point is unknown), each with its areas.
  const groups = map.buildings
    .map((building) => ({
      building,
      walk: from ? walkEstimate(from, building) : null,
      areas: areas.areas.filter((a) => a.buildingId === building.id),
    }))
    .filter((g) => g.areas.length > 0)
    .sort((a, b) => (a.walk?.metres ?? 0) - (b.walk?.metres ?? 0));
  return { groups, from, mine: areas.myReports, map: map.map, buildings: map.buildings };
}

function AreaRow({ area, withBuilding, reported }: { area: AreaSummary; withBuilding?: boolean; reported?: boolean }) {
  const place = withBuilding ? `${area.buildingShortName} · ${area.floorLabel}` : area.floorLabel;
  return (
    <li>
      <ListRow
        to={`/report/${area.id}`}
        title={area.name}
        subtitle={
          reported ? (
            <span className="report-row__done">
              <Icon name="check" size={16} />
              Reported recently
            </span>
          ) : (
            place
          )
        }
        trailing={<CrowdBadge level={area.crowd.level} typical={area.crowd.source === 'typical'} size="sm" />}
      />
    </li>
  );
}

export default function ReportPickPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'list' ? 'list' : 'map';
  const q = useLiveQuery(loadPick, []);
  const [search, setSearch] = useState('');

  let body: React.ReactNode;
  if (q.loading) {
    body = (
      <>
        <SkeletonGroup>
          {view === 'map' ? <Skeleton height={380} radius={16} /> : <Skeleton height={48} radius={12} />}
          <Skeleton width={190} height={22} />
        </SkeletonGroup>
        <SkeletonList rows={view === 'map' ? 1 : 5} />
      </>
    );
  } else if (q.error || !q.data) {
    body = <ErrorRetry error={q.error} onRetry={q.reload} />;
  } else if (view === 'map') {
    const { groups, from, map, buildings } = q.data;
    // `groups` is sorted nearest first; without a starting point there is no "nearest".
    const nearest = from ? groups[0] : undefined;
    body = (
      <>
        <div className="report-pick__head">
          <h2 className="report-pick__heading">Tap a building to report</h2>
          <p className="report-pick__sub">Colours show how busy each building is right now.</p>
        </div>
        <div className="report-map">
          <CampusMapView map={map} buildings={buildings} hereId={user?.startingPointId ?? undefined} buildingTo={reportBuilding} />
        </div>
        <Legend />
        {nearest && (
          <section className="report-nearest" aria-labelledby="report-nearest">
            <h2 className="report-nearest__label" id="report-nearest">Nearest to you</h2>
            <Link className="report-nearest__card" to={reportBuilding(nearest.building.id)}>
              <span className="report-nearest__text">
                <span className="report-nearest__name">{nearest.building.name}</span>
                <span className="report-nearest__sub">{nearest.walk?.label} from {from?.name}</span>
              </span>
              <CrowdBadge level={nearest.building.level} typical={!nearest.building.hasLive} size="sm" />
              <Icon name="chevron" size={20} className="report-nearest__chevron" />
            </Link>
          </section>
        )}
      </>
    );
  } else {
    const { groups, from, mine } = q.data;
    const cooldowns = mine?.cooldowns ?? {};
    const term = search.trim().toLowerCase();
    const shown = groups
      .map((g) => ({
        ...g,
        areas: g.areas.filter((a) =>
          [a.name, a.buildingName, a.buildingShortName, a.floorLabel].some((text) => text.toLowerCase().includes(term)),
        ),
      }))
      .filter((g) => g.areas.length > 0);
    const near = groups.flatMap((g) => g.areas).slice(0, NEAR_COUNT);

    body = (
      <>
        <div className="report-searchbox">
          <SearchField label="Search areas or buildings" value={search} onChange={setSearch} />
        </div>

        {groups.length === 0 ? (
          <EmptyState icon="pin" title="No areas to report" message="Campus areas will show up here." />
        ) : shown.length === 0 ? (
          <EmptyState
            title="No areas match"
            message={`Nothing on campus matches “${search.trim()}”. Try a building or room name.`}
          />
        ) : (
          <>
            {!term && from && (
              <section aria-labelledby="report-near">
                <div className="report-pick__head">
                  <h2 className="report-pick__heading" id="report-near">Near your starting point</h2>
                  <p className="report-pick__sub">From {from.name}</p>
                </div>
                <ul>
                  {near.map((area) => (
                    <AreaRow key={area.id} area={area} withBuilding reported={area.id in cooldowns} />
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="report-all">
              <div className="report-pick__head">
                <h2 className="report-pick__heading" id="report-all">{term ? 'Matching areas' : 'All buildings'}</h2>
              </div>
              {shown.map(({ building, walk, areas }) => (
                <div className="report-group" key={building.id}>
                  <h3 className="report-group__title">
                    <span className="report-group__name">{building.name}</span>
                    {walk && <span className="report-group__walk">{walk.label}</span>}
                  </h3>
                  <ul>
                    {areas.map((area) => (
                      <AreaRow key={area.id} area={area} reported={area.id in cooldowns} />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          </>
        )}

        <p className="visually-hidden" role="status">
          {term ? `${shown.reduce((n, g) => n + g.areas.length, 0)} areas match` : ''}
        </p>
      </>
    );
  }

  const today = q.data?.mine;
  return (
    <Page title="Report & Earn" back="/home" className="report-pick">
      <div className="report-earn">
        <span className="report-earn__icon"><Icon name="gift" size={22} /></span>
        <p className="report-earn__text">
          <strong>Earn +{POINTS_PER_REPORT} points per report · up to {DAILY_REPORT_POINTS_CAP} a day</strong>
          {today && (
            <span>
              {today.pointsFromReportsToday >= today.dailyCap
                ? `You’ve earned all ${today.dailyCap} today. Reports still count.`
                : `${today.pointsFromReportsToday} of ${today.dailyCap} earned today`}
            </span>
          )}
        </p>
      </div>
      <Tabs
        tabs={VIEWS}
        value={view}
        onChange={(id) => setParams(id === 'list' ? { view: 'list' } : {}, { replace: true })}
        label="View"
      />
      {body}
    </Page>
  );
}
