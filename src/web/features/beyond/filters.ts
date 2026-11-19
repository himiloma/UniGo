// Beyond Campus list state lives in the URL (?tab=&q=&maxWalk=…) so Back from a place restores it.
import type { PlacesTab } from '../../../shared/types';

export const WALK_OPTIONS = [5, 10, 15] as const;
export const BUDGET_OPTIONS = [50, 100, 200] as const;

export interface PlaceFilters {
  maxWalk?: (typeof WALK_OPTIONS)[number];
  budget?: (typeof BUDGET_OPTIONS)[number];
  offer: boolean;
  wifi: boolean;
  power: boolean;
}

export const NO_FILTERS: PlaceFilters = { offer: false, wifi: false, power: false };

export function readTab(params: URLSearchParams): PlacesTab {
  const tab = params.get('tab');
  return tab === 'food' || tab === 'study' ? tab : 'all';
}

export function readFilters(params: URLSearchParams): PlaceFilters {
  const walk = Number(params.get('maxWalk'));
  const budget = Number(params.get('budget'));
  return {
    maxWalk: WALK_OPTIONS.find((v) => v === walk),
    budget: BUDGET_OPTIONS.find((v) => v === budget),
    offer: params.get('offer') === '1',
    wifi: params.get('wifi') === '1',
    power: params.get('power') === '1',
  };
}

/** The filter part of the query string; undefined removes the parameter. */
export function filterParams(f: PlaceFilters): Record<string, string | undefined> {
  return {
    maxWalk: f.maxWalk?.toString(),
    budget: f.budget?.toString(),
    offer: f.offer ? '1' : undefined,
    wifi: f.wifi ? '1' : undefined,
    power: f.power ? '1' : undefined,
  };
}

export function countFilters(f: PlaceFilters): number {
  return [f.maxWalk, f.budget, f.offer, f.wifi, f.power].filter(Boolean).length;
}
