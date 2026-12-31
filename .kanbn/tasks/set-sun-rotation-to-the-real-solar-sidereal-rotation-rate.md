---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - medium
created: 2026-12-30T19:56:10.967Z
updated: 2026-12-31T06:31:12.067Z
started: 2026-12-30T19:56:40.631Z
completed: 2026-12-31T06:31:12.067Z
---

# Set sun rotation to the real solar sidereal rotation rate

Kevin wants real-world values throughout the project. The sun in Sun.ts currently spins once every 60 seconds (spinRate = 2π/60). Change it to the real Sun's equatorial sidereal rotation period of 24.47 days (~25 days as commonly rounded), i.e. spinRate = 2π / (24.47 days in seconds).

## Sub-tasks

- [x] Replace 60-second spinRate in Sun.ts with real sidereal period (24.47 days)
- [x] Add named constants for sidereal rotation days and seconds-per-day
- [x] Add a test for the real solar rotation value
- [x] Verify that the existing spin/wrap tests still pass
- [x] Verify that the sun completes one rotation in 24.47 days

## Comments

- author: Echo
  date: 2026-12-30T20:05:43.131Z
  Done. Sun.ts now spins at the real Sun's equatorial sidereal rotation rate: 24.47 days per full rotation (spinRate = 2π / (24.47 × 86400) rad/s), replacing the old 60-second period. Added exported SUN_SIDEREAL_ROTATION_DAYS and SECONDS_PER_DAY constants, plus a new test asserting the sidereal period. Relaxed one brittle exact-equality assertion to toBeCloseTo(…, 12) that only survived by floating-point luck at the old spin rate. Full suite: 241/241 passing; tsc --noEmit clean.

## History

- type: created
  date: 2026-12-30T19:56:10.967Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2026-12-30T19:56:40.631Z
  fromColumn: Backlog
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2026-12-30T20:05:09.123Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-30T20:05:55.188Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T06:31:12.067Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
