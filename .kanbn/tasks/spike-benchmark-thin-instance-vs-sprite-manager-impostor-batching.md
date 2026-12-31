---
tags:
  - spike
  - medium
progress: 0
created: 2026-12-31T01:05:48.419Z
updated: 2026-12-31T01:12:28.612Z
---

# Spike: benchmark ThinInstance vs SpriteManager impostor batching

Per design/Notes.md (batching section): implement both distant-impostor batching architectures and benchmark them side-by-side. ThinInstance billboard batch (1 draw call per base mesh, full material access incl. useLogarithmicDepth, manual camera-aligned rotation matrices written into Float32Array buffers) vs SpriteManager atlas batch (1 draw call per sprite sheet, vertex-shader billboarding, built-in cellIndex atlas support, but no logarithmic depth so needs tighter clamping at ~100,000 units). Test with a procedural asteroid belt or dense starfield generator, measuring with Babylon SceneInstrumentation (activeMeshesEvaluationTimeCounter, draw calls, engine.getFps).

## Sub-tasks

- [ ] Implement ThinInstanceImpostorBatch: pre-allocated matrix/color Float32Arrays, camera rotation copied into instance upper-3x3, sub-pixel culling, far-plane clamp, thinInstanceBufferUpdated per frame
- [ ] Implement SpriteAtlasImpostorBatch: SpriteManager with cell-index atlas, layerMask integration, 100k unit clamp for linear depth safety
- [ ] Build a procedural test scene (asteroid belt or dense starfield, 5,000+ impostors) with dynamic promotion to full 3D meshes on approach
- [ ] Benchmark CPU (matrix math vs sprite updates), draw calls, and depth-sorting correctness against logarithmic-depth geometry
- [ ] Document winner + rationale in design/Notes.md; recommend which batching technique for which layer
- [ ] Verify: sustained framerate target met in test scene with both techniques; spike findings reviewed

## Relations

- [depends-on implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask](implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask.md)

## History

- type: created
  date: 2026-12-31T01:05:48.419Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
