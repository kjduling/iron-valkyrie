/**
 * WebGL rendering backend — the always-available fallback.
 */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
// Referenced by the {@link Engine} tag in the class doc below; typedoc
// resolves it via externalSymbolLinkMappings in typedoc.json.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { Engine } from '@babylonjs/core/Engines/engine';
import { Logger } from '../util/Logger.js';
import type { EngineCandidate } from './EngineCandidate.js';
import { WEBGL_ENGINE_OPTIONS } from './EngineOptions.js';

/**
 * Fallback engine candidate backed by Babylon's WebGL {@link Engine}.
 * Always reports support so it can serve as the last resort.
 */
export class WebGlEngineCandidate implements EngineCandidate {
  /** name value. */
  public readonly name = 'WebGL';

  /** Always supported: WebGL 2 is the baseline fallback. */
  public isSupported(): boolean {
    return true;
  }

  /**
   * Lazily imports Babylon's engine module and constructs a WebGL engine.
   *
   * @param canvas - Target canvas for the engine.
   * @returns The newly created engine.
   */
  public async create(canvas: HTMLCanvasElement): Promise<AbstractEngine> {
    Logger.trace('WebGlEngineCandidate.create', { canvasId: canvas?.id });
    const { Engine } = await import('@babylonjs/core/Engines/engine');
    return new Engine(canvas, true, WEBGL_ENGINE_OPTIONS, true);
  }
}
