import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateCrowd, buildingLevel, hkDayStart, hkHour, typicalLevelAt } from './crowd.ts';

const s = (level: number, ageMinutes: number, noise: 'quiet' | 'moderate' | 'loud' = 'quiet') => ({ level, ageMinutes, noise });

test('no recent reports falls back to the typical level', () => {
  const r = aggregateCrowd([s(5, 31), s(5, 90)], 2);
  assert.deepEqual(r, { level: 2, source: 'typical', reportCount: 0, newestMinutesAgo: null, noise: null });
});

test('newer reports weigh more (half-life 15 min)', () => {
  // weights: 1 (level 5, now) and 0.25 (level 1, 30- min) -> mean ~4.2
  assert.equal(aggregateCrowd([s(5, 0), s(1, 29.9)], 3).level, 4);
  assert.equal(aggregateCrowd([s(1, 0), s(5, 29.9)], 3).level, 2);
});

test('an outlier is down-weighted, not rejected', () => {
  const agree = [s(2, 5), s(2, 6), s(2, 7)];
  const withOutlier = aggregateCrowd([...agree, s(5, 5)], 3);
  assert.equal(withOutlier.reportCount, 4);
  assert.equal(withOutlier.level, 2); // plain weighted mean would round to 3
  // With fewer than 3 others the same report keeps full weight.
  assert.equal(aggregateCrowd([s(2, 5), s(2, 6), s(5, 5)], 3).level, 3);
});

test('noise is the most common recent noise; newest age is floored', () => {
  const r = aggregateCrowd([s(3, 2.7, 'loud'), s(3, 8, 'quiet'), s(3, 12, 'quiet')], 1);
  assert.equal(r.noise, 'quiet');
  assert.equal(r.newestMinutesAgo, 2);
  assert.equal(aggregateCrowd([s(3, 1, 'loud'), s(3, 8, 'quiet')], 1).noise, 'loud'); // tie -> newest
});

test('building level, HK time and typical lookup', () => {
  assert.equal(buildingLevel([1, 2, 4]), 2);
  assert.equal(buildingLevel([4, 5]), 5);
  assert.equal(hkHour(Date.UTC(2026, 10, 16, 2, 30)), 10);
  assert.equal(hkHour(Date.UTC(2026, 10, 16, 20, 0)), 4);
  assert.equal(hkDayStart(Date.UTC(2026, 10, 16, 20, 0)), Date.UTC(2026, 10, 16, 16, 0));
  const typical = [1, 2, 3, 3, 3, 3, 4, 4, 4, 4, 3, 2, 2, 1, 5];
  assert.equal(typicalLevelAt(typical, 8), 1);
  assert.equal(typicalLevelAt(typical, 14), 4);
  assert.equal(typicalLevelAt(typical, 23), 5);
  assert.equal(typicalLevelAt(typical, 3), 1);
});
