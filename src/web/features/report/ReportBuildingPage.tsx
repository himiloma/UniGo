// /report/b/:buildingId — "Pinpoint location" (prototype P2-2, P2-2a, P2-2b): a pointer on the floor plan is
// moved by dragging inside the trackpad under it (relative movement, like a laptop trackpad); a loupe magnifies
// the spot while dragging; releasing over an area snaps to it and selects it. Tapping an area on the plan
// selects it too. Floor and chosen area live in the URL (?floor=…&area=…), so a paired device shows the same choice.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { AreaOnPlan, CrowdLevel, FloorDetail } from '../../../shared/types';
import { api } from '../../api';
import { useLiveQuery } from '../../live';
import { EmptyState, ErrorRetry, Skeleton, SkeletonGroup } from '../../ui';
import { VoteButton, VoteChip, VotePage, splitAreaName } from './kit';
import './report.css';

type Pt = [number, number];
interface Shape {
  id: string;
  name: string;
  kind: 'area' | 'fixture';
  /** Outline in plan units. */
  poly: Pt[];
  box: { x: number; y: number; w: number; h: number };
  level?: CrowdLevel;
}
/** A floor laid out in the picture's frame (375 × 290 in the prototype). */
interface Plan {
  w: number;
  h: number;
  image: string | null;
  /** The drawn floor on a block plan (the part of the frame the building covers). */
  floorBox: { x: number; y: number; w: number; h: number } | null;
  shapes: Shape[];
}

const FRAME_RATIO = 375 / 290;
const START = { x: 0.32, y: 0.603 }; // where the pointer waits in the prototype
const ZOOM = 2.5;
const LOUPE = 96;
const GAIN = 1.2; // pointer travel per finger travel
const SNAP_MS = 2000;
/** Line under the floor chips; the prototype has it for Chi Wah only. */
const CAPTIONS: Record<string, string> = { 'chi-wah': 'CPD · Centennial Campus' };

const rectPoly = (r: { x: number; y: number; w: number; h: number }): Pt[] => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];

function toPlan(floor: FloorDetail): Plan {
  const [vw, vh] = floor.planViewBox;
  // A floor without a picture is drawn as blocks, centred in a frame of the picture's proportions.
  const w = floor.planImage ? vw : Math.max(vw, vh * FRAME_RATIO);
  const ox = (w - vw) / 2;
  const move = (r: { x: number; y: number; w: number; h: number }) => ({ ...r, x: r.x + ox });
  const areas = floor.areas.map((a: AreaOnPlan): Shape => {
    const box = move(a.rect);
    const poly = a.points ? a.points.map(([x, y]): Pt => [x + ox, y]) : rectPoly(box);
    return { id: a.id, name: a.name, kind: 'area', poly, box, level: a.crowd.level };
  });
  const fixtures = floor.fixtures.map((f): Shape => ({ id: f.id, name: f.name, kind: 'fixture', poly: rectPoly(move(f.rect)), box: move(f.rect) }));
  return { w, h: vh, image: floor.planImage, floorBox: floor.planImage ? null : { x: ox, y: 0, w: vw, h: vh }, shapes: [...areas, ...fixtures] };
}

