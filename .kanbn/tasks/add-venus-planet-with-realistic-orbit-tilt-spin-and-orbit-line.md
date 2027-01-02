---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:09:37.094Z
updated: 2027-01-02T18:55:15.183Z
---

# Add Venus planet with realistic orbit, tilt, spin, and orbit line

Add Venus as the second planet in the solar-system render layer, following the IMercury/Mercury pattern established for Mercury. Uses the existing textures public/textures/2k_venus_surface.jpg and public/textures/2k_venus_atmosphere.jpg.

Requirements: realistic scaled distance (semi-major axis 108,208,000 km), truly elliptical orbit (e = 0.00677) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (3.395°), real axial tilt (177.36° — retrograde), retrograde sidereal rotation at real speed (243.025 days/rotation), orbital period at real speed (224.701 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] Create IVenus interface and Venus class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 108,208,000 km, e = 0.00677) via shared Kepler solver with sun at focus
- [ ] Apply real orbital inclination (3.395°) and retrograde axial tilt (177.36°) with retrograde sidereal spin (243.025 d/rotation)
- [ ] Set orbital period at real speed (224.701 days)
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Venus into Main.ts render loop
- [ ] Add unit tests for orbit geometry, retrograde spin, tilt, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:09:37.094Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:55:15.147Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
