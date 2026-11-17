// Typed client for every endpoint in docs/API.md. Pages call `api.*`; they never call fetch().
import type {
  ApiErrorBody, AreaDetailResponse, AreaType, AreasResponse, BuildingDetailResponse, CampusMapResponse, ClaimOfferResponse,
  DemoCodesResponse, DemoInfoResponse, DemoResetRequest, DemoResetResponse, DemoSimulateRequest, DemoSimulateResponse, ErrorCode,
  LatestReportResponse, LedgerResponse, LiveResponse, MeResponse, OfferResponse, OffersResponse, OkResponse, PairAdoptResponse,
  PairEvent, PairEventsResponse, PairJoinResponse, PairMember, PlaceDetailResponse,
  PlacesQuery, PlacesResponse, RedeemRewardResponse, RequestCodeResponse, RewardDetailResponse, RewardsResponse, RouteResponse,
  StaffLookupResponse, StaffRedeemResponse, StartingPointsResponse, SubmitReportRequest, SubmitReportResponse, UserResponse,
  VerifyCodeResponse, WalletItemResponse, WalletResponse,
} from '../shared/types';

/** Thrown by every api.* call on a non-2xx response or a network failure (`status` 0). */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: number,
    readonly details?: ApiErrorBody['error']['details'],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Message safe to show to the user for any thrown value. */
export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Something went wrong. Please try again.';
}

type Query = Record<string, string | number | boolean | undefined>;

let onUnauthenticated: (() => void) | null = null;
/** The session provider registers this so a 401 anywhere signs the UI out. */
export function setUnauthenticatedHandler(handler: (() => void) | null): void {
  onUnauthenticated = handler;
}

/** What one HTTP call came back with. `status` 0 = the request never got an answer. */
export interface WriteOutcome {
  status: number;
  json: unknown;
}
export interface WriteCall {
  method: string;
  /** Full request path including `/api` and the query string. */
  path: string;
  /** The JSON body as sent, or null. */
  body: string | null;
}

/**
 * Pair devices (src/web/pair): while two devices mirror each other, a write must reach the server
 * once. The device the user touched sends it and publishes the outcome; the device replaying that
 * action does not send, it waits for the published outcome and continues exactly as if its own
 * request had returned it.
 */
export interface WriteMirror {
  /** true while this device is replaying the other device's actions. */
  isFollowing(): boolean;
  /** Follower: the outcome the other device published for this call. Rejects if none arrives. */
  awaitOutcome(call: WriteCall): Promise<WriteOutcome>;
  /** Originator: tell the other device how the call went. */
  publish(call: WriteCall, outcome: WriteOutcome): void;
}
let writeMirror: WriteMirror | null = null;
export function setWriteMirror(mirror: WriteMirror | null): void {
  writeMirror = mirror;
}

// Writes each device always sends itself: the pair channel, sign-out (it clears this browser's own
// cookie) and the staff PIN / code look-ups, which change nothing and may run again after a reload.
const NEVER_MIRRORED = /^\/api\/(pair\/|auth\/(signout|demo)$|staff\/(pin|lookup)$)/;

async function send(call: WriteCall): Promise<WriteOutcome> {
  try {
    const res = await fetch(call.path, {
      method: call.method,
      credentials: 'same-origin',
      headers: call.body ? { 'Content-Type': 'application/json' } : undefined,
      body: call.body ?? undefined,
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return { status: 0, json: null };
  }
}

async function request<T>(method: string, path: string, opts: { body?: object; query?: Query } = {}): Promise<T> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(opts.query ?? {})) {
    if (value === undefined || value === false || value === '') continue;
    params.set(key, value === true ? '1' : String(value));
  }
  const call: WriteCall = {
    method,
    path: `/api${path}${params.size ? `?${params}` : ''}`,
    body: opts.body ? JSON.stringify(opts.body) : null,
  };

  const mirror = method !== 'GET' && !NEVER_MIRRORED.test(call.path) ? writeMirror : null;
  let outcome: WriteOutcome;
  if (mirror?.isFollowing()) {
    try {
      outcome = await mirror.awaitOutcome(call);
    } catch {
      throw new ApiError('INTERNAL', "The paired device didn't confirm this action. Try it again there.", 0);
    }
  } else {
    outcome = await send(call);
    mirror?.publish(call, outcome);
  }

  const { status, json } = outcome;
  if (status === 0) throw new ApiError('INTERNAL', "Can't reach UniGo. Check your connection and try again.", 0);
  if (status < 200 || status >= 300) {
    const error = (json as ApiErrorBody | null)?.error;
    if (error?.code === 'UNAUTHENTICATED') onUnauthenticated?.();
    throw new ApiError(error?.code ?? 'INTERNAL', error?.message ?? 'Something went wrong. Please try again.', status, error?.details);
  }
  return json as T;
}

