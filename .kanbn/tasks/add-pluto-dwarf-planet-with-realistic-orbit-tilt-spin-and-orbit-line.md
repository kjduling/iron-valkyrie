---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:23:07.159Z
updated: 2027-01-02T19:00:29.392Z
---

# Add Pluto dwarf planet with realistic orbit, tilt, spin, and orbit line

Add Pluto as a dwarf planet in the solar-system render layer, following the IMercury/Mercury pattern. No texture exists yet in public/textures/ — source a suitable 2k Pluto texture (e.g. from the Solar System Scope texture set) and add it to ATTRIBUTION.md.

Requirements: realistic scaled distance (semi-major axis 5,906,376,200 km), truly elliptical orbit (e = 0.24880 — notably eccentric) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (17.16° to the ecliptic), real axial tilt (122.53° — retrograde), retrograde sidereal rotation at real speed (6.387 days/rotation), orbital period at real speed (90,560 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] Source a 2k Pluto texture and add it to public/textures/ with ATTRIBUTION.md entry
- [ ] Create IPluto interface and Pluto class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 5,906,376,200 km, e = 0.24880) via shared Kepler solver with sun at focus
- [ ] Apply real orbital inclination (17.16°) and retrograde axial tilt (122.53°) with retrograde sidereal spin (6.387 d/rotation)
- [ ] Set orbital period at real speed (90,560 days)
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Pluto into Main.ts render loop
- [ ] Add unit tests for orbit geometry, spin, tilt, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:23:07.159Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T19:00:29.360Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
