/**
 * Main-process Steamworks session, lobby, and P2P message manager.
 *
 * {@link SteamManager} owns the whole Steam-facing lifecycle of the Electron main
 * process: initializing the native `steamworks.js` client, hosting and joining
 * lobbies, keeping P2P sessions to peers warm with periodic probes, draining the
 * inbound packet queue, and fanning {@link SteamEvent}s out to subscribers.
 *
 * Nothing here throws at its caller. Every failure path records the reason on the
 * status snapshot and emits an `error` event so the renderer can react to it.
 */
import {
  DEFAULT_MAX_PLAYERS,
  PROJECT_TAG,
  PROJECT_TAG_KEY,
  SteamJoinResult,
  mapJoinFailure,
  usablePersonaName,
  type FindSessionsOptions,
  type HostOptions,
  type LobbyInfo,
  type SteamEvent,
  type SteamStatus,
} from '../../src/net/SteamworksIntegration.js';
import { Logger } from '../../src/util/Logger.js';
/** Steam lobby visibility values expected by the native client. */
const LobbyType = { Private: 0, Public: 2 } as const;
/** Send type 0: unordered, unreliable P2P delivery (the game handles loss itself). */
const SEND_TYPE_UNRELIABLE = 0;
/** How many times a single send to one peer is retried before giving up on it. */
const MAX_SEND_ATTEMPTS = 3;
/**
 * Two-byte keep-alive ("SO") sent to peers to open or refresh a P2P session.
 * Inbound copies are recognised and discarded rather than delivered to the game,
 * so a probe never reaches the network layer as a real message.
 */
const P2P_PROBE = new Uint8Array([0x53, 0x4f]);
/** How often the inbound P2P queue is drained. */
const INBOUND_POLL_INTERVAL_MS = 10;
/** How often probes are re-sent while a session is active. */
const P2P_REPROBE_INTERVAL_MS = 2000;
/** Lobby metadata key holding the human-readable session name. */
const KEY_SERVER_NAME = 'serverName';
/** Lobby metadata key holding the host's persona name. */
const KEY_OWNER = 'owner';
/** Lobby metadata key holding the serialized privacy flag. */
const KEY_IS_PRIVATE = 'isPrivate';
/** Member-state values meaning "peer entered the lobby" (enum or string form). */
const MEMBER_STATE_ENTERED: ReadonlySet<string | number> = new Set(['Entered', 0]);
/** Member-state values meaning "peer left the lobby" (enum or string form). */
const MEMBER_STATE_LEFT: ReadonlySet<string | number> = new Set(['Left', 1]);
/** Native callback id for lobby membership changes. */
const CALLBACK_LOBBY_CHAT_UPDATE = 5;
/** Native callback id for incoming P2P session requests. */
const CALLBACK_P2P_SESSION_REQUEST = 6;
/**
 * The slice of the `steamworks.js` client {@link SteamManager} depends on.
 *
 * Declared structurally — grouping `localplayer`, `matchmaking`, `networking`,
 * `auth` and `callback` exactly as the native client does — so the main process
 * and the unit tests can both supply a client without loading the native module.
 */
export interface SteamClientLike {
  /** Local user identity: Steam ID and persona name. */
  localplayer: {
    getSteamId(): {
      steamId64: bigint;
    };
    getName(): string;
  };
  /** Lobby create/join/list operations. */
  matchmaking: {
    createLobby(lobbyType: number, maxMembers: number): Promise<SteamLobbyLike>;
    joinLobby(lobbyId: bigint): Promise<SteamLobbyLike>;
    getLobbies(): Promise<SteamLobbyLike[]>;
  };
  /** P2P packet send/receive and session acceptance. */
  networking: {
    /** Queues `data` for one peer; the boolean only means "queued", not delivered. */
    sendP2PPacket(steamId64: bigint, sendType: number, data: Uint8Array): boolean;
    /** Number of packets currently waiting to be read. */
    isP2PPacketAvailable(): number;
    /** Reads one packet into a `size`-byte buffer; `data.size` holds the used prefix. */
    readP2PPacket(size: number): {
      data: Uint8Array;
      size: number;
      steamId: {
        steamId64: bigint;
      };
    };
    /** Approves an incoming P2P session request from `steamId64`. */
    acceptP2PSession(steamId64: bigint): void;
  };
  /** WebAPI authentication ticket issuance. */
  auth: {
    getAuthTicketForWebApi(
      identity: string,
      timeoutSeconds?: number,
    ): Promise<{
      getBytes(): Uint8Array;
    }>;
  };
  /** Native callback registration; the handler value is loosely typed by the binding. */
  callback: {
    register(
      steamCallback: number,
      handler: (value: never) => void,
    ): {
      disconnect(): void;
    };
  };
}
/**
 * A live Steam lobby handle, as returned by `createLobby` or `joinLobby`.
 *
 * Steam IDs stay `bigint` inside the manager and are only stringified at the IPC
 * boundary, so lobby IDs can be passed straight back to Steam without parsing.
 */
