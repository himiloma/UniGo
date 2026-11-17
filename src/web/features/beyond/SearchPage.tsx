import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PlacesResponse } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { ErrorRetry } from '../../ui';
import { ListSkeleton } from './BeyondPage';
import { PlaceCard, Screen, useBack } from './bits';
import './beyond-explore.css';

const SUGGESTIONS = ['Coffee', 'Ramen', 'Library', 'Po Kee'];

function Results({ query }: { query: string }) {
  const { user } = useSession();
  const q = useLiveQuery(() => api.beyond.places({ q: query }), [query, user?.startingPointId]);
  const shown = useRef<PlacesResponse | undefined>(undefined);
  if (q.data) shown.current = q.data;
  const data = q.data ?? (q.error ? undefined : shown.current);

  if (!data && q.error) return <div className="beyond-pg__status"><ErrorRetry error={q.error} onRetry={q.reload} /></div>;
  if (!data) return <ListSkeleton />;
  return (
    <div className="beyond-find__results" aria-busy={q.loading}>
      <p className="beyond-explore__meta" role="status">
        <span className="beyond-explore__count">{data.places.length}</span>
        <span className="beyond-explore__unit">{data.places.length === 1 ? 'place' : 'places'}</span>
      </p>
      {data.places.length === 0 ? (
        <div className="beyond-pg__empty">
          <p className="beyond-pg__empty-title">No places match “{query}”</p>
          <p className="beyond-pg__empty-text">Try a place name, a cuisine or a category.</p>
        </div>
      ) : (
        <ul>
          {data.places.map((place) => (
            <PlaceCard key={place.id} place={place} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** Search (Figma "Beyond Campus / Search"): suggestions while the field is empty, live results once it is not. */
export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const back = useBack('/beyond');
  const query = (params.get('q') ?? '').trim();
  const [text, setText] = useState(query);
  const input = useRef<HTMLInputElement>(null);

  const commit = (next: string) => setParams(next ? { q: next } : {}, { replace: true });
  // The results follow typing after a short pause.
  useEffect(() => {
    const next = text.trim();
    if (next === query) return;
    const timer = setTimeout(() => commit(next), 250);
    return () => clearTimeout(timer);
  });

  return (
    <Screen>
      <header className="beyond-find__top">
        <button type="button" className="beyond-find__back" onClick={back} aria-label="Back">
          <img src="/assets/beyond/back-search.svg" alt="" width={46} height={46} />
        </button>
        <h1 className="beyond-find__title">Search Beyond Campus</h1>
      </header>
      <form className="beyond-find__field" role="search" onSubmit={(e) => { e.preventDefault(); commit(text.trim()); input.current?.blur(); }}>
        <input
          ref={input}
          className="beyond-find__input"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoFocus
          name="q"
          aria-label="Search places or categories"
          placeholder="Search places or categories"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="button" className="beyond-find__clear" aria-label="Clear search" onClick={() => { setText(''); commit(''); input.current?.focus(); }}>
          <span aria-hidden="true">×</span>
        </button>
      </form>
      <main className="beyond-pg__main">
        {query === '' ? (
          <section aria-labelledby="beyond-find-try">
            <h2 className="beyond-find__heading" id="beyond-find-try">Try a search</h2>
            <ul className="beyond-find__terms">
              {SUGGESTIONS.map((term) => (
                <li key={term}>
                  <button type="button" className="beyond-find__term" aria-label={`Search for ${term}`} onClick={() => { setText(term); commit(term); }}>
                    {term}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Results query={query} />
        )}
      </main>
    </Screen>
  );
}
