/**
 * Orbit line renderer: builds anti-aliased GreasedLine orbit trajectories and
 * applies Elite: Dangerous-style proximity fading.
 *
 * Standard MeshBuilder.CreateLines renders 1-pixel GL_LINES, which alias
 * badly and lack thickness control over solar-system distances. Babylon's
 * GreasedLine (CreateGreasedLine) builds camera-facing ribbon geometry with
 * screen-space width and anti-aliasing instead.
 *
 * Orbit points are supplied pre-computed in parent-body-centered (orbit-local)
 * space so vertex buffers stay compact under the floating origin; the caller
 * anchors the resulting mesh to the parent body's camera-relative position
 * (see Main.ts). The line is assigned to the MACRO render layer with
 * logarithmic depth so it never Z-fights with planetary rings.
 *
 * Fading: as the camera approaches the orbiting body, the line fades out
 * between 15x and 4x the body's radius so it never cuts across the planet's
 * surface during approach (the alpha fade rides StandardMaterial.alpha, which
 * the standard fragment shader folds into vDiffuseColor.a; additive blending
 * means alpha 0 contributes nothing). The plugin's own `visibility` uniform
 * is a step-based line-reveal ratio and is deliberately not used for fading.
 *
 * @see design/Notes.md Part 1 — Anti-Aliased Orbit Lines
 */
import { CreateGreasedLine } from '@babylonjs/core/Meshes/Builders/greasedLineBuilder';
import type { GreasedLineMesh } from '@babylonjs/core/Meshes/GreasedLine/greasedLineMesh';
import { GreasedLineMeshMaterialType } from '@babylonjs/core/Materials/GreasedLine/greasedLineMaterialInterfaces';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { Logger } from '../util/Logger.js';
import type { DoubleVector3 } from './DoubleVector3.js';
import { RenderLayers } from './RenderLayers.js';

/** Tuning constants for orbit line rendering and proximity fading. */
export const ORBIT_LINE_CONSTANTS = {
  /**
   * Line width in pixels. GreasedLine's sizeAttenuation flag is inverted
   * relative to its name: true = width in screen pixels (constant apparent
   * width at all distances, the Elite-style look), false = width in scene
   * units (perspective-shrinks to a hairline at range). We want pixels.
   */
  lineWidth: 2.5,
  /** Maximum line opacity when the camera is far from the orbiting body. */
  maxAlpha: 0.85,
  /** Proximity fade begins when the camera is within this many body radii. */
  fadeStartRadiusFactor: 15,
  /** Line is fully faded when the camera is within this many body radii. */
  fadeEndRadiusFactor: 4,
  /** At or below this proximity alpha the line is disabled entirely. */
  disableAlphaThreshold: 0.01,
} as const;

/** Options for {@link createOrbitLine}. */
export interface IOrbitLineOptions {
  /** Scene mesh name for the orbit line. */
  name: string;
  /**
   * Closed-loop orbit points in parent-body-centered space, in scene units.
   * The first point should coincide with the last to close the loop.
   */
  points: Vector3[];
  /** Line color as RGB components in [0, 1]. */
  color: { r: number; g: number; b: number };
}

/**
 * Creates an anti-aliased orbit line from orbit-local points.
 *
 * The line is camera-facing with a constant screen-space width, assigned to
 * the MACRO render layer, and configured with logarithmic depth, no
 * lighting, and additive blending for the glowing holographic HUD look.
 * The caller is responsible for anchoring the returned mesh to its parent
 * body's camera-relative position each frame (floating origin).
 *
 * @param scene - Scene that will own the line mesh.
 * @param options - Line name, orbit-local points, and color.
 * @returns The created GreasedLine mesh.
 */
export function createOrbitLine(scene: Scene, options: IOrbitLineOptions): GreasedLineMesh {
  const { r, g, b } = options.color;
  const line = CreateGreasedLine(
    options.name,
    { points: options.points, updatable: false },
    {
      color: new Color3(r, g, b),
      width: ORBIT_LINE_CONSTANTS.lineWidth,
      // true = constant screen-space pixel width (see lineWidth docs); the
      // plugin shader scales the ribbon offset by clip-space w so the line
      // never tapers with distance.
      sizeAttenuation: true,
      materialType: GreasedLineMeshMaterialType.MATERIAL_TYPE_STANDARD,
      useColors: false,
    },
    scene,
  ) as GreasedLineMesh;
  line.isPickable = false;
  line.layerMask = RenderLayers.MACRO;
  const material = line.material as StandardMaterial | null;
  if (material) {
    material.useLogarithmicDepth = true;
    material.disableLighting = true;
    // Engine.ALPHA_ADD: COLOR = SRC_ALPHA * SRC + DEST, so the alpha fade
    // below scales the line's contribution smoothly to zero.
    material.alphaMode = Constants.ALPHA_ADD;
    material.alpha = ORBIT_LINE_CONSTANTS.maxAlpha;
    // The builder assigns the host material but Babylon meshes never dispose
    // their material; the renderer created it, so the renderer disposes it.
    line.onDisposeObservable.add(() => material.dispose());
  }
  Logger.debug('createOrbitLine', {
    name: options.name,
    pointCount: options.points.length,
    layerMask: line.layerMask,
  });
  return line;
}

/**
 * Applies Elite-style proximity fading to an orbit line.
 *
 * The line fades out between `fadeStartRadiusFactor` (15x) and
 * `fadeEndRadiusFactor` (4x) the orbiting body's radius as the camera
 * approaches, so a thick line never cuts across the planet's surface during
 * approach. Below the disable threshold the mesh is disabled entirely to
 * skip draw cost.
 *
 * Fading modulates the host material's alpha (additive blending) and the
 * mesh's enabled state; it never touches `isVisible`, so the user's
 * orbit-line visibility toggle composes orthogonally with the fade.
 *
 * @param line - The orbit line mesh, or `null` after disposal (no-op).
 * @param cameraWorldPos - Camera position in simulation space (float64).
 * @param bodyWorldPos - The orbiting body's position in simulation space.
 * @param bodyRadius - The orbiting body's radius, in the same units as the
 *   positions (scene units).
 */
export function updateOrbitLineVisibility(
  line: GreasedLineMesh | null,
  cameraWorldPos: DoubleVector3,
  bodyWorldPos: DoubleVector3,
  bodyRadius: number,
): void {
  if (!line) return;
  const dist = cameraWorldPos.distanceTo(bodyWorldPos);
  const fadeStart = bodyRadius * ORBIT_LINE_CONSTANTS.fadeStartRadiusFactor;
  const fadeEnd = bodyRadius * ORBIT_LINE_CONSTANTS.fadeEndRadiusFactor;
  const proximityAlpha = Math.min(1, Math.max(0, (dist - fadeEnd) / (fadeStart - fadeEnd)));
  const material = line.material as StandardMaterial | null;
  if (material) {
    material.alpha = proximityAlpha * ORBIT_LINE_CONSTANTS.maxAlpha;
    line.setEnabled(proximityAlpha > ORBIT_LINE_CONSTANTS.disableAlphaThreshold);
  }
  Logger.trace('updateOrbitLineVisibility', {
    dist,
    proximityAlpha,
    enabled: line.isEnabled(),
  });
}
