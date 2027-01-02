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
 * Celestial entities (isCelestial) additionally get far-plane clamping:
 * beyond macroClampDistance the visual position is clamped to the clamp
 * sphere and the mesh is scaled by the same ratio, preserving angular
 * size (the Elite: Dangerous impostor trick). They also hand over between
 * the MACRO and LOCAL render layers around layerHandoverDistance with a
 * hysteresis band so the switch never pops.
 *
 * The camera's rotation is never touched — only its position is reset.
 *
 * @see design/Notes.md Part 1 — Floating Origin System
 * @see design/Notes.md Part 3 — Dynamic Tier Transition & Far-Distance Scaling
 */
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Logger } from '../util/Logger.js';
import { DoubleVector3 } from './DoubleVector3.js';
import type { ISpatialEntity } from './ISpatialEntity.js';
import { RenderLayers } from './RenderLayers.js';

/** Tuning constants for the floating origin manager. */
export const FLOATING_ORIGIN_CONSTANTS = {
  /**
   * Distance threshold (meters) beyond which a warning is logged when
   * syncing visual transforms. Helps catch misconfigured scenes.
   */
  maxSafeRelativeDistance: 1e7,
  /**
   * Far-plane clamp distance (scene units) for celestial visuals. Beyond
   * this range the visual position is clamped onto the clamp sphere and
   * the mesh is scaled down by the same ratio, keeping the vertex depth
   * inside macroCamera's sweet spot while preserving angular size.
   */
  macroClampDistance: 1e6,
  /**
   * Distance (scene units) at which a celestial hands over between render
   * layers: farther out it belongs to MACRO, closer in to LOCAL.
   */
  layerHandoverDistance: 25000,
  /**
   * Hysteresis band (scene units) added to the handover distance when
   * switching back from LOCAL to MACRO. An entity that handed over to
   * LOCAL stays LOCAL until it is clearly beyond the threshold again, so
   * hovering near the boundary cannot flicker the layer mask.
   */
  layerHandoverHysteresis: 2500,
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
  /**
   * Current render layer per celestial entity, for hysteresis tracking.
   * Entities absent from the map are treated as MACRO (their initial
   * layerMask); entries are dropped on unregister.
   */
  private readonly celestialLayers = new Map<ISpatialEntity, number>();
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
    this.celestialLayers.delete(entity);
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
   *
   * Celestial entities are routed through {@link updateCelestialVisual},
   * which applies far-plane clamping (with proportional mesh scaling) and
   * MACRO/LOCAL layer handover on top of the camera-relative position.
   */
  public syncVisualTransforms(): void {
    if (this.disposed) return;
    for (const entity of this.entities) {
      const relative = entity.worldPosition.toCameraRelative(this.cameraWorldPos);
      const dist = Math.hypot(relative.x, relative.y, relative.z);
      if (entity.isCelestial === true) {
        this.updateCelestialVisual(entity);
      } else {
        entity.visualNode.position.set(relative.x, relative.y, relative.z);
      }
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
   * Positions a celestial entity's visual node with far-plane clamping and
   * proportional impostor scaling (the Elite: Dangerous trick).
   *
   * Inside macroClampDistance the visual node sits at the true camera-relative
   * offset and is scaled to the entity's true radius. Beyond it, the position
   * is clamped onto the clamp sphere (same direction, clamp-sphere radius) and
   * the mesh is scaled by ratio = clampDistance / dist. Because both position
   * and scale shrink by the same ratio, the angular diameter (radius / distance)
   * and the screen-space position stay mathematically identical, while the
   * vertex coordinates stay inside macroCamera's depth sweet spot.
   *
   * Assumes the base sphere mesh has unit radius 1.0, so
   * scaling.setAll(radius) maps directly to the true size.
   *
   * @param entity - The celestial entity to position.
   */
  public updateCelestialVisual(entity: ISpatialEntity): void {
    const dx = entity.worldPosition.x - this.cameraWorldPos.x;
    const dy = entity.worldPosition.y - this.cameraWorldPos.y;
    const dz = entity.worldPosition.z - this.cameraWorldPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const clampDistance = FLOATING_ORIGIN_CONSTANTS.macroClampDistance;

    if (dist > clampDistance) {
      const ratio = clampDistance / dist;
      entity.visualNode.position.set(dx * ratio, dy * ratio, dz * ratio);
      entity.visualNode.scaling.setAll(entity.radius * ratio);
    } else {
      entity.visualNode.position.set(dx, dy, dz);
      entity.visualNode.scaling.setAll(entity.radius);
    }

    this.updateCelestialLayer(entity, dist);
  }

  /**
   * Hands a celestial entity between the MACRO and LOCAL render layers based
   * on its distance to the camera, with hysteresis.
   *
   * - MACRO → LOCAL at dist <= layerHandoverDistance.
   * - LOCAL → MACRO only once dist > layerHandoverDistance + hysteresis.
   *
   * Inside the band between the two thresholds the current layer is kept, so
   * an entity hovering near the boundary cannot flicker. The switch is safe
   * because localCamera.maxZ (50,000) overlaps macroCamera.minZ (100): the
   * object is valid in both frustums across the whole handover region, so
   * there is no single-frame pop-in.
   *
   * @param entity - The celestial entity to re-layer.
   * @param dist - Its current distance to the camera (scene units).
   */
  private updateCelestialLayer(entity: ISpatialEntity, dist: number): void {
    const handover = FLOATING_ORIGIN_CONSTANTS.layerHandoverDistance;
    const hysteresis = FLOATING_ORIGIN_CONSTANTS.layerHandoverHysteresis;
    const current = this.celestialLayers.get(entity) ?? RenderLayers.MACRO;
    let next = current;
    if (current === RenderLayers.MACRO && dist <= handover) {
      next = RenderLayers.LOCAL;
    } else if (current === RenderLayers.LOCAL && dist > handover + hysteresis) {
      next = RenderLayers.MACRO;
    }
    if (next === current) return;

    this.celestialLayers.set(entity, next);
    this.applyRenderLayer(entity.visualNode, next);
    Logger.debug('FloatingOriginManager: celestial layer handover', {
      entityId: entity.id,
      from: current,
      to: next,
      distance: dist,
    });
  }

  /**
   * Assigns a render layer mask to a visual node and all of its descendant
   * meshes, so a celestial's children always switch layers together.
   *
   * @param node - The visual node (may itself be a mesh, e.g. the sun).
   * @param layerMask - The render layer bitmask to apply.
   */
  private applyRenderLayer(node: TransformNode, layerMask: number): void {
    if ('layerMask' in node) {
      (node as Mesh).layerMask = layerMask;
    }
    for (const child of node.getChildMeshes()) {
      child.layerMask = layerMask;
    }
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
