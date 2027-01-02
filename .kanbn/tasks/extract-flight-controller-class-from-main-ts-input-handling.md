---
progress: 0
assigned: Echo
tags:
  - feature
  - high
created: 2027-01-01T03:50:04.111Z
updated: 2027-01-02T18:52:51.834Z
---

# Extract FlightController class from Main.ts input handling

Extract the inline WASD/mouse/pointer-lock input handling currently in Main.ts into a dedicated FlightController class. This decouples flight controls from the bootstrap entry point and prepares for future controller types (1st person, 3rd person, external follow camera, XR).

**Current state**: Main.ts has ~50 lines of inline event listeners (keydown/keyup/mousemove/pointerlockchange) that directly manipulate cameraRig.masterRotation and call floatingOrigin.moveCamera(). This is untestable and tightly coupled to the scene setup.

**Target design**:
- FlightController class: owns input state, processes semantic actions into movement/rotation deltas
- Constructor takes: InputMapper (for action resolution), FloatingOriginManager, LayeredCameraRig
- Methods: update(dtSeconds) called each frame; dispose() for cleanup
- Queries InputMapper for semantic actions (moveForward, lookYaw, etc.) instead of raw key codes
- Applies movement in local space relative to current orientation (forward/back/strafe)
- Applies rotation via yaw/pitch deltas accumulated from look actions
- Handles pointer lock lifecycle (request on click, track state)

**Future extensibility** (not implementing now, just designing for):
- FirstPersonFlightController extends FlightController — cockpit view, current behavior
- ThirdPersonFlightController extends FlightController — chase camera behind ship
- ExternalFlightController — free camera orbiting the ship independently
- WalkController — FPS-style ground movement when pilot exits cockpit

**Integration**:
- Replace inline listeners in Main.ts with: const flightController = new FlightController(inputMapper, floatingOrigin, cameraRig)
- Render loop calls flightController.update(dt) instead of inline WASD processing
- FlightController registers/unregisters its own event listeners via InputMapper adapters

**Dependencies**: Requires the Input Mapping System ticket to be complete first, since FlightController queries semantic actions rather than raw key codes.

## Sub-tasks

- [ ] Design FlightController class API (constructor, update, dispose, event lifecycle)
- [ ] Implement FlightController with InputMapper integration for semantic action queries
- [ ] Move pointer lock management into FlightController
- [ ] Move WASD/mouse processing from Main.ts into FlightController.update()
- [ ] Replace inline input code in Main.ts with FlightController instantiation
- [ ] Unit tests: movement in local space, rotation accumulation, pointer lock state, disposal
- [ ] Verify visually: WASD + mouse work identically to current behavior; typecheck/lint/tests pass

## Relations

- [depends-on implement-generic-input-mapping-system-with-remappable-bindings](implement-generic-input-mapping-system-with-remappable-bindings.md)
- [blocks implement-third-person-flight-controller-third-person-chase-camera](implement-third-person-flight-controller-third-person-chase-camera.md)

## History

- type: created
  date: 2027-01-01T03:50:04.111Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:52:51.757Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
