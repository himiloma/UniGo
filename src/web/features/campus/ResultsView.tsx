// Her frame 03: the list of matching places (/campus?view=list). A card opens the walking route to that place.
import { Link } from 'react-router-dom';
import type { AreaSummary } from '../../../shared/types';
import { describeFilters, type Filters, type Sort } from './filters';
import { Header, crowdFill, crowdText } from './kit';

const SORTS: { id: Sort; label: string }[] = [
  { id: 'walk', label: 'Sort: walk' },
  { id: 'quiet', label: 'Quietest' },
  { id: 'outlets', label: 'Outlets' },
];

export function ResultsView({ loading, rows, filters, areas, back, sortTo }: {
  loading: boolean;
  rows: { area: AreaSummary; walk: number }[];
  filters: Filters;
  areas: AreaSummary[];
  back: string;
  sortTo: (sort: Sort) => string;
}) {
  const n = rows.length;
  return (
    <div className="campusx">
      <Header title={loading ? 'Places' : `${n} place${n === 1 ? '' : 's'} match${n === 1 ? 'es' : ''}`} back={back} backLabel="Back to campus map" />
      <main className="campusx-results">
        <p className="campusx-results__filters">{describeFilters(filters, areas)}</p>
        <div className="campusx-results__sorts" role="group" aria-label="Sort">
          {SORTS.map((s) => (
            <Link key={s.id} className="campusx-chip campusx-chip--sm" to={sortTo(s.id)} replace aria-current={filters.sort === s.id ? 'true' : undefined}>
              {s.label}
            </Link>
          ))}
        </div>
        {!loading && (
          <>
            {n === 0 ? (
              <p className="campusx-results__none">No places match these filters. Go back and loosen a filter.</p>
            ) : (
              <ul className="campusx-results__list">
                {rows.map(({ area, walk }, i) => (
                  <li key={area.id}>
                    <Link className={`campusx-place${i === 0 ? ' is-best' : ''}`} to={`/campus/area/${area.id}/route`} data-testid={`campus-place-${area.id}`}>
                      <span className="campusx-place__name">{area.floorLabel} {area.name}</span>
                      <span className="campusx-place__building">{area.buildingName}</span>
                      <span className="campusx-place__crowd">
                        <span className="campusx-place__dot" style={{ background: crowdFill(area.crowd.percent) }} aria-hidden="true" />
                        {crowdText(area.crowd.percent)}
                      </span>
                      <span className="campusx-place__facts">{walk} min walk · {area.powerOutlets ? 'outlets ✓' : 'no outlets'}</span>
                      <span className="campusx-place__go" aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="campusx-results__count">Showing {n} of {n}</p>
          </>
        )}
      </main>
    </div>
  );
}
