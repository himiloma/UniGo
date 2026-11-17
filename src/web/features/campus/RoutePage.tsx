// /campus/area/:areaId/route — her frame 05: sketch of the way in, walk time, arrival time, numbered steps, "Start walking".
// After "Start walking" (?walking=1) the button becomes the arrival prompt that opens the report form for the area.
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { LOCKED_MESSAGE } from '../../../shared/constants';
import type { AreaOnPlan, AreaSummary, BuildingDetail } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { ErrorRetry } from '../../ui';
import { Header, TiltedShape, isNotFound, crowdFill } from './kit';
import './explorer.css';

type Points = [number, number][];
/** Her blocks: the building (with the destination marker), three other places, and a lift. */
const BUILDING_BLOCK = { x: 24, y: 6, w: 154, h: 102, points: [[0, 12], [144, 0], [154, 90], [10, 102]] as Points };
const PLACE_BLOCKS = [
  { x: 196, y: 8, w: 112, h: 78, points: [[0, 8], [106, 0], [112, 70], [6, 78]] as Points },
  { x: 40, y: 126, w: 142, h: 76, points: [[0, 10], [136, 0], [142, 66], [8, 76]] as Points },
  { x: 200, y: 118, w: 125, h: 76, points: [[0, 8], [120, 0], [125, 68], [6, 76]] as Points },
];
const FIXTURE_BLOCK = { x: 60, y: 224, w: 94, h: 54, points: [[0, 6], [90, 0], [94, 48], [4, 54]] as Points };

/** "9:43" in Hong Kong time. */
function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Hong_Kong', hour: 'numeric', minute: '2-digit', hour12: false }).replace(/^0/, '');
}

function RouteSketch({ area, building }: { area: AreaSummary; building: BuildingDetail | undefined }) {
  const floor = building?.floorPlans.find((f) => f.id === area.floorId);
  // Other places: the same floor first, then the rest of the building (named with their floor).
  const sameFloor = (floor?.areas ?? []).filter((a) => a.id !== area.id).map((a) => ({ a, label: a.name }));
  const elsewhere = (building?.floorPlans ?? []).filter((f) => f.id !== area.floorId)
    .flatMap((f) => f.areas.map((a: AreaOnPlan) => ({ a, label: `${f.label} ${a.name}` })));
  const places = [...sameFloor, ...elsewhere].slice(0, PLACE_BLOCKS.length);
  const fixture = floor?.fixtures[0] ?? building?.floorPlans.flatMap((f) => f.fixtures)[0];
  const box = (b: { x: number; y: number; w: number; h: number }) => ({ left: b.x, top: b.y, width: b.w, height: b.h });
  return (
    <div className="campusx-way" role="img" aria-label={`Sketch of the way from where you are to ${area.floorLabel} ${area.name} in ${area.buildingName}`}>
      <span className="campusx-way__green" />
      <div className="campusx-way__block" style={box(BUILDING_BLOCK)}>
        <TiltedShape {...BUILDING_BLOCK} fill={crowdFill(area.crowd.percent)} />
        <span className="campusx-way__name campusx-way__name--building">{area.buildingShortName}</span>
      </div>
      {places.map(({ a, label }, i) => (
        <div key={a.id} className="campusx-way__block" style={box(PLACE_BLOCKS[i]!)}>
          <TiltedShape {...PLACE_BLOCKS[i]!} fill={crowdFill(a.crowd.percent)} />
          <span className="campusx-way__name">{label}</span>
        </div>
      ))}
      {fixture && (
        <div className="campusx-way__block campusx-way__block--fixture" style={box(FIXTURE_BLOCK)}>
          <TiltedShape {...FIXTURE_BLOCK} fill="#F2F4F7" stroke="#C9D0C4" />
          <span className="campusx-way__name">{fixture.name}</span>
        </div>
      )}
      <svg className="campusx-way__path" width="402" height="416" viewBox="0 0 402 416">
        <path d="M14 312 V115 H140 V60" fill="none" stroke="#0E7C63" strokeWidth="4" strokeLinecap="round" strokeDasharray="5 10" />
        <circle cx="140" cy="58" r="8" fill="#0E7C63" />
        <circle cx="15.5" cy="321.5" r="7" fill="#FFFFFF" stroke="#0E7C63" strokeWidth="3" />
      </svg>
      <span className="campusx-way__dest">{area.floorLabel}</span>
      <span className="campusx-way__here">You are here</span>
    </div>
  );
}

export default function RoutePage() {
  const { areaId = '' } = useParams();
  const { user } = useSession();
  const [params] = useSearchParams();
  // The saved starting point is a dep so the estimate follows it.
  const q = useLiveQuery(() => api.campus.route(areaId), [areaId, user?.startingPointId ?? '']);
  const buildingId = q.data?.area.buildingId ?? '';
  const buildingQ = useLiveQuery(() => (buildingId ? api.campus.building(buildingId) : Promise.resolve(null)), [buildingId]);

  if (isNotFound(q.error) || (q.data && !q.data.area.indoor)) return <Navigate to="/campus" replace />;
  if (q.error || !q.data) {
    return (
      <div className="campusx">
        <Header title="Route" back="/campus?view=list" backLabel="Back" history />
        {Boolean(q.error) && <ErrorRetry error={q.error} onRetry={q.reload} />}
      </div>
    );
  }

  const { area, walk, steps, arrivesAt } = q.data;
  const place = `${area.floorLabel} ${area.name}`;
  const walking = params.get('walking') === '1';
  const distance = walk.metres > 1000 ? `${(walk.metres / 1000).toFixed(1)} km` : `${walk.metres} m`;
  const reportTo = `/report/${area.id}`;

  return (
    <div className="campusx">
      <Header title={`To ${place}`} back="/campus?view=list" backLabel="Back" history />
      <RouteSketch area={area} building={buildingQ.data?.building} />
      <main className="campusx-card campusx-card--route">
        <div className="campusx-card__row">
          <h2 className="campusx-card__title campusx-card__title--lg">{walk.minutes} min · {distance}</h2>
          <span className="campusx-pill campusx-pill--tall campusx-pill--arrives">ARRIVES {clock(arrivesAt)}</span>
        </div>
        <ol className="campusx-steps" aria-label="Walking steps">
          {steps.map((step, i) => (
            <li key={i}>
              <span className="campusx-steps__num" aria-hidden="true">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        {!walking ? (
          <Link className="campusx-button campusx-button--52" to={`/campus/area/${area.id}/route?walking=1`} replace>Start walking</Link>
        ) : (
          <div className="campusx-arrive" role="status">
            <p className="campusx-arrive__title">Walking to {place}</p>
            <p className="campusx-arrive__text">When you get there, tell other students how busy it is.</p>
            {user?.role === 'hku' ? (
              <Link className="campusx-button campusx-button--52" to={reportTo}>I’ve arrived — report how busy it is</Link>
            ) : (
              <>
                <button type="button" className="campusx-button campusx-button--52" disabled>I’ve arrived — report how busy it is</button>
                <Link className="campusx-arrive__locked" to={reportTo}>{LOCKED_MESSAGE}</Link>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
