// Live crowd readings for areas and buildings, shared by the campus, reports and demo routes.
import { CROWD_WINDOW_MINUTES, aggregateCrowd, buildingLevel, hkHour, typicalLevelAt, type ReportSample } from '../shared/crowd';
import { TYPICAL_START_HOUR } from '../shared/constants';
import type { AreaSummary, BuildingSummary, CrowdReading, Noise } from '../shared/types';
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

function toSummary({ area, floor, building }: AreaEntry, crowd: CrowdReading): AreaSummary {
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
  };
}

/** Every area with its current reading (live, or typical for this Hong Kong hour). */
export function allAreaSummaries(db: Db, now: number): AreaSummary[] {
  const samples = recentSamples(db, now);
  const hour = hkHour(now);
  return areaEntries.map((entry) =>
    toSummary(entry, aggregateCrowd(samples.get(entry.area.id) ?? [], typicalLevelAt(entry.area.typical, hour, TYPICAL_START_HOUR))),
  );
}

export function areaSummary(db: Db, areaId: string, now: number): AreaSummary | undefined {
  return findArea(areaId) ? allAreaSummaries(db, now).find((a) => a.id === areaId) : undefined;
}

/** Building card for the campus map; pass the result of allAreaSummaries(). */
export function buildingSummary(building: SeedBuilding, areas: AreaSummary[]): BuildingSummary {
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
  };
}
