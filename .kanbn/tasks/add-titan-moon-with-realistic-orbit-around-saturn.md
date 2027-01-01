---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:33:05.819Z
---

# Add Titan moon with realistic orbit around Saturn

Add Titan, Saturn's largest moon, orbiting Saturn. No texture exists yet in public/textures/ — source a suitable 2k Titan texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Saturn (semi-major axis 1,221,870 km), near-circular orbit (e = 0.0288) solved via the shared Kepler solver with Saturn at the focus, orbital inclination (0.348° to Saturn's equator), tidally locked rotation (sidereal period 15.945 days), orbital period at real speed (15.945 days), and the Moon parented to Saturn's position node so it follows Saturn around the sun.

## Sub-tasks

- [ ] Source a 2k Titan texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create ITitan interface and Titan class following the Moon pattern
- [ ] Implement elliptical orbit around Saturn (a = 1,221,870 km, e = 0.0288) via shared Kepler solver with Saturn at focus
- [ ] Apply orbital inclination (0.348°) and tidally locked rotation (15.945 d)
- [ ] Parent Titan to Saturn's position node so it follows Saturn around the sun
- [ ] Wire Titan into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-saturn-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-saturn-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:33:05.819Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
