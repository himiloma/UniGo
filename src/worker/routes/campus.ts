// Campus routes: map, buildings, areas, area detail, walking route.
import { Hono } from 'hono';
import { DAILY_REPORT_POINTS_CAP, REPORT_COOLDOWN_MINUTES, TYPICAL_START_HOUR } from '../../shared/constants';
import { hkHour } from '../../shared/crowd';
import { walkEstimate } from '../../shared/geo';
import type {
  AreaDetailResponse, AreaType, AreasResponse, BuildingDetailResponse, CampusMapResponse, RouteResponse,
} from '../../shared/types';
import { buildings, campusMap, findArea, findBuilding, findStartingPoint } from '../catalog';
import { pointsFromReportsToday } from '../db';
import { badRequest, iso, notFound, requireUser, type AppEnv } from '../http';
import { allAreaSummaries, buildingSummary } from '../readings';
import { lastReportAt, recentReportTimes } from './reports';

export const campus = new Hono<AppEnv>();

const AREA_TYPES: readonly AreaType[] = ['study', 'canteen', 'other'];
const COOLDOWN_MS = REPORT_COOLDOWN_MINUTES * 60_000;

// GET /api/campus/map -> CampusMapResponse
campus.get('/campus/map', (c) => {
  requireUser(c);
  const areas = allAreaSummaries(c.var.db, c.var.now);
  return c.json<CampusMapResponse>({ map: campusMap, buildings: buildings.map((b) => buildingSummary(b, areas)) });
});

// GET /api/campus/areas -> AreasResponse  (?buildingId=&type=)
campus.get('/campus/areas', (c) => {
  const user = requireUser(c);
  const { db, now } = c.var;
  const buildingId = c.req.query('buildingId');
  const type = c.req.query('type');
  if (type && !AREA_TYPES.includes(type as AreaType)) throw badRequest('Unknown area type');
  const areas = allAreaSummaries(db, now).filter(
    (a) => (!buildingId || a.buildingId === buildingId) && (!type || a.type === type),
  );

  let myReports: AreasResponse['myReports'] = null;
  if (user.role === 'hku') {
    const cooldowns: Record<string, string> = {};
    for (const r of recentReportTimes(db, user.id, now)) cooldowns[r.areaId] = iso(r.at + COOLDOWN_MS);
    myReports = { pointsFromReportsToday: pointsFromReportsToday(db, user.id, now), dailyCap: DAILY_REPORT_POINTS_CAP, cooldowns };
  }
  return c.json<AreasResponse>({ areas, myReports });
});

// GET /api/campus/buildings/:buildingId -> BuildingDetailResponse
campus.get('/campus/buildings/:buildingId', (c) => {
  requireUser(c);
  const building = findBuilding(c.req.param('buildingId'));
  if (!building) throw notFound('Building');
  const areas = allAreaSummaries(c.var.db, c.var.now);
  const byId = new Map(areas.map((a) => [a.id, a]));
  return c.json<BuildingDetailResponse>({
    building: {
      ...buildingSummary(building, areas),
      walkSteps: building.walkSteps,
      floorPlans: building.floors.map((floor) => ({
        id: floor.id,
        label: floor.label,
        planViewBox: floor.planViewBox,
        planImage: floor.planImage ?? null,
        planNote: floor.planNote ?? null,
        areas: floor.areas.map((area) => ({ ...byId.get(area.id)!, rect: area.rect, points: area.points ?? null, badge: area.badge ?? null })),
        fixtures: floor.fixtures,
      })),
    },
  });
});

// GET /api/campus/areas/:areaId -> AreaDetailResponse
campus.get('/campus/areas/:areaId', (c) => {
  const user = requireUser(c);
  const { db, now } = c.var;
  const entry = findArea(c.req.param('areaId'));
  if (!entry) throw notFound('Area');
  const areas = allAreaSummaries(db, now);
  const summary = areas.find((a) => a.id === entry.area.id)!;

  let myReport: AreaDetailResponse['myReport'] = null;
  if (user.role === 'hku') {
    const last = lastReportAt(db, user.id, summary.id);
    const next = last === null ? null : last + COOLDOWN_MS;
    myReport = {
      lastReportedAt: last === null ? null : iso(last),
      nextAllowedAt: next !== null && next > now ? iso(next) : null,
      pointsFromReportsToday: pointsFromReportsToday(db, user.id, now),
      dailyCap: DAILY_REPORT_POINTS_CAP,
    };
  }

  // Same type, strictly less busy; least busy first, same building first on ties (sort is stable).
  const sameBuildingFirst = (id: string) => (id === summary.buildingId ? 0 : 1);
  const lessBusy = areas
    .filter((a) => a.id !== summary.id && a.type === summary.type && a.crowd.level < summary.crowd.level)
    .sort((a, b) => a.crowd.level - b.crowd.level || sameBuildingFirst(a.buildingId) - sameBuildingFirst(b.buildingId))
    .slice(0, 3);

  return c.json<AreaDetailResponse>({
    area: {
      ...summary,
      rect: entry.area.rect,
      points: entry.area.points ?? null,
      badge: entry.area.badge ?? null,
      typical: entry.area.typical,
      typicalStartHour: TYPICAL_START_HOUR,
      currentHour: hkHour(now),
    },
    myReport,
    lessBusy,
  });
});

// GET /api/campus/areas/:areaId/route -> RouteResponse  (?from=startingPointId)
campus.get('/campus/areas/:areaId/route', (c) => {
  const user = requireUser(c);
  const entry = findArea(c.req.param('areaId'));
  if (!entry) throw notFound('Area');
  const from = findStartingPoint(c.req.query('from') || user.startingPointId);
  if (!from) throw badRequest('Unknown starting point');
  const area = allAreaSummaries(c.var.db, c.var.now).find((a) => a.id === entry.area.id)!;
  return c.json<RouteResponse>({
    area,
    from,
    walk: walkEstimate(from, entry.building),
    steps: [...entry.building.walkSteps, `Go to ${entry.floor.label} · ${entry.area.name}`],
  });
});
