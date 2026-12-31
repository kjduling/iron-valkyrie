/**
 * Unit tests for the particle system floating-origin utilities.
 */
import { describe, it, expect, vi } from 'vitest';
import type { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import {
  configureParticleSystemForFloatingOrigin,
  shiftParticlePositions,
} from '../../src/render/ParticleSystemUtils.js';
import { Logger } from '../../src/util/Logger.js';

/** Builds a minimal ParticleSystem stand-in carrying only the id. */
function makeParticleSystem(id: string): ParticleSystem {
  return { id } as unknown as ParticleSystem;
}

/** Builds a minimal Mesh stand-in carrying only the name. */
function makeMesh(name: string): Mesh {
  return { name } as unknown as Mesh;
}

describe('ParticleSystemUtils', () => {
  describe('configureParticleSystemForFloatingOrigin', () => {
    it('uses local emitter space by default', () => {
      const particleSystem = makeParticleSystem('thrust');
      const emitterMesh = makeMesh('ship');

      configureParticleSystemForFloatingOrigin(particleSystem, emitterMesh);

      expect(particleSystem.emitter).toBe(emitterMesh);
      expect(particleSystem.isLocal).toBe(true);
    });

    it('falls back to the manual-shift warning when local space is disabled', () => {
      const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
      try {
        const particleSystem = makeParticleSystem('dust');
        const emitterMesh = makeMesh('ship');

        configureParticleSystemForFloatingOrigin(particleSystem, emitterMesh, false);

        // Manual shift is not implemented: nothing is configured, only warned.
        expect(particleSystem.emitter).toBeUndefined();
        expect(particleSystem.isLocal).toBeUndefined();
        expect(warn).toHaveBeenCalledWith(
          'configureParticleSystemForFloatingOrigin: manual shift not implemented',
          expect.objectContaining({ particleSystem: 'dust' }),
        );
      } finally {
        warn.mockRestore();
      }
    });
  });

  describe('shiftParticlePositions', () => {
    it('is a documented no-op placeholder', () => {
      const particleSystem = makeParticleSystem('thrust');
      expect(() => shiftParticlePositions(particleSystem, 1, 2, 3)).not.toThrow();
    });
  });
});
