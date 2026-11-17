// Beyond Campus list state lives in the URL (?tab=&type=&price=&maxWalk=&offer=&wifi=) so it survives
// moving between Explore and the Filters page, and paired devices mirror it.
import type { PlaceType, PlacesQuery, PlacesTab, PriceFilter } from '../../../shared/types';

export const TYPE_OPTIONS: { id: PlaceType; label: string; width: number }[] = [
  { id: 'restaurant', label: 'Restaurant', width: 105 },
  { id: 'cafe', label: 'Café', width: 59 },
  { id: 'drinks', label: 'Drinks', width: 75 },
  { id: 'library', label: 'Library', width: 82 },
];
export const PRICE_OPTIONS: { id: PriceFilter; label: string; width: number }[] = [
  { id: 'free', label: 'Free', width: 59 },
  { id: 'le50', label: '≤ HK$50', width: 82 },
  { id: '51-100', label: 'HK$51–100', width: 97 },
  { id: '101-200', label: 'HK$101–200', width: 105 },
];
export const WALK_OPTIONS: { id: 5 | 10 | 15; label: string; width: number }[] = [
  { id: 5, label: '≤ 5 min', width: 82 },
  { id: 10, label: '≤ 10 min', width: 90 },
  { id: 15, label: '≤ 15 min', width: 90 },
];

export interface PlaceFilters {
  type?: PlaceType;
  price?: PriceFilter;
  maxWalk?: 5 | 10 | 15;
  offer: boolean;
  wifi: boolean;
}

export function readTab(params: URLSearchParams): PlacesTab {
  const tab = params.get('tab');
  return tab === 'food' || tab === 'study' ? tab : 'all';
}

export function readFilters(params: URLSearchParams): PlaceFilters {
  const walk = Number(params.get('maxWalk'));
  return {
    type: TYPE_OPTIONS.find((o) => o.id === params.get('type'))?.id,
    price: PRICE_OPTIONS.find((o) => o.id === params.get('price'))?.id,
    maxWalk: WALK_OPTIONS.find((o) => o.id === walk)?.id,
    offer: params.get('offer') === '1',
    wifi: params.get('wifi') === '1',
  };
}

export function countFilters(f: PlaceFilters): number {
  return [f.type, f.price, f.maxWalk, f.offer, f.wifi].filter(Boolean).length;
}

/** Query string ("" or "?tab=food&offer=1") for a tab and a set of filters. */
export function listSearch(tab: PlacesTab, f: PlaceFilters): string {
  const out = new URLSearchParams();
  if (tab !== 'all') out.set('tab', tab);
  if (f.type) out.set('type', f.type);
  if (f.price) out.set('price', f.price);
  if (f.maxWalk) out.set('maxWalk', String(f.maxWalk));
  if (f.offer) out.set('offer', '1');
  if (f.wifi) out.set('wifi', '1');
  const text = out.toString();
  return text ? `?${text}` : '';
}

/** The API query for a tab and a set of filters (switched-off flags are left out). */
export function listQuery(tab: PlacesTab, f: PlaceFilters): PlacesQuery {
  return { tab, type: f.type, price: f.price, maxWalk: f.maxWalk, offer: f.offer || undefined, wifi: f.wifi || undefined };
}

/** Dependency key for useLiveQuery. */
export function listKey(tab: PlacesTab, f: PlaceFilters): string {
  return listSearch(tab, f);
}
