---
tags:
  - feature
  - high
progress: 0
created: 2026-12-31T01:05:48.466Z
updated: 2026-12-31T01:12:28.705Z
---

# Migrate game scale to 1:1 (1 scene unit = 1 meter)

Kevin's dream ticket: bump Iron Valkyrie to Elite: Dangerous-style 1:1 scale where 1 scene unit = 1 meter, enabled by the floating origin, layered camera rig, and far-plane clamping infrastructure. Replaces the current 1 unit = 6000 km scale (SUN_CONSTANTS.kmToUnits1 in src/render/Sun.ts, MERCURY_CONSTANTS.kmToUnits in src/render/Mercury.ts). Sun radius becomes 6.9634e8 m, Mercury's semi-major axis 5.79e10 m, 1 AU 1.496e11 m. All entity positions move to float64 simulation space with camera-relative float32 presentation. Gated by the feasibility spike results - tier thresholds and any surprises there feed directly into this migration.

## Sub-tasks

- [ ] Replace kmToUnits scale constants with a centralized 1:1 meter scale module (metersToUnits = 1)
- [ ] Convert Sun, Mercury, and all derived *_UNITS constants to true meters; update Starfield distance handling for galactic-scale float64 positions
- [ ] Update Kepler orbit math inputs to meter units; verify orbit geometry against real ephemeris values
- [ ] Tune tier thresholds (MINZ/MAXZ per camera, MACRO_CLAMP_DISTANCE, layer handover distance) per the spike findings document
- [ ] Update camera default minZ/maxZ and near-clip behavior for meter scale; keep minZ as large as cockpit geometry allows
- [ ] Update all existing unit tests to the new scale; add regression test asserting Mercury semi-major axis equals 5.7909050e10 meters
- [ ] Verify: fly Mercury's full orbit with no jitter or Z-fighting; planet and orbit line render cleanly; typecheck/lint/full test suite pass
- [ ] Update design docs (design/Notes.md scale references) to reflect the new 1:1 scale

## Relations

- [depends-on spike-validate-1-1-scale-1-unit-1-meter-feasibility-in-babylon-js](spike-validate-1-1-scale-1-unit-1-meter-feasibility-in-babylon-js.md)
- [depends-on implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [depends-on implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask](implement-layered-camera-rig-frustum-tier-stacking-with-layer-mask.md)
- [depends-on implement-far-plane-clamping-with-proportional-impostor-scaling](implement-far-plane-clamping-with-proportional-impostor-scaling.md)

## History

- type: created
  date: 2026-12-31T01:05:48.466Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
