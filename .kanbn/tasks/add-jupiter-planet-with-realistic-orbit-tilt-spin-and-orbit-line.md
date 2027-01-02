---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T17:14:57.106Z
updated: 2027-01-02T18:57:40.429Z
---

# Add Jupiter planet with realistic orbit, tilt, spin, and orbit line

Add Jupiter as the fifth planet in the solar-system render layer, following the IMercury/Mercury pattern. Uses the existing texture public/textures/2k_jupiter.jpg.

Requirements: realistic scaled distance (semi-major axis 778,570,000 km), truly elliptical orbit (e = 0.04890) solved via the shared Kepler solver with the sun at the focus, realistic orbital inclination (1.303°), real axial tilt (3.13°), sidereal rotation at real speed (9.925 hours/rotation — fastest spinner in the system), orbital period at real speed (4332.59 days), and an orbit line drawn in the scene with a visibility toggle method for a future UI option.

## Sub-tasks

- [ ] Create IJupiter interface and Jupiter class following the IMercury/Mercury pattern
- [ ] Implement elliptical orbit (a = 778,570,000 km, e = 0.04890) via shared Kepler solver with sun at focus
- [ ] Apply real orbital inclination (1.303°) and axial tilt (3.13°) with sidereal spin (9.925 h/rotation)
- [ ] Set orbital period at real speed (4332.59 days)
- [ ] Draw elliptical orbit line with setOrbitLineVisible toggle
- [ ] Wire Jupiter into Main.ts render loop
- [ ] Add unit tests for orbit geometry, spin, tilt, orbit line, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-mercury-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:14:57.106Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:57:40.392Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
