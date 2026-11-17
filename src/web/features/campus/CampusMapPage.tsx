// /campus — her frame 01 (campus map), 02 (Filters sheet, ?sheet=filters) and 03 (results, ?view=list).
import { Link, useSearchParams } from 'react-router-dom';
import { NOISE_LABELS } from '../../../shared/constants';
import type { AreaSummary, BuildingSummary, CampusMap, MapShape, Noise } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { ErrorRetry } from '../../ui';
import { FiltersSheet } from './FiltersSheet';
import { ResultsView } from './ResultsView';
import { applyFilters, readFilters } from './filters';
import { CrowdPill, LegendSwatches, TabBar, crowdFill, crowdText } from './kit';
import './explorer.css';

type Road = Extract<MapShape, { kind: 'road' }>;

/** Her map is 402 × 448 (the seeded art is drawn for that height; the legend card sits on its lower part). */
const MAP_W = 402;
const MAP_H = 448;
const pct = (value: number, of: number) => `${(value / of) * 100}%`;

function MapArt({ map }: { map: CampusMap }) {
  const roads = map.paths.filter((s): s is Road => s.kind === 'road');
  return (
    <svg className="campusx-map__art" viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="none" aria-hidden="true">
      {map.paths.map((s, i) => s.kind !== 'road' && s.type === 'ellipse'
        && <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={s.kind === 'water' ? '#CFE4EA' : '#DCEBD8'} />)}
      {roads.map((r, i) => <path key={`c${i}`} d={r.d} fill="none" stroke="#E2E6DE" strokeWidth={r.casing} strokeLinecap="round" />)}
      {roads.map((r, i) => <path key={`s${i}`} d={r.d} fill="none" stroke="#FFFFFF" strokeWidth={r.width} strokeLinecap="round" />)}
    </svg>
  );
}

