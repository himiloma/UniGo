// /campus/area/:areaId — her frame 04: the area on its floor, crowd level, facts, typical day, quieter places.
// Only areas of a building with an indoor map can be opened; any other area goes back to the map.
import { Link, Navigate, useParams } from 'react-router-dom';
import { NOISE_LABELS } from '../../../shared/constants';
import type { AreaDetail, AreaOnPlan } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { ErrorRetry } from '../../ui';
import { CrowdPill, Header, isNotFound, TiltedShape, crowdBand, crowdFill, crowdText, crowdWord, hourText } from './kit';
import './explorer.css';

/** Her three tilted blocks: the area itself, then two neighbours on the same floor. */
const SLOTS: { x: number; y: number; w: number; h: number; points: [number, number][] }[] = [
  { x: 24, y: 8, w: 148, h: 92, points: [[0, 10], [138, 0], [148, 82], [10, 92]] },
  { x: 196, y: 4, w: 110, h: 80, points: [[0, 8], [104, 0], [110, 72], [6, 80]] },
  { x: 24, y: 100, w: 280, h: 64, points: [[0, 14], [276, 0], [280, 50], [4, 64]] },
];

/** The hours her eight bars stand for (9am … 9pm). */
const CHART_HOURS = [9, 11, 13, 15, 17, 19, 20, 21];

function FloorSketch({ area, neighbours }: { area: AreaDetail; neighbours: AreaOnPlan[] }) {
  return (
    <div className="campusx-sketch" role="group" aria-label={`${area.floorLabel} of ${area.buildingName}`}>
      <span className="campusx-sketch__green" aria-hidden="true" />
      {[area, ...neighbours].slice(0, SLOTS.length).map((a, i) => {
        const slot = SLOTS[i]!;
        const inside = (
          <>
            <TiltedShape w={slot.w} h={slot.h} points={slot.points} fill={crowdFill(a.crowd.percent)} />
            {i === 2 ? (
              <span className="campusx-sketch__name">{a.name} · {crowdText(a.crowd.percent)}</span>
            ) : (
              <>
                <span className="campusx-sketch__name">{a.name}</span>
                <span className="campusx-sketch__level">{crowdText(a.crowd.percent)}</span>
              </>
            )}
          </>
        );
        const style = { left: slot.x, top: slot.y, width: slot.w, height: slot.h };
        return i === 0
          ? <div key={a.id} className={`campusx-sketch__zone campusx-sketch__zone--${i + 1}`} style={style} aria-current="true">{inside}</div>
          : <Link key={a.id} className={`campusx-sketch__zone campusx-sketch__zone--${i + 1}`} style={style} to={`/campus/area/${a.id}`} replace>{inside}</Link>;
      })}
    </div>
  );
}

function TypicalDay({ area }: { area: AreaDetail }) {
  const start = area.typicalStartHour;
  const inRange = area.currentHour >= start && area.currentHour < start + area.typical.length;
  const nowIndex = inRange
    ? CHART_HOURS.reduce((best, hour, i) => (Math.abs(hour - area.currentHour) < Math.abs(CHART_HOURS[best]! - area.currentHour) ? i : best), 0)
    : -1;
  const heading = area.emptiesAfterHour === null ? 'Usually quiet all day' : `Usually empties after ${hourText(area.emptiesAfterHour)}`;
  return (
    <section className="campusx-typical" aria-labelledby="campusx-typical">
      <h2 id="campusx-typical">{heading}</h2>
      <div className="campusx-typical__bars" role="img" aria-label={`Typical crowd level from ${hourText(CHART_HOURS[0]!)} to ${hourText(CHART_HOURS.at(-1)!)}. ${heading}.`}>
        {CHART_HOURS.map((hour, i) => {
          const level = area.typical[hour - start] ?? 1;
          return <span key={hour} className={i === nowIndex ? 'is-now' : undefined} style={{ height: 7 + level * 9 }} />;
        })}
      </div>
      <p className="campusx-typical__hours" aria-hidden="true">
        <span>{hourText(CHART_HOURS[0]!)}</span>
        <span>{hourText(CHART_HOURS[4]!)}</span>
        <span>{hourText(CHART_HOURS.at(-1)!)}</span>
      </p>
    </section>
  );
}

