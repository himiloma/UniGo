// The drawing of one floor, shared by the campus building page and the Report & Earn building picker.
// A floor with a `planImage` (Chi Wah 1/F) draws its areas over that picture; the others use a block plan.
// Link mode (default): each area links to its campus page. Pick mode (`pick`): tapping an area selects it.
import { Link } from 'react-router-dom';
import { CROWD_LABELS } from '../../../shared/constants';
import type { AreaOnPlan, FloorDetail } from '../../../shared/types';
import { LevelMark, ShapeLink, crowdVar, placeOnPlan } from './parts';
import './campus.css';

export interface FloorPlanPick {
  /** The chosen area, or null. */
  selectedId: string | null;
  onPick: (areaId: string) => void;
  /** A tap on the plan outside every area (corridor, lettered zone, fixture). */
  onMiss: () => void;
}

interface PlanProps {
  floor: FloorDetail;
  pick?: FloorPlanPick;
  /** Area under the pointer or keyboard focus (also set by the page's list of areas). */
  activeId?: string | null;
  onActive?: (id: string | null) => void;
}

const areaLabel = (a: AreaOnPlan) =>
  `${a.name}: ${a.crowd.level} ${CROWD_LABELS[a.crowd.level]}${a.crowd.source === 'typical' ? ', typical for this time' : ''}`;

/** In pick mode, a tap that did not land on an area button is a miss. */
function missHandler(pick: FloorPlanPick | undefined) {
  if (!pick) return undefined;
  return (e: React.MouseEvent) => {
    if (!(e.target instanceof Element) || !e.target.closest('button')) pick.onMiss();
  };
}

/** Simple plan drawn from rectangles: reportable areas coloured by level, fixtures in grey. */
function BlockPlan({ floor, pick }: PlanProps) {
  const [width, height] = floor.planViewBox;
  return (
    <div
      className={`campus-plan${pick ? ' campus-plan--pick' : ''}`}
      style={{ aspectRatio: `${width} / ${height}` }}
      onClick={missHandler(pick)}
    >
      {floor.fixtures.map((f) => (
        <span key={f.id} className="campus-plan__fixture" style={placeOnPlan(f.rect, floor.planViewBox)}>{f.name}</span>
      ))}
      <ul>
        {floor.areas.map((a) => {
          const shared = {
            className: `campus-plan__area${a.crowd.source === 'typical' ? ' is-typical' : ''}${pick?.selectedId === a.id ? ' is-selected' : ''}`,
            style: { ...placeOnPlan(a.rect, floor.planViewBox), ...crowdVar(a.crowd.level) },
            'aria-label': areaLabel(a),
            'data-testid': `campus-area-${a.id}`,
          };
          const inside = (
            <>
              <span className="campus-plan__name">{a.name}</span>
              <LevelMark level={a.crowd.level} />
            </>
          );
          return (
            <li key={a.id}>
              {pick ? (
                <button type="button" {...shared} aria-pressed={pick.selectedId === a.id} onClick={() => pick.onPick(a.id)}>{inside}</button>
              ) : (
                <Link to={`/campus/area/${a.id}`} {...shared}>{inside}</Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A picture of the floor with one tappable, crowd-tinted outline per reportable area. */
function ImagePlan({ floor, image, pick, activeId, onActive }: PlanProps & { image: string }) {
  const [width, height] = floor.planViewBox;
  const active = floor.areas.find((a) => a.id === activeId);
  return (
    <figure className="campus-photo">
      <div className="campus-photo__canvas" style={{ aspectRatio: `${width} / ${height}` }} onClick={missHandler(pick)}>
        <img className="campus-photo__img" src={image} alt="" width={width} height={height} draggable={false} />
        <ul>
          {floor.areas.map((a) => {
            if (!a.points) return null;
            const [bx, by] = a.badge ?? [a.rect.x + a.rect.w / 2, a.rect.y + a.rect.h / 2];
            const typical = a.crowd.source === 'typical';
            const selected = pick?.selectedId === a.id;
            return (
              <li key={a.id}>
                <ShapeLink
                  {...(pick ? { onPress: () => pick.onPick(a.id), pressed: selected } : { to: `/campus/area/${a.id}` })}
                  box={a.rect}
                  points={a.points}
                  viewBox={floor.planViewBox}
                  className={`campus-photo__zone${typical ? ' is-typical' : ''}${a.id === activeId ? ' is-active' : ''}${selected ? ' is-selected' : ''}`}
                  style={crowdVar(a.crowd.level)}
                  label={areaLabel(a)}
                  testId={`campus-area-${a.id}`}
                  onActive={onActive && ((on) => onActive(on ? a.id : null))}
                >
                  <span
                    className="campus-photo__badge"
                    style={{ left: `${((bx - a.rect.x) / a.rect.w) * 100}%`, top: `${((by - a.rect.y) / a.rect.h) * 100}%` }}
                  >
                    {a.crowd.level}
                  </span>
                </ShapeLink>
              </li>
            );
          })}
        </ul>
      </div>
      <figcaption className="campus-photo__caption">
        {!pick && (
          <span className="campus-photo__hint" aria-hidden="true">
            {active ? `${active.name} · ${active.crowd.level} ${CROWD_LABELS[active.crowd.level]}` : 'Tap a coloured area to open it'}
          </span>
        )}
        {floor.planNote && <span>{floor.planNote}</span>}
      </figcaption>
    </figure>
  );
}

export function FloorPlan(props: PlanProps) {
  const image = props.floor.planImage;
  return image ? <ImagePlan {...props} image={image} /> : <BlockPlan {...props} />;
}
