/**
 * Floating origin manager: keeps the Babylon camera at (0,0,0) in
 * simulation space while entities carry true float64 world positions.
 *
 * Every frame (via scene.onBeforeRenderObservable), the manager:
 * 1. Reads the camera's float32 position delta (from input processing).
 * 2. Accumulates that delta into the float64 cameraWorldPos.
 * 3. Resets the camera's Babylon position to (0,0,0).
 * 4. Writes each registered entity's visual node position as a
 *    camera-relative offset (float32-safe).
 *
 * The camera's rotation is never touched — only its position is reset.
 *
 * @see design/Notes.md Part 1 — Floating Origin System
 */
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { Logger } from '../util/Logger.js';
import { DoubleVector3 } from './DoubleVector3.js';
import type { ISpatialEntity } from './ISpatialEntity.js';

/** Tuning constants for the floating origin manager. */
export const FLOATING_ORIGIN_CONSTANTS = {
  /**
   * Distance threshold (meters) beyond which a warning is logged when
   * syncing visual transforms. Helps catch misconfigured scenes.
   */
  maxSafeRelativeDistance: 1e7,
} as const;

/**
 * Manages the floating origin: registers spatial entities, tracks the
 * camera's float64 simulation position, and syncs visual transforms
 * every frame so the Babylon camera stays at (0,0,0).
 *
 * Usage:
 * 1. Construct with a scene and camera.
 * 2. Register entities (Sun, Mercury, etc.) via register().
 * 3. The manager auto-syncs visual transforms via onBeforeRenderObservable.
 * 4. Camera movement (from input) is automatically captured and accumulated.
 */
export class FloatingOriginManager {
  /** Camera position in simulation space (float64, meters). */
  public readonly cameraWorldPos = new DoubleVector3(0, 0, 0);
  /** Registered spatial entities. */
  private readonly entities = new Set<ISpatialEntity>();
  /** The Babylon camera (stays at origin in visual space). */
  private readonly camera: { position: Vector3 };
  /** Previous camera position (float32) for delta computation. */
  private readonly prevCameraPos = new Vector3(0, 0, 0);
  /** Observer handle for cleanup. */
  private readonly observer: { remove(): void };
  /** Whether this manager has been disposed. */
  private disposed = false;

  /**
   * Creates a FloatingOriginManager and hooks into the scene's render loop.
   *
   * @param scene - The Babylon scene to manage.
   * @param camera - The Babylon camera to anchor at origin.
   */
  public constructor(scene: Scene, camera: { position: Vector3 }) {
    Logger.trace('FloatingOriginManager: constructing');
    this.camera = camera;
    this.observer = scene.onBeforeRenderObservable.add(() => {
      this.update();
    });
    Logger.debug('FloatingOriginManager: constructed', {
      engineName: scene.getEngine().name,
    });
  }

  /**
   * Registers a spatial entity for camera-relative sync.
   *
   * @param entity - The entity to register.
   */
  public register(entity: ISpatialEntity): void {
    if (this.disposed) {
      Logger.warn('FloatingOriginManager.register: called after dispose', {
        entityId: entity.id,
      });
      return;
    }
    this.entities.add(entity);
    Logger.debug('FloatingOriginManager.register', {
      entityId: entity.id,
      entityCount: this.entities.size,
    });
  }

  /**
   * Unregisters a spatial entity.
   *
   * @param entity - The entity to unregister.
   */
  public unregister(entity: ISpatialEntity): void {
    const removed = this.entities.delete(entity);
    Logger.debug('FloatingOriginManager.unregister', {
      entityId: entity.id,
      removed,
      entityCount: this.entities.size,
    });
  }

  /**
   * Advances the camera's float64 simulation position by a delta.
   *
   * Use this for programmatic camera movement (e.g., autopilot,
   * supercruise). Input-driven movement is captured automatically.
   *
   * @param delta - Camera movement in simulation space (meters).
   */
  public moveCamera(delta: DoubleVector3): void {
    this.cameraWorldPos.add(delta);
    Logger.trace('FloatingOriginManager.moveCamera', {
      cameraWorldPos: this.cameraWorldPos.toString(),
    });
  }