export default function AreaPage() {
  const { areaId = '' } = useParams();
  const { user } = useSession();
  const q = useLiveQuery(() => api.campus.area(areaId), [areaId, user?.startingPointId ?? '']);
  const buildingId = q.data?.area.buildingId ?? '';
  const buildingQ = useLiveQuery(() => (buildingId ? api.campus.building(buildingId) : Promise.resolve(null)), [buildingId]);

  if (isNotFound(q.error) || (q.data && !q.data.area.indoor)) return <Navigate to="/campus" replace />;
  if (q.error || !q.data) {
    return (
      <div className="campusx">
        <Header title="Area" back="/campus" backLabel="Back" history />
        {Boolean(q.error) && <ErrorRetry error={q.error} onRetry={q.reload} />}
      </div>
    );
  }

  const { area, from, walk, quieterCount } = q.data;
  const { crowd } = area;
  const band = crowdBand(crowd.percent);
  const floor = buildingQ.data?.building.floorPlans.find((f) => f.id === area.floorId);
  // The two zones after this one on the floor (wrapping round), so every zone of the floor can be reached.
  const others = floor ? floor.areas.filter((a) => a.id !== area.id) : [];
  const at = floor ? floor.areas.findIndex((a) => a.id === area.id) : 0;
  const neighbours = others.length <= 2 ? others : [0, 1].map((k) => others[(at + k) % others.length]!);

  const updated = crowd.source === 'live' && crowd.newestMinutesAgo !== null
    ? `${crowd.newestMinutesAgo < 1 ? 'just now' : `${crowd.newestMinutesAgo} min ago`} · ${crowd.reportCount} report${crowd.reportCount === 1 ? '' : 's'}`
    : 'No recent reports';
  const outlets = area.outletsTotal !== null && area.outletsFree !== null ? `${area.outletsFree} free of ${area.outletsTotal}` : area.powerOutlets ? 'Available' : 'None';
  const noise = crowd.noise ? NOISE_LABELS[crowd.noise] : area.quietZone ? 'Quiet zone' : 'No recent reports';

  return (
    <div className="campusx">
      <Header title={area.buildingShortName} back={`/campus/b/${area.buildingId}?floor=${area.floorId}&area=${area.id}`} backLabel={`Back to ${area.buildingShortName}`} history />
      <FloorSketch area={area} neighbours={neighbours} />
      <main className="campusx-card campusx-card--area">
        <span className="campusx-card__handle" aria-hidden="true" />
        <div className="campusx-card__row">
          <h2 className="campusx-card__title campusx-card__title--lg">{area.name} · {area.floorLabel}</h2>
          <CrowdPill percent={crowd.percent} tall />
        </div>
        <p className="campusx-card__sub">{area.buildingShortName} · {walk.minutes} min walk from {from.name}</p>

        {band >= 4 && (
          <div className="campusx-alert" role="status">
            <strong>This area is {crowdWord(crowd.percent).toLowerCase()} right now</strong>
            <span>{quieterCount} quieter place{quieterCount === 1 ? '' : 's'} within a 10-minute walk</span>
          </div>
        )}

        <dl className="campusx-facts">
          <div className="campusx-facts__row">
            <dt>Crowd level</dt>
            <dd>{band} / 5</dd>
          </div>
          <div className="campusx-meter" role="img" aria-label={crowdText(crowd.percent)}>
            <span style={{ width: `${crowd.percent}%`, background: crowdFill(crowd.percent) }} />
          </div>
          <div className="campusx-facts__row">
            <dt>Noise</dt>
            <dd>{noise}</dd>
          </div>
          <div className="campusx-facts__row">
            <dt>Power outlets</dt>
            <dd>{outlets}</dd>
          </div>
          <div className="campusx-facts__row">
            <dt>Last updated</dt>
            <dd>{updated}</dd>
          </div>
        </dl>

        <TypicalDay area={area} />

        <Link className="campusx-button campusx-button--54" to={`/campus?view=list&quieter=${area.id}&sort=quiet`}>
          See {quieterCount} quieter place{quieterCount === 1 ? '' : 's'}
        </Link>
      </main>
    </div>
  );
}
