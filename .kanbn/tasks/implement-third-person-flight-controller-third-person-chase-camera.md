---
assigned: Echo
tags:
  - feature
  - medium
progress: 0
created: 2027-01-01T04:44:09.308Z
updated: 2027-01-01T04:44:47.489Z
---

# Implement ThirdPersonFlightController third-person chase camera

Implement a third-person chase camera that follows behind the ship. This is the ThirdPersonFlightController variant named in the FlightController extraction ticket's future-extensibility section.

**Naming note**: the existing design distinguishes two cameras — ThirdPersonFlightController (chase camera locked behind the ship, this ticket) and ExternalFlightController (free camera orbiting the ship independently, a future spectator/debug tool). The "ThirdPerson" prefix is used here because the chase camera inherits from and is driven by the FlightController class.

**Design**:
- ThirdPersonFlightController extends FlightController — inherits input handling (semantic actions via InputMapper) and adds a chase camera boom
- Camera placed behind and above the ship: target = ship position + offset rotated by ship orientation (tunable distance/height)
- Smoothing: frame-rate-independent exponential damping on position and orientation so the camera trails smoothly instead of snapping
- Look-ahead: camera aims slightly along ship velocity for a sense of speed (tunable)
- New toggleChaseCamera semantic action added to the InputMapper action set, with a default binding in the BindingStore preset
- Correct under FloatingOriginManager (camera position kept in double precision)
- dispose() removes listeners and restores the first-person camera

**Out of scope**: collision-aware camera boom, ExternalFlightController free orbit camera.

**Dependencies**: Requires the FlightController extraction ticket, which itself depends on the input mapping system.

## Sub-tasks

- [ ] Add toggleChaseCamera semantic action and default binding to InputMapper
- [ ] Design ThirdPersonFlightController API extending FlightController (offset, damping, look-ahead parameters)
- [ ] Implement chase camera follow with frame-rate-independent smoothing
- [ ] Integrate with FloatingOriginManager and LayeredCameraRig
- [ ] Wire controller toggle into Main.ts render loop (swap between first-person and chase cameras)
- [ ] Unit tests: follow offset in local space, smoothing convergence, toggle behavior, disposal
- [ ] Verify visually: smooth chase camera with no jitter or snapping; typecheck/lint/tests pass

## Relations

- [depends-on extract-flight-controller-class-from-main-ts-input-handling](extract-flight-controller-class-from-main-ts-input-handling.md)

## History

- type: created
  date: 2027-01-01T04:44:09.308Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
