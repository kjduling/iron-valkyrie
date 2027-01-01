---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:24:44.093Z
---

# Add Earth's Moon with realistic orbit, tilt, and spin

Add Earth's Moon (Luna) orbiting Earth, following the planet pattern established for Mercury. Uses the existing textures public/textures/2k_moon.jpg (and lroc_color_2k.jpg as an alternative).

Requirements: realistic scaled distance from Earth (semi-major axis 384,400 km), truly elliptical orbit (e = 0.0549) solved via the shared Kepler solver with Earth at the focus, orbital inclination (5.145° to the ecliptic), tidally locked rotation (sidereal period 27.322 days — same face toward Earth), orbital period at real speed (27.322 days), and the Moon parented to Earth's position node so it follows Earth around the sun.

## Sub-tasks

- [ ] Create IMoon interface and Moon class following the planet pattern
- [ ] Implement elliptical orbit around Earth (a = 384,400 km, e = 0.0549) via shared Kepler solver with Earth at focus
- [ ] Apply orbital inclination (5.145°) and tidally locked rotation (27.322 d)
- [ ] Parent Moon to Earth's position node so it follows Earth around the sun
- [ ] Wire Moon into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, inclination, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-earth-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-earth-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:24:44.093Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
