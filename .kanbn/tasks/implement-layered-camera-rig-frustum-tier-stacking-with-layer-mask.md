---
tags:
  - feature
  - high
progress: 0
created: 2026-12-31T00:57:51.388Z
updated: 2026-12-31T01:12:28.450Z
---

# Implement layered camera rig (frustum tier stacking with layerMask)

Multi-camera frustum stacking per design/Notes.md (Part 2): instead of one camera resolving 0.1 m to 1e12 m, stack synchronized cameras in scene.activeCameras rendering distance tiers back-to-front with layerMask isolation and depth-buffer clearing between tiers.

RenderLayers bitmask: SKYBOX 0x1, MACRO 0x2, LOCAL 0x4, COCKPIT 0x8. Every mesh must have layerMask explicitly assigned (Babylon default 0x0FFFFFFF renders in every camera). Sky camera clears color+depth; subsequent tiers keep color (camera.autoClear=false) but clear depth via onBeforeCameraRenderObservable calling engine.clear(null, false, true, true).

## Sub-tasks

- [ ] Define RenderLayers constants module (SKYBOX/MACRO/LOCAL/COCKPIT bitmask)
- [ ] Assign layerMask explicitly to every existing mesh: Starfield.ts sky sphere, Sun.ts, Mercury.ts, and the Mercury orbit line
- [ ] Build LayeredCameraRig class: 4 UniversalCameras (sky 0.1-100, macro 100-1e8, local 1-50000, cockpit 0.05-20), inputs cleared, position locked to origin, driven by shared masterRotation quaternion + fov
- [ ] Wire scene.activeCameras with correct order and the depth-clearing observable between tiers
- [ ] Apply material.useLogarithmicDepth=true on all MACRO-tier materials; evaluate engine.useReverseDepthBuffer for the WebGPU engine candidate
- [ ] Unit tests: layer assignments, camera count/order, position locked at origin, rotation sync, disposal
- [ ] Verify visually in browser: skybox, planets and orbit lines render with no Z-fighting and no double-clear flicker; typecheck/lint/tests pass

## Relations

- [depends-on implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [blocks implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker](implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker.md)
- [blocks spike-benchmark-thin-instance-vs-sprite-manager-impostor-batching](spike-benchmark-thin-instance-vs-sprite-manager-impostor-batching.md)
- [blocks migrate-game-scale-to-1-1-1-scene-unit-1-meter](migrate-game-scale-to-1-1-1-scene-unit-1-meter.md)

## History

- type: created
  date: 2026-12-31T00:57:51.388Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
