// Shared types: entities and the request/response body of every endpoint in docs/API.md.
// Web and worker both import from here. All timestamps on the wire are ISO 8601 strings (UTC).

// ───────────────────────── Errors ─────────────────────────

export const ERROR_CODES = [
  'BAD_REQUEST', // 400 malformed body / params
  'UNAUTHENTICATED', // 401 no valid session
  'INVALID_PIN', // 401 wrong staff PIN
  'HKU_ONLY', // 403 signed in as guest, HKU member required
  'NOT_FOUND', // 404 unknown id or code
  'INVALID_CODE', // 400 wrong sign-in code
  'CODE_EXPIRED', // 400 sign-in code older than 10 minutes (or none requested)
  'TOO_MANY_ATTEMPTS', // 429 five wrong sign-in codes; request a new one
  'PAIR_CODE_IN_USE', // 409 pairing number belongs to a room that already has two devices
  'PAIR_GONE', // 410 pairing ended, expired or never existed
  'REPORT_TOO_SOON', // 409 same user + area within 30 minutes
  'INSUFFICIENT_POINTS', // 409 balance below reward cost
  'REWARD_LIMIT', // 409 reward already redeemed in the last 7 days
  'ALREADY_CLAIMED', // 409 offer already claimed by this user
  'OFFER_ENDED', // 409 offer past its validUntil date
  'ITEM_EXPIRED', // 409 wallet item past validUntil (staff redeem)
  'NOT_IMPLEMENTED', // 501 route stub
  'INTERNAL', // 500
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** The one error body shape, for every non-2xx response. */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    /** Optional machine-readable extras, documented per endpoint in docs/API.md. */
    details?: Record<string, string | number | boolean | null>;
  };
}

export interface OkResponse {
  ok: true;
}

// ───────────────────────── Users, auth, live ─────────────────────────

export type Role = 'hku' | 'guest';

export interface User {
  id: string;
  email: string;
  role: Role;
  /** null until the Setup screen has been completed. */
  displayName: string | null;
  startingPointId: string;
  createdAt: string;
}

export interface RequestCodeRequest {
  email: string;
}
export interface RequestCodeResponse {
  email: string; // normalised (trimmed, lower-case)
  role: Role; // role this email will get
  expiresAt: string;
  /** Demo mode: no email is sent, the code is returned and shown as a "Simulated email". */
  demoCode: string;
}

export interface VerifyCodeRequest {
  email: string;
  code: string;
}
export interface VerifyCodeResponse {
  user: User;
  /** true when the account was created by this call. */
  isNewUser: boolean;
}

export interface MeResponse {
  /** null when signed out (this endpoint never returns 401). */
  user: User | null;
}

export interface UpdateMeRequest {
  displayName: string; // 1–30 characters after trimming
}
export interface UserResponse {
  user: User;
}

/** Polled every 2.5 s. `version` increases on every data change anywhere in the app. */
export interface LiveResponse {
  version: number;
  /** Points balance of the signed-in user (0 when signed out or guest). */
  balance: number;
  /** Number of active wallet items of the signed-in user. */
  walletActiveCount: number;
  /** Id of the signed-in user, or null. Lets a client notice that its session has ended (e.g. after a demo reset). */
  userId: string | null;
  serverTime: string;
}

// ───────────────────────── Crowd ─────────────────────────

export type CrowdLevel = 1 | 2 | 3 | 4 | 5;
export type Noise = 'quiet' | 'moderate' | 'loud';

export interface CrowdReading {
  level: CrowdLevel;
  /** 'live' = from reports in the last 30 min; 'typical' = seeded value for this hour (show muted). */
  source: 'live' | 'typical';
  /** Reports in the last 30 minutes (0 when source is 'typical'). */
  reportCount: number;
  /** Age of the newest recent report in whole minutes; null when there is none. */
  newestMinutesAgo: number | null;
  /** Most common noise among recent reports; null when there is none. */
  noise: Noise | null;
}

/** A reading as the campus endpoints send it: the level plus the same weighted mean as a percentage. */
export interface AreaCrowd extends CrowdReading {
  /** 0–100: round(((mean - 1) / 4) * 80 + 10) of the weighted mean (or of the typical level). Level 1 = 10, 5 = 90. */
  percent: number;
}

// ───────────────────────── Campus ─────────────────────────

export type AreaType = 'study' | 'canteen' | 'other';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A point [x, y] in the coordinates of the map or floor plan it belongs to. */
export type PlanPoint = [number, number];

