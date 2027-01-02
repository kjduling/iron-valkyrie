---
progress: 0
tags:
  - feature
  - medium
created: 2027-01-02T02:57:54.503Z
updated: 2027-01-02T19:12:09.801Z
---

# Add debug console commands (setPlayerPosition and friends)

Provide an in-page console command surface for debugging and visual verification, built on the __IRON_VALKYRIE__ debug handle exposed by the GreasedLine orbit-line work (gated behind isDebugEnabled: the ?debug URL parameter or a VITE_DEBUG build). The first command is setPlayerPosition(x, y, z), which teleports the floating-origin camera through FloatingOriginManager.setCameraPosition so entity visual transforms snap on the next sync. Additional commands (aim/look-at a body, time control, entity inspection, orbit-line toggling) should follow the same registry pattern. Keep the command core DOM-free so it can be unit-tested; isolate the page wiring as glue, matching the project convention.

## Sub-tasks

- [ ] Design a command registry on the __IRON_VALKYRIE__ debug handle (name to handler with typed arguments, error reporting, help listing), gated behind isDebugEnabled
- [ ] Implement setPlayerPosition(x, y, z): teleport via FloatingOriginManager.setCameraPosition and confirm entity visual transforms snap on the next sync
- [ ] Implement aim/lookAt(x, y, z) and goto <bodyName> commands for framing visual tests
- [ ] Implement inspection commands: getCameraPosition, listEntities, toggleOrbitLine
- [ ] Add unit tests for command parsing/dispatch and unknown-command handling (DOM-free core)
- [ ] Verify in browser: teleport near Mercury via the console and confirm the proximity fade state changes
- [ ] Document the command list in design/Notes.md or a README dev section

## Relations

- [depends-on replace-orbit-lines-with-anti-aliased-greased-line-rendering](replace-orbit-lines-with-anti-aliased-greased-line-rendering.md)

## History

- type: created
  date: 2027-01-02T02:57:54.503Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2027-01-02T19:12:09.764Z
  fromColumn: Backlog
  toColumn: Todo
  author: Kevin J. Duling
