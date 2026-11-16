// /campus — campus map (buildings coloured by crowd level) with a list view and filters.
import { Link, useSearchParams } from 'react-router-dom';
import { CROWD_LABELS } from '../../../shared/constants';
import type { AreaSummary, BuildingSummary, CampusMap, MapShape } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, Chip, EmptyState, ErrorRetry, Icon, Page, Skeleton, SkeletonGroup, SkeletonList, Tabs } from '../../ui';
import { AreaRow, Legend, LevelMark, StartingPointBar, crowdVar, placeOnPlan } from './parts';
import './campus.css';

type View = 'map' | 'list';
const VIEWS: { id: View; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'list', label: 'List' },
];

// Filter chips of the list view. `type` chips exclude each other; the attribute chips combine.
const TYPE_CHIPS = [
  { value: 'study', label: 'Study' },
  { value: 'canteen', label: 'Canteen' },
] as const;
const FLAG_CHIPS = [
  { param: 'quiet', label: 'Quiet zone', test: (a: AreaSummary) => a.quietZone },
  { param: 'power', label: 'Power outlets', test: (a: AreaSummary) => a.powerOutlets },
  { param: 'group', label: 'Group tables', test: (a: AreaSummary) => a.groupTables },
] as const;

function Shape({ shape }: { shape: MapShape }) {
  if (shape.type === 'path') {
    return <path className="campus-map__road" d={shape.d} strokeWidth={shape.width} />;
  }
  return <rect className={`campus-map__${shape.kind}`} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.rx} />;
}

function CampusMapView({ map, buildings, hereId }: { map: CampusMap; buildings: BuildingSummary[]; hereId?: string }) {
  const [width, height] = map.viewBox;
  return (
    <div className="campus-map" style={{ aspectRatio: `${width} / ${height}` }}>
      <svg className="campus-map__art" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        {map.paths.map((shape, i) => <Shape key={i} shape={shape} />)}
      </svg>
      {map.paths.filter((s) => s.kind === 'lawn' && s.label && s.type === 'rect').map((s) => (
        <span key={s.label} className="campus-map__label" style={placeOnPlan({ x: s.x!, y: s.y!, w: s.w!, h: s.h! }, map.viewBox)} aria-hidden="true">
          {s.label}
        </span>
      ))}
      <ul>
        {buildings.map((b) => (
          <li key={b.id}>
            <Link
              to={`/campus/b/${b.id}`}
              className={`campus-map__building${b.hasLive ? '' : ' is-typical'}`}
              style={{ ...placeOnPlan(b.mapRect, map.viewBox), ...crowdVar(b.level), rotate: `${b.mapRect.rotate}deg` }}
              aria-label={`${b.name}: ${b.level} ${CROWD_LABELS[b.level]}${b.hasLive ? '' : ', typical for this time'}${b.id === hereId ? ', your starting point' : ''}`}
            >
              <span className="campus-map__name">{b.shortName}</span>
              <LevelMark level={b.level} />
              {b.id === hereId && <span className="campus-map__here"><Icon name="pin" size={14} />Start</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function CampusMapPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const mapQ = useLiveQuery(() => api.campus.map(), []);
  const areasQ = useLiveQuery(() => api.campus.areas(), []);

  const view: View = params.get('view') === 'list' ? 'list' : 'map';
  const type = params.get('type');
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const clearFilters = () => setParams({ view: 'list' }, { replace: true });

  const areas = areasQ.data?.areas ?? [];
  const recentReports = areas.reduce((sum, a) => sum + a.crowd.reportCount, 0);
  const byLevel = [...areas].sort((a, b) => a.crowd.level - b.crowd.level); // stable: catalogue order within a level
  const filtered = byLevel.filter(
    (a) => (!type || a.type === type) && FLAG_CHIPS.every((chip) => params.get(chip.param) !== '1' || chip.test(a)),
  );
  const filtering = Boolean(type) || FLAG_CHIPS.some((chip) => params.get(chip.param) === '1');

  const loading = mapQ.loading || areasQ.loading;
  const error = mapQ.error ?? areasQ.error;
  const reportsLine = (
    <p className="campus-reports" aria-live="polite">
      <span className="campus-reports__dot" aria-hidden="true" />
      {recentReports} report{recentReports === 1 ? '' : 's'} in the last 30 min
    </p>
  );

  return (
    <Page title="Campus Explorer" back="/home" flush>
      <div className="campus-pad">
        <Tabs tabs={VIEWS} value={view} onChange={(id) => setParam('view', id === 'list' ? 'list' : null)} label="View" />
        <StartingPointBar />
      </div>

      {loading ? (
        <div className="campus-pad">
          <SkeletonGroup>
            {view === 'map' && <Skeleton height={380} radius={16} />}
          </SkeletonGroup>
          <SkeletonList rows={view === 'map' ? 2 : 6} />
        </div>
      ) : error || !mapQ.data ? (
        <ErrorRetry error={error} onRetry={() => { mapQ.reload(); areasQ.reload(); }} />
      ) : view === 'map' ? (
        <>
          <CampusMapView map={mapQ.data.map} buildings={mapQ.data.buildings} hereId={user?.startingPointId} />
          <div className="campus-pad">
            <Legend />
            {reportsLine}
            <section aria-labelledby="campus-least">
              <div className="campus-section-head">
                <h2 className="campus-heading" id="campus-least">Least busy right now</h2>
                <Button size="sm" variant="ghost" to="/campus?view=list">See all</Button>
              </div>
              <ul>
                {byLevel.slice(0, 3).map((a) => <li key={a.id}><AreaRow area={a} /></li>)}
              </ul>
            </section>
          </div>
        </>
      ) : (
        <>
          <div className="campus-filters" role="group" aria-label="Filters">
            {TYPE_CHIPS.map((chip) => (
              <Chip key={chip.value} selected={type === chip.value} onClick={() => setParam('type', type === chip.value ? null : chip.value)}>
                {chip.label}
              </Chip>
            ))}
            {FLAG_CHIPS.map((chip) => {
              const on = params.get(chip.param) === '1';
              return (
                <Chip key={chip.param} selected={on} onClick={() => setParam(chip.param, on ? null : '1')}>
                  {chip.label}
                </Chip>
              );
            })}
          </div>
          <div className="campus-pad">
            <div className="campus-list-head">
              <p className="campus-count">
                {filtered.length} area{filtered.length === 1 ? '' : 's'}{filtered.length > 1 && ' · least busy first'}
              </p>
              {reportsLine}
            </div>
            {filtered.length === 0 ? (
              <EmptyState
                icon="filter"
                title="No areas match"
                message="Try removing a filter to see more areas."
                action={filtering ? <Button size="sm" variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
              />
            ) : (
              <ul>
                {filtered.map((a) => <li key={a.id}><AreaRow area={a} /></li>)}
              </ul>
            )}
          </div>
        </>
      )}
    </Page>
  );
}
