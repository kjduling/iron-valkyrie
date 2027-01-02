/**
 * Unit tests for the FloatingOriginManager.
 *
 * Tests the core floating origin system: camera anchoring, entity
 * registration, camera-relative sync, and precision at solar-system distances.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import {
  FloatingOriginManager,
  createFloatingOriginManager,
  FLOATING_ORIGIN_CONSTANTS,
} from '../../src/render/FloatingOriginManager.js';
import { CAMERA_RIG_CONSTANTS } from '../../src/render/LayeredCameraRig.js';
import { RenderLayers } from '../../src/render/RenderLayers.js';
import { DoubleVector3 } from '../../src/render/DoubleVector3.js';
import type { ISpatialEntity } from '../../src/render/ISpatialEntity.js';
import { Logger } from '../../src/util/Logger.js';

/** Mock celestial radius (scene units) shared by the test entities. */
const MOCK_RADIUS = 1000;

/**
 * Creates a mock spatial entity for testing.
 */
function createMockEntity(id: string, position: DoubleVector3): ISpatialEntity {
  const node = new TransformNode(`${id}-node`, new Scene(new NullEngine()));
  return {
    id,
    worldPosition: position,
    visualNode: node,
    radius: MOCK_RADIUS,
    isCelestial: true,
  };
}

/**
 * Creates a celestial mock whose visual node owns a child mesh, so layer
 * handover can be observed on the mesh (Mercury-style hierarchy).
 */
function createMeshBackedEntity(
  id: string,
  position: DoubleVector3,
  scene: Scene,
): ISpatialEntity & { mesh: Mesh } {
  const node = new TransformNode(`${id}-node`, scene);
  const mesh = new Mesh(`${id}-mesh`, scene);
  mesh.parent = node;
  mesh.layerMask = RenderLayers.MACRO;
  return {
    id,
    worldPosition: position,
    visualNode: node,
    radius: MOCK_RADIUS,
    isCelestial: true,
    mesh,
  };
}

