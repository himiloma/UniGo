// Beyond Campus routes: places, place detail, offers, claim.
// STUB: every handler answers 501 NOT_IMPLEMENTED. The owning feature agent fills them in;
// keep the export name and the paths — they are the contract in docs/API.md.
import { Hono } from 'hono';
import { notImplemented, type AppEnv } from '../http';

export const beyond = new Hono<AppEnv>();

// GET /api/beyond/places -> PlacesResponse  (query: PlacesQuery)
beyond.get('/beyond/places', () => {
  throw notImplemented();
});

// GET /api/beyond/places/:placeId -> PlaceDetailResponse  (?from=startingPointId)
beyond.get('/beyond/places/:placeId', () => {
  throw notImplemented();
});

// GET /api/offers -> OffersResponse
beyond.get('/offers', () => {
  throw notImplemented();
});

// GET /api/offers/:offerId -> OfferResponse
beyond.get('/offers/:offerId', () => {
  throw notImplemented();
});

// POST /api/offers/:offerId/claim -> ClaimOfferResponse
beyond.post('/offers/:offerId/claim', () => {
  throw notImplemented();
});
