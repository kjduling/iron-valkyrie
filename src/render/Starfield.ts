/**
 * Starfield renderer: builds and culls a camera-locked sky of catalog stars.
 */
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Meshes/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import '@babylonjs/core/Culling/ray';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Scene } from '@babylonjs/core/scene';
import catalogRaw from '../../data/starfield/stars.csv?raw';
import { Logger } from '../util/Logger.js';
import type { StarDensity } from './StarDensity.js';
import type { StarRecord } from './StarRecord.js';
import type { IStarfield } from './IStarfield.js';
import {
  STARFIELD_CONSTANTS,
  STARFIELD_MATERIAL_NAME,
  STARFIELD_MESH_NAME,
  computeVisibleStarIndices,
  magnitudeToColor,
  parseStarCatalog,
  raDecToUnitVector,
  starQuadHalfSize,
} from './StarMath.js';
import { RenderLayers } from './RenderLayers.js';
/** Concrete {@link IStarfield} implementation that renders catalog stars as quads. */
export class Starfield implements IStarfield {
  /** Catalog stars sorted dimmest-to-brightest for draw order. */
  private readonly stars: StarRecord[];
  /** Packed unit direction vectors (xyz per star). */
  private readonly directions: Float32Array;
  /** Packed per-star quad basis vectors (u,v) for billboard orientation. */
  private readonly quadBasis: Float32Array;
  /** Starfield mesh, or `null` before create/after dispose. */
  private mesh: Mesh | null = null;
  /** Emissive material, or `null` before create/after dispose. */
  private material: StandardMaterial | null = null;
  /** Mutable vertex position buffer for the quad mesh. */
  private positions: Float32Array | null = null;
  /** Active catalog density. */
  private density: StarDensity = 'dense';
  /** Index of the first star included in sparse mode. */
  private readonly firstSparseIndex: number;
  /** Last camera forward used for culling. */
  private lastForward: Vector3 | null = null;
  /** Last cosine culling limit. */
  private lastCosLimit = -1;
  /** Last camera position used to throttle updates. */
  private lastPosition: Vector3 | null = null;
  /** Currently applied quad half-size in world units. */
  private appliedHalfSize = 0;
  /**
   * Creates a starfield from catalog records.
   *
   * @param stars - Star records to render; defaults to the bundled catalog.
   */
  constructor(stars: StarRecord[] = parseStarCatalog(catalogRaw)) {
    Logger.trace('Starfield: constructing', { injectedStars: stars.length });
    this.stars = [...stars].sort((a, b) => b.magnitude - a.magnitude);
    const sparseStart = this.stars.findIndex(
      (star) => star.magnitude <= STARFIELD_CONSTANTS.sparseMagnitudeMax,
    );
    this.firstSparseIndex = sparseStart === -1 ? this.stars.length : sparseStart;
    this.directions = new Float32Array(this.stars.length * 3);
    this.quadBasis = new Float32Array(this.stars.length * 6);
    this.stars.forEach((star, index) => {
      const base = index * 3;
      const [x, y, z] = raDecToUnitVector(star.raDeg, star.decDeg);
      this.directions[base] = x;
      this.directions[base + 1] = y;
      this.directions[base + 2] = z;
      const useY = Math.abs(y) < 0.9;
      const ax = useY ? 0 : 1;
      const ay = useY ? 1 : 0;
      let ux = ay * z;
      let uy = -ax * z;
      let uz = ax * y - ay * x;
      const uLength = Math.hypot(ux, uy, uz);
      ux /= uLength;
      uy /= uLength;
      uz /= uLength;
      const basis = index * 6;
      this.quadBasis[basis] = ux;
      this.quadBasis[basis + 1] = uy;
      this.quadBasis[basis + 2] = uz;
      this.quadBasis[basis + 3] = y * uz - z * uy;
      this.quadBasis[basis + 4] = z * ux - x * uz;
      this.quadBasis[basis + 5] = x * uy - y * ux;
    });
    Logger.debug('Starfield: catalog prepared', {
      stars: this.stars.length,
      sparseStars: this.stars.length - this.firstSparseIndex,
    });
  }
  /**
   * Creates the underlying resource.
   * @param scene - Input parameter.
   */
  /**
   * Builds the starfield mesh/material in the scene.
   *
   * @param scene - Scene to populate.
   */
  public create(scene: Scene): void {
    Logger.trace('Starfield.create');
    const starCount = this.stars.length;
    const positions = new Float32Array(starCount * 12);
    const colors = new Float32Array(starCount * 16);
    const dimmestMagnitude = this.stars[0]?.magnitude ?? STARFIELD_CONSTANTS.magnitudeMax;
    const brightestMagnitude = this.stars.at(-1)?.magnitude ?? STARFIELD_CONSTANTS.magnitudeMin;
    this.stars.forEach((star, index) => {
      const color = magnitudeToColor(star.magnitude, brightestMagnitude, dimmestMagnitude);
      const base = index * 16;
      for (let corner = 0; corner < 4; corner += 1) {
        colors[base + corner * 4] = color.r;
        colors[base + corner * 4 + 1] = color.g;
        colors[base + corner * 4 + 2] = color.b;
        colors[base + corner * 4 + 3] = 1;
      }
    });
    this.appliedHalfSize = starQuadHalfSize(
      STARFIELD_CONSTANTS.initialFovRad,
      STARFIELD_CONSTANTS.shellRadius,
      STARFIELD_CONSTANTS.apparentSizePx,
      STARFIELD_CONSTANTS.fallbackViewportHeightPx,
    );
    this.fillPositions(positions, this.appliedHalfSize);
    const mesh = new Mesh(STARFIELD_MESH_NAME, scene);
    const vertexData = new VertexData();
    vertexData.positions = positions;
    vertexData.colors = colors;
    vertexData.applyToMesh(mesh);
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.layerMask = RenderLayers.SKYBOX;
    this.mesh = mesh;
    this.positions = positions;
    const material = new StandardMaterial(STARFIELD_MATERIAL_NAME, scene);
    material.emissiveColor = new Color3(1, 1, 1);
    material.disableLighting = true;
    material.backFaceCulling = false;
    mesh.material = material;
    this.material = material;
    this.applyIndices(null, -1);
    Logger.debug('Starfield.create: mesh built', {
      stars: starCount,
      density: this.density,
      quadHalfSize: this.appliedHalfSize,
    });
  }
  /**
   * SetDensity.
   * @param density - Input parameter.
   */
  /**
   * Switches the active catalog density and rebuilds indices.
   *
   * @param density - Desired density preset.
   */
  public setDensity(density: StarDensity): void {
    Logger.debug('Starfield.setDensity', { from: this.density, to: density });
    this.density = density;
    if (!this.mesh) return;
    this.applyIndices(this.lastForward, this.lastCosLimit);
  }
  /**
   * UpdateCamera.
   * @param camera - Input parameter.
   */
  /**
   * Re-centers, re-sizes, and re-culls the starfield for the camera.
   *
   * @param camera - Active camera.
   */
  public updateCamera(camera: Camera): void {
    if (!this.mesh) return;
    this.syncStarSize(camera);
    const forward = camera.getForwardRay().direction.clone();
    const position = camera.globalPosition;
    if (
      this.lastPosition &&
      this.lastForward &&
      Vector3.Distance(position, this.lastPosition) < STARFIELD_CONSTANTS.positionEpsilon &&
      1 - Vector3.Dot(forward, this.lastForward) < STARFIELD_CONSTANTS.forwardEpsilon
    ) {
      return;
    }
    this.mesh.position.copyFrom(position);
    const cosLimit = Starfield.computeCosLimit(camera);
    this.lastForward = forward;
    this.lastCosLimit = cosLimit;
    this.lastPosition = position.clone();
    this.applyIndices(forward, cosLimit);
  }
  /**
   * Gets the starCount.
   */
  /** Number of stars drawn for the active density. */
  public get starCount(): number {
    const [start, end] = this.densityRange();
    return end - start;
  }
  /**
   * Disposes resources owned by this instance.
   */
  /** Disposes mesh/material resources. */
  public dispose(): void {
    Logger.debug('Starfield.dispose', { hadMesh: this.mesh !== null });
    this.mesh?.dispose();
    this.material?.dispose();
    this.mesh = null;
    this.material = null;
    this.positions = null;
  }
  /**
   * DensityRange.
   * @returns Result value.
   */
  private densityRange(): [number, number] {
    return this.density === 'sparse'
      ? [this.firstSparseIndex, this.stars.length]
      : [0, this.stars.length];
  }
  /**
   * SyncStarSize.
   * @param camera - Input parameter.
   */
  private syncStarSize(camera: Camera): void {
    const positions = this.positions;
    if (!positions) return;
    const engine = camera.getScene().getEngine();
    const halfSize = starQuadHalfSize(
      camera.fov,
      STARFIELD_CONSTANTS.shellRadius,
      STARFIELD_CONSTANTS.apparentSizePx,
      this.viewportCssHeight(engine),
    );
    if (Math.abs(halfSize - this.appliedHalfSize) <= halfSize * 1e-6) return;
    Logger.debug('Starfield.syncStarSize: quad size changed', {
      from: this.appliedHalfSize,
      to: halfSize,
    });
    this.appliedHalfSize = halfSize;
    this.fillPositions(positions, halfSize);
    this.mesh?.setVerticesData(VertexBuffer.PositionKind, positions);
  }
  /**
   * ViewportCssHeight.
   * @param engine - Input parameter.
   * @returns Result value.
   */
  private viewportCssHeight(engine: AbstractEngine): number {
    const canvas = engine.getRenderingCanvas();
    if (canvas && canvas.clientHeight > 0) return canvas.clientHeight;
    const cssHeight = engine.getRenderHeight() * engine.getHardwareScalingLevel();
    return cssHeight > 0 ? cssHeight : STARFIELD_CONSTANTS.fallbackViewportHeightPx;
  }
  /**
   * FillPositions.
   * @param positions - Input parameter.
   * @param halfSize - Input parameter.
   */
  private fillPositions(positions: Float32Array, halfSize: number): void {
    const radius = STARFIELD_CONSTANTS.shellRadius;
    for (let star = 0; star < this.stars.length; star += 1) {
      const d = star * 3;
      const b = star * 6;
      const cx = this.directions[d] * radius;
      const cy = this.directions[d + 1] * radius;
      const cz = this.directions[d + 2] * radius;
      const ux = this.quadBasis[b] * halfSize;
      const uy = this.quadBasis[b + 1] * halfSize;
      const uz = this.quadBasis[b + 2] * halfSize;
      const vx = this.quadBasis[b + 3] * halfSize;
      const vy = this.quadBasis[b + 4] * halfSize;
      const vz = this.quadBasis[b + 5] * halfSize;
      const p = star * 12;
      positions[p] = cx - ux - vx;
      positions[p + 1] = cy - uy - vy;
      positions[p + 2] = cz - uz - vz;
      positions[p + 3] = cx + ux - vx;
      positions[p + 4] = cy + uy - vy;
      positions[p + 5] = cz + uz - vz;
      positions[p + 6] = cx + ux + vx;
      positions[p + 7] = cy + uy + vy;
      positions[p + 8] = cz + uz + vz;
      positions[p + 9] = cx - ux + vx;
      positions[p + 10] = cy - uy + vy;
      positions[p + 11] = cz - uz + vz;
    }
  }
  /**
   * ApplyIndices.
   * @param forward - Input parameter.
   * @param cosLimit - Input parameter.
   */
  private applyIndices(forward: Vector3 | null, cosLimit: number): void {
    if (!this.mesh) return;
    const [start, end] = this.densityRange();
    let starIndices: Uint32Array;
    if (forward === null || cosLimit <= -1) {
      starIndices = new Uint32Array(end - start);
      for (let i = 0; i < starIndices.length; i += 1) starIndices[i] = start + i;
    } else {
      starIndices = computeVisibleStarIndices(this.directions, forward, cosLimit, start, end);
    }
    const indices = new Uint32Array(starIndices.length * 6);
    for (let k = 0; k < starIndices.length; k += 1) {
      const v = starIndices[k] * 4;
      const o = k * 6;
      indices[o] = v;
      indices[o + 1] = v + 1;
      indices[o + 2] = v + 2;
      indices[o + 3] = v;
      indices[o + 4] = v + 2;
      indices[o + 5] = v + 3;
    }
    this.mesh.setIndices(indices);
    Logger.trace('Starfield.applyIndices: index buffer rebuilt', {
      drawn: starIndices.length,
      candidates: end - start,
      culled: end - start - starIndices.length,
    });
  }
  /**
   * ComputeCosLimit.
   * @param camera - Input parameter.
   * @returns Result value.
   */
  private static computeCosLimit(camera: Camera): number {
    const { cullMarginRad, cullDisabledFovRad } = STARFIELD_CONSTANTS;
    const fov = Math.min(camera.fov, Math.PI);
    if (fov >= cullDisabledFovRad) return -1;
    const engine = camera.getScene().getEngine();
    const aspect = engine.getAspectRatio(camera);
    const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
    const halfV = fov / 2;
    const tanV = Math.tan(halfV);
    const tanH = tanV * safeAspect;
    const cornerAngle = Math.acos(1 / Math.sqrt(1 + tanV * tanV + tanH * tanH));
    return Math.cos(Math.min(cornerAngle + cullMarginRad, Math.PI));
  }
}
/**
 * CreateStarfield.
 * @param scene - Input parameter.
 * @param stars - Input parameter.
 * @returns Result value.
 */
/**
 * Creates and initializes a starfield in the scene.
 *
 * @param scene - Scene that will own the starfield.
 * @param stars - Optional star records (defaults to bundled catalog).
 * @returns The created starfield.
 */
export function createStarfield(scene: Scene, stars?: StarRecord[]): IStarfield {
  Logger.trace('createStarfield', { stars: stars?.length });
  const starfield = new Starfield(stars);
  starfield.create(scene);
  return starfield;
}
