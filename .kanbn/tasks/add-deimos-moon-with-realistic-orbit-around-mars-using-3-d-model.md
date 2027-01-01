---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T18:23:49.656Z
---

# Add Deimos moon with realistic orbit around Mars using 3D model

Add Deimos, Mars's outer moon, orbiting Mars. Uses the existing 3D model public/models/moons/24879_Deimos_1_1000.glb — no texture needed.

Requirements: realistic scaled distance from Mars (semi-major axis 23,463 km), near-circular orbit (e = 0.0002) solved via the shared Kepler solver with Mars at the focus, orbital inclination (1.79° to Mars's equator), tidally locked rotation (sidereal period 30.312 hours), orbital period at real speed (30.312 hours), and the Moon parented to Mars's position node so it follows Mars around the sun.

## Sub-tasks

- [ ] Create IDeimos interface and Deimos class loading the 24879_Deimos_1_1000.glb model
- [ ] Implement elliptical orbit around Mars (a = 23,463 km, e = 0.0002) via shared Kepler solver with Mars at focus
- [ ] Apply orbital inclination (1.79°) and tidally locked rotation (30.312 h)
- [ ] Parent Deimos to Mars's position node so it follows Mars around the sun
- [ ] Wire Deimos into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-mars-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mars-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T18:23:49.656Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
