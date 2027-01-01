---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:26:23.205Z
---

# Add Io moon with realistic orbit around Jupiter

Add Io, the innermost Galilean moon, orbiting Jupiter. No texture exists yet in public/textures/ — source a suitable 2k Io texture and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance from Jupiter (semi-major axis 421,700 km), near-circular orbit (e = 0.0041) solved via the shared Kepler solver with Jupiter at the focus, orbital inclination (0.036° to Jupiter's equator), tidally locked rotation (sidereal period 1.769 days), orbital period at real speed (1.769 days), and the Moon parented to Jupiter's position node so it follows Jupiter around the sun.

## Sub-tasks

- [ ] Source a 2k Io texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create IIo interface and Io class following the Moon pattern
- [ ] Implement elliptical orbit around Jupiter (a = 421,700 km, e = 0.0041) via shared Kepler solver with Jupiter at focus
- [ ] Apply orbital inclination (0.036°) and tidally locked rotation (1.769 d)
- [ ] Parent Io to Jupiter's position node so it follows Jupiter around the sun
- [ ] Wire Io into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-jupiter-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:26:23.205Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
