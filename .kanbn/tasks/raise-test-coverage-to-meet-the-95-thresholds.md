---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - high
created: 2026-12-31T06:52:26.439Z
updated: 2026-12-31T15:52:03.650Z
started: 2026-12-31T06:52:38.952Z
completed: 2026-12-31T15:52:03.650Z
---

# Raise test coverage to meet the 95% thresholds

Pre-push hook enforces 95% coverage across lines/functions/branches/statements (vitest v8 provider). The impostor batching spike (0576f75) landed ImpostorBenchmark.ts at 18% coverage and dropped the totals to ~88%, blocking pushes.

Plan: add unit tests for the untested code paths and clean up coverage accounting for type-only contract files that v8 counts as 0%.

## Sub-tasks

- [x] Add unit tests for the ImpostorBenchmark class lifecycle (constructor, setTechnique both branches, update sampling, collectResult, begin/endSampling, resetSampling, dispose)
- [x] Cover ImpostorBatch branches: register() with tint color and sub-pixel sprite culling inside update()
- [x] Cover Mercury guards (update/_applyCelestialTime after dispose, createMercury default anchor)
- [x] Cover SceneFactory pointer-lock rejection path and Starfield pre-create guards
- [x] Handle type-only contract files (EngineCandidate, IMercury, IStarfield, ISun, StarDensity, StarRecord) in coverage accounting
- [x] Verify npm run test:coverage meets all four 95% thresholds
- [x] Verify typecheck and lint still pass

## Comments

- author: Echo
  date: 2026-12-31T07:45:50.195Z
  Done. Coverage lifted from 87.9/85.4/87.8/87.9 (stmts/branches/funcs/lines) to 99.63/98.88/100/100 — all four 95% thresholds pass, pre-push hook exits 0 with 308/308 tests green.
  
  Changes:
  - New tests/render/ImpostorBenchmark.test.ts: 11 tests covering the full harness lifecycle (construction defaults, both techniques, technique switching with batch teardown, update sampling with/without an active batch, collectResult zeroed and sampled paths, resetSampling, begin/endSampling, dispose, and all three viewport-height fallback branches).
  - tests/render/ImpostorBatch.test.ts: 6 new tests — thin-instance per-item tint colors vs white fallback, all-culled update path, update/dispose-after-dispose guards for both batch types, sprite tint cloning, and sub-pixel sprite culling inside update().
  - tests/render/Mercury.test.ts: createMercury() default Date.now() anchor path.
  - tests/render/SceneFactory.test.ts: rejected pointer-lock promise is logged and swallowed.
  - src/render/ImpostorBenchmark.ts: annotated constructor param as `impostorCount: number` — the `as const` constants object had narrowed it to the literal 6000, so the class could not accept any other count (pre-existing API bug surfaced by the new tests).
  
  Notes: remaining uncovered items are three dead defensive guards (Mercury.ts:295, Starfield.ts:231/299 — unreachable because callers already guard) and type-only interface files that carry zero countable statements (their 0% display is cosmetic and does not affect totals). Verified: tsc --noEmit clean, eslint clean, prettier clean.

## History

- type: created
  date: 2026-12-31T06:52:26.439Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T06:52:38.952Z
  fromColumn: Backlog
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2026-12-31T07:43:14.897Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T07:46:04.485Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T15:52:03.650Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
