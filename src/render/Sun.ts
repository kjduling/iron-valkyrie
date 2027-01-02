/**
 * Sun renderer: a glowing sphere and point light at the system origin.
 *
 * Registers as a spatial entity with the FloatingOriginManager so its
 * visual position is kept camera-relative (float32-safe) while its
 * true simulation position is tracked in float64.
 */
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { Logger } from '../util/Logger.js';
import { DoubleVector3 } from './DoubleVector3.js';
import { RenderLayers } from './RenderLayers.js';
import type { ISpatialEntity } from './ISpatialEntity.js';
import type { ISun } from './ISun.js';
/** Seconds in one real-world day. */
const SECONDS_PER_DAY = 24 * 60 * 60;
/** The real Sun's equatorial sidereal rotation period, in days. */
export const SUN_SIDEREAL_ROTATION_DAYS = 24.47;
/** Tuning constants for the sun mesh, light, and glow. */
export const SUN_CONSTANTS = {
  textureUrl: 'textures/2k_sun.jpg',
  segments: 64,
  glowIntensity: 1.5,
  lightIntensity: 3,
  lightRange: 30000,
  /** Real-world spin: one rotation per sidereal rotation period (rad/s). */
  spinRate: (2 * Math.PI) / (SUN_SIDEREAL_ROTATION_DAYS * SECONDS_PER_DAY),
  sunRadiusKm: 695700,
  kmToUnits1: 6000,
} as const;
/** Sun radius converted into scene units. */
export const SUN_RADIUS_UNITS = SUN_CONSTANTS.sunRadiusKm / SUN_CONSTANTS.kmToUnits1;
/** Scene mesh name for the sun. */
export const SUN_MESH_NAME = 'sun';
/** Scene material name for the sun. */
export const SUN_MATERIAL_NAME = 'sunMaterial';
/** Scene light name for the sun. */
export const SUN_LIGHT_NAME = 'sunLight';
/** Glow layer name used for the sun halo. */
export const SUN_GLOW_LAYER_NAME = 'sunGlowLayer';
/** Concrete {@link ISun} implementation backed by Babylon meshes/lights. */
export class Sun implements ISun, ISpatialEntity {
  /** Sun sphere mesh, or `null` after disposal. */
  private _mesh: Mesh | null = null;
  /** Point light emitted by the sun, or `null` after disposal. */
  private _light: PointLight | null = null;
  /** Glow layer highlighting the sun mesh, or `null` after disposal. */
  private _glowLayer: GlowLayer | null = null;
  /** True simulation position in float64 (meters from origin). */
  public readonly worldPosition = new DoubleVector3(0, 0, 0);
  /**
   * Creates the sun mesh, material, light, and glow layer.
   *
   * @param scene - Scene that will own the sun resources.
   */
  public constructor(scene: Scene) {
    Logger.trace('Sun: constructing');
    const radius = SUN_RADIUS_UNITS;
    // Unit-radius sphere (radius 1.0): FloatingOriginManager clamps distant
    // celestials and re-scales the mesh by radius * ratio, so scaling.setAll
    // must map directly to the true size (design/Notes.md Part 3).
    const mesh = MeshBuilder.CreateSphere(
      SUN_MESH_NAME,
      { diameter: 2, segments: SUN_CONSTANTS.segments },
      scene,
    );
    mesh.scaling.setAll(radius);
    const material = new StandardMaterial(SUN_MATERIAL_NAME, scene);
    material.emissiveTexture = new Texture(SUN_CONSTANTS.textureUrl, scene);
    material.emissiveColor = Color3.White();
    material.disableLighting = true;
    material.useLogarithmicDepth = true;
    mesh.material = material;
    mesh.layerMask = RenderLayers.MACRO;
    const light = new PointLight(SUN_LIGHT_NAME, Vector3.Zero(), scene);
    light.intensity = SUN_CONSTANTS.lightIntensity;
    light.range = SUN_CONSTANTS.lightRange;
    const glowLayer = new GlowLayer(SUN_GLOW_LAYER_NAME, scene);
    glowLayer.intensity = SUN_CONSTANTS.glowIntensity;
    glowLayer.addIncludedOnlyMesh(mesh);
    this._mesh = mesh;
    this._light = light;
    this._glowLayer = glowLayer;
    Logger.debug('Sun: built', {
      radiusUnits: radius,
      segments: SUN_CONSTANTS.segments,
      lightRange: SUN_CONSTANTS.lightRange,
    });
  }

  /** Unique identifier for this spatial entity. */
  public get id(): string {
    return SUN_MESH_NAME;
  }

  /** The sun mesh as a TransformNode for floating origin sync. */
  public get visualNode(): Mesh {
    return this._mesh!;
  }

  /** True radius in scene units (same space as worldPosition). */
  public get radius(): number {
    return SUN_RADIUS_UNITS;
  }

  /** Whether this entity participates in macro-scale impostor clamping. */
  public get isCelestial(): boolean {
    return true;
  }
  /** The sun's sphere mesh, or `null` after disposal. */
  public get mesh(): Mesh | null {
    return this._mesh;
  }
  /** The sun's point light, or `null` after disposal. */
  public get light(): PointLight | null {
    return this._light;
  }
  /**
   * Advances the sun's spin.
   *
   * @param dtSeconds - Elapsed time since last update, in seconds.
   */
  public update(dtSeconds: number): void {
    if (!this._mesh) return;
    const TWO_PI = Math.PI * 2;
    this._mesh.rotation.y = (this._mesh.rotation.y + SUN_CONSTANTS.spinRate * dtSeconds) % TWO_PI;
    Logger.trace('Sun.update', { rotationY: this._mesh.rotation.y });
  }
  /**
   * Disposes resources owned by this instance.
   */
  public dispose(): void {
    Logger.debug('Sun.dispose', { hadMesh: this._mesh !== null });
    this._glowLayer?.dispose();
    this._light?.dispose();
    this._mesh?.dispose(false, true);
    this._mesh = null;
    this._light = null;
    this._glowLayer = null;
  }
}
/**
 * CreateSun.
 * @param scene - Input parameter.
 * @returns Result value.
 */
export function createSun(scene: Scene): ISun {
  Logger.trace('createSun');
  return new Sun(scene);
}
