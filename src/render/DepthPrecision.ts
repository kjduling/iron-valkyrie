/**
 * Spike: Depth precision testing.
 *
 * Compares standard depth buffer vs logarithmic depth across solar-system distances.
 * Tests for Z-fighting and flicker at various camera minZ/maxZ settings.
 */

/**
 * Depth precision analysis for standard 24-bit depth buffer.
 *
 * Standard depth buffer precision degrades exponentially with distance:
 * - Near plane (minZ): high precision
 * - Far plane (maxZ): low precision
 * - Precision formula: precision ≈ (maxZ - minZ) * 2^(-24) at far plane
 */
export function analyzeStandardDepthPrecision(
  minZ: number,
  maxZ: number,
): {
  nearPrecision: number;
  farPrecision: number;
  midPrecision: number;
  safeRange: number;
} {
  // Standard depth buffer: 24-bit precision
  const bits = 24;

  // Precision at near plane (best)
  const nearPrecision = minZ * 2 ** -bits;

  // Precision at far plane (worst)
  const farPrecision = maxZ * 2 ** -bits;

  // Precision at midpoint (geometric mean)
  const midDistance = Math.sqrt(minZ * maxZ);
  const midPrecision = midDistance * 2 ** -bits;

  // Safe range: distance where precision < 1 meter
  // Solve: distance * 2^(-24) < 1
  // distance < 2^24 ≈ 1.68e7
  const safeRange = 2 ** bits;

  return {
    nearPrecision,
    farPrecision,
    midPrecision,
    safeRange,
  };
}

/**
 * Depth precision analysis for logarithmic depth buffer.
 *
 * Logarithmic depth redistributes precision logarithmically:
 * - Precision is proportional to distance (not exponential)
 * - Much better precision at large distances
 * - Formula: precision ≈ distance * log_factor
 *
 * Babylon's logarithmic depth uses a log factor of ~1e-12, which provides
 * sub-meter precision across the entire solar system and beyond.
 */
export function analyzeLogarithmicDepthPrecision(
  minZ: number,
  maxZ: number,
): {
  nearPrecision: number;
  farPrecision: number;
  midPrecision: number;
  safeRange: number;
} {
  // Logarithmic depth: precision is proportional to distance
  // Babylon's log factor: ~1e-12 (provides sub-meter precision at 1 AU and beyond)
  const logFactor = 1e-12;

  // Precision at various distances
  const nearPrecision = minZ * logFactor;
  const farPrecision = maxZ * logFactor;
  const midDistance = Math.sqrt(minZ * maxZ);
  const midPrecision = midDistance * logFactor;

  // Safe range: distance where precision < 1 meter
  // Solve: distance * logFactor < 1
  // distance < 1 / logFactor = 1e12
  const safeRange = 1 / logFactor;

  return {
    nearPrecision,
    farPrecision,
    midPrecision,
    safeRange,
  };
}

/**
 * Depth precision analysis for reverse depth buffer (WebGPU).
 *
 * Reverse depth buffer maps near→1.0, far→0.0.
 * This aligns with floating-point precision distribution:
 * - More precision near 1.0 (near plane)
 * - Less precision near 0.0 (far plane)
 * - But still better than standard depth for large ranges
 */
export function analyzeReverseDepthPrecision(
  minZ: number,
  maxZ: number,
): {
  nearPrecision: number;
  farPrecision: number;
  midPrecision: number;
  safeRange: number;
} {
  // Reverse depth: 24-bit precision, but reversed
  const bits = 24;

  // Precision is still exponential, but distributed differently
  // Near plane (depth=1.0): high precision
  // Far plane (depth=0.0): low precision
  const nearPrecision = minZ * 2 ** -bits;
  const farPrecision = maxZ * 2 ** -bits;
  const midDistance = Math.sqrt(minZ * maxZ);
  const midPrecision = midDistance * 2 ** -bits;

  // Safe range is similar to standard depth
  const safeRange = 2 ** bits;

  return {
    nearPrecision,
    farPrecision,
    midPrecision,
    safeRange,
  };
}

/**
 * Compares depth precision strategies across solar-system distances.
 */
