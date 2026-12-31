/**
 * Particle system utilities for floating origin compatibility.
 *
 * Standard Babylon ParticleSystem emits particles in 32-bit Babylon world
 * space. When the floating origin shifts every frame, particle trails can
 * smear or detach unless particles are emitted in local space or their
 * positions are manually shifted.
 *
 * @see design/Notes.md Part 1 — Critical Edge Cases for Floating Origin
 */
import type { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Logger } from '../util/Logger.js';

/**
 * Configures a particle system to work correctly with the floating origin.
 *
 * Two strategies are supported:
 * 1. **Local emitter space** (recommended): Set the emitter to a mesh that
 *    moves with the ship. Particles are emitted in the mesh's local space,
 *    so they naturally follow the ship without smearing.
 * 2. **Manual shift**: Shift particle positions by -deltaCameraWorldPos
 *    each frame. This is more complex and requires per-frame updates.
 *
 * This function implements strategy 1 (local emitter space).
 *
 * @param particleSystem - The particle system to configure.
 * @param emitterMesh - The mesh to use as the local emitter (e.g., ship mesh).
 * @param useLocalSpace - Whether to use local emitter space (default: true).
 */
export function configureParticleSystemForFloatingOrigin(
  particleSystem: ParticleSystem,
  emitterMesh: Mesh,
  useLocalSpace = true,
): void {
  Logger.trace('configureParticleSystemForFloatingOrigin', {
    particleSystem: particleSystem.id,
    emitterMesh: emitterMesh.name,
    useLocalSpace,
  });

  if (useLocalSpace) {
    // Set the emitter to the mesh and enable local space.
    // Particles will be emitted in the mesh's local coordinate system,
    // so they naturally follow the ship without smearing.
    particleSystem.emitter = emitterMesh;
    particleSystem.isLocal = true;
    Logger.debug('configureParticleSystemForFloatingOrigin: configured for local space', {
      particleSystem: particleSystem.id,
    });
  } else {
    // Manual shift strategy: the caller must shift particle positions
    // by -deltaCameraWorldPos each frame. This is more complex and
    // requires per-frame updates, so it's not implemented here.
    Logger.warn('configureParticleSystemForFloatingOrigin: manual shift not implemented', {
      particleSystem: particleSystem.id,
    });
  }
}

/**
 * Shifts all particle positions by a delta (for manual shift strategy).
 *
 * This is a placeholder for the manual shift strategy. In practice, you
 * would iterate over the particle system's particles and shift their
 * positions by -deltaCameraWorldPos each frame.
 *
 * @param particleSystem - The particle system to shift.
 * @param deltaX - X component of the shift (meters).
 * @param deltaY - Y component of the shift (meters).
 * @param deltaZ - Z component of the shift (meters).
 */
export function shiftParticlePositions(
  _particleSystem: ParticleSystem,
  _deltaX: number,
  _deltaY: number,
  _deltaZ: number,
): void {
  // Placeholder: manual shift strategy not yet implemented.
  // This would require accessing the particle system's internal particle
  // array and shifting each particle's position.
  Logger.trace('shiftParticlePositions: not implemented', {
    deltaX: _deltaX,
    deltaY: _deltaY,
    deltaZ: _deltaZ,
  });
}
