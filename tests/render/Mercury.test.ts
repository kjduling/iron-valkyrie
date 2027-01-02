/**
 * Unit tests for the Mercury renderer.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CELESTIAL_EPOCH_MS, MS_PER_DAY, TWO_PI } from '../../src/render/CelestialEpoch.js';
import {
  Mercury,
  createMercury,
  solveKeplerEquation,
  orbitPointToEcliptic,
  mercuryPositionAtDays,
  mercuryMeanAnomalyAtDays,
  mercurySpinAtDays,
  MERCURY_CONSTANTS,
  MERCURY_SIDEREAL_ROTATION_DAYS,
  MERCURY_ORBITAL_PERIOD_DAYS,
  MERCURY_RADIUS_UNITS,
  MERCURY_SEMI_MAJOR_AXIS_UNITS,
  MERCURY_MESH_NAME,
  MERCURY_MATERIAL_NAME,
  MERCURY_TILT_NODE_NAME,
  MERCURY_ORBIT_LINE_NAME,
} from '../../src/render/Mercury.js';
const SECONDS_PER_DAY = 24 * 60 * 60;
const ORBIT_PERIOD_SECONDS = MERCURY_ORBITAL_PERIOD_DAYS * SECONDS_PER_DAY;
const ROTATION_PERIOD_SECONDS = MERCURY_SIDEREAL_ROTATION_DAYS * SECONDS_PER_DAY;
describe('Mercury', () => {
  let engine: NullEngine;
  beforeAll(() => {
    engine = new NullEngine();
  });
  describe('constants', () => {
    it('uses the game scale of 6000 km per scene unit', () => {
      expect(MERCURY_CONSTANTS.kmToUnits).toBe(6000);
      expect(MERCURY_RADIUS_UNITS).toBeCloseTo(2439.7 / 6000, 12);
    });
    it('places Mercury at its realistic scaled semi-major axis (~9651.5 units)', () => {
      expect(MERCURY_SEMI_MAJOR_AXIS_UNITS).toBeCloseTo(57909050 / 6000, 6);
      expect(MERCURY_SEMI_MAJOR_AXIS_UNITS).toBeGreaterThan(9600);
      expect(MERCURY_SEMI_MAJOR_AXIS_UNITS).toBeLessThan(9700);
    });
    it('advances one spin per real sidereal rotation period (58.646 days)', () => {
      expect(MERCURY_SIDEREAL_ROTATION_DAYS).toBe(58.646);
      expect(mercurySpinAtDays(1)).toBeCloseTo(TWO_PI / MERCURY_SIDEREAL_ROTATION_DAYS, 12);
      expect(mercurySpinAtDays(MERCURY_SIDEREAL_ROTATION_DAYS)).toBe(0);
    });
    it('completes one orbit per real sidereal orbital period (87.969 days)', () => {
      expect(MERCURY_ORBITAL_PERIOD_DAYS).toBe(87.969);
      expect(mercuryMeanAnomalyAtDays(1)).toBeCloseTo(TWO_PI / MERCURY_ORBITAL_PERIOD_DAYS, 12);
      expect(mercuryMeanAnomalyAtDays(MERCURY_ORBITAL_PERIOD_DAYS)).toBe(0);
    });
    it('uses the real eccentricity of Mercury (0.20563)', () => {
      expect(MERCURY_CONSTANTS.eccentricity).toBe(0.20563);
    });
    it('uses the real orbital-plane orientation angles (Ω = 48.331°, ω = 29.124°)', () => {
      expect(MERCURY_CONSTANTS.longitudeOfAscendingNodeDegrees).toBe(48.331);
      expect(MERCURY_CONSTANTS.argumentOfPerihelionDegrees).toBe(29.124);
      expect(MERCURY_CONSTANTS.orbitalInclinationDegrees).toBe(7.005);
    });
  });
  describe('Kepler orbit math', () => {
    it("solves Kepler's equation: M = E - e·sin(E) at several anomalies", () => {
      const e = MERCURY_CONSTANTS.eccentricity;
      for (const M of [0, 0.5, 1.5, 3.0, -2.0, 5.5]) {
        const E = solveKeplerEquation(M, e);
        expect(E - e * Math.sin(E)).toBeCloseTo(
          ((((M + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI,
          9,
        );
      }
    });
    it('returns the mean anomaly unchanged for a circular orbit (e = 0)', () => {
      expect(solveKeplerEquation(1.234, 0)).toBeCloseTo(1.234, 12);
    });
    it('wraps epoch-anchored angles into [0, 2π)', () => {
      for (const days of [-400, -58.646, -0.5, 0, 0.5, 400, 12345.6789]) {
        const spin = mercurySpinAtDays(days);
        const anomaly = mercuryMeanAnomalyAtDays(days);
        expect(spin).toBeGreaterThanOrEqual(0);
        expect(spin).toBeLessThan(TWO_PI);
        expect(anomaly).toBeGreaterThanOrEqual(0);
        expect(anomaly).toBeLessThan(TWO_PI);
      }
    });
    it('preserves distance through the orbital-plane transform (pure rotation)', () => {
      for (const [x, z] of [
        [100, 0],
        [0, 100],
        [-100, 50],
        [1234.5, -678.9],
      ]) {
        const p = orbitPointToEcliptic(x, z);
        expect(p.length()).toBeCloseTo(Math.hypot(x, z), 6);
      }
    });
    it('tilts the orbital plane by the real 7.005° (normal vs ecliptic Y axis)', () => {
      // Three non-collinear points of the orbital plane, mapped to ecliptic space.
      const a = orbitPointToEcliptic(1000, 0);
      const b = orbitPointToEcliptic(0, 1000);
      const c = orbitPointToEcliptic(-1000, 0);
      const u = b.subtract(a);
      const v = c.subtract(a);
      const normal = Vector3.Cross(u, v).normalize();
      // Angle between the plane normal and the ecliptic normal (0,1,0) equals i.
      const angleDeg = (Math.acos(Math.min(1, Math.abs(normal.y))) * 180) / Math.PI;
      expect(angleDeg).toBeCloseTo(7.005, 6);
    });
    it('starts at perihelion distance at the epoch (deltaDays = 0)', () => {
      const pos = mercuryPositionAtDays(0);
      const perihelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 - MERCURY_CONSTANTS.eccentricity);
      expect(pos.length()).toBeCloseTo(perihelion, 6);
    });
    it('reaches aphelion after half an orbital period', () => {
      const pos = mercuryPositionAtDays(MERCURY_ORBITAL_PERIOD_DAYS / 2);
      const aphelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 + MERCURY_CONSTANTS.eccentricity);
      expect(pos.length()).toBeCloseTo(aphelion, 3);
    });
    it('sweeps a realistic perihelion-to-aphelion distance ratio (Kepler 1st law geometry)', () => {
      const perihelion = mercuryPositionAtDays(0).length();
      const aphelion = mercuryPositionAtDays(MERCURY_ORBITAL_PERIOD_DAYS / 2).length();
      const ratio = aphelion / perihelion;
      // (1+e)/(1-e) for e = 0.20563 is ~1.5177
      expect(ratio).toBeCloseTo((1 + 0.20563) / (1 - 0.20563), 3);
    });
    it('returns to its start position after one full orbital period', () => {
      const start = mercuryPositionAtDays(0);
      const end = mercuryPositionAtDays(MERCURY_ORBITAL_PERIOD_DAYS);
      expect(end.length()).toBeCloseTo(start.length(), 3);
      expect(Vector3.Distance(start, end)).toBeLessThan(1);
    });
    it('keeps Mercury inside the sun light range at all orbital phases', () => {
      for (let i = 0; i <= 16; i++) {
        const pos = mercuryPositionAtDays((i / 16) * MERCURY_ORBITAL_PERIOD_DAYS);
        expect(pos.length()).toBeLessThan(30000);
      }
    });
  });
  describe('epoch anchoring', () => {
    it('anchors to the shared epoch when constructed with epochMs (deterministic)', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      // deltaDays = 0 → perihelion position and zero spin.
      const perihelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 - MERCURY_CONSTANTS.eccentricity);
      expect(mercury.worldPosition.magnitude()).toBeCloseTo(perihelion, 6);
      expect(mercury.mesh!.rotation.y).toBe(0);
      mercury.dispose();
    });
    it('anchors to the current UTC time by default on load', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene);
      const dist = mercury.worldPosition.magnitude();
      const perihelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 - MERCURY_CONSTANTS.eccentricity);
      const aphelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 + MERCURY_CONSTANTS.eccentricity);
      expect(dist).toBeGreaterThanOrEqual(perihelion - 1e-6);
      expect(dist).toBeLessThanOrEqual(aphelion + 1e-6);
      expect(mercury.mesh!.rotation.y).toBeGreaterThanOrEqual(0);
      expect(mercury.mesh!.rotation.y).toBeLessThan(TWO_PI);
      mercury.dispose();
    });
    it('syncMercuryAt places Mercury deterministically from a UTC time', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const targetMs = CELESTIAL_EPOCH_MS + 30 * MS_PER_DAY;
      mercury.syncMercuryAt(targetMs);
      const expected = mercuryPositionAtDays(30);
      expect(mercury.worldPosition.x).toBeCloseTo(expected.x, 6);
      expect(mercury.worldPosition.y).toBeCloseTo(expected.y, 6);
      expect(mercury.worldPosition.z).toBeCloseTo(expected.z, 6);
      expect(mercury.mesh!.rotation.y).toBeCloseTo(mercurySpinAtDays(30), 12);
      mercury.dispose();
    });
    it('two instances synced to the same UTC time match exactly', () => {
      const scene = new Scene(engine);
      const first = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const second = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const targetMs = CELESTIAL_EPOCH_MS + 12345.6789 * MS_PER_DAY;
      first.syncMercuryAt(targetMs);
      second.syncMercuryAt(targetMs);
      expect(
        (first.mesh!.parent as TransformNode).position.equals(
          (second.mesh!.parent as TransformNode).position,
        ),
      ).toBe(true);
      expect(first.mesh!.rotation.y).toBe(second.mesh!.rotation.y);
      first.dispose();
      second.dispose();
    });
    it('syncMercuryAt before the epoch produces wrapped angles', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      mercury.syncMercuryAt(CELESTIAL_EPOCH_MS - 5 * MS_PER_DAY);
      expect(mercury.mesh!.rotation.y).toBeGreaterThanOrEqual(0);
      expect(mercury.mesh!.rotation.y).toBeLessThan(TWO_PI);
      expect(mercury.mesh!.rotation.y).toBeCloseTo(mercurySpinAtDays(-5), 12);
      const perihelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 - MERCURY_CONSTANTS.eccentricity);
      const aphelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 + MERCURY_CONSTANTS.eccentricity);
      const dist = mercury.worldPosition.magnitude();
      expect(dist).toBeGreaterThanOrEqual(perihelion - 1e-6);
      expect(dist).toBeLessThanOrEqual(aphelion + 1e-6);
      mercury.dispose();
    });
    it('syncMercuryAt preserves axial tilt, orbit line, and node hierarchy', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const tiltNode = mercury.mesh!.parent as TransformNode;
      const tiltBefore = tiltNode.rotation.z;
      const orbitLineBefore = mercury.orbitLine;
      const parentBefore = mercury.mesh!.parent;
      mercury.syncMercuryAt(CELESTIAL_EPOCH_MS + 40 * MS_PER_DAY);
      expect(tiltNode.rotation.z).toBe(tiltBefore);
      expect(mercury.mesh!.parent).toBe(parentBefore);
      expect(mercury.orbitLine).toBe(orbitLineBefore);
      expect(orbitLineBefore!.isDisposed()).toBe(false);
      mercury.dispose();
    });
    it('spin lands on the mesh local axis under the untouched tilt pivot', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      mercury.syncMercuryAt(CELESTIAL_EPOCH_MS + 10 * MS_PER_DAY);
      const tiltNode = mercury.mesh!.parent as TransformNode;
      // Spin is written to the mesh's local Y; the pivot keeps only the tilt.
      expect(mercury.mesh!.rotation.y).toBe(mercurySpinAtDays(10));
      expect(mercury.mesh!.rotation.x).toBe(0);
      expect(mercury.mesh!.rotation.z).toBe(0);
      expect(tiltNode.rotation.z).toBeCloseTo((0.034 * Math.PI) / 180, 12);
      mercury.dispose();
    });
  });
  describe('happy paths', () => {
    it('builds a textured mercury sphere parented to a tilt pivot', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const mesh = mercury.mesh;
      expect(mesh).not.toBeNull();
      expect(mesh!.name).toBe(MERCURY_MESH_NAME);
      const material = mesh!.material as StandardMaterial;
      expect(material.name).toBe(MERCURY_MATERIAL_NAME);
      expect(material.diffuseTexture).not.toBeNull();
      expect(material.diffuseTexture!.name).toContain('2k_mercury.jpg');
      expect(mesh!.parent).not.toBeNull();
      expect(mesh!.parent!.name).toBe(MERCURY_TILT_NODE_NAME);
      mercury.dispose();
    });
    it('builds a unit-radius sphere scaled to its true size by the tilt pivot', () => {
      // Far-plane clamping re-scales the visual node by radius * ratio every
      // frame, so the baked geometry must stay unit-radius (Notes.md Part 3).
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const mesh = mercury.mesh!;
      const positions = mesh.getVerticesData('position')!;
      let maxLen = 0;
      for (let i = 0; i < positions.length; i += 3) {
        maxLen = Math.max(maxLen, Math.hypot(positions[i], positions[i + 1], positions[i + 2]));
      }
      expect(maxLen).toBeCloseTo(1, 5);
      expect(mesh.scaling.x).toBe(1);
      expect(mercury.visualNode.scaling.x).toBeCloseTo(MERCURY_RADIUS_UNITS, 12);
      expect(mercury.visualNode.scaling.y).toBe(mercury.visualNode.scaling.x);
      expect(mercury.visualNode.scaling.z).toBe(mercury.visualNode.scaling.x);
      mercury.dispose();
    });
    it('applies the real 0.034° axial tilt on the pivot node', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const tiltNode = mercury.mesh!.parent as TransformNode;
      expect(tiltNode.rotation.z).toBeCloseTo((0.034 * Math.PI) / 180, 12);
      mercury.dispose();
    });
    it('advances spin from the anchored clock via update(dt)', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      expect(mercury.mesh!.rotation.y).toBe(0);
      // Exactly one day: spin advances by 2π / 58.646.
      mercury.update(SECONDS_PER_DAY);
      expect(mercury.mesh!.rotation.y).toBeCloseTo(mercurySpinAtDays(1), 12);
      // Finish the full sidereal rotation: wraps back to zero.
      mercury.update(ROTATION_PERIOD_SECONDS - SECONDS_PER_DAY);
      const y = mercury.mesh!.rotation.y;
      expect(Math.min(y, TWO_PI - y)).toBeLessThan(1e-6);
      mercury.dispose();
    });
    it('follows its elliptical orbit as update() advances', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const startLength = mercury.worldPosition.magnitude();
      const perihelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 - MERCURY_CONSTANTS.eccentricity);
      expect(startLength).toBeCloseTo(perihelion, 6);
      mercury.update(ORBIT_PERIOD_SECONDS / 2);
      const aphelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 + MERCURY_CONSTANTS.eccentricity);
      expect(mercury.worldPosition.magnitude()).toBeCloseTo(aphelion, 3);
      mercury.update(ORBIT_PERIOD_SECONDS / 2);
      const expected = mercuryPositionAtDays(0);
      const endPos = mercury.worldPosition;
      const distance = Math.sqrt(
        (endPos.x - expected.x) ** 2 + (endPos.y - expected.y) ** 2 + (endPos.z - expected.z) ** 2,
      );
      expect(distance).toBeLessThan(1);
      mercury.dispose();
    });
    it('draws an elliptical orbit line closed around the sun focus', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const line = mercury.orbitLine;
      expect(line).not.toBeNull();
      expect(line!.name).toBe(MERCURY_ORBIT_LINE_NAME);
      // GreasedLine stores its CPU-side point table: one flat [x, y, z, ...]
      // path per line. The orbit is a single closed path.
      const positions = line!.points[0];
      // 257 points (closed loop), 3 components each.
      expect(positions).toHaveLength((MERCURY_CONSTANTS.orbitLineSamples + 1) * 3);
      // Every point's distance from the focus (origin) stays within the
      // perihelion/aphelion envelope of the real ellipse.
      const perihelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 - MERCURY_CONSTANTS.eccentricity);
      const aphelion = MERCURY_SEMI_MAJOR_AXIS_UNITS * (1 + MERCURY_CONSTANTS.eccentricity);
      for (let i = 0; i < positions.length; i += 3) {
        const dist = Math.hypot(positions[i], positions[i + 1], positions[i + 2]);
        expect(dist).toBeGreaterThanOrEqual(perihelion - 1e-6);
        expect(dist).toBeLessThanOrEqual(aphelion + 1e-6);
      }
      // First point sits at perihelion distance from the origin (the focus).
      expect(Math.hypot(positions[0], positions[1], positions[2])).toBeCloseTo(perihelion, 3);
      // Last point coincides with the first (closed loop).
      expect(positions[positions.length - 3]).toBeCloseTo(positions[0], 9);
      expect(positions[positions.length - 2]).toBeCloseTo(positions[1], 9);
      expect(positions[positions.length - 1]).toBeCloseTo(positions[2], 9);
      mercury.dispose();
    });
    it('toggles orbit line visibility', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      expect(mercury.orbitLine!.isVisible).toBe(true);
      mercury.setOrbitLineVisible(false);
      expect(mercury.orbitLine!.isVisible).toBe(false);
      mercury.setOrbitLineVisible(true);
      expect(mercury.orbitLine!.isVisible).toBe(true);
      mercury.dispose();
    });
    it('createMercury factory returns a live mercury registered in the scene', () => {
      const scene = new Scene(engine);
      const mercury = createMercury(scene, CELESTIAL_EPOCH_MS);
      expect(mercury).toBeInstanceOf(Mercury);
      expect(scene.getMeshByName(MERCURY_MESH_NAME)).toBe(mercury.mesh);
      expect(scene.getMeshByName(MERCURY_ORBIT_LINE_NAME)).toBe(mercury.orbitLine);
      mercury.dispose();
    });
    it('createMercury anchors at the current time when no anchor is given', () => {
      const scene = new Scene(engine);
      const mercury = createMercury(scene);
      expect(mercury).toBeInstanceOf(Mercury);
      expect(mercury.mesh).not.toBeNull();
      // Anchored at Date.now(): delta days from J2000.0 must be positive.
      mercury.update(0);
      expect(mercury.worldPosition.magnitude()).toBeGreaterThan(0);
      mercury.dispose();
      scene.dispose();
    });
  });
  describe('sad paths', () => {
    it('dispose() is idempotent and tears down mesh, material, texture, tilt node, and orbit line', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      const mesh = mercury.mesh!;
      const material = mesh.material as StandardMaterial;
      const texture = material.diffuseTexture!;
      const orbitLine = mercury.orbitLine!;
      const tiltNode = mesh.parent as TransformNode;
      mercury.dispose();
      expect(mesh.isDisposed()).toBe(true);
      expect(scene.materials).not.toContain(material);
      expect(scene.textures).not.toContain(texture);
      expect(orbitLine.isDisposed()).toBe(true);
      expect(tiltNode.isDisposed()).toBe(true);
      expect(mercury.mesh).toBeNull();
      expect(mercury.orbitLine).toBeNull();
      expect(scene.getMeshByName(MERCURY_MESH_NAME)).toBeNull();
      expect(scene.getMeshByName(MERCURY_ORBIT_LINE_NAME)).toBeNull();
      expect(() => mercury.dispose()).not.toThrow();
    });
    it('update(), syncMercuryAt(), and setOrbitLineVisible() after dispose() are no-ops', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      mercury.dispose();
      expect(() => mercury.update(1)).not.toThrow();
      expect(() => mercury.syncMercuryAt(CELESTIAL_EPOCH_MS)).not.toThrow();
      expect(() => mercury.setOrbitLineVisible(false)).not.toThrow();
      expect(mercury.mesh).toBeNull();
    });
  });
  describe('ISpatialEntity contract', () => {
    it('exposes id, visualNode, radius, and isCelestial for floating origin sync', () => {
      const scene = new Scene(engine);
      const mercury = new Mercury(scene, CELESTIAL_EPOCH_MS);
      expect(mercury.id).toBe(MERCURY_MESH_NAME);
      expect(mercury.visualNode.name).toBe(MERCURY_TILT_NODE_NAME);
      expect(mercury.radius).toBe(MERCURY_RADIUS_UNITS);
      expect(mercury.isCelestial).toBe(true);
      mercury.dispose();
    });
  });
});
