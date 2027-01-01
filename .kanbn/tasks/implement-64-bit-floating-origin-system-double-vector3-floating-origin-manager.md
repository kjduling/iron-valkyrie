---
completeSubTasks: true
assigned: Echo
started: 2026-12-31T10:13:00.000Z
tags:
  - feature
  - high
progress: 1
created: 2026-12-31T00:57:51.205Z
updated: 2027-01-01T00:37:11.534Z
completed: 2027-01-01T00:37:11.534Z
---

# Implement 64-bit floating origin system (DoubleVector3 + FloatingOriginManager)

The foundation of the Elite: Dangerous rendering architecture, per the blueprint in design/Notes.md (Part 1). Split simulation state (float64) from presentation (float32, camera-relative).

Key rules from the blueprint: the Babylon camera MUST always sit at (0,0,0) with only rotation changing; every spatial entity keeps a true worldPosition (DoubleVector3) separate from its visual TransformNode; sync runs in scene.onBeforeRenderObservable after physics/orbital updates and before world-matrix computation; never freezeWorldMatrix() on moving space objects.

## Sub-tasks

- [x] Create DoubleVector3 class (set, copyFrom, toCameraRelative, distanceTo) with unit tests for 64-bit precision math
- [x] Create SpatialEntity interface (id, worldPosition: DoubleVector3, visualNode: TransformNode, radius, isCelestial?)
- [x] Create FloatingOriginManager: register/unregister, syncVisualTransforms on onBeforeRenderObservable, camera anchored at origin
- [x] Refactor Sun.ts and Mercury.ts to register as spatial entities with float64 simulation positions (kepler math stays float64)
- [x] Handle edge case: particle systems / trails emitted in local emitter space or shifted by -deltaCameraWorldPos per frame
- [x] Guard: ensure no freezeWorldMatrix calls on moving entities; add a lint-trap or test if feasible
- [x] Unit tests: precision preserved at 1 AU distances, camera-relative offsets correct, register/unregister lifecycle, disposal
- [x] Verify: typecheck, lint, and full test suite pass

## Relations

- [depends-on spike-validate-1-1-scale-1-unit-1-meter-feasibility-in-babylon-js](spike-validate-1-1-scale-1-unit-1-meter-feasibility-in-babylon-js.md)
- [blocks implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask](implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask.md)
- [blocks implement-far-plane-clamping-with-proportional-impostor-scaling](implement-far-plane-clamping-with-proportional-impostor-scaling.md)
- [blocks replace-orbit-lines-with-anti-aliased-greased-line-rendering](replace-orbit-lines-with-anti-aliased-greased-line-rendering.md)
- [blocks implement-saturn-s-rings-with-layered-distance-pipeline](implement-saturn-s-rings-with-layered-distance-pipeline.md)
- [blocks migrate-game-scale-to-1-1-1-scene-unit-1-meter](migrate-game-scale-to-1-1-1-scene-unit-1-meter.md)

## Comments

- author: Echo
  date: 2026-12-31T11:45:00.000Z
  ✅ Complete! Floating origin system implemented:
  
  • Enhanced DoubleVector3 with set() method and full JSDoc
  • Created ISpatialEntity interface for entity contract
  • Built FloatingOriginManager: camera anchoring, entity registration, float64→float32 sync
  • Refactored Sun and Mercury to register as spatial entities with float64 worldPosition
  • Added ParticleSystemUtils for particle/trail edge case handling
  • Added freezeWorldMatrix guard test
  • 20 new unit tests (FloatingOriginManager.test.ts) — all 381 tests pass
  • Typecheck clean (only pre-existing spike file warnings)
  
  The camera now stays at (0,0,0) in visual space while entities carry true float64 positions synced as camera-relative offsets. Ready for the layered camera rig and far-plane clamping tickets!

## History

- type: created
  date: 2026-12-31T00:57:51.205Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T19:44:44.245Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T00:37:11.534Z
  fromColumn: Backlog
  toColumn: Done
  author: Kevin J. Duling
