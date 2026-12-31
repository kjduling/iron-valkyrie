/**
 * Spike: Mercury orbit simulation at 1:1 scale (1 unit = 1 meter).
 *
 * This prototype demonstrates:
 * 1. Float64 simulation of Mercury's Kepler orbit at true solar-system scale
 * 2. Camera-anchored rendering (camera at origin, entities as relative offsets)
 * 3. Precision analysis: how much precision we retain at various distances
 *
 * Key constants:
 * - Mercury semi-major axis: 5.79e10 m (57,909,050 km)
 * - 1 AU: 1.496e11 m (149,597,870 km)
 * - Mercury orbital period: 87.969 days
 * - Mercury eccentricity: 0.20563
 */

import { DoubleVector3 } from './DoubleVector3.js';

/** Mercury orbital constants in meters (1:1 scale). */
export const MERCURY_1TO1_CONSTANTS = {
  /** Semi-major axis in meters. */
  semiMajorAxisM: 5.790905e10,
  /** Eccentricity. */
  eccentricity: 0.20563,
  /** Orbital period in days. */
  orbitalPeriodDays: 87.969,
  /** Sidereal rotation period in days. */
  siderealRotationDays: 58.646,
  /** Mean radius in meters. */
  radiusM: 2.4397e6,
  /** Axial tilt in degrees. */
  axialTiltDegrees: 0.034,
  /** Orbital inclination in degrees. */
  orbitalInclinationDegrees: 7.005,
  /** Longitude of ascending node in degrees. */
  longitudeOfAscendingNodeDegrees: 48.331,
  /** Argument of perihelion in degrees. */
  argumentOfPerihelionDegrees: 29.124,
} as const;

/** Degrees to radians. */
const DEG2RAD = Math.PI / 180;

/**
 * Solves Kepler's equation M = E - e·sin(E) for eccentric anomaly E.
 */
