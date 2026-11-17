// /campus — campus map (buildings coloured by crowd level) with a list view and filters.
import { useSearchParams } from 'react-router-dom';
import type { AreaSummary } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, Chip, EmptyState, ErrorRetry, Page, SearchField, Skeleton, SkeletonGroup, SkeletonList, Tabs } from '../../ui';
import { CampusMapView } from './CampusMap';
import { AreaRow, Legend, StartingPointBar } from './parts';
import './campus.css';

type View = 'map' | 'list';
/** How many matching areas the map view lists under the map before "See all". */
const MAP_RESULTS = 5;
const VIEWS: { id: View; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'list', label: 'List' },
];

// Quick filter chips, shared by the map and the list (state in the URL). `type` chips exclude each other; the attribute chips combine.
const TYPE_CHIPS = [
  { value: 'study', label: 'Study' },
  { value: 'canteen', label: 'Canteen' },
] as const;
const FLAG_CHIPS = [
  { param: 'quiet', label: 'Quiet zone', test: (a: AreaSummary) => a.quietZone },
  { param: 'power', label: 'Power outlets', test: (a: AreaSummary) => a.powerOutlets },
  { param: 'group', label: 'Group tables', test: (a: AreaSummary) => a.groupTables },
] as const;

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
  const clearFilters = () => setParams(view === 'list' ? { view: 'list' } : {}, { replace: true });
  const search = params.get('q') ?? '';
  const needle = search.trim().toLowerCase();

  const areas = areasQ.data?.areas ?? [];
  const recentReports = areas.reduce((sum, a) => sum + a.crowd.reportCount, 0);
  const byLevel = [...areas].sort((a, b) => a.crowd.level - b.crowd.level); // stable: catalogue order within a level
  // Search matches an area by its own name or by its building's name.
  const matchesSearch = (a: AreaSummary) =>
    !needle || [a.name, a.buildingName, a.buildingShortName].some((text) => text.toLowerCase().includes(needle));
  const filtered = byLevel.filter(
    (a) => (!type || a.type === type) && FLAG_CHIPS.every((chip) => params.get(chip.param) !== '1' || chip.test(a)) && matchesSearch(a),
  );
  const filtering = Boolean(needle) || Boolean(type) || FLAG_CHIPS.some((chip) => params.get(chip.param) === '1');
  // On the map, a building stays normal while it has at least one matching area (or its own name matches).
  const matchIds = filtering ? new Set(filtered.map((a) => a.buildingId)) : null;
  const listParams = new URLSearchParams(params);
  listParams.set('view', 'list');
  const noMatch = (
    <EmptyState
      icon="filter"
      title="No areas match"
      message="Try another search or remove a filter to see more areas."
      action={filtering ? <Button size="sm" variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
    />
  );
  const filters = (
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
  );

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
        <div className="campus-search">
          <SearchField label="Search building or place" value={search} onChange={(value) => setParam('q', value === '' ? null : value)} />
        </div>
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
          {filters}
          <CampusMapView
            map={mapQ.data.map}
            buildings={mapQ.data.buildings}
            hereId={user?.startingPointId ?? undefined}
            matchIds={matchIds}
          />
          <div className="campus-pad">
            <Legend />
            {reportsLine}
            {filtering ? (
              <section aria-labelledby="campus-matches">
                <div className="campus-section-head">
                  <h2 className="campus-heading" id="campus-matches">
                    {filtered.length} matching area{filtered.length === 1 ? '' : 's'}
                  </h2>
                  {filtered.length > MAP_RESULTS && <Button size="sm" variant="ghost" to={`/campus?${listParams}`}>See all</Button>}
                </div>
                {filtered.length === 0 ? noMatch : (
                  <ul>
                    {filtered.slice(0, MAP_RESULTS).map((a) => <li key={a.id}><AreaRow area={a} /></li>)}
                  </ul>
                )}
              </section>
            ) : (
              <section aria-labelledby="campus-least">
                <div className="campus-section-head">
                  <h2 className="campus-heading" id="campus-least">Least busy right now</h2>
                  <Button size="sm" variant="ghost" to="/campus?view=list">See all</Button>
                </div>
                <ul>
                  {byLevel.slice(0, 3).map((a) => <li key={a.id}><AreaRow area={a} /></li>)}
                </ul>
              </section>
            )}
          </div>
        </>
      ) : (
        <>
          {filters}
          <div className="campus-pad">
            <div className="campus-list-head">
              <p className="campus-count">
                {filtered.length} area{filtered.length === 1 ? '' : 's'}{filtered.length > 1 && ' · least busy first'}
              </p>
              {reportsLine}
            </div>
            {filtered.length === 0 ? noMatch : (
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
