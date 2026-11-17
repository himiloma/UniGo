import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Screen, TopBar, useBack } from './bits';
import {
  PRICE_OPTIONS, TYPE_OPTIONS, WALK_OPTIONS, countFilters, listKey, listQuery, listSearch, readFilters, readTab, type PlaceFilters,
} from './params';
import './beyond-explore.css';

interface Option<T> {
  id: T;
  label: string;
  width: number;
}

/** One single-choice row: "Any" plus the options, as radio buttons drawn as chips. */
function Choice<T extends string | number>({ name, value, options, onChange }: { name: string; value: T | undefined; options: Option<T>[]; onChange: (next: T | undefined) => void }) {
  return (
    <div className="beyond-flt__chips">
      <label className="beyond-flt__chip" style={{ width: 52 }}>
        <input type="radio" name={name} value="" checked={value === undefined} onChange={() => onChange(undefined)} />
        Any
      </label>
      {options.map((o) => (
        <label key={o.id} className="beyond-flt__chip" style={{ width: o.width }}>
          <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Filters (Figma "Beyond Campus / Filters"). The choices live in this page's URL; "Show results" carries them to Explore. */
export default function FiltersPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const back = useBack('/beyond');
  const tab = readTab(params);
  // The controls answer at once from local state; the URL follows (router updates are deferred) and,
  // when it changes from outside (Back, a paired device), the controls follow it.
  const urlKey = listKey(tab, readFilters(params));
  const [filters, setFilters] = useState(() => readFilters(params));
  useEffect(() => setFilters(readFilters(new URLSearchParams(urlKey))), [urlKey]);
  const apply = (next: PlaceFilters) => {
    setFilters(next);
    setParams(listSearch(tab, next).slice(1), { replace: true });
  };
  const set = (patch: Partial<PlaceFilters>) => apply({ ...filters, ...patch });
  const q = useLiveQuery(() => api.beyond.places(listQuery(tab, filters)), [listKey(tab, filters), user?.startingPointId]);
  const count = q.data?.places.length;

  return (
    <Screen
      footerLine
      footer={
        <Link className="beyond-pg__cta" to={`/beyond${listSearch(tab, filters)}`} replace aria-busy={q.loading}>
          {count === undefined ? 'Show results' : `Show results · ${count}`}
        </Link>
      }
      className="beyond-flt"
    >
      <TopBar onBack={back} />
      <div className="beyond-flt__head">
        <h1 className="beyond-flt__title">Filters</h1>
        <button type="button" className="beyond-flt__clear" disabled={countFilters(filters) === 0} onClick={() => apply({ offer: false, wifi: false })}>
          Clear all
        </button>
      </div>
      <main className="beyond-pg__main">
        <fieldset className="beyond-flt__group">
          <legend className="beyond-flt__legend">Place type</legend>
          <Choice name="type" value={filters.type} options={TYPE_OPTIONS} onChange={(type) => set({ type })} />
        </fieldset>
        <fieldset className="beyond-flt__group">
          <legend className="beyond-flt__legend">Budget per person</legend>
          <Choice name="price" value={filters.price} options={PRICE_OPTIONS} onChange={(price) => set({ price })} />
        </fieldset>
        <fieldset className="beyond-flt__group">
          <legend className="beyond-flt__legend">Walking time</legend>
          <p className="beyond-flt__hint">From your selected station exit or location</p>
          <Choice name="maxWalk" value={filters.maxWalk} options={WALK_OPTIONS} onChange={(maxWalk) => set({ maxWalk })} />
        </fieldset>
        <fieldset className="beyond-flt__group beyond-flt__group--last">
          <legend className="beyond-flt__legend">Offers &amp; amenities</legend>
          <div className="beyond-flt__checks">
            <label className="beyond-flt__check">
              Has an HKU offer
              <input type="checkbox" name="offer" checked={filters.offer} onChange={(e) => set({ offer: e.target.checked })} />
            </label>
            <label className="beyond-flt__check">
              Wi-Fi available
              <input type="checkbox" name="wifi" checked={filters.wifi} onChange={(e) => set({ wifi: e.target.checked })} />
            </label>
          </div>
        </fieldset>
      </main>
    </Screen>
  );
}
