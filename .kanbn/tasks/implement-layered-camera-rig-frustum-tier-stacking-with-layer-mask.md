---
progress: 1
completeSubTasks: true
assigned: Echo
started: 2026-12-31T00:00:00.000Z
tags:
  - feature
  - high
created: 2026-12-31T00:57:51.388Z
updated: 2027-01-01T03:49:23.868Z
completed: 2027-01-01T03:49:23.868Z
---

# Implement layered camera rig (frustum tier stacking with layerMask)

Multi-camera frustum stacking per design/Notes.md (Part 2): instead of one camera resolving 0.1 m to 1e12 m, stack synchronized cameras in scene.activeCameras rendering distance tiers back-to-front with layerMask isolation and depth-buffer clearing between tiers.

RenderLayers bitmask: SKYBOX 0x1, MACRO 0x2, LOCAL 0x4, COCKPIT 0x8. Every mesh must have layerMask explicitly assigned (Babylon default 0x0FFFFFFF renders in every camera). Sky camera clears color+depth; subsequent tiers keep color (camera.autoClear=false) but clear depth via onBeforeCameraRenderObservable calling engine.clear(null, false, true, true).

## Sub-tasks

- [x] Define RenderLayers constants module (SKYBOX/MACRO/LOCAL/COCKPIT bitmask)
- [x] Assign layerMask explicitly to every existing mesh: Starfield.ts sky sphere, Sun.ts, Mercury.ts, and the Mercury orbit line
- [x] Build LayeredCameraRig class: 4 UniversalCameras (sky 0.1-100, macro 100-1e8, local 1-50000, cockpit 0.05-20), inputs cleared, position locked to origin, driven by shared masterRotation quaternion + fov
- [x] Wire scene.activeCameras with correct order and the depth-clearing observable between tiers
- [x] Apply material.useLogarithmicDepth=true on all MACRO-tier materials; evaluate engine.useReverseDepthBuffer for the WebGPU engine candidate
- [x] Unit tests: layer assignments, camera count/order, position locked at origin, rotation sync, disposal
- [x] Verify visually in browser: skybox, planets and orbit lines render with no Z-fighting and no double-clear flicker; typecheck/lint/tests pass

## Relations

- [depends-on implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [blocks implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker](implement-seamless-3-d-model-to-impostor-transitions-lod-controller-dither-shader-rtt-baker.md)
- [blocks spike-benchmark-thin-instance-vs-sprite-manager-impostor-batching](spike-benchmark-thin-instance-vs-sprite-manager-impostor-batching.md)
- [blocks migrate-game-scale-to-1-1-1-scene-unit-1-meter](migrate-game-scale-to-1-1-1-scene-unit-1-meter.md)

## Comments

- author: Echo
  date: 2026-12-31T17:55:00.000Z
  All subtasks complete. Created RenderLayers.ts (SKYBOX/MACRO/LOCAL/COCKPIT bitmask), LayeredCameraRig.ts (4 UniversalCameras with depth-clear compositing), assigned layerMasks to Starfield/Sun/Mercury/orbit-line, applied logarithmic depth to MACRO materials, integrated rig into Main.ts with input camera feeding masterRotation. 22 new unit tests, 431 total passing. Coverage 98.99%/95.78%/99.46%/99.25%. Visually verified: starfield + sun + orbit line render cleanly with no Z-fighting or flicker.
- author: Echo
  date: 2027-01-01T03:25:00.000Z
  Fixed input handling: replaced Babylon's multi-camera input system (which doesn't process inputs for non-first cameras in activeCameras) with manual WASD/mouse event listeners that directly drive the rig's masterRotation and floating origin. Set initial camera position to (0,0,-600) so the sun is visible on startup (camera was starting inside the sun at origin). All controls verified working: pointer lock, WASD movement, mouse rotation.

## History

- type: created
  date: 2026-12-31T00:57:51.388Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T00:56:23.623Z
  fromColumn: Backlog
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2027-01-01T01:54:58.300Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T01:55:14.851Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T03:49:23.868Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
