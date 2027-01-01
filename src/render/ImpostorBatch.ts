/**
 * Distant-impostor batching spike: ThinInstance billboard batch vs
 * SpriteManager texture-atlas batch, benchmarked side-by-side.
 *
 * See design/Notes.md ("batching" section) for the architecture rationale.
 */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Color4 } from '@babylonjs/core/Maths/math.color';
import { SpriteManager } from '@babylonjs/core/Sprites/spriteManager';
import { Sprite } from '@babylonjs/core/Sprites/sprite';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Logger } from '../util/Logger.js';

/** Tuning constants shared by both impostor batching techniques. */
export const IMPOSTOR_BATCH_CONSTANTS = {
  /** Impostors smaller than this on screen are culled entirely. */
  subPixelCullPx: 0.5,
  /** Alpha ramps from 0 to 1 across this many pixels of apparent size. */
  alphaRampPx: 1.5,
  /** ThinInstance far-plane clamp (safe with logarithmic depth). */
  thinInstanceClampUnits: 1_000_000,
  /** SpriteManager far-plane clamp (linear depth precision limit). */
  spriteClampUnits: 100_000,
  /** Default layer for macro-scale impostors. */
  macroLayerMask: 0x10000000,
  /** Camera layer mask that sees every layer (spike preview camera). */
  allLayerMask: 0x0fffffff,
} as const;

/** One distant impostor to be drawn by a batch. */
export interface BatchedImpostorItem {
  /** World-space center of the impostor. */
  x: number;
  y: number;
  z: number;
  /** World-space radius; the impostor quad is drawn at twice this size. */
  radius: number;
  /** Per-impostor tint; defaults to white. */
  color?: Color4;
  /** Set false when a full 3D LOD mesh takes over at close range. */
  visible: boolean;
}

/** Per-frame camera state needed to rebuild impostor batches. */
export interface ImpostorCameraState {
  /** Camera world position. */
  x: number;
  y: number;
  z: number;
  /** Camera orientation as a 3x3 rotation matrix (row-major columns in Babylon layout). */
  rotationMatrix: Matrix;
  /** Vertical field of view in radians. */
  fovRadians: number;
  /** Viewport height in CSS pixels. */
  viewportHeightPx: number;
}

/**
 * Computes the apparent on-screen size in pixels of a sphere of the given
 * radius at the given distance, for sub-pixel culling and alpha ramping.
 *
 * @param radius - World-space radius of the impostor.
 * @param distance - Distance from the camera.
 * @param tanHalfFov - Tangent of half the vertical field of view.
 * @param viewportHeightPx - Viewport height in CSS pixels.
 * @returns Apparent diameter in pixels.
 */
export function apparentPixelSize(
  radius: number,
  distance: number,
  tanHalfFov: number,
  viewportHeightPx: number,
): number {
  const safeDist = Math.max(distance, 0.001);
  return (radius / safeDist / tanHalfFov) * viewportHeightPx;
}

/**
 * ThinInstance billboard batch: renders thousands of camera-facing quads in
 * a single draw call with full material access (including logarithmic depth).
 *
 * Each instance supplies its own world matrix, so billboarding is done by
 * copying the camera rotation into the upper 3x3 of every instance matrix.
 */
export class ThinInstanceImpostorBatch {
  private readonly quadMesh: Mesh;
  private readonly matrixBuffer: Float32Array;
  private readonly colorBuffer: Float32Array;
  private readonly clampUnits: number;
  private disposed = false;

  /**
   * Creates the batch.
   *
   * @param name - Unique name for the underlying mesh/material.
   * @param textureUrl - URL of the impostor sprite texture (alpha required).
   * @param maxInstances - Maximum simultaneous impostors.
   * @param scene - Scene that will own the batch.
   * @param layerMask - Render layer the batch belongs to.
   * @param clampUnits - Far-plane clamp distance in world units.
   */
  constructor(
    name: string,
    textureUrl: string,
    maxInstances: number,
    scene: Scene,
    layerMask: number = IMPOSTOR_BATCH_CONSTANTS.macroLayerMask,
    clampUnits: number = IMPOSTOR_BATCH_CONSTANTS.thinInstanceClampUnits,
  ) {
    this.clampUnits = clampUnits;
    this.quadMesh = MeshBuilder.CreatePlane(`${name}_thinQuad`, { size: 1.0 }, scene);
    this.quadMesh.layerMask = layerMask;
    this.quadMesh.alwaysSelectAsActiveMesh = true;
    this.quadMesh.isVisible = true;
    this.quadMesh.doNotSyncBoundingInfo = true;

    const material = new StandardMaterial(`${name}_thinMat`, scene);
    const texture = new Texture(textureUrl, scene);
    texture.hasAlpha = true;
    material.diffuseTexture = texture;
    material.emissiveTexture = texture;
    material.disableLighting = true;
    material.backFaceCulling = false;
    material.useLogarithmicDepth = true;
    this.quadMesh.material = material;

    this.matrixBuffer = new Float32Array(maxInstances * 16);
    this.colorBuffer = new Float32Array(maxInstances * 4);
    this.quadMesh.thinInstanceSetBuffer('matrix', this.matrixBuffer, 16, false);
    this.quadMesh.thinInstanceSetBuffer('color', this.colorBuffer, 4, false);
    this.quadMesh.thinInstanceCount = 0;
    Logger.debug('ThinInstanceImpostorBatch: created', { name, maxInstances });
  }

