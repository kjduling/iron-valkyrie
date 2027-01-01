---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T18:32:23.141Z
---

# Add orbital-plane orientation (ascending node and perihelion) for all planets and moons

Extend the real orbital-element orientation work done for Mercury (argument of perihelion ω, inclination i, longitude of ascending node Ω composed as Ry(Ω)·Rx(i)·Ry(ω) in orbitPointToEcliptic) to every other body: Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto, and all moons (Luna, Phobos, Deimos, Io, Europa, Ganymede, Callisto, Titan, Iapetus, Ariel, Umbriel, Titania, Oberon, Triton, Charon).

Each body's orbital plane currently gets inclination magnitude only, with the node line and perihelion direction arbitrary. Add each body's real ω, i, and Ω constants (J2000.0 ecliptic coordinates for planets; equatorial-plane elements for moons, transformed into the scene's ecliptic frame via the parent planet's tilt), compose the rotations in the shared orbit transform, and verify the orbit line inherits the orientation automatically.

Tests follow the Mercury pattern: convention-independent invariants — rotation preserves distance, orbital-plane normal measures the real inclination from the ecliptic normal, and every orbit point stays within the perihelion/aphelion envelope.

## Sub-tasks

- [ ] Add ω, i, Ω constants for all seven remaining planets and Pluto
- [ ] Compose Ry(Ω)·Rx(i)·Ry(ω) rotations in the shared orbit transform for planets
- [ ] Add equatorial-to-ecliptic frame transform for moons using parent planet tilt
- [ ] Add ω, i, Ω constants and orientation for all moons
- [ ] Verify orbit lines inherit orientation for every body
- [ ] Add invariant-based tests per body: distance preservation, plane normal angle, perihelion envelope
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [related-to orient-mercury-s-orbital-plane-with-real-ascending-node-and-perihelion-angles](orient-mercury-s-orbital-plane-with-real-ascending-node-and-perihelion-angles.md)

## History

- type: created
  date: 2027-01-01T18:32:23.141Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
