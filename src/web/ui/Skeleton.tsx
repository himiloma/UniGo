export interface SkeletonProps {
  /** CSS width; default 100%. */
  width?: number | string;
  /** CSS height; default 16px. */
  height?: number | string;
  /** CSS border radius; default 8px. */
  radius?: number | string;
}

/** One grey shimmer block. Put several inside <SkeletonGroup> so they are announced once. */
export function Skeleton({ width = '100%', height = 16, radius = 8 }: SkeletonProps) {
  return <span className="ui-skeleton" style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}

/** Loading placeholder for a whole screen section: announces "Loading" once and stacks its children. */
export function SkeletonGroup({ children, label = 'Loading' }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="ui-skeleton-group" role="status" aria-live="polite">
      <span className="visually-hidden">{label}…</span>
      {children}
    </div>
  );
}

/** Ready-made list placeholder: `rows` rows of tile + two lines. */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <SkeletonGroup>
      {Array.from({ length: rows }, (_, i) => (
        <div className="ui-skeleton-row" key={i}>
          <Skeleton width={44} height={44} radius={12} />
          <div className="ui-skeleton-row__lines">
            <Skeleton width="60%" height={18} />
            <Skeleton width="85%" height={13} />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}
