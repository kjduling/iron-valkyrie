/**
 * Layered camera rig: multi-camera frustum stacking with layerMask isolation
 * and depth-buffer clearing between tiers.
 *
 * Instead of one camera resolving 0.1 m to 1e12 m (which destroys depth
 * precision), this rig stacks synchronized cameras in scene.activeCameras,
 * each rendering a different distance tier back-to-front. Each camera has
 * its own layerMask so it only draws meshes assigned to that tier.
 *
 * Render order (back-to-front):
 *   0. skyCamera     — SKYBOX layer, clears color + depth
 *   1. macroCamera   — MACRO layer, clears depth only
 *   2. localCamera   — LOCAL layer, clears depth only
 *   3. cockpitCamera — COCKPIT layer, clears depth only
 *
 * All cameras are locked at the origin (floating origin keeps them there)
 * and share a masterRotation quaternion + fov driven by player input.
 *
 * @see design/Notes.md Part 2 — Layered Camera Frustums
 */
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { Logger } from '../util/Logger.js';
import { RenderLayers } from './RenderLayers.js';

/** Tuning constants for the layered camera rig. */
export const CAMERA_RIG_CONSTANTS = {
  /** Default field of view in radians (~60 degrees). */
  defaultFov: 1.0472,
  /** Sky camera near/far clip planes (must encompass the starfield shell radius). */
  skyMinZ: 0.1,
  skyMaxZ: 1000,
  /** Macro camera near/far clip planes. */
  macroMinZ: 100,
  macroMaxZ: 1e8,
  /** Local camera near/far clip planes. */
  localMinZ: 1.0,
  localMaxZ: 50000,
  /** Cockpit camera near/far clip planes. */
  cockpitMinZ: 0.05,
  cockpitMaxZ: 20,
} as const;

/**
 * Manages a stack of synchronized cameras, each rendering a different
 * distance tier via layerMask isolation.
 *
 * Usage:
 * 1. Construct with a scene.
 * 2. Drive orientation via `masterRotation` and `fov`.
 * 3. The rig auto-syncs all cameras every frame via onBeforeRenderObservable.
 * 4. Call dispose() to clean up observers and cameras.
 */
export class LayeredCameraRig {
  /** Sky backdrop camera (renders first, clears color + depth). */
  public readonly skyCamera: UniversalCamera;
  /** Macro-space camera (planets, stars, orbit lines). */
  public readonly macroCamera: UniversalCamera;
  /** Local-space camera (nearby ships, stations). */
  public readonly localCamera: UniversalCamera;
  /** Cockpit camera (player cockpit, HUD). */
  public readonly cockpitCamera: UniversalCamera;
  /** All cameras in render order (back-to-front). */
  public readonly allCameras: UniversalCamera[];

  /** Master orientation controlled by player input / VR head tracking. */
  public masterRotation = Quaternion.Identity();
  /** Current field of view in radians. */
  public fov: number = CAMERA_RIG_CONSTANTS.defaultFov;

  /** The scene this rig manages. */
  private readonly scene: Scene;
  /** Observer handle for the render-loop sync. */
  private readonly syncObserver: { remove(): void };
  /** Observer handle for the depth-clear hook. */
  private readonly depthClearObserver: { remove(): void };
  /** Whether this rig has been disposed. */
  private disposed = false;

  /**
   * Creates the layered camera rig and wires it into the scene.
   *
   * @param scene - The Babylon scene to manage.
   */
  public constructor(scene: Scene) {
    Logger.trace('LayeredCameraRig: constructing');
    this.scene = scene;
    const origin = Vector3.Zero();

    // --- Create the four tier cameras ---
    this.skyCamera = new UniversalCamera('skyCam', origin.clone(), scene);
    this.skyCamera.layerMask = RenderLayers.SKYBOX;
    this.skyCamera.minZ = CAMERA_RIG_CONSTANTS.skyMinZ;
    this.skyCamera.maxZ = CAMERA_RIG_CONSTANTS.skyMaxZ;

    this.macroCamera = new UniversalCamera('macroCam', origin.clone(), scene);
    this.macroCamera.layerMask = RenderLayers.MACRO;
    this.macroCamera.minZ = CAMERA_RIG_CONSTANTS.macroMinZ;
    this.macroCamera.maxZ = CAMERA_RIG_CONSTANTS.macroMaxZ;

    this.localCamera = new UniversalCamera('localCam', origin.clone(), scene);
    this.localCamera.layerMask = RenderLayers.LOCAL;
    this.localCamera.minZ = CAMERA_RIG_CONSTANTS.localMinZ;
    this.localCamera.maxZ = CAMERA_RIG_CONSTANTS.localMaxZ;

    this.cockpitCamera = new UniversalCamera('cockpitCam', origin.clone(), scene);
    this.cockpitCamera.layerMask = RenderLayers.COCKPIT;
    this.cockpitCamera.minZ = CAMERA_RIG_CONSTANTS.cockpitMinZ;
    this.cockpitCamera.maxZ = CAMERA_RIG_CONSTANTS.cockpitMaxZ;

    this.allCameras = [this.skyCamera, this.macroCamera, this.localCamera, this.cockpitCamera];

    // --- Configure each camera ---
    for (const cam of this.allCameras) {
      cam.rotationQuaternion = Quaternion.Identity();
    }
    // Detach default inputs from all cameras except macro (which serves as input driver).
    // The macro camera's inputs are preserved so it can receive WASD/mouse control.
    this.skyCamera.inputs.clear();
    this.localCamera.inputs.clear();
    this.cockpitCamera.inputs.clear();
    // macroCamera.inputs are NOT cleared — it handles player input.

    // --- Wire into the scene ---
    this.scene.activeCameras = this.allCameras;

    // Guarantee depth buffer clears between frustum tiers without wiping color.
    const engine = this.scene.getEngine();
    this.depthClearObserver = this.scene.onBeforeCameraRenderObservable.add((camera) => {
      if (camera !== this.skyCamera) {
        engine.clear(null, false, true, true);
      }
    });

    // Sync all cameras every frame.
    this.syncObserver = this.scene.onBeforeRenderObservable.add(() => {
      this.syncCameras();
    });

    Logger.debug('LayeredCameraRig: constructed', {
      cameraCount: this.allCameras.length,
      engineName: scene.getEngine().name,
    });
  }

  /**
   * Synchronizes all cameras to the current master rotation and fov.
   *
   * Rotation and fov are copied to all cameras. Position is NOT locked here —
   * the FloatingOriginManager handles keeping cameras at origin by resetting
   * their position each frame after accumulating movement deltas.
   *
   * Called automatically every frame via onBeforeRenderObservable.
   */
  public syncCameras(): void {
    if (this.disposed) return;
    for (const cam of this.allCameras) {
      cam.rotationQuaternion!.copyFrom(this.masterRotation);
      cam.fov = this.fov;
    }
  }

  /**
   * Disposes the rig: removes observers and disposes all cameras.
   * Idempotent.
   */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.syncObserver.remove();
    this.depthClearObserver.remove();
    for (const cam of this.allCameras) {
      cam.dispose();
    }
    this.scene.activeCameras = [];
    Logger.debug('LayeredCameraRig: disposed');
  }
}

/**
 * Creates a LayeredCameraRig for the given scene.
 *
 * @param scene - The Babylon scene to manage.
 * @returns A new LayeredCameraRig.
 */
export function createLayeredCameraRig(scene: Scene): LayeredCameraRig {
  Logger.trace('createLayeredCameraRig');
  return new LayeredCameraRig(scene);
}
