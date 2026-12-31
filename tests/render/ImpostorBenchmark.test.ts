/**
 * Unit tests for the ImpostorBenchmark harness class (the generator helpers
 * are covered under tests/render/ImpostorBatch.test.ts).
 */
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { ImpostorBenchmark, BENCHMARK_CONSTANTS } from '../../src/render/ImpostorBenchmark.js';

describe('ImpostorBenchmark', () => {
  let engine: NullEngine;
  let scene: Scene;
  beforeAll(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function makeCamera(): FreeCamera {
    return new FreeCamera('benchCam', new Vector3(0, 0, 0), scene);
  }

  it('generates the requested impostor count and defaults to thinInstance', () => {
    const bench = new ImpostorBenchmark(scene, 64);
    expect(bench.impostorCount).toBe(64);
    expect(bench.activeTechnique).toBe('thinInstance');
    expect(bench.isRunning).toBe(false);
    bench.dispose();
  });

  it('defaults to the full benchmark impostor count when none is given', () => {
    const bench = new ImpostorBenchmark(scene);
    expect(bench.impostorCount).toBe(BENCHMARK_CONSTANTS.impostorCount);
    bench.dispose();
  });

  it('reports zeroed results before any samples are collected', () => {
    const bench = new ImpostorBenchmark(scene, 8);
    expect(bench.collectResult()).toEqual({
      technique: 'thinInstance',
      meanUpdateMs: 0,
      meanDrawCalls: 0,
      meanFps: 0,
      meanFrameMs: 0,
      finalActiveCount: 0,
    });
    bench.dispose();
  });

  it('tracks the sampling window through begin/endSampling', () => {
    const bench = new ImpostorBenchmark(scene, 8);
    bench.beginSampling();
    expect(bench.isRunning).toBe(true);
    bench.endSampling();
    expect(bench.isRunning).toBe(false);
    bench.dispose();
  });

  it('samples thin-instance updates from the camera pose', () => {
    const bench = new ImpostorBenchmark(scene, 256);
    bench.setTechnique('thinInstance');
    const camera = makeCamera();
    bench.update(camera);
    bench.update(camera);
    const result = bench.collectResult();
    expect(result.technique).toBe('thinInstance');
    expect(result.meanUpdateMs).toBeGreaterThanOrEqual(0);
    expect(result.meanDrawCalls).toBeGreaterThanOrEqual(0);
    expect(result.meanFps).toBeGreaterThanOrEqual(0);
    expect(result.meanFrameMs).toBeGreaterThanOrEqual(0);
    expect(result.finalActiveCount).toBeGreaterThanOrEqual(0);
    expect(result.finalActiveCount).toBeLessThanOrEqual(256);
    bench.dispose();
  });

  it('still samples frame counters when no batch has been activated', () => {
    const bench = new ImpostorBenchmark(scene, 8);
    bench.update(makeCamera());
    const result = bench.collectResult();
    expect(result.technique).toBe('thinInstance');
    expect(result.finalActiveCount).toBe(0);
    bench.dispose();
  });

  it('registers and samples sprites for the spriteManager technique', () => {
    const bench = new ImpostorBenchmark(scene, 32);
    bench.setTechnique('spriteManager');
    expect(bench.activeTechnique).toBe('spriteManager');
    bench.update(makeCamera());
    const result = bench.collectResult();
    expect(result.technique).toBe('spriteManager');
    expect(result.finalActiveCount).toBeGreaterThanOrEqual(0);
    expect(result.finalActiveCount).toBeLessThanOrEqual(32);
    bench.dispose();
  });

  it('tears down the previous batch and resets samples when switching techniques', () => {
    const bench = new ImpostorBenchmark(scene, 32);
    const camera = makeCamera();
    bench.setTechnique('thinInstance');
    bench.update(camera);
    bench.setTechnique('spriteManager');
    expect(bench.activeTechnique).toBe('spriteManager');
    // The technique switch reset the accumulated samples.
    expect(bench.collectResult().finalActiveCount).toBe(0);
    bench.update(camera);
    bench.setTechnique('thinInstance');
    expect(bench.activeTechnique).toBe('thinInstance');
    expect(bench.collectResult().finalActiveCount).toBe(0);
    bench.dispose();
  });

  it('resetSampling clears accumulated samples', () => {
    const bench = new ImpostorBenchmark(scene, 16);
    bench.setTechnique('thinInstance');
    bench.update(makeCamera());
    bench.update(makeCamera());
    bench.resetSampling();
    expect(bench.collectResult()).toEqual({
      technique: 'thinInstance',
      meanUpdateMs: 0,
      meanDrawCalls: 0,
      meanFps: 0,
      meanFrameMs: 0,
      finalActiveCount: 0,
    });
    bench.dispose();
  });

  it('uses the canvas client height for the impostor viewport', () => {
    vi.spyOn(engine, 'getRenderingCanvas').mockReturnValue({
      clientHeight: 1234,
    } as unknown as HTMLCanvasElement);
    const bench = new ImpostorBenchmark(scene, 16);
    bench.setTechnique('thinInstance');
    expect(() => bench.update(makeCamera())).not.toThrow();
    bench.dispose();
  });

  it('falls back to the 900px viewport when neither canvas nor render height is usable', () => {
    vi.spyOn(engine, 'getRenderingCanvas').mockReturnValue({
      clientHeight: 0,
    } as unknown as HTMLCanvasElement);
    vi.spyOn(engine, 'getRenderHeight').mockReturnValue(0);
    const bench = new ImpostorBenchmark(scene, 16);
    bench.setTechnique('thinInstance');
    expect(() => bench.update(makeCamera())).not.toThrow();
    bench.dispose();
  });
});