/** A building on the campus map: its outline (a polygon) and the bounding box of that outline. */
export interface MapRect extends Rect {
  points: PlanPoint[];
  /** Where the "you are here" dot goes when this building is the user's starting point. */
  pin: { x: number; y: number; label: 'left' | 'right' } | null;
}

/** Decorative campus-map shape, drawn in array order (roads: every casing first, then every surface). */
export type MapShape =
  | { kind: 'ground'; type: 'rect'; x: number; y: number; w: number; h: number }
  | { kind: 'green' | 'water'; type: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'road'; type: 'path'; d: string; width: number; casing: number };

export interface CampusMap {
  viewBox: [number, number]; // width, height
  paths: MapShape[];
}

export interface FloorRef {
  id: string;
  label: string; // "1/F", "G/F"
}

export interface BuildingSummary {
  id: string;
  name: string;
  shortName: string;
  lat: number;
  lng: number;
  mapRect: MapRect;
  /** Rounded mean of its areas' levels. */
  level: CrowdLevel;
  /** true when at least one of its areas has a live reading. */
  hasLive: boolean;
  areaCount: number;
  floors: FloorRef[];
  /** Rounded mean of its areas' `crowd.percent`. */
  percent: number;
  /** true when the building has an indoor map that may be opened (only Chi Wah Learning Commons). */
  indoor: boolean;
  /** Walk from the signed-in user's starting point; null when the endpoint has no user context. */
  walk: WalkEstimate | null;
}

export interface AreaSummary {
  id: string;
  name: string;
  type: AreaType;
  buildingId: string;
  buildingName: string;
  buildingShortName: string;
  floorId: string;
  floorLabel: string;
  quietZone: boolean;
  powerOutlets: boolean;
  groupTables: boolean;
  crowd: AreaCrowd;
  /** true when the area's building has an indoor map (see BuildingSummary.indoor). */
  indoor: boolean;
  /** Illustrative static outlet counts (seeded for Chi Wah areas only); null when not seeded. */
  outletsTotal: number | null;
  outletsFree: number | null;
}

export interface Fixture {
  id: string;
  name: string; // "Lift A", "WC" — not reportable
  rect: Rect;
}

export interface AreaOnPlan extends AreaSummary {
  /** Position on the floor plan; the bounding box of `points` when the area has an outline. */
  rect: Rect;
  /** Outline on a floor plan that has a `planImage`, in image coordinates; null on block plans. */
  points: PlanPoint[] | null;
  /** Where the level badge sits on an image plan; null = centre of `rect`. */
  badge: PlanPoint | null;
}

export interface FloorDetail extends FloorRef {
  planViewBox: [number, number];
  /** Picture of the floor (public URL) that the areas are drawn over; null = simple block plan. */
  planImage: string | null;
  /** One line shown under an image plan, e.g. which parts cannot be reported. */
  planNote: string | null;
  areas: AreaOnPlan[];
  fixtures: Fixture[];
}

export interface BuildingDetail extends BuildingSummary {
  walkSteps: string[];
  floorPlans: FloorDetail[];
}

export interface AreaDetail extends AreaOnPlan {
  /** Seeded levels for hours 8..22 Hong Kong time (15 values). */
  typical: CrowdLevel[];
  typicalStartHour: number; // 8
  /** Current Hong Kong hour 0–23; highlight this bar when within 8..22. */
  currentHour: number;
  /** Hong Kong hour (0–23) after which the seeded typical day stays at Light or below; null when it never gets busier than that. */
  emptiesAfterHour: number | null;
}

export interface CampusMapResponse {
  map: CampusMap;
  buildings: BuildingSummary[];
}
export interface AreasResponse {
  areas: AreaSummary[];
  /** The signed-in HKU member's reporting state; null for guests. */
  myReports: {
    pointsFromReportsToday: number;
    dailyCap: number;
    /** Area id -> when the user may report it again, for areas reported in the last 30 minutes. */
    cooldowns: Record<string, string>;
  } | null;
}
export interface BuildingDetailResponse {
  building: BuildingDetail;
}
export interface AreaDetailResponse {
  area: AreaDetail;
  /** The signed-in user's report eligibility for this area (null for guests). */
  myReport: {
    lastReportedAt: string | null;
    /** null when the user may report now. */
    nextAllowedAt: string | null;
    /** Points earned from reports today (Hong Kong time); at `dailyCap` a report earns 0. */
    pointsFromReportsToday: number;
    dailyCap: number;
  } | null;
  /** Up to 3 areas of the same type with a lower level, least busy first. */
  lessBusy: AreaSummary[];
  /** The user's starting point and the walk from it to the area's building. */
  from: StartingPoint;
  walk: WalkEstimate;
  /** How many other areas with an indoor map, at most a 10-minute walk away, currently have a lower `crowd.percent`. */
  quieterCount: number;
}