export interface SteamLobbyLike {
  /** Unique lobby identifier. */
  id: bigint;
  join(): Promise<SteamLobbyLike>;
  leave(): void;
  getMemberCount(): bigint;
  /** `null` when the lobby reports no member cap. */
  getMemberLimit(): bigint | null;
  getOwner(): {
    steamId64: bigint;
  };
  getMembers(): Array<{
    steamId64: bigint;
  }>;
  setJoinable(joinable: boolean): boolean;
  /** Stores one metadata key; Steam caps values at 256 bytes. */
  setData(key: string, value: string): boolean;
  /** Reads one metadata key, or `null` when it was never set. */
  getData(key: string): string | null;
}
/**
 * The dynamically imported `steamworks.js` module, reduced to what the main
 * process actually touches. Loading is best-effort: a `null` module means Steam
 * is simply unavailable rather than a crash at startup.
 */
export interface SteamworksModule {
  /** Initializes the native client for `appId` and returns its handle. */
  init(appId?: number): SteamClientLike;
  /** Wires the Steam overlay into Electron's render loop. */
  electronEnableSteamOverlay(disableEachFrameInvalidation?: boolean): void;
}
/** Discriminator values of every event {@link SteamManager} can emit. */
export type EventName = SteamEvent['type'];
/** Subscriber callback receiving each {@link SteamEvent} it is handed. */
export type EventHandler = (event: SteamEvent) => void;
/**
 * Steam session, lobby, and P2P messaging manager for the Electron main process.
 *
 * Typical flow: `init()`, then either `hostSession()` or `findSessions()` followed
 * by `joinSession()`, then `sendToLobby()`/`onMessage()` for traffic, and finally
 * `shutdown()` on quit. Session activity is also broadcast as events via `on()`.
 *
 * While a session is live, a timer re-probes peers so P2P sessions stay open,
 * and a second timer drains inbound packets onto the message handler.
 */
