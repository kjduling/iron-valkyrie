/**
 * Mercury renderer: a textured sphere on its real elliptical orbit around the
 * sun (at the system origin), with real sidereal spin, real axial tilt, real
 * orbital inclination, and a toggleable orbit line.
 *
 * Orbital phase and axial spin are derived deterministically from the shared
 * UTC epoch (CelestialEpoch.ts): angles are computed from
 * deltaDays = (targetMs - epochMs) / 86,400,000 in float64 and wrapped to
 * [0, 2π) before touching Babylon transforms, never accumulated per frame.
 *
 * Scale: 1 scene unit = 6000 km, matching the sun's scale
 * (SUN_CONSTANTS.kmToUnits1 in Sun.ts).
 */
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { GreasedLineMesh } from '@babylonjs/core/Meshes/GreasedLine/greasedLineMesh';
import type { Scene } from '@babylonjs/core/scene';
import { Logger } from '../util/Logger.js';
import { CELESTIAL_EPOCH_MS, TWO_PI, deltaDaysBetween, wrapAngleTwoPi } from './CelestialEpoch.js';
import { DoubleVector3 } from './DoubleVector3.js';
import { createOrbitLine } from './OrbitLineRenderer.js';
import { RenderLayers } from './RenderLayers.js';
import type { ISpatialEntity } from './ISpatialEntity.js';
import type { IMercury } from './IMercury.js';
/** Degrees to radians conversion factor. */
const DEGREES_TO_RADIANS = Math.PI / 180;
/** Maximum Newton-Raphson iterations when solving Kepler's equation. */
const KEPLER_MAX_ITERATIONS = 12;
/** Convergence tolerance (radians) for the Kepler solver. */
const KEPLER_TOLERANCE = 1e-12;
/** The real Mercury's sidereal rotation period, in days. */
export const MERCURY_SIDEREAL_ROTATION_DAYS = 58.646;
/** The real Mercury's sidereal orbital period, in days. */
export const MERCURY_ORBITAL_PERIOD_DAYS = 87.969;
/** Tuning constants for the Mercury mesh, orbit, and orbit line. */
export const MERCURY_CONSTANTS = {
  textureUrl: 'textures/2k_mercury.jpg',
  segments: 32,
  /** Mean radius of Mercury, in km. */
  radiusKm: 2439.7,
  /** Scene scale: km per scene unit, matching the sun's scale. */
  kmToUnits: 6000,
  /** Semi-major axis of Mercury's orbit, in km. */
  semiMajorAxisKm: 57909050,
  /** Orbital eccentricity — Mercury's orbit is genuinely elliptical. */
  eccentricity: 0.20563,
  /** Real axial tilt in degrees (Mercury is nearly upright). */
  axialTiltDegrees: 0.034,
  /** Real inclination of Mercury's orbital plane to the ecliptic, degrees. */
  orbitalInclinationDegrees: 7.005,
  /** Real longitude of the ascending node (Ω), degrees — orients the node line. */
  longitudeOfAscendingNodeDegrees: 48.331,
  /** Real argument of perihelion (ω), degrees — orients perihelion in the plane. */
  argumentOfPerihelionDegrees: 29.124,
  /** Number of samples used to draw the orbit line. */
  orbitLineSamples: 256,
  /** RGB color of the orbit line. */
  orbitLineColor: { r: 0.35, g: 0.38, b: 0.45 },
} as const;
/** Mercury radius converted into scene units. */
export const MERCURY_RADIUS_UNITS = MERCURY_CONSTANTS.radiusKm / MERCURY_CONSTANTS.kmToUnits;
/** Mercury's semi-major axis converted into scene units (~9651.5). */
export const MERCURY_SEMI_MAJOR_AXIS_UNITS =
  MERCURY_CONSTANTS.semiMajorAxisKm / MERCURY_CONSTANTS.kmToUnits;
/** Mercury's semi-minor axis converted into scene units. */
export const MERCURY_SEMI_MINOR_AXIS_UNITS =
  MERCURY_SEMI_MAJOR_AXIS_UNITS * Math.sqrt(1 - MERCURY_CONSTANTS.eccentricity ** 2);
/** Scene mesh name for the Mercury sphere. */
export const MERCURY_MESH_NAME = 'mercury';
/** Scene material name for the Mercury material. */
export const MERCURY_MATERIAL_NAME = 'mercuryMaterial';
/** Scene node name for the axial-tilt pivot. */
export const MERCURY_TILT_NODE_NAME = 'mercuryTiltNode';
/** Scene mesh name for the orbit line. */
export const MERCURY_ORBIT_LINE_NAME = 'mercuryOrbitLine';
/**
 * Normalizes an angle in radians to the range [-π, π].
 *
 * @param radians - Angle to normalize.
 * @returns The equivalent angle in [-π, π].
 */