/** Most common noise among an area list's live readings, or null. */
function commonNoise(areas: AreaSummary[]): Noise | null {
  const counts = new Map<Noise, number>();
  for (const a of areas) if (a.crowd.noise) counts.set(a.crowd.noise, (counts.get(a.crowd.noise) ?? 0) + a.crowd.reportCount);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** "Quiet · 6 outlets free · 3 min walk" for a building with an indoor map. */
function buildingFacts(building: BuildingSummary, areas: AreaSummary[]): string {
  const own = areas.filter((a) => a.buildingId === building.id);
  const noise = commonNoise(own);
  const free = own.reduce((sum, a) => sum + (a.outletsFree ?? 0), 0);
  const hasOutlets = own.some((a) => a.outletsFree !== null);
  return [
    noise ? NOISE_LABELS[noise] : own.some((a) => a.quietZone) ? 'Quiet zones' : null,
    hasOutlets ? `${free} outlet${free === 1 ? '' : 's'} free` : null,
    building.walk ? `${building.walk.minutes} min walk` : null,
  ].filter(Boolean).join(' · ');
}

export default function CampusMapPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const mapQ = useLiveQuery(() => api.campus.map(), [user?.startingPointId ?? '']);
  const areasQ = useLiveQuery(() => api.campus.areas(), []);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const withParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    return query ? `/campus?${query}` : '/campus';
  };

  const filters = readFilters(params);
  const areas = areasQ.data?.areas ?? [];
  const buildings = mapQ.data?.buildings ?? [];
  const matches = applyFilters(areas, buildings, filters);

  if (mapQ.error || areasQ.error) {
    return (
      <div className="campusx">
        <ErrorRetry error={mapQ.error ?? areasQ.error} onRetry={() => { mapQ.reload(); areasQ.reload(); }} />
        <TabBar />
      </div>
    );
  }

  if (params.get('view') === 'list') {
    return (
      <ResultsView
        loading={mapQ.loading || areasQ.loading}
        rows={matches}
        filters={filters}
        areas={areas}
        back={withParams({ view: null, sort: null, quieter: null })}
        sortTo={(sort) => withParams({ sort: sort === 'walk' ? null : sort })}
      />
    );
  }

  const search = params.get('q') ?? '';
  const needle = search.trim().toLowerCase();
  const nameMatches = (b: BuildingSummary) => !needle || [b.name, b.shortName].some((t) => t.toLowerCase().includes(needle));
  const indoorBuilding = buildings.find((b) => b.indoor);
  const selected = buildings.find((b) => b.id === params.get('b')) ?? indoorBuilding ?? buildings[0];
  const here = buildings.find((b) => b.id === user?.startingPointId);
  const pin = here?.mapRect.pin;

  const reportCount = areas.reduce((sum, a) => sum + a.crowd.reportCount, 0);
  const newest = areas.reduce<number | null>((min, a) => (a.crowd.newestMinutesAgo === null ? min : Math.min(min ?? Infinity, a.crowd.newestMinutesAgo)), null);
  const reportsLine = newest === null
    ? 'No student reports in the last 30 min'
    : `${reportCount} student report${reportCount === 1 ? '' : 's'} · updated ${newest < 1 ? 'just now' : `${newest} min ago`}`;

  return (
    <div className="campusx">
      <h1 className="visually-hidden">Campus map</h1>
      <div className="campusx-top">
        <div className="campusx-searchrow">
          <label className="campusx-search">
            <svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true">
              <circle cx="7.8" cy="7.8" r="7" fill="none" stroke="#98A2B3" strokeWidth="1.6" />
              <rect x="12" y="10.3" width="6" height="1.8" rx="0.9" fill="#98A2B3" />
            </svg>
            <span className="visually-hidden">Search building or place</span>
            <input
              type="search"
              placeholder="Search building or place"
              value={search}
              onChange={(e) => setParam('q', e.target.value === '' ? null : e.target.value)}
            />
          </label>
          <Link className="campusx-menu" to="/home" aria-label="Menu">
            <span /><span /><span />
          </Link>
        </div>

        <div className="campusx-seg" role="group" aria-label="Map type">
          <span className="campusx-seg__item is-on" aria-current="true">Outdoor</span>
          {indoorBuilding
            ? <Link className="campusx-seg__item" to={`/campus/b/${indoorBuilding.id}`}>Indoor</Link>
            : <span className="campusx-seg__item">Indoor</span>}
        </div>

        <div className="campusx-chips" role="group" aria-label="Filters">
          <button type="button" className="campusx-chip" aria-pressed={filters.type === 'study'} onClick={() => setParam('type', filters.type === 'study' ? 'any' : 'study')}>Study space</button>
          <button type="button" className="campusx-chip" aria-pressed={filters.type === 'canteen'} onClick={() => setParam('type', filters.type === 'canteen' ? 'any' : 'canteen')}>Canteen</button>
          <button type="button" className="campusx-chip" aria-pressed={filters.musts.quiet} onClick={() => setParam('quiet', filters.musts.quiet ? null : '1')}>Quiet</button>
          <Link className="campusx-chip campusx-chip--solid" to={withParams({ sheet: 'filters' })} replace aria-haspopup="dialog">Filters</Link>
        </div>
      </div>

      <div className="campusx-map" style={{ aspectRatio: `${MAP_W} / ${MAP_H}` }}>
        {mapQ.data && <MapArt map={mapQ.data.map} />}
        <ul>
          {buildings.map((b) => {
            const box = b.mapRect;
            const isSelected = params.get('b') === b.id;
            const dimmed = !nameMatches(b);
            return (
              <li key={b.id}>
                <button
                  type="button"
                  className={`campusx-map__building${isSelected ? ' is-selected' : ''}${dimmed ? ' is-dimmed' : ''}`}
                  style={{ left: pct(box.x, MAP_W), top: pct(box.y, MAP_H), width: pct(box.w, MAP_W), height: pct(box.h, MAP_H) }}
                  aria-pressed={selected?.id === b.id}
                  aria-label={`${b.name}: ${crowdText(b.percent)}${b.id === here?.id ? ', your starting point' : ''}`}
                  data-testid={`campus-building-${b.id}`}
                  onClick={() => setParam('b', b.id)}
                >
                  <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="none" aria-hidden="true">
                    <polygon points={box.points.map((p) => p.join(',')).join(' ')} fill={crowdFill(b.percent)} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                  <span className="campusx-map__name">{b.shortName}</span>
                  <span className="campusx-map__level">{crowdText(b.percent)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {pin && here && (
          <p className={`campusx-here campusx-here--${pin.label}`} style={{ left: pct(pin.x, MAP_W), top: pct(pin.y, MAP_H) }}>
            <span className="campusx-here__dot" aria-hidden="true" />
            <span className="campusx-here__text">You are here<span className="visually-hidden"> · starting point: {here.name}</span></span>
          </p>
        )}
        <div className="campusx-legend">
          <h2 className="campusx-legend__title">Crowd level right now</h2>
          <LegendSwatches />
          <p className="campusx-legend__reports" aria-live="polite">{areasQ.loading ? ' ' : reportsLine}</p>
        </div>
      </div>

      <section className="campusx-card campusx-card--grow" aria-label="Selected building">
        <span className="campusx-card__handle" aria-hidden="true" />
        {selected && (
          <>
            <div className="campusx-card__row">
              <h2 className="campusx-card__title">{selected.shortName}</h2>
              <CrowdPill percent={selected.percent} />
            </div>
            {selected.indoor ? (
              <>
                <p className="campusx-card__sub">{buildingFacts(selected, areas)}</p>
                <Link className="campusx-card__go" to={`/campus/b/${selected.id}`} aria-label={`Open ${selected.name} indoor map`}>
                  <span aria-hidden="true">›</span>
                </Link>
              </>
            ) : (
              <p className="campusx-card__sub">Indoor map not available yet</p>
            )}
          </>
        )}
      </section>
      <TabBar />

      {params.get('sheet') === 'filters' && (
        <FiltersSheet
          filters={filters}
          count={matches.length}
          setParam={setParam}
          closeTo={withParams({ sheet: null })}
          showTo={withParams({ sheet: null, view: 'list', quieter: null })}
          resetTo={withParams({ type: 'any', quiet: null, power: null, group: null, walk: null })}
        />
      )}
    </div>
  );
}
