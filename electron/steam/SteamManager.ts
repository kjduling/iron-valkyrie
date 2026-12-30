/**
 * Main-process Steamworks session, lobby, and P2P message manager.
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
const LobbyType = { Private: 0, Public: 2 } as const;
const SEND_TYPE_UNRELIABLE = 0;
const MAX_SEND_ATTEMPTS = 3;
const P2P_PROBE = new Uint8Array([0x53, 0x4f]);
const INBOUND_POLL_INTERVAL_MS = 10;
const P2P_REPROBE_INTERVAL_MS = 2000;
const KEY_SERVER_NAME = 'serverName';
const KEY_OWNER = 'owner';
const KEY_IS_PRIVATE = 'isPrivate';
const MEMBER_STATE_ENTERED: ReadonlySet<string | number> = new Set(['Entered', 0]);
const MEMBER_STATE_LEFT: ReadonlySet<string | number> = new Set(['Left', 1]);
const CALLBACK_LOBBY_CHAT_UPDATE = 5;
const CALLBACK_P2P_SESSION_REQUEST = 6;
/** Export `SteamClientLike`. */
export interface SteamClientLike {
  localplayer: {
    getSteamId(): {
      steamId64: bigint;
    };
    getName(): string;
  };
  matchmaking: {
    createLobby(lobbyType: number, maxMembers: number): Promise<SteamLobbyLike>;
    joinLobby(lobbyId: bigint): Promise<SteamLobbyLike>;
    getLobbies(): Promise<SteamLobbyLike[]>;
  };
  networking: {
    sendP2PPacket(steamId64: bigint, sendType: number, data: Uint8Array): boolean;
    isP2PPacketAvailable(): number;
    readP2PPacket(size: number): {
      data: Uint8Array;
      size: number;
      steamId: {
        steamId64: bigint;
      };
    };
    acceptP2PSession(steamId64: bigint): void;
  };
  auth: {
    getAuthTicketForWebApi(
      identity: string,
      timeoutSeconds?: number,
    ): Promise<{
      getBytes(): Uint8Array;
    }>;
  };
  callback: {
    register(
      steamCallback: number,
      handler: (value: never) => void,
    ): {
      disconnect(): void;
    };
  };
}
/** Export `SteamLobbyLike`. */
export interface SteamLobbyLike {
  id: bigint;
  join(): Promise<SteamLobbyLike>;
  leave(): void;
  getMemberCount(): bigint;
  getMemberLimit(): bigint | null;
  getOwner(): {
    steamId64: bigint;
  };
  getMembers(): Array<{
    steamId64: bigint;
  }>;
  setJoinable(joinable: boolean): boolean;
  setData(key: string, value: string): boolean;
  getData(key: string): string | null;
}
/** Export `SteamworksModule`. */
export interface SteamworksModule {
  init(appId?: number): SteamClientLike;
  electronEnableSteamOverlay(disableEachFrameInvalidation?: boolean): void;
}
/** Export `EventName`. */
export type EventName = SteamEvent['type'];
/** Export `EventHandler`. */
export type EventHandler = (event: SteamEvent) => void;
/** Export `SteamManager`. */
export class SteamManager {
  /** client value. */
  private client: SteamClientLike | null = null;
  /** status value. */
  private status: SteamStatus = {
    available: false,
    appId: 0,
    identity: null,
    error: 'not-initialized',
  };
  /** lobby value. */
  private lobby: SteamLobbyLike | null = null;
  /** cachedLobbies value. */
  private cachedLobbies: SteamLobbyLike[] = [];
  /** pumpTimer value. */
  private pumpTimer: ReturnType<typeof setInterval> | null = null;
  /** reprobeTimer value. */
  private reprobeTimer: ReturnType<typeof setInterval> | null = null;
  /** callbackHandles value. */
  private callbackHandles: Array<{
    disconnect(): void;
  }> = [];
  /** handlers value. */
  private readonly handlers = new Set<EventHandler>();
  /** messageHandler value. */
  private messageHandler: ((from: string, data: Uint8Array) => void) | null = null;
  /** knownMembers value. */
  private knownMembers = new Set<string>();
  constructor(private readonly steamworks: SteamworksModule | null = null) {}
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
    } catch {}
    this.lobby = null;
    this.handlers.clear();
    this.messageHandler = null;
  }
  getStatus(): SteamStatus {
    return { ...this.status, identity: this.status.identity ? { ...this.status.identity } : null };
  }
  async hostSession(options: HostOptions = {}): Promise<boolean> {
    if (!this.requireAvailable('hostSession')) return false;
    if (this.lobby) {
      await this.destroyLobby();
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
  async leaveSession(): Promise<void> {
    if (!this.requireAvailable('leaveSession')) return;
    const success = await this.destroyLobby();
    this.emit({ type: 'session-destroyed', success });
  }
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
        } catch {
          delivered = false;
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
  onMessage(handler: (from: string, data: Uint8Array) => void): void {
    this.messageHandler = handler;
  }
  /**
   * ProbeP2PSessions.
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
      } catch {}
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
   * StartReprobe.
   */
  private startReprobe(): void {
    if (this.reprobeTimer !== null) return;
    Logger.debug(`[SteamManager] re-probe timer started (${P2P_REPROBE_INTERVAL_MS}ms)`);
    this.reprobeTimer = setInterval(() => this.probeP2PSessions(), P2P_REPROBE_INTERVAL_MS);
  }
  /**
   * StopReprobe.
   */
  private stopReprobe(): void {
    if (this.reprobeTimer !== null) {
      Logger.debug('[SteamManager] re-probe timer stopped');
      clearInterval(this.reprobeTimer);
      this.reprobeTimer = null;
    }
  }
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
  on(evt: EventName | '*', handler: EventHandler): () => void {
    const wrapped: EventHandler = (event) => {
      if (evt === '*' || event.type === evt) handler(event);
    };
    this.handlers.add(wrapped);
    return () => {
      this.handlers.delete(wrapped);
    };
  }
  /**
   * StartPump.
   */
  private startPump(): void {
    this.pumpTimer = setInterval(() => {
      this.pumpInboundMessages();
    }, INBOUND_POLL_INTERVAL_MS);
  }
  /**
   * PumpInboundMessages.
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
    } catch {}
  }
  /**
   * RegisterCallbacks.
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
   * DestroyLobby.
   * @returns Result value.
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
   * ReadLobbyData.
   * @param lobby - Input parameter.
   * @param key - Input parameter.
   * @returns Result value.
   */
  private readLobbyData(lobby: SteamLobbyLike, key: string): string {
    try {
      return lobby.getData(key) ?? '';
    } catch {
      return '';
    }
  }
  /**
   * ToLobbyInfo.
   * @param lobby - Input parameter.
   * @returns Result value.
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
   * RequireAvailable.
   * @param method - Input parameter.
   * @returns Result value.
   */
  private requireAvailable(method: string): boolean {
    if (this.client && this.status.available) return true;
    this.emitError(`${method} called but Steam is unavailable: ${this.status.error ?? 'unknown'}`);
    return false;
  }
  /**
   * FailJoin.
   * @param result - Input parameter.
   * @param message - Input parameter.
   * @returns Result value.
   */
  private failJoin(result: SteamJoinResult, message: string): SteamJoinResult {
    this.emitError(message);
    this.emit({ type: 'join-complete', success: false, result });
    return result;
  }
  /**
   * EmitError.
   * @param message - Input parameter.
   */
  private emitError(message: string): void {
    this.emit({ type: 'error', message });
  }
  /**
   * Emit.
   * @param event - Input parameter.
   */
  private emit(event: SteamEvent): void {
    for (const handler of this.handlers) {
      handler(event);
    }
  }
}
const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