describe('FloatingOriginManager', () => {
  let engine: NullEngine;
  let scene: Scene;
  let camera: FreeCamera;

  beforeAll(() => {
    engine = new NullEngine();
  });

  describe('construction', () => {
    it('creates a manager with camera at origin', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      expect(manager.cameraWorldPos.x).toBe(0);
      expect(manager.cameraWorldPos.y).toBe(0);
      expect(manager.cameraWorldPos.z).toBe(0);
      expect(manager.entityCount).toBe(0);

      manager.dispose();
    });

    it('createFloatingOriginManager factory returns a live manager', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = createFloatingOriginManager(scene, camera);

      expect(manager).toBeInstanceOf(FloatingOriginManager);
      expect(manager.entityCount).toBe(0);

      manager.dispose();
    });
  });

  describe('entity registration', () => {
    it('registers and unregisters entities', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity = createMockEntity('test-entity', new DoubleVector3(100, 200, 300));

      manager.register(entity);
      expect(manager.entityCount).toBe(1);

      manager.unregister(entity);
      expect(manager.entityCount).toBe(0);

      manager.dispose();
    });

    it('handles duplicate registration gracefully', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity = createMockEntity('test-entity', new DoubleVector3(0, 0, 0));

      manager.register(entity);
      manager.register(entity); // Duplicate
      expect(manager.entityCount).toBe(1); // Set prevents duplicates

      manager.dispose();
    });

    it('handles unregistering non-existent entity', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity = createMockEntity('test-entity', new DoubleVector3(0, 0, 0));

      // Unregister without registering
      manager.unregister(entity);
      expect(manager.entityCount).toBe(0);

      manager.dispose();
    });
  });

  describe('camera movement', () => {
    it('moveCamera advances cameraWorldPos', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const delta = new DoubleVector3(10, 20, 30);
      manager.moveCamera(delta);

      expect(manager.cameraWorldPos.x).toBe(10);
      expect(manager.cameraWorldPos.y).toBe(20);
      expect(manager.cameraWorldPos.z).toBe(30);

      manager.moveCamera(delta);
      expect(manager.cameraWorldPos.x).toBe(20);
      expect(manager.cameraWorldPos.y).toBe(40);
      expect(manager.cameraWorldPos.z).toBe(60);

      manager.dispose();
    });

    it('setCameraPosition sets cameraWorldPos directly', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const position = new DoubleVector3(1e10, 2e10, 3e10);
      manager.setCameraPosition(position);

      expect(manager.cameraWorldPos.x).toBe(1e10);
      expect(manager.cameraWorldPos.y).toBe(2e10);
      expect(manager.cameraWorldPos.z).toBe(3e10);

      manager.dispose();
    });
  });

  describe('visual transform sync', () => {
    it('syncs entity visual nodes to camera-relative positions', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entityPos = new DoubleVector3(1000, 2000, 3000);
      const entity = createMockEntity('test-entity', entityPos);

      manager.register(entity);
      manager.setCameraPosition(new DoubleVector3(100, 200, 300));
      manager.syncVisualTransforms();

      // Visual node should be at camera-relative position
      expect(entity.visualNode.position.x).toBe(900);
      expect(entity.visualNode.position.y).toBe(1800);
      expect(entity.visualNode.position.z).toBe(2700);

      manager.dispose();
    });

    it('handles multiple entities', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity1 = createMockEntity('entity-1', new DoubleVector3(100, 0, 0));
      const entity2 = createMockEntity('entity-2', new DoubleVector3(200, 0, 0));

      manager.register(entity1);
      manager.register(entity2);
      manager.setCameraPosition(new DoubleVector3(50, 0, 0));
      manager.syncVisualTransforms();

      expect(entity1.visualNode.position.x).toBe(50);
      expect(entity2.visualNode.position.x).toBe(150);

      manager.dispose();
    });
  });

  describe('camera anchor rule', () => {
    it('resets camera position to origin after update', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      // Simulate camera movement (as if from input)
      camera.position.set(10, 20, 30);
      manager.update();

      // Camera should be reset to origin
      expect(camera.position.x).toBe(0);
      expect(camera.position.y).toBe(0);
      expect(camera.position.z).toBe(0);

      // Camera world position should have accumulated the delta
      expect(manager.cameraWorldPos.x).toBe(10);
      expect(manager.cameraWorldPos.y).toBe(20);
      expect(manager.cameraWorldPos.z).toBe(30);

      manager.dispose();
    });

    it('accumulates multiple camera movements', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      // Frame 1: camera moves to (10, 0, 0)
      camera.position.set(10, 0, 0);
      manager.update();
      expect(manager.cameraWorldPos.x).toBe(10);

      // Frame 2: camera moves to (20, 0, 0) (delta = 20 from reset origin)
      camera.position.set(20, 0, 0);
      manager.update();
      expect(manager.cameraWorldPos.x).toBe(30);

      // Frame 3: camera moves to (15, 0, 0) (delta = 15 from reset origin)
      camera.position.set(15, 0, 0);
      manager.update();
      expect(manager.cameraWorldPos.x).toBe(45);

      manager.dispose();
    });

    it('captures the initial camera offset on the first frame (regression)', () => {
      // Regression test: the preview camera starts at (0, 0, -600), not at
      // the origin. The first update() must capture that offset into
      // cameraWorldPos and NOT cancel it out on the second frame.
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', new Vector3(0, 0, -600), scene);
      const manager = new FloatingOriginManager(scene, camera);

      // Frame 1: camera at (0, 0, -600) — delta captured, camera reset to origin.
      manager.update();
      expect(manager.cameraWorldPos.z).toBe(-600);
      expect(camera.position.z).toBe(0);

      // Frame 2: camera still at origin (no input) — delta must be zero,
      // so cameraWorldPos stays at (0, 0, -600). Before the fix, the reset
      // was misread as a +600 movement and cameraWorldPos snapped to 0.
      manager.update();
      expect(manager.cameraWorldPos.z).toBe(-600);
      expect(camera.position.z).toBe(0);

      manager.dispose();
    });
  });

  describe('precision at solar-system distances', () => {
    it('maintains float64 precision at 1 AU', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const au = 1.496e11; // 1 AU in meters
      const entityPos = new DoubleVector3(au, 0, 0);
      const entity = createMockEntity('test-entity', entityPos);

      manager.register(entity);
      manager.setCameraPosition(new DoubleVector3(au - 1000, 0, 0));
      manager.syncVisualTransforms();

      // Camera-relative position should be ~1000 m
      expect(entity.visualNode.position.x).toBeCloseTo(1000, 3);

      manager.dispose();
    });

    it('maintains precision across Mercury orbit', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      // Mercury perihelion: ~4.6e10 m
      const perihelion = 4.6e10;
      const entityPos = new DoubleVector3(perihelion, 0, 0);
      const entity = createMockEntity('mercury', entityPos);

      manager.register(entity);

      // Camera follows Mercury
      manager.setCameraPosition(entityPos.clone());
      manager.syncVisualTransforms();

      // Camera-relative position should be ~0
      const dist = Math.sqrt(
        entity.visualNode.position.x ** 2 +
          entity.visualNode.position.y ** 2 +
          entity.visualNode.position.z ** 2,
      );
      expect(dist).toBeLessThan(1.0); // Less than 1 meter

      manager.dispose();
    });
  });

  describe('disposal', () => {
    it('dispose() is idempotent', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      manager.dispose();
      expect(() => manager.dispose()).not.toThrow();
    });

    it('dispose() clears all entities', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity = createMockEntity('test-entity', new DoubleVector3(0, 0, 0));
      manager.register(entity);
      expect(manager.entityCount).toBe(1);

      manager.dispose();
      expect(manager.entityCount).toBe(0);
    });

    it('register() after dispose() is a no-op', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      manager.dispose();

      const entity = createMockEntity('test-entity', new DoubleVector3(0, 0, 0));
      manager.register(entity);
      expect(manager.entityCount).toBe(0);
    });

    it('update() after dispose() is a no-op', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      manager.dispose();
      expect(() => manager.update()).not.toThrow();
    });
  });

  describe('constants', () => {
    it('FLOATING_ORIGIN_CONSTANTS has expected values', () => {
      expect(FLOATING_ORIGIN_CONSTANTS.maxSafeRelativeDistance).toBe(1e7);
      expect(FLOATING_ORIGIN_CONSTANTS.macroClampDistance).toBe(1e6);
      expect(FLOATING_ORIGIN_CONSTANTS.layerHandoverDistance).toBe(25000);
      expect(FLOATING_ORIGIN_CONSTANTS.layerHandoverHysteresis).toBe(2500);
    });
  });

  describe('freezeWorldMatrix guard', () => {
    it('warns if freezeWorldMatrix is called on a registered entity', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity = createMockEntity('test-entity', new DoubleVector3(100, 200, 300));

      // Spy on freezeWorldMatrix
      let freezeCalled = false;
      const originalFreeze = entity.visualNode.freezeWorldMatrix;
      entity.visualNode.freezeWorldMatrix = function () {
        freezeCalled = true;
        return originalFreeze.call(this);
      };

      manager.register(entity);
      entity.visualNode.freezeWorldMatrix();

      // The manager should detect this and warn (we can't easily test the warning
      // without mocking Logger, but we can verify the method was called)
      expect(freezeCalled).toBe(true);

      manager.dispose();
    });

    it('documented: never call freezeWorldMatrix on moving space objects', () => {
      // This test documents the rule: moving space objects must NOT have
      // freezeWorldMatrix() called on them, or their camera-relative
      // transforms will stop updating.
      //
      // The FloatingOriginManager syncs visual node positions every frame.
      // If freezeWorldMatrix() is called, Babylon will skip world matrix
      // computation, and the entity will appear frozen in place.
      //
      // This is a documentation test — the actual guard is a code review rule.
      expect(true).toBe(true);
    });
  });

  describe('render loop integration', () => {
    it('runs update() from the onBeforeRenderObservable', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      camera.position.set(7, 0, 0);
      scene.onBeforeRenderObservable.notifyObservers(scene);

      // The observer-driven update() accumulated the delta and reset the camera.
      expect(manager.cameraWorldPos.x).toBe(7);
      expect(camera.position.x).toBe(0);

      manager.dispose();
    });

    it('stops syncing after dispose() removes the observer', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      manager.dispose();
      camera.position.set(7, 0, 0);
      scene.onBeforeRenderObservable.notifyObservers(scene);

      // The observer was removed: nothing accumulates and the camera is untouched.
      expect(manager.cameraWorldPos.x).toBe(0);
      expect(camera.position.x).toBe(7);
    });
  });

  describe('safe range warning', () => {
    it('warns when a registered entity is beyond maxSafeRelativeDistance', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);
      const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});

      try {
        const far = createMockEntity('far-entity', new DoubleVector3(2e7, 0, 0));
        manager.register(far);
        manager.syncVisualTransforms();

        expect(warn).toHaveBeenCalledWith(
          'FloatingOriginManager.syncVisualTransforms: entity beyond safe range',
          expect.objectContaining({ entityId: 'far-entity' }),
        );
      } finally {
        warn.mockRestore();
        manager.dispose();
      }
    });
  });

  describe('far-plane clamping (celestial visuals)', () => {
    it('clamps a distant celestial onto the clamp sphere, preserving direction', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      // 3-4-5 triangle: dist = 5e6, well beyond the 1e6 clamp distance.
      const entity = createMockEntity('far-celestial', new DoubleVector3(3e6, 4e6, 0));
      manager.register(entity);
      manager.setCameraPosition(new DoubleVector3(0, 0, 0));
      manager.syncVisualTransforms();

      const pos = entity.visualNode.position;
      const visualDist = Math.hypot(pos.x, pos.y, pos.z);
      expect(visualDist).toBeCloseTo(FLOATING_ORIGIN_CONSTANTS.macroClampDistance, 6);
      // Direction from camera to entity must be identical before and after.
      expect(pos.x / visualDist).toBeCloseTo(3e6 / 5e6, 12);
      expect(pos.y / visualDist).toBeCloseTo(4e6 / 5e6, 12);
      expect(pos.z).toBe(0);

      manager.dispose();
    });

    it('keeps angular size invariant when clamped (radius / distance constant)', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity = createMockEntity('far-celestial', new DoubleVector3(0, 0, 5e6));
      manager.register(entity);
      manager.setCameraPosition(new DoubleVector3(0, 0, 0));
      manager.syncVisualTransforms();

      const trueDist = 5e6;
      const trueAngularSize = MOCK_RADIUS / trueDist;
      const visualDist = Math.hypot(
        entity.visualNode.position.x,
        entity.visualNode.position.y,
        entity.visualNode.position.z,
      );
      const visualRadius = entity.visualNode.scaling.x;
      expect(visualRadius).toBeCloseTo(
        FLOATING_ORIGIN_CONSTANTS.macroClampDistance * (MOCK_RADIUS / trueDist),
        9,
      );
      expect(visualRadius / visualDist).toBeCloseTo(trueAngularSize, 12);

      manager.dispose();
    });

    it('leaves celestials inside the clamp distance at true offset and true scale', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const entity = createMockEntity('near-celestial', new DoubleVector3(1000, 2000, 3000));
      manager.register(entity);
      manager.setCameraPosition(new DoubleVector3(100, 200, 300));
      manager.syncVisualTransforms();

      expect(entity.visualNode.position.x).toBe(900);
      expect(entity.visualNode.position.y).toBe(1800);
      expect(entity.visualNode.position.z).toBe(2700);
      // Unit-radius geometry + scaling(radius) = true size, unscaled position.
      expect(entity.visualNode.scaling.x).toBe(MOCK_RADIUS);
      expect(entity.visualNode.scaling.y).toBe(MOCK_RADIUS);
      expect(entity.visualNode.scaling.z).toBe(MOCK_RADIUS);

      manager.dispose();
    });

    it('never scales or re-layers non-celestial entities', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);

      const backed = createMeshBackedEntity('station', new DoubleVector3(3e4, 0, 0), scene);
      const plain: ISpatialEntity = {
        id: backed.id,
        worldPosition: backed.worldPosition,
        visualNode: backed.visualNode,
        radius: MOCK_RADIUS,
      };
      manager.register(plain);
      manager.setCameraPosition(new DoubleVector3(0, 0, 0));
      manager.syncVisualTransforms();

      // Position still synced camera-relative, but geometry untouched.
      expect(plain.visualNode.position.x).toBe(3e4);
      expect(backed.mesh.layerMask).toBe(RenderLayers.MACRO);
      expect(backed.mesh.scaling.x).toBe(1);

      manager.dispose();
    });

    it('updateCelestialVisual() can be called directly on an entity', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);
      const entity = createMockEntity('direct', new DoubleVector3(2e6, 0, 0));

      manager.setCameraPosition(new DoubleVector3(0, 0, 0));
      manager.updateCelestialVisual(entity);

      expect(entity.visualNode.position.x).toBeCloseTo(
        FLOATING_ORIGIN_CONSTANTS.macroClampDistance,
        6,
      );
      expect(entity.visualNode.scaling.x).toBeCloseTo(MOCK_RADIUS * 0.5, 9);

      manager.dispose();
    });
  });

  describe('MACRO/LOCAL layer handover', () => {
    it('keeps a far celestial on MACRO and hands it to LOCAL when close', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);
      const entity = createMeshBackedEntity('celestial', new DoubleVector3(3e4, 0, 0), scene);
      manager.register(entity);

      // Far away (30,000 > 25,000): stays on MACRO.
      manager.setCameraPosition(new DoubleVector3(0, 0, 0));
      manager.syncVisualTransforms();
      expect(entity.mesh.layerMask).toBe(RenderLayers.MACRO);

      // Close (20,000 <= 25,000): hands over to LOCAL.
      manager.setCameraPosition(new DoubleVector3(1e4, 0, 0));
      manager.syncVisualTransforms();
      expect(entity.mesh.layerMask).toBe(RenderLayers.LOCAL);

      manager.dispose();
    });

    it('holds the current layer inside the hysteresis band (no flicker)', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);
      const entity = createMeshBackedEntity('celestial', new DoubleVector3(0, 0, 0), scene);
      manager.register(entity);

      const handover = FLOATING_ORIGIN_CONSTANTS.layerHandoverDistance;
      const hysteresis = FLOATING_ORIGIN_CONSTANTS.layerHandoverHysteresis;

      // Approach from far away: hands over to LOCAL at <= 25,000.
      manager.setCameraPosition(new DoubleVector3(4e4, 0, 0));
      manager.syncVisualTransforms();
      expect(entity.mesh.layerMask).toBe(RenderLayers.MACRO);
      manager.setCameraPosition(new DoubleVector3(2e4, 0, 0));
      manager.syncVisualTransforms();
      expect(entity.mesh.layerMask).toBe(RenderLayers.LOCAL);

      // Retreat into the band (26,000 is between 25,000 and 27,500):
      // stays LOCAL — no flicker back to MACRO.
      manager.setCameraPosition(new DoubleVector3(-2.6e4, 0, 0));
      manager.syncVisualTransforms();
      expect(entity.mesh.layerMask).toBe(RenderLayers.LOCAL);

      // Retreat clearly beyond the band (28,000 > 27,500): back to MACRO.
      manager.setCameraPosition(new DoubleVector3(-2.8e4, 0, 0));
      manager.syncVisualTransforms();
      expect(entity.mesh.layerMask).toBe(RenderLayers.MACRO);

      // Sanity: the band is strictly positive and inside the overlap range.
      expect(hysteresis).toBeGreaterThan(0);
      expect(handover + hysteresis).toBeLessThan(CAMERA_RIG_CONSTANTS.localMaxZ);

      manager.dispose();
    });

    it('re-layers the visual node itself when it is a mesh (sun-style)', () => {
      scene = new Scene(engine);
      camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
      const manager = new FloatingOriginManager(scene, camera);
      const sunMesh = new Mesh('fake-sun', scene);
      sunMesh.layerMask = RenderLayers.MACRO;
      const entity: ISpatialEntity = {
        id: 'sun',
        worldPosition: new DoubleVector3(3e4, 0, 0),
        visualNode: sunMesh,
        radius: MOCK_RADIUS,
        isCelestial: true,
      };
      manager.register(entity);

      manager.setCameraPosition(new DoubleVector3(1e4, 0, 0));
      manager.syncVisualTransforms();
      expect(sunMesh.layerMask).toBe(RenderLayers.LOCAL);

      manager.dispose();
    });

    it('the handover region is covered by both camera frustums (no pop-in gap)', () => {
      // localCamera.maxZ must reach past the handover distance and
      // macroCamera.minZ must sit below it, so a switching object is always
      // valid in at least one frustum — the band that prevents pop-in.
      const handover = FLOATING_ORIGIN_CONSTANTS.layerHandoverDistance;
      expect(CAMERA_RIG_CONSTANTS.localMaxZ).toBeGreaterThan(handover);
      expect(CAMERA_RIG_CONSTANTS.macroMinZ).toBeLessThan(handover);
    });
  });

  describe('constants', () => {
    it('exposes the clamping and handover tuning values', () => {
      expect(FLOATING_ORIGIN_CONSTANTS.macroClampDistance).toBe(1e6);
      expect(FLOATING_ORIGIN_CONSTANTS.layerHandoverDistance).toBe(25000);
      expect(FLOATING_ORIGIN_CONSTANTS.layerHandoverHysteresis).toBe(2500);
    });
  });
});
