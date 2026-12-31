---
tags:
  - feature
  - high
progress: 0
created: 2026-12-31T00:57:51.205Z
updated: 2026-12-31T01:12:28.394Z
---

# Implement 64-bit floating origin system (DoubleVector3 + FloatingOriginManager)

The foundation of the Elite: Dangerous rendering architecture, per the blueprint in design/Notes.md (Part 1). Split simulation state (float64) from presentation (float32, camera-relative).

Key rules from the blueprint: the Babylon camera MUST always sit at (0,0,0) with only rotation changing; every spatial entity keeps a true worldPosition (DoubleVector3) separate from its visual TransformNode; sync runs in scene.onBeforeRenderObservable after physics/orbital updates and before world-matrix computation; never freezeWorldMatrix() on moving space objects.

## Sub-tasks

- [ ] Create DoubleVector3 class (set, copyFrom, toCameraRelative, distanceTo) with unit tests for 64-bit precision math
- [ ] Create SpatialEntity interface (id, worldPosition: DoubleVector3, visualNode: TransformNode, radius, isCelestial?)
- [ ] Create FloatingOriginManager: register/unregister, syncVisualTransforms on onBeforeRenderObservable, camera anchored at origin
- [ ] Refactor Sun.ts and Mercury.ts to register as spatial entities with float64 simulation positions (kepler math stays float64)
- [ ] Handle edge case: particle systems / trails emitted in local emitter space or shifted by -deltaCameraWorldPos per frame
- [ ] Guard: ensure no freezeWorldMatrix calls on moving entities; add a lint-trap or test if feasible
- [ ] Unit tests: precision preserved at 1 AU distances, camera-relative offsets correct, register/unregister lifecycle, disposal
- [ ] Verify: typecheck, lint, and full test suite pass

## Relations

- [depends-on spike-validate-1-1-scale-1-unit-1-meter-feasibility-in-babylon-js](spike-validate-1-1-scale-1-unit-1-meter-feasibility-in-babylon-js.md)
- [blocks implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask](implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask.md)
- [blocks implement-far-plane-clamping-with-proportional-impostor-scaling](implement-far-plane-clamping-with-proportional-impostor-scaling.md)
- [blocks replace-orbit-lines-with-anti-aliased-greased-line-rendering](replace-orbit-lines-with-anti-aliased-greased-line-rendering.md)
- [blocks implement-saturn-s-rings-with-layered-distance-pipeline](implement-saturn-s-rings-with-layered-distance-pipeline.md)
- [blocks migrate-game-scale-to-1-1-1-scene-unit-1-meter](migrate-game-scale-to-1-1-1-scene-unit-1-meter.md)

## History

- type: created
  date: 2026-12-31T00:57:51.205Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
