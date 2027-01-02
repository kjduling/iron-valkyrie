---
progress: 1
assigned: Echo
started: 2027-01-01T19:20:00.000Z
tags:
  - feature
  - medium
created: 2026-12-31T01:01:41.861Z
updated: 2027-01-02T18:13:20.438Z
completed: 2027-01-02T18:13:20.438Z
---

# Replace orbit lines with anti-aliased GreasedLine rendering

Per design/Notes.md (Orbit Lines Part 1): replace the current Mercury orbit line (MeshBuilder-style 1px GL_LINES) with Babylon GreasedLine (CreateGreasedLine) for camera-facing ribbon geometry with screen-space width and glow. Generate orbital ellipse points relative to the parent body's center (orbit-local space, compact vertices) from the same Kepler orbital elements already in src/render/Mercury.ts, anchor the line's TransformNode to the parent body, and position it each frame via FloatingOriginManager. Set sizeAttenuation=false for crisp constant pixel width, logarithmic depth, unlit additive blending, and Elite-style proximity fading (fade between 15x and 4x body radius) so the line never slices across the planet on approach.

## Sub-tasks

- [x] Create OrbitLineRenderer with createOrbitLine (kepler elements to 3D ecliptic points, incl. ascending node + argument of periapsis)
- [x] CreateGreasedLine config: sizeAttenuation semantics corrected (true = constant screen-pixel width; the flag is inverted vs its name), width 2.5px, MACRO layer, useLogarithmicDepth=true, disableLighting, additive alpha blending
- [x] Anchor orbit line TransformNode to parent body position via FloatingOriginManager each frame
- [x] Implement updateOrbitVisibility proximity fade (fadeStart=15x radius, fadeEnd=4x radius, disable under 0.01 alpha)
- [x] Swap the existing Mercury orbit line to the new renderer, keep setOrbitLineVisible toggle working
- [x] Unit tests: ellipse geometry matches Kepler solver output, layer assignment, fade math at boundaries, disposal
- [x] Verify visually: crisp non-aliased orbit line at all zoom levels, no line-through-planet artifact on approach; typecheck/lint/tests pass

## Relations

- [depends-on implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager](implement-64-bit-floating-origin-system-double-vector3-floating-origin-manager.md)
- [blocks add-debug-console-commands-set-player-position-and-friends](add-debug-console-commands-set-player-position-and-friends.md)

## History

- type: created
  date: 2026-12-31T01:01:41.861Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T16:30:58.245Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T19:34:04.886Z
  fromColumn: Todo
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2027-01-02T17:24:10.276Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T17:24:24.560Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:13:20.438Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
