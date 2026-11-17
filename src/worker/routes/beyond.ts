// Beyond Campus routes: places, place detail, offers, claim.
import { Hono } from 'hono';
import { haversineMetres } from '../../shared/geo';
import type {
  ClaimOfferResponse, OfferResponse, OffersResponse, PlaceDetailResponse, PlacesResponse, PlacesTab, PlaceType, PriceBand, PriceFilter,
  StartingPoint,
} from '../../shared/types';
import { defaultStartingPoint, findOffer, findPlace, findStartingPoint, offers, places as catalogPlaces } from '../catalog';
import { bumpVersion } from '../db';
import { ApiError, badRequest, notFound, requireHku, requireUser, type AppEnv, type Ctx } from '../http';
import { findClaim, offerEndsAt, offerView, placeDetail, placeSummary, type SeedPlace } from '../places';
import { createWalletItem } from '../walletItems';

export const beyond = new Hono<AppEnv>();

const TABS: readonly PlacesTab[] = ['all', 'food', 'study'];
const MAX_WALKS = [5, 10, 15];
const BUDGETS = [50, 100, 200];
const TYPES: readonly PlaceType[] = ['restaurant', 'cafe', 'drinks', 'library'];
const PRICES: Record<PriceFilter, (band: PriceBand) => boolean> = {
  free: (band) => band.max === 0,
  le50: (band) => band.max <= 50,
  '51-100': (band) => band.min >= 51 && band.max <= 100,
  '101-200': (band) => band.min >= 101 && band.max <= 200,
};
const places = catalogPlaces as SeedPlace[];

/** Optional query param restricted to a fixed set of words. */
function word<T extends string>(c: Ctx, name: string, allowed: readonly T[]): T | null {
  const raw = c.req.query(name);
  if (raw === undefined || raw === '') return null;
  if (!allowed.includes(raw as T)) throw badRequest(`${name} must be one of ${allowed.join(', ')}`);
  return raw as T;
}

/** Optional numeric query param restricted to a fixed set of values. */
function choice(c: Ctx, name: string, allowed: number[]): number | null {
  const raw = c.req.query(name);
  if (raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!allowed.includes(n)) throw badRequest(`${name} must be one of ${allowed.join(', ')}`);
  return n;
}

/** Optional on/off query param: "1" / "true" switch it on. */
function flag(c: Ctx, name: string): boolean {
  const raw = c.req.query(name);
  if (raw === undefined || raw === '' || raw === '0' || raw === 'false') return false;
  if (raw === '1' || raw === 'true') return true;
  throw badRequest(`${name} must be 1 when set`);
}

/** `?from=` when given, otherwise the user's saved starting point. */
function startingPointFor(c: Ctx, savedId: string): StartingPoint {
  const fromId = c.req.query('from');
  if (!fromId) return findStartingPoint(savedId) ?? defaultStartingPoint;
  const from = findStartingPoint(fromId);
  if (!from) throw badRequest('Unknown starting point');
  return from;
}

// GET /api/beyond/places -> PlacesResponse  (query: PlacesQuery)
beyond.get('/beyond/places', (c) => {
  const user = requireUser(c);
  const tab = (c.req.query('tab') || 'all') as PlacesTab;
  if (!TABS.includes(tab)) throw badRequest('Unknown tab');
  const q = (c.req.query('q') ?? '').trim().toLowerCase();
  const maxWalk = choice(c, 'maxWalk', MAX_WALKS);
  const budget = choice(c, 'budget', BUDGETS);
  const offerOnly = flag(c, 'offer');
  const wifi = flag(c, 'wifi');
  const power = flag(c, 'power');
  const type = word(c, 'type', TYPES);
  const price = word(c, 'price', Object.keys(PRICES) as PriceFilter[]);
  const from = startingPointFor(c, user.startingPointId);

  const matches = places
    .filter((p) => tab === 'all' || p.kind === tab)
    .filter((p) => !q || [p.name, p.category, ...p.tags].some((text) => text.toLowerCase().includes(q)))
    .filter((p) => budget === null || p.priceBand.max <= budget)
    .filter((p) => !offerOnly || (p.offerId !== null && findOffer(p.offerId) !== undefined))
    .filter((p) => !wifi || p.wifi)
    .filter((p) => !power || p.powerOutlets)
    .filter((p) => price === null || PRICES[price](p.priceBand))
    .map((p, order) => ({ order, metres: haversineMetres(from, p), summary: placeSummary(p, from, c.var.now) }))
    .filter((p) => type === null || p.summary.placeType === type)
    .filter((p) => maxWalk === null || p.summary.walk.minutes <= maxWalk)
    // Promoted places lead in catalogue order; the rest follow nearest first.
    .sort((a, b) =>
      Number(b.summary.promoted) - Number(a.summary.promoted)
      || (a.summary.promoted ? a.order - b.order : a.metres - b.metres || a.summary.name.localeCompare(b.summary.name)));

  return c.json<PlacesResponse>({ places: matches.map((m) => m.summary), startingPoint: from });
});

// GET /api/beyond/places/:placeId -> PlaceDetailResponse  (?from=startingPointId)
beyond.get('/beyond/places/:placeId', (c) => {
  const user = requireUser(c);
  const place = findPlace(c.req.param('placeId'));
  if (!place) throw notFound('Place');
  const from = startingPointFor(c, user.startingPointId);
  return c.json<PlaceDetailResponse>({ place: placeDetail(c.var.db, user, place, from, c.var.now), startingPoint: from });
});

// GET /api/offers -> OffersResponse
beyond.get('/offers', (c) => {
  const user = requireUser(c);
  return c.json<OffersResponse>({ offers: offers.map((o) => offerView(c.var.db, user, o.id, c.var.now)!) });
});

// GET /api/offers/:offerId -> OfferResponse
beyond.get('/offers/:offerId', (c) => {
  const user = requireUser(c);
  const offer = offerView(c.var.db, user, c.req.param('offerId'), c.var.now);
  if (!offer) throw notFound('Offer');
  return c.json<OfferResponse>({ offer });
});

// POST /api/offers/:offerId/claim -> ClaimOfferResponse
beyond.post('/offers/:offerId/claim', (c) => {
  const user = requireHku(c);
  const { db, now } = c.var;
  const offer = findOffer(c.req.param('offerId'));
  if (!offer) throw notFound('Offer');

  const item = db.tx(() => {
    const existing = findClaim(db, user.id, offer.id);
    if (existing) throw new ApiError('ALREADY_CLAIMED', 'You have already claimed this offer', { walletItemId: existing.id });
    const endsAt = offerEndsAt(offer.validUntil);
    if (now > endsAt) throw new ApiError('OFFER_ENDED', 'This offer has ended');

    const created = createWalletItem(db, {
      userId: user.id,
      type: 'coupon',
      sourceId: offer.id,
      title: offer.title,
      subtitle: findPlace(offer.placeId)?.name ?? '',
      bonusPoints: offer.bonusPoints,
      validUntil: endsAt,
    }, now);
    bumpVersion(db);
    return created;
  });

  return c.json<ClaimOfferResponse>({ item, offer: offerView(db, user, offer.id, now)! });
});
