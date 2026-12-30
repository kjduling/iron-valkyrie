/**
 * Fallback-chain factory for Babylon rendering engines.
 */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Logger } from '../util/Logger.js';
import type { EngineCandidate } from './EngineCandidate.js';

/**
 * Tries an ordered list of engine candidates and returns the first engine
 * that can be created on the device. A candidate that reports no support,
 * or whose `create()` rejects, is skipped in favor of the next one.
 */
export class EngineFactory {
  /**
   * Creates a new instance.
   * @param candidates - Constructor parameter.
   */
  public constructor(private readonly candidates: readonly EngineCandidate[]) {}

  /**
   * Creates the first engine that works on this device.
   *
   * @param canvas - Target canvas for the engine.
   * @returns The created engine.
   * @throws If no candidate can produce an engine.
   */
  public async create(canvas: HTMLCanvasElement): Promise<AbstractEngine> {
    Logger.trace('EngineFactory.create', { candidates: this.candidates.map((c) => c.name) });
    return this.createFrom(canvas, 0);
  }

  /**
   * Recursively walks the candidate list starting at `index`, falling
   * through unsupported or failing candidates.
   *
   * @param canvas - Target canvas for the engine.
   * @param index - Position in the candidate list to try next.
   * @returns The created engine.
   * @throws If the candidate list is exhausted.
   */
  private async createFrom(canvas: HTMLCanvasElement, index: number): Promise<AbstractEngine> {
    const candidate = this.candidates[index];
    if (!candidate) {
      throw new Error('No engine candidate could create an engine');
    }
    if (await candidate.isSupported()) {
      try {
        const engine = await candidate.create(canvas);
        Logger.info(`${candidate.name} engine created successfully`);
        return engine;
      } catch (error) {
        Logger.warn(`${candidate.name} engine creation failed; trying the next engine`, error);
      }
    } else {
      Logger.info(`${candidate.name} is not supported on this device; trying the next engine`);
    }
    return this.createFrom(canvas, index + 1);
  }
}
