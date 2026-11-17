// The campus map drawing (art from seed/campus.json), used big on /campus and small on the route screen.
import { CROWD_LABELS } from '../../../shared/constants';
import type { BuildingSummary, CampusMap, MapShape } from '../../../shared/types';
import { ShapeLink, crowdVar, placeOnPlan } from './parts';
import './campus.css';

type Road = Extract<MapShape, { kind: 'road' }>;
type Pin = NonNullable<BuildingSummary['mapRect']['pin']>;

function Shape({ shape }: { shape: Exclude<MapShape, Road> }) {
  if (shape.type === 'ellipse') {
    return <ellipse className={`campus-map__${shape.kind}`} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} />;
  }
  return <rect className="campus-map__ground" x={shape.x} y={shape.y} width={shape.w} height={shape.h} />;
}

/** Background, green areas, water and roads. */
function MapArt({ map }: { map: CampusMap }) {
  const [width, height] = map.viewBox;
  const roads = map.paths.filter((s): s is Road => s.kind === 'road');
  return (
    <svg className="campus-map__art" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {map.paths.map((shape, i) => shape.kind !== 'road' && <Shape key={i} shape={shape} />)}
      {roads.map((road, i) => <path key={i} className="campus-map__road campus-map__road--casing" d={road.d} strokeWidth={road.casing} />)}
      {roads.map((road, i) => <path key={i} className="campus-map__road" d={road.d} strokeWidth={road.width} />)}
    </svg>
  );
}

/** The prototype's "You are here" dot. `place` (the starting point's name) is read out, not drawn. */
function HereMarker({ pin, viewBox: [width, height], place }: { pin: Pin; viewBox: [number, number]; place?: string }) {
  return (
    <p
      className={`campus-map__here campus-map__here--${pin.label}`}
      style={{ left: `${(pin.x / width) * 100}%`, top: `${(pin.y / height) * 100}%` }}
    >
      <span className="campus-map__dot" aria-hidden="true" />
      <span className="campus-map__here-name">
        You are here{place && <span className="visually-hidden"> · starting point: {place}</span>}
      </span>
    </p>
  );
}

/**
 * The campus map with one tappable block per building.
 * `hereId`: the user's starting point; the dot is drawn only when it is a building on this map.
 * `matchIds`: when given, buildings outside the set are dimmed (search / filters).
 * `buildingTo`: where a building tap goes; the campus building page unless given (Report & Earn passes its picker).
 */
export function CampusMapView({ map, buildings, hereId, matchIds, buildingTo = (id) => `/campus/b/${id}` }: {
  map: CampusMap;
  buildings: BuildingSummary[];
  hereId?: string;
  matchIds?: Set<string> | null;
  buildingTo?: (buildingId: string) => string;
}) {
  const [width, height] = map.viewBox;
  const here = buildings.find((b) => b.id === hereId);
  const pin = here?.mapRect.pin;
  return (
    <div className="campus-map" style={{ aspectRatio: `${width} / ${height}` }}>
      <MapArt map={map} />
      <ul>
        {buildings.map((b) => {
          const dimmed = matchIds ? !matchIds.has(b.id) : false;
          return (
            <li key={b.id}>
              <ShapeLink
                to={buildingTo(b.id)}
                box={b.mapRect}
                points={b.mapRect.points}
                viewBox={map.viewBox}
                className={`campus-map__building${b.hasLive ? '' : ' is-typical'}${dimmed ? ' is-dimmed' : ''}`}
                style={crowdVar(b.level)}
                label={`${b.name}: ${b.level} ${CROWD_LABELS[b.level]}${b.hasLive ? '' : ', typical for this time'}${b.id === hereId ? ', your starting point' : ''}${dimmed ? ', does not match' : ''}`}
                testId={`campus-building-${b.id}`}
              >
                <span className="campus-map__name">{b.shortName}</span>
                <span className="campus-map__level">{b.level} {CROWD_LABELS[b.level]}</span>
              </ShapeLink>
            </li>
          );
        })}
      </ul>
      {pin && here && <HereMarker pin={pin} viewBox={map.viewBox} place={here.name} />}
    </div>
  );
}

