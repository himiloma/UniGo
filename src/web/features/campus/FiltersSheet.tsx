// Her frame 02: the Filters bottom sheet over the campus map. Every control writes to the URL of /campus.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MUST_HAVES, TYPE_OPTIONS, WALK_MAX, WALK_MIN, type Filters } from './filters';

/** The checkbox answers at once; the URL (the real state) follows a moment later and stays the authority. */
function SwitchInput({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  const [on, setOn] = useState(checked);
  useEffect(() => setOn(checked), [checked]);
  return <input type="checkbox" role="switch" checked={on} onChange={(e) => { setOn(e.target.checked); onChange(e.target.checked); }} />;
}

export function FiltersSheet({ filters, count, setParam, closeTo, showTo, resetTo }: {
  filters: Filters;
  /** Places matching the current filters (live). */
  count: number;
  setParam: (key: string, value: string | null) => void;
  closeTo: string;
  showTo: string;
  resetTo: string;
}) {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') navigate(closeTo, { replace: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeTo, navigate]);

  const fill = ((filters.walk - WALK_MIN) / (WALK_MAX - WALK_MIN)) * 100;
  return (
    <div className="campusx-sheet">
      <Link className="campusx-sheet__backdrop" to={closeTo} replace aria-label="Close filters" />
      <div className="campusx-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="campusx-filters-title">
        <span className="campusx-card__handle" aria-hidden="true" />
        <div className="campusx-sheet__head">
          <h2 id="campusx-filters-title">Filters</h2>
          <Link className="campusx-sheet__reset" to={resetTo} replace>Reset</Link>
        </div>

        <h3 className="campusx-sheet__label">Type of space</h3>
        <div className="campusx-sheet__types" role="group" aria-label="Type of space">
          {TYPE_OPTIONS.map((t) => (
            <button
              key={t.value}
              type="button"
              className="campusx-chip campusx-chip--lg"
              aria-pressed={filters.type === t.value}
              onClick={() => setParam('type', filters.type === t.value ? 'any' : t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <h3 className="campusx-sheet__label campusx-sheet__label--must">Must have</h3>
        <ul className="campusx-sheet__musts">
          {MUST_HAVES.map((m) => (
            <li key={m.param}>
              <label className="campusx-switch">
                <span>{m.label}</span>
                <SwitchInput checked={filters.musts[m.param]} onChange={(on) => setParam(m.param, on ? '1' : null)} />
                <span className="campusx-switch__track" aria-hidden="true" />
              </label>
            </li>
          ))}
        </ul>

        <div className="campusx-walk">
          <label className="campusx-sheet__label" htmlFor="campusx-walk">Max walking time</label>
          <output className="campusx-walk__value" htmlFor="campusx-walk">{filters.walk} min</output>
          <input
            id="campusx-walk"
            type="range"
            min={WALK_MIN}
            max={WALK_MAX}
            step={1}
            value={filters.walk}
            style={{ '--fill': `${fill}%` } as React.CSSProperties}
            onChange={(e) => setParam('walk', Number(e.target.value) === WALK_MAX ? null : e.target.value)}
          />
          <span className="campusx-walk__end">{WALK_MIN} min</span>
          <span className="campusx-walk__end campusx-walk__end--max">{WALK_MAX} min</span>
        </div>

        <Link className="campusx-button campusx-button--54" to={showTo}>Show {count} place{count === 1 ? '' : 's'}</Link>
      </div>
    </div>
  );
}
