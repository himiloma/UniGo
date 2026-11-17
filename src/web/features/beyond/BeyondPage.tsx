import { useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { PlacesResponse, PlacesTab } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { PlaceCard, Screen, startLabel } from './bits';
import { countFilters, listKey, listQuery, listSearch, readFilters, readTab } from './params';
import './beyond-explore.css';

const TABS: { id: PlacesTab; label: string; width: number }[] = [
  { id: 'all', label: 'All', width: 44 },
  { id: 'food', label: 'Food & drink', width: 111 },
  { id: 'study', label: 'Study spots', width: 107 },
];

export function ListSkeleton() {
  return (
    <SkeletonGroup label="Loading places">
      <div className="beyond-pg__status">
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ display: 'flex', gap: 14, marginBottom: 28 }}>
            <Skeleton width={99} height={109} radius={10} />
            <div style={{ flex: 1, display: 'grid', gap: 8, alignContent: 'start' }}>
              <Skeleton width="70%" height={20} />
              <Skeleton width="55%" height={14} />
              <Skeleton width="80%" height={14} />
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}

/** Explore (Figma "Beyond Campus / Explore"). */
export default function BeyondPage() {
  const { user } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = readTab(params);
  const filters = readFilters(params);
  const applied = countFilters(filters);

  const q = useLiveQuery(() => api.beyond.places(listQuery(tab, filters)), [listKey(tab, filters), user?.startingPointId]);
  // Keep the previous list on screen (dimmed) while the next one loads.
  const shown = useRef<PlacesResponse | undefined>(undefined);
  if (q.data) shown.current = q.data;
  const data = q.data ?? (q.error ? undefined : shown.current);

  const tabsRef = useRef<HTMLDivElement>(null);
  const selectTab = (id: PlacesTab) => setParams(listSearch(id, filters).slice(1), { replace: true });
  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const index = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(index + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!;
    selectTab(next.id);
    tabsRef.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <Screen>
      <header className="beyond-explore__top">
        <button type="button" className="beyond-explore__back" onClick={() => navigate('/home')} aria-label="Back">
          <img src="/assets/beyond/back-home.svg" alt="" width={44} height={45} />
        </button>
        <h1 className="beyond-explore__title">Beyond Campus</h1>
      </header>

      <Link className="beyond-explore__location" to="/beyond/location">
        <img className="beyond-explore__location-pin" src="/assets/beyond/pin.svg" alt="" />
        <span className="beyond-explore__location-text">
          <span className="visually-hidden">Starting point: </span>
          {data ? startLabel(data.startingPoint) : ''}
        </span>
        <img className="beyond-explore__location-fwd" src="/assets/beyond/fwd-dark.svg" alt="" />
      </Link>

      <Link className="beyond-explore__search" to="/beyond/search">
        <img className="beyond-explore__search-icon" src="/assets/beyond/search.svg" alt="" />
        <span className="beyond-explore__search-text">Search places or categories</span>
      </Link>

      <div className="beyond-explore__bar">
        <div role="tablist" aria-label="Place type" ref={tabsRef} onKeyDown={onTabKey} style={{ display: 'flex' }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-tab={t.id}
              className="beyond-explore__tab"
              style={{ width: t.width }}
              aria-selected={t.id === tab}
              tabIndex={t.id === tab ? 0 : -1}
              onClick={() => selectTab(t.id)}
            >
              <span className="beyond-explore__tab-label">{t.label}</span>
            </button>
          ))}
        </div>
        <Link
          className="beyond-explore__filters"
          to={`/beyond/filters${listSearch(tab, filters)}`}
          aria-label={applied ? `Filters, ${applied} applied` : 'Filters'}
        >
          Filters
        </Link>
      </div>

      <main className="beyond-pg__main">
        {!data && q.error ? (
          <div className="beyond-pg__status"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
        ) : !data ? (
          <ListSkeleton />
        ) : (
          <div className={q.loading ? 'beyond-explore__results is-stale' : 'beyond-explore__results'} aria-busy={q.loading}>
            <p className="beyond-explore__meta" role="status">
              <span className="beyond-explore__count">{data.places.length}</span>
              <span className="beyond-explore__unit">{data.places.length === 1 ? 'place' : 'places'}</span>
              <span className="beyond-explore__sort">Nearest first</span>
            </p>
            {data.places.length === 0 ? (
              <div className="beyond-pg__empty">
                <p className="beyond-pg__empty-title">No places match</p>
                <p className="beyond-pg__empty-text">
                  {applied ? 'Try removing a filter or choosing a longer walk.' : 'There are no places in this category yet.'}
                </p>
              </div>
            ) : (
              <ul>
                {data.places.map((place) => (
                  <PlaceCard key={place.id} place={place} />
                ))}
              </ul>
            )}
          </div>
        )}
      </main>
    </Screen>
  );
}
