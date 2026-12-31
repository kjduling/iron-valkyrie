---
tags:
  - feature
  - medium
progress: 0
created: 2026-12-31T01:01:41.885Z
updated: 2026-12-31T01:12:28.582Z
---

# Implement seamless 3D model to impostor transitions (LOD controller + dither shader + RTT baker)

Per design/Notes.md (Impostors Parts 1-2): switch between full 3D meshes and billboard impostors based on projected screen-space pixel diameter, never hardcoded distance. Thresholds: >= 14px full 3D; 4-14px cross-fade band; <= 4px impostor only; < 0.5px culled. Use a ScreenDoorDitherPlugin (MaterialPluginBase, 4x4 Bayer matrix, complementary thresholds via invertDither) so the cross-fade stays in the opaque depth-tested pass with no alpha-sort artifacts. Upgrade path: RuntimeImpostorBaker renders the real 3D mesh into a RenderTargetTexture on angle change (> 12 deg view shift or object spin) using an orthographic camera on an isolated IMPOSTOR_BAKE_LAYER, with a bake queue capped at 2-4 bakes per frame.

## Sub-tasks

- [ ] Implement LODImpostorEntity controller: floating-origin positioning with clamp, layer handover, pixel-diameter transition logic
- [ ] Implement ScreenDoorDitherPlugin (MaterialPluginBase) with Bayer discard GLSL, ditherFade/invertDither uniforms, RegisterMaterialPlugin
- [ ] Wire complementary dither cross-fade: detail mesh stays visibility=1.0, impostor fills discarded pixels; disable plugin outside the fade band
- [ ] Implement RuntimeImpostorBaker: orthographic bake camera, REFRESHRATE_RENDER_ONCE, 12-degree angle threshold, layer swap + restore, dispose
- [ ] Add staggered bake queue (max 2-4 bakes per frame) for dense fields
- [ ] Unit tests: pixel-size formula, threshold boundaries (0.5/4/14px), plugin define toggling, baker re-bake triggers, layer restore
- [ ] Verify visually with a test station/asteroid: no popping, no billboard slicing through the 3D model during the fade band; typecheck/lint/tests pass

## Relations

- [depends-on implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask](implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask.md)
- [depends-on implement-far-plane-clamping-with-proportional-impostor-scaling](implement-far-plane-clamping-with-proportional-impostor-scaling.md)

## History

- type: created
  date: 2026-12-31T01:01:41.885Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
