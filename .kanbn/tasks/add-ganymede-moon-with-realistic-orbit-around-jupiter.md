---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:29:42.712Z
---

# Add Ganymede moon with realistic orbit around Jupiter

Add Ganymede, the largest moon in the solar system, orbiting Jupiter. No texture exists yet in public/textures/ — source a suitable 2k Ganymede texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Jupiter (semi-major axis 1,070,412 km), near-circular orbit (e = 0.0013) solved via the shared Kepler solver with Jupiter at the focus, orbital inclination (0.177° to Jupiter's equator), tidally locked rotation (sidereal period 7.155 days), orbital period at real speed (7.155 days), and the Moon parented to Jupiter's position node so it follows Jupiter around the sun.

## Sub-tasks

- [ ] Source a 2k Ganymede texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create IGanymede interface and Ganymede class following the Moon pattern
- [ ] Implement elliptical orbit around Jupiter (a = 1,070,412 km, e = 0.0013) via shared Kepler solver with Jupiter at focus
- [ ] Apply orbital inclination (0.177°) and tidally locked rotation (7.155 d)
- [ ] Parent Ganymede to Jupiter's position node so it follows Jupiter around the sun
- [ ] Wire Ganymede into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:29:42.712Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
