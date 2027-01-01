---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:38:21.767Z
---

# Add Charon moon with realistic orbit around Pluto

Add Charon, Pluto's largest moon, orbiting Pluto. No texture exists yet in public/textures/ — source a suitable 2k Charon texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Pluto (semi-major axis 19,591 km), near-circular orbit (e = 0.0022) solved via the shared Kepler solver with Pluto at the focus, orbital inclination to Pluto's equator, mutually tidally locked rotation (sidereal period 6.387 days — both bodies show the same face to each other), orbital period at real speed (6.387 days), and the Moon parented to Pluto's position node so it follows Pluto around the sun.

## Sub-tasks

- [ ] Source a 2k Charon texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create ICharon interface and Charon class following the Moon pattern
- [ ] Implement elliptical orbit around Pluto (a = 19,591 km, e = 0.0022) via shared Kepler solver with Pluto at focus
- [ ] Apply mutual tidal locking (6.387 d) for both Pluto and Charon
- [ ] Parent Charon to Pluto's position node so it follows Pluto around the sun
- [ ] Wire Charon into Main.ts render loop
- [ ] Add unit tests for orbit geometry, mutual tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-pluto-dwarf-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-pluto-dwarf-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:38:21.767Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
