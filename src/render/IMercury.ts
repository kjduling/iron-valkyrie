/**
 * Public contract for the Mercury render layer.
 */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { GreasedLineMesh } from '@babylonjs/core/Meshes/GreasedLine/greasedLineMesh';
import type { DoubleVector3 } from './DoubleVector3.js';

/**
 * The innermost planet: a textured sphere orbiting the sun on its real
 * elliptical orbit (sun at one focus), spinning at its real sidereal rate,
 * tilted at its real axial tilt, with a toggleable orbit line. Orbital phase
 * and spin are derived deterministically from a shared UTC epoch.
 */
export interface IMercury {
  /** Mercury's sphere mesh, or `null` after disposal. */
  readonly mesh: Mesh | null;
  /**
   * The orbit path line: an anti-aliased GreasedLine mesh built from
   * orbit-local points, or `null` after disposal.
   */
  readonly orbitLine: GreasedLineMesh | null;
  /** True simulation position in float64 (meters from origin). */
  readonly worldPosition: DoubleVector3;
  /** Advances the orbit position and spin by the given time step, in seconds. */
  update(dtSeconds: number): void;
  /**
   * Re-anchors the orbital phase and axial spin to a UTC time, in
   * milliseconds since the Unix epoch. Does not reset the axial tilt, orbit
   * geometry, or node hierarchy. Call on load and on server time-resync.
   */
  syncMercuryAt(utcMs: number): void;
  /** Shows or hides the orbit line. No-op after disposal. */
  setOrbitLineVisible(visible: boolean): void;
  /** Disposes the mesh, material, texture, tilt node, and orbit line. Idempotent. */
  dispose(): void;
}
