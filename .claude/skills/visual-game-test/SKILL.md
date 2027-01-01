---
name: visual-game-test
description: Visually verify Iron Valkyrie changes in a browser. Use when a change affects rendering, scenes, HUD, or input feel and the session has browser tools available.
---

# Visual Game Test — Iron Valkyrie

Verify a BabylonJS change by actually looking at the running game. Use when a
change touches `src/render/`, `src/engine/`, HUD, or input handling and the
session exposes browser tools. If no browser tools exist, stop and hand the
verification to Kevin (URL + what to check) instead of guessing.

## Procedure

1. **Check for a running dev server first.** Vite enforces one dev process
   per project (`vite:command-lock`). Probe before starting:

   ```bash
   curl -sk -o /dev/null -w "%{http_code}" https://localhost:5173/
   ```

   - `200` → a server is already running; reuse it. Do NOT pass
     `--bypass-lock` or start a second server.
   - Connection refused → start one: `npm run dev` (run in background).

2. **Open the game** at `https://localhost:5173/` with the harness browser
   (`openBrowserPage` / `navigatePage`). The dev server uses a locally-trusted
   mkcert HTTPS cert; if a cert warning appears, accept it once.

3. **Screenshot the initial state** (`screenshotPage`). A healthy scene shows
   the starfield and sun rendering against black space — a black canvas with
   no stars usually means the engine failed to initialize. Check the browser
   console (`readPage`) for WebGL/engine errors before anything else.

4. **Interact to exercise the change.** Use `typeInPage` / `clickElement` for
   input-driven behavior (flight controls, HUD toggles, debug mode). Wait a
   beat between input and screenshot so the render loop catches up.

5. **Compare before/after.** If the change should alter visuals, capture a
   screenshot after the interaction and confirm the difference is what the
   change intended. If the change should NOT alter visuals (refactor, logic
   fix), confirm the scene still renders identically.

6. **Report.** State what was verified visually, what was verified by unit
   tests, and anything that still needs Kevin's eyes (e.g., feel of flight
   controls, Steam overlay behavior in Electron).

## What browser testing cannot cover

- **Electron-only behavior** — Steam overlay, native file access, the
  `steamworks.js` path. Use `npm run app:start` on macOS/Windows, or
  `npm run steam:smoke` for the integration path.
- **WebXR / immersive-vr** — needs a real headset session.
- **Linux execution** — builds only; no GPU hardware. Never report a Linux
  build as visually verified.

## Cleanup

If you started the dev server yourself, leave it running only if Kevin is
likely to keep testing; otherwise stop it. Never kill a dev server you did
not start — it may be Kevin's.