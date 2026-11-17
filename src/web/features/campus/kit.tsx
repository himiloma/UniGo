// Pieces shared by the In Campus screens (her frames 01–06): crowd wording and colours, header, tab bar, pill.
import { Link, useNavigate } from 'react-router-dom';
import { CROWD_LABELS } from '../../../shared/constants';
import type { CrowdLevel } from '../../../shared/types';
import './explorer.css';

/** Her crowd colours, Empty → Full. */
export const CROWD_FILLS: Record<CrowdLevel, string> = { 1: '#CFE9DA', 2: '#B6DFC6', 3: '#F2DFA0', 4: '#EFB276', 5: '#E2806D' };

/** The word band of a percentage: 10 → 1 Empty, 30 → 2 Light, 50 → 3 Moderate, 70 → 4 Busy, 90 → 5 Full. */
export function crowdBand(percent: number): CrowdLevel {
  return Math.min(5, Math.max(1, Math.round((percent - 10) / 20) + 1)) as CrowdLevel;
}
export const crowdWord = (percent: number) => CROWD_LABELS[crowdBand(percent)];
/** "Busy 70%" */
export const crowdText = (percent: number) => `${crowdWord(percent)} ${percent}%`;
export const crowdFill = (percent: number) => CROWD_FILLS[crowdBand(percent)];

/** true when a failed query says the id does not exist. */
export const isNotFound = (error: unknown) => (error as { code?: string } | null | undefined)?.code === 'NOT_FOUND';

/** 9 -> "9am", 18 -> "6pm" */
export function hourText(hour: number): string {
  return `${hour % 12 || 12}${hour % 24 < 12 ? 'am' : 'pm'}`;
}

/** Coloured pill, "BUSY 70%" (or just the word). Ink follows her frames: white on the two warm colours, dark on the others. */
export function CrowdPill({ percent, withPercent = true, tall }: { percent: number; withPercent?: boolean; tall?: boolean }) {
  const band = crowdBand(percent);
  return (
    <span className={`campusx-pill${tall ? ' campusx-pill--tall' : ''}${band >= 4 ? '' : ' campusx-pill--dark'}`} style={{ background: CROWD_FILLS[band] }}>
      {withPercent ? crowdText(percent) : crowdWord(percent)}
    </span>
  );
}

/** "‹" + centred title. `back` is the parent route; with `history` the browser's previous entry is used when there is one. */
export function Header({ title, back, backLabel = 'Back', history }: { title: string; back: string; backLabel?: string; history?: boolean }) {
  const navigate = useNavigate();
  return (
    <header className="campusx-header">
      <Link
        className="campusx-header__back"
        to={back}
        aria-label={backLabel}
        onClick={(e) => {
          // React Router keeps the entry index in history.state.
          if (history && (window.history.state as { idx?: number } | null)?.idx) {
            e.preventDefault();
            navigate(-1);
          }
        }}
      >
        <span aria-hidden="true">‹</span>
      </Link>
      <h1 className="campusx-header__title">{title}</h1>
    </header>
  );
}

const TABS = [
  { to: '/campus', label: 'Map' },
  { to: '/report', label: 'Report' },
  { to: '/rewards', label: 'Rewards' },
  { to: '/profile', label: 'Me' },
] as const;

/** Bottom tab bar of frames 01 and 06; Map is the current tab on every In Campus screen. */
export function TabBar() {
  return (
    <nav className="campusx-tabs" aria-label="Main">
      {TABS.map((tab) => (
        <Link key={tab.to} to={tab.to} className="campusx-tabs__tab" aria-current={tab.to === '/campus' ? 'page' : undefined}>
          <span className="campusx-tabs__icon" aria-hidden="true" />
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** The five swatches of her legend. */
export function LegendSwatches() {
  return (
    <ul className="campusx-swatches" aria-label="Crowd levels">
      {([1, 2, 3, 4, 5] as CrowdLevel[]).map((level) => (
        <li key={level}>
          <span className="campusx-swatches__box" style={{ background: CROWD_FILLS[level] }} aria-hidden="true" />
          {CROWD_LABELS[level]}
        </li>
      ))}
    </ul>
  );
}

/** A slightly tilted block as on her maps: `points` are in the block's own box (w × h). */
export function TiltedShape({ w, h, points, fill, stroke = '#B9C2B4', strokeWidth = 1 }: {
  w: number; h: number; points: [number, number][]; fill: string; stroke?: string; strokeWidth?: number;
}) {
  return (
    <svg className="campusx-tilt" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={points.map((p) => p.join(',')).join(' ')} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
