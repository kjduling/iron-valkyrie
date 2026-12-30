/**
 * Shared UTC epoch and time helpers for celestial mechanics.
 *
 * All celestial bodies derive their orbital phase and axial spin from the
 * same epoch using double-precision (float64) millisecond math, so scenes
 * are deterministic and can be re-anchored to a trusted server clock
 * without touching orbit geometry.
 */
/**
 * Shared UTC epoch for celestial mechanics: J2000.0,
 * 2000-01-01T12:00:00Z, expressed in milliseconds since the Unix epoch.
 */
export const CELESTIAL_EPOCH_MS = Date.UTC(2000, 0, 1, 12, 0, 0, 0);
/** Milliseconds in one real-world day (86,400,000). */
export const MS_PER_DAY = 86400000;
/** Two full turns, in radians. */
export const TWO_PI = Math.PI * 2;
/**
 * Computes the elapsed days between a shared epoch and a target UTC time:
 * deltaDays = (targetMs - epochMs) / 86,400,000.
 *
 * The subtraction and division run on JavaScript float64 numbers, which
 * keeps millisecond-level precision over multi-year spans.
 *
 * @param epochMs - Epoch time in milliseconds since the Unix epoch.
 * @param targetMs - Target UTC time in milliseconds since the Unix epoch.
 * @returns Elapsed days from epoch to target (negative before the epoch).
 */
export function deltaDaysBetween(epochMs: number, targetMs: number): number {
  return (targetMs - epochMs) / MS_PER_DAY;
}
/**
 * Wraps an angle in radians into the half-open range [0, 2π).
 *
 * Wrapping before assigning to Babylon.js transforms keeps values small and
 * bounded, avoiding float32 precision loss in the engine.
 *
 * @param radians - Angle in radians (any finite value).
 * @returns The equivalent angle in [0, 2π).
 */
export function wrapAngleTwoPi(radians: number): number {
  return ((radians % TWO_PI) + TWO_PI) % TWO_PI;
}
