---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - high
created: 2026-12-31T21:59:39.767Z
started: 2026-12-31T21:59:39.767Z
updated: 2026-12-31T23:40:46.753Z
completed: 2026-12-31T23:40:46.753Z
---

# Cover 1:1-scale spike files to restore 95% coverage thresholds

The 1:1-scale spike (camera-anchored rendering, DoubleVector3, MercuryOrbit1to1, DepthPrecision, DepthStrategy, ParticleSystemUtils, FloatingOriginManager wiring) landed with ~79% global coverage vs the 95% pre-push gate, blocking pushes. Add unit tests for the uncovered spike code paths and fix the latent require() calls inside ESM modules that vitest cannot execute.

## Sub-tasks

- [x] Fix require() calls for Color3 in CameraAnchoredScene.ts and DepthStrategy.ts (breaks under ESM/vitest)
- [x] Add tests for DepthPrecision console-analysis functions (compareDepthPrecision, testZFightingRisk, recommendCameraSettings)
- [x] Add tests for DepthStrategy (configureReverseDepthBuffer both branches, configureLogarithmicDepth, createLayeredCameraRig, compareDepthStrategies, createDepthPrecisionTestScene, runDepthPrecisionTest)
- [x] Add tests for CameraAnchoredScene/CameraAnchoredEntity lifecycle and factory
- [x] Add tests for ParticleSystemUtils (local-space config, manual-shift warning branch, shiftParticlePositions placeholder)
- [x] Add tests for MercuryOrbit1to1 console functions (analyzePrecision, prototypeMercuryOrbit, testPrecisionLoss) and DoubleVector3 toVector3/doubleVector3 factory
- [x] Extend FloatingOriginManager tests: observable-driven update() and beyond-safe-range sync warning
- [x] Add Sun/Mercury ISpatialEntity getter tests (id, visualNode, radius, isCelestial)
- [x] Verify npm run test:coverage meets all four 95% thresholds
- [x] Verify tsc --noEmit and eslint --quiet still pass

## Comments

- author: Echo
  date: 2026-12-31T23:38:42.908Z
  Done. Coverage lifted from 79.43/87.73/79.88/78.82 (stmts/branches/funcs/lines) to 98.94/95.7/99.44/99.22 — all four 95% thresholds pass with 412/412 tests green. tsc --noEmit and eslint --quiet both exit 0.
  
  Also fixed along the way (unblocked the commit/push):
  - src/Main.ts: hoisted the inline import('./render/ISpatialEntity.js').ISpatialEntity annotations to a proper import type (consistent-type-imports).
  - src/render/CameraAnchoredScene.ts + src/render/DepthStrategy.ts: replaced require('@babylonjs/core/Maths/math.color').Color3 calls with a top-level Color3 import — require() is undefined in these ESM modules and would crash under vitest.
  
  New tests: tests/render/CameraAnchoredScene.test.ts (7), tests/render/ParticleSystemUtils.test.ts (3), tests/render/MercuryOrbit1to1.test.ts (3). Extended: DepthPrecision (+3 console-report tests), DepthStrategy (+7: reverse-depth both branches, log depth flag, layered rig, test scene, render loop), DoubleVector3 (+2: toVector3, factory), FloatingOriginManager (+3: observable-driven update, dispose removes observer, beyond-safe-range warning), Sun/Mercury (+1 each: ISpatialEntity getters).
  
  Gotchas worth remembering:
  - vitest mockRestore() clears mock.calls — snapshot call history BEFORE restoring.
  - Babylon 9 masks Material.useLogarithmicDepth to false on engines without fragment-depth support (NullEngine), so that assertion uses a plain material stand-in to verify our function's contract.
  - Remaining uncovered lines are the direct-execution guards (import.meta.url checks), unreachable under vitest by design.
- author: Echo
  date: 2027-01-01T00:15:55.492Z
  Follow-up (Kevin requested): eliminated all 14 no-explicit-any warnings — eslint now runs fully clean (0 errors, 0 warnings) across src and tests. Changes: CameraAnchoredScene engine params typed as AbstractEngine; DepthStrategy.configureReverseDepthBuffer uses a ReverseDepthCapableEngine intersection type instead of `as any`; DepthStrategy.test camera stubs cast via Parameters<typeof configureCameraForTier>[0]; Logger.test dropped 8 unneeded casts (methods accept unknown) and typed the circular-reference fixture. Full suite still 412/412 green, tsc clean.

## History

- type: created
  date: 2026-12-31T21:59:39.767Z
  column: In Progress
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T23:37:03.534Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T23:39:02.786Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T23:40:46.753Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
