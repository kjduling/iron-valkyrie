---
progress: 1
completeSubTasks: true
assigned: Echo
tags:
  - feature
  - high
created: 2027-01-01T03:47:28.409Z
updated: 2027-01-01T19:09:49.935Z
started: 2027-01-01T16:37:16.447Z
completed: 2027-01-01T19:09:49.935Z
---

# Implement generic input mapping system with remappable bindings

Create a generic input mapping layer that abstracts physical device inputs into semantic actions, supporting multiple controller types and full key remapping.

**Semantic Actions** (device-agnostic intents):
- moveForward, moveBackward, moveLeft, moveRight
- moveUp, moveDown
- lookYaw, lookPitch
- boost, brake
- interact, toggleCockpit, pause

**Device Adapters** (each translates raw device events into semantic actions):
- KeyboardMouseAdapter — WASD/arrows + mouse delta (current behavior)
- GamepadAdapter — left stick move, right stick look, triggers boost/brake (future)
- XRControllerAdapter — motion controller thumbsticks + buttons (future)
- TouchAdapter — virtual joystick + swipe look (future)

**Remapping System**:
- ActionBinding interface: { action: string, device: string, input: string }
- BindingStore: load/save/validate bindings from localStorage or Steam Cloud
- Default binding presets per device type
- Runtime rebinding: capture-next-input flow for reassigning any action

**Architecture**:
- InputMapper class: registers adapters, resolves semantic actions to boolean/float values
- Each frame, controllers query InputMapper.isActionActive('moveForward') instead of checking raw keys
- Adapters are pluggable; adding a new device type requires only a new adapter class
- No Babylon.js dependency — pure TypeScript, testable in isolation

This is the foundation that FlightController, cockpit interactions, and future XR controls will all build on.

## Sub-tasks

- [x] Define SemanticAction type and ActionBinding interface
- [x] Implement InputMapper class with adapter registration and action resolution
- [x] Implement KeyboardMouseAdapter (WASD/arrows + mouse delta → semantic actions)
- [x] Implement BindingStore with localStorage persistence and validation
- [x] Implement default binding presets for keyboard/mouse
- [x] Implement runtime rebinding flow (capture-next-input)
- [x] Unit tests: action resolution, adapter isolation, binding persistence, remap validation
- [x] Verify: no Babylon.js dependency, all tests pass, typecheck/lint clean

## Relations

- [blocks extract-flight-controller-class-from-main-ts-input-handling](extract-flight-controller-class-from-main-ts-input-handling.md)
- [blocks implement-input-mapping-ui-for-remappable-bindings](implement-input-mapping-ui-for-remappable-bindings.md)

## History

- type: created
  date: 2027-01-01T03:47:28.409Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T16:30:58.149Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T16:37:16.447Z
  fromColumn: Todo
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2027-01-01T17:28:07.435Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T17:28:21.501Z
  fromColumn: In Progress
  toColumn: In Review
  author: Kevin J. Duling
- type: moved
  date: 2027-01-01T19:09:49.935Z
  fromColumn: In Review
  toColumn: Done
  author: Kevin J. Duling
