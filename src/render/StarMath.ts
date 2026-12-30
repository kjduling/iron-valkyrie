/**
 * Pure math/helpers for parsing and rendering the star catalog.
 */
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { StarRecord } from './StarRecord.js';
/** Tuning constants for starfield projection, culling, and magnitude mapping. */
export const STARFIELD_CONSTANTS = {
  denseMagnitudeMax: 8.5,
  sparseMagnitudeMax: 6.35,
  magnitudeMin: 0,
  magnitudeMax: 8.5,
  shellRadius: 500,
  apparentSizePx: 2,
  initialFovRad: 0.8,
  fallbackViewportHeightPx: 900,
  cullMarginRad: Math.PI / 12,
  cullDisabledFovRad: Math.PI * 0.98,
  positionEpsilon: 0.01,
  forwardEpsilon: 0.001,
} as const;
/** Scene mesh name for the starfield. */
export const STARFIELD_MESH_NAME = 'starfield';
/** Scene material name for the starfield. */
export const STARFIELD_MATERIAL_NAME = 'starfieldMaterial';
/**
 * Parses the bundled CSV star catalog into typed records.
 *
 * @param raw - Raw CSV text (comment lines starting with `#` are ignored).
 * @returns Parsed, magnitude-clamped star records in source order.
 */
export function parseStarCatalog(raw: string): StarRecord[] {
  const stars: StarRecord[] = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith('#') || line.trim() === '') continue;
    const [raText, decText, magText] = line.split(',');
    const raDeg = Number.parseFloat(raText);
    const decDeg = Number.parseFloat(decText);
    const magnitude = Number.parseFloat(magText);
    if (!Number.isFinite(raDeg) || !Number.isFinite(decDeg)) continue;
    if (!Number.isFinite(magnitude)) continue;
    stars.push({
      raDeg,
      decDeg,
      magnitude: Math.min(
        Math.max(magnitude, STARFIELD_CONSTANTS.magnitudeMin),
        STARFIELD_CONSTANTS.magnitudeMax,
      ),
    });
  }
  return stars;
}
/**
 * Converts equatorial coordinates to a unit direction vector.
 *
 * @param raDeg - Right ascension in degrees.
 * @param decDeg - Declination in degrees.
 * @returns Unit vector `[x, y, z]` in the engine's sky coordinate system.
 */
export function raDecToUnitVector(raDeg: number, decDeg: number): [number, number, number] {
  const ra = (raDeg * Math.PI) / 180;
  const dec = (decDeg * Math.PI) / 180;
  const cosDec = Math.cos(dec);
  return [cosDec * Math.cos(ra), Math.sin(dec), cosDec * Math.sin(ra)];
}
/**
 * Normalizes a magnitude into the `[0, 1]` range (0 = brightest).
 *
 * @param magnitude - Apparent magnitude to normalize.
 * @param minMagnitude - Brightest magnitude in the range.
 * @param maxMagnitude - Dimmest magnitude in the range.
 * @returns Clamped normalized magnitude.
 */
function normalizedMagnitude(
  magnitude: number,
  minMagnitude: number,
  maxMagnitude: number,
): number {
  const range = maxMagnitude - minMagnitude;
  if (range <= 0) return 0;
  const t = (magnitude - minMagnitude) / range;
  return Math.min(Math.max(t, 0), 1);
}
/**
 * Maps apparent magnitude to a display brightness scalar.
 *
 * @param magnitude - Apparent magnitude.
 * @param minMagnitude - Brightest magnitude in the range.
 * @param maxMagnitude - Dimmest magnitude in the range.
 * @returns Brightness in `[0.2, 1]`.
 */
export function magnitudeToBrightness(
  magnitude: number,
  minMagnitude: number,
  maxMagnitude: number,
): number {
  return 1 - 0.8 * normalizedMagnitude(magnitude, minMagnitude, maxMagnitude);
}
/**
 * Maps apparent magnitude to a display color (white for bright, reddish for dim).
 *
 * @param magnitude - Apparent magnitude.
 * @param minMagnitude - Brightest magnitude in the range.
 * @param maxMagnitude - Dimmest magnitude in the range.
 * @returns Emissive color for the star quad.
 */
export function magnitudeToColor(
  magnitude: number,
  minMagnitude: number,
  maxMagnitude: number,
): Color3 {
  const t = normalizedMagnitude(magnitude, minMagnitude, maxMagnitude);
  const brightness = magnitudeToBrightness(magnitude, minMagnitude, maxMagnitude);
  return new Color3(brightness, brightness * (1 - 0.5 * t), brightness * (1 - 0.7 * t));
}
/**
 * Culls star directions against a camera view cone.
 *
 * @param directions - Packed unit direction vectors (xyz per star).
 * @param forward - Camera forward direction.
 * @param cosLimit - Cosine of the view-cone half-angle; values <= -1 disable culling.
 * @param startIndex - First star index to consider (inclusive).
 * @param endIndex - Last star index to consider (exclusive).
 * @returns Indices of stars inside the view cone, in order.
 */
export function computeVisibleStarIndices(
  directions: Float32Array,
  forward: Vector3,
  cosLimit: number,
  startIndex = 0,
  endIndex = directions.length / 3,
): Uint32Array {
  const visible: number[] = [];
  const length = forward.length();
  if (cosLimit > -1 && length > 0) {
    const fx = forward.x / length;
    const fy = forward.y / length;
    const fz = forward.z / length;
    for (let i = startIndex; i < endIndex; i += 1) {
      const base = i * 3;
      const dot = directions[base] * fx + directions[base + 1] * fy + directions[base + 2] * fz;
      if (dot >= cosLimit) visible.push(i);
    }
  } else {
    for (let i = startIndex; i < endIndex; i += 1) visible.push(i);
  }
  return Uint32Array.from(visible);
}
/**
 * Computes the world-space half-size of a star quad for a target pixel size.
 *
 * @param fovRad - Vertical field of view in radians.
 * @param shellRadius - Radius of the star shell.
 * @param sizePx - Desired apparent size in pixels.
 * @param viewportHeightPx - Viewport height in CSS pixels.
 * @returns Half the quad edge length in world units.
 */
export function starQuadHalfSize(
  fovRad: number,
  shellRadius: number,
  sizePx: number,
  viewportHeightPx: number,
): number {
  const safeFov = Math.min(Math.max(fovRad, 1e-3), Math.PI - 1e-3);
  const safeHeight = viewportHeightPx > 0 ? viewportHeightPx : 1;
  return (Math.tan(safeFov / 2) * shellRadius * sizePx) / safeHeight;
}
