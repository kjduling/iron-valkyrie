/**
 * Procedural dense-starfield impostor benchmark scene for the batching spike.
 *
 * Generates 5,000+ impostors on a camera-locked shell, renders them through
 * either the ThinInstance or SpriteManager batch, and measures CPU update
 * time, draw calls, and framerate with Babylon's SceneInstrumentation.
 */
import type { Scene } from '@babylonjs/core/scene';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Logger } from '../util/Logger.js';
import {
  ThinInstanceImpostorBatch,
  SpriteAtlasImpostorBatch,
  type BatchedImpostorItem,
  type ImpostorCameraState,
} from './ImpostorBatch.js';

/** Tuning constants for the benchmark scene. */
export const BENCHMARK_CONSTANTS = {
  /** Number of procedurally generated impostors. */
  impostorCount: 6000,
  /** Radius of the impostor shell around the camera. */
  shellRadius: 40_000,
  /** Minimum impostor radius in world units. */
  minRadius: 8,
  /** Maximum impostor radius in world units. */
  maxRadius: 40,
  /** Seconds of samples collected per technique before reporting. */
  sampleSeconds: 5,
  /** Warm-up seconds discarded before sampling. */
  warmupSeconds: 2,
  /** Atlas texture used by the SpriteManager batch. */
  atlasUrl: '/textures/impostor_star.png',
  /** Single-sprite texture used by the ThinInstance batch. */
  thinTextureUrl: '/textures/impostor_star.png',
  /** Sprite atlas cell size in pixels. */
  cellSizePx: 64,
} as const;

/** Which batching technique a benchmark run exercises. */
export type BenchmarkTechnique = 'thinInstance' | 'spriteManager';

/** Aggregated benchmark results for one technique. */
export interface BenchmarkResult {
  technique: BenchmarkTechnique;
  /** Mean CPU time of the per-frame batch update, in milliseconds. */
  meanUpdateMs: number;
  /** Mean draw calls per frame while the batch was active. */
  meanDrawCalls: number;
  /** Mean frames per second while the batch was active. */
  meanFps: number;
  /**
   * Mean wall-clock frame interval in milliseconds (rAF-paced, so it
   * includes vsync waits). GPU headroom = 1000 / meanFrameMs - meanFps.
   */
  meanFrameMs: number;
  /** Impostors visible on the final sampled frame. */
  finalActiveCount: number;
}

/**
 * Deterministic pseudo-random generator (mulberry32) so both techniques and
 * repeated runs see identical impostor layouts.
 *
 * @param seed - Unsigned 32-bit seed.
 * @returns Function producing floats in [0, 1).
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

/**
 * Generates a deterministic set of impostor items on a spherical shell.
 *
 * @param count - Number of impostors to generate.
 * @param seed - RNG seed for reproducibility.
 * @returns Impostor items centered on the origin.
 */
export function generateImpostorItems(count: number, seed = 0x1a2b3c4d): BatchedImpostorItem[] {
  const random = createSeededRandom(seed);
  const { shellRadius, minRadius, maxRadius } = BENCHMARK_CONSTANTS;
  const items: BatchedImpostorItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const u = random() * 2 - 1;
    const phi = random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const radius = shellRadius * (0.6 + 0.4 * random());
    const brightness = 0.5 + 0.5 * random();
    items.push({
      x: s * Math.cos(phi) * radius,
      y: u * radius,
      z: s * Math.sin(phi) * radius,
      radius: minRadius + random() * (maxRadius - minRadius),
      color: new Color4(brightness, brightness, brightness * (0.85 + 0.15 * random()), 1),
      visible: true,
    });
  }
  return items;
}

/**
 * Drives a benchmark run: builds the chosen batch, feeds it per-frame updates
 * from the live camera, and samples instrumentation counters.
 */
export class ImpostorBenchmark {
  private readonly scene: Scene;
  private readonly engine: AbstractEngine;
  private readonly items: BatchedImpostorItem[];
  private readonly instrumentation: SceneInstrumentation;
  private thinBatch: ThinInstanceImpostorBatch | null = null;
  private spriteBatch: SpriteAtlasImpostorBatch | null = null;
  private technique: BenchmarkTechnique = 'thinInstance';
  private rotationMatrix = Matrix.Identity();
  private updateMsSum = 0;
  private updateMsCount = 0;
  private drawCallsSum = 0;
  private drawCallsCount = 0;
  private fpsSum = 0;
  private fpsCount = 0;
  private frameMsSum = 0;
  private frameMsCount = 0;
  private lastFrameTimeMs = 0;
  private finalActiveCount = 0;
  private running = false;

  /**
   * Creates the benchmark harness.
   *
   * @param scene - Scene containing the camera to sample.
   * @param impostorCount - Number of impostors to generate.
   */
  constructor(scene: Scene, impostorCount: number = BENCHMARK_CONSTANTS.impostorCount) {
    this.scene = scene;
    this.engine = scene.getEngine();
    this.items = generateImpostorItems(impostorCount);
    this.instrumentation = new SceneInstrumentation(scene);
    this.instrumentation.captureFrameTime = true;
    Logger.debug('ImpostorBenchmark: created', { impostors: impostorCount });
  }

  /** Number of generated impostors. */
  public get impostorCount(): number {
    return this.items.length;
  }