  /** The underlying thin-instance mesh (exposed for instrumentation/tests). */
  public get mesh(): Mesh {
    return this.quadMesh;
  }

  /** Number of impostors written into the instance buffers last update. */
  public get activeCount(): number {
    return this.quadMesh.thinInstanceCount;
  }

  /**
   * Writes one camera-facing instance matrix (billboard rotation scaled by
   * diameter, translation by the clamped offset) into the matrix buffer.
   *
   * @returns The slot index written (the previous `activeCount`).
   */
  private writeInstanceMatrix(
    buf: Float32Array,
    slot: number,
    diameter: number,
    dx: number,
    dy: number,
    dz: number,
    r00: number,
    r01: number,
    r02: number,
    r10: number,
    r11: number,
    r12: number,
    r20: number,
    r21: number,
    r22: number,
  ): number {
    const offset = slot * 16;
    buf[offset] = r00 * diameter;
    buf[offset + 1] = r01 * diameter;
    buf[offset + 2] = r02 * diameter;
    buf[offset + 3] = 0;
    buf[offset + 4] = r10 * diameter;
    buf[offset + 5] = r11 * diameter;
    buf[offset + 6] = r12 * diameter;
    buf[offset + 7] = 0;
    buf[offset + 8] = r20 * diameter;
    buf[offset + 9] = r21 * diameter;
    buf[offset + 10] = r22 * diameter;
    buf[offset + 11] = 0;
    buf[offset + 12] = dx;
    buf[offset + 13] = dy;
    buf[offset + 14] = dz;
    buf[offset + 15] = 1;
    return slot;
  }

  /**
   * Rebuilds the instance matrices and colors for one frame.
   *
   * @param items - Impostors to draw; invisible items are skipped.
   * @param camera - Current camera pose.
   */
  public update(items: readonly BatchedImpostorItem[], camera: ImpostorCameraState): void {
    if (this.disposed) return;
    const m = camera.rotationMatrix.m;
    const r00 = m[0];
    const r01 = m[1];
    const r02 = m[2];
    const r10 = m[4];
    const r11 = m[5];
    const r12 = m[6];
    const r20 = m[8];
    const r21 = m[9];
    const r22 = m[10];
    const tanHalfFov = Math.tan(camera.fovRadians * 0.5);
    const { subPixelCullPx, alphaRampPx } = IMPOSTOR_BATCH_CONSTANTS;
    const buf = this.matrixBuffer;
    const colors = this.colorBuffer;
    let activeCount = 0;

    for (const item of items) {
      if (!item.visible) continue;

      let dx = item.x - camera.x;
      let dy = item.y - camera.y;
      let dz = item.z - camera.z;
      const dist = Math.hypot(dx, dy, dz);

      const pixelSize = apparentPixelSize(item.radius, dist, tanHalfFov, camera.viewportHeightPx);
      if (pixelSize < subPixelCullPx) continue;

      let diameter = item.radius * 2;
      if (dist > this.clampUnits) {
        const ratio = this.clampUnits / dist;
        dx *= ratio;
        dy *= ratio;
        dz *= ratio;
        diameter *= ratio;
      }

      activeCount = this.writeInstanceMatrix(
        buf,
        activeCount,
        diameter,
        dx,
        dy,
        dz,
        r00,
        r01,
        r02,
        r10,
        r11,
        r12,
        r20,
        r21,
        r22,
      );
      const cOffset = activeCount * 4;
      const col = item.color;
      const alpha = Math.min(1.0, pixelSize / alphaRampPx);
      colors[cOffset] = col?.r ?? 1.0;
      colors[cOffset + 1] = col?.g ?? 1.0;
      colors[cOffset + 2] = col?.b ?? 1.0;
      colors[cOffset + 3] = (col?.a ?? 1.0) * alpha;

      activeCount += 1;
    }

    this.quadMesh.thinInstanceCount = activeCount;
    if (activeCount > 0) {
      this.quadMesh.thinInstanceBufferUpdated('matrix');
      this.quadMesh.thinInstanceBufferUpdated('color');
    }
  }

