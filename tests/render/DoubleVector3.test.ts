/**
 * Tests for DoubleVector3 and Mercury orbit 1:1 scale prototype.
 */
import { describe, it, expect } from 'vitest';
import { DoubleVector3, doubleVector3 } from '../../src/render/DoubleVector3.js';
import {
  MERCURY_1TO1_CONSTANTS,
  mercuryPositionAtDays1to1,
} from '../../src/render/MercuryOrbit1to1.js';

describe('DoubleVector3', () => {
  it('should create a vector with default values', () => {
    const v = new DoubleVector3();
    expect(v.x).toBe(0);
    expect(v.y).toBe(0);
    expect(v.z).toBe(0);
  });

  it('should create a vector with specified values', () => {
    const v = new DoubleVector3(1, 2, 3);
    expect(v.x).toBe(1);
    expect(v.y).toBe(2);
    expect(v.z).toBe(3);
  });

  it('should add vectors', () => {
    const a = new DoubleVector3(1, 2, 3);
    const b = new DoubleVector3(4, 5, 6);
    a.add(b);
    expect(a.x).toBe(5);
    expect(a.y).toBe(7);
    expect(a.z).toBe(9);
  });

  it('should subtract vectors', () => {
    const a = new DoubleVector3(4, 5, 6);
    const b = new DoubleVector3(1, 2, 3);
    a.subtract(b);
    expect(a.x).toBe(3);
    expect(a.y).toBe(3);
    expect(a.z).toBe(3);
  });

  it('should scale vectors', () => {
    const v = new DoubleVector3(1, 2, 3);
    v.scale(2);
    expect(v.x).toBe(2);
    expect(v.y).toBe(4);
    expect(v.z).toBe(6);
  });

  it('should compute distance', () => {
    const a = new DoubleVector3(0, 0, 0);
    const b = new DoubleVector3(3, 4, 0);
    expect(a.distanceTo(b)).toBe(5);
  });

  it('should compute magnitude', () => {
    const v = new DoubleVector3(3, 4, 0);
    expect(v.magnitude()).toBe(5);
  });

  it('should copy from another vector', () => {
    const a = new DoubleVector3(1, 2, 3);
    const b = new DoubleVector3(4, 5, 6);
    a.copyFrom(b);
    expect(a.x).toBe(4);
    expect(a.y).toBe(5);
    expect(a.z).toBe(6);
  });

  it('should clone', () => {
    const a = new DoubleVector3(1, 2, 3);
    const b = a.clone();
    expect(b.x).toBe(1);
    expect(b.y).toBe(2);
    expect(b.z).toBe(3);
    expect(b).not.toBe(a);
  });

  it('should convert to camera-relative', () => {
    const entity = new DoubleVector3(100, 200, 300);
    const camera = new DoubleVector3(10, 20, 30);
    const relative = entity.toCameraRelative(camera);
    expect(relative.x).toBe(90);
    expect(relative.y).toBe(180);
    expect(relative.z).toBe(270);
  });

  it('converts to a plain object for GPU upload', () => {
    const v = new DoubleVector3(1, 2, 3);
    const plain = v.toVector3();
    expect(plain.x).toBe(1);
    expect(plain.y).toBe(2);
    expect(plain.z).toBe(3);
  });

  it('doubleVector3 factory applies zero defaults', () => {
    const a = doubleVector3();
    expect(a.x).toBe(0);
    expect(a.y).toBe(0);
    expect(a.z).toBe(0);

    const b = doubleVector3(4, 5, 6);
    expect(b.x).toBe(4);
    expect(b.y).toBe(5);
    expect(b.z).toBe(6);
  });

  it('should maintain float64 precision at solar-system distances', () => {
    // 1 AU = 1.496e11 m
    const au = 1.496e11;

    // Float64 should maintain sub-meter precision
    const precision = au * Number.EPSILON;
    expect(precision).toBeLessThan(1.0); // Less than 1 meter
    expect(precision).toBeLessThan(1e-4); // Less than 0.1 mm
  });
});