/** Height of the mini map's window, in map units (the window is as wide as the map). */
const MINI_HEIGHT = 226;
const MINI_PAD = 16;

/**
 * Route screen: the same map drawn small and not tappable. The destination building is highlighted,
 * the others muted; when the starting point is a building on the map, a "You are here" dot and a
 * dashed line lead to the destination. The window zooms out just enough to show both ends.
 */
export function RouteMiniMap({ map, buildings, destinationId, fromId }: {
  map: CampusMap;
  buildings: BuildingSummary[];
  destinationId: string;
  fromId?: string;
}) {
  const [width, height] = map.viewBox;
  const dest = buildings.find((b) => b.id === destinationId);
  const from = buildings.find((b) => b.id === fromId);
  const pin = from?.mapRect.pin ?? null;
  if (!dest) return null;

  // Vertical extent that must be visible: the destination block and, if drawn, the dot.
  const box = dest.mapRect;
  const top = Math.min(box.y, pin ? pin.y : box.y) - MINI_PAD;
  const bottom = Math.max(box.y + box.h, pin ? pin.y : 0) + MINI_PAD;
  const zoom = Math.min(1, MINI_HEIGHT / (bottom - top));
  const mapH = height * zoom;
  const centred = MINI_HEIGHT / 2 - ((top + bottom) / 2) * zoom;
  const offsetY = mapH <= MINI_HEIGHT ? (MINI_HEIGHT - mapH) / 2 : Math.max(MINI_HEIGHT - mapH, Math.min(0, centred));
  const offsetX = (width - width * zoom) / 2;

  // L-shaped walk line: leave the dot vertically, then go across to the middle of the destination.
  const end = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const sameBuilding = from?.id === dest.id;
  const line = pin && !sameBuilding ? `M${pin.x} ${pin.y} V${end.y} H${end.x}` : null;

  const label = `Map: ${dest.name} highlighted${pin && from ? `, route from ${from.name}` : ''}`;
  return (
    <div className="campus-mini" style={{ aspectRatio: `${width} / ${MINI_HEIGHT}` }} role="img" aria-label={label}>
      <div
        className="campus-map campus-mini__map"
        style={{
          aspectRatio: `${width} / ${height}`,
          width: `${zoom * 100}%`,
          left: `${(offsetX / width) * 100}%`,
          top: `${(offsetY / MINI_HEIGHT) * 100}%`,
        }}
        aria-hidden="true"
      >
        <MapArt map={map} />
        {buildings.map((b) => {
          const isDest = b.id === dest.id;
          return (
            <div
              key={b.id}
              className={`campus-shape campus-map__building campus-mini__building${isDest ? ' is-destination' : ''}`}
              style={{ ...placeOnPlan(b.mapRect, map.viewBox), ...crowdVar(b.level) }}
            >
              <svg className="campus-shape__art" viewBox={`${b.mapRect.x} ${b.mapRect.y} ${b.mapRect.w} ${b.mapRect.h}`} preserveAspectRatio="none">
                <polygon className="campus-shape__outline" points={b.mapRect.points.map((p) => p.join(',')).join(' ')} />
              </svg>
              {(isDest || zoom > 0.85) && <span className="campus-map__name">{b.shortName}</span>}
              {isDest && zoom > 0.85 && <span className="campus-map__level">{b.level} {CROWD_LABELS[b.level]}</span>}
            </div>
          );
        })}
        {line && (
          <svg className="campus-map__art campus-mini__line" viewBox={`0 0 ${width} ${height}`}>
            <path d={line} />
          </svg>
        )}
        {pin && <HereMarker pin={pin} viewBox={map.viewBox} />}
      </div>
    </div>
  );
}
