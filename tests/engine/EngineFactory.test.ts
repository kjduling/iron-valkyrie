/**
 * Unit tests for the fallback engine factory.
 */
import { describe, expect, it, vi } from 'vitest';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { EngineFactory } from '../../src/engine/EngineFactory.js';
import type { EngineCandidate } from '../../src/engine/EngineCandidate.js';
const engineFor = (id: string): AbstractEngine => ({ id }) as unknown as AbstractEngine;
const candidate = (input: {
  name: string;
  isSupported?: EngineCandidate['isSupported'];
  create?: EngineCandidate['create'];
}): EngineCandidate => ({
  name: input.name,
  isSupported: input.isSupported ?? (() => true),
  create: vi.fn(input.create ?? (() => engineFor(input.name))),
});
describe('EngineFactory', () => {
  it('returns the first supported candidate that creates an engine', async () => {
    const webgpu = engineFor('webgpu');
    const first = candidate({ name: 'WebGPU', create: () => webgpu });
    const second = candidate({ name: 'WebGL' });
    const canvas = {} as HTMLCanvasElement;
    await expect(new EngineFactory([first, second]).create(canvas)).resolves.toBe(webgpu);
    expect(first.create).toHaveBeenCalledWith(canvas);
    expect(second.create).not.toHaveBeenCalled();
  });
  it('awaits an asynchronous support probe before choosing', async () => {
    const webgpu = engineFor('webgpu');
    const asyncCandidate = candidate({
      name: 'WebGPU',
      isSupported: async () => true,
      create: () => webgpu,
    });
    await expect(new EngineFactory([asyncCandidate]).create({} as HTMLCanvasElement)).resolves.toBe(
      webgpu,
    );
  });
  it('skips an unsupported candidate and uses the next', async () => {
    const webgl = engineFor('webgl');
    const unsupported = candidate({ name: 'WebGPU', isSupported: () => false });
    const fallback = candidate({ name: 'WebGL', create: () => webgl });
    await expect(
      new EngineFactory([unsupported, fallback]).create({} as HTMLCanvasElement),
    ).resolves.toBe(webgl);
    expect(unsupported.create).not.toHaveBeenCalled();
    expect(fallback.create).toHaveBeenCalledTimes(1);
  });
  it('falls through to the next candidate when create rejects', async () => {
    const webgl = engineFor('webgl');
    const failing = candidate({
      name: 'WebGPU',
      create: () => {
        throw new Error('adapter request rejected');
      },
    });
    const fallback = candidate({ name: 'WebGL', create: () => webgl });
    await expect(
      new EngineFactory([failing, fallback]).create({} as HTMLCanvasElement),
    ).resolves.toBe(webgl);
    expect(failing.create).toHaveBeenCalledTimes(1);
    expect(fallback.create).toHaveBeenCalledTimes(1);
  });
  it('throws when no candidate can create an engine', async () => {
    const factory = new EngineFactory([
      candidate({ name: 'WebGPU', isSupported: () => false }),
      candidate({
        name: 'WebGL',
        create: () => {
          throw new Error('no WebGL context');
        },
      }),
    ]);
    await expect(factory.create({} as HTMLCanvasElement)).rejects.toThrow(
      'No engine candidate could create an engine',
    );
  });
  it('throws when given no candidates at all', async () => {
    await expect(new EngineFactory([]).create({} as HTMLCanvasElement)).rejects.toThrow(
      'No engine candidate could create an engine',
    );
  });
});
