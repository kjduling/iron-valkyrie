---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:34:52.263Z
---

# Add Iapetus moon with realistic orbit around Saturn

Add Iapetus, Saturn's distant two-tone moon, orbiting Saturn. No texture exists yet in public/textures/ — source a suitable 2k Iapetus texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Saturn (semi-major axis 3,560,820 km), notably elliptical orbit (e = 0.02860) solved via the shared Kepler solver with Saturn at the focus, orbital inclination (7.573° to Saturn's equator), tidally locked rotation (sidereal period 79.321 days), orbital period at real speed (79.321 days), and the Moon parented to Saturn's position node so it follows Saturn around the sun.

## Sub-tasks

- [ ] Source a 2k Iapetus texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create IIapetus interface and Iapetus class following the Moon pattern
- [ ] Implement elliptical orbit around Saturn (a = 3,560,820 km, e = 0.02860) via shared Kepler solver with Saturn at focus
- [ ] Apply orbital inclination (7.573°) and tidally locked rotation (79.321 d)
- [ ] Parent Iapetus to Saturn's position node so it follows Saturn around the sun
- [ ] Wire Iapetus into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-saturn-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-saturn-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:34:52.263Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
