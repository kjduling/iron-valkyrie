/**
 * Public contract for the sun render layer.
 */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { PointLight } from '@babylonjs/core/Lights/pointLight';

/**
 * The system's primary light source: a glowing sphere plus the point
 * light that illuminates the solar system.
 */
export interface ISun {
  /** The sun's sphere mesh, or `null` after disposal. */
  readonly mesh: Mesh | null;
  /** The sun's point light, or `null` after disposal. */
  readonly light: PointLight | null;
  /** Advances the sun's spin by the given time step, in seconds. */
  update(dtSeconds: number): void;
  /** Disposes the mesh, light, and glow layer. Idempotent. */
  dispose(): void;
}