const get = <T>(path: string, query?: Query) => request<T>('GET', path, { query });
const post = <T>(path: string, body?: object) => request<T>('POST', path, { body });
const id = encodeURIComponent;

export const api = {
  auth: {
    requestCode: (email: string) => post<RequestCodeResponse>('/auth/request-code', { email }),
    verify: (email: string, code: string) => post<VerifyCodeResponse>('/auth/verify', { email, code }),
    signOut: () => post<OkResponse>('/auth/signout'),
    /** One-tap demo entry: creates a fresh HKU student account and signs in. */
    demo: () => post<VerifyCodeResponse>('/auth/demo'),
  },
  me: {
    get: () => get<MeResponse>('/me'),
    update: (displayName: string) => request<UserResponse>('PATCH', '/me', { body: { displayName } }),
    setStartingPoint: (startingPointId: string) => request<UserResponse>('PUT', '/me/starting-point', { body: { startingPointId } }),
  },
  live: () => get<LiveResponse>('/live'),
  points: {
    ledger: () => get<LedgerResponse>('/points/ledger'),
  },
  startingPoints: () => get<StartingPointsResponse>('/starting-points'),
  campus: {
    map: () => get<CampusMapResponse>('/campus/map'),
    areas: (query: { buildingId?: string; type?: AreaType } = {}) => get<AreasResponse>('/campus/areas', query),
    building: (buildingId: string) => get<BuildingDetailResponse>(`/campus/buildings/${id(buildingId)}`),
    area: (areaId: string) => get<AreaDetailResponse>(`/campus/areas/${id(areaId)}`),
    route: (areaId: string, from?: string) => get<RouteResponse>(`/campus/areas/${id(areaId)}/route`, { from }),
  },
  reports: {
    submit: (body: SubmitReportRequest) => post<SubmitReportResponse>('/reports', body),
    latest: (areaId: string) => get<LatestReportResponse>('/reports/latest', { areaId }),
  },
  rewards: {
    list: () => get<RewardsResponse>('/rewards'),
    get: (rewardId: string) => get<RewardDetailResponse>(`/rewards/${id(rewardId)}`),
    redeem: (rewardId: string) => post<RedeemRewardResponse>(`/rewards/${id(rewardId)}/redeem`),
  },
  wallet: {
    list: () => get<WalletResponse>('/wallet'),
    get: (itemId: string) => get<WalletItemResponse>(`/wallet/${id(itemId)}`),
  },
  beyond: {
    places: (query: PlacesQuery = {}) => get<PlacesResponse>('/beyond/places', { ...query }),
    place: (placeId: string, from?: string) => get<PlaceDetailResponse>(`/beyond/places/${id(placeId)}`, { from }),
  },
  offers: {
    list: () => get<OffersResponse>('/offers'),
    get: (offerId: string) => get<OfferResponse>(`/offers/${id(offerId)}`),
    claim: (offerId: string) => post<ClaimOfferResponse>(`/offers/${id(offerId)}/claim`),
  },
  staff: {
    checkPin: (pin: string) => post<OkResponse>('/staff/pin', { pin }),
    lookup: (pin: string, code: string) => post<StaffLookupResponse>('/staff/lookup', { pin, code }),
    redeem: (pin: string, code: string) => post<StaffRedeemResponse>('/staff/redeem', { pin, code }),
  },
  /** Pair devices (docs/API.md). `member` = { pairId, deviceId } from the join. */
  pair: {
    join: (code: string, deviceId: string) => post<PairJoinResponse>('/pair/join', { code, deviceId }),
    events: (member: PairMember, after: number) => get<PairEventsResponse>('/pair/events', { ...member, after }),
    send: (member: PairMember, events: PairEvent[]) => post<OkResponse>('/pair/events', { ...member, events }),
    adopt: (member: PairMember) => post<PairAdoptResponse>('/pair/adopt', member),
    leave: (member: PairMember) => post<OkResponse>('/pair/leave', member),
  },
  demo: {
    info: () => get<DemoInfoResponse>('/demo/info'),
    codes: () => get<DemoCodesResponse>('/demo/codes'),
    reset: (body: DemoResetRequest = {}) => post<DemoResetResponse>('/demo/reset', body),
    simulate: (body: DemoSimulateRequest = {}) => post<DemoSimulateResponse>('/demo/simulate', body),
  },
};
