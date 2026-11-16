// Pure crowd aggregation (DECISIONS §5). No runtime imports, so it runs in the browser,
// the Worker and plain `node --test`.
import type { CrowdLevel, CrowdReading, Noise } from './types';

export const CROWD_WINDOW_MINUTES = 30;
export const CROWD_HALF_LIFE_MINUTES = 15;
export const OUTLIER_DIFF = 2;
export const OUTLIER_MIN_OTHERS = 3;
export const OUTLIER_WEIGHT = 0.3;

export interface ReportSample {
  level: number; // 1..5
  noise: Noise;
  ageMinutes: number; // >= 0
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function clampLevel(n: number): CrowdLevel {
  return Math.min(5, Math.max(1, Math.round(n))) as CrowdLevel;
}

/**
 * Live level of one area.
 * - Only reports younger than 30 minutes count; weight = 0.5^(age/15).
 * - A report that differs by >= 2 from the median of the OTHER recent reports
 *   (when there are >= 3 others) is down-weighted x0.3 — never dropped.
 * - With no recent report, falls back to `typicalLevel` with source 'typical'.
 */
export function aggregateCrowd(samples: ReportSample[], typicalLevel: number): CrowdReading {
  const recent = samples.filter((s) => s.ageMinutes >= 0 && s.ageMinutes < CROWD_WINDOW_MINUTES);
  if (recent.length === 0) {
    return { level: clampLevel(typicalLevel), source: 'typical', reportCount: 0, newestMinutesAgo: null, noise: null };
  }

  let weightSum = 0;
  let levelSum = 0;
  recent.forEach((s, i) => {
    let weight = Math.pow(0.5, s.ageMinutes / CROWD_HALF_LIFE_MINUTES);
    const others = recent.filter((_, j) => j !== i).map((o) => o.level);
    if (others.length >= OUTLIER_MIN_OTHERS && Math.abs(s.level - median(others)) >= OUTLIER_DIFF) {
      weight *= OUTLIER_WEIGHT;
    }
    weightSum += weight;
    levelSum += weight * s.level;
  });

  // Most common noise; ties go to the noise of the newer report.
  const byAge = [...recent].sort((a, b) => a.ageMinutes - b.ageMinutes);
  const counts = new Map<Noise, number>();
  for (const s of byAge) counts.set(s.noise, (counts.get(s.noise) ?? 0) + 1);
  let noise: Noise = byAge[0]!.noise;
  for (const [n, c] of counts) if (c > counts.get(noise)!) noise = n;

  return {
    level: clampLevel(levelSum / weightSum),
    source: 'live',
    reportCount: recent.length,
    newestMinutesAgo: Math.floor(byAge[0]!.ageMinutes),
    noise,
  };
}

/** Building level = rounded mean of its areas' levels. */
export function buildingLevel(areaLevels: number[]): CrowdLevel {
  if (areaLevels.length === 0) return 1;
  return clampLevel(areaLevels.reduce((a, b) => a + b, 0) / areaLevels.length);
}

/** Hong Kong hour (UTC+8, no DST) 0..23 for a timestamp in ms. */
export function hkHour(nowMs: number): number {
  return new Date(nowMs + 8 * 3600_000).getUTCHours();
}

/** Start of the Hong Kong calendar day containing `nowMs`, as a UTC timestamp in ms. */
export function hkDayStart(nowMs: number): number {
  const DAY = 86_400_000;
  const OFFSET = 8 * 3600_000;
  return Math.floor((nowMs + OFFSET) / DAY) * DAY - OFFSET;
}

/** Seeded level for an hour. `typical` holds hours startHour..startHour+len-1; outside that range the nearest end is used. */
export function typicalLevelAt(typical: number[], hour: number, startHour = 8): CrowdLevel {
  const i = Math.min(typical.length - 1, Math.max(0, hour - startHour));
  return clampLevel(typical[i] ?? 1);
}

/** "3 reports · newest 4 min ago" / "1 report · just now". Empty string for typical readings. */
export function describeReports(reading: CrowdReading): string {
  if (reading.source !== 'live' || reading.newestMinutesAgo === null) return '';
  const n = reading.reportCount;
  const age = reading.newestMinutesAgo < 1 ? 'just now' : `${reading.newestMinutesAgo} min ago`;
  return `${n} report${n === 1 ? '' : 's'} · newest ${age}`;
}
