/**
 * Unit tests for the camera-anchored rendering spike.
 *
 * Covers the CameraAnchoredEntity mesh-offset lifecycle and the
 * CameraAnchoredScene simulation loop at 1:1 solar-system scale.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import {
  CameraAnchoredEntity,
  CameraAnchoredScene,
  createCameraAnchoredScene,
} from '../../src/render/CameraAnchoredScene.js';
import { DoubleVector3 } from '../../src/render/DoubleVector3.js';
import {
  mercuryPositionAtDays1to1,
  MERCURY_1TO1_CONSTANTS,
} from '../../src/render/MercuryOrbit1to1.js';

describe('CameraAnchoredScene', () => {
  let engine: NullEngine;
  beforeAll(() => {
    engine = new NullEngine();
  });

  describe('happy paths', () => {
    it('constructs a scene with the camera at the simulation origin', () => {
      const anchored = createCameraAnchoredScene(engine);

      expect(anchored).toBeInstanceOf(CameraAnchoredScene);
      expect(anchored.cameraWorldPos.x).toBe(0);
      expect(anchored.cameraWorldPos.y).toBe(0);
      expect(anchored.cameraWorldPos.z).toBe(0);
      expect(anchored.scene.getMeshByName('sun')).not.toBeNull();
      expect(anchored.scene.getMeshByName('mercury')).not.toBeNull();

      anchored.dispose();
    });

    it('seeds Mercury at its epoch (perihelion) position in float64', () => {
      const anchored = createCameraAnchoredScene(engine);
      const expected = mercuryPositionAtDays1to1(0);

      expect(anchored.mercury.worldPosition.x).toBeCloseTo(expected.x, 6);
      expect(anchored.mercury.worldPosition.y).toBeCloseTo(expected.y, 6);
      expect(anchored.mercury.worldPosition.z).toBeCloseTo(expected.z, 6);
      // The sun stays pinned at the simulation origin.
      expect(anchored.sun.worldPosition.x).toBe(0);
      expect(anchored.sun.worldPosition.y).toBe(0);
      expect(anchored.sun.worldPosition.z).toBe(0);

      anchored.dispose();
    });

    it('updateSimulation advances Mercury along the orbit', () => {
      const anchored = createCameraAnchoredScene(engine);
      const halfPeriod = MERCURY_1TO1_CONSTANTS.orbitalPeriodDays / 2;
      anchored.updateSimulation(halfPeriod);

      const expected = mercuryPositionAtDays1to1(halfPeriod);
      expect(anchored.mercury.worldPosition.x).toBeCloseTo(expected.x, 6);
      expect(anchored.mercury.worldPosition.y).toBeCloseTo(expected.y, 6);
      expect(anchored.mercury.worldPosition.z).toBeCloseTo(expected.z, 6);

      anchored.dispose();
    });

    it('writes camera-relative offsets to the meshes after moveCamera', () => {
      const anchored = createCameraAnchoredScene(engine);
      anchored.moveCamera(new DoubleVector3(1e10, 0, 0));
      anchored.updateSimulation(0);

      const mercuryMesh = anchored.scene.getMeshByName('mercury')!;
      const expectedMercuryX = anchored.mercury.worldPosition.x - 1e10;
      expect(mercuryMesh.position.x).toBeCloseTo(expectedMercuryX, 3);
      expect(mercuryMesh.position.y).toBeCloseTo(anchored.mercury.worldPosition.y, 3);
      expect(mercuryMesh.position.z).toBeCloseTo(anchored.mercury.worldPosition.z, 3);

      // The sun shifts to the negated camera offset.
      const sunMesh = anchored.scene.getMeshByName('sun')!;
      expect(sunMesh.position.x).toBeCloseTo(-1e10, 3);

      anchored.dispose();
    });

    it('render() renders the scene without throwing', () => {
      const anchored = createCameraAnchoredScene(engine);
      expect(() => anchored.render()).not.toThrow();
      anchored.dispose();
    });
  });

  describe('CameraAnchoredEntity', () => {
    it('updateMeshPosition and dispose are no-ops without a mesh', () => {
      const entity = new CameraAnchoredEntity();

      expect(() => entity.updateMeshPosition(new DoubleVector3(1, 2, 3))).not.toThrow();
      expect(() => entity.dispose()).not.toThrow();
      expect(entity.mesh).toBeNull();
    });

    it('dispose clears the mesh', () => {
      const anchored = createCameraAnchoredScene(engine);

      anchored.sun.dispose();

      expect(anchored.sun.mesh).toBeNull();

      anchored.dispose();
    });
  });
});
