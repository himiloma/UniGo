// Filter state of the In Campus list, kept in the URL of /campus (frames 01–03).
import type { AreaSummary, BuildingSummary } from '../../../shared/types';

export const TYPE_OPTIONS = [
  { value: 'study', label: 'Study space' },
  { value: 'canteen', label: 'Canteen' },
  { value: 'sports', label: 'Sports' },
  { value: 'printing', label: 'Printing' },
] as const;
export type TypeValue = (typeof TYPE_OPTIONS)[number]['value'];

export const MUST_HAVES = [
  { param: 'quiet', label: 'Quiet', test: (a: AreaSummary) => a.quietZone },
  { param: 'power', label: 'Power outlet', test: (a: AreaSummary) => a.powerOutlets },
  { param: 'group', label: 'Group table', test: (a: AreaSummary) => a.groupTables },
] as const;

export const WALK_MIN = 3;
export const WALK_MAX = 10;

export type Sort = 'walk' | 'quiet' | 'outlets';

export interface Filters {
  /** null = any type. Study space is her default. */
  type: TypeValue | null;
  musts: Record<(typeof MUST_HAVES)[number]['param'], boolean>;
  walk: number;
  sort: Sort;
  /** "See N quieter places": only areas less crowded than this one. */
  quieterThan: string | null;
}

export function readFilters(params: URLSearchParams): Filters {
  const rawType = params.get('type');
  const type = rawType === null ? 'study' : TYPE_OPTIONS.find((t) => t.value === rawType)?.value ?? null;
  const walk = Number(params.get('walk'));
  const sort = params.get('sort');
  return {
    type,
    musts: { quiet: params.get('quiet') === '1', power: params.get('power') === '1', group: params.get('group') === '1' },
    walk: Number.isInteger(walk) && walk >= WALK_MIN && walk <= WALK_MAX ? walk : WALK_MAX,
    sort: sort === 'quiet' || sort === 'outlets' ? sort : 'walk',
    quieterThan: params.get('quieter'),
  };
}

/** Sports and Printing are places, not study areas: they match by the name of the area or of its building. */
function matchesType(area: AreaSummary, type: TypeValue | null): boolean {
  if (type === null) return true;
  if (type === 'study' || type === 'canteen') return area.type === type;
  const text = `${area.name} ${area.buildingName}`.toLowerCase();
  return text.includes(type === 'sports' ? 'sport' : 'print');
}

/**
 * The places the list may show: only areas of a building with an indoor map (Chi Wah),
 * narrowed by the filters. `walkOf` gives the walk in minutes to an area's building.
 */
export function applyFilters(areas: AreaSummary[], buildings: BuildingSummary[], f: Filters): { area: AreaSummary; walk: number }[] {
  const walkOf = new Map(buildings.map((b) => [b.id, b.walk?.minutes ?? 0]));
  const base = f.quieterThan ? areas.find((a) => a.id === f.quieterThan) : undefined;
  const rows = areas
    .filter((a) => a.indoor)
    .map((area) => ({ area, walk: walkOf.get(area.buildingId) ?? 0 }))
    .filter(({ area, walk }) =>
      walk <= f.walk
      && (base ? area.id !== base.id && area.crowd.percent < base.crowd.percent : matchesType(area, f.type) && MUST_HAVES.every((m) => !f.musts[m.param] || m.test(area))));
  const byCrowd = (a: AreaSummary, b: AreaSummary) => a.crowd.percent - b.crowd.percent;
  return rows.sort((a, b) =>
    f.sort === 'quiet' ? byCrowd(a.area, b.area)
      : f.sort === 'outlets' ? (b.area.outletsFree ?? -1) - (a.area.outletsFree ?? -1) || byCrowd(a.area, b.area)
        : a.walk - b.walk || byCrowd(a.area, b.area));
}

/** "Quiet · Power outlet · under 10 min walk" */
export function describeFilters(f: Filters, areas: AreaSummary[]): string {
  const base = f.quieterThan ? areas.find((a) => a.id === f.quieterThan) : undefined;
  const parts = base ? [`Quieter than ${base.name}`] : MUST_HAVES.filter((m) => f.musts[m.param]).map((m) => m.label as string);
  return [...parts, `under ${f.walk} min walk`].join(' · ');
}