function inside([x, y]: Pt, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
/** The shape under a point; the smallest one wins where outlines overlap. */
function shapeAt(plan: Plan, p: Pt): Shape | null {
  const hits = plan.shapes.filter((s) => inside(p, s.poly));
  hits.sort((a, b) => a.box.w * a.box.h - b.box.w * b.box.h);
  return hits.find((s) => s.kind === 'area') ?? hits[0] ?? null;
}
function centre(s: Shape): Pt {
  const n = s.poly.length;
  return [s.poly.reduce((t, p) => t + p[0], 0) / n, s.poly.reduce((t, p) => t + p[1], 0) / n];
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const pointsAttr = (poly: Pt[]) => poly.map((p) => p.join(',')).join(' ');

/** The drawing of the floor (picture or blocks) plus the green outlines; also shown magnified in the loupe. */
function PlanArt({ plan, selected, hover }: { plan: Plan; selected: Shape | null; hover: Shape | null }) {
  const pct = (r: { x: number; y: number; w: number; h: number }) => ({
    left: `${(r.x / plan.w) * 100}%`,
    top: `${(r.y / plan.h) * 100}%`,
    width: `${(r.w / plan.w) * 100}%`,
    height: `${(r.h / plan.h) * 100}%`,
  });
  return (
    <>
      {plan.image ? (
        <img className="report-plan__img" src={plan.image} alt="" draggable={false} />
      ) : (
        <div className="report-plan__blocks">
          {plan.floorBox && <span className="report-plan__floor" style={pct(plan.floorBox)} />}
          {plan.shapes.map((s) => (
            <span
              key={s.id}
              className={`report-plan__block report-plan__block--${s.kind}`}
              style={{ ...pct(s.box), ...(s.level ? ({ '--crowd': `var(--vr-crowd-${s.level})`, '--crowd-soft': `var(--vr-crowd-${s.level}-soft)` } as React.CSSProperties) : {}) }}
            >
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg className="report-plan__marks" viewBox={`0 0 ${plan.w} ${plan.h}`} preserveAspectRatio="none">
        {hover && hover.id !== selected?.id && <polygon className="report-plan__hover" points={pointsAttr(hover.poly)} />}
        {selected && <polygon className="report-plan__target" points={pointsAttr(selected.poly)} />}
      </svg>
    </>
  );
}

interface PinpointProps {
  title: string;
  /** The floor chips, shown above the plan. */
  top: React.ReactNode;
  floor: FloorDetail;
  selectedId: string | null;
  onSelect: (areaId: string | null) => void;
}

function Pinpoint({ title, top, floor, selectedId, onSelect }: PinpointProps) {
  const plan = useMemo(() => toPlan(floor), [floor]);
  const selected = plan.shapes.find((s) => s.kind === 'area' && s.id === selectedId) ?? null;

  const [pos, setPos] = useState<Pt>(() => (selected ? centre(selected) : [plan.w * START.x, plan.h * START.y]));
  const posRef = useRef(pos);
  const move = (p: Pt) => {
    posRef.current = p;
    setPos(p);
  };

  /** Finger path inside the trackpad while dragging (trackpad pixels). */
  const [trail, setTrail] = useState<Pt[] | null>(null);
  /** The last finished path, shown faded right after a snap. */
  const [ghost, setGhost] = useState<Pt[] | null>(null);
  const [snapped, setSnapped] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const dragging = trail !== null;
  const last = useRef<Pt>([0, 0]);

  // Rendered size of the plan: converts finger pixels to plan units and positions the loupe.
  const canvas = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 375, h: 290 });
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const scale = size.w / plan.w;

  // A choice made elsewhere (tap on the plan, paired device, Back from the form) moves the pointer onto the area.
  const selectedKey = selected?.id ?? null;
  useEffect(() => {
    const shape = plan.shapes.find((s) => s.id === selectedKey);
    if (shape) move(centre(shape));
  }, [selectedKey]);

  useEffect(() => {
    if (!snapped) return;
    const timer = setTimeout(() => {
      setSnapped(null);
      setGhost(null);
    }, SNAP_MS);
    return () => clearTimeout(timer);
  }, [snapped]);

  const under = shapeAt(plan, pos);
  const overArea = under?.kind === 'area' ? under : null;

  const choose = (shape: Shape) => {
    move(centre(shape));
    setSnapped(splitAreaName(shape.name).short);
    onSelect(shape.id);
  };
  /** Take the area under the pointer, or clear the choice when there is none. */
  const settle = () => {
    const shape = shapeAt(plan, posRef.current);
    if (shape?.kind === 'area') choose(shape);
    else {
      setSnapped(null);
      onSelect(null);
    }
  };

  const padPoint = (e: React.PointerEvent<HTMLDivElement>): Pt => {
    const box = e.currentTarget.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  const onPadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = [e.clientX, e.clientY];
    setSnapped(null);
    setGhost(null);
    setTrail([padPoint(e)]);
  };
  const onPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - last.current[0];
    const dy = e.clientY - last.current[1];
    last.current = [e.clientX, e.clientY];
    const [x, y] = posRef.current;
    move([clamp(x + (dx * GAIN) / scale, 0, plan.w), clamp(y + (dy * GAIN) / scale, 0, plan.h)]);
    const p = padPoint(e);
    setTrail((t) => {
      if (!t) return t;
      const tail = t[t.length - 1]!;
      return Math.hypot(p[0] - tail[0], p[1] - tail[1]) < 3 ? t : [...t, p];
    });
  };
  const onPadUp = () => {
    if (!dragging) return;
    setGhost(trail);
    setTrail(null);
    settle();
  };
  const onPadKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 24 : 8) / scale;
    const [x, y] = posRef.current;
    const to: Record<string, Pt> = { ArrowLeft: [x - step, y], ArrowRight: [x + step, y], ArrowUp: [x, y - step], ArrowDown: [x, y + step] };
    const next = to[e.key];
    if (next) {
      e.preventDefault();
      move([clamp(next[0], 0, plan.w), clamp(next[1], 0, plan.h)]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      settle();
    }
  };

  /** A tap on the plan outside every area puts the pointer there and clears the choice. */
  const onPlanClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // A mirrored (synthetic) click carries no position; the paired device follows the URL instead.
    if (!e.nativeEvent.isTrusted || (e.target instanceof Element && e.target.closest('button'))) return;
    const box = e.currentTarget.getBoundingClientRect();
    move([clamp((e.clientX - box.left) / scale, 0, plan.w), clamp((e.clientY - box.top) / scale, 0, plan.h)]);
    settle();
  };

  // ── Status row ──
  let tone: 'idle' | 'moving' | 'selected';
  let name: string;
  let note: string;
  if (dragging) {
    tone = 'moving';
    name = under ? under.name : 'Corridor';
    note = overArea ? 'Release to select' : 'Keep dragging…';
  } else if (selected) {
    tone = 'selected';
    name = selected.name;
    note = '✓ Selected';
  } else {
    tone = 'idle';
    name = overArea ? overArea.name : under ? under.name : 'Corridor';
    note = overArea ? 'Tap or drag to select' : 'Not a reportable area';
  }

  const hx = pos[0] * scale;
  const hy = pos[1] * scale;
  const showLoupe = dragging || snapped !== null;
  const loupeX = hx - 84 - LOUPE / 2 < 4 ? hx + 84 : hx - 84;
  const loupeY = clamp(hy + 10, LOUPE / 2 + 4, Math.max(LOUPE / 2 + 4, size.h - LOUPE / 2 - 4));
  const marks = { selected: dragging ? null : selected, hover: dragging ? overArea : plan.shapes.find((s) => s.id === focusId) ?? null };
  const linePath = (points: Pt[]) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const finger = trail ? trail[trail.length - 1]! : null;
  const lifted = ghost ? ghost[ghost.length - 1]! : null;

  return (
    <VotePage
      title={title}
      back="/report"
      className="report-pinpoint"
      footer={
        selected && !dragging ? (
          <VoteButton to={`/report/${selected.id}`}>Report {splitAreaName(selected.name).short}</VoteButton>
        ) : (
          <VoteButton disabled>Confirm location</VoteButton>
        )
      }
    >
      {top}
      <div
        ref={canvas}
        className="report-plan"
        style={{ aspectRatio: `${plan.w} / ${plan.h}` }}
        onClick={onPlanClick}
      >
        <PlanArt plan={plan} {...marks} />
        <ul className="report-plan__areas" aria-label={`Areas on ${floor.label}`}>
          {plan.shapes.filter((s) => s.kind === 'area').map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="report-plan__area"
                style={{
                  left: `${(s.box.x / plan.w) * 100}%`,
                  top: `${(s.box.y / plan.h) * 100}%`,
                  width: `${(s.box.w / plan.w) * 100}%`,
                  height: `${(s.box.h / plan.h) * 100}%`,
                  clipPath: `polygon(${s.poly.map(([x, y]) => `${((x - s.box.x) / s.box.w) * 100}% ${((y - s.box.y) / s.box.h) * 100}%`).join(', ')})`,
                }}
                aria-label={s.name}
                aria-pressed={selected?.id === s.id}
                data-testid={`report-area-${s.id}`}
                onClick={() => choose(s)}
                onFocus={() => setFocusId(s.id)}
                onBlur={() => setFocusId(null)}
              />
            </li>
          ))}
        </ul>
        <img
          className={`report-plan__pointer${dragging ? '' : ' is-resting'}`}
          src="/assets/report/pointer.svg"
          alt=""
          width={49}
          height={53}
          style={{ transform: `translate(${hx - 22}px, ${hy - 20}px)` }}
          draggable={false}
        />
        {showLoupe && (
          <div className="report-loupe" style={{ left: loupeX - LOUPE / 2, top: loupeY - LOUPE / 2 }} aria-hidden="true">
            <div
              className="report-loupe__zoom"
              style={{ width: size.w, height: size.h, transform: `translate(${45 - hx * ZOOM}px, ${45 - hy * ZOOM}px) scale(${ZOOM})` }}
            >
              <PlanArt plan={plan} {...marks} />
            </div>
            <img className="report-loupe__cross" src="/assets/report/crosshair.svg" alt="" width={96} height={96} />
          </div>
        )}
        {snapped && (
          <p className="report-snap">
            <img src="/assets/report/icon-haptic.svg" alt="" width={14} height={14} />
            Snapped to {snapped}
          </p>
        )}
      </div>

      <p className={`report-readout report-readout--${tone}`} role="status">
        <span className="report-readout__dot" aria-hidden="true" />
        <span className="report-readout__name">{name}</span>
        <span className="report-readout__note">{note}</span>
      </p>

      <div
        className={`report-pad${dragging ? ' is-active' : ''}${!dragging && snapped ? ' is-done' : ''}`}
        tabIndex={0}
        role="group"
        aria-label="Trackpad. Drag here to move the pointer, or use the arrow keys and press Enter to select."
        data-pair-ignore
        data-testid="report-trackpad"
        onPointerDown={onPadDown}
        onPointerMove={onPadMove}
        onPointerUp={onPadUp}
        onPointerCancel={onPadUp}
        onKeyDown={onPadKey}
      >
        <div className="report-pad__hint">
          <img src="/assets/report/icon-drag.svg" alt="" width={28} height={28} />
          <p className="report-pad__title">Drag here to move the pointer</p>
          <p className="report-pad__sub">Release over an area to select it</p>
        </div>
        <svg className="report-pad__trail" aria-hidden="true">
          {trail && trail.length > 1 && <path className="report-pad__path" d={linePath(trail)} />}
          {finger && <circle className="report-pad__finger" cx={finger[0]} cy={finger[1]} r={19} />}
          {!trail && ghost && ghost.length > 1 && (
            <g opacity={0.4}>
              <path className="report-pad__path" d={linePath(ghost)} />
              {lifted && <circle className="report-pad__lift" cx={lifted[0]} cy={lifted[1]} r={14} />}
            </g>
          )}
        </svg>
      </div>
    </VotePage>
  );
}