  /**
   * Sets the camera's float64 simulation position directly.
   *
   * @param position - New camera position in simulation space (meters).
   */
  public setCameraPosition(position: DoubleVector3): void {
    this.cameraWorldPos.copyFrom(position);
    Logger.debug('FloatingOriginManager.setCameraPosition', {
      cameraWorldPos: this.cameraWorldPos.toString(),
    });
  }

  /**
   * Per-frame update: captures camera delta, accumulates into float64,
   * resets camera to origin, and syncs all entity visual transforms.
   *
   * Called automatically via onBeforeRenderObservable. Can also be
   * called manually for testing.
   */
  public update(): void {
    if (this.disposed) return;

    // 1. Compute the camera's float32 delta since last frame.
    const currentPos = this.camera.position;
    const deltaX = currentPos.x - this.prevCameraPos.x;
    const deltaY = currentPos.y - this.prevCameraPos.y;
    const deltaZ = currentPos.z - this.prevCameraPos.z;

    // 2. Accumulate the delta into the float64 simulation position.
    if (deltaX !== 0 || deltaY !== 0 || deltaZ !== 0) {
      this.cameraWorldPos.x += deltaX;
      this.cameraWorldPos.y += deltaY;
      this.cameraWorldPos.z += deltaZ;
      this.prevCameraPos.copyFrom(currentPos);
      Logger.trace('FloatingOriginManager.update: camera moved', {
        delta: { x: deltaX, y: deltaY, z: deltaZ },
        cameraWorldPos: this.cameraWorldPos.toString(),
      });
    }

    // 3. Reset the camera's Babylon position to origin (camera anchor rule).
    //    Also reset prevCameraPos to match, so the next frame's delta is
    //    computed from the reset position — otherwise the reset itself would
    //    be read as a large negative movement and cancel out cameraWorldPos.
    currentPos.set(0, 0, 0);
    this.prevCameraPos.set(0, 0, 0);

    // 4. Sync all entity visual transforms to camera-relative positions.
    this.syncVisualTransforms();
  }

  /**
   * Syncs all registered entities' visual node positions to be
   * camera-relative (float32-safe).
   *
   * For each entity:
   * 1. Compute camera-relative position in float64.
   * 2. Write to the visual node's position (float32 conversion happens here).
   */
  public syncVisualTransforms(): void {
    if (this.disposed) return;
    for (const entity of this.entities) {
      const relative = entity.worldPosition.toCameraRelative(this.cameraWorldPos);
      entity.visualNode.position.set(relative.x, relative.y, relative.z);
      const dist = Math.sqrt(relative.x ** 2 + relative.y ** 2 + relative.z ** 2);
      if (dist > FLOATING_ORIGIN_CONSTANTS.maxSafeRelativeDistance) {
        Logger.warn('FloatingOriginManager.syncVisualTransforms: entity beyond safe range', {
          entityId: entity.id,
          distance: dist,
          maxSafe: FLOATING_ORIGIN_CONSTANTS.maxSafeRelativeDistance,
        });
      }
    }
    Logger.trace('FloatingOriginManager.syncVisualTransforms', {
      entityCount: this.entities.size,
    });
  }

  /**
   * Returns the number of registered entities.
   *
   * @returns Entity count.
   */
  public get entityCount(): number {
    return this.entities.size;
  }

  /**
   * Disposes the manager and removes the render-loop observer.
   * Idempotent.
   */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.observer.remove();
    this.entities.clear();
    Logger.debug('FloatingOriginManager: disposed');
  }
}

/**
 * Creates a FloatingOriginManager for the given scene and camera.
 *
 * @param scene - The Babylon scene to manage.
 * @param camera - The Babylon camera to anchor at origin.
 * @returns A new FloatingOriginManager.
 */
export function createFloatingOriginManager(
  scene: Scene,
  camera: { position: Vector3 },
): FloatingOriginManager {
  Logger.trace('createFloatingOriginManager');
  return new FloatingOriginManager(scene, camera);
}
