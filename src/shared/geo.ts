// Walking estimate (DECISIONS §8): metres = haversine x 1.3, minutes = ceil(metres / 75).
import type { WalkEstimate } from './types';

export const WALK_DETOUR_FACTOR = 1.3;
export const WALK_METRES_PER_MINUTE = 75;

interface LatLng {
  lat: number;
  lng: number;
}

export function haversineMetres(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The one formatter: "~4 min · 300 m"; km with one decimal above 1000 m. Metres are rounded to 10. */
export function formatWalk(metres: number, minutes: number): string {
  const distance = metres > 1000 ? `${(metres / 1000).toFixed(1)} km` : `${metres} m`;
  return `~${minutes} min · ${distance}`;
}

export function walkEstimate(from: LatLng, to: LatLng): WalkEstimate {
  const raw = haversineMetres(from, to) * WALK_DETOUR_FACTOR;
  const minutes = Math.max(1, Math.ceil(raw / WALK_METRES_PER_MINUTE));
  const metres = Math.max(10, Math.round(raw / 10) * 10);
  return { metres, minutes, label: formatWalk(metres, minutes) };
}
