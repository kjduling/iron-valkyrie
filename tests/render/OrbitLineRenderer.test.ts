/**
 * Unit tests for the orbit line renderer (GreasedLine creation and
 * Elite-style proximity fading).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  createOrbitLine,
  updateOrbitLineVisibility,
  ORBIT_LINE_CONSTANTS,
} from '../../src/render/OrbitLineRenderer.js';
import {
  orbitPointToEcliptic,
  MERCURY_CONSTANTS,
  MERCURY_SEMI_MAJOR_AXIS_UNITS,
  MERCURY_SEMI_MINOR_AXIS_UNITS,
} from '../../src/render/Mercury.js';
import { DoubleVector3 } from '../../src/render/DoubleVector3.js';
import { RenderLayers } from '../../src/render/RenderLayers.js';

/** Builds a closed orbit point loop using Mercury's Kepler-element rotations. */
function buildOrbitPoints(samples: number): Vector3[] {
  const points: Vector3[] = [];
  for (let i = 0; i <= samples; i++) {
    const E = (i / samples) * Math.PI * 2;
    const x = MERCURY_SEMI_MAJOR_AXIS_UNITS * (Math.cos(E) - MERCURY_CONSTANTS.eccentricity);
    const z = MERCURY_SEMI_MINOR_AXIS_UNITS * Math.sin(E);
    points.push(orbitPointToEcliptic(x, z));
  }
  return points;
}

