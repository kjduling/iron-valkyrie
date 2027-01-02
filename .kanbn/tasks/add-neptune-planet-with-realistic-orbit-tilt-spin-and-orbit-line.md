---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:21:08.531Z
updated: 2027-01-02T18:59:46.285Z
---

# Add Neptune planet with realistic orbit, tilt, spin, and orbit line

Add Neptune as the eighth planet in the solar-system render layer, following the IMercury/Mercury pattern. Uses the existing texture public/textures/2k_neptune.jpg.

Requirements: realistic scaled distance (semi-major axis 4,495,064,400 km), truly elliptical orbit (e = 0.01131) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (1.769°), real axial tilt (28.32°), sidereal rotation at real speed (16.11 hours/rotation), orbital period at real speed (60,182 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] INeptune interface and Neptune class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 4,495,064,400 km, e = 0.01131) via shared Kepler solver with sun at focus
- [ ] Apply real orbital inclination (1.769°) and axial tilt (28.32°) with sidereal spin (16.11 h/rotation)
- [ ] Set orbital period at real speed (60,182 days)
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Neptune into Main.ts render loop
- [ ] Add unit tests for orbit geometry, spin, tilt, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:21:08.531Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:59:46.252Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