  /** Disposes the mesh, material, and textures. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.quadMesh.dispose();
    Logger.debug('ThinInstanceImpostorBatch: disposed');
  }
}

/**
 * SpriteManager texture-atlas batch: renders impostors in a single draw call
 * with GPU-side billboarding, at the cost of linear-depth precision.
 *
 * Instances must stay clamped well inside the camera's depth range because
 * SpriteManager does not support logarithmic depth.
 */
export class SpriteAtlasImpostorBatch {
  public readonly manager: SpriteManager;
  private readonly entries: Sprite[] = [];
  private readonly clampUnits: number;
  private disposed = false;

  /**
   * Creates the batch.
   *
   * @param name - Unique name for the sprite manager.
   * @param atlasUrl - URL of the sprite-sheet atlas texture.
   * @param maxCapacity - Maximum simultaneous sprites.
   * @param cellSizePx - Width/height of one atlas cell in pixels.
   * @param scene - Scene that will own the batch.
   * @param layerMask - Render layer the batch belongs to.
   * @param clampUnits - Far-plane clamp distance in world units.
   */
  constructor(
    name: string,
    atlasUrl: string,
    maxCapacity: number,
    cellSizePx: number,
    scene: Scene,
    layerMask: number = IMPOSTOR_BATCH_CONSTANTS.macroLayerMask,
    clampUnits: number = IMPOSTOR_BATCH_CONSTANTS.spriteClampUnits,
  ) {
    this.clampUnits = clampUnits;
    this.manager = new SpriteManager(
      name,
      atlasUrl,
      maxCapacity,
      { width: cellSizePx, height: cellSizePx },
      scene,
    );
    this.manager.layerMask = layerMask;
    Logger.debug('SpriteAtlasImpostorBatch: created', { name, maxCapacity });
  }

  /** Number of impostors visible after the last update. */
  public get activeCount(): number {
    let count = 0;
    for (const sprite of this.entries) {
      if (sprite.isVisible) count += 1;
    }
    return count;
  }

  /**
   * Registers one impostor sprite.
   *
   * @param cellIndex - Atlas cell to draw for this impostor.
   * @param color - Optional tint.
   * @returns The created sprite.
   */
  public register(cellIndex = 0, color?: Color4): Sprite {
    const sprite = new Sprite(`imp_${this.entries.length}`, this.manager);
    sprite.cellIndex = cellIndex;
    if (color) {
      sprite.color = color.clone();
    }
    this.entries.push(sprite);
    return sprite;
  }

  /**
   * Rebuilds sprite positions, sizes, and alpha for one frame.
   *
   * @param items - Impostors to draw; must align 1:1 with registered sprites.
   * @param camera - Current camera pose.
   */
  public update(items: readonly BatchedImpostorItem[], camera: ImpostorCameraState): void {
    if (this.disposed) return;
    const tanHalfFov = Math.tan(camera.fovRadians * 0.5);
    const { subPixelCullPx, alphaRampPx } = IMPOSTOR_BATCH_CONSTANTS;

    for (let i = 0; i < this.entries.length; i += 1) {
      const sprite = this.entries[i];
      const item = items[i];
      if (!item?.visible) {
        sprite.isVisible = false;
        continue;
      }

      let dx = item.x - camera.x;
      let dy = item.y - camera.y;
      let dz = item.z - camera.z;
      const dist = Math.hypot(dx, dy, dz);

      const pixelSize = apparentPixelSize(item.radius, dist, tanHalfFov, camera.viewportHeightPx);
      if (pixelSize < subPixelCullPx) {
        sprite.isVisible = false;
        continue;
      }

      sprite.isVisible = true;
      let diameter = item.radius * 2;
      if (dist > this.clampUnits) {
        const ratio = this.clampUnits / dist;
        dx *= ratio;
        dy *= ratio;
        dz *= ratio;
        diameter *= ratio;
      }

      sprite.position.set(dx, dy, dz);
      sprite.width = diameter;
      sprite.height = diameter;
      sprite.color.a = Math.min(1.0, pixelSize / alphaRampPx);
    }
  }

  /** Disposes the sprite manager and all sprites. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.manager.dispose();
    Logger.debug('SpriteAtlasImpostorBatch: disposed');
  }
}