describe('Mercury Orbit 1:1 Scale', () => {
  it('should have correct constants', () => {
    expect(MERCURY_1TO1_CONSTANTS.semiMajorAxisM).toBe(5.790905e10);
    expect(MERCURY_1TO1_CONSTANTS.eccentricity).toBe(0.20563);
    expect(MERCURY_1TO1_CONSTANTS.orbitalPeriodDays).toBe(87.969);
    expect(MERCURY_1TO1_CONSTANTS.radiusM).toBe(2.4397e6);
  });

  it('should compute position at epoch (perihelion)', () => {
    const pos = mercuryPositionAtDays1to1(0);

    // At epoch, Mercury is at perihelion
    // Perihelion distance = a(1 - e) = 5.79e10 * (1 - 0.20563) ≈ 4.6e10 m
    const perihelionDistance =
      MERCURY_1TO1_CONSTANTS.semiMajorAxisM * (1 - MERCURY_1TO1_CONSTANTS.eccentricity);

    expect(pos.magnitude()).toBeCloseTo(perihelionDistance, -3);
  });

  it('should compute position at aphelion', () => {
    // Aphelion occurs at half the orbital period
    const pos = mercuryPositionAtDays1to1(MERCURY_1TO1_CONSTANTS.orbitalPeriodDays / 2);

    // Aphelion distance = a(1 + e) = 5.79e10 * (1 + 0.20563) ≈ 6.98e10 m
    const aphelionDistance =
      MERCURY_1TO1_CONSTANTS.semiMajorAxisM * (1 + MERCURY_1TO1_CONSTANTS.eccentricity);

    expect(pos.magnitude()).toBeCloseTo(aphelionDistance, -3);
  });

  it('should complete one orbit in the correct period', () => {
    const pos0 = mercuryPositionAtDays1to1(0);
    const pos1 = mercuryPositionAtDays1to1(MERCURY_1TO1_CONSTANTS.orbitalPeriodDays);

    // After one full period, Mercury should be back at the same position
    expect(pos0.distanceTo(pos1)).toBeLessThan(1.0); // Less than 1 meter error
  });

  it('should maintain float64 precision across the orbit', () => {
    // Sample positions along the orbit
    const samples = 10;
    for (let i = 0; i <= samples; i++) {
      const deltaDays = (i / samples) * MERCURY_1TO1_CONSTANTS.orbitalPeriodDays;
      const pos = mercuryPositionAtDays1to1(deltaDays);

      // Position should be within Mercury's orbital range
      const perihelion =
        MERCURY_1TO1_CONSTANTS.semiMajorAxisM * (1 - MERCURY_1TO1_CONSTANTS.eccentricity);
      const aphelion =
        MERCURY_1TO1_CONSTANTS.semiMajorAxisM * (1 + MERCURY_1TO1_CONSTANTS.eccentricity);

      expect(pos.magnitude()).toBeGreaterThanOrEqual(perihelion * 0.99);
      expect(pos.magnitude()).toBeLessThanOrEqual(aphelion * 1.01);
    }
  });

  it('should demonstrate camera-anchored rendering precision', () => {
    // Mercury at perihelion
    const mercuryPos = mercuryPositionAtDays1to1(0);

    // Camera follows Mercury
    const cameraPos = mercuryPos.clone();

    // Camera-relative position should be near zero
    const relative = mercuryPos.toCameraRelative(cameraPos);
    const relativeDistance = Math.sqrt(relative.x ** 2 + relative.y ** 2 + relative.z ** 2);

    expect(relativeDistance).toBeLessThan(1.0); // Less than 1 meter

    // Float32 conversion of camera-relative position should preserve precision
    const toFloat32 = (n: number): number => Math.fround(n);
    const gpuX = toFloat32(relative.x);
    const gpuY = toFloat32(relative.y);
    const gpuZ = toFloat32(relative.z);

    const gpuDistance = Math.sqrt(gpuX ** 2 + gpuY ** 2 + gpuZ ** 2);
    expect(gpuDistance).toBeLessThan(1.0); // Still less than 1 meter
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

    // Without camera anchoring, float32 precision loss should exceed 1 meter
    expect(totalError).toBeGreaterThan(1.0);

    // This demonstrates why camera-anchored rendering is REQUIRED
  });
});
