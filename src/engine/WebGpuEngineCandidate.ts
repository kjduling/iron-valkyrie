/**
 * WebGPU rendering backend — the preferred engine when available.
 */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Logger } from '../util/Logger.js';
import type { EngineCandidate } from './EngineCandidate.js';
import { WEBGPU_ENGINE_OPTIONS } from './EngineOptions.js';

/**
 * Preferred engine candidate backed by Babylon's WebGPUEngine.
 * Support is probed via the presence of `navigator.gpu`.
 */
export class WebGpuEngineCandidate implements EngineCandidate {
  /** name value. */
  public readonly name = 'WebGPU';

  /** Reports whether the browser exposes the WebGPU API. */
  public isSupported(): boolean {
    const nav = globalThis.navigator as unknown as
      | {
          gpu?: unknown;
        }
      | undefined;
    const supported = nav?.gpu !== undefined;
    Logger.trace('WebGpuEngineCandidate.isSupported', { supported });
    return supported;
  }

  /**
   * Lazily imports Babylon's WebGPU engine module and creates the engine
   * asynchronously (adapter request included).
   *
   * @param canvas - Target canvas for the engine.
   * @returns The newly created WebGPU engine.
   */
  public async create(canvas: HTMLCanvasElement): Promise<AbstractEngine> {
    Logger.trace('WebGpuEngineCandidate.create', { canvasId: canvas?.id });
    const { WebGPUEngine } = await import('@babylonjs/core/Engines/webgpuEngine');
    return WebGPUEngine.CreateAsync(canvas, WEBGPU_ENGINE_OPTIONS);
  }
}
