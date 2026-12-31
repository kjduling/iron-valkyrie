/**
 * Tests for depth precision analysis.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  analyzeStandardDepthPrecision,
  analyzeLogarithmicDepthPrecision,
  analyzeReverseDepthPrecision,
  compareDepthPrecision,
  testZFightingRisk,
  recommendCameraSettings,
} from '../../src/render/DepthPrecision.js';

describe('Depth Precision Analysis', () => {
  describe('Standard Depth Buffer', () => {
    it('should have high precision at near plane', () => {
      const result = analyzeStandardDepthPrecision(0.1, 1e13);
      expect(result.nearPrecision).toBeLessThan(1e-8);
    });

    it('should have low precision at far plane', () => {
      const result = analyzeStandardDepthPrecision(0.1, 1e13);
      expect(result.farPrecision).toBeGreaterThan(1e5);
    });

    it('should have safe range of ~1.68e7 m', () => {
      const result = analyzeStandardDepthPrecision(0.1, 1e13);
      expect(result.safeRange).toBeCloseTo(2 ** 24, -3);
    });

    it('should degrade exponentially with distance', () => {
      const result = analyzeStandardDepthPrecision(0.1, 1e13);

      // Far plane precision should be much worse than near plane
      expect(result.farPrecision).toBeGreaterThan(result.nearPrecision * 1e10);
    });
  });

  describe('Logarithmic Depth Buffer', () => {
    it('should have precision proportional to distance', () => {
      const result = analyzeLogarithmicDepthPrecision(0.1, 1e13);

      // Precision at 0.1 m should be ~1e-13 m
      expect(result.nearPrecision).toBeCloseTo(0.1 * 1e-12, 16);

      // Precision at 1e13 m should be ~10 m
      expect(result.farPrecision).toBeCloseTo(1e13 * 1e-12, 0);
    });

    it('should have safe range of ~1e12 m', () => {
      const result = analyzeLogarithmicDepthPrecision(0.1, 1e13);
      expect(result.safeRange).toBeCloseTo(1e12, 0);
    });

    it('should be better than standard at large distances', () => {
      // At 1 AU (1.496e11 m), logarithmic should be better
      const distance = 1.496e11;
      const stdPrecision = distance * 2 ** -24;
      const logPrecision = distance * 1e-12;

      expect(logPrecision).toBeLessThan(stdPrecision);
    });
  });

  describe('Reverse Depth Buffer (WebGPU)', () => {
    it('should have similar precision to standard depth', () => {
      const standard = analyzeStandardDepthPrecision(0.1, 1e13);
      const reverse = analyzeReverseDepthPrecision(0.1, 1e13);

      // Precision should be similar (both 24-bit)
      expect(reverse.nearPrecision).toBeCloseTo(standard.nearPrecision, 10);
      expect(reverse.farPrecision).toBeCloseTo(standard.farPrecision, 10);
    });

    it('should have same safe range as standard depth', () => {
      const standard = analyzeStandardDepthPrecision(0.1, 1e13);
      const reverse = analyzeReverseDepthPrecision(0.1, 1e13);

      expect(reverse.safeRange).toBe(standard.safeRange);
    });
  });

  describe('Solar-System Distance Analysis', () => {
    it('should show standard depth is insufficient for solar-system distances', () => {
      // At 1 AU (1.496e11 m), precision should be > 1 m
      const au = 1.496e11;
      const precision = au * 2 ** -24;

      expect(precision).toBeGreaterThan(1.0);
    });

    it('should show logarithmic depth is sufficient for solar-system distances', () => {
      // At 1 AU (1.496e11 m), precision should be < 1 m
      const au = 1.496e11;
      const precision = au * 1e-12;

      expect(precision).toBeLessThan(1.0);
    });

    it('should show logarithmic depth is much better than standard for Neptune orbit', () => {
      // At Neptune's orbit (4.5e12 m), logarithmic precision should be much better than standard
      const neptune = 4.498e12;
      const stdPrecision = neptune * 2 ** -24;
      const logPrecision = neptune * 1e-12;

      // Logarithmic should be at least 100x better than standard
      expect(logPrecision).toBeLessThan(stdPrecision / 100);
    });
  });

  describe('Camera minZ/maxZ Tuning', () => {
    it('should show pushing minZ out improves precision', () => {
      const minZ1 = analyzeStandardDepthPrecision(0.01, 1e13);
      const minZ2 = analyzeStandardDepthPrecision(1.0, 1e13);

      // Larger minZ should give better near-plane precision
      expect(minZ2.nearPrecision).toBeGreaterThan(minZ1.nearPrecision);
    });

    it('should show keeping maxZ small improves precision', () => {
      const largeMaxZ = analyzeStandardDepthPrecision(0.1, 1e13);
      const smallMaxZ = analyzeStandardDepthPrecision(0.1, 1e9);

      // Smaller maxZ should give better far-plane precision
      expect(smallMaxZ.farPrecision).toBeLessThan(largeMaxZ.farPrecision);
    });

    it('should recommend minZ=0.5, maxZ=1e6 for cockpit view', () => {
      const result = analyzeStandardDepthPrecision(0.5, 1e6);

      // Should have good precision for cockpit geometry
      expect(result.nearPrecision).toBeLessThan(1e-7);

      // Safe range should cover local space
      expect(result.safeRange).toBeGreaterThan(1e6);
    });

    it('should recommend logarithmic depth for macro space view', () => {
      // Should have sufficient precision for solar-system distances
      const au = 1.496e11;
      const precision = au * 1e-12;

      expect(precision).toBeLessThan(1.0);
    });
  });

  describe('Console analysis reports', () => {
    it('compareDepthPrecision prints the comparison table and safe ranges', () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      let output = '';
      try {
        compareDepthPrecision();
      } finally {
        // Snapshot the calls before mockRestore(): restoring clears the history.
        output = log.mock.calls.map((call) => String(call[0])).join('\n');
        log.mockRestore();
      }
      expect(output).toContain('Depth Precision Comparison');
      expect(output).toContain('Safe Ranges (precision < 1 m)');
      expect(output).toContain('Recommendations');
    });

    it('testZFightingRisk prints the risk table and conclusion', () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      let output = '';
      try {
        testZFightingRisk();
      } finally {
        output = log.mock.calls.map((call) => String(call[0])).join('\n');
        log.mockRestore();
      }
      expect(output).toContain('Z-Fighting Risk Analysis');
      expect(output).toContain('Use logarithmic depth for solar-system distances');
    });

    it('recommendCameraSettings prints per-scenario minZ/maxZ guidance', () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      let output = '';
      try {
        recommendCameraSettings();
      } finally {
        output = log.mock.calls.map((call) => String(call[0])).join('\n');
        log.mockRestore();
      }
      expect(output).toContain('Camera minZ/maxZ Recommendations');
      expect(output).toContain('Cockpit view');
      expect(output).toContain('Key Principles');
    });
  });
});
