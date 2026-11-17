// Beyond Campus helpers: open-now status from structured hours, place and offer views.
import { walkEstimate } from '../shared/geo';
import type { DayHours, OfferState, OfferView, OpenStatus, PlaceDetail, PlaceSummary, PlaceType, StartingPoint, User } from '../shared/types';
import { findOffer, findPlace, type SeedPlace as CatalogPlace } from './catalog';
import type { Db } from './db';
import { walletStatus, type WalletRow } from './walletItems';

/** Fields of seed/places.json used only by Beyond Campus (the catalogue type lists the shared ones). */
export type SeedPlace = CatalogPlace & {
  promoted?: boolean;
  placeType?: PlaceType;
  detailLayout?: 'venue' | 'place';
  detailCategory?: string | null;
  detailShowPrice?: boolean;
  hoursRows?: { label: string; value: string }[];
  streetName?: string | null;
  shortAddress?: string;
  openriceMenuUrl?: string | null;
};

const HK_OFFSET_MS = 8 * 3600_000;
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2));

/** 1320 -> "10 pm", 990 -> "4:30 pm" */
function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}

/** Open status at `now` in Hong Kong time. `hours` index 0 = Monday; periods are [open, close] "HHMM". */
export function openStatus(hours: DayHours[], now: number): OpenStatus {
  const hk = new Date(now + HK_OFFSET_MS);
  const today = (hk.getUTCDay() + 6) % 7; // Monday = 0
  const minute = hk.getUTCHours() * 60 + hk.getUTCMinutes();

  for (const [open, close] of hours[today] ?? []) {
    if (minute >= toMinutes(open) && minute < toMinutes(close)) {
      return { isOpen: true, label: `Open · closes ${formatClock(toMinutes(close))}` };
    }
  }
  // Next opening: later today, otherwise the first period of the next open day.
  const laterToday = (hours[today] ?? []).map(([open]) => toMinutes(open)).filter((m) => m > minute).sort((a, b) => a - b)[0];
  if (laterToday !== undefined) return { isOpen: false, label: `Closed · opens ${formatClock(laterToday)}` };
  for (let i = 1; i <= 7; i++) {
    const day = (today + i) % 7;
    const first = (hours[day] ?? []).map(([open]) => toMinutes(open)).sort((a, b) => a - b)[0];
    if (first !== undefined) return { isOpen: false, label: `Closed · opens ${DAY_NAMES[day]} ${formatClock(first)}` };
  }
  return { isOpen: false, label: 'Closed' };
}

/** End of the offer's last valid day (Hong Kong date, inclusive) as a UTC timestamp in ms. */
export function offerEndsAt(validUntil: string): number {
  return Date.parse(`${validUntil}T23:59:59.999+08:00`);
}

/** The user's wallet row for an offer, if they claimed it. */
export function findClaim(db: Db, userId: string, offerId: string): WalletRow | undefined {
  return db.get<WalletRow>(
    "SELECT * FROM wallet_items WHERE user_id = ? AND type = 'coupon' AND source_id = ? ORDER BY created_at DESC LIMIT 1",
    userId, offerId,
  );
}

/** Offer as seen by `user`: locked (guest), used, in_wallet, ended, else available. */
export function offerView(db: Db, user: User, offerId: string, now: number): OfferView | undefined {
  const offer = findOffer(offerId);
  if (!offer) return undefined;
  const place = findPlace(offer.placeId);

  let state: OfferState = 'available';
  let walletItemId: string | null = null;
  const claim = user.role === 'hku' ? findClaim(db, user.id, offer.id) : undefined;
  const claimStatus = claim ? walletStatus(claim, now) : null;
  if (user.role !== 'hku') state = 'locked';
  else if (claim && claimStatus === 'used') state = 'used';
  else if (claim && claimStatus === 'active') state = 'in_wallet';
  else if (now > offerEndsAt(offer.validUntil)) state = 'ended';
  if (claim && (state === 'used' || state === 'in_wallet')) walletItemId = claim.id;

  return { ...offer, placeName: place?.name ?? '', placePhoto: place?.photo ?? null, state, walletItemId };
}

export function placeSummary(place: SeedPlace, from: StartingPoint, now: number): PlaceSummary {
  const offer = place.offerId ? findOffer(place.offerId) : undefined;
  return {
    id: place.id,
    name: place.name,
    kind: place.kind,
    category: place.category,
    priceBand: place.priceBand,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
    photo: place.photo,
    hoursText: place.hoursText,
    wifi: place.wifi,
    powerOutlets: place.powerOutlets,
    walk: walkEstimate(from, place),
    open: openStatus(place.hours, now),
    offer: offer ? { id: offer.id, chipLabel: offer.chipLabel } : null,
    promoted: place.promoted === true,
    placeType: place.placeType ?? (place.kind === 'study' ? 'library' : 'restaurant'),
  };
}

export function placeDetail(db: Db, user: User, place: SeedPlace, from: StartingPoint, now: number): PlaceDetail {
  return {
    ...placeSummary(place, from, now),
    description: place.description,
    hours: place.hours,
    hoursNote: place.hoursNote,
    tags: place.tags,
    photos: place.photos?.length ? place.photos : place.photo ? [place.photo] : [],
    menuPhotos: place.menuPhotos ?? [],
    openriceUrl: place.openriceUrl,
    mapsUrl: place.mapsUrl,
    websiteUrl: place.websiteUrl,
    offerDetail: (place.offerId ? offerView(db, user, place.offerId, now) : undefined) ?? null,
    detailLayout: place.detailLayout ?? 'venue',
    detailCategory: place.detailCategory ?? place.category,
    detailShowPrice: place.detailShowPrice ?? true,
    hoursRows: place.hoursRows ?? [],
    streetName: place.streetName ?? null,
    shortAddress: place.shortAddress ?? place.address,
    openriceMenuUrl: place.openriceMenuUrl ?? null,
    directionsUrl: directionsUrl(place, from),
  };
}

/** Google Maps walking directions from the starting point's coordinates to the place (by name and street). */
export function directionsUrl(place: SeedPlace, from: StartingPoint): string {
  const destination = `${place.name}, ${place.shortAddress ?? place.address}, Hong Kong`;
  const query = new URLSearchParams({ api: '1', travelmode: 'walking', destination, origin: `${from.lat},${from.lng}` });
  return `https://www.google.com/maps/dir/?${query}`;
}
