---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:13:15.064Z
updated: 2027-01-02T18:56:59.164Z
---

# Add Mars planet with realistic orbit, tilt, spin, and orbit line

Add Mars as the fourth planet in the solar-system render layer, following the IMercury/Mercury pattern. Uses the existing texture public/textures/2k_mars.jpg.

Requirements: realistic scaled distance (semi-major axis 227,939,200 km), truly elliptical orbit (e = 0.09340) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (1.850°), real axial tilt (25.19°), sidereal rotation at real speed (24.623 hours/rotation), orbital period at real speed (686.980 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] Create IMars interface and Mars class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 227,939,200 km, e = 0.09340) via shared Kepler solver with sun at focus
- [ ] Apply real orbital inclination (1.850°) and axial tilt (25.19°) with sidereal spin (24.623 h/rotation)
- [ ] Set orbital period at real speed (686.980 days)
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Mars into Main.ts render loop
- [ ] Add unit tests for orbit geometry, spin, tilt, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:13:15.064Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:56:59.131Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
