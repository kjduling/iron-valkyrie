# Steam smoke test procedure

Manual verification for the steamworks.js integration. CI runs mocked unit
tests only (`tests/net/SteamManager.test.ts`,
`tests/net/SteamworksIntegration.test.ts`, `tests/ElectronMain.test.ts`,
`tests/Preload.test.ts`); these procedures confirm the integration works
against a **live Steam client**.

**Test App ID:** 480 (Valve's Spacewar) — no purchase or store config needed.
Override with `STEAM_APP_ID=<id>` once the real App ID exists (the shared
`resolveAppId` in `src/net/SteamworksIntegration.ts` applies the same rule).

## Known API limitation (read first)

steamworks.js v0.4 exposes **P2P primitives only** (`sendP2PPacket`,
`isP2PPacketAvailable`, `readP2PPacket`, `acceptP2PSession`) — there are **no
listen sockets** in the binding, and Steam never delivers a P2P packet to its own
sender. Consequences:

- A single-process send/receive loopback is impossible; Part B below covers
  real two-instance messaging instead.
- "P2P networking" for this project means client-side P2P primitives between
  Steam clients, not server registration (steamworks.js has no
  `ISteamGameServer`/GSLT API — dedicated-server hosting is a later concern,
  not part of the current phase).

## Part A — loopback harness (`npm run steam:smoke`)

Plain Node, no Electron. With Steam running:

```bash
npm run steam:smoke
```

Expected output (all `OK`, exit code 0):

1. init app 480 → prints persona name + SteamID64
2. register callbacks → numeric `SteamCallback` enum values (5 = LobbyChatUpdate,
   6 = P2PSessionRequest) register and disconnect cleanly. String names throw
   "Failed to convert napi value into enum `SteamCallback`" — this step is the
   live proof that SteamManager's peer-event/P2P-auto-accept wiring works.
3. create public lobby → prints lobby id
4. set lobby metadata (`serverName`=`orbit-smoke`/`owner`/`isPrivate`/`projectTag`)
5. list lobbies → created lobby present in `getLobbies()` (polled up to ~2s —
   the native lobby cache updates via Steam callbacks and can lag a pump cycle
   behind creation)
6. leave lobby
7. generate web-API auth ticket → non-empty byte count
8. `[smoke] SKIP p2p loopback` explanation, then `[smoke] OK result: all checks
   passed` and exit 0

Any failure prints `[smoke] FAIL <step>` and exits non-zero. If init fails,
check that the Steam client is running and logged in.

Benign noise you may see at exit: `Trying to close low level socket support,
but we still have sockets open!` — steamworks.js's native teardown quirk after
`process.exit()`; not a failure.

## Part B — two-instance Electron host/join

1. Start the app twice: `npm run app:startDbg` in two terminals (or two macOS
   user sessions). **Two Steam accounts are REQUIRED for the step-5 message
   test:** with a single account both instances share one SteamID, so joining
   can succeed but `sendToLobby` then finds zero targets (it filters itself
   out, and Steam never delivers a P2P packet to its own sender) — the send
   "succeeds" while nothing ever flies. Verify with
   `await window.steam.getStatus()` on both instances: `identity.steamId`
   must DIFFER before step 5. (`scripts/AppDev.mjs` uses a per-PID Vite
   cacheDir, so concurrent runs do not fight over `node_modules/.vite`.)
2. **Instance A** (host), devtools console:

   ```js
   await window.steam.getStatus(); // { available: true, identity: {...}, error: null }
   await window.steam.hostSession({ serverName: 'orbit-smoke' }); // → true
   ```

   **Checking `window.steam.getStatus()` in the running app:** `app:startDbg`
   opens DevTools detached automatically — switch to its **Console** tab and
   type `await window.steam.getStatus()`, then press Enter. A healthy result
   is `available: true` with your SteamID/persona and `error: null`. (Without
   the `Dbg` scripts there is no DevTools; use `app:startDbg` for any manual
   bridge poking.)

3. **Instance B** (client), devtools console:

   ```js
   // findSessions filters by the project tag ('orbit-second-stage') by default
   // — only our lobbies are listed, never Spacewar strangers. Match A's server
   // name to pick the right one deterministically (case-insensitive).
   const lobbies = await window.steam.findSessions({ serverName: 'orbit-smoke' });
   await window.steam.joinSession(lobbies[0].lobbyId); // → 'success'
   ```

   ⚠️ Never join `findSessions({ projectTag: null })[0]` — that is the raw,
   unfiltered list and index 0 is a random stranger's lobby. The main-process
   tty logs `serverName`/`projectTag` on every join and warns when the tag is
   missing, so a wrong-lobby join is visible immediately.

   **Where the logs live:** SteamManager diagnostics (init identity, lobby
   creation, raw membership snapshots, probe targets, callback payloads,
   inbound packets) go through the shared Logger in the **Electron main
   process** — they appear in the terminal that launched each instance
   (`AppDev.mjs` inherits stdio), NOT the renderer DevTools console. Debug
   level is automatic for unpackaged runs; `STEAM_DEBUG=1` forces it in
   packaged builds (`app:startDbg` already sets it).

4. Both instances should emit `peer-joined` via the event subscription:

   ```js
   window.steam.onEvent((e) => console.log('[steam]', e));
   ```

   **P2P session note:** steamworks.js's `SendP2PPacket` silently fails when no
   P2P session exists with the recipient. Sessions are established by the
   _receiving_ side accepting via `acceptP2PSession` when a `p2PSessionRequest`
   callback fires — so neither side can send until both have probed. SteamManager
   sends a tiny probe packet (`[0x53, 0x4f]` = "SO") to every known member
   after host/join and on every `peer-joined` event; the recipient's auto-accept
   (registered in `registerCallbacks`) completes the session bidirectionally.
   Probes are dropped silently by the inbound pump — they never surface as
   `message-received`. If B still does not receive A's packet, check that both
   instances registered callbacks (no `error` event in either console) and that
   ~1s has elapsed since join for the session exchange to complete.

5. **Instance A** sends a packet; **B** receives it through `onEvent` as a
   `message-received` event (data arrives as a plain `number[]`; "hello" is
   `[104,101,108,108,111]`):

   ```js
   // A:
   await window.steam.sendToLobby(new TextEncoder().encode('hello'));
   ```

   **If B receives nothing, check in this order:**

   1. A's launching terminal for
      `sendToLobby: lobby shows no peers — packet delivered to nobody` — that
      means A's target list is empty (usually: both instances share one Steam
      account, see step 1). A `true` return only means "queued"; the warn
      surfaces in the MAIN process terminal, never in the renderer.
   2. B's `onEvent` listener must be registered BEFORE A sends — packets that
      arrive before you subscribe are missed (they are not queued for you).
   3. Session-establishment timing: unreliable packets sent before the P2P
      session handshake completes are dropped silently. The probes re-fire
      every 2s, so if you sent within ~2–4s of joining, just re-send after a
      few seconds. B's terminal should show
      `p2PSessionRequest from <A's steamId>` followed by
      `p2PSession accepted` once the exchange completes.

