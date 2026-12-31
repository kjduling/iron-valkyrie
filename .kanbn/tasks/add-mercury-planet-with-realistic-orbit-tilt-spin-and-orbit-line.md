---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - medium
created: 2026-12-30T20:56:41.856Z
started: 2026-12-30T20:56:41.856Z
updated: 2026-12-31T06:31:14.904Z
completed: 2026-12-31T06:31:14.904Z
---

# Add Mercury planet with realistic orbit, tilt, spin, and orbit line

Add Mercury as the first planet in the solar-system render layer. Uses the existing texture public/textures/2k_mercury.jpg and the game scale of 1 scene unit = 6000 km (from SUN_CONSTANTS.kmToUnits1).

Requirements: realistic scaled distance (semi-major axis 57,909,050 km ≈ 9651.5 units), truly elliptical orbit (e = 0.20563) solved via Kepler's equation with the sun at the focus, realistic orbital inclination (7.005°), real axial tilt (0.034°), sidereal rotation at real speed (58.646 days/rotation), orbital period at real speed (87.969 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [x] Create IMercury interface and Mercury class following the ISun/Sun pattern
- [x] Implement Kepler orbit solver (elliptical, sun at focus) with real orbital elements
- [x] Apply real axial tilt (0.034°) via tilt pivot node and sidereal spin
- [x] Draw elliptical orbit line with setOrbitLineVisible toggle
- [x] Wire Mercury into Main.ts render loop
- [x] Add unit tests for orbit geometry, spin, tilt, orbit line, and disposal
- [x] Verify tests, typecheck, and lint pass

## Comments

- author: Echo
  date: 2026-12-30T21:26:00.000Z
  Done. Added IMercury + Mercury (src/render/) following the ISun/Sun pattern. Mercury rides its real elliptical orbit (a = 57,909,050 km ≈ 9651.5 units at 6000 km/unit, e = 0.20563) solved with a Newton-Raphson Kepler solver with the sun at the focus, real 7.005° orbital inclination, real 0.034° axial tilt via a TransformNode pivot, sidereal spin (58.646 d/rotation) and orbital period (87.969 d) at real-time speed, plus a closed elliptical orbit line with setOrbitLineVisible() ready for the future toggle UI. Wired into Main.ts render loop. 22 new unit tests; full suite 263/263 passing, tsc --noEmit clean, eslint clean on new files.

## History

- type: created
  date: 2026-12-30T20:56:41.856Z
  column: In Progress
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: progress
  date: 2026-12-30T21:27:50.256Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-30T21:28:05.768Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T06:31:14.904Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