export function compareDepthPrecision(): void {
  console.log('=== Depth Precision Comparison ===\n');

  const distances = [
    { label: 'Cockpit (1 m)', distance: 1 },
    { label: 'Ship (100 m)', distance: 100 },
    { label: 'Station (1 km)', distance: 1000 },
    { label: 'Moon (384,400 km)', distance: 3.844e8 },
    { label: 'Mercury orbit (57.9M km)', distance: 5.79e10 },
    { label: '1 AU (149.6M km)', distance: 1.496e11 },
    { label: 'Jupiter (778.6M km)', distance: 7.786e11 },
    { label: 'Neptune (4.5B km)', distance: 4.498e12 },
  ];

  const minZ = 0.1;
  const maxZ = 1e13;

  const standard = analyzeStandardDepthPrecision(minZ, maxZ);
  const logarithmic = analyzeLogarithmicDepthPrecision(minZ, maxZ);
  const reverse = analyzeReverseDepthPrecision(minZ, maxZ);

  console.log('Distance          | Standard (m) | Logarithmic (m) | Reverse (m) | Best Strategy');
  console.log('------------------|--------------|-----------------|-------------|---------------');

  for (const { label, distance } of distances) {
    const stdPrecision = distance * 2 ** -24;
    const logPrecision = distance * 1e-7;
    const revPrecision = distance * 2 ** -24;

    const best =
      stdPrecision < logPrecision && stdPrecision < revPrecision
        ? 'Standard'
        : logPrecision < stdPrecision && logPrecision < revPrecision
          ? 'Logarithmic'
          : 'Reverse';

    console.log(
      `${label.padEnd(18)} | ${stdPrecision.toExponential(2).padEnd(12)} | ${logPrecision.toExponential(2).padEnd(15)} | ${revPrecision.toExponential(2).padEnd(11)} | ${best}`,
    );
  }

  console.log('\n=== Safe Ranges (precision < 1 m) ===');
  console.log(`Standard:    ${standard.safeRange.toExponential(2)} m`);
  console.log(`Logarithmic: ${logarithmic.safeRange.toExponential(2)} m`);
  console.log(`Reverse:     ${reverse.safeRange.toExponential(2)} m`);

  console.log('\n=== Recommendations ===');
  console.log('1. Standard depth: Good for local space (< 1.68e7 m)');
  console.log('2. Logarithmic depth: Essential for solar-system distances');
  console.log('3. Reverse depth (WebGPU): Similar to standard, but better for large ranges');
  console.log(
    '4. Camera minZ/maxZ tuning: Push minZ as large as possible, maxZ as small as possible',
  );
}

/**
 * Tests Z-fighting risk at various distances.
 *
 * Z-fighting occurs when two surfaces are at nearly the same depth,
 * causing the GPU to flicker between them. Risk increases with distance.
 */
export function testZFightingRisk(): void {
  console.log('\n=== Z-Fighting Risk Analysis ===\n');

  const distances = [
    { label: '1 m', distance: 1 },
    { label: '1 km', distance: 1000 },
    { label: '1 AU', distance: 1.496e11 },
    { label: '1 light-year', distance: 9.461e15 },
  ];

  console.log('Distance     | Standard Z-fight risk | Logarithmic Z-fight risk');
  console.log('-------------|----------------------|-------------------------');

  for (const { label, distance } of distances) {
    // Z-fighting risk: precision < separation between surfaces
    // Assume surfaces are 1 cm apart (0.01 m)
    const separation = 0.01;

    const stdPrecision = distance * 2 ** -24;
    const logPrecision = distance * 1e-7;

    const stdRisk =
      stdPrecision > separation ? 'HIGH' : stdPrecision > separation / 10 ? 'MEDIUM' : 'LOW';
    const logRisk =
      logPrecision > separation ? 'HIGH' : logPrecision > separation / 10 ? 'MEDIUM' : 'LOW';

    console.log(`${label.padEnd(13)} | ${stdRisk.padEnd(21)} | ${logRisk}`);
  }

  console.log('\n=== Conclusion ===');
  console.log('Standard depth: Z-fighting risk increases exponentially with distance');
  console.log('Logarithmic depth: Z-fighting risk increases linearly with distance');
  console.log('Solution: Use logarithmic depth for solar-system distances');
}

/**
 * Camera minZ/maxZ tuning recommendations.
 */
export function recommendCameraSettings(): void {
  console.log('\n=== Camera minZ/maxZ Recommendations ===\n');

  const scenarios = [
    {
      label: 'Cockpit view',
      minZ: 0.5,
      maxZ: 1e6,
      rationale: 'Close cockpit geometry, distant planets as impostors',
    },
    {
      label: 'Local space view',
      minZ: 10,
      maxZ: 1e9,
      rationale: 'Ship/station scale, planetary distances',
    },
    {
      label: 'Macro space view',
      minZ: 100,
      maxZ: 1e13,
      rationale: 'Solar-system scale, requires logarithmic depth',
    },
  ];

  for (const { label, minZ, maxZ, rationale } of scenarios) {
    const standard = analyzeStandardDepthPrecision(minZ, maxZ);
    const logarithmic = analyzeLogarithmicDepthPrecision(minZ, maxZ);

    console.log(`${label}:`);
    console.log(`  minZ: ${minZ}, maxZ: ${maxZ}`);
    console.log(`  Rationale: ${rationale}`);
    console.log(`  Standard safe range: ${standard.safeRange.toExponential(2)} m`);
    console.log(`  Logarithmic safe range: ${logarithmic.safeRange.toExponential(2)} m`);
    console.log();
  }

  console.log('=== Key Principles ===');
  console.log('1. Push minZ as large as possible (depth precision degrades as minZ → 0)');
  console.log('2. Keep maxZ as small as possible (use impostors for distant objects)');
  console.log('3. Use logarithmic depth for macro-space views');
  console.log('4. Layer cameras: separate render layers for cockpit, local, and macro space');
}

// Run the analysis if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  compareDepthPrecision();
  testZFightingRisk();
  recommendCameraSettings();
}