6. Leave/close: `await window.steam.leaveSession()` on both; `session-destroyed`
   events fire. **Overlay:** Shift+Tab should bring up the Steam overlay on
   **Windows** — the wiring in `electron/Main.ts` starts both
   `enableSteamOverlay()` and `initializeSteam()` at module evaluation and the
   ready callback awaits the Steam init *before* the first window exists
   (steamworks.js can only hook the overlay when the native init runs before
   any window — ceifa/steamworks.js#97, #102; source order pinned by
   `tests/ElectronMain.test.ts`). This exact pattern was verified working on
   Windows in the zurn project on the same stack. On **macOS** the overlay may
   still not appear even with correct ordering (unconfirmed signing/notarization
   hypothesis from the upstream thread) — treat macOS absence as a known
   platform limitation until re-verified under a real store App ID. Do **not**
   call `app.disableHardwareAcceleration()` anywhere: it blocks the overlay.

## Known pitfalls checklist (from the reference projects' live debugging)

The zurn and SAVE reference projects solved every sharp edge of
`steamworks.js@0.4.0` in live testing; check these before suspecting new bugs:

- **Numeric callback enums only.** `client.callback.register('LobbyChatUpdate', …)`
  throws "Failed to convert napi value into enum `SteamCallback`" — use 5 and 6.
- **`getLobbies()` lags creation.** The native lobby cache updates via callbacks;
  poll up to 10 × 200 ms (as Part A does) instead of failing on the first empty read.
- **`joinLobby` returns a wrapper.** You must `await joined.join()` — calling
  `joinLobby` alone does not actually join.
- **P2P needs "SO" probes + auto-accept.** `sendP2PPacket` silently fails until a
  session exists; probe every member and auto-accept `p2PSessionRequest` (see
  SteamManager's `probeP2PSessions`/`startReprobe`).
- **Filter lobbies by `projectTag` + `serverName`.** Spacewar (app 480) is a
  shared public playground full of strangers' lobbies; unfiltered
  `findSessions({ projectTag: null })` returns them all.
- **`member_state_change` can arrive as string OR number.** Despite the numeric
  typings, the napi boundary delivers `'Entered'`/`'Left'` strings; SteamManager
  accepts `Set<string | number>`.
- **`readP2PPacket` must be sliced by `packet.size`.** The returned buffer is
  padded to the 65536-byte read size; use `packet.data.subarray(0, packet.size)`.
- **`sendToLobby` must not report success with zero targets.** Warn instead — a
  silent "true" with nobody to send to is how packet loss gets misdiagnosed.
- **Two concurrent `AppDev.mjs` runs need per-PID Vite cacheDir** — already
  handled in `scripts/AppDev.mjs` (`node_modules/.vite-electron/<pid>`).
- **Steam init must complete before the first window exists** — the overlay
  init-order fix in `electron/Main.ts`; keep both module-evaluation call sites
  above the `whenReady` chain (pinned by test).

## Acceptance

- Part A exits 0 with Steam running (every `[smoke] OK` line, including the
  auth-ticket byte count).
- With Steam **not** running: `npm run steam:smoke` prints a clear
  `[smoke] FAIL Steam init failed … Is Steam running?` and exits non-zero.
- Part B completes steps 2–6 with typed results and events on both instances,
  including `message-received` with `[104,101,108,108,111]` in the joining
  renderer.
- With Steam **not** running: `npm run app:startDbg` still opens the window,
  `window.steam.getStatus()` reports `available: false` with a descriptive
  `error`, and no renderer crash occurs.
- Shift+Tab overlay appears on Windows (macOS is a known-limitation follow-up).