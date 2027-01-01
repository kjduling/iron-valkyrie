---
progress: 0
tags:
  - feature
  - medium
created: 2026-12-31T01:01:41.841Z
updated: 2027-01-01T16:30:58.327Z
---

# Implement far-plane clamping with proportional impostor scaling

The Elite: Dangerous trick from design/Notes.md (Part 3): celestial bodies beyond a safe distance ceiling (MACRO_CLAMP_DISTANCE = 1e6) get their visual position clamped along the camera-to-body direction and scaled proportionally (scaleFactor = CLAMP / dist), so angular diameter and screen position stay mathematically identical while vertices stay inside the macro camera's depth sweet-spot. Also implements the MACRO to LOCAL layer handover with a hysteresis band (switch at 25,000 units; both cameras valid over the overlap range so no single-frame pop-in).

## Sub-tasks

- [ ] Add updateCelestialVisual to FloatingOriginManager: clamp position at MACRO_CLAMP_DISTANCE and scale mesh by ratio
- [ ] Ensure planet/star base sphere meshes use unit radius 1.0 so scaling.setAll(radius) maps to true size
- [ ] Implement MACRO/LOCAL layer handover at 25,000-unit threshold with hysteresis band (children layerMasks updated together)
- [ ] Unit tests: clamped position direction preserved, angular size invariance (radius/dist constant), layer swap thresholds, no pop-in band gaps
- [ ] Verify visually: distant Mercury does not clip through macroCamera.farPlane; no visible pop when crossing the 25,000-unit boundary

## Relations

- [depends-on implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [blocks implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker](implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker.md)
- [blocks implement-saturn-s-rings-with-layered-distance-pipeline](implement-saturn-s-rings-with-layered-distance-pipeline.md)
- [blocks migrate-game-scale-to-1-1-1-scene-unit-1-meter](migrate-game-scale-to-1-1-1-scene-unit-1-meter.md)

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
