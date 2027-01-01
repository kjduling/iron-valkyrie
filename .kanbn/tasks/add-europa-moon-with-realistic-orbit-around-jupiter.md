---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:28:01.353Z
---

# Add Europa moon with realistic orbit around Jupiter

Add Europa, the second Galilean moon, orbiting Jupiter. No texture exists yet in public/textures/ — source a suitable 2k Europa texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Jupiter (semi-major axis 671,034 km), near-circular orbit (e = 0.009) solved via the shared Kepler solver with Jupiter at the focus, orbital inclination (0.466° to Jupiter's equator), tidally locked rotation (sidereal period 3.551 days), orbital period at real speed (3.551 days), and the Moon parented to Jupiter's position node so it follows Jupiter around the sun.

## Sub-tasks

- [ ] Source a 2k Europa texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create IEuropa interface and Europa class following the Moon pattern
- [ ] Implement elliptical orbit around Jupiter (a = 671,034 km, e = 0.009) via shared Kepler solver with Jupiter at focus
- [ ] Apply orbital inclination (0.466°) and tidally locked rotation (3.551 d)
- [ ] Parent Europa to Jupiter's position node so it follows Jupiter around the sun
- [ ] Wire Europa into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:28:01.353Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
