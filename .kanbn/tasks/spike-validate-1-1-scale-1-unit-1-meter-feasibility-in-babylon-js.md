---
tags:
  - spike
  - high
progress: 0
created: 2026-12-31T00:57:51.170Z
updated: 2026-12-31T01:12:28.298Z
---

# Spike: validate 1:1 scale (1 unit = 1 meter) feasibility in BabylonJS

Kevin's dream is Elite: Dangerous-style 1:1 scale (1 scene unit = 1 meter) across the whole solar system. Current scale is 1 unit = 6000 km (SUN_CONSTANTS.kmToUnits1 in src/render/Sun.ts and Mercury.ts). This spike prototypes the core techniques from design/Notes.md to prove feasibility BEFORE committing to the full migration.

Short answer from research: YES, it is possible with TypeScript + BabylonJS. JavaScript numbers are IEEE 754 float64 (~15-16 significant digits), so solar-system distances (1 AU = 1.496e11 m) keep sub-meter precision on the CPU. The float32 problem lives on the GPU side, which is exactly what the floating-origin + layered-camera architecture solves. This spike must prove that empirically on our WebGL/WebGPU engine stack (see src/engine/).

## Sub-tasks

- [ ] Audit current scale usage: SUN_CONSTANTS.kmToUnits1 in Sun.ts, Mercury.ts constants, Starfield.ts, and every derived *_UNITS constant
- [ ] Prototype a DoubleVector3 (float64) simulation of Mercury's Kepler orbit at 1 unit = 1 meter (semi-major axis = 5.79e10 m)
- [ ] Prototype camera-anchored rendering: camera pinned at (0,0,0), entity meshes written as camera-relative offsets
- [ ] Test depth precision: compare standard depth vs material.useLogarithmicDepth=true across solar-system distances; check for Z-fighting/flicker
- [ ] Test WebGPU reverse depth buffer (engine.useReverseDepthBuffer) vs WebGL logarithmic depth, and tune camera.minZ/maxZ per tier
- [ ] Document findings in a new design/SCALE-1to1.md: what works, what breaks, recommended tier thresholds (minZ/maxZ per render layer)
- [ ] Verify: no vertex jitter observed when flying Mercury's orbit at speed, and orbit-line + planet surface render cleanly at 1:1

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
