/**
 * Unit tests for the WebGPU/WebGL engine candidate adapters.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const { CreateAsyncMock, EngineMock } = vi.hoisted(() => ({
  CreateAsyncMock: vi.fn(),
  EngineMock: vi.fn(),
}));
vi.mock('@babylonjs/core/Engines/webgpuEngine', () => ({
  WebGPUEngine: {
    CreateAsync: CreateAsyncMock,
  },
}));
vi.mock('@babylonjs/core/Engines/engine', () => ({ Engine: EngineMock }));
import { WebGpuEngineCandidate } from '../../src/engine/WebGpuEngineCandidate.js';
import { WebGlEngineCandidate } from '../../src/engine/WebGlEngineCandidate.js';
import { WEBGL_ENGINE_OPTIONS, WEBGPU_ENGINE_OPTIONS } from '../../src/engine/EngineOptions.js';
const stubNavigator = (value: unknown): void => {
  vi.stubGlobal('navigator', value);
};
describe('WebGpuEngineCandidate', () => {
  beforeEach(() => {
    CreateAsyncMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('names the engine it builds', () => {
    expect(new WebGpuEngineCandidate().name).toBe('WebGPU');
  });
  it('reports support from the navigator.gpu presence check', () => {
    stubNavigator({ gpu: {} });
    expect(new WebGpuEngineCandidate().isSupported()).toBe(true);
  });
  it('reports no support when navigator.gpu is absent', () => {
    stubNavigator({});
    expect(new WebGpuEngineCandidate().isSupported()).toBe(false);
  });
  it('lazily imports and builds the WebGPU engine with the WebGPU options', async () => {
    const engine = { id: 'webgpu' };
    CreateAsyncMock.mockResolvedValue(engine);
    const canvas = {} as HTMLCanvasElement;
    await expect(new WebGpuEngineCandidate().create(canvas)).resolves.toBe(engine);
    expect(CreateAsyncMock).toHaveBeenCalledWith(canvas, WEBGPU_ENGINE_OPTIONS);
    expect(EngineMock).not.toHaveBeenCalled();
  });
});
describe('WebGlEngineCandidate', () => {
  beforeEach(() => {
    EngineMock.mockReset();
  });
  it('names the engine it builds', () => {
    expect(new WebGlEngineCandidate().name).toBe('WebGL');
  });
  it('is always supported, as the fallback', () => {
    expect(new WebGlEngineCandidate().isSupported()).toBe(true);
  });
  it('lazily imports and builds the WebGL engine with the WebGL options', async () => {
    const engine = { id: 'webgl' };
    EngineMock.mockImplementation(function () {
      return engine;
    });
    const canvas = {} as HTMLCanvasElement;
    await expect(new WebGlEngineCandidate().create(canvas)).resolves.toBe(engine);
    expect(EngineMock).toHaveBeenCalledWith(canvas, true, WEBGL_ENGINE_OPTIONS, true);
    expect(CreateAsyncMock).not.toHaveBeenCalled();
  });
});
describe('engine options', () => {
  it('applies the same engine-agnostic options to both engines', () => {
    const sharedOptions = {
      antialias: true,
      adaptToDeviceRatio: true,
      audioEngine: true,
      useHighPrecisionMatrix: true,
      premultipliedAlpha: true,
      doNotHandleContextLost: false,
      stencil: true,
      powerPreference: 'high-performance',
    };
    expect(WEBGL_ENGINE_OPTIONS).toMatchObject(sharedOptions);
    expect(WEBGPU_ENGINE_OPTIONS).toMatchObject(sharedOptions);
  });
  it('keeps the WebGL-only context options off the WebGPU engine', () => {
    expect(WEBGL_ENGINE_OPTIONS).toMatchObject({ preserveDrawingBuffer: true, alpha: true });
    expect(WEBGPU_ENGINE_OPTIONS).not.toHaveProperty('preserveDrawingBuffer');
    expect(WEBGPU_ENGINE_OPTIONS).not.toHaveProperty('alpha');
  });
});
