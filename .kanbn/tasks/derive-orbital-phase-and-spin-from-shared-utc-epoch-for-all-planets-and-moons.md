---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T18:34:46.656Z
---

# Derive orbital phase and spin from shared UTC epoch for all planets and moons

Extend the deterministic time-anchored computation done for Mercury (shared CelestialEpoch module: epochMs, MS_PER_DAY, deltaDaysBetween, wrapAngleTwoPi) to every other body: Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto, and all moons (Luna, Phobos, Deimos, Io, Europa, Ganymede, Callisto, Titan, Iapetus, Ariel, Umbriel, Titania, Oberon, Triton, Charon).

Each body computes deltaDays = (targetMs - epochMs) / 86,400,000 in float64, feeds ((deltaDays / period) * 2π) % 2π as the mean anomaly into the shared Kepler solver, and sets mesh rotation from ((deltaDays / rotationPeriod) * 2π) % 2π on the local spin axis under the existing tilt pivot. Angles are wrapped to [0, 2π) to avoid float32 precision loss in Babylon.

Each body gains a sync<Body>At(utcMs) method to re-anchor the scene on load and on server time-resync without resetting tilt, orbit geometry, node hierarchy, materials, or naming. The elliptical orbit path, inclination transform, axial tilt, and orbit line are not modified.

## Sub-tasks

- [ ] Refactor all planets to compute mean anomaly and spin from deltaDays via CelestialEpoch, wrapped to [0, 2π)
- [ ] Add sync<Planet>At(utcMs) to each planet interface and class; constructor anchors at load
- [ ] Refactor all moons to compute orbital phase and rotation from deltaDays
- [ ] Add sync<Moon>At(utcMs) to each moon interface and class
- [ ] Add tests per body: determinism, re-anchor, pre-epoch wrap, tilt/hierarchy preservation
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to derive-mercury-orbital-phase-and-spin-from-a-shared-utc-epoch](derive-mercury-orbital-phase-and-spin-from-a-shared-utc-epoch.md)

## History

- type: created
  date: 2027-01-01T18:34:46.656Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
