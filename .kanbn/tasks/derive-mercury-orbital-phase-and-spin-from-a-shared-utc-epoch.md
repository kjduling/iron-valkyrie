---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - medium
created: 2026-12-30T22:36:35.683Z
started: 2026-12-30T22:36:35.683Z
updated: 2026-12-31T06:31:20.426Z
completed: 2026-12-31T06:31:20.426Z
---

# Derive Mercury orbital phase and spin from a shared UTC epoch

Replace hardcoded/per-frame-from-zero angle state with deterministic time-anchored computation. A shared UTC epoch module (J2000.0) exposes epochMs, MS_PER_DAY, deltaDaysBetween(), and wrapAngleTwoPi(). Mercury computes deltaDays = (targetMs - epochMs) / 86_400_000 in float64, feeds ((deltaDays / 87.969) * 2π) % 2π as the mean anomaly into the existing Kepler solver, and sets mesh.rotation.y = ((deltaDays / 58.646) * 2π) % 2π on the local spin axis under the existing tilt pivot. Angles are wrapped to [0, 2π) to avoid float32 precision loss in Babylon. syncMercuryAt(utcMs) re-anchors the scene on load and on server time-resync without resetting tilt, orbit geometry, node hierarchy, materials, or naming. The elliptical orbit path, inclination transform, axial tilt, and orbit line are not modified.

## Sub-tasks

- [x] Create shared CelestialEpoch module (epochMs, MS_PER_DAY, deltaDaysBetween, wrapAngleTwoPi)
- [x] Refactor Mercury to compute mean anomaly and spin from deltaDays, wrapped to [0, 2π)
- [x] Add syncMercuryAt(utcMs) to IMercury and Mercury; constructor anchors at load
- [x] Update and add tests: determinism, re-anchor, pre-epoch wrap, tilt preservation
- [x] Verify tests, typecheck, and lint pass

## Comments

- author: Echo
  date: 2026-12-30T23:45:00.000Z
  Done. New shared module src/render/CelestialEpoch.ts: CELESTIAL_EPOCH_MS (J2000.0 = 2000-01-01T12:00:00Z), MS_PER_DAY = 86_400_000, deltaDaysBetween(epochMs, targetMs) in float64, wrapAngleTwoPi → [0, 2π). Mercury now computes mean anomaly ((deltaDays / 87.969) · 2π) % 2π into the existing Kepler solver and spin ((deltaDays / 58.646) · 2π) % 2π onto the mesh local Y under the untouched tilt pivot — angles re-derived from absolute time every frame, never accumulated. syncMercuryAt(utcMs) on IMercury re-anchors on load and server resync without touching tilt, orbit geometry, hierarchy, materials, or naming; constructor anchors at Date.now() by default. Ellipse, inclination, orbit line, and all names unchanged. 13 new tests (epoch anchoring, determinism, pre-epoch wrap, tilt/hierarchy preservation); full suite 278/278, tsc clean, eslint clean.

## History

- type: created
  date: 2026-12-30T22:36:35.683Z
  column: In Progress
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: progress
  date: 2026-12-30T23:46:17.354Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-30T23:46:35.237Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T06:31:20.426Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