export class SteamManager {
  /**
   * Native client handle; stays `null` until `init()` succeeds, and is cleared
   * again if init or callback registration fails.
   */
  private client: SteamClientLike | null = null;
  /** Latest availability snapshot, handed out as a copy by `getStatus()`. */
  private status: SteamStatus = {
    available: false,
    appId: 0,
    identity: null,
    error: 'not-initialized',
  };
  /** Lobby currently hosted or joined, or `null` while outside a session. */
  private lobby: SteamLobbyLike | null = null;
  /**
   * Lobbies from the most recent `findSessions()` call, in the order they were
   * returned. `joinSessionByIndex()` indexes into this cache, so a stale list is
   * the caller's problem to refresh.
   */
  private cachedLobbies: SteamLobbyLike[] = [];
  /** Handle of the inbound-packet pump timer, started by `init()`. */
  private pumpTimer: ReturnType<typeof setInterval> | null = null;
  /** Handle of the periodic P2P re-probe timer, started with each session. */
  private reprobeTimer: ReturnType<typeof setInterval> | null = null;
  /** Disconnect handles for the registered Steam callbacks, released by `shutdown()`. */
  private callbackHandles: Array<{
    disconnect(): void;
  }> = [];
  /** Subscribers added through `on()`. */
  private readonly handlers = new Set<EventHandler>();
  /** Single direct sink for inbound payload bytes, installed by `onMessage()`. */
  private messageHandler: ((from: string, data: Uint8Array) => void) | null = null;
  /**
   * Steam IDs of the peers currently believed to be in the session, excluding the
   * local player. Used as the probe target list and to dedupe join/leave events.
   */
  private knownMembers = new Set<string>();
  /**
   * @param steamworks - Resolved `steamworks.js` module, or `null` when the native
   *   module could not be loaded. A missing module makes `init()` report Steam as
   *   unavailable instead of throwing during startup.
   */
  constructor(private readonly steamworks: SteamworksModule | null = null) {}
  /**
   * Initializes the native client and records the local player's identity.
   *
   * Never throws: a failed init drops the client, populates `status.error`, and
   * logs the reason. Callback registration failures are downgraded to an `error`
   * event too, leaving a usable client that simply will not see peers join or leave.
   *
   * @param appId - Steam application id to initialize (Spacewar, 480, in dev).
   * @returns A copy of the resulting status snapshot — check `available` first.
   */
  init(appId: number): SteamStatus {
    this.status = { available: false, appId, identity: null, error: null };
    try {
      if (!this.steamworks) {
        throw new Error('steamworks.js module unavailable');
      }
      this.client = this.steamworks.init(appId);
      const steamId = this.client.localplayer.getSteamId().steamId64.toString();
      this.status.identity = {
        steamId,
        personaName: usablePersonaName(this.client.localplayer.getName()) ?? '',
      };
      this.status.available = true;
      Logger.info('[SteamManager] init ok', {
        appId,
        self: steamId,
        personaName: this.status.identity.personaName,
      });
      this.startPump();
      try {
        this.registerCallbacks();
        Logger.info('[SteamManager] callbacks registered (LobbyChatUpdate=5, P2PSessionRequest=6)');
      } catch (error) {
        Logger.error('[SteamManager] callback registration failed:', error);
        this.emitError(`callback registration failed: ${errorMessage(error)}`);
      }
    } catch (error) {
      this.client = null;
      this.status.error = error instanceof Error ? error.message : String(error);
      Logger.error('[SteamManager] init failed:', error);
    }
    return this.getStatus();
  }
  /**
   * Stops both timers, disconnects the Steam callbacks, leaves the lobby, and drops
   * every subscriber. Idempotent, so it is safe to call from more than one quit path.
   */
  shutdown(): void {
    if (this.pumpTimer !== null) {
      clearInterval(this.pumpTimer);
      this.pumpTimer = null;
    }
    this.stopReprobe();
    for (const handle of this.callbackHandles) {
      handle.disconnect();
    }
    this.callbackHandles = [];
    try {
      this.lobby?.leave();
    } catch (error) {
      // Harmless by the time we get here: timers and callbacks are already down and
      // the lobby handle is dropped regardless, so there is nothing left to strand.
      Logger.debug('[SteamManager] shutdown: leave() threw (ignored during teardown)', {
        error: errorMessage(error),
      });
    }
    this.lobby = null;
    this.handlers.clear();
    this.messageHandler = null;
  }
  /**
   * @returns A defensive copy of the status snapshot, identity included, so a caller
   *   holding it can never mutate manager state by accident.
   */
  getStatus(): SteamStatus {
    return { ...this.status, identity: this.status.identity ? { ...this.status.identity } : null };
  }
  /**
   * Creates a lobby and makes this client its host, leaving any session already
   * joined first.
   *
   * The lobby is stamped with the project tag plus the server name, host persona
   * name, and privacy flag so `findSessions()` can filter it, then P2P probes go
   * out to any members already present.
   *
   * @param options - Session name, player cap, and privacy. A missing or
   *   non-positive `maxPlayers` falls back to `DEFAULT_MAX_PLAYERS`.
   * @returns `true` when the lobby was created. A `host-complete` event is emitted
   *   either way, so listeners do not have to branch on the return value.
   */
  async hostSession(options: HostOptions = {}): Promise<boolean> {
    if (!this.requireAvailable('hostSession')) return false;
    if (this.lobby) {
      await this.destroyLobby(); // NOSONAR
    }
    const maxPlayers =
      options.maxPlayers && options.maxPlayers > 0 ? options.maxPlayers : DEFAULT_MAX_PLAYERS;
    const lobbyType = options.isPrivate ? LobbyType.Private : LobbyType.Public;
    try {
      const lobby = await this.client!.matchmaking.createLobby(lobbyType, maxPlayers);
      this.lobby = lobby;
      const identity = this.status.identity!;
      lobby.setData(KEY_SERVER_NAME, options.serverName ?? '');
      lobby.setData(KEY_OWNER, identity.personaName);
      lobby.setData(KEY_IS_PRIVATE, String(Boolean(options.isPrivate)));
      lobby.setData(PROJECT_TAG_KEY, PROJECT_TAG);
      this.knownMembers = new Set([identity.steamId]);
      Logger.info('[SteamManager] hostSession: lobby created', {
        lobbyId: lobby.id.toString(),
        self: identity.steamId,
      });
      this.emit({ type: 'host-complete', success: true });
      this.probeP2PSessions();
      this.startReprobe();
      return true;
    } catch (error) {
      this.emitError(`hostSession failed: ${errorMessage(error)}`);
      this.emit({ type: 'host-complete', success: false });
      return false;
    }
  }
  /**
   * Lists lobbies matching the requested filters and caches them, in order, for
   * `joinSessionByIndex()`.
   *
   * @param options - `maxResults` cap, an optional `serverName` matched
   *   case-insensitively and exactly, and a `projectTag` override. Pass `null` for
   *   `projectTag` to drop the Iron Valkyrie tag filter and see every lobby.
   * @returns Matching summaries, or an empty array on failure. A
   *   `session-list-updated` event is emitted either way.
   */
  async findSessions(options: FindSessionsOptions = {}): Promise<LobbyInfo[]> {
    if (!this.requireAvailable('findSessions')) return [];
    try {
      const lobbies = await this.client!.matchmaking.getLobbies();
      const tag = options.projectTag === null ? null : (options.projectTag ?? PROJECT_TAG);
      const name = options.serverName?.trim().toLowerCase();
      const matched = lobbies.filter((lobby) => {
        if (tag !== null && this.readLobbyData(lobby, PROJECT_TAG_KEY) !== tag) return false;
        if (
          name !== undefined &&
          this.readLobbyData(lobby, KEY_SERVER_NAME).trim().toLowerCase() !== name
        ) {
          return false;
        }
        return true;
      });
      const capped =
        options.maxResults && options.maxResults > 0
          ? matched.slice(0, options.maxResults)
          : matched;
      this.cachedLobbies = capped;
      const infos = capped.map((lobby) => this.toLobbyInfo(lobby));
      Logger.info('[SteamManager] findSessions', {
        fetched: lobbies.length,
        matched: infos.length,
        tag,
        serverName: options.serverName ?? null,
      });
      this.emit({ type: 'session-list-updated', lobbies: infos, success: true });
      return infos;
    } catch (error) {
      this.emitError(`findSessions failed: ${errorMessage(error)}`);
      this.emit({ type: 'session-list-updated', lobbies: [], success: false });
      return [];
    }
  }
  /**
   * Joins the lobby cached at `index` by the most recent `findSessions()` call —
   * the shape a numbered server list in the UI needs, since the renderer only ever
   * knows row positions rather than Steam IDs.
   *
   * @param index - Zero-based position in the cached session list.
   * @returns `SessionDoesNotExist` when the index is stale or out of range,
   *   otherwise whatever `joinSession()` returns.
   */
  async joinSessionByIndex(index: number): Promise<SteamJoinResult> {
    const lobby = this.cachedLobbies[index];
    if (!lobby) {
      return this.failJoin(
        SteamJoinResult.SessionDoesNotExist,
        `no cached session at index ${index}`,
      );
    }
    return this.joinSession(lobby.id.toString());
  }
  /**
   * Joins a lobby by Steam ID and starts probing its members for P2P sessions.
   *
   * A lobby carrying a different project tag is still joined: the mismatch is only
   * logged as a warning, because a wrongly filtered list is a lesser evil than
   * refusing a session the player picked on purpose.
   *
   * @param lobbyId - Decimal Steam ID of the lobby to join.
   * @returns `Success`, or the normalized reason from `mapJoinFailure`. Also emitted
   *   as a `join-complete` event.
   */
  async joinSession(lobbyId: string): Promise<SteamJoinResult> {
    if (!this.requireAvailable('joinSession')) return SteamJoinResult.UnknownError;
    try {
      const joined = await this.client!.matchmaking.joinLobby(BigInt(lobbyId));
      const lobby = await joined.join();
      this.lobby = lobby;
      const rawMembers = lobby.getMembers().map((m) => m.steamId64.toString());
      const serverName = this.readLobbyData(lobby, KEY_SERVER_NAME);
      const projectTag = this.readLobbyData(lobby, PROJECT_TAG_KEY);
      Logger.info('[SteamManager] joinSession: joined', {
        lobbyId: lobby.id.toString(),
        self: this.status.identity?.steamId,
        rawMembers,
        serverName,
        projectTag,
      });
      if (projectTag !== PROJECT_TAG) {
        Logger.warn(
          '[SteamManager] joinSession: lobby has no matching project tag — this is probably not an Iron Valkyrie server',
        );
      }
      this.knownMembers = new Set(rawMembers.filter((id) => id !== this.status.identity?.steamId));
      this.emit({ type: 'join-complete', success: true, result: SteamJoinResult.Success });
      this.probeP2PSessions();
      this.startReprobe();
      return SteamJoinResult.Success;
    } catch (error) {
      const result = mapJoinFailure(error instanceof Error ? error : String(error));
      this.emitError(`joinSession(${lobbyId}) failed: ${errorMessage(error)}`);
      this.emit({ type: 'join-complete', success: false, result });
      return result;
    }
  }
  /**
   * Leaves the current lobby, clears the member list, and stops probing.
   *
   * Emits `session-destroyed` with the outcome, and is a no-op when Steam is
   * unavailable or no session is active.
   */
  async leaveSession(): Promise<void> {
    if (!this.requireAvailable('leaveSession')) return;
    const success = await this.destroyLobby(); // NOSONAR
    this.emit({ type: 'session-destroyed', success });
  }
  /**
   * Broadcasts raw bytes to every other member of the current lobby.
   *
   * Each peer gets up to `MAX_SEND_ATTEMPTS` unreliable send attempts; the first
   * peer that cannot be reached aborts the whole broadcast, so a `false` return
   * means "not everyone got it" rather than "nothing got it". Broadcasting with an
   * empty roster succeeds trivially and only logs a warning.
   *
   * @param data - Payload delivered verbatim; framing and ordering are the game's job.
   * @returns `true` only when every peer accepted the packet.
   */
  sendToLobby(data: Uint8Array): boolean {
    if (!this.requireAvailable('sendToLobby')) return false;
    if (!this.lobby) {
      this.emitError('sendToLobby called without an active session');
      return false;
    }
    const targets = this.lobby
      .getMembers()
      .map((m) => m.steamId64.toString())
      .filter((id) => id !== this.status.identity?.steamId);
    Logger.debug('[SteamManager] sendToLobby', { bytes: data.length, targets });
    if (targets.length === 0) {
      Logger.warn('[SteamManager] sendToLobby: lobby shows no peers — packet delivered to nobody');
    }
    for (const target of targets) {
      let delivered = false;
      for (let attempt = 0; attempt < MAX_SEND_ATTEMPTS && !delivered; attempt++) {
        try {
          delivered = this.client!.networking.sendP2PPacket(
            BigInt(target),
            SEND_TYPE_UNRELIABLE,
            data,
          );
        } catch (error) {
          delivered = false;
          Logger.debug('[SteamManager] sendToLobby attempt threw', {
            target,
            attempt,
            error: errorMessage(error),
          });
        }
        Logger.debug('[SteamManager] sendToLobby attempt', { target, attempt, delivered });
      }
      if (!delivered) {
        this.emitError(
          `sendToLobby: failed to deliver packet to ${target} after ${MAX_SEND_ATTEMPTS} attempts`,
        );
        return false;
      }
    }
    return true;
  }
  /**
   * Installs the callback invoked for each inbound payload. Only one handler is
   * kept, so registering again replaces the previous one.
   *
   * @param handler - Receives the sender's decimal Steam ID and the raw bytes.
   *   Probe packets are filtered out before this ever fires.
   */
  onMessage(handler: (from: string, data: Uint8Array) => void): void {
    this.messageHandler = handler;
  }
  /**
   * Sends the two-byte probe to every known peer to open or refresh its P2P session.
   *
   * Targets are the union of the tracked member set and the current lobby roster,
   * minus the local player. Best-effort by design: failures are debug-logged only,
   * and the re-probe timer keeps trying.
   */
  private probeP2PSessions(): void {
    if (!this.client || !this.status.available) return;
    const self = this.status.identity?.steamId;
    const targets = new Set(this.knownMembers);
    if (this.lobby) {
      try {
        for (const m of this.lobby.getMembers()) {
          targets.add(m.steamId64.toString());
        }
      } catch (error) {
        // Harmless: `knownMembers` still feeds the probe list below, and the re-probe
        // timer retries the whole roster read on its next tick.
        Logger.debug('[SteamManager] probe: could not read lobby roster', {
          error: errorMessage(error),
        });
      }
    }
    const probeTargets = [...targets].filter((member) => member !== self);
    Logger.debug('[SteamManager] probe: sending to', probeTargets);
    for (const member of probeTargets) {
      try {
        const queued = this.client.networking.sendP2PPacket(
          BigInt(member),
          SEND_TYPE_UNRELIABLE,
          P2P_PROBE,
        );
        Logger.debug('[SteamManager] probe sent', { target: member, queued });
      } catch (error) {
        Logger.debug('[SteamManager] probe threw', { target: member, error: errorMessage(error) });
      }
    }
  }
  /**
   * Starts the periodic probe timer, unless it is already running.
   *
   * Peers that joined before the session opened — or whose handshake was dropped —
   * only become reachable once a packet is sent towards them, so this keeps nudging.
   */
  private startReprobe(): void {
    if (this.reprobeTimer !== null) return;
    Logger.debug(`[SteamManager] re-probe timer started (${P2P_REPROBE_INTERVAL_MS}ms)`);
    this.reprobeTimer = setInterval(() => this.probeP2PSessions(), P2P_REPROBE_INTERVAL_MS);
  }
  /** Stops and clears the periodic probe timer when it is running. */
  private stopReprobe(): void {
    if (this.reprobeTimer !== null) {
      Logger.debug('[SteamManager] re-probe timer stopped');
      clearInterval(this.reprobeTimer);
      this.reprobeTimer = null;
    }
  }
  /**
   * Requests a WebAPI auth ticket for the local player, used to authenticate against
   * Steam's web endpoints from the renderer or a backend.
   *
   * @returns The ticket bytes as a plain number array (IPC-safe), or `null` when
   *   Steam is unavailable or the request fails.
   */
  async getAuthTicket(): Promise<number[] | null> {
    if (!this.requireAvailable('getAuthTicket')) return null;
    try {
      const identity = this.status.identity!.steamId;
      const ticket = await this.client!.auth.getAuthTicketForWebApi(identity);
      return Array.from(ticket.getBytes());
    } catch (error) {
      this.emitError(`getAuthTicket failed: ${errorMessage(error)}`);
      return null;
    }
  }
  /**
   * Subscribes to manager events.
   *
   * @param evt - Event type to listen for, or `'*'` for everything.
   * @param handler - Receives each matching event.
   * @returns An unsubscribe function removing only this subscription.
   */
  on(evt: EventName | '*', handler: EventHandler): () => void {
    const wrapped: EventHandler = (event) => {
      if (evt === '*' || event.type === evt) handler(event);
    };
    this.handlers.add(wrapped);
    return () => {
      this.handlers.delete(wrapped);
    };
  }
  /** Starts the timer that drains the inbound P2P queue. */
  private startPump(): void {
    this.pumpTimer = setInterval(() => {
      this.pumpInboundMessages();
    }, INBOUND_POLL_INTERVAL_MS);
  }
  /**
   * Drains every queued inbound P2P packet in one pass.
   *
   * Probe packets are dropped silently; everything else goes to the `onMessage()`
   * handler and is re-emitted as a `message-received` event carrying IPC-safe bytes.
   *
   * A throwing read aborts the drain and warns, because packets still queued behind
   * it may never be read; the next tick retries, so one bad packet cannot kill the
   * pump for good.
   */
  private pumpInboundMessages(): void {
    if (!this.client) return;
    try {
      while (this.client.networking.isP2PPacketAvailable() > 0) {
        const packet = this.client.networking.readP2PPacket(65536);
        const from = packet.steamId.steamId64.toString();
        const data = packet.data.subarray(0, packet.size);
        if (data.length === P2P_PROBE.length && data.every((byte, i) => byte === P2P_PROBE[i])) {
          Logger.debug('[SteamManager] inbound: dropped probe from', from);
          continue;
        }
        Logger.info('[SteamManager] inbound: message received', { from, bytes: data.length });
        this.messageHandler?.(from, data);
        this.emit({ type: 'message-received', fromSteamId: from, data: Array.from(data) });
      }
    } catch (error) {
      // Not harmless: the drain stops mid-queue, so anything still buffered may go
      // unread. The pump retries next tick, but a persistent throw here means inbound
      // messages stop arriving entirely — the loudest failure mode in this file.
      Logger.warn('[SteamManager] inbound: drain aborted, queued packets may be lost', {
        error: errorMessage(error),
      });
    }
  }
  /**
   * Registers the Steam callbacks the manager needs, keeping their disconnect handles
   * for `shutdown()`.
   *
   * - Lobby chat updates (id 5) track peers entering and leaving, and probe towards
   *   anyone new so a P2P session opens in the right direction.
   * - P2P session requests (id 6) are accepted unconditionally; refusing them makes
   *   Steam silently drop the sender's packets instead of reporting an error.
   */
  private registerCallbacks(): void {
    const client = this.client!;
    this.callbackHandles.push(
      client.callback.register(
        CALLBACK_LOBBY_CHAT_UPDATE,
        (value: { lobby: bigint; user_changed: bigint; member_state_change: string | number }) => {
          Logger.debug('[SteamManager] lobbyChatUpdate', {
            lobby: String(value.lobby),
            lobbyType: typeof value.lobby,
            userChanged: String(value.user_changed),
            memberStateChange: value.member_state_change,
            currentLobbyId: this.lobby ? String(this.lobby.id) : null,
          });
          if (this.lobby && value.lobby !== this.lobby.id) {
            Logger.debug('[SteamManager] lobbyChatUpdate ignored: different lobby');
            return;
          }
          const id = value.user_changed.toString();
          if (MEMBER_STATE_ENTERED.has(value.member_state_change) && !this.knownMembers.has(id)) {
            this.knownMembers.add(id);
            Logger.info('[SteamManager] peer joined', { steamId: id });
            this.emit({ type: 'peer-joined', steamId: id, personaName: '' });
            this.probeP2PSessions();
          } else if (
            MEMBER_STATE_LEFT.has(value.member_state_change) &&
            this.knownMembers.delete(id)
          ) {
            Logger.info('[SteamManager] peer left', { steamId: id });
            this.emit({ type: 'peer-left', steamId: id });
          }
        },
      ),
      client.callback.register(CALLBACK_P2P_SESSION_REQUEST, (value: { remote: bigint }) => {
        Logger.info('[SteamManager] p2PSessionRequest from', String(value.remote));
        try {
          client.networking.acceptP2PSession(value.remote);
          Logger.debug('[SteamManager] p2PSession accepted', String(value.remote));
        } catch (error) {
          Logger.error('[SteamManager] acceptP2PSession failed:', error);
        }
      }),
    );
  }
  /**
   * Leaves the current lobby and resets all session bookkeeping, including the probe
   * timer and the tracked member set.
   *
   * @returns `false` only when Steam reported a failure leaving the lobby; `true`
   *   otherwise, including when there was no lobby to leave.
   */
  private destroyLobby(): boolean {
    Logger.debug('[SteamManager] destroyLobby', {
      lobbyId: this.lobby ? String(this.lobby.id) : null,
    });
    const lobby = this.lobby;
    this.lobby = null;
    this.knownMembers.clear();
    this.stopReprobe();
    if (!lobby) return true;
    try {
      lobby.leave();
      return true;
    } catch (error) {
      this.emitError(`destroyLobby failed: ${errorMessage(error)}`);
      return false;
    }
  }
  /**
   * Reads one lobby metadata key, tolerating both missing values and Steam errors.
   *
   * @param lobby - Lobby to read from.
   * @param key - Metadata key.
   * @returns The stored value, or an empty string when unset or unreadable, so
   *   callers never have to null-check.
   */
  private readLobbyData(lobby: SteamLobbyLike, key: string): string {
    try {
      return lobby.getData(key) ?? '';
    } catch (error) {
      Logger.debug('[SteamManager] readLobbyData: getData threw, treating key as absent', {
        key,
        error: errorMessage(error),
      });
      return '';
    }
  }
  /**
   * Projects a lobby handle onto the IPC-safe summary shape used by the UI.
   *
   * @param lobby - Lobby to summarize.
   * @returns The displayed entry; a `null` member limit becomes `DEFAULT_MAX_PLAYERS`.
   */
  private toLobbyInfo(lobby: SteamLobbyLike): LobbyInfo {
    return {
      lobbyId: lobby.id.toString(),
      serverName: this.readLobbyData(lobby, KEY_SERVER_NAME),
      ownerName: this.readLobbyData(lobby, KEY_OWNER),
      currentPlayers: Number(lobby.getMemberCount()),
      maxPlayers:
        lobby.getMemberLimit() === null ? DEFAULT_MAX_PLAYERS : Number(lobby.getMemberLimit()),
      isPrivate: this.readLobbyData(lobby, KEY_IS_PRIVATE) === 'true',
    };
  }
  /**
   * Guard at the top of every public Steam call.
   *
   * @param method - Name of the calling method, used only to word the error event.
   * @returns `true` when Steam is initialized and available; otherwise emits an
   *   `error` event explaining why, and returns `false`.
   */
  private requireAvailable(method: string): boolean {
    if (this.client && this.status.available) return true;
    this.emitError(`${method} called but Steam is unavailable: ${this.status.error ?? 'unknown'}`);
    return false;
  }
  /**
   * Reports a join failure that never reached Steam, so both the error event and the
   * `join-complete` event still fire for the UI.
   *
   * @param result - Normalized failure reason to report.
   * @param message - Human-readable reason emitted as an `error` event.
   * @returns The same `result`, so callers can `return this.failJoin(...)` directly.
   */
  private failJoin(result: SteamJoinResult, message: string): SteamJoinResult {
    this.emitError(message);
    this.emit({ type: 'join-complete', success: false, result });
    return result;
  }
  /**
   * Emits an `error` event carrying `message`.
   *
   * @param message - Description of what went wrong.
   */
  private emitError(message: string): void {
    this.emit({ type: 'error', message });
  }
  /**
   * Fans an event out to every current subscriber.
   *
   * @param event - Event to deliver. Emission is synchronous, so a slow handler
   *   delays the rest of the batch.
   */
  private emit(event: SteamEvent): void {
    for (const handler of this.handlers) {
      handler(event);
    }
  }
}
/**
 * Coerces an unknown caught value into a loggable string.
 *
 * @param error - Value thrown by Steam, the native binding, or the runtime.
 * @returns The `Error`'s message, or a stringified fallback for anything else.
 */
const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
