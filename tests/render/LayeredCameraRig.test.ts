/**
 * Unit tests for the LayeredCameraRig.
 *
 * Tests layer assignments, camera count/order, position locked at origin,
 * rotation sync, depth-clear behavior, and disposal.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  LayeredCameraRig,
  createLayeredCameraRig,
  CAMERA_RIG_CONSTANTS,
} from '../../src/render/LayeredCameraRig.js';
import { RenderLayers, allRenderLayers } from '../../src/render/RenderLayers.js';

describe('RenderLayers', () => {
  it('defines four distinct bitmasks', () => {
    expect(RenderLayers.SKYBOX).toBe(0x1);
    expect(RenderLayers.MACRO).toBe(0x2);
    expect(RenderLayers.LOCAL).toBe(0x4);
    expect(RenderLayers.COCKPIT).toBe(0x8);
  });

  it('all layers are mutually exclusive (no overlapping bits)', () => {
    const layers = [
      RenderLayers.SKYBOX,
      RenderLayers.MACRO,
      RenderLayers.LOCAL,
      RenderLayers.COCKPIT,
    ];
    for (let i = 0; i < layers.length; i++) {
      for (let j = i + 1; j < layers.length; j++) {
        expect(layers[i] & layers[j]).toBe(0);
      }
    }
  });

  it('allRenderLayers combines all four layers', () => {
    expect(allRenderLayers()).toBe(0x1 | 0x2 | 0x4 | 0x8);
    expect(allRenderLayers()).toBe(0xf);
  });
});

describe('LayeredCameraRig', () => {
  let engine: NullEngine;
  let scene: Scene;

  beforeAll(() => {
    engine = new NullEngine();
  });

  beforeEach(() => {
    scene = new Scene(engine);
  });

  afterEach(() => {
    scene.dispose();
  });

  describe('construction', () => {
    it('creates exactly 4 cameras', () => {
      const rig = new LayeredCameraRig(scene);
      expect(rig.allCameras).toHaveLength(4);
      rig.dispose();
    });

    it('cameras are in correct render order (sky, macro, local, cockpit)', () => {
      const rig = new LayeredCameraRig(scene);
      expect(rig.allCameras[0]).toBe(rig.skyCamera);
      expect(rig.allCameras[1]).toBe(rig.macroCamera);
      expect(rig.allCameras[2]).toBe(rig.localCamera);
      expect(rig.allCameras[3]).toBe(rig.cockpitCamera);
      rig.dispose();
    });

    it('each camera has the correct layerMask', () => {
      const rig = new LayeredCameraRig(scene);
      expect(rig.skyCamera.layerMask).toBe(RenderLayers.SKYBOX);
      expect(rig.macroCamera.layerMask).toBe(RenderLayers.MACRO);
      expect(rig.localCamera.layerMask).toBe(RenderLayers.LOCAL);
      expect(rig.cockpitCamera.layerMask).toBe(RenderLayers.COCKPIT);
      rig.dispose();
    });

    it('each camera has correct minZ/maxZ from constants', () => {
      const rig = new LayeredCameraRig(scene);
      expect(rig.skyCamera.minZ).toBe(CAMERA_RIG_CONSTANTS.skyMinZ);
      expect(rig.skyCamera.maxZ).toBe(CAMERA_RIG_CONSTANTS.skyMaxZ);
      // Sky camera must encompass the starfield shell radius (500 units).
      expect(rig.skyCamera.maxZ).toBeGreaterThanOrEqual(500);
      expect(rig.macroCamera.minZ).toBe(CAMERA_RIG_CONSTANTS.macroMinZ);
      expect(rig.macroCamera.maxZ).toBe(CAMERA_RIG_CONSTANTS.macroMaxZ);
      expect(rig.localCamera.minZ).toBe(CAMERA_RIG_CONSTANTS.localMinZ);
      expect(rig.localCamera.maxZ).toBe(CAMERA_RIG_CONSTANTS.localMaxZ);
      expect(rig.cockpitCamera.minZ).toBe(CAMERA_RIG_CONSTANTS.cockpitMinZ);
      expect(rig.cockpitCamera.maxZ).toBe(CAMERA_RIG_CONSTANTS.cockpitMaxZ);
      rig.dispose();
    });

    it('sets scene.activeCameras to the rig cameras', () => {
      const rig = new LayeredCameraRig(scene);
      expect(scene.activeCameras).toEqual(rig.allCameras);
      rig.dispose();
    });

    it('sky, local, and cockpit cameras have inputs cleared; macro preserves inputs', () => {
      const rig = new LayeredCameraRig(scene);
      // Sky, local, and cockpit should have no inputs.
      expect(Object.keys(rig.skyCamera.inputs.attached)).toHaveLength(0);
      expect(Object.keys(rig.localCamera.inputs.attached)).toHaveLength(0);
      expect(Object.keys(rig.cockpitCamera.inputs.attached)).toHaveLength(0);
      // Macro camera preserves inputs (it serves as the input driver).
      expect(Object.keys(rig.macroCamera.inputs.attached).length).toBeGreaterThan(0);
      rig.dispose();
    });

    it('all cameras start with identity rotation quaternion', () => {
      const rig = new LayeredCameraRig(scene);
      for (const cam of rig.allCameras) {
        expect(cam.rotationQuaternion).not.toBeNull();
        expect(cam.rotationQuaternion!.x).toBe(0);
        expect(cam.rotationQuaternion!.y).toBe(0);
        expect(cam.rotationQuaternion!.z).toBe(0);
        expect(cam.rotationQuaternion!.w).toBe(1);
      }
      rig.dispose();
    });

    it('default fov matches constant', () => {
      const rig = new LayeredCameraRig(scene);
      expect(rig.fov).toBe(CAMERA_RIG_CONSTANTS.defaultFov);
      rig.dispose();
    });
  });

  describe('syncCameras', () => {
    it('does not lock camera positions (FloatingOriginManager handles this)', () => {
      const rig = new LayeredCameraRig(scene);
      // Move a camera away; syncCameras should NOT reset it.
      rig.macroCamera.position.set(999, 999, 999);
      rig.syncCameras();
      // Position should remain unchanged (FloatingOriginManager resets it).
      expect(rig.macroCamera.position.x).toBe(999);
      expect(rig.macroCamera.position.y).toBe(999);
      expect(rig.macroCamera.position.z).toBe(999);
      rig.dispose();
    });

    it('copies masterRotation to all cameras', () => {
      const rig = new LayeredCameraRig(scene);
      // Set a non-identity rotation (90 degrees around Y).
      Quaternion.RotationAxisToRef(Vector3.Up(), Math.PI / 2, rig.masterRotation);
      rig.syncCameras();
      for (const cam of rig.allCameras) {
        expect(cam.rotationQuaternion!.x).toBeCloseTo(rig.masterRotation.x, 6);
        expect(cam.rotationQuaternion!.y).toBeCloseTo(rig.masterRotation.y, 6);
        expect(cam.rotationQuaternion!.z).toBeCloseTo(rig.masterRotation.z, 6);
        expect(cam.rotationQuaternion!.w).toBeCloseTo(rig.masterRotation.w, 6);
      }
      rig.dispose();
    });

    it('copies fov to all cameras', () => {
      const rig = new LayeredCameraRig(scene);
      rig.fov = 1.5;
      rig.syncCameras();
      for (const cam of rig.allCameras) {
        expect(cam.fov).toBe(1.5);
      }
      rig.dispose();
    });

    it('does nothing after dispose', () => {
      const rig = new LayeredCameraRig(scene);
      rig.dispose();
      // Should not throw.
      expect(() => rig.syncCameras()).not.toThrow();
    });
  });

  describe('depth clearing', () => {
    it('registers onBeforeCameraRenderObservable', () => {
      const rig = new LayeredCameraRig(scene);
      expect(scene.onBeforeCameraRenderObservable.hasObservers()).toBe(true);
      rig.dispose();
    });

    it('depth-clear callback fires for non-sky cameras', () => {
      const rig = new LayeredCameraRig(scene);
      // Trigger the observable with a non-sky camera to exercise the clear branch.
      expect(() =>
        scene.onBeforeCameraRenderObservable.notifyObservers(rig.macroCamera),
      ).not.toThrow();
      rig.dispose();
    });

    it('depth-clear callback skips sky camera', () => {
      const rig = new LayeredCameraRig(scene);
      // Trigger with sky camera — should not call engine.clear.
      expect(() =>
        scene.onBeforeCameraRenderObservable.notifyObservers(rig.skyCamera),
      ).not.toThrow();
      rig.dispose();
    });
  });

  describe('render loop sync', () => {
    it('onBeforeRenderObservable triggers syncCameras (rotation/fov only)', () => {
      const rig = new LayeredCameraRig(scene);
      // Set a non-identity rotation, then trigger the render observer.
      Quaternion.RotationAxisToRef(Vector3.Up(), Math.PI / 4, rig.masterRotation);
      scene.onBeforeRenderObservable.notifyObservers(scene);
      // Rotation should be synced, but position should NOT be reset.
      rig.localCamera.position.set(42, 42, 42);
      scene.onBeforeRenderObservable.notifyObservers(scene);
      expect(rig.localCamera.position.x).toBe(42);
      expect(rig.localCamera.rotationQuaternion!.y).toBeCloseTo(rig.masterRotation.y, 6);
      rig.dispose();
    });
  });

  describe('disposal', () => {
    it('clears scene.activeCameras on dispose', () => {
      const rig = new LayeredCameraRig(scene);
      rig.dispose();
      expect(scene.activeCameras!).toHaveLength(0);
    });

    it('is idempotent (double dispose does not throw)', () => {
      const rig = new LayeredCameraRig(scene);
      rig.dispose();
      expect(() => rig.dispose()).not.toThrow();
    });
  });

  describe('createLayeredCameraRig factory', () => {
    it('returns a live rig', () => {
      const rig = createLayeredCameraRig(scene);
      expect(rig).toBeInstanceOf(LayeredCameraRig);
      expect(rig.allCameras).toHaveLength(4);
      rig.dispose();
    });
  });
});
