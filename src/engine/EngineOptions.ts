/**
 * Babylon engine construction options shared and backend-specific.
 *
 * The shared block keeps both engines configured identically; each
 * backend adds only the context options it understands.
 */
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine';

/** Third constructor parameter of Babylon's WebGL {@link Engine}. */
export type WebGlEngineOptions = NonNullable<ConstructorParameters<typeof Engine>[2]>;
/** Second constructor parameter of Babylon's {@link WebGPUEngine}. */
export type WebGpuEngineOptions = NonNullable<ConstructorParameters<typeof WebGPUEngine>[1]>;

/** Engine-agnostic options applied to every backend. */
export const SHARED_ENGINE_OPTIONS = {
  antialias: true,
  adaptToDeviceRatio: true,
  audioEngine: true,
  useHighPrecisionMatrix: true,
  premultipliedAlpha: true,
  doNotHandleContextLost: false,
  stencil: true,
  powerPreference: 'high-performance',
} as const;

/** WebGL options: the shared block plus WebGL context extras. */
export const WEBGL_ENGINE_OPTIONS: WebGlEngineOptions = {
  ...SHARED_ENGINE_OPTIONS,
  preserveDrawingBuffer: true,
  alpha: true,
};

/** WebGPU options: the shared block only. */
export const WEBGPU_ENGINE_OPTIONS: WebGpuEngineOptions = {
  ...SHARED_ENGINE_OPTIONS,
};