export default function ReportBuildingPage() {
  const { buildingId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const q = useLiveQuery(() => api.campus.building(buildingId), [buildingId]);
  const building = q.data?.building;

  if (q.loading) {
    return (
      <VotePage title="Report" back="/report">
        <div className="report-state">
          <SkeletonGroup>
            <Skeleton width="50%" height={30} />
            <Skeleton height={290} radius={12} />
            <Skeleton height={196} radius={20} />
          </SkeletonGroup>
        </div>
      </VotePage>
    );
  }
  if (q.error || !building) {
    return (
      <VotePage title="Report" back="/report">
        <div className="report-state"><ErrorRetry error={q.error} onRetry={q.reload} /></div>
      </VotePage>
    );
  }

  const areaParam = params.get('area');
  const floor =
    building.floorPlans.find((f) => f.id === params.get('floor')) ??
    building.floorPlans.find((f) => f.areas.some((a) => a.id === areaParam)) ??
    building.floorPlans[0];
  if (!floor) {
    return (
      <VotePage title={building.name} back="/report">
        <div className="report-state">
          <EmptyState icon="map" title="No areas here yet" message="This building has no study or eating areas to report." />
        </div>
      </VotePage>
    );
  }
  const selectedId = floor.areas.find((a) => a.id === areaParam)?.id ?? null;
  const show = (next: { floor: string; area?: string }) => setParams(next, { replace: true });

  const select = (areaId: string | null) => {
    if (areaId !== selectedId) show(areaId ? { floor: floor.id, area: areaId } : { floor: floor.id });
  };

  return (
    <Pinpoint
      key={floor.id}
      title={building.name}
      floor={floor}
      selectedId={selectedId}
      onSelect={select}
      top={
        <div className="report-floors">
          <div className="report-floors__chips" role="group" aria-label="Floor">
            {building.floorPlans.map((f) => (
              <VoteChip key={f.id} selected={f.id === floor.id} onClick={() => show({ floor: f.id })}>{f.label}</VoteChip>
            ))}
          </div>
          {CAPTIONS[building.id] && <p className="report-floors__caption">{CAPTIONS[building.id]}</p>}
        </div>
      }
    />
  );
}
