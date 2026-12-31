---
tags:
  - feature
  - low
progress: 0
created: 2026-12-31T01:05:48.442Z
updated: 2026-12-31T01:12:28.653Z
---

# Implement Saturn's rings with layered distance pipeline

Per design/Notes.md (Saturn section): three-tier ring rendering that transitions by distance to the ring plane. (1) Far/mid range (>50 km, MACRO layer): single flat double-sided annulus mesh with a 2048x1 radial 1D density/color texture mapped radially (u = (distFromCenter - innerRadius)/(outerRadius - innerRadius)) for sharp Cassini/Encke divisions; fragment shader with useLogarithmicDepth, Saturn cylindrical shadow projection, and forward/back-scattering for backlit ice. (2) Transition (5-50 km): fade the flat disc by camera elevation angle and altitude; replace with local dust volume / scrolling noise planes. (3) Close range (<5 km, LOCAL layer): sliding-window spatial hash grid (10 km x 200 m x 10 km box) with deterministic cell seeding, recycling cells behind the camera, sampling the radial density texture so the Cassini Division is naturally boulder-free; nearby 3D ThinInstance rocks catch directional light, distant ones use billboard impostors. Requires adding Saturn itself (with real orbital elements following the Mercury pattern).

## Sub-tasks

- [ ] Add Saturn planet with real orbital elements, tilt, and sidereal spin following the Mercury.ts pattern
- [ ] Build flat annulus ring mesh with radial UV mapping and 1D radial density texture
- [ ] Ring shader: logarithmic depth, Saturn cylindrical shadow projection, backlit forward/back scattering
- [ ] Transition zone: elevation/altitude-based edge-on fade plus local dust volume or scrolling noise planes
- [ ] Sliding-window spatial grid generator with deterministic cell seeding and cell recycling for close-range ThinInstance boulders
- [ ] Unit tests: radial UV mapping, density texture sampling (Cassini Division = zero boulders), grid cell recycling, shadow math, fade thresholds
- [ ] Verify visually: rings render cleanly from far orbit, through the transition, and skimming the ring plane inside; typecheck/lint/tests pass

## Relations

- [depends-on implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [depends-on implement-far-plane-clamping-with-proportional-impostor-scaling](implement-far-plane-clamping-with-proportional-impostor-scaling.md)

## History

- type: created
  date: 2026-12-31T01:05:48.442Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
