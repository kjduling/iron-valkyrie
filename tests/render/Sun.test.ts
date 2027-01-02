/**
 * Unit tests for the sun renderer.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import {
  Sun,
  createSun,
  SUN_CONSTANTS,
  SUN_SIDEREAL_ROTATION_DAYS,
  SUN_RADIUS_UNITS,
  SUN_MESH_NAME,
  SUN_MATERIAL_NAME,
  SUN_LIGHT_NAME,
  SUN_GLOW_LAYER_NAME,
} from '../../src/render/Sun.js';
describe('Sun', () => {
  let engine: NullEngine;
  beforeAll(() => {
    engine = new NullEngine();
  });
  describe('happy paths', () => {
    it('builds a textured, self-glowing sun sphere at the origin', () => {
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      const mesh = sun.mesh;
      expect(mesh).not.toBeNull();
      expect(mesh!.name).toBe(SUN_MESH_NAME);
      expect(mesh!.position.equals(Vector3.Zero())).toBe(true);
      mesh!.computeWorldMatrix(true);
      const box = mesh!.getBoundingInfo().boundingBox;
      const extent = box.maximumWorld.x - box.minimumWorld.x;
      expect(extent).toBeGreaterThan(SUN_RADIUS_UNITS * 2 * 0.99);
      expect(extent).toBeLessThanOrEqual(SUN_RADIUS_UNITS * 2 + 1e-6);
      const material = mesh!.material as StandardMaterial;
      expect(material.name).toBe(SUN_MATERIAL_NAME);
      expect(material.disableLighting).toBe(true);
      expect(material.emissiveTexture).not.toBeNull();
      expect(material.emissiveTexture!.name).toContain('2k_sun.jpg');
      expect(material.emissiveColor.r).toBe(1);
      expect(material.emissiveColor.g).toBe(1);
      expect(material.emissiveColor.b).toBe(1);
      sun.dispose();
    });
    it('builds a unit-radius sphere scaled to the true sun radius', () => {
      // Far-plane clamping re-scales the mesh by radius * ratio every frame,
      // so the baked geometry must stay unit-radius (design/Notes.md Part 3).
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      const mesh = sun.mesh!;
      const positions = mesh.getVerticesData('position')!;
      let maxLen = 0;
      for (let i = 0; i < positions.length; i += 3) {
        maxLen = Math.max(maxLen, Math.hypot(positions[i], positions[i + 1], positions[i + 2]));
      }
      expect(maxLen).toBeCloseTo(1, 5);
      expect(mesh.scaling.x).toBeCloseTo(SUN_RADIUS_UNITS, 12);
      expect(mesh.scaling.y).toBe(mesh.scaling.x);
      expect(mesh.scaling.z).toBe(mesh.scaling.x);
      sun.dispose();
    });
    it('attaches a PointLight at the origin covering compressed Neptune', () => {
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      const light = sun.light;
      expect(light).not.toBeNull();
      expect(light!.name).toBe(SUN_LIGHT_NAME);
      expect(light!.position.equals(Vector3.Zero())).toBe(true);
      expect(light!.intensity).toBeGreaterThan(0);
      expect(light!.range).toBeGreaterThanOrEqual(25000);
      expect(scene.getLightByName(SUN_LIGHT_NAME)).toBe(light);
      sun.dispose();
    });
    it('adds a GlowLayer restricted to the sun mesh', () => {
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      const layer = scene.effectLayers.find((l) => l.name === SUN_GLOW_LAYER_NAME);
      expect(layer).toBeDefined();
      if (!(layer instanceof GlowLayer)) {
        throw new Error('sunGlowLayer is missing or not a GlowLayer');
      }
      expect(layer.intensity).toBe(SUN_CONSTANTS.glowIntensity);
      const thin = (
        layer as unknown as {
          _thinEffectLayer: {
            _includedOnlyMeshes: number[];
          };
        }
      )._thinEffectLayer;
      expect(thin._includedOnlyMeshes).toHaveLength(1);
      expect(thin._includedOnlyMeshes[0]).toBe(sun.mesh!.uniqueId);
      sun.dispose();
    });
    it('spins around +Y at spinRate via update(dt), wrapped at 2π', () => {
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      expect(sun.mesh!.rotation.y).toBe(0);
      sun.update(1);
      expect(sun.mesh!.rotation.y).toBeCloseTo(SUN_CONSTANTS.spinRate, 10);
      sun.update(1000);
      const expected = (SUN_CONSTANTS.spinRate * 1001) % (Math.PI * 2);
      expect(sun.mesh!.rotation.y).toBeCloseTo(expected, 12);
      expect(sun.mesh!.rotation.y).toBeGreaterThanOrEqual(0);
      expect(sun.mesh!.rotation.y).toBeLessThan(Math.PI * 2);
      sun.dispose();
    });
    it('uses the real solar sidereal rotation period (24.47 days per rotation)', () => {
      const siderealSeconds = SUN_SIDEREAL_ROTATION_DAYS * 24 * 60 * 60;
      expect(SUN_SIDEREAL_ROTATION_DAYS).toBe(24.47);
      expect(SUN_CONSTANTS.spinRate * siderealSeconds).toBeCloseTo(Math.PI * 2, 12);
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      sun.update(siderealSeconds / 2);
      expect(sun.mesh!.rotation.y).toBeCloseTo(Math.PI, 9);
      sun.dispose();
    });
    it('createSun factory returns a live sun registered in the scene', () => {
      const scene = new Scene(engine);
      const sun = createSun(scene);
      expect(sun).toBeInstanceOf(Sun);
      expect(scene.getMeshByName(SUN_MESH_NAME)).toBe(sun.mesh);
      expect(scene.getLightByName(SUN_LIGHT_NAME)).toBe(sun.light);
      sun.dispose();
    });
  });
  describe('sad paths', () => {
    it('dispose() is idempotent and tears down mesh, material, texture, light, and glow layer', () => {
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      const mesh = sun.mesh!;
      const material = mesh.material as StandardMaterial;
      const texture = material.emissiveTexture!;
      const light = sun.light!;
      sun.dispose();
      expect(mesh.isDisposed()).toBe(true);
      expect(scene.materials).not.toContain(material);
      expect(scene.textures).not.toContain(texture);
      expect(light.isDisposed()).toBe(true);
      expect(sun.mesh).toBeNull();
      expect(sun.light).toBeNull();
      expect(scene.getMeshByName(SUN_MESH_NAME)).toBeNull();
      expect(scene.getLightByName(SUN_LIGHT_NAME)).toBeNull();
      expect(scene.effectLayers.find((l) => l.name === SUN_GLOW_LAYER_NAME)).toBeUndefined();
      expect(() => sun.dispose()).not.toThrow();
    });
    it('update() after dispose() is a no-op', () => {
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      sun.dispose();
      expect(() => sun.update(1)).not.toThrow();
      expect(sun.mesh).toBeNull();
    });
  });
  describe('ISpatialEntity contract', () => {
    it('exposes id, visualNode, radius, and isCelestial for floating origin sync', () => {
      const scene = new Scene(engine);
      const sun = new Sun(scene);
      expect(sun.id).toBe(SUN_MESH_NAME);
      expect(sun.visualNode).toBe(sun.mesh);
      expect(sun.radius).toBe(SUN_RADIUS_UNITS);
      expect(sun.isCelestial).toBe(true);
      sun.dispose();
    });
  });
});
