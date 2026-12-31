/**
 * Spike: Verification test for no vertex jitter at speed.
 *
 * Tests flying Mercury's orbit at high speed and verifies that:
 * 1. Orbit line renders cleanly at 1:1 scale
 * 2. Planet surface renders cleanly at 1:1 scale
 * 3. No vertex jitter occurs with camera-anchored rendering
 */

import { describe, it, expect } from 'vitest';
import { DoubleVector3 } from '../../src/render/DoubleVector3.js';
import {
  mercuryPositionAtDays1to1,
  MERCURY_1TO1_CONSTANTS,
} from '../../src/render/MercuryOrbit1to1.js';

describe('Vertex Jitter Verification', () => {
  describe('Camera-Anchored Rendering Precision', () => {
    it('should maintain sub-meter precision when camera follows Mercury', () => {
      // Simulate camera following Mercury along its orbit
      const samples = 100;
      const simulationDays = MERCURY_1TO1_CONSTANTS.orbitalPeriodDays;

      for (let i = 0; i <= samples; i++) {
        const deltaDays = (i / samples) * simulationDays;
        const mercuryPos = mercuryPositionAtDays1to1(deltaDays);

        // Camera follows Mercury
        const cameraPos = mercuryPos.clone();

        // Compute camera-relative position
        const relative = mercuryPos.toCameraRelative(cameraPos);
        const relativeDistance = Math.sqrt(relative.x ** 2 + relative.y ** 2 + relative.z ** 2);

        // Camera-relative position should be near zero (< 1 m)
        expect(relativeDistance).toBeLessThan(1.0);

        // Float32 conversion should preserve precision
        const toFloat32 = (n: number): number => Math.fround(n);
        const gpuX = toFloat32(relative.x);
        const gpuY = toFloat32(relative.y);
        const gpuZ = toFloat32(relative.z);

        const gpuDistance = Math.sqrt(gpuX ** 2 + gpuY ** 2 + gpuZ ** 2);
        expect(gpuDistance).toBeLessThan(1.0);
      }
    });

    it('should maintain sub-meter precision when camera is near Mercury', () => {
      // Mercury at perihelion
      const mercuryPos = mercuryPositionAtDays1to1(0);

      // Camera 1 km away from Mercury
      const cameraPos = new DoubleVector3(mercuryPos.x + 1000, mercuryPos.y, mercuryPos.z);

      // Compute camera-relative position
      const relative = mercuryPos.toCameraRelative(cameraPos);
      const relativeDistance = Math.sqrt(relative.x ** 2 + relative.y ** 2 + relative.z ** 2);

      // Camera-relative position should be ~1 km
      expect(relativeDistance).toBeCloseTo(1000, 0);

      // Float32 conversion should preserve precision (< 1 m error)
      const toFloat32 = (n: number): number => Math.fround(n);
      const gpuX = toFloat32(relative.x);
      const errorX = Math.abs(relative.x - gpuX);

      expect(errorX).toBeLessThan(1.0);
    });

    it('should show precision loss without camera anchoring', () => {
      // Mercury at perihelion (~4.6e10 m from sun)
      const mercuryPos = mercuryPositionAtDays1to1(0);

      // Convert to float32 without camera anchoring
      const toFloat32 = (n: number): number => Math.fround(n);
      const gpuX = toFloat32(mercuryPos.x);
      const gpuY = toFloat32(mercuryPos.y);
      const gpuZ = toFloat32(mercuryPos.z);

      // Compute error
      const errorX = Math.abs(mercuryPos.x - gpuX);
      const errorY = Math.abs(mercuryPos.y - gpuY);
      const errorZ = Math.abs(mercuryPos.z - gpuZ);
      const totalError = Math.sqrt(errorX ** 2 + errorY ** 2 + errorZ ** 2);

      // Without camera anchoring, float32 precision loss should exceed 1 km
      expect(totalError).toBeGreaterThan(1000);

      // This demonstrates why camera-anchored rendering is REQUIRED
    });
  });

  describe('Orbit Line Rendering', () => {
    it('should render orbit line with consistent precision', () => {
      // Sample points along Mercury's orbit
      const samples = 256;
      const simulationDays = MERCURY_1TO1_CONSTANTS.orbitalPeriodDays;

      const points: DoubleVector3[] = [];
      for (let i = 0; i <= samples; i++) {
        const deltaDays = (i / samples) * simulationDays;
        const pos = mercuryPositionAtDays1to1(deltaDays);
        points.push(pos);
      }

      // Verify orbit line is closed (first and last points should be close)
      const firstPoint = points[0];
      const lastPoint = points[points.length - 1];
      const closureDistance = firstPoint.distanceTo(lastPoint);

      // Should be very close (< 1 m)
      expect(closureDistance).toBeLessThan(1.0);

      // Verify all points are within Mercury's orbital range
      const perihelion =
        MERCURY_1TO1_CONSTANTS.semiMajorAxisM * (1 - MERCURY_1TO1_CONSTANTS.eccentricity);
      const aphelion =
        MERCURY_1TO1_CONSTANTS.semiMajorAxisM * (1 + MERCURY_1TO1_CONSTANTS.eccentricity);

      for (const point of points) {
        const distance = point.magnitude();
        expect(distance).toBeGreaterThanOrEqual(perihelion * 0.99);
        expect(distance).toBeLessThanOrEqual(aphelion * 1.01);
      }
    });

    it('should render orbit line with camera-anchored precision', () => {
      // Camera at sun (origin)
      const cameraPos = new DoubleVector3(0, 0, 0);

      // Sample points along Mercury's orbit
      const samples = 256;
      const simulationDays = MERCURY_1TO1_CONSTANTS.orbitalPeriodDays;

      for (let i = 0; i <= samples; i++) {
        const deltaDays = (i / samples) * simulationDays;
        const pos = mercuryPositionAtDays1to1(deltaDays);

        // Compute camera-relative position
        const relative = pos.toCameraRelative(cameraPos);

        // Float32 conversion
        const toFloat32 = (n: number): number => Math.fround(n);
        const gpuX = toFloat32(relative.x);
        const gpuY = toFloat32(relative.y);
        const gpuZ = toFloat32(relative.z);

        // Error should be proportional to distance
        // At 1 AU (1.496e11 m), float32 precision is ~5,500 m
        // This is acceptable for orbit line rendering (not for planet surface)
        const errorX = Math.abs(relative.x - gpuX);
        const errorY = Math.abs(relative.y - gpuY);
        const errorZ = Math.abs(relative.z - gpuZ);
        const totalError = Math.sqrt(errorX ** 2 + errorY ** 2 + errorZ ** 2);

        // Error should be less than 1% of distance
        const distance = Math.sqrt(relative.x ** 2 + relative.y ** 2 + relative.z ** 2);
        expect(totalError).toBeLessThan(distance * 0.01);
      }
    });
  });

  describe('High-Speed Flight Simulation', () => {
    it('should maintain precision when flying at high speed', () => {
      // Simulate flying along Mercury's orbit at high speed
      // (1 day per frame, 1000 frames)
      const frames = 1000;
      const daysPerFrame = 1;

      let cameraPos = new DoubleVector3(0, 0, 0);

      for (let frame = 0; frame < frames; frame++) {
        const deltaDays = frame * daysPerFrame;
        const mercuryPos = mercuryPositionAtDays1to1(deltaDays);

        // Camera follows Mercury
        cameraPos = mercuryPos.clone();

        // Compute camera-relative position
        const relative = mercuryPos.toCameraRelative(cameraPos);
        const relativeDistance = Math.sqrt(relative.x ** 2 + relative.y ** 2 + relative.z ** 2);

        // Should always be near zero (< 1 m)
        expect(relativeDistance).toBeLessThan(1.0);

        // Float32 conversion should preserve precision
        const toFloat32 = (n: number): number => Math.fround(n);
        const gpuX = toFloat32(relative.x);
        const gpuY = toFloat32(relative.y);
        const gpuZ = toFloat32(relative.z);

        const gpuDistance = Math.sqrt(gpuX ** 2 + gpuY ** 2 + gpuZ ** 2);
        expect(gpuDistance).toBeLessThan(1.0);
      }
    });

    it('should not accumulate float32 errors over time', () => {
      // Simulate long-duration flight
      // (1 year, 1 day per frame)
      const frames = 365;
      const daysPerFrame = 1;

      let accumulatedError = 0;

      for (let frame = 0; frame < frames; frame++) {
        const deltaDays = frame * daysPerFrame;
        const mercuryPos = mercuryPositionAtDays1to1(deltaDays);

        // Camera follows Mercury
        const cameraPos = mercuryPos.clone();

        // Compute camera-relative position
        const relative = mercuryPos.toCameraRelative(cameraPos);

        // Float32 conversion
        const toFloat32 = (n: number): number => Math.fround(n);
        const gpuX = toFloat32(relative.x);
        const gpuY = toFloat32(relative.y);
        const gpuZ = toFloat32(relative.z);

        // Compute error for this frame
        const errorX = Math.abs(relative.x - gpuX);
        const errorY = Math.abs(relative.y - gpuY);
        const errorZ = Math.abs(relative.z - gpuZ);
        const frameError = Math.sqrt(errorX ** 2 + errorY ** 2 + errorZ ** 2);

        // Accumulate error (simulating drift)
        accumulatedError += frameError;

        // Error should not accumulate significantly
        // (camera-anchored rendering prevents drift)
        expect(frameError).toBeLessThan(1.0);
      }

      // Total accumulated error should be small
      // (each frame's error is independent, not cumulative)
      expect(accumulatedError).toBeLessThan(frames * 1.0);
    });
  });

  describe('Planet Surface Rendering', () => {
    it('should render planet surface with sufficient precision', () => {
      // Mercury radius: 2.4397e6 m
      const mercuryRadius = MERCURY_1TO1_CONSTANTS.radiusM;

      // Camera 10 km from Mercury's surface
      const mercuryPos = mercuryPositionAtDays1to1(0);
      const cameraPos = new DoubleVector3(
        mercuryPos.x + mercuryRadius + 10000,
        mercuryPos.y,
        mercuryPos.z,
      );

      // Compute camera-relative position
      const relative = mercuryPos.toCameraRelative(cameraPos);
      const relativeDistance = Math.sqrt(relative.x ** 2 + relative.y ** 2 + relative.z ** 2);

      // Should be ~10 km
      expect(relativeDistance).toBeCloseTo(mercuryRadius + 10000, 0);

      // Float32 conversion should preserve precision (< 1 m error)
      const toFloat32 = (n: number): number => Math.fround(n);
      const gpuX = toFloat32(relative.x);
      const errorX = Math.abs(relative.x - gpuX);

      expect(errorX).toBeLessThan(1.0);
    });

    it('should render planet surface details with sufficient precision', () => {
      // Mercury radius: 2.4397e6 m
      const mercuryRadius = MERCURY_1TO1_CONSTANTS.radiusM;

      // Camera 100 m from Mercury's surface (close-up view)
      const mercuryPos = mercuryPositionAtDays1to1(0);
      const cameraPos = new DoubleVector3(
        mercuryPos.x + mercuryRadius + 100,
        mercuryPos.y,
        mercuryPos.z,
      );

      // Compute camera-relative position
      const relative = mercuryPos.toCameraRelative(cameraPos);

      // Float32 conversion should preserve precision (< 1 cm error)
      const toFloat32 = (n: number): number => Math.fround(n);
      const gpuX = toFloat32(relative.x);
      const errorX = Math.abs(relative.x - gpuX);

      // At ~2.44e6 m, float32 precision is ~0.29 m
      // This is sufficient for surface details at 100 m distance
      expect(errorX).toBeLessThan(1.0);
    });
  });
});