function solveKepler(meanAnomaly: number, eccentricity: number): number {
  const normalizeAngle = (rad: number): number => {
    const twoPi = Math.PI * 2;
    return ((((rad + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  };

  const M = normalizeAngle(meanAnomaly);
  let E = M;
  const maxIterations = 12;
  const tolerance = 1e-12;

  for (let i = 0; i < maxIterations; i++) {
    const delta = (E - eccentricity * Math.sin(E) - M) / (1 - eccentricity * Math.cos(E));
    E -= delta;
    if (Math.abs(delta) < tolerance) break;
  }
  return E;
}

/**
 * Computes Mercury's position in ecliptic space at a given time.
 *
 * @param deltaDays - Days since epoch (can be negative)
 * @returns Position in meters (float64)
 */
export function mercuryPositionAtDays1to1(deltaDays: number): DoubleVector3 {
  const {
    semiMajorAxisM,
    eccentricity,
    orbitalPeriodDays,
    orbitalInclinationDegrees,
    longitudeOfAscendingNodeDegrees,
    argumentOfPerihelionDegrees,
  } = MERCURY_1TO1_CONSTANTS;

  // Mean anomaly: ((deltaDays / period) * 2π), wrapped to [0, 2π)
  const twoPi = Math.PI * 2;
  const meanAnomaly = ((((deltaDays / orbitalPeriodDays) * twoPi) % twoPi) + twoPi) % twoPi;

  // Solve Kepler's equation for eccentric anomaly
  const E = solveKepler(meanAnomaly, eccentricity);

  // Position in orbital plane
  const semiMinorAxisM = semiMajorAxisM * Math.sqrt(1 - eccentricity ** 2);
  const x = semiMajorAxisM * (Math.cos(E) - eccentricity);
  const z = semiMinorAxisM * Math.sin(E);

  // Rotate to ecliptic space using orbital elements
  const omega = argumentOfPerihelionDegrees * DEG2RAD;
  const inclination = orbitalInclinationDegrees * DEG2RAD;
  const node = longitudeOfAscendingNodeDegrees * DEG2RAD;

  // 1. Argument of perihelion: rotate within orbital plane about Y
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);
  const planeX = x * cosW + z * sinW;
  const planeZ = -x * sinW + z * cosW;

  // 2. Inclination: tilt plane about X axis
  const sinI = Math.sin(inclination);
  const cosI = Math.cos(inclination);
  const y = -planeZ * sinI;
  const inclinedZ = planeZ * cosI;

  // 3. Longitude of ascending node: rotate node line about Y
  const cosN = Math.cos(node);
  const sinN = Math.sin(node);
  const eclipticX = planeX * cosN + inclinedZ * sinN;
  const eclipticY = y;
  const eclipticZ = -planeX * sinN + inclinedZ * cosN;

  return new DoubleVector3(eclipticX, eclipticY, eclipticZ);
}

/**
 * Precision analysis: demonstrates float64 vs float32 precision at various distances.
 */
export function analyzePrecision(): void {
  console.log('=== Float64 vs Float32 Precision Analysis ===\n');

  const distances = [
    { label: 'Mercury perihelion', meters: 4.6e10 },
    { label: 'Mercury aphelion', meters: 6.98e10 },
    { label: '1 AU (Earth-Sun)', meters: 1.496e11 },
    { label: 'Jupiter', meters: 7.786e11 },
    { label: 'Neptune', meters: 4.498e12 },
    { label: '1 light-year', meters: 9.461e15 },
  ];

  console.log('Distance (m)     | Float64 precision | Float32 precision | Float32 safe?');
  console.log('-----------------|-------------------|-------------------|---------------');

  for (const { label, meters } of distances) {
    // Float64: ~15-16 significant digits
    const float64Precision = meters * Number.EPSILON;

    // Float32: ~7 significant digits
    const float32Precision = meters * 2 ** -23; // 2^-23 ≈ 1.19e-7

    // Float32 is "safe" if precision < 1 meter
    const safe = float32Precision < 1.0;

    console.log(
      `${label.padEnd(20)} | ${float64Precision.toExponential(2).padEnd(17)} | ${float32Precision.toExponential(2).padEnd(17)} | ${safe ? '✓' : '✗'}`,
    );
  }

  console.log('\n=== Conclusion ===');
  console.log('Float64 maintains sub-meter precision across the entire solar system.');
  console.log('Float32 loses precision beyond ~1e7 m (10,000 km).');
  console.log('Solution: Simulate in float64, render with camera-relative float32 offsets.');
}

/**
 * Prototype: Simulate Mercury orbit and demonstrate camera-anchored rendering.
 */
export function prototypeMercuryOrbit(): void {
  console.log('\n=== Mercury Orbit Prototype (1:1 Scale) ===\n');

  // Simulate camera moving along Mercury's orbit
  const cameraWorldPos = new DoubleVector3(0, 0, 0); // Start at sun
  const simulationDays = 87.969; // One full orbit

  console.log('Simulating Mercury orbit over', simulationDays, 'days\n');

  // Sample positions along the orbit
  const samples = 10;
  for (let i = 0; i <= samples; i++) {
    const deltaDays = (i / samples) * simulationDays;
    const mercuryPos = mercuryPositionAtDays1to1(deltaDays);

    // Move camera to follow Mercury (simplified: camera at Mercury's position)
    cameraWorldPos.copyFrom(mercuryPos);

    // Compute camera-relative position (for GPU rendering)
    const cameraRelative = mercuryPos.toCameraRelative(cameraWorldPos);

    // Convert to float32 for GPU (simulated by rounding)
    const toFloat32 = (n: number): number => Math.fround(n);
    const gpuPos = {
      x: toFloat32(cameraRelative.x),
      y: toFloat32(cameraRelative.y),
      z: toFloat32(cameraRelative.z),
    };

    if (i % 2 === 0) {
      console.log(`Day ${deltaDays.toFixed(1).padStart(6)}:`);
      console.log(`  Mercury world pos: ${mercuryPos.toString()}`);
      console.log(`  Camera world pos:  ${cameraWorldPos.toString()}`);
      console.log(
        `  Camera-relative:   (${cameraRelative.x.toExponential(3)}, ${cameraRelative.y.toExponential(3)}, ${cameraRelative.z.toExponential(3)})`,
      );
      console.log(
        `  GPU float32:       (${gpuPos.x.toExponential(3)}, ${gpuPos.y.toExponential(3)}, ${gpuPos.z.toExponential(3)})`,
      );
      console.log(
        `  Distance from camera: ${mercuryPos.distanceTo(cameraWorldPos).toExponential(3)} m`,
      );
      console.log();
    }
  }

  console.log('=== Key Observations ===');
  console.log('1. Mercury world positions are ~1e10 m from sun (float64 safe)');
  console.log('2. Camera-relative positions are ~0 m (camera follows Mercury)');
  console.log('3. Float32 conversion preserves precision for camera-relative offsets');
  console.log('4. Solution: Keep camera at origin, render entities as relative offsets');
}

/**
 * Test: Demonstrate precision loss when NOT using camera-anchored rendering.
 */
export function testPrecisionLoss(): void {
  console.log('\n=== Precision Loss Test (No Camera Anchoring) ===\n');

  const mercuryPos = mercuryPositionAtDays1to1(0); // Perihelion
  console.log('Mercury position (float64):', mercuryPos.toString());

  // Simulate GPU float32 conversion without camera anchoring
  const toFloat32 = (n: number): number => Math.fround(n);
  const gpuPos = {
    x: toFloat32(mercuryPos.x),
    y: toFloat32(mercuryPos.y),
    z: toFloat32(mercuryPos.z),
  };

  console.log('Mercury position (float32):', JSON.stringify(gpuPos));

  const errorX = Math.abs(mercuryPos.x - gpuPos.x);
  const errorY = Math.abs(mercuryPos.y - gpuPos.y);
  const errorZ = Math.abs(mercuryPos.z - gpuPos.z);

  console.log('\nPrecision loss:');
  console.log(`  X: ${errorX.toExponential(3)} m`);
  console.log(`  Y: ${errorY.toExponential(3)} m`);
  console.log(`  Z: ${errorZ.toExponential(3)} m`);

  const totalError = Math.hypot(errorX, errorY, errorZ);
  console.log(`  Total: ${totalError.toExponential(3)} m`);

  console.log('\n=== Conclusion ===');
  if (totalError > 1.0) {
    console.log('✗ Float32 precision loss exceeds 1 meter — vertex jitter will occur!');
    console.log('✓ Camera-anchored rendering is REQUIRED for 1:1 scale.');
  } else {
    console.log('✓ Float32 precision is acceptable without camera anchoring.');
  }
}

// Run the prototype if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  analyzePrecision();
  prototypeMercuryOrbit();
  testPrecisionLoss();
}
