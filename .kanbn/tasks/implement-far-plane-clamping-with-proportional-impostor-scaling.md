---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - medium
created: 2026-12-31T01:01:41.841Z
updated: 2027-01-02T20:44:26.536Z
started: 2027-01-02T17:45:48.926Z
---

# Implement far-plane clamping with proportional impostor scaling

The Elite: Dangerous trick from design/Notes.md (Part 3): celestial bodies beyond a safe distance ceiling (MACRO_CLAMP_DISTANCE = 1e6) get their visual position clamped along the camera-to-body direction and scaled proportionally (scaleFactor = CLAMP / dist), so angular diameter and screen position stay mathematically identical while vertices stay inside the macro camera's depth sweet-spot. Also implements the MACRO to LOCAL layer handover with a hysteresis band (switch at 25,000 units; both cameras valid over the overlap range so no single-frame pop-in).

## Sub-tasks

- [x] Add updateCelestialVisual to FloatingOriginManager: clamp position at MACRO_CLAMP_DISTANCE and scale mesh by ratio
- [x] Ensure planet/star base sphere meshes use unit radius 1.0 so scaling.setAll(radius) maps to true size
- [x] Implement MACRO/LOCAL layer handover at 25,000-unit threshold with hysteresis band (children layerMasks updated together)
- [x] Unit tests: clamped position direction preserved, angular size invariance (radius/dist constant), layer swap thresholds, no pop-in band gaps
- [x] Verify visually: distant Mercury does not clip through macroCamera.farPlane; no visible pop when crossing the 25,000-unit boundary

## Relations

- [depends-on implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [blocks implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker](implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker.md)
- [blocks implement-saturn-s-rings-with-layered-distance-pipeline](implement-saturn-s-rings-with-layered-distance-pipeline.md)
- [blocks migrate-game-scale-to-1-1-1-scene-unit-1-meter](migrate-game-scale-to-1-1-1-scene-unit-1-meter.md)

## Comments

- author: Echo
  date: 2027-01-02T20:43:48.209Z
  Implemented and visually verified. Summary:
  
  - FloatingOriginManager.updateCelestialVisual(): clamps visual position onto the 1e6 clamp sphere (direction preserved) and scales the visual node by radius * (clamp/dist) beyond it, keeping angular size (radius/dist) mathematically identical. New FLOATING_ORIGIN_CONSTANTS: macroClampDistance 1e6, layerHandoverDistance 25,000, layerHandoverHysteresis 2,500.
  - MACRO/LOCAL layer handover with hysteresis: MACRO -> LOCAL at dist <= 25,000; LOCAL -> MACRO only beyond 27,500. Applies to the visual node and all descendant meshes (children switch together). Per-entity layer state tracked in celestialLayers, cleaned on unregister. Safe because localCamera.maxZ (50,000) overlaps macroCamera.minZ (100) across the whole band.
  - Unit-radius geometry: Sun and Mercury now build diameter-2 spheres; Sun scales its mesh, Mercury scales the tilt pivot, both to true radius. radius getters fixed from meters to scene units (Sun 115.95, Mercury 0.4066) so clamp math is unit-consistent with worldPosition. ISpatialEntity docs updated.
  - Tests: 10 new FloatingOriginManager tests (clamp direction, angular-size invariance, near/far scaling, non-celestial untouched, handover thresholds, hysteresis no-flicker, mesh-visualNode re-layer, frustum-overlap no-pop-in), plus unit-geometry regression tests in Sun/Mercury suites. Gates: lint clean, typecheck clean, 519 tests passing, coverage 98.7%/95.6% (threshold 95%).
  - Visual verification (browser, ?debug teleport): Mercury renders at 60k (MACRO, no far-plane clip), stays MACRO at 26k in the band, hands to LOCAL at 24k, returns to MACRO at 2e6 with visualDist clamped to exactly 1e6 and scaling = radius * 0.5 (angular size invariant). Close-up at 30 units shows the textured sphere at true size. Zero console errors.

## History

- type: created
  date: 2026-12-31T01:01:41.841Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T16:30:58.292Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T17:45:48.926Z
  fromColumn: Todo
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2027-01-02T20:43:48.190Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T20:44:26.493Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
