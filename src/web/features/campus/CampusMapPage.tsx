// /campus — campus map (buildings coloured by crowd level) with a list view and filters.
import { useSearchParams } from 'react-router-dom';
import { CROWD_LABELS } from '../../../shared/constants';
import type { AreaSummary, BuildingSummary, CampusMap, MapShape, StartingPoint } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, Chip, EmptyState, ErrorRetry, Page, Skeleton, SkeletonGroup, SkeletonList, Tabs } from '../../ui';
import { AreaRow, Legend, ShapeLink, StartingPointBar, crowdVar } from './parts';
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

type Road = Extract<MapShape, { kind: 'road' }>;

function Shape({ shape }: { shape: Exclude<MapShape, Road> }) {
  if (shape.type === 'ellipse') {
    return <ellipse className={`campus-map__${shape.kind}`} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} />;
  }
  return <rect className="campus-map__ground" x={shape.x} y={shape.y} width={shape.w} height={shape.h} />;
}

/** The prototype's campus map: background art from the seed, one tappable block per building. */
function CampusMapView({ map, buildings, here }: { map: CampusMap; buildings: BuildingSummary[]; here?: StartingPoint }) {
  const [width, height] = map.viewBox;
  const roads = map.paths.filter((s): s is Road => s.kind === 'road');
  // The "you are here" dot only makes sense when the starting point is a building drawn on this map.
  const pin = buildings.find((b) => b.id === here?.id)?.mapRect.pin;
  return (
    <div className="campus-map" style={{ aspectRatio: `${width} / ${height}` }}>
      <svg className="campus-map__art" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {map.paths.map((shape, i) => shape.kind !== 'road' && <Shape key={i} shape={shape} />)}
        {roads.map((road, i) => <path key={i} className="campus-map__road campus-map__road--casing" d={road.d} strokeWidth={road.casing} />)}
        {roads.map((road, i) => <path key={i} className="campus-map__road" d={road.d} strokeWidth={road.width} />)}
      </svg>
      <ul>
        {buildings.map((b) => (
          <li key={b.id}>
            <ShapeLink
              to={`/campus/b/${b.id}`}
              box={b.mapRect}
              points={b.mapRect.points}
              viewBox={map.viewBox}
              className={`campus-map__building${b.hasLive ? '' : ' is-typical'}`}
              style={crowdVar(b.level)}
              label={`${b.name}: ${b.level} ${CROWD_LABELS[b.level]}${b.hasLive ? '' : ', typical for this time'}${b.id === here?.id ? ', your starting point' : ''}`}
              testId={`campus-building-${b.id}`}
            >
              <span className="campus-map__name">{b.shortName}</span>
              <span className="campus-map__level">{b.level} {CROWD_LABELS[b.level]}</span>
            </ShapeLink>
          </li>
        ))}
      </ul>
      {pin && here && (
        <p
          className={`campus-map__here campus-map__here--${pin.label}`}
          style={{ left: `${(pin.x / width) * 100}%`, top: `${(pin.y / height) * 100}%` }}
        >
          <span className="campus-map__dot" aria-hidden="true" />
          <span className="campus-map__here-name"><span className="visually-hidden">Starting point: </span>{here.name}</span>
        </p>
      )}
    </div>
  );
}

export default function CampusMapPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const mapQ = useLiveQuery(() => api.campus.map(), []);
  const areasQ = useLiveQuery(() => api.campus.areas(), []);
  const pointsQ = useLiveQuery(() => api.startingPoints(), []);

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
          <CampusMapView
            map={mapQ.data.map}
            buildings={mapQ.data.buildings}
            here={pointsQ.data?.startingPoints.find((p) => p.id === user?.startingPointId)}
          />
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
