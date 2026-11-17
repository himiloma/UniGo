// Live crowd readings for areas and buildings, shared by the campus, reports and demo routes.
import {
  CROWD_HALF_LIFE_MINUTES, CROWD_WINDOW_MINUTES, OUTLIER_DIFF, OUTLIER_MIN_OTHERS, OUTLIER_WEIGHT, aggregateCrowd, buildingLevel, hkHour,
  typicalLevelAt, type ReportSample,
} from '../shared/crowd';
import { TYPICAL_START_HOUR } from '../shared/constants';
import { walkEstimate } from '../shared/geo';
import type { AreaCrowd, AreaSummary, BuildingSummary, Noise } from '../shared/types';
import { areaEntries, findArea, type AreaEntry, type SeedBuilding } from './catalog';
import type { Db } from './db';

/** Recent report samples per area id, from one query. */
function recentSamples(db: Db, now: number): Map<string, ReportSample[]> {
  const rows = db.all<{ area_id: string; level: number; noise: Noise; created_at: number }>(
    'SELECT area_id, level, noise, created_at FROM reports WHERE created_at > ? AND created_at <= ?',
    now - CROWD_WINDOW_MINUTES * 60_000, now,
  );
  const byArea = new Map<string, ReportSample[]>();
  for (const r of rows) {
    const list = byArea.get(r.area_id) ?? [];
    list.push({ level: r.level, noise: r.noise, ageMinutes: (now - r.created_at) / 60_000 });
    byArea.set(r.area_id, list);
  }
  return byArea;
}

/** Seed fields that only the campus feature reads (illustrative outlet counts; which building has an indoor map). */
type SeedExtras = { outletsTotal?: number; outletsFree?: number; indoor?: boolean };
const extras = (seed: object): SeedExtras => seed as SeedExtras;

/** A 1..5 mean as her percentage: 1 -> 10, 3 -> 50, 5 -> 90. */
export function percentOfMean(mean: number): number {
  return Math.round(((Math.min(5, Math.max(1, mean)) - 1) / 4) * 80 + 10);
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** The weighted mean behind aggregateCrowd's level (same window, half-life and outlier rule); null without recent reports. */
function weightedMean(samples: ReportSample[]): number | null {
  const recent = samples.filter((s) => s.ageMinutes >= 0 && s.ageMinutes < CROWD_WINDOW_MINUTES);
  if (recent.length === 0) return null;
  let weightSum = 0;
  let levelSum = 0;
  recent.forEach((s, i) => {
    let weight = Math.pow(0.5, s.ageMinutes / CROWD_HALF_LIFE_MINUTES);
    const others = recent.filter((_, j) => j !== i).map((o) => o.level);
    if (others.length >= OUTLIER_MIN_OTHERS && Math.abs(s.level - median(others)) >= OUTLIER_DIFF) weight *= OUTLIER_WEIGHT;
    weightSum += weight;
    levelSum += weight * s.level;
  });
  return levelSum / weightSum;
}

/** Level, source and noise from aggregateCrowd, plus the percentage of the same weighted mean. */
function readCrowd(samples: ReportSample[], typicalLevel: number): AreaCrowd {
  const reading = aggregateCrowd(samples, typicalLevel);
  return { ...reading, percent: percentOfMean(weightedMean(samples) ?? reading.level) };
}

function toSummary({ area, floor, building }: AreaEntry, crowd: AreaCrowd): AreaSummary {
  return {
    id: area.id,
    name: area.name,
    type: area.type,
    buildingId: building.id,
    buildingName: building.name,
    buildingShortName: building.shortName,
    floorId: floor.id,
    floorLabel: floor.label,
    quietZone: area.quietZone,
    powerOutlets: area.powerOutlets,
    groupTables: area.groupTables,
    crowd,
    indoor: extras(building).indoor === true,
    outletsTotal: extras(area).outletsTotal ?? null,
    outletsFree: extras(area).outletsFree ?? null,
  };
}

/** Every area with its current reading (live, or typical for this Hong Kong hour). */
export function allAreaSummaries(db: Db, now: number): AreaSummary[] {
  const samples = recentSamples(db, now);
  const hour = hkHour(now);
  return areaEntries.map((entry) =>
    toSummary(entry, readCrowd(samples.get(entry.area.id) ?? [], typicalLevelAt(entry.area.typical, hour, TYPICAL_START_HOUR))),
  );
}

export function areaSummary(db: Db, areaId: string, now: number): AreaSummary | undefined {
  return findArea(areaId) ? allAreaSummaries(db, now).find((a) => a.id === areaId) : undefined;
}

/** Building card for the campus map; pass the result of allAreaSummaries(). `from`: where the walk estimate starts. */
export function buildingSummary(building: SeedBuilding, areas: AreaSummary[], from?: { lat: number; lng: number } | null): BuildingSummary {
  const own = areas.filter((a) => a.buildingId === building.id);
  return {
    id: building.id,
    name: building.name,
    shortName: building.shortName,
    lat: building.lat,
    lng: building.lng,
    mapRect: building.mapRect,
    level: buildingLevel(own.map((a) => a.crowd.level)),
    hasLive: own.some((a) => a.crowd.source === 'live'),
    areaCount: own.length,
    floors: building.floors.map((f) => ({ id: f.id, label: f.label })),
    percent: own.length ? Math.round(own.reduce((sum, a) => sum + a.crowd.percent, 0) / own.length) : 10,
    indoor: extras(building).indoor === true,
    walk: from ? walkEstimate(from, building) : null,
  };
}
