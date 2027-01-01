---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:36:39.279Z
---

# Add Triton moon with realistic orbit around Neptune

Add Triton, Neptune's largest moon, orbiting Neptune. No texture exists yet in public/textures/ — source a suitable 2k Triton texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Neptune (semi-major axis 354,759 km), near-circular orbit (e = 0.000016) solved via the shared Kepler solver with Neptune at the focus, retrograde orbit (inclination 156.865° to Neptune's equator — the only large captured retrograde moon), tidally locked rotation (sidereal period 5.877 days, retrograde), orbital period at real speed (5.877 days retrograde), and the Moon parented to Neptune's position node so it follows Neptune around the sun.

## Sub-tasks

- [ ] Source a 2k Triton texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create ITriton interface and Triton class following the Moon pattern
- [ ] Implement retrograde elliptical orbit around Neptune (a = 354,759 km, e ≈ 0) via shared Kepler solver with Neptune at focus
- [ ] Apply retrograde orbital inclination (156.865°) and tidally locked rotation (5.877 d retrograde)
- [ ] Parent Triton to Neptune's position node so it follows Neptune around the sun
- [ ] Wire Triton into Main.ts render loop
- [ ] Add unit tests for orbit geometry, retrograde motion, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-neptune-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-neptune-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:36:39.279Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