export interface StartingPoint {
  id: string;
  name: string;
  group: 'campus' | 'mtr';
  lat: number;
  lng: number;
  default: boolean;
  /** MTR exits only (Beyond Campus "Set location"): area id ("hku"), its name ("HKU"), exit letter ("B1") and what is at the exit. */
  area?: string;
  areaName?: string;
  exit?: string;
  exitNote?: string;
}

export interface WalkEstimate {
  metres: number;
  minutes: number;
  /** "~4 min · 300 m" / "~14 min · 1.1 km" */
  label: string;
}

export interface RouteResponse {
  area: AreaSummary;
  from: StartingPoint;
  walk: WalkEstimate;
  /** Building walk steps plus a final "Go to <floor> · <area>" step. */
  steps: string[];
  /** Server time + walk.minutes (ISO). */
  arrivesAt: string;
}

export interface StartingPointsResponse {
  startingPoints: StartingPoint[];
  currentId: string;
}
export interface SetStartingPointRequest {
  startingPointId: string;
}

// ───────────────────────── Reports and points ─────────────────────────

export interface Report {
  id: string;
  areaId: string;
  level: CrowdLevel;
  noise: Noise;
  note: string | null;
  createdAt: string;
}

export interface SubmitReportRequest {
  areaId: string;
  level: CrowdLevel;
  noise: Noise;
  note?: string; // optional, max 140 characters
}

/** Result of an accepted report; also what the "done" screen shows. */
export interface ReportResult {
  report: Report;
  pointsEarned: number; // 10, or 0 once the daily cap is reached
  capReached: boolean;
  pointsFromReportsToday: number;
  dailyCap: number;
  balance: number;
  /** The area with its level recomputed after this report. */
  area: AreaSummary;
}
export type SubmitReportResponse = ReportResult;

export interface LatestReportResponse {
  /** The user's most recent report for the area, or null. */
  result: ReportResult | null;
}

export type LedgerReason = 'welcome' | 'report' | 'redeem' | 'coupon_used';

export interface LedgerEntry {
  id: string;
  delta: number; // positive = earned, negative = spent
  reason: LedgerReason;
  /** Human-readable line, e.g. "Report · Study Room 3 · Zone F", "Redeemed · Café voucher HK$20". */
  label: string;
  /** Related id: area id, reward id or wallet item id; null for welcome. */
  ref: string | null;
  createdAt: string;
}

export interface LedgerResponse {
  balance: number;
  pointsFromReportsToday: number;
  dailyCap: number;
  /** Newest first, at most 50. */
  entries: LedgerEntry[];
}

// ───────────────────────── Rewards, offers, wallet ─────────────────────────

export interface Reward {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  terms: string;
  cost: number;
  category: 'food-drink' | 'printing' | 'campus-store';
  categoryLabel: string;
  kindLabel: string;
  valueLabel: string;
  validDays: number;
}

export interface RewardView extends Reward {
  /** true when the user is an HKU member, has enough points and is outside the 7-day limit. */
  canRedeem: boolean;
  /** Points missing (0 when enough). Drives the disabled "Need N more pts" button. */
  shortBy: number;
  /** Set when redeemed in the last 7 days: when it becomes available again. */
  nextAvailableAt: string | null;
}

export interface RewardsResponse {
  balance: number;
  rewards: RewardView[];
}
export interface RewardDetailResponse {
  balance: number;
  reward: RewardView;
}
export interface RedeemRewardResponse {
  item: WalletItem;
  balance: number;
}

export type WalletItemType = 'voucher' | 'coupon'; // voucher = redeemed reward, coupon = claimed offer
export type WalletItemStatus = 'active' | 'used' | 'expired';

export interface WalletItem {
  id: string;
  type: WalletItemType;
  /** Reward id (voucher) or offer id (coupon). */
  sourceId: string;
  title: string;
  subtitle: string;
  /** Coupons only: where it is used. */
  placeId: string | null;
  placeName: string | null;
  code: string; // UNIGO-XXXX-XXXX
  status: WalletItemStatus;
  validUntil: string;
  createdAt: string;
  usedAt: string | null;
  /** Points awarded to the holder when staff redeems it (5 for coupons, 0 for vouchers). */
  bonusPoints: number;
  terms: string[];
}

export interface WalletResponse {
  /** Newest first. The client splits Active vs Used & expired by `status`. */
  items: WalletItem[];
}
export interface WalletItemResponse {
  item: WalletItem;
}

