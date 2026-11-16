import { CROWD_LABELS } from '../../shared/constants';
import type { CrowdLevel } from '../../shared/types';

export interface CrowdBadgeProps {
  level: CrowdLevel;
  /** true for a 'typical' reading (reading.source === 'typical'): muted, dashed outline. */
  typical?: boolean;
  /** sm = list rows, md = default, lg = area detail headline. */
  size?: 'sm' | 'md' | 'lg';
}

/** The crowd level, always as number + word + colour (DECISIONS §5). */
export function CrowdBadge({ level, typical = false, size = 'md' }: CrowdBadgeProps) {
  return (
    <span
      className={`ui-crowd ui-crowd--${size}${typical ? ' ui-crowd--typical' : ''}`}
      style={{ '--crowd': `var(--c-crowd-${level})` } as React.CSSProperties}
    >
      <span className="ui-crowd__num">{level}</span>
      <span className="ui-crowd__word">{CROWD_LABELS[level]}</span>
      {typical && <span className="visually-hidden"> (typical for this time)</span>}
    </span>
  );
}
