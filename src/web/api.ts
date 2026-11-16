// Typed client for every endpoint in docs/API.md. Pages call `api.*`; they never call fetch().
import type {
  ApiErrorBody, AreaDetailResponse, AreaType, AreasResponse, BuildingDetailResponse, CampusMapResponse, ClaimOfferResponse,
  DemoCodesResponse, DemoInfoResponse, DemoResetRequest, DemoResetResponse, DemoSimulateRequest, DemoSimulateResponse, ErrorCode,
  LatestReportResponse, LedgerResponse, LiveResponse, MeResponse, OfferResponse, OffersResponse, OkResponse, PlaceDetailResponse,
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

async function request<T>(method: string, path: string, opts: { body?: object; query?: Query } = {}): Promise<T> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(opts.query ?? {})) {
    if (value === undefined || value === false || value === '') continue;
    params.set(key, value === true ? '1' : String(value));
  }
  const url = `/api${path}${params.size ? `?${params}` : ''}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError('INTERNAL', "Can't reach UniGo. Check your connection and try again.", 0);
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (data as ApiErrorBody | null)?.error;
    if (error?.code === 'UNAUTHENTICATED') onUnauthenticated?.();
    throw new ApiError(error?.code ?? 'INTERNAL', error?.message ?? 'Something went wrong. Please try again.', res.status, error?.details);
  }
  return data as T;
}

const get = <T>(path: string, query?: Query) => request<T>('GET', path, { query });
const post = <T>(path: string, body?: object) => request<T>('POST', path, { body });
const id = encodeURIComponent;

export const api = {
  auth: {
    requestCode: (email: string) => post<RequestCodeResponse>('/auth/request-code', { email }),
    verify: (email: string, code: string) => post<VerifyCodeResponse>('/auth/verify', { email, code }),
    signOut: () => post<OkResponse>('/auth/signout'),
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
  demo: {
    info: () => get<DemoInfoResponse>('/demo/info'),
    codes: () => get<DemoCodesResponse>('/demo/codes'),
    reset: (body: DemoResetRequest = {}) => post<DemoResetResponse>('/demo/reset', body),
    simulate: (body: DemoSimulateRequest = {}) => post<DemoSimulateResponse>('/demo/simulate', body),
  },
};
