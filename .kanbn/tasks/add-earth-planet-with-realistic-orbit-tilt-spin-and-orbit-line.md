---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:11:29.550Z
updated: 2027-01-02T18:55:56.055Z
---

# Add Earth planet with realistic orbit, tilt, spin, and orbit line

Add Earth as the third planet in the solar-system render layer, following the IMercury/Mercury pattern. Uses the existing textures public/textures/2k_earth_daymap.jpg, 2k_earth_nightmap.jpg, 2k_earth_clouds.jpg, 2k_earth_specular_map.tif, and 2k_earth_normal_map.tif.

Requirements: realistic scaled distance (semi-major axis 149,598,023 km), truly elliptical orbit (e = 0.01671) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (0.0° to the ecliptic by definition), real axial tilt (23.44°), sidereal rotation at real speed (23.9345 hours/rotation), orbital period at real speed (365.256 days), a cloud layer, and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] Create IEarth interface and Earth class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 149,598,023 km, e = 0.01671) via shared Kepler solver with sun at focus
- [ ] Apply real axial tilt (23.44°) via tilt pivot node and sidereal spin (23.9345 h/rotation)
- [ ] Set orbital period at real speed (365.256 days)
- [ ] Add cloud layer using 2k_earth_clouds texture
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Earth into Main.ts render loop
- [ ] Add unit tests for orbit geometry, spin, tilt, clouds, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:11:29.550Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:55:55.853Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
