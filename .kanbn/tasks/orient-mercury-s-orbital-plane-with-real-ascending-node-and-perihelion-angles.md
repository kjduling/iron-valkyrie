---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - medium
created: 2026-12-30T21:55:24.691Z
started: 2026-12-30T21:55:24.691Z
updated: 2026-12-31T06:31:17.564Z
completed: 2026-12-31T06:31:17.564Z
---

# Orient Mercury's orbital plane with real ascending node and perihelion angles

Mercury's orbital inclination (7.005°) was correct in magnitude but the plane's orientation in space was arbitrary: the line of nodes sat on the X axis and perihelion pointed at +X. Upgrade orbitPointToEcliptic to compose the real orbital-element rotations: argument of perihelion ω = 29.124° (in-plane), inclination i = 7.005° (about the node line), longitude of the ascending node Ω = 48.331° (about Y). The orbit line inherits the orientation automatically since it samples the same function. Tests updated to invariant-based checks: orbital-plane normal angle equals 7.005°, perihelion/aphelion distance envelope, length preservation.

## Sub-tasks

- [x] Add argument-of-perihelion (29.124°) and longitude-of-ascending-node (48.331°) constants
- [x] Compose Ry(Ω)·Rx(i)·Ry(ω) rotations in orbitPointToEcliptic
- [x] Update tests: plane normal angle, perihelion envelope, closure
- [x] Verify tests, typecheck, and lint pass

## Comments

- author: Echo
  date: 2026-12-30T22:11:00.000Z
  Done. orbitPointToEcliptic now composes the real orbital-element rotations Ry(Ω)·Rx(i)·Ry(ω): argument of perihelion ω = 29.124° in-plane, inclination i = 7.005° about the node line, longitude of ascending node Ω = 48.331° about Y. The orbit line inherits the orientation automatically. Tests replaced axis-specific assertions with convention-independent invariants: rotation preserves distance, orbital-plane normal measures exactly 7.005° from the ecliptic normal, and every orbit-line point stays within the perihelion/aphelion envelope. Full suite 265/265, tsc clean, eslint clean. Note: the scene's y=0 plane is the ecliptic; the sun mesh is not yet tilted 7.25° relative to it — revisit when the sun gets its real axial tilt.

## History

- type: created
  date: 2026-12-30T21:55:24.691Z
  column: In Progress
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: progress
  date: 2026-12-30T22:12:06.511Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-30T22:12:23.986Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2026-12-31T06:31:17.564Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
