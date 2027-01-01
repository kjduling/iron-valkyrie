---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:31:25.218Z
---

# Add Callisto moon with realistic orbit around Jupiter

Add Callisto, the outermost Galilean moon, orbiting Jupiter. No texture exists yet in public/textures/ — source a suitable 2k Callisto texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Jupiter (semi-major axis 1,882,709 km), near-circular orbit (e = 0.0074) solved via the shared Kepler solver with Jupiter at the focus, orbital inclination (0.192° to Jupiter's equator), tidally locked rotation (sidereal period 16.689 days), orbital period at real speed (16.689 days), and the Moon parented to Jupiter's position node so it follows Jupiter around the sun.

## Sub-tasks

- [ ] Source a 2k Callisto texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create ICallisto interface and Callisto class following the Moon pattern
- [ ] Implement elliptical orbit around Jupiter (a = 1,882,709 km, e = 0.0074) via shared Kepler solver with Jupiter at focus
- [ ] Apply orbital inclination (0.192°) and tidally locked rotation (16.689 d)
- [ ] Parent Callisto to Jupiter's position node so it follows Jupiter around the sun
- [ ] Wire Callisto into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:31:25.218Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