describe('OrbitLineRenderer', () => {
  let engine: NullEngine;
  beforeAll(() => {
    engine = new NullEngine();
  });
  describe('createOrbitLine', () => {
    it('creates a named, unpickable line on the MACRO render layer', () => {
      const scene = new Scene(engine);
      const points = buildOrbitPoints(64);
      const line = createOrbitLine(scene, {
        name: 'testOrbitLine',
        points,
        color: MERCURY_CONSTANTS.orbitLineColor,
      });
      expect(line.name).toBe('testOrbitLine');
      expect(line.isPickable).toBe(false);
      expect(line.layerMask).toBe(RenderLayers.MACRO);
      line.dispose();
    });
    it('round-trips the orbit point table through the builder', () => {
      const scene = new Scene(engine);
      const samples = 128;
      const points = buildOrbitPoints(samples);
      const line = createOrbitLine(scene, {
        name: 'testOrbitPoints',
        points,
        color: MERCURY_CONSTANTS.orbitLineColor,
      });
      // One path, samples+1 points, 3 components each.
      expect(line.points).toHaveLength(1);
      const flat = line.points[0];
      expect(flat).toHaveLength((samples + 1) * 3);
      for (let i = 0; i < points.length; i++) {
        expect(flat[i * 3]).toBeCloseTo(points[i].x, 9);
        expect(flat[i * 3 + 1]).toBeCloseTo(points[i].y, 9);
        expect(flat[i * 3 + 2]).toBeCloseTo(points[i].z, 9);
      }
      line.dispose();
    });
    it('configures the host material for additive, unlit, logarithmic-depth rendering', () => {
      const scene = new Scene(engine);
      // Babylon's useLogarithmicDepth setter silently downgrades to false on
      // devices without fragment-depth support, and NullEngine reports none.
      // Simulate a real GPU's caps for the duration of creation.
      const caps = engine.getCaps();
      const originalFragmentDepth = caps.fragmentDepthSupported;
      caps.fragmentDepthSupported = true;
      const line = createOrbitLine(scene, {
        name: 'testOrbitMaterial',
        points: buildOrbitPoints(32),
        color: MERCURY_CONSTANTS.orbitLineColor,
      });
      caps.fragmentDepthSupported = originalFragmentDepth;
      const material = line.material as StandardMaterial;
      expect(material.useLogarithmicDepth).toBe(true);
      expect(material.disableLighting).toBe(true);
      expect(material.alphaMode).toBe(Constants.ALPHA_ADD);
      // Far away, the line starts at its maximum opacity.
      expect(material.alpha).toBe(ORBIT_LINE_CONSTANTS.maxAlpha);
      // Constant screen-space pixel width via the plugin material. Note the
      // inverted flag semantics: sizeAttenuation=true means the width is in
      // screen pixels; false would mean scene units (perspective taper).
      const plugin = line.greasedLineMaterial;
      expect(plugin).toBeDefined();
      expect(plugin!.width).toBe(ORBIT_LINE_CONSTANTS.lineWidth);
      expect(plugin!.sizeAttenuation).toBe(true);
      expect(plugin!.useColors).toBe(false);
      line.dispose();
    });
  });
  describe('updateOrbitLineVisibility', () => {
    /** Body radius used by the fade tests: 1 scene unit keeps the math obvious. */
    const bodyRadius = 1;
    const fadeStart = bodyRadius * ORBIT_LINE_CONSTANTS.fadeStartRadiusFactor;
    const fadeEnd = bodyRadius * ORBIT_LINE_CONSTANTS.fadeEndRadiusFactor;
    const bodyAtOrigin = new DoubleVector3(0, 0, 0);
    function makeLine(scene: Scene) {
      return createOrbitLine(scene, {
        name: 'fadeTestLine',
        points: buildOrbitPoints(16),
        color: MERCURY_CONSTANTS.orbitLineColor,
      });
    }
    it('is a no-op for a null (disposed) line', () => {
      expect(() =>
        updateOrbitLineVisibility(null, new DoubleVector3(0, 0, 0), bodyAtOrigin, bodyRadius),
      ).not.toThrow();
    });
    it('keeps the line fully opaque and enabled beyond the fade start', () => {
      const scene = new Scene(engine);
      const line = makeLine(scene);
      // Well beyond 15x radius.
      updateOrbitLineVisibility(
        line,
        new DoubleVector3(fadeStart * 10, 0, 0),
        bodyAtOrigin,
        bodyRadius,
      );
      expect((line.material as StandardMaterial).alpha).toBe(ORBIT_LINE_CONSTANTS.maxAlpha);
      expect(line.isEnabled()).toBe(true);
      // Exactly at the fade start, proximity alpha is still 1.
      updateOrbitLineVisibility(line, new DoubleVector3(fadeStart, 0, 0), bodyAtOrigin, bodyRadius);
      expect((line.material as StandardMaterial).alpha).toBe(ORBIT_LINE_CONSTANTS.maxAlpha);
      expect(line.isEnabled()).toBe(true);
      line.dispose();
    });
    it('fades linearly between the fade start and fade end radii', () => {
      const scene = new Scene(engine);
      const line = makeLine(scene);
      const midpoint = (fadeStart + fadeEnd) / 2;
      updateOrbitLineVisibility(line, new DoubleVector3(midpoint, 0, 0), bodyAtOrigin, bodyRadius);
      expect((line.material as StandardMaterial).alpha).toBeCloseTo(
        ORBIT_LINE_CONSTANTS.maxAlpha * 0.5,
        9,
      );
      expect(line.isEnabled()).toBe(true);
      line.dispose();
    });
    it('fully fades and disables the line at or inside the fade end radius', () => {
      const scene = new Scene(engine);
      const line = makeLine(scene);
      // Exactly at the fade end: proximity alpha 0.
      updateOrbitLineVisibility(line, new DoubleVector3(fadeEnd, 0, 0), bodyAtOrigin, bodyRadius);
      expect((line.material as StandardMaterial).alpha).toBe(0);
      expect(line.isEnabled()).toBe(false);
      // Well inside: still fully faded and disabled.
      updateOrbitLineVisibility(line, new DoubleVector3(0, 0, 0), bodyAtOrigin, bodyRadius);
      expect((line.material as StandardMaterial).alpha).toBe(0);
      expect(line.isEnabled()).toBe(false);
      line.dispose();
    });
    it('disables the line below the disable alpha threshold and re-enables above it', () => {
      const scene = new Scene(engine);
      const line = makeLine(scene);
      const span = fadeStart - fadeEnd;
      // Proximity alpha ~0.005, below the 0.01 threshold -> disabled.
      updateOrbitLineVisibility(
        line,
        new DoubleVector3(fadeEnd + span * 0.005, 0, 0),
        bodyAtOrigin,
        bodyRadius,
      );
      expect(line.isEnabled()).toBe(false);
      // Proximity alpha ~0.02, above the threshold -> enabled.
      updateOrbitLineVisibility(
        line,
        new DoubleVector3(fadeEnd + span * 0.02, 0, 0),
        bodyAtOrigin,
        bodyRadius,
      );
      expect(line.isEnabled()).toBe(true);
      line.dispose();
    });
    it('re-enables the line as the camera retreats', () => {
      const scene = new Scene(engine);
      const line = makeLine(scene);
      updateOrbitLineVisibility(line, new DoubleVector3(0, 0, 0), bodyAtOrigin, bodyRadius);
      expect(line.isEnabled()).toBe(false);
      updateOrbitLineVisibility(
        line,
        new DoubleVector3(fadeStart * 2, 0, 0),
        bodyAtOrigin,
        bodyRadius,
      );
      expect(line.isEnabled()).toBe(true);
      expect((line.material as StandardMaterial).alpha).toBe(ORBIT_LINE_CONSTANTS.maxAlpha);
      line.dispose();
    });
    it('never touches isVisible, so the user toggle composes with the fade', () => {
      const scene = new Scene(engine);
      const line = makeLine(scene);
      line.isVisible = false;
      updateOrbitLineVisibility(
        line,
        new DoubleVector3(fadeStart * 2, 0, 0),
        bodyAtOrigin,
        bodyRadius,
      );
      // Fade re-enables the mesh but must not override the user's toggle.
      expect(line.isEnabled()).toBe(true);
      expect(line.isVisible).toBe(false);
      line.dispose();
    });
  });
  describe('sad paths', () => {
    it('dispose() tears the line down and leaves the scene clean', () => {
      const scene = new Scene(engine);
      const line = createOrbitLine(scene, {
        name: 'disposeTestLine',
        points: buildOrbitPoints(8),
        color: MERCURY_CONSTANTS.orbitLineColor,
      });
      const material = line.material;
      line.dispose();
      expect(line.isDisposed()).toBe(true);
      expect(scene.meshes).not.toContain(line);
      expect(scene.materials).not.toContain(material);
    });
  });
});
