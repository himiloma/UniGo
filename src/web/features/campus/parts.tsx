// Pieces shared by the four Campus Explorer screens.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CROWD_LABELS } from '../../../shared/constants';
import type { AreaSummary, CrowdLevel, PlanPoint, Rect } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { useSession } from '../../session';
import { Chip, CrowdBadge, Icon, ListRow, StartingPointSheet } from '../../ui';

/** CSS custom property carrying the crowd colour of a level. */
export function crowdVar(level: CrowdLevel): React.CSSProperties {
  return { '--crowd': `var(--c-crowd-${level})` } as React.CSSProperties;
}

/** Position of a rectangle inside a plan, as percentages of the plan's view box. */
export function placeOnPlan(rect: { x: number; y: number; w: number; h: number }, [width, height]: [number, number]): React.CSSProperties {
  return {
    left: `${(rect.x / width) * 100}%`,
    top: `${(rect.y / height) * 100}%`,
    width: `${(rect.w / width) * 100}%`,
    height: `${(rect.h / height) * 100}%`,
  };
}

/**
 * A link drawn as a polygon on the campus map or on a floor plan. The link covers the polygon's
 * bounding box (`box`); the outline is an SVG inside it, so CSS can colour it per state.
 * `testId` gives the link a stable handle for tests and for mirroring taps to a paired device.
 * With `onPress` instead of `to` it is a toggle button (picking an area to report) and `pressed` marks the chosen one.
 */
export function ShapeLink({ to, onPress, pressed, box, points, viewBox, className, style, label, testId, children, onActive }: {
  to?: string;
  onPress?: () => void;
  pressed?: boolean;
  box: Rect;
  points: PlanPoint[];
  viewBox: [number, number];
  className: string;
  style?: React.CSSProperties;
  label: string;
  testId: string;
  children?: React.ReactNode;
  /** Called with true while the pointer or keyboard focus is on the link. */
  onActive?: (active: boolean) => void;
}) {
  const shared = {
    className: `campus-shape ${className}`,
    style: { ...placeOnPlan(box, viewBox), ...style },
    'aria-label': label,
    'data-testid': testId,
    onPointerEnter: onActive && (() => onActive(true)),
    onPointerLeave: onActive && (() => onActive(false)),
    onFocus: onActive && (() => onActive(true)),
    onBlur: onActive && (() => onActive(false)),
  };
  const art = (
    <>
      <svg className="campus-shape__art" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="none" aria-hidden="true">
        <polygon className="campus-shape__outline" points={points.map((p) => p.join(',')).join(' ')} />
      </svg>
      {children}
    </>
  );
  if (to === undefined) {
    return <button type="button" {...shared} aria-pressed={Boolean(pressed)} onClick={onPress}>{art}</button>;
  }
  return <Link to={to} {...shared}>{art}</Link>;
}

/** Number + word on top of a crowd-coloured shape (map buildings, floor-plan areas). */
export function LevelMark({ level }: { level: CrowdLevel }) {
  return (
    <span className="campus-mark">
      <span className="campus-mark__num">{level}</span>
      {CROWD_LABELS[level]}
    </span>
  );
}

/** The five levels, plus how a "typical" reading is drawn. */
export function Legend() {
  return (
    <div className="campus-legend">
      <ul className="campus-legend__levels" aria-label="Crowd levels">
        {([1, 2, 3, 4, 5] as CrowdLevel[]).map((level) => (
          <li key={level} className="campus-legend__item">
            <span className="campus-legend__swatch" style={crowdVar(level)}>{level}</span>
            <span>{CROWD_LABELS[level]}</span>
          </li>
        ))}
      </ul>
      <p className="campus-legend__note">
        <span className="campus-legend__dashed" aria-hidden="true" />
        Dashed outline = typical, no recent reports
      </p>
    </div>
  );
}

/** One area in a list: name, where it is, crowd badge. Wrap in <ul><li>. */
export function AreaRow({ area, showBuilding = true }: { area: AreaSummary; showBuilding?: boolean }) {
  const { crowd } = area;
  const where = showBuilding ? `${area.buildingShortName} · ${area.floorLabel}` : area.floorLabel;
  const reports = crowd.source === 'live' ? `${crowd.reportCount} report${crowd.reportCount === 1 ? '' : 's'}` : 'Typical';
  return (
    <ListRow
      to={`/campus/area/${area.id}`}
      title={area.name}
      subtitle={`${where} · ${reports}`}
      trailing={<CrowdBadge level={crowd.level} typical={crowd.source === 'typical'} size="sm" />}
    />
  );
}

/** Static attribute chips of an area. */
export function AreaTags({ area }: { area: AreaSummary }) {
  const typeLabel = area.type === 'study' ? 'Study space' : area.type === 'canteen' ? 'Canteen' : 'Seating';
  return (
    <ul className="campus-tags" aria-label="Features">
      <li><Chip>{typeLabel}</Chip></li>
      {area.quietZone && <li><Chip icon={<Icon name="quiet" size={16} />}>Quiet zone</Chip></li>}
      {area.powerOutlets && <li><Chip icon={<Icon name="power" size={16} />}>Power outlets</Chip></li>}
      {area.groupTables && <li><Chip icon={<Icon name="group" size={16} />}>Group tables</Chip></li>}
    </ul>
  );
}

/** "Starting from <place>  Change" + the shared sheet that changes the user's starting point. */
export function StartingPointBar({ name }: { name?: string }) {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const q = useLiveQuery(() => api.startingPoints(), []);
  const current = name ?? q.data?.startingPoints.find((p) => p.id === user?.startingPointId)?.name;

  return (
    <div className="campus-start">
      <Icon name="pin" size={20} className="campus-start__icon" />
      <p className="campus-start__text">
        <span className="campus-start__label">Starting from</span>
        <span className="campus-start__name">{current ?? '…'}</span>
      </p>
      <button type="button" className="campus-start__change" onClick={() => setOpen(true)} aria-haspopup="dialog">Change</button>
      {open && <StartingPointSheet onClose={() => setOpen(false)} />}
    </div>
  );
}
