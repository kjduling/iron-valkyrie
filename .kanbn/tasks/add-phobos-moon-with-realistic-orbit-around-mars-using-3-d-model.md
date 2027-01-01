---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T18:21:43.738Z
---

# Add Phobos moon with realistic orbit around Mars using 3D model

Add Phobos, Mars's inner moon, orbiting Mars. Uses the existing 3D model public/models/moons/24878_Phobos_1_1000.glb — no texture needed.

Requirements: realistic scaled distance from Mars (semi-major axis 9,376 km), notably elliptical orbit (e = 0.0151) solved via the shared Kepler solver with Mars at the focus, orbital inclination (1.08° to Mars's equator), non-synchronous rotation (sidereal period 7.653 hours — Phobos orbits Mars 2.7 times per Mars day), orbital period at real speed (7.653 hours), and the Moon parented to Mars's position node so it follows Mars around the sun.

## Sub-tasks

- [ ] Create IPhobos interface and Phobos class loading the 24878_Phobos_1_1000.glb model
- [ ] Implement elliptical orbit around Mars (a = 9,376 km, e = 0.0151) via shared Kepler solver with Mars at focus
- [ ] Apply orbital inclination (1.08°) and non-synchronous rotation (7.653 h)
- [ ] Parent Phobos to Mars's position node so it follows Mars around the sun
- [ ] Wire Phobos into Main.ts render loop
- [ ] Add unit tests for orbit geometry, rotation, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-mars-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mars-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T18:21:43.738Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