function normalizeAngle(radians: number): number {
  const twoPi = Math.PI * 2;
  return ((((radians + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}
/**
 * Solves Kepler's equation M = E - e·sin(E) for the eccentric anomaly E
 * using Newton-Raphson iteration.
 *
 * @param meanAnomalyRad - Mean anomaly M, in radians.
 * @param eccentricity - Orbital eccentricity e (0 ≤ e < 1).
 * @returns The eccentric anomaly E, in radians.
 */
export function solveKeplerEquation(meanAnomalyRad: number, eccentricity: number): number {
  const M = normalizeAngle(meanAnomalyRad);
  let E = M;
  for (let iteration = 0; iteration < KEPLER_MAX_ITERATIONS; iteration++) {
    const delta = (E - eccentricity * Math.sin(E) - M) / (1 - eccentricity * Math.cos(E));
    E -= delta;
    if (Math.abs(delta) < KEPLER_TOLERANCE) break;
  }
  return E;
}
/**
 * Maps a point in Mercury's orbital plane (x, z) into ecliptic space using
 * the real orbital-element rotations, composed as Ry(Ω)·Rx(i)·Ry(ω):
 *
 * 1. Argument of perihelion (ω): rotates the point within the orbital plane
 *    about Y, so perihelion (+X in-plane) points at its real in-plane angle.
 * 2. Inclination (i): tilts the plane about the X axis (the line of nodes).
 * 3. Longitude of the ascending node (Ω): rotates the node line about Y so
 *    the plane's intersection with the ecliptic sits at its real direction.
 *
 * The sun sits at the origin (one focus of the ellipse).
 *
 * @param x - Coordinate in the orbital plane, scene units.
 * @param z - Coordinate in the orbital plane, scene units.
 * @returns The position in ecliptic space (Y-up).
 */
export function orbitPointToEcliptic(x: number, z: number): Vector3 {
  const omega = MERCURY_CONSTANTS.argumentOfPerihelionDegrees * DEGREES_TO_RADIANS;
  const inclination = MERCURY_CONSTANTS.orbitalInclinationDegrees * DEGREES_TO_RADIANS;
  const node = MERCURY_CONSTANTS.longitudeOfAscendingNodeDegrees * DEGREES_TO_RADIANS;
  // 1. Argument of perihelion: rotate within the orbital plane about Y.
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);
  const planeX = x * cosW + z * sinW;
  const planeZ = -x * sinW + z * cosW;
  // 2. Inclination: tilt the plane about the X axis (line of nodes).
  const sinI = Math.sin(inclination);
  const cosI = Math.cos(inclination);
  const y = -planeZ * sinI;
  const inclinedZ = planeZ * cosI;
  // 3. Longitude of the ascending node: rotate the node line about Y.
  const cosN = Math.cos(node);
  const sinN = Math.sin(node);
  return new Vector3(planeX * cosN + inclinedZ * sinN, y, -planeX * sinN + inclinedZ * cosN);
}
/**
 * Computes Mercury's epoch-anchored mean anomaly.
 *
 * The mean anomaly is ((deltaDays / orbital period) · 2π), wrapped to
 * [0, 2π) so the Kepler solver never sees large unbounded values.
 *
 * @param deltaDays - Days elapsed since the shared UTC epoch (may be negative).
 * @returns Mean anomaly in radians, in [0, 2π).
 */
export function mercuryMeanAnomalyAtDays(deltaDays: number): number {
  return wrapAngleTwoPi((deltaDays / MERCURY_ORBITAL_PERIOD_DAYS) * TWO_PI);
}
/**
 * Computes Mercury's epoch-anchored axial spin angle.
 *
 * The spin angle is ((deltaDays / sidereal rotation period) · 2π), wrapped
 * to [0, 2π). It is applied only to the planet mesh's local Y axis, under
 * the axial-tilt pivot.
 *
 * @param deltaDays - Days elapsed since the shared UTC epoch (may be negative).
 * @returns Spin angle in radians, in [0, 2π).
 */
export function mercurySpinAtDays(deltaDays: number): number {
  return wrapAngleTwoPi((deltaDays / MERCURY_SIDEREAL_ROTATION_DAYS) * TWO_PI);
}
/**
 * Computes Mercury's ecliptic-space position at an epoch-anchored time.
 *
 * At deltaDays = 0 (the shared epoch) Mercury is at perihelion, whose
 * direction in ecliptic space is set by the real argument of perihelion (ω)
 * and ascending node (Ω); it orbits with the real period and eccentricity.
 *
 * @param deltaDays - Days elapsed since the shared UTC epoch (may be negative).
 * @returns Mercury's position in ecliptic space, scene units.
 */
export function mercuryPositionAtDays(deltaDays: number): Vector3 {
  const meanAnomaly = mercuryMeanAnomalyAtDays(deltaDays);
  const E = solveKeplerEquation(meanAnomaly, MERCURY_CONSTANTS.eccentricity);
  const x = MERCURY_SEMI_MAJOR_AXIS_UNITS * (Math.cos(E) - MERCURY_CONSTANTS.eccentricity);
  const z = MERCURY_SEMI_MINOR_AXIS_UNITS * Math.sin(E);
  return orbitPointToEcliptic(x, z);
}
/** Concrete {@link IMercury} implementation backed by Babylon meshes. */
export class Mercury implements IMercury, ISpatialEntity {
  /** Mercury sphere mesh, or `null` after disposal. */
  private _mesh: Mesh | null = null;
  /** Orbit path line (anti-aliased GreasedLine), or `null` after disposal. */
  private _orbitLine: GreasedLineMesh | null = null;
  /** Tilt pivot parenting the mesh, or `null` after disposal. */
  private _tiltNode: TransformNode | null = null;
  /** Current simulation time in ms since the Unix epoch (float64). */
  private _simulationMs = CELESTIAL_EPOCH_MS;
  /** True simulation position in float64 (meters from origin). */
  public readonly worldPosition = new DoubleVector3(0, 0, 0);
  /**
   * Creates the Mercury mesh, material, tilt pivot, and orbit line, then
   * anchors the orbital phase and axial spin to the given UTC time.
   *
   * @param scene - Scene that will own the Mercury resources.
   * @param initialUtcMs - UTC time in ms since the Unix epoch used for the
   *   initial orbital phase and spin; defaults to the current time.
   */
  public constructor(scene: Scene, initialUtcMs: number = Date.now()) {
    Logger.trace('Mercury: constructing');
    const radius = MERCURY_RADIUS_UNITS;
    // Unit-radius sphere (radius 1.0): FloatingOriginManager clamps distant
    // celestials and re-scales the visual node by radius * ratio, so the
    // geometry must not bake in the true size (design/Notes.md Part 3).
    const mesh = MeshBuilder.CreateSphere(
      MERCURY_MESH_NAME,
      { diameter: 2, segments: MERCURY_CONSTANTS.segments },
      scene,
    );
    const material = new StandardMaterial(MERCURY_MATERIAL_NAME, scene);
    material.diffuseTexture = new Texture(MERCURY_CONSTANTS.textureUrl, scene);
    material.specularColor = new Color3(0.1, 0.1, 0.1);
    material.useLogarithmicDepth = true;
    mesh.material = material;
    mesh.layerMask = RenderLayers.MACRO;
    // Tilt pivot: spin happens on the mesh's local Y, the pivot applies the
    // real axial tilt in world space regardless of mesh Euler order.
    const tiltNode = new TransformNode(MERCURY_TILT_NODE_NAME, scene);
    tiltNode.rotation.z = MERCURY_CONSTANTS.axialTiltDegrees * DEGREES_TO_RADIANS;
    // The tilt pivot is the visual node synced by FloatingOriginManager; it
    // carries the true-radius scale so the unit-radius mesh renders at size.
    tiltNode.scaling.setAll(radius);
    mesh.parent = tiltNode;
    this._orbitLine = this._buildOrbitLine(scene);
    this._mesh = mesh;
    this._tiltNode = tiltNode;
    this.syncMercuryAt(initialUtcMs);
    Logger.debug('Mercury: built', {
      radiusUnits: radius,
      semiMajorAxisUnits: MERCURY_SEMI_MAJOR_AXIS_UNITS,
      eccentricity: MERCURY_CONSTANTS.eccentricity,
    });
  }
  /**
   * Builds the elliptical orbit path line in the inclined orbital plane.
   *
   * Points are generated with the same Kepler-element rotations as
   * {@link mercuryPositionAtDays} (via orbitPointToEcliptic), so the line
   * traces exactly the path Mercury flies, and stay in orbit-local space
   * (sun-centered) for floating-origin precision. The line itself is an
   * anti-aliased GreasedLine created by {@link createOrbitLine}.
   *
   * @param scene - Scene that will own the line mesh.
   * @returns The created orbit line.
   */
  private _buildOrbitLine(scene: Scene): GreasedLineMesh {
    const points: Vector3[] = [];
    const samples = MERCURY_CONSTANTS.orbitLineSamples;
    for (let i = 0; i <= samples; i++) {
      const E = (i / samples) * Math.PI * 2;
      const x = MERCURY_SEMI_MAJOR_AXIS_UNITS * (Math.cos(E) - MERCURY_CONSTANTS.eccentricity);
      const z = MERCURY_SEMI_MINOR_AXIS_UNITS * Math.sin(E);
      points.push(orbitPointToEcliptic(x, z));
    }
    return createOrbitLine(scene, {
      name: MERCURY_ORBIT_LINE_NAME,
      points,
      color: MERCURY_CONSTANTS.orbitLineColor,
    });
  }
  /** Unique identifier for this spatial entity. */
  public get id(): string {
    return MERCURY_MESH_NAME;
  }

  /** The tilt pivot node as the visual node for floating origin sync. */
  public get visualNode(): TransformNode {
    return this._tiltNode!;
  }

  /** True radius in scene units (same space as worldPosition). */
  public get radius(): number {
    return MERCURY_RADIUS_UNITS;
  }

  /** Whether this entity participates in macro-scale impostor clamping. */
  public get isCelestial(): boolean {
    return true;
  }

  /** Mercury's sphere mesh, or `null` after disposal. */
  public get mesh(): Mesh | null {
    return this._mesh;
  }
  /** The orbit path line mesh, or `null` after disposal. */
  public get orbitLine(): GreasedLineMesh | null {
    return this._orbitLine;
  }
  /**
   * Re-anchors Mercury's orbital phase and axial spin to a UTC time.
   *
   * Computes deltaDays = (utcMs - epochMs) / 86,400,000 in float64 and
   * writes the wrapped [0, 2π) angles to the transforms. The axial-tilt
   * pivot, orbit line, materials, and node hierarchy are never modified, so
   * this is safe to call on load and on server time-resync events.
   *
   * @param utcMs - UTC time in milliseconds since the Unix epoch.
   */
  public syncMercuryAt(utcMs: number): void {
    if (!this._mesh || !this._tiltNode) return;
    this._simulationMs = utcMs;
    this._applyCelestialTime();
    Logger.debug('Mercury.syncMercuryAt', {
      utcMs,
      deltaDays: deltaDaysBetween(CELESTIAL_EPOCH_MS, utcMs),
    });
  }
  /**
   * Advances Mercury by a time step. Angles are re-derived from the
   * anchored simulation clock every frame rather than accumulated, so no
   * drift builds up in the orbital phase or spin.
   *
   * @param dtSeconds - Elapsed time since last update, in seconds.
   */
  public update(dtSeconds: number): void {
    if (!this._mesh || !this._tiltNode) return;
    this._simulationMs += dtSeconds * 1000;
    this._applyCelestialTime();
  }
  /**
   * Writes the epoch-anchored orbital position and spin angle to the
   * simulation state. Mean anomaly feeds the existing Kepler solver; spin
   * is applied only to the mesh's local Y axis under the tilt pivot.
   *
   * The orbital position is written to worldPosition (float64). The
   * FloatingOriginManager syncs the visual node position from there.
   */
  private _applyCelestialTime(): void {
    if (!this._mesh || !this._tiltNode) return;
    const deltaDays = deltaDaysBetween(CELESTIAL_EPOCH_MS, this._simulationMs);
    const position = mercuryPositionAtDays(deltaDays);
    // Write to float64 simulation position (FloatingOriginManager syncs visual).
    this.worldPosition.set(position.x, position.y, position.z);
    this._mesh.rotation.y = mercurySpinAtDays(deltaDays);
    Logger.trace('Mercury._applyCelestialTime', {
      deltaDays,
      position: this.worldPosition.toString(),
      spinRad: this._mesh.rotation.y,
    });
  }
  /**
   * Shows or hides the orbit line.
   *
   * @param visible - True to show the line, false to hide it.
   */
  public setOrbitLineVisible(visible: boolean): void {
    if (!this._orbitLine) return;
    this._orbitLine.isVisible = visible;
    Logger.debug('Mercury.setOrbitLineVisible', { visible });
  }
  /**
   * Disposes resources owned by this instance.
   */
  public dispose(): void {
    Logger.debug('Mercury.dispose', { hadMesh: this._mesh !== null });
    this._orbitLine?.dispose();
    this._tiltNode?.dispose();
    this._mesh?.dispose(false, true);
    this._mesh = null;
    this._orbitLine = null;
    this._tiltNode = null;
  }
}
/**
 * CreateMercury.
 * @param scene - Scene that will own the Mercury resources.
 * @param initialUtcMs - Optional UTC anchor in ms since the Unix epoch;
 *   defaults to the current time.
 * @returns Result value.
 */
export function createMercury(scene: Scene, initialUtcMs?: number): IMercury {
  Logger.trace('createMercury');
  return new Mercury(scene, initialUtcMs ?? Date.now());
}
