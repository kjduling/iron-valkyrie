/**
 * Unit tests for the impostor batching spike (ThinInstance vs SpriteManager).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import {
  ThinInstanceImpostorBatch,
  SpriteAtlasImpostorBatch,
  apparentPixelSize,
  IMPOSTOR_BATCH_CONSTANTS,
  type BatchedImpostorItem,
  type ImpostorCameraState,
} from '../../src/render/ImpostorBatch.js';
import {
  generateImpostorItems,
  createSeededRandom,
  BENCHMARK_CONSTANTS,
} from '../../src/render/ImpostorBenchmark.js';

describe('ImpostorBatch', () => {
  let engine: NullEngine;
  beforeAll(() => {
    engine = new NullEngine();
  });

  function buildScene(): Scene {
    return new Scene(engine);
  }

  function identityCamera(overrides: Partial<ImpostorCameraState> = {}): ImpostorCameraState {
    return {
      x: 0,
      y: 0,
      z: 0,
      rotationMatrix: Matrix.Identity(),
      fovRadians: 0.8,
      viewportHeightPx: 900,
      ...overrides,
    };
  }

  function item(overrides: Partial<BatchedImpostorItem> = {}): BatchedImpostorItem {
    return { x: 0, y: 0, z: 1000, radius: 10, visible: true, ...overrides };
  }

  describe('apparentPixelSize', () => {
    it('scales inversely with distance', () => {
      const near = apparentPixelSize(10, 100, Math.tan(0.4), 900);
      const far = apparentPixelSize(10, 200, Math.tan(0.4), 900);
      expect(near / far).toBeCloseTo(2, 5);
    });

    it('never divides by zero', () => {
      expect(() => apparentPixelSize(10, 0, Math.tan(0.4), 900)).not.toThrow();
      expect(apparentPixelSize(10, 0, Math.tan(0.4), 900)).toBeGreaterThan(0);
    });
  });

  describe('ThinInstanceImpostorBatch', () => {
    it('writes camera-aligned scaled matrices and skips culled items', () => {
      const scene = buildScene();
      const batch = new ThinInstanceImpostorBatch(
        'testThin',
        '/textures/impostor_star.png',
        8,
        scene,
      );
      const items = [
        item({ z: 1000 }), // visible
        item({ z: 5000, visible: false }), // invisible: skipped
        item({ z: 1e9, radius: 1 }), // sub-pixel: culled
      ];
      batch.update(items, identityCamera());
      expect(batch.activeCount).toBe(1);

      const mesh = batch.mesh;
      const buffer = mesh._thinInstanceDataStorage.matrixData as Float32Array;
      // diameter = 2 * radius = 20; identity rotation => upper 3x3 scaled by 20
      expect(buffer[0]).toBeCloseTo(20, 5);
      expect(buffer[5]).toBeCloseTo(20, 5);
      expect(buffer[10]).toBeCloseTo(20, 5);
      // translation is camera-relative
      expect(buffer[12]).toBeCloseTo(0, 5);
      expect(buffer[13]).toBeCloseTo(0, 5);
      expect(buffer[14]).toBeCloseTo(1000, 5);
      expect(buffer[15]).toBeCloseTo(1, 5);
      batch.dispose();
      scene.dispose();
    });

    it('clamps positions and sizes beyond the far-plane clamp', () => {
      const scene = buildScene();
      const batch = new ThinInstanceImpostorBatch(
        'testThinClamp',
        '/textures/impostor_star.png',
        4,
        scene,
        IMPOSTOR_BATCH_CONSTANTS.macroLayerMask,
        1000,
      );
      // radius 10 at distance 10000 => pixelSize = (10/10000)/tan(0.4)*900 ≈ 224px, visible
      batch.update([item({ z: 10000, radius: 10 })], identityCamera());
      expect(batch.activeCount).toBe(1);
      const buffer = batch.mesh._thinInstanceDataStorage.matrixData as Float32Array;
      const ratio = 1000 / 10000;
      expect(buffer[14]).toBeCloseTo(10000 * ratio, 3);
      expect(buffer[0]).toBeCloseTo(20 * ratio, 3);
      batch.dispose();
      scene.dispose();
    });

    it('applies the sub-pixel alpha ramp to instance colors', () => {
      const scene = buildScene();
      const batch = new ThinInstanceImpostorBatch(
        'testThinColor',
        '/textures/impostor_star.png',
        4,
        scene,
      );
      // radius 0.5 at 1000 => pixelSize = (0.5/1000)/tan(0.4)*900 ≈ 1.07px
      // => alpha = 1.07 / 1.5 ≈ 0.71 (mid-ramp)
      batch.update([item({ z: 1000, radius: 0.5 })], identityCamera());
      // The color buffer is the Float32Array the batch allocated in its constructor.
      const colors = (
        batch.mesh as unknown as {
          _userThinInstanceBuffersStorage: { data: Record<string, Float32Array> };
        }
      )._userThinInstanceBuffersStorage.data['instanceColor'];
      const expectedAlpha = apparentPixelSize(0.5, 1000, Math.tan(0.4), 900) / 1.5;
      expect(colors[3]).toBeCloseTo(Math.min(1, expectedAlpha), 5);
      batch.dispose();
      scene.dispose();
    });

    it('uses per-item tint colors when present and white otherwise', () => {
      const scene = buildScene();
      const batch = new ThinInstanceImpostorBatch(
        'testThinColors',
        '/textures/impostor_star.png',
        4,
        scene,
      );
      batch.update(
        [
          item({ z: 1000, color: new Color4(0.25, 0.5, 0.75, 0.5) }),
          item({ z: 2000 }), // no color: white fallback
        ],
        identityCamera(),
      );
      expect(batch.activeCount).toBe(2);
      // Both impostors are well above the alpha ramp, so alpha stays 1.
      const colors = (
        batch.mesh as unknown as {
          _userThinInstanceBuffersStorage: { data: Record<string, Float32Array> };
        }
      )._userThinInstanceBuffersStorage.data['instanceColor'];
      expect(colors[0]).toBeCloseTo(0.25, 5);
      expect(colors[1]).toBeCloseTo(0.5, 5);
      expect(colors[2]).toBeCloseTo(0.75, 5);
      expect(colors[3]).toBeCloseTo(0.5, 5);
      expect(colors[4]).toBeCloseTo(1, 5);
      expect(colors[5]).toBeCloseTo(1, 5);
      expect(colors[6]).toBeCloseTo(1, 5);
      expect(colors[7]).toBeCloseTo(1, 5);
      batch.dispose();
      scene.dispose();
    });

    it('clears the instance count when every impostor is culled', () => {
      const scene = buildScene();
      const batch = new ThinInstanceImpostorBatch(
        'testThinCullAll',
        '/textures/impostor_star.png',
        4,
        scene,
      );
      // Sub-pixel at 1e9 units: culled, so the buffer-update path is skipped.
      batch.update([item({ z: 1e9, radius: 1 })], identityCamera());
      expect(batch.activeCount).toBe(0);
      batch.dispose();
      scene.dispose();
    });

    it('ignores updates and repeated disposal after disposal', () => {
      const scene = buildScene();
      const batch = new ThinInstanceImpostorBatch(
        'testThinDispose',
        '/textures/impostor_star.png',
        4,
        scene,
      );
      batch.dispose();
      expect(() => batch.dispose()).not.toThrow();
      expect(() => batch.update([item()], identityCamera())).not.toThrow();
      scene.dispose();
    });
  });

  describe('SpriteAtlasImpostorBatch', () => {
    it('positions, sizes, and hides culled sprites', () => {
      const scene = buildScene();
      const batch = new SpriteAtlasImpostorBatch(
        'testSprites',
        '/textures/impostor_star.png',
        8,
        64,
        scene,
      );
      batch.register(0);
      batch.register(1);
      batch.update(
        [item({ z: 1000, radius: 10 }), item({ z: 1e9, radius: 1, visible: false })],
        identityCamera(),
      );
      expect(batch.activeCount).toBe(1);
      const [first, second] = batch.manager.sprites;
      expect(first.isVisible).toBe(true);
      expect(first.position.z).toBeCloseTo(1000, 3);
      expect(first.width).toBeCloseTo(20, 3);
      expect(first.cellIndex).toBe(0);
      expect(second.isVisible).toBe(false);
      expect(second.cellIndex).toBe(1);
      batch.dispose();
      scene.dispose();
    });

    it('clamps sprites beyond the sprite far-plane clamp', () => {
      const scene = buildScene();
      const batch = new SpriteAtlasImpostorBatch(
        'testSpritesClamp',
        '/textures/impostor_star.png',
        4,
        64,
        scene,
        IMPOSTOR_BATCH_CONSTANTS.macroLayerMask,
        1000,
      );
      batch.register(0);
      batch.update([item({ z: 10000, radius: 10 })], identityCamera());
      const sprite = batch.manager.sprites[0];
      expect(sprite.isVisible).toBe(true);
      expect(sprite.position.z).toBeCloseTo(1000, 3);
      expect(sprite.width).toBeCloseTo(2, 3);
      batch.dispose();
      scene.dispose();
    });

    it('clones the tint color onto registered sprites', () => {
      const scene = buildScene();
      const batch = new SpriteAtlasImpostorBatch(
        'testSpriteTint',
        '/textures/impostor_star.png',
        4,
        64,
        scene,
      );
      const tint = new Color4(0.2, 0.4, 0.6, 1);
      const sprite = batch.register(0, tint);
      expect(sprite.color).not.toBe(tint); // cloned, not aliased
      expect(sprite.color.r).toBeCloseTo(0.2, 5);
      expect(sprite.color.g).toBeCloseTo(0.4, 5);
      expect(sprite.color.b).toBeCloseTo(0.6, 5);
      batch.dispose();
      scene.dispose();
    });

    it('hides visible sprites that fall below the sub-pixel threshold', () => {
      const scene = buildScene();
      const batch = new SpriteAtlasImpostorBatch(
        'testSpriteSubPixel',
        '/textures/impostor_star.png',
        4,
        64,
        scene,
      );
      batch.register(0);
      // Visible, but sub-pixel at 1e9 units => culled by the alpha ramp.
      batch.update([item({ z: 1e9, radius: 1 })], identityCamera());
      expect(batch.activeCount).toBe(0);
      expect(batch.manager.sprites[0].isVisible).toBe(false);
      batch.dispose();
      scene.dispose();
    });

    it('ignores updates and repeated disposal after disposal', () => {
      const scene = buildScene();
      const batch = new SpriteAtlasImpostorBatch(
        'testSpriteDispose',
        '/textures/impostor_star.png',
        4,
        64,
        scene,
      );
      batch.register(0);
      batch.dispose();
      expect(() => batch.dispose()).not.toThrow();
      expect(() => batch.update([item()], identityCamera())).not.toThrow();
      scene.dispose();
    });
  });

  describe('benchmark scene generation', () => {
    it('produces deterministic impostor layouts for a fixed seed', () => {
      const a = generateImpostorItems(100, 42);
      const b = generateImpostorItems(100, 42);
      expect(a).toHaveLength(100);
      for (let i = 0; i < 100; i += 1) {
        expect(a[i].x).toBe(b[i].x);
        expect(a[i].y).toBe(b[i].y);
        expect(a[i].z).toBe(b[i].z);
        expect(a[i].radius).toBe(b[i].radius);
      }
    });

    it('generates at least 5,000 impostors by default', () => {
      expect(BENCHMARK_CONSTANTS.impostorCount).toBeGreaterThanOrEqual(5000);
      expect(generateImpostorItems(BENCHMARK_CONSTANTS.impostorCount)).toHaveLength(
        BENCHMARK_CONSTANTS.impostorCount,
      );
    });

    it('keeps seeded random output in [0, 1)', () => {
      const random = createSeededRandom(7);
      for (let i = 0; i < 1000; i += 1) {
        const value = random();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    });

    it('places impostors on the shell with valid colors', () => {
      const items = generateImpostorItems(50, 99);
      for (const it of items) {
        const dist = Math.hypot(it.x, it.y, it.z);
        expect(dist).toBeGreaterThanOrEqual(BENCHMARK_CONSTANTS.shellRadius * 0.6 - 1e-6);
        expect(dist).toBeLessThanOrEqual(BENCHMARK_CONSTANTS.shellRadius + 1e-6);
        expect(it.color).toBeInstanceOf(Color4);
        expect(it.visible).toBe(true);
      }
    });
  });
});