export interface Offer {
  id: string;
  placeId: string;
  title: string;
  chipLabel: string;
  description: string;
  terms: string[];
  validUntil: string; // YYYY-MM-DD (Hong Kong date, inclusive)
  usableNote: string;
  bonusPoints: number;
}

/** available = can claim; in_wallet = claimed, not used; used; ended = past validUntil; locked = guest. */
export type OfferState = 'available' | 'in_wallet' | 'used' | 'ended' | 'locked';

export interface OfferView extends Offer {
  placeName: string;
  placePhoto: string | null;
  state: OfferState;
  /** The user's wallet item for this offer when state is in_wallet or used. */
  walletItemId: string | null;
}

export interface OffersResponse {
  offers: OfferView[];
}
export interface OfferResponse {
  offer: OfferView;
}
export interface ClaimOfferResponse {
  item: WalletItem;
  offer: OfferView;
}

// ───────────────────────── Beyond Campus ─────────────────────────

export type PlaceKind = 'food' | 'study';

export interface PriceBand {
  min: number;
  max: number;
  label: string; // "HK$51–100", "Free entry"
}

/** One day's opening periods: [open, close] as "HHMM" strings; [] = closed. */
export type DayHours = [string, string][];

export interface OpenStatus {
  isOpen: boolean;
  /** "Open · closes 10 pm" / "Closed · opens 12 pm" / "Closed · opens Mon 9 am" */
  label: string;
}

export interface PlaceSummary {
  id: string;
  name: string;
  kind: PlaceKind;
  category: string; // "Western · Burgers & pasta"
  priceBand: PriceBand;
  address: string;
  lat: number;
  lng: number;
  photo: string | null;
  hoursText: string;
  wifi: boolean;
  powerOutlets: boolean;
  walk: WalkEstimate; // from the starting point used for the request
  open: OpenStatus;
  offer: { id: string; chipLabel: string } | null;
  /** Promoted places are listed first, in catalogue order, with a "Promoted" label. */
  promoted: boolean;
  placeType: PlaceType;
}

export type PlaceType = 'restaurant' | 'cafe' | 'drinks' | 'library';
/** Budget filter: the place's price band. */
export type PriceFilter = 'free' | 'le50' | '51-100' | '101-200';

export interface PlaceDetail extends PlaceSummary {
  description: string;
  /** Index 0 = Monday … 6 = Sunday. */
  hours: DayHours[];
  hoursNote: string | null;
  tags: string[];
  /** Gallery for the place page, first photo first. One entry (`photo`) for most places; [] when there is none. */
  photos: string[];
  /** Photos of the menu for the menu preview screen; [] when there are none. */
  menuPhotos: string[];
  openriceUrl: string | null;
  mapsUrl: string | null;
  websiteUrl: string | null;
  offerDetail: OfferView | null;
  /** Which detail screen to draw: "venue" (photos, hours table, location) or "place" (compact Visit section). */
  detailLayout: 'venue' | 'place';
  /** Category line of the detail screen (may differ from the list card). */
  detailCategory: string;
  /** Whether the detail screen shows the price band. */
  detailShowPrice: boolean;
  /** Opening hours grouped for display: "Monday–Saturday" / "12–4:30 pm, 6–10 pm". */
  hoursRows: { label: string; value: string }[];
  /** Street shown on the area sketch, e.g. "Whitty Street". */
  streetName: string | null;
  /** Address without the district, e.g. "20 Whitty Street". */
  shortAddress: string;
  openriceMenuUrl: string | null;
  /** Google Maps walking directions from the request's starting point. */
  directionsUrl: string;
}

export type PlacesTab = 'all' | 'food' | 'study';

/** Query string of GET /api/beyond/places. Every field is optional. */
export interface PlacesQuery {
  tab?: PlacesTab;
  q?: string;
  maxWalk?: 5 | 10 | 15; // minutes
  budget?: 50 | 100 | 200; // HK$ ceiling: priceBand.max <= budget
  offer?: boolean;
  wifi?: boolean;
  power?: boolean;
  type?: PlaceType;
  price?: PriceFilter; // exact price band (le50 includes free)
  /** Starting point id; defaults to the user's saved one. */
  from?: string;
}

export interface PlacesResponse {
  /** Promoted places first (catalogue order), then nearest first. */
  places: PlaceSummary[];
  startingPoint: StartingPoint;
}
export interface PlaceDetailResponse {
  place: PlaceDetail;
  startingPoint: StartingPoint;
}

