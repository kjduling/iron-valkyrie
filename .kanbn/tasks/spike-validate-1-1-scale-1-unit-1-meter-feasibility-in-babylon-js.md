---
completed: 2026-12-31T09:30:00.000Z
subTaskTextMatch: 'Verify: no vertex jitter observed'
completeSubTasks: false
assigned: Echo
started: 2026-12-31T07:53:00.000Z
tags:
  - spike
  - high
progress: 1
created: 2026-12-31T00:57:51.170Z
updated: 2026-12-31T18:01:34.269Z
---

# Spike: validate 1:1 scale (1 unit = 1 meter) feasibility in BabylonJS

Kevin's dream is Elite: Dangerous-style 1:1 scale (1 scene unit = 1 meter) across the whole solar system. Current scale is 1 unit = 6000 km (SUN_CONSTANTS.kmToUnits1 in src/render/Sun.ts and Mercury.ts). This spike prototypes the core techniques from design/Notes.md to prove feasibility BEFORE committing to the full migration.

Short answer from research: YES, it is possible with TypeScript + BabylonJS. JavaScript numbers are IEEE 754 float64 (~15-16 significant digits), so solar-system distances (1 AU = 1.496e11 m) keep sub-meter precision on the CPU. The float32 problem lives on the GPU side, which is exactly what the floating-origin + layered-camera architecture solves. This spike must prove that empirically on our WebGL/WebGPU engine stack (see src/engine/).

## Sub-tasks

- [x] Audit current scale usage: SUN_CONSTANTS.kmToUnits1 in Sun.ts, Mercury.ts constants, Starfield.ts, and every derived *_UNITS constant
- [x] Prototype a DoubleVector3 (float64) simulation of Mercury's Kepler orbit at 1 unit = 1 meter (semi-major axis = 5.79e10 m)
- [x] Prototype camera-anchored rendering: camera pinned at (0,0,0), entity meshes written as camera-relative offsets
- [x] Test depth precision: compare standard depth vs material.useLogarithmicDepth=true across solar-system distances; check for Z-fighting/flicker
- [x] Test WebGPU reverse depth buffer (engine.useReverseDepthBuffer) vs WebGL logarithmic depth, and tune camera.minZ/maxZ per tier
- [x] Document findings in a new design/SCALE-1to1.md: what works, what breaks, recommended tier thresholds (minZ/maxZ per render layer)
- [x] Verify: no vertex jitter observed when flying Mercury's orbit at speed, and orbit-line + planet surface render cleanly at 1:1

## Relations

- [blocks implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [blocks migrate-game-scale-to-1-1-1-scene-unit-1-meter](migrate-game-scale-to-1-1-1-scene-unit-1-meter.md)

## History

- type: created
  date: 2026-12-31T00:57:51.170Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T16:14:07.545Z
  fromProgress: 0
  toProgress: 0.14
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T16:30:27.486Z
  fromProgress: 0.14
  toProgress: 0.29
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T16:38:30.234Z
  fromProgress: 0.29
  toProgress: 0.43
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T17:02:16.548Z
  fromProgress: 0.43
  toProgress: 0.57
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T17:12:04.114Z
  fromProgress: 0.57
  toProgress: 0.71
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T17:16:44.425Z
  fromProgress: 0.71
  toProgress: 0.86
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T17:25:50.421Z
  fromProgress: 0.86
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T18:01:34.269Z
  fromColumn: Backlog
  toColumn: Done
  author: Kevin J. Duling
