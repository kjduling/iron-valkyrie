/**
 * Unit tests for the Mercury 1:1 orbit spike's console analysis reports.
 *
 * The orbit math itself is covered by tests/render/DoubleVector3.test.ts;
 * this file covers the printed precision-analysis prototypes.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  analyzePrecision,
  prototypeMercuryOrbit,
  testPrecisionLoss,
} from '../../src/render/MercuryOrbit1to1.js';

/** Runs fn with console.log captured and returns the joined output. */
function captureConsoleLog(fn: () => void): string {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  let output = '';
  try {
    fn();
  } finally {
    // Snapshot the calls before mockRestore(): restoring clears the history.
    output = log.mock.calls.map((call) => String(call[0])).join('\n');
    log.mockRestore();
  }
  return output;
}

describe('MercuryOrbit1to1 analysis reports', () => {
  it('analyzePrecision prints the float64 vs float32 table', () => {
    const output = captureConsoleLog(analyzePrecision);
    expect(output).toContain('Float64 vs Float32 Precision Analysis');
    expect(output).toContain('Float64 maintains sub-meter precision');
  });

  it('prototypeMercuryOrbit samples a full orbit with camera anchoring', () => {
    const output = captureConsoleLog(prototypeMercuryOrbit);
    expect(output).toContain('Mercury Orbit Prototype (1:1 Scale)');
    expect(output).toContain('Key Observations');
  });

  it('testPrecisionLoss shows float32 jitter without camera anchoring', () => {
    const output = captureConsoleLog(testPrecisionLoss);
    expect(output).toContain('Precision Loss Test (No Camera Anchoring)');
    // Mercury at perihelion (~4.6e10 m) loses more than a meter in float32.
    expect(output).toContain('Camera-anchored rendering is REQUIRED');
  });
});
