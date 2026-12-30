/**
 * Unit tests for the shared celestial epoch helpers.
 */
import { describe, it, expect } from 'vitest';
import {
  CELESTIAL_EPOCH_MS,
  MS_PER_DAY,
  TWO_PI,
  deltaDaysBetween,
  wrapAngleTwoPi,
} from '../../src/render/CelestialEpoch.js';
describe('CelestialEpoch', () => {
  it('defines the shared epoch as J2000.0 (2000-01-01T12:00:00Z)', () => {
    expect(CELESTIAL_EPOCH_MS).toBe(Date.UTC(2000, 0, 1, 12, 0, 0, 0));
    expect(new Date(CELESTIAL_EPOCH_MS).toISOString()).toBe('2000-01-01T12:00:00.000Z');
  });
  it('has 86,400,000 milliseconds in a day', () => {
    expect(MS_PER_DAY).toBe(86400000);
  });
  it('computes deltaDays = (targetMs - epochMs) / 86,400,000', () => {
    expect(deltaDaysBetween(CELESTIAL_EPOCH_MS, CELESTIAL_EPOCH_MS)).toBe(0);
    expect(deltaDaysBetween(CELESTIAL_EPOCH_MS, CELESTIAL_EPOCH_MS + MS_PER_DAY)).toBe(1);
    expect(deltaDaysBetween(CELESTIAL_EPOCH_MS, CELESTIAL_EPOCH_MS - 3 * MS_PER_DAY)).toBe(-3);
    expect(deltaDaysBetween(0, 2 * MS_PER_DAY)).toBeCloseTo(2, 12);
  });
  it('preserves sub-millisecond precision in float64 math', () => {
    const targetMs = CELESTIAL_EPOCH_MS + 0.5;
    expect(deltaDaysBetween(CELESTIAL_EPOCH_MS, targetMs)).toBeCloseTo(0.5 / MS_PER_DAY, 15);
  });
  it('wraps angles into the half-open range [0, 2π)', () => {
    expect(wrapAngleTwoPi(0)).toBe(0);
    expect(wrapAngleTwoPi(TWO_PI)).toBe(0);
    expect(wrapAngleTwoPi(-Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngleTwoPi(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2, 12);
    for (const angle of [-1e6, -100, -7, -0.1, 0, 0.1, 5, 100, 1e6]) {
      const wrapped = wrapAngleTwoPi(angle);
      expect(wrapped).toBeGreaterThanOrEqual(0);
      expect(wrapped).toBeLessThan(TWO_PI);
    }
  });
});
