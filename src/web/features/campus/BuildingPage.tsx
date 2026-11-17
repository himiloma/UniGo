// /campus/b/:buildingId — her frame 06: the indoor block plan of a building, floor chips, the selected zone's card.
// Only a building with an indoor map (Chi Wah Learning Commons) has this screen; any other id goes back to the map.
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import type { FloorDetail, Rect } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { ErrorRetry } from '../../ui';
import { CrowdPill, Header, isNotFound, LegendSwatches, TabBar, crowdFill, crowdText } from './kit';
import './explorer.css';

/** Her frame opens on 2/F; her fourth chip has no data behind it and stays disabled. */
const DEFAULT_FLOOR_LABEL = '2/F';
const EXTRA_FLOOR_CHIPS = ['4/F'];

/** The zones' box inside her 354 × 480 plan card. */
const CARD_W = 354;
const INNER = { x: 12, y: 16, w: 330, h: 368 };
const GAP = 8;

/** Scale the floor's rectangles into the plan card; bounding boxes that overlap (1/F outlines) are trimmed apart. */
function layout(floor: FloorDetail): Map<string, Rect> {
  const items = [...floor.areas.map((a) => ({ id: a.id, rect: a.rect })), ...floor.fixtures.map((f) => ({ id: f.id, rect: f.rect }))];
  if (items.length === 0) return new Map();
  const minX = Math.min(...items.map((i) => i.rect.x));
  const minY = Math.min(...items.map((i) => i.rect.y));
  const sx = INNER.w / (Math.max(...items.map((i) => i.rect.x + i.rect.w)) - minX);
  const sy = INNER.h / (Math.max(...items.map((i) => i.rect.y + i.rect.h)) - minY);
  const boxes = items.map((i) => ({
    id: i.id,
    x: INNER.x + (i.rect.x - minX) * sx,
    y: INNER.y + (i.rect.y - minY) * sy,
    w: i.rect.w * sx,
    h: i.rect.h * sy,
  }));
  for (const a of boxes) {
    for (const b of boxes) {
      if (a === b) continue;
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (overlapX <= -GAP || overlapY <= -GAP) continue;
      // Too close or overlapping: pull the upper / left one back along the axis where they overlap least.
      if (overlapY <= overlapX && a.y < b.y) a.h = Math.max(12, b.y - GAP - a.y);
      else if (overlapX < overlapY && a.x < b.x) a.w = Math.max(12, b.x - GAP - a.x);
    }
  }
  return new Map(boxes.map((b) => [b.id, b]));
}

const place = (r: Rect): React.CSSProperties => ({ left: `${(r.x / CARD_W) * 100}%`, top: r.y, width: `${(r.w / CARD_W) * 100}%`, height: r.h });

export default function BuildingPage() {
  const { buildingId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const q = useLiveQuery(() => api.campus.building(buildingId), [buildingId]);
  const building = q.data?.building;

  if (isNotFound(q.error) || (building && !building.indoor)) return <Navigate to="/campus" replace />;
  if (q.error) {
    return (
      <div className="campusx">
        <Header title="Indoor" back="/campus" backLabel="Back to campus map" />
        <ErrorRetry error={q.error} onRetry={q.reload} />
      </div>
    );
  }

  const floors = building?.floorPlans ?? [];
  const floor = floors.find((f) => f.id === params.get('floor')) ?? floors.find((f) => f.label === DEFAULT_FLOOR_LABEL) ?? floors[0];
  const selected = floor?.areas.find((a) => a.id === params.get('area')) ?? floor?.areas[0];
  const boxes = floor ? layout(floor) : new Map<string, Rect>();

  return (
    <div className="campusx">
      <Header title={building ? `${building.shortName} · Indoor` : 'Indoor'} back="/campus" backLabel="Back to campus map" />
      <div className="campusx-floors" role="group" aria-label="Floor">
        {floors.map((f) => (
          <Link key={f.id} className="campusx-chip campusx-chip--floor" to={`/campus/b/${buildingId}?floor=${f.id}`} replace aria-current={f.id === floor?.id ? 'true' : undefined}>
            {f.label}
          </Link>
        ))}
        {building && EXTRA_FLOOR_CHIPS.filter((label) => !floors.some((f) => f.label === label)).map((label) => (
          <button key={label} type="button" className="campusx-chip campusx-chip--floor" disabled aria-label={`${label} (no indoor map yet)`}>{label}</button>
        ))}
      </div>

      <main className="campusx-indoor">
        <div className="campusx-plan">
          {floor && (
            <>
              <ul>
                {floor.areas.map((a) => {
                  const box = boxes.get(a.id)!;
                  const isSelected = a.id === selected?.id;
                  const tiny = box.w < 70 || box.h < 26;
                  const label = `${a.name}: ${crowdText(a.crowd.percent)}`;
                  const style = { ...place(box), background: crowdFill(a.crowd.percent) };
                  return (
                    <li key={a.id}>
                      {isSelected ? (
                        // A second tap on the selected zone opens its details, like the card below.
                        <Link className="campusx-plan__zone is-selected" style={style} to={`/campus/area/${a.id}`} aria-label={`${label}, selected — see details`} aria-current="true" data-testid={`campus-area-${a.id}`}>
                          {!tiny && <span>{a.name}</span>}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className="campusx-plan__zone"
                          style={style}
                          aria-label={label}
                          data-testid={`campus-area-${a.id}`}
                          onClick={() => setParams({ floor: floor.id, area: a.id }, { replace: true })}
                        >
                          {!tiny && <span>{a.name}</span>}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {floor.fixtures.map((f) => (
                <span key={f.id} className="campusx-plan__fixture" style={place(boxes.get(f.id)!)}>{f.name}</span>
              ))}
            </>
          )}
          <LegendSwatches />
        </div>
      </main>

      <section className="campusx-card campusx-card--indoor campusx-card--grow" aria-label="Selected zone">
        <span className="campusx-card__handle" aria-hidden="true" />
        {selected && floor && (
          <>
            <div className="campusx-card__row">
              <h2 className="campusx-card__title">{selected.name} · {floor.label}</h2>
              <CrowdPill percent={selected.crowd.percent} withPercent={false} />
            </div>
            <p className="campusx-card__sub">Tap a zone to see details</p>
            <Link className="campusx-card__go" to={`/campus/area/${selected.id}`} aria-label={`See details of ${selected.name}`}>
              <span aria-hidden="true">›</span>
            </Link>
          </>
        )}
      </section>
      <TabBar />
    </div>
  );
}
