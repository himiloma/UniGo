// Campus routes: map, buildings, areas, area detail, walking route.
// STUB: every handler answers 501 NOT_IMPLEMENTED. The owning feature agent fills them in;
// keep the export name and the paths — they are the contract in docs/API.md.
import { Hono } from 'hono';
import { notImplemented, type AppEnv } from '../http';

export const campus = new Hono<AppEnv>();

// GET /api/campus/map -> CampusMapResponse
campus.get('/campus/map', () => {
  throw notImplemented();
});

// GET /api/campus/areas -> AreasResponse  (?buildingId=&type=)
campus.get('/campus/areas', () => {
  throw notImplemented();
});

// GET /api/campus/buildings/:buildingId -> BuildingDetailResponse
campus.get('/campus/buildings/:buildingId', () => {
  throw notImplemented();
});

// GET /api/campus/areas/:areaId -> AreaDetailResponse
campus.get('/campus/areas/:areaId', () => {
  throw notImplemented();
});

// GET /api/campus/areas/:areaId/route -> RouteResponse  (?from=startingPointId)
campus.get('/campus/areas/:areaId/route', () => {
  throw notImplemented();
});
