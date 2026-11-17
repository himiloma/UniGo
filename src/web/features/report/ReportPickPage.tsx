// /report — "Report Conditions": the campus map picture with pins and a bottom sheet (prototype P2-1).
// Only Chi Wah Learning Commons can be reported from here: its pin, the row in the sheet and the search
// result all open its floor plan (/report/b/chi-wah). The other labels belong to the picture.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { POINTS_PER_REPORT } from '../../../shared/constants';
import { walkEstimate } from '../../../shared/geo';
import type { CrowdLevel } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { OCCUPANCY, RowChevron, VotePage } from './kit';
import './report.css';

const REPORTABLE_ID = 'chi-wah';
const LIBRARY_ID = 'main-library';
const LEVELS: CrowdLevel[] = [1, 2, 3, 4, 5];

const crowdColor = (level: CrowdLevel) => ({ '--dot': `var(--vr-crowd-${level})` }) as React.CSSProperties;
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

async function loadPick() {
  const [map, points] = await Promise.all([api.campus.map(), api.startingPoints()]);
  const from = points.startingPoints.find((p) => p.id === points.currentId) ?? null;
  const target = map.buildings.find((b) => b.id === REPORTABLE_ID) ?? null;
  const library = map.buildings.find((b) => b.id === LIBRARY_ID) ?? null;
  // Distance from the user's starting point, and whether no other building is closer.
  const metres = from && target ? walkEstimate(from, target).metres : null;
  const nearest = from !== null && target !== null && map.buildings.every((b) => walkEstimate(from, b).metres >= (metres ?? 0));
  return { target, library, metres, nearest };
}

export default function ReportPickPage() {
  const q = useLiveQuery(loadPick, []);
  const [search, setSearch] = useState('');

  if (q.loading) {
    return (
      <VotePage title="Report Conditions" back="/home">
        <div className="report-state">
          <SkeletonGroup>
            <Skeleton height={420} radius={16} />
            <Skeleton width={220} height={24} />
            <Skeleton height={64} radius={12} />
          </SkeletonGroup>
        </div>
      </VotePage>
    );
  }
  if (q.error || !q.data) {
    return (
      <VotePage title="Report Conditions" back="/home">
        <div className="report-state"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
      </VotePage>
    );
  }

  const { target, library, metres, nearest } = q.data;
  const to = `/report/b/${REPORTABLE_ID}`;
  const term = search.trim().toLowerCase();
  const match = target !== null && term !== '' && target.name.toLowerCase().includes(term);

  return (
    <VotePage title="Report Conditions" back="/home" className="report-pick">
      <div className="report-pick__stage">
        <div className="report-pick__map">
          <img className="report-pick__img" src="/assets/report/campus-map.jpg" alt="Map of the HKU Main Campus" width={375} height={440} draggable={false} />
          {library && (
            <span className="report-pin report-pin--plain" style={{ left: '8%', top: '41.14%', ...crowdColor(library.level) }}>
              <span className="report-pin__dot" aria-hidden="true" />
              <span className="visually-hidden">{library.name}, {OCCUPANCY[library.level].toLowerCase()}. Not reportable here.</span>
              <span aria-hidden="true">Main Library</span>
            </span>
          )}
          {target && (
            <Link
              className="report-pin report-pin--link"
              style={{ left: '50%', top: '53.64%', ...crowdColor(target.level) }}
              to={to}
              aria-label={`${target.name}: ${OCCUPANCY[target.level].toLowerCase()}`}
              data-testid="report-pin-chi-wah"
            >
              <span className="report-pin__dot" aria-hidden="true" />
              {target.name}
            </Link>
          )}
        </div>
        <div className="report-pick__fade" aria-hidden="true" />

        <div className="report-search">
          <label className="report-search__field">
            <img src="/assets/report/icon-search.svg" alt="" width={18} height={18} />
            <span className="visually-hidden">Search buildings on campus</span>
            <input
              className="report-search__input"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search buildings on campus"
              autoComplete="off"
              enterKeyHint="search"
            />
          </label>
          {term !== '' && (
            <div className="report-search__results">
              {match && target ? (
                <Link className="report-search__result" to={to}>
                  <span className="report-search__name">{target.name}</span>
                  <span className="report-search__sub">{OCCUPANCY[target.level]}</span>
                </Link>
              ) : (
                <p className="report-search__none">No building to report matches “{search.trim()}”.</p>
              )}
            </div>
          )}
          <p className="visually-hidden" role="status">{term === '' ? '' : match ? '1 building found' : 'No building found'}</p>
        </div>
      </div>

      <section className="report-sheet" aria-labelledby="report-sheet-title">
        <span className="report-sheet__handle" aria-hidden="true" />
        <div className="report-sheet__copy">
          <h2 className="report-sheet__title" id="report-sheet-title">Tap a building to report</h2>
          <p className="report-sheet__sub">Pin colours show how busy each building is right now.</p>
        </div>
        <div className="report-scale">
          <span>Empty</span>
          {LEVELS.map((level) => (
            <span key={level} className="report-scale__bar" style={crowdColor(level)} aria-hidden="true" />
          ))}
          <span>Very busy</span>
        </div>
        {target && (
          <Link className="report-nearby" to={to}>
            <span className="report-nearby__avatar" aria-hidden="true">{initials(target.name)}</span>
            <span className="report-nearby__text">
              <span className="report-nearby__name">{target.name}</span>
              <span className="report-nearby__sub">
                {nearest ? 'Nearest to you · ' : ''}{OCCUPANCY[target.level]}
              </span>
            </span>
            {metres !== null && <span className="report-nearby__dist">{metres.toLocaleString('en-US')} m</span>}
            <RowChevron />
          </Link>
        )}
        <p className="report-earnpill">
          <span className="report-earnpill__dot" aria-hidden="true" />
          Earn +{POINTS_PER_REPORT} points for every accepted report
        </p>
      </section>
    </VotePage>
  );
}
