---
progress: 0
assigned: Echo
tags:
  - feature
  - medium
created: 2027-01-01T16:32:06.574Z
updated: 2027-01-02T18:54:08.607Z
---

# Implement input mapping UI for remappable bindings

Build the user-facing UI layer for the input mapping system. This ticket covers the visual rebinding experience that sits on top of the backend InputMapper/BindingStore infrastructure.

**Scope:**
- Rebinding panel/modal: list all semantic actions with their current bindings
- Capture-next-input flow: click an action, press a new key/button, binding updates
- Conflict detection: warn when two actions share the same binding
- Reset-to-defaults button per action and globally
- Device type indicator (keyboard/mouse, gamepad, XR) per binding
- Integration with BindingStore for persistence (localStorage / Steam Cloud)

**Out of scope (backend, done in the input mapping ticket):**
- InputMapper class, adapters, BindingStore, default presets, semantic action resolution

**Dependencies:** Requires the input mapping system backend to be complete first.

## Sub-tasks

- [ ] Design UI component structure (rebinding panel, action list, conflict warnings)
- [ ] Implement rebinding panel with action list and current binding display
- [ ] Implement capture-next-input flow (click action, press key, update binding)
- [ ] Implement conflict detection and visual warnings
- [ ] Implement reset-to-defaults (per-action and global)
- [ ] Wire UI to BindingStore for persistence
- [ ] Unit tests: conflict detection, reset logic, binding update flow
- [ ] Verify visually: rebind a key, confirm it works in-game, reset to defaults

## Relations

- [depends-on implement-generic-input-mapping-system-with-remappable-bindings](implement-generic-input-mapping-system-with-remappable-bindings.md)

## History

- type: created
  date: 2027-01-01T16:32:06.574Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T18:54:08.568Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
