/**
 * Tests for depth strategy configuration.
 */
import { describe, it, expect, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Logger } from '../../src/util/Logger.js';
import {
  RENDER_TIERS,
  configureCameraForTier,
  configureReverseDepthBuffer,
  configureLogarithmicDepth,
  createLayeredCameraRig,
  compareDepthStrategies,
  createDepthPrecisionTestScene,
  runDepthPrecisionTest,
} from '../../src/render/DepthStrategy.js';

/** Camera shape configureCameraForTier expects; tests pass minimal stubs. */
type TierCamera = Parameters<typeof configureCameraForTier>[0];

describe('Depth Strategy Configuration', () => {
  describe('Render Tiers', () => {
    it('should have three tiers: Cockpit, Local Space, Macro Space', () => {
      expect(RENDER_TIERS).toHaveLength(3);
      expect(RENDER_TIERS[0].name).toBe('Cockpit');
      expect(RENDER_TIERS[1].name).toBe('Local Space');
      expect(RENDER_TIERS[2].name).toBe('Macro Space');
    });

    it('should have appropriate minZ/maxZ for each tier', () => {
      const cockpit = RENDER_TIERS[0];
      const local = RENDER_TIERS[1];
      const macro = RENDER_TIERS[2];

      // Cockpit: close geometry, moderate far plane
      expect(cockpit.minZ).toBe(0.5);
      expect(cockpit.maxZ).toBe(1e6);

      // Local space: moderate near plane, large far plane
      expect(local.minZ).toBe(10);
      expect(local.maxZ).toBe(1e9);

      // Macro space: large near plane, very large far plane
      expect(macro.minZ).toBe(100);
      expect(macro.maxZ).toBe(1e13);
    });

    it('should use logarithmic depth for macro space tier', () => {
      const macro = RENDER_TIERS[2];
      expect(macro.depthStrategy).toBe('logarithmic');
    });

    it('should use standard depth for cockpit and local space tiers', () => {
      const cockpit = RENDER_TIERS[0];
      const local = RENDER_TIERS[1];

      expect(cockpit.depthStrategy).toBe('standard');
      expect(local.depthStrategy).toBe('standard');
    });

    it('should have unique layer masks', () => {
      const masks = RENDER_TIERS.map((t) => t.layerMask);
      const unique = new Set(masks);
      expect(unique.size).toBe(masks.length);
    });
  });

  describe('Camera Configuration', () => {
    it('should configure camera for cockpit tier', () => {
      const tier = RENDER_TIERS[0];
      const camera = {
        minZ: 1,
        maxZ: 1000,
        layerMask: 0x0fffffff,
      };

      configureCameraForTier(camera as TierCamera, tier);

      expect(camera.minZ).toBe(tier.minZ);
      expect(camera.maxZ).toBe(tier.maxZ);
      expect(camera.layerMask).toBe(tier.layerMask);
    });

    it('should configure camera for macro space tier', () => {
      const tier = RENDER_TIERS[2];
      const camera = {
        minZ: 1,
        maxZ: 1000,
        layerMask: 0x0fffffff,
      };

      configureCameraForTier(camera as TierCamera, tier);

      expect(camera.minZ).toBe(tier.minZ);
      expect(camera.maxZ).toBe(tier.maxZ);
      expect(camera.layerMask).toBe(tier.layerMask);
    });
  });

  describe('Depth Strategy Recommendations', () => {
    it('should recommend logarithmic depth for solar-system distances', () => {
      const macro = RENDER_TIERS[2];

      // At 1 AU (1.496e11 m), logarithmic precision should be < 1 m
      const au = 1.496e11;
      const logPrecision = au * 1e-12;

      expect(logPrecision).toBeLessThan(1.0);
      expect(macro.depthStrategy).toBe('logarithmic');
    });

    it('should recommend standard depth for local space', () => {
      const local = RENDER_TIERS[1];

      // At 1000 km (1e6 m), standard precision should be < 1 m
      const distance = 1e6;
      const stdPrecision = distance * 2 ** -24;

      expect(stdPrecision).toBeLessThan(1.0);
      expect(local.depthStrategy).toBe('standard');
    });

    it('should have macro space tier covering solar system', () => {
      const macro = RENDER_TIERS[2];

      // maxZ should cover Neptune's orbit (4.5e12 m)
      expect(macro.maxZ).toBeGreaterThan(4.5e12);

      // minZ should be large enough to avoid precision loss
      expect(macro.minZ).toBeGreaterThanOrEqual(100);
    });
  });

  describe('Engine and material configuration', () => {
    it('enables the reverse depth buffer when the engine supports it', () => {
      const engine = { useReverseDepthBuffer: false };

      expect(configureReverseDepthBuffer(engine as unknown as AbstractEngine)).toBe(true);
      expect(engine.useReverseDepthBuffer).toBe(true);
    });

    it('reports unsupported reverse depth buffer engines', () => {
      expect(configureReverseDepthBuffer({} as AbstractEngine)).toBe(false);
    });

    it('enables logarithmic depth on a material', () => {
      // Babylon 9 masks useLogarithmicDepth to false on engines without
      // fragment-depth support (NullEngine), so verify the contract — the
      // function requests the flag — against a plain material stand-in.
      const material = { useLogarithmicDepth: false } as unknown as StandardMaterial;

      configureLogarithmicDepth(material);

      expect(material.useLogarithmicDepth).toBe(true);
    });

    it('creates one configured camera per render tier', () => {
      const scene = new Scene(new NullEngine());

      const cameras = createLayeredCameraRig(scene);

      expect(cameras).toHaveLength(RENDER_TIERS.length);
      cameras.forEach((camera, index) => {
        const tier = RENDER_TIERS[index];
        expect(camera.name).toBe(`camera-${tier.name}`);
        expect(camera.minZ).toBe(tier.minZ);
        expect(camera.maxZ).toBe(tier.maxZ);
        expect(camera.layerMask).toBe(tier.layerMask);
      });
    });
  });

  describe('Depth precision spike reports', () => {
    it('compareDepthStrategies prints the WebGPU vs WebGL comparison', () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      let output = '';
      try {
        compareDepthStrategies();
      } finally {
        // Snapshot the calls before mockRestore(): restoring clears the history.
        output = log.mock.calls.map((call) => String(call[0])).join('\n');
        log.mockRestore();
      }
      expect(output).toContain('Depth Strategy Comparison');
      expect(output).toContain('Recommendation');
    });

    it('createDepthPrecisionTestScene builds spheres at the test distances', () => {
      const debug = vi.spyOn(Logger, 'debug').mockImplementation(() => {});
      let scene;
      let debugCalls = 0;
      try {
        scene = createDepthPrecisionTestScene(new NullEngine());
      } finally {
        // Snapshot before mockRestore(): restoring clears the call history.
        debugCalls = debug.mock.calls.length;
        debug.mockRestore();
      }

      const spheres = scene.meshes.filter((mesh) => mesh.name.startsWith('sphere-'));
      expect(spheres).toHaveLength(3);
      const distances = spheres.map((sphere) => sphere.position.z).sort((a, b) => a - b);
      expect(distances).toEqual([1000, 1.496e11, 4.498e12]);
      // configureLogarithmicDepth was invoked once per sphere material.
      expect(debugCalls).toBe(3);
    });

    it('runDepthPrecisionTest prints the plan and starts the render loop', () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      const engine = new NullEngine();
      let output = '';
      try {
        runDepthPrecisionTest(engine);
      } finally {
        engine.stopRenderLoop();
        output = log.mock.calls.map((call) => String(call[0])).join('\n');
        log.mockRestore();
      }
      expect(output).toContain('Depth Precision Test');
      expect(output).toContain('Depth Strategy Comparison');
    });
  });
});
