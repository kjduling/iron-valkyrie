# Iron Valkyrie — Agent Instructions

Space flight sim: BabylonJS 9 + TypeScript + Vite, with an Electron shell
(`electron/`) and Steam integration. This file is the always-on policy; the
step-by-step visual testing procedure lives in the `visual-game-test` skill
(`.claude/skills/visual-game-test/SKILL.md`).

## Platform matrix

| Platform | Can do |
| -------- | ------ |
| macOS (primary dev machine) | Full dev, run, and test — browser and Electron (`npm run app:start`) |
| Windows | Can execute and test the game |
| Linux | **Build only** — no GPU hardware available, so the game cannot be run or visually verified there |

Never claim a Linux build was "tested" — it was compiled, nothing more.

## Dev server

- `npm run dev` serves the game at **https://localhost:5173/** (HTTPS via
  `vite-plugin-mkcert`; WebXR and pointer-lock need a secure context).
- The cert is locally trusted by mkcert, but a self-signed cert may still
  trigger a browser warning — accept it once.
- Vite enforces a single dev process per project (`vite:command-lock`). If
  startup fails with a lock error, an existing server is already running —
  reuse it instead of passing `--bypass-lock`.
- Electron dev (`npm run app:dev`) uses plain HTTP on the same port; the
  mkcert plugin stands down when `ELECTRON_DEV=1`.

## Visual verification duty

Visual verification is part of the definition of done for any change that
affects rendering, scenes, HUD, or input feel.

- **If this session has browser tools** (e.g., `openBrowserPage`,
  `navigatePage`, `screenshotPage`, `readPage`, `typeInPage`, `clickElement`):
  start the dev server, open the game, and verify the change yourself —
  screenshot and interact before reporting done. Follow the
  `visual-game-test` skill for the procedure.
- **If this session has no browser capability** (Copilot CLI, Cline, etc.):
  do not guess. Run the unit tests, then explicitly tell Kevin what needs
  visual confirmation and give him the URL (https://localhost:5173/) plus
  what to look for.

## Verification gates

Run after any code change, before reporting done (mirrors Husky hooks and CI):

1. `npm run lint` — zero errors
2. `npm run typecheck` — zero errors
3. `npm run test:coverage` — full suite passes and meets the 95% thresholds
   configured in `vitest.config.ts`

A change is not done until tests prove it and the gates pass. See
`design/coding_standards.md` for the full conventions (one class per file,
JSDoc on every export, DOM-free sim layer).

## Steam smoke test

`npm run steam:smoke` exercises the Steamworks integration path. Run it when
changes touch `src/net/` or `electron/steam/`.