// Static catalogue: the seed JSON files, typed and indexed. Bundled into the Worker at build time.
// Catalogue data (buildings, areas, rewards, places, offers, starting points) never changes at
// runtime, so it is NOT copied into SQLite; only mutable state lives in the database (see db.ts).
import campusJson from '../../seed/campus.json';
import rewardsJson from '../../seed/rewards.json';
import placesJson from '../../seed/places.json';
import offersJson from '../../seed/offers.json';
import startingPointsJson from '../../seed/startingPoints.json';
import type {
  AreaType, CampusMap, CrowdLevel, DayHours, Fixture, MapRect, Noise, Offer, PlaceKind, PlanPoint, PriceBand, Rect, Reward,
  StartingPoint,
} from '../shared/types';

export interface SeedArea {
  id: string;
  name: string;
  type: AreaType;
  quietZone: boolean;
  powerOutlets: boolean;
  groupTables: boolean;
  rect: Rect;
  points?: PlanPoint[]; // outline on a floor with a planImage
  badge?: PlanPoint;
  typical: CrowdLevel[]; // hours 8..22 HKT
  seedReports: { minutesAgo: number; level: CrowdLevel; noise: Noise }[];
}
export interface SeedFloor {
  id: string;
  label: string;
  planViewBox: [number, number];
  planImage?: string;
  planNote?: string;
  areas: SeedArea[];
  fixtures: Fixture[];
}
export interface SeedBuilding {
  id: string;
  name: string;
  shortName: string;
  lat: number;
  lng: number;
  mapRect: MapRect;
  walkSteps: string[];
  floors: SeedFloor[];
}
export interface SeedPlace {
  id: string;
  name: string;
  kind: PlaceKind;
  category: string;
  priceBand: PriceBand;
  address: string;
  lat: number;
  lng: number;
  hours: DayHours[]; // index 0 = Monday
  hoursText: string;
  hoursNote: string | null;
  description: string;
  tags: string[];
  wifi: boolean;
  powerOutlets: boolean;
  photo: string | null;
  /** Gallery photos for the place page; when absent the gallery is just `photo`. */
  photos?: string[];
  /** Photos of the menu, shown on /beyond/places/:placeId/menu. */
  menuPhotos?: string[];
  openriceUrl: string | null;
  mapsUrl: string | null;
  websiteUrl: string | null;
  offerId: string | null;
}
/** An area together with the floor and building that contain it. */
export interface AreaEntry {
  area: SeedArea;
  floor: SeedFloor;
  building: SeedBuilding;
}

const campus = campusJson as unknown as { map: CampusMap; buildings: SeedBuilding[] };

export const campusMap: CampusMap = campus.map;
export const buildings: SeedBuilding[] = campus.buildings;
export const rewards = rewardsJson as unknown as Reward[];
export const places = placesJson as unknown as SeedPlace[];
export const offers = offersJson as unknown as Offer[];
export const startingPoints = startingPointsJson as unknown as StartingPoint[];

export const areaEntries: AreaEntry[] = buildings.flatMap((building) =>
  building.floors.flatMap((floor) => floor.areas.map((area) => ({ area, floor, building }))),
);

const areaIndex = new Map(areaEntries.map((e) => [e.area.id, e]));

export const findBuilding = (id: string) => buildings.find((b) => b.id === id);
export const findArea = (id: string) => areaIndex.get(id);
export const findReward = (id: string) => rewards.find((r) => r.id === id);
export const findPlace = (id: string) => places.find((p) => p.id === id);
export const findOffer = (id: string) => offers.find((o) => o.id === id);
export const findStartingPoint = (id: string) => startingPoints.find((s) => s.id === id);
export const defaultStartingPoint: StartingPoint = startingPoints.find((s) => s.default) ?? startingPoints[0]!;
