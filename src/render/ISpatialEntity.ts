/**
 * Contract for spatial entities managed by the FloatingOriginManager.
 *
 * Each entity separates its true simulation position (float64) from its
 * Babylon visual node (float32, camera-relative). The manager syncs
 * visual transforms every frame before world-matrix computation.
 *
 * @see design/Notes.md Part 1 — Floating Origin System
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { DoubleVector3 } from './DoubleVector3.js';

/**
 * A spatial entity with a float64 simulation position and a Babylon
 * visual node whose position is kept camera-relative (float32-safe).
 */
export interface ISpatialEntity {
  /** Unique identifier for this entity. */
  readonly id: string;
  /** True simulation position in float64 (meters from origin). */
  readonly worldPosition: DoubleVector3;
  /** Babylon visual node (TransformNode or Mesh) whose position is synced. */
  readonly visualNode: TransformNode;
  /** True radius in simulation units (meters). */
  readonly radius: number;
  /** Whether this entity participates in macro-scale impostor clamping. */
  readonly isCelestial?: boolean;
}
