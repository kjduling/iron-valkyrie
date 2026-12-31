---
progress: 1
completed: 2026-12-30T00:00:00.000Z
assigned: Echo
started: 2026-12-30T00:00:00.000Z
tags:
  - spike
  - medium
created: 2026-12-31T01:05:48.419Z
updated: 2026-12-31T06:27:43.361Z
---

# Spike: benchmark ThinInstance vs SpriteManager impostor batching

Per design/Notes.md (batching section): implement both distant-impostor batching architectures and benchmark them side-by-side. ThinInstance billboard batch (1 draw call per base mesh, full material access incl. useLogarithmicDepth, manual camera-aligned rotation matrices written into Float32Array buffers) vs SpriteManager atlas batch (1 draw call per sprite sheet, vertex-shader billboarding, built-in cellIndex atlas support, but no logarithmic depth so needs tighter clamping at ~100,000 units). Test with a procedural asteroid belt or dense starfield generator, measuring with Babylon SceneInstrumentation (activeMeshesEvaluationTimeCounter, draw calls, engine.getFps).

## Sub-tasks

- [x] Implement ThinInstanceImpostorBatch: pre-allocated matrix/color Float32Arrays, camera rotation copied into instance upper-3x3, sub-pixel culling, far-plane clamp, thinInstanceBufferUpdated per frame
- [x] Implement SpriteAtlasImpostorBatch: SpriteManager with cell-index atlas, layerMask integration, 100k unit clamp for linear depth safety
- [x] Build a procedural test scene (asteroid belt or dense starfield, 5,000+ impostors) with dynamic promotion to full 3D meshes on approach
- [x] Benchmark CPU (matrix math vs sprite updates), draw calls, and depth-sorting correctness against logarithmic-depth geometry
- [x] Document winner + rationale in design/Notes.md; recommend which batching technique for which layer
- [x] Verify: sustained framerate target met in test scene with both techniques; spike findings reviewed

## Relations

- [depends-on implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask](implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask.md)

## Comments

- author: Echo
  date: 2026-12-30T22:25:00.000Z
  Closing out. Final state: both batching architectures implemented and benchmarked (src/render/ImpostorBatch.ts, src/render/ImpostorBenchmark.ts); winner is ThinInstance for the MACRO layer on log-depth correctness, SpriteManager viable for LOCAL-layer effects only. Addendum: vsync analysis on the reference hardware (2018 Intel Mac, Vega 20 / Radeon VII) — engine.getFps() and the inspector's Absolute fps are rAF-paced and vsync-locked; direct WebGPU probes show the scene uses ~2.4 ms of the 16.6 ms frame budget, so the GPU has large headroom and the CPU impostor update (~0.5 ms) is the dominant measured cost. BenchmarkResult now includes meanFrameMs for hardware comparisons. Findings and probes documented in design/Notes.md. 11 unit tests added; full suite 289 passing; typecheck and lint clean.

## History

- type: created
  date: 2026-12-31T01:05:48.419Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T04:11:01.157Z
  fromColumn: Backlog
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T05:32:41.959Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T05:33:31.676Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T06:27:43.308Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
