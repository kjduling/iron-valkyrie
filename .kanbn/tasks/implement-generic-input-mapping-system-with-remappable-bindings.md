---
assigned: Echo
tags:
  - feature
  - high
progress: 0
created: 2027-01-01T03:47:28.409Z
updated: 2027-01-01T04:44:09.228Z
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

- [ ] Define SemanticAction type and ActionBinding interface
- [ ] Implement InputMapper class with adapter registration and action resolution
- [ ] Implement KeyboardMouseAdapter (WASD/arrows + mouse delta → semantic actions)
- [ ] Implement BindingStore with localStorage persistence and validation
- [ ] Implement default binding presets for keyboard/mouse
- [ ] Implement runtime rebinding flow (capture-next-input)
- [ ] Unit tests: action resolution, adapter isolation, binding persistence, remap validation
- [ ] Verify: no Babylon.js dependency, all tests pass, typecheck/lint clean

## Relations

- [blocks extract-flight-controller-class-from-main-ts-input-handling](extract-flight-controller-class-from-main-ts-input-handling.md)

## History

- type: created
  date: 2027-01-01T03:47:28.409Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
