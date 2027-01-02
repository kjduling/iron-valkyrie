---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:19:23.401Z
updated: 2027-01-02T18:59:04.150Z
---

# Add Uranus planet with realistic orbit, tilt, spin, and orbit line

Add Uranus as the seventh planet in the solar-system render layer, following the IMercury/Mercury pattern. Uses the existing texture public/textures/2k_uranus.jpg.

Requirements: realistic scaled distance (semi-major axis 2,872,505,800 km), truly elliptical orbit (e = 0.04638) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (0.773°), real axial tilt (97.77° — rolls on its side), retrograde sidereal rotation at real speed (17.24 hours/rotation), orbital period at real speed (30,688.5 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] Create IUranus interface and Uranus class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 2,872,505,800 km, e = 0.04638) via shared Kepler solver with sun at focus
- [ ] Apply real orbital inclination (0.773°) and extreme axial tilt (97.77°) with retrograde sidereal spin (17.24 h/rotation)
- [ ] Set orbital period at real speed (30,688.5 days)
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Uranus into Main.ts render loop
- [ ] Add unit tests for orbit geometry, spin, tilt, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:19:23.401Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:59:04.117Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
