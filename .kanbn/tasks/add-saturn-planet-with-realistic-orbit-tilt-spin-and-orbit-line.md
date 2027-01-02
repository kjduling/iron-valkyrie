---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:17:32.742Z
updated: 2027-01-02T18:58:22.326Z
---

# Add Saturn planet with realistic orbit, tilt, spin, and orbit line

Add Saturn as the sixth planet in the solar-system render layer, following the IMercury/Mercury pattern. Uses the existing textures public/textures/2k_saturn.jpg and 2k_saturn_ring_alpha.png (ring rendering may be extended by the existing Saturn rings ticket).

Requirements: realistic scaled distance (semi-major axis 1,433,529,400 km), truly elliptical orbit (e = 0.05650) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (2.485°), real axial tilt (26.73°), sidereal rotation at real speed (10.656 hours/rotation), orbital period at real speed (10,759.22 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] Create ISaturn interface and Saturn class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 1,433,529,400 km, e = 0.05650) via shared Kepler solver with sun at focus
- [ ] Apply real orbital inclination (2.485°) and axial tilt (26.73°) with sidereal spin (10.656 h/rotation)
- [ ] Set orbital period at real speed (10,759.22 days)
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Saturn into Main.ts render loop
- [ ] Add unit tests for orbit geometry, spin, tilt, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:17:32.742Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:58:22.292Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
