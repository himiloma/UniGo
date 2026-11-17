import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { PlaceSummary, PlacesResponse, PlacesTab } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Button, EmptyState, ErrorRetry, Icon, Page, SearchField, Skeleton, SkeletonGroup, StartingPointSheet, Tabs } from '../../ui';
import { FiltersSheet } from './FiltersSheet';
import { OpenLine, PlacePhoto } from './bits';
import { NO_FILTERS, countFilters, filterParams, readFilters, readTab } from './filters';
import './beyond.css';

/** Shown under the empty, focused search field (Figma "Search Beyond Campus"). */
const SUGGESTIONS = ['Coffee', 'Ramen', 'Library', 'Po Kee'];

const TABS: { id: PlacesTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'food', label: 'Food & drink' },
  { id: 'study', label: 'Study spots' },
];

function PlaceCard({ place }: { place: PlaceSummary }) {
  return (
    <li className="beyond-card">
      <PlacePhoto src={place.photo} className="beyond-card__photo" />
      <div className="beyond-card__body">
        {/* The name link is stretched over the whole card; the offer link sits above it. */}
        <Link className="beyond-card__name" to={`/beyond/places/${place.id}`}>{place.name}</Link>
        <p className="beyond-card__category">{place.category}</p>
        <p className="beyond-card__facts">
          <span className="beyond-card__price">{place.priceBand.label}</span>
          <span>{place.walk.label}</span>
        </p>
        <p className="beyond-card__hours">
          <OpenLine open={place.open} />
        </p>
        <p className="beyond-card__hours">{place.hoursText}</p>
        {place.offer && (
          <Link className="beyond-card__offer" to={`/offers/${place.offer.id}`} aria-label={`Student offer: ${place.offer.chipLabel}`}>
            <span className="beyond-card__offer-text">
              <span className="beyond-card__offer-kicker">Student offer</span>
              {place.offer.chipLabel}
            </span>
            <Icon name="chevron" size={18} />
          </Link>
        )}
      </div>
    </li>
  );
}

function ListSkeleton() {
  return (
    <SkeletonGroup label="Loading places">
      {[0, 1, 2, 3].map((i) => (
        <div className="beyond-card beyond-card--skeleton" key={i}>
          <Skeleton width={100} height={110} radius={12} />
          <div className="beyond-card__body">
            <Skeleton width="70%" height={20} />
            <Skeleton width="55%" height={14} />
            <Skeleton width="80%" height={14} />
            <Skeleton width="45%" height={12} />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

export default function BeyondPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = readTab(params);
  const filters = readFilters(params);
  const query = params.get('q') ?? '';
  const applied = countFilters(filters);

  const [text, setText] = useState(query);
  const [searching, setSearching] = useState(false);
  const suggesting = searching && text === '';
  const [sheet, setSheet] = useState<'start' | 'filters' | null>(null);

  const update = (changes: Record<string, string | undefined>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  // Live results: the query follows typing after a short pause.
  useEffect(() => {
    const next = text.trim();
    if (next === query) return;
    const timer = setTimeout(() => update({ q: next || undefined }), 250);
    return () => clearTimeout(timer);
  });

  const q = useLiveQuery(
    () => api.beyond.places({ tab, q: query, ...filters }),
    [tab, query, filters.maxWalk, filters.budget, filters.offer, filters.wifi, filters.power, user?.startingPointId],
  );
  // Keep the previous results on screen (dimmed) while the next ones load, so typing does not flash a skeleton.
  const shown = useRef<PlacesResponse | undefined>(undefined);
  if (q.data) shown.current = q.data;
  const data = q.data ?? (q.error ? undefined : shown.current);

  const clearAll = () => {
    setText('');
    update({ q: undefined, ...filterParams(NO_FILTERS) });
  };

  return (
    <Page title="Beyond Campus" back="/home">
      <button type="button" className="beyond-start" onClick={() => setSheet('start')} aria-haspopup="dialog">
        <Icon name="pin" size={22} className="beyond-start__pin" />
        <span className="beyond-start__text">
          <span className="visually-hidden">Starting point: </span>
          {data ? data.startingPoint.name : <Skeleton width={140} height={16} />}
        </span>
        <span className="beyond-start__change">Change</span>
        <Icon name="chevron" size={20} />
      </button>

      <div
        className="beyond-searchbox"
        onFocus={(e) => e.target instanceof HTMLInputElement && setSearching(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setSearching(false)}
      >
        <SearchField label="Search places or categories" value={text} onChange={setText} />
        {suggesting && (
          <section className="beyond-suggest" aria-labelledby="beyond-suggest-title">
            <h2 className="beyond-suggest__title" id="beyond-suggest-title">Try a search</h2>
            <ul>
              {SUGGESTIONS.map((term) => (
                <li key={term}>
                  {/* mousedown is cancelled so the field keeps focus (Safari does not focus a tapped button). */}
                  <button
                    type="button"
                    className="beyond-suggest__item"
                    aria-label={`Search for ${term}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setText(term);
                      update({ q: term });
                    }}
                  >
                    <Icon name="search" size={20} />
                    {term}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="beyond-bar" hidden={suggesting}>
        <Tabs tabs={TABS} value={tab} onChange={(id) => update({ tab: id === 'all' ? undefined : id })} label="Place type" />
        <button
          type="button"
          className={`beyond-bar__filters${applied ? ' is-active' : ''}`}
          onClick={() => setSheet('filters')}
          aria-haspopup="dialog"
          aria-label={applied ? `Filters, ${applied} applied` : 'Filters'}
        >
          <Icon name="filter" size={20} className="beyond-bar__filters-icon" />
          <span className="beyond-bar__filters-label">Filters</span>
          {applied > 0 && <span className="beyond-bar__count">{applied}</span>}
        </button>
      </div>

      {suggesting ? null : !data && q.error ? (
        <ErrorRetry error={q.error} onRetry={q.reload} />
      ) : !data ? (
        <ListSkeleton />
      ) : (
        <div className={q.loading ? 'beyond-results is-stale' : 'beyond-results'} aria-busy={q.loading}>
          <p className="beyond-results__meta" role="status">
            <span>
              <strong>{data.places.length}</strong> {data.places.length === 1 ? 'place' : 'places'}
            </span>
            <span>Nearest first</span>
          </p>
          {data.places.length === 0 ? (
            <EmptyState
              title="No places match"
              message={
                query
                  ? `Nothing found for “${query}”${applied ? ' with these filters' : ''}. Try a place name, a cuisine or a category.`
                  : 'Try removing a filter or choosing a longer walk.'
              }
              action={
                (query || applied > 0) && (
                  <Button size="sm" variant="secondary" onClick={clearAll}>
                    {query && applied ? 'Reset search and filters' : query ? 'Reset search' : 'Clear filters'}
                  </Button>
                )
              }
            />
          ) : (
            <ul className="beyond-list">
              {data.places.map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
            </ul>
          )}
        </div>
      )}

      {sheet === 'start' && <StartingPointSheet onClose={() => setSheet(null)} />}
      {sheet === 'filters' && (
        <FiltersSheet
          value={filters}
          onClose={() => setSheet(null)}
          onApply={(next) => {
            update(filterParams(next));
            setSheet(null);
          }}
        />
      )}
    </Page>
  );
}
