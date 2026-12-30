/**
 * Public contract for the starfield render layer.
 */
import type { StarDensity } from './StarDensity.js';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Scene } from '@babylonjs/core/scene';

/**
 * A camera-locked sky of catalog stars rendered as a single mesh.
 * Implementations must be safe to update once per frame.
 */
export interface IStarfield {
  /** Builds the starfield mesh and material in the given scene. */
  create(scene: Scene): void;
  /** Switches between the dense and sparse catalog subsets. */
  setDensity(density: StarDensity): void;
  /** Re-culls and re-sizes the sky for the camera's current pose. */
  updateCamera(camera: Camera): void;
  /** Number of stars currently drawn for the active density. */
  readonly starCount: number;
  /** Disposes the mesh and material and releases GPU resources. */
  dispose(): void;
}
