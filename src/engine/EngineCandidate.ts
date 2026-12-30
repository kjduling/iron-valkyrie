/**
 * A pluggable rendering-engine backend for the engine factory.
 */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';

/**
 * One rendering backend the factory can probe and instantiate. Candidates
 * are tried in priority order until one produces a working engine.
 */
export interface EngineCandidate {
  /** Human-readable backend name, used in log messages. */
  readonly name: string;
  /** Reports whether this backend can run on the current device. */
  isSupported(): boolean | Promise<boolean>;
  /**
   * Creates the engine on the given canvas. May reject if the backend
   * reports support but fails during initialization; the factory then
   * falls through to the next candidate.
   */
  create(canvas: HTMLCanvasElement): AbstractEngine | Promise<AbstractEngine>;
}