// ───────────────────────── Staff ─────────────────────────

export interface StaffPinRequest {
  pin: string;
}
export interface StaffCodeRequest {
  pin: string;
  code: string; // case-insensitive, with or without dashes
}

export interface StaffItem {
  code: string;
  type: WalletItemType;
  title: string;
  subtitle: string;
  placeName: string | null;
  holderName: string;
  status: WalletItemStatus;
  validUntil: string;
  usedAt: string | null;
  /** Points the holder gets when this is redeemed (5 for coupons, 0 for vouchers). */
  bonusPoints: number;
}

export interface StaffLookupResponse {
  item: StaffItem;
}
export interface StaffRedeemResponse {
  item: StaffItem; // status is 'used'
  /** true when the item had been redeemed before this call (idempotent repeat). */
  alreadyUsed: boolean;
}

// ───────────────────────── Demo tools ─────────────────────────

export interface DemoInfoResponse {
  staffPin: string;
  seededAt: string;
  version: number;
  counts: { users: number; reports: number; walletItems: number };
  /** Every area with its current reading, so the simulate form works signed out. */
  areas: AreaSummary[];
}

export interface DemoCode {
  email: string;
  code: string;
  createdAt: string;
  expiresAt: string;
  used: boolean;
}
export interface DemoCodesResponse {
  /** Newest first, at most 10. */
  codes: DemoCode[];
}

export interface DemoResetRequest {
  /** Keep accounts and sessions (their points, reports and wallet are still reset). Default false. */
  keepAccounts?: boolean;
}
export interface DemoResetResponse {
  ok: true;
  seededAt: string;
}

export interface DemoSimulateRequest {
  /** Area to report on; omit to pick random areas. */
  areaId?: string;
  /** Number of simulated reports, 1–20. Default 5. */
  count?: number;
  /** Force a level; omit for levels around each area's typical value. */
  level?: CrowdLevel;
}
export interface DemoSimulateResponse {
  created: number;
  /** The areas that received reports, with their new readings. */
  areas: AreaSummary[];
}

// ───────────────────────── Pair devices (routes/pair.ts) ─────────────────────────

/** `waiting`: one device is in the room; `paired`: both are, and events flow. */
export type PairStatus = 'waiting' | 'paired';

export interface PairJoinRequest {
  /** The 6-digit number typed on both devices. */
  code: string;
  /** Random id this browser keeps in localStorage. */
  deviceId: string;
}
export interface PairJoinResponse {
  pairId: string;
  status: PairStatus;
  /** When a waiting room stops accepting the second device; null once paired. */
  expiresAt: string | null;
  /** The caller's user after the session-sharing rule was applied. */
  user: User | null;
  /** Start polling events after this cursor. */
  cursor: number;
}

/** Both devices identify themselves like this on every pair call after joining. */
export interface PairMember {
  pairId: string;
  deviceId: string;
}

export interface PairEventsResponse {
  status: PairStatus;
  /** The other device's events with seq > `after`, oldest first. */
  events: PairEvent[];
  /** Pass as `after` on the next poll. */
  cursor: number;
  /** The user the other device is signed in as (null: signed out, or not there yet). */
  peerUserId: string | null;
  /** Milliseconds since the other device last polled; null while waiting. */
  peerSeenMsAgo: number | null;
}
export interface PairSendRequest extends PairMember {
  events: PairEvent[];
}
export interface PairAdoptResponse {
  user: User | null;
}

/**
 * How a mirrored element is found again on the other device (src/web/pair/target.ts).
 * `by`/`value` name it semantically, `nth`/`of` pick one of several matches, `chain` is the
 * nth-child route from <body> used when the semantic match is missing or ambiguous.
 */
export interface PairTarget {
  tag: string;
  by: 'testid' | 'id' | 'name' | 'href' | 'label' | 'text' | null;
  value: string;
  nth: number;
  of: number;
  chain: number[];
}

/** One mirrored action. `path` is the sender's route (pathname + search) when it happened. */
export type PairEvent =
  | { t: 'nav'; path: string; kind: 'push' | 'replace' | 'pop'; delta: number }
  | { t: 'scroll'; path: string; target: PairTarget | null; x: number; y: number }
  | { t: 'click'; path: string; target: PairTarget }
  | { t: 'input'; path: string; target: PairTarget; value: string; checked: boolean | null }
  | { t: 'key'; path: string; target: PairTarget | null; key: string }
  | { t: 'write'; method: string; path: string; body: string | null; status: number; json: unknown }
  | { t: 'hb'; path: string; inputMsAgo: number | null };