  /**
   * Activates a technique, tearing down the other batch.
   *
   * @param technique - Which batching technique to run.
   */
  public setTechnique(technique: BenchmarkTechnique): void {
    this.technique = technique;
    this.thinBatch?.dispose();
    this.spriteBatch?.dispose();
    this.thinBatch = null;
    this.spriteBatch = null;
    if (technique === 'thinInstance') {
      this.thinBatch = new ThinInstanceImpostorBatch(
        'benchThin',
        BENCHMARK_CONSTANTS.thinTextureUrl,
        this.items.length,
        this.scene,
      );
    } else {
      this.spriteBatch = new SpriteAtlasImpostorBatch(
        'benchSprites',
        BENCHMARK_CONSTANTS.atlasUrl,
        this.items.length,
        BENCHMARK_CONSTANTS.cellSizePx,
        this.scene,
      );
      for (const item of this.items) {
        this.spriteBatch.register(0, item.color);
      }
    }
    this.resetSampling();
    Logger.debug('ImpostorBenchmark: technique set', { technique });
  }

  /** The technique currently active. */
  public get activeTechnique(): BenchmarkTechnique {
    return this.technique;
  }

  /** Resets accumulated samples (call after warm-up). */
  public resetSampling(): void {
    this.updateMsSum = 0;
    this.updateMsCount = 0;
    this.drawCallsSum = 0;
    this.drawCallsCount = 0;
    this.fpsSum = 0;
    this.fpsCount = 0;
    this.frameMsSum = 0;
    this.frameMsCount = 0;
    this.lastFrameTimeMs = 0;
    this.finalActiveCount = 0;
  }

  /**
   * Per-frame hook: rebuilds the active batch from the camera pose and
   * accumulates instrumentation samples.
   *
   * @param camera - Active scene camera.
   */
  public update(camera: Camera): void {
    const state = this.buildCameraState(camera);
    const start = performance.now();
    if (this.thinBatch) {
      this.thinBatch.update(this.items, state);
      this.finalActiveCount = this.thinBatch.activeCount;
    } else if (this.spriteBatch) {
      this.spriteBatch.update(this.items, state);
      this.finalActiveCount = this.spriteBatch.activeCount;
    }
    this.updateMsSum += performance.now() - start;
    this.updateMsCount += 1;

    this.drawCallsSum += this.instrumentation.drawCallsCounter.current;
    this.drawCallsCount += 1;
    this.fpsSum += this.engine.getFps();
    this.fpsCount += 1;

    // Wall-clock frame interval: measures the true rAF/vsync cadence, which
    // engine.getFps() also reflects but which we track explicitly so results
    // can be compared against CPU-only update time.
    const now = performance.now();
    if (this.lastFrameTimeMs > 0) {
      this.frameMsSum += now - this.lastFrameTimeMs;
      this.frameMsCount += 1;
    }
    this.lastFrameTimeMs = now;
  }

  /**
   * Collects the accumulated samples into a result snapshot.
   *
   * @returns Benchmark result for the active technique.
   */
  public collectResult(): BenchmarkResult {
    return {
      technique: this.technique,
      meanUpdateMs: this.updateMsCount > 0 ? this.updateMsSum / this.updateMsCount : 0,
      meanDrawCalls: this.drawCallsCount > 0 ? this.drawCallsSum / this.drawCallsCount : 0,
      meanFps: this.fpsCount > 0 ? this.fpsSum / this.fpsCount : 0,
      meanFrameMs: this.frameMsCount > 0 ? this.frameMsSum / this.frameMsCount : 0,
      finalActiveCount: this.finalActiveCount,
    };
  }

  /** Whether sampling is in progress. */
  public get isRunning(): boolean {
    return this.running;
  }

  /** Marks the start of a sampling window. */
  public beginSampling(): void {
    this.resetSampling();
    this.running = true;
  }

  /** Marks the end of a sampling window. */
  public endSampling(): void {
    this.running = false;
  }

  /** Disposes both batches and the instrumentation. */
  public dispose(): void {
    this.thinBatch?.dispose();
    this.spriteBatch?.dispose();
    this.thinBatch = null;
    this.spriteBatch = null;
    this.instrumentation.dispose();
  }

  private buildCameraState(camera: Camera): ImpostorCameraState {
    const position = camera.globalPosition;
    camera.getDirectionToRef(Vector3.Forward(), this.forward);
    camera.getDirectionToRef(Vector3.Up(), this.up);
    this.right.copyFrom(Vector3.Cross(this.up, this.forward));
    Matrix.FromXYZAxesToRef(this.right, this.up, this.forward, this.rotationMatrix);
    return {
      x: position.x,
      y: position.y,
      z: position.z,
      rotationMatrix: this.rotationMatrix,
      fovRadians: camera.fov,
      viewportHeightPx: this.viewportCssHeight(),
    };
  }

  private readonly forward = new Vector3();
  private readonly up = new Vector3();
  private readonly right = new Vector3();

  private viewportCssHeight(): number {
    const canvas = this.engine.getRenderingCanvas();
    if (canvas && canvas.clientHeight > 0) return canvas.clientHeight;
    const cssHeight = this.engine.getRenderHeight() * this.engine.getHardwareScalingLevel();
    return cssHeight > 0 ? cssHeight : 900;
  }
}
