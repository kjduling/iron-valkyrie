---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T17:40:19.515Z
---

# Add Uranus's major moons (Ariel, Umbriel, Titania, Oberon) with realistic orbits

Add Uranus's four major moons — Ariel, Umbriel, Titania, and Oberon — orbiting Uranus. No textures exist yet in public/textures/ — source suitable 2k textures and add them to ATTRIBUTION.md.

Requirements per moon: realistic scaled distance from Uranus (Ariel 190,900 km e = 0.0012; Umbriel 266,000 km e = 0.0039; Titania 435,910 km e = 0.0011; Oberon 583,520 km e = 0.0014), orbits solved via the shared Kepler solver with Uranus at the focus, orbital inclinations to Uranus's equator (0.041°, 0.120°, 0.340°, 0.058°), tidally locked rotation equal to each orbital period (2.520, 4.144, 8.706, and 13.463 days respectively), and each Moon parented to Uranus's position node so it follows Uranus around the sun.

## Sub-tasks

- [ ] Source 2k textures for Ariel, Umbriel, Titania, and Oberon with ATTRIBUTION.md entries
- [ ] Create moon interfaces and classes following the Moon pattern
- [ ] Implement elliptical orbits around Uranus via shared Kepler solver with Uranus at focus
- [ ] Apply real orbital inclinations and tidally locked rotations
- [ ] Parent all four moons to Uranus's position node
- [ ] Wire moons into Main.ts render loop
- [ ] Add unit tests for orbit geometry, tidal locking, and disposal
- [ ] Verify tests, typecheck, and lint pass

## Relations

- [depends-on add-uranus-planet-with-realistic-orbit-tilt-spin-and-orbit-line](add-uranus-planet-with-realistic-orbit-tilt-spin-and-orbit-line.md)

## History

- type: created
  date: 2027-01-01T17:40:19.515Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
