/**
 * Shared Steamworks types, IPC channel names, and pure helper functions.
 */
/** Default Steam App ID used for local/dev sessions (Valve Spacewar). */
export const DEFAULT_STEAM_APP_ID = 480;
/** Default maximum players per hosted lobby. */
export const DEFAULT_MAX_PLAYERS = 16;
/** Lobby metadata key used to identify Iron Valkyrie sessions. */
export const PROJECT_TAG_KEY = 'projectTag';
/** Lobby metadata value marking an Iron Valkyrie session. */
export const PROJECT_TAG = 'iron-valkyrie';
/** Outcome of attempting to join a Steam lobby/session. */
export enum SteamJoinResult {
  Success = 'success',
  UnknownError = 'unknown-error',
  SessionFull = 'session-full',
  SessionDoesNotExist = 'session-does-not-exist',
  AlreadyInSession = 'already-in-session',
  CouldNotRetrieveAddress = 'could-not-retrieve-address',
  FailedToJoin = 'failed-to-join',
}
/** Options for hosting a Steam lobby. */
export interface HostOptions {
  serverName?: string;
  maxPlayers?: number;
  isPrivate?: boolean;
}
/** Filters/options for listing Steam lobbies. */
export interface FindSessionsOptions {
  maxResults?: number;
  serverName?: string;
  projectTag?: string | null;
}
/** Public summary of a discovered Steam lobby. */
export interface LobbyInfo {
  lobbyId: string;
  serverName: string;
  ownerName: string;
  currentPlayers: number;
  maxPlayers: number;
  isPrivate: boolean;
}
/** Identity of the local Steam user. */
export interface SteamIdentity {
  steamId: string;
  personaName: string;
}
/** Current Steam availability/status snapshot. */
export interface SteamStatus {
  available: boolean;
  appId: number;
  identity: SteamIdentity | null;
  error: string | null;
}
/** Events emitted by the Steam manager to the renderer/main process. */
export type SteamEvent =
  | {
      type: 'session-list-updated';
      lobbies: LobbyInfo[];
      success: boolean;
    }
  | {
      type: 'host-complete';
      success: boolean;
    }
  | {
      type: 'join-complete';
      success: boolean;
      result: SteamJoinResult;
    }
  | {
      type: 'session-destroyed';
      success: boolean;
    }
  | {
      type: 'peer-joined';
      steamId: string;
      personaName: string;
    }
  | {
      type: 'peer-left';
      steamId: string;
    }
  | {
      type: 'message-received';
      fromSteamId: string;
      data: number[];
    }
  | {
      type: 'error';
      message: string;
    };
/** IPC channel names shared by the main process and preload bridge. */
export const SteamIpc = {
  status: 'steam:status',
  host: 'steam:host',
  findSessions: 'steam:find-sessions',
  join: 'steam:join',
  leave: 'steam:leave',
  send: 'steam:send',
  authTicket: 'steam:auth-ticket',
  events: 'steam:event',
} as const;
/** Renderer-facing Steam bridge exposed by the preload script. */
export interface SteamBridge {
  getStatus(): Promise<SteamStatus>;
  hostSession(options?: HostOptions): Promise<boolean>;
  findSessions(options?: FindSessionsOptions): Promise<LobbyInfo[]>;
  joinSession(lobbyId: string): Promise<SteamJoinResult>;
  leaveSession(): Promise<void>;
  sendToLobby(data: Uint8Array): Promise<boolean>;
  getAuthTicket(): Promise<number[] | null>;
  onEvent(callback: (event: SteamEvent) => void): () => void;
}
/**
 * Resolves the Steam App ID from the environment.
 *
 * @param env - Process environment to read (defaults behavior handled by caller).
 * @returns A positive app id, or the default when missing/invalid.
 */
export function resolveAppId(env?: NodeJS.ProcessEnv): number {
  const raw = env?.STEAM_APP_ID;
  if (raw === undefined || raw === null || raw.trim() === '') {
    return DEFAULT_STEAM_APP_ID;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_STEAM_APP_ID;
}
const PLACEHOLDER_NAMES: ReadonlySet<string> = new Set(['[unknown]', '[unknown person]']);
/**
 * Checks whether a Steam persona name is a real, non-placeholder name.
 *
 * @param name - Persona name to validate.
 * @returns `true` when the name is usable.
 */
export function isUsablePersonaName(name: string | null | undefined): boolean {
  if (name === null || name === undefined) return false;
  const trimmed = name.trim();
  if (trimmed.length === 0) return false;
  return !PLACEHOLDER_NAMES.has(trimmed.toLowerCase());
}
/**
 * Returns a trimmed usable persona name, or `null` for placeholders/blanks.
 *
 * @param name - Persona name to normalize.
 * @returns The trimmed name, or `null`.
 */
export function usablePersonaName(name: string | null | undefined): string | null {
  if (!isUsablePersonaName(name)) return null;
  return (name as string).trim();
}
/**
 * Maps a Steam join failure code/message to a {@link SteamJoinResult}.
 *
 * @param code - Numeric code, message string, or Error from the join attempt.
 * @returns The normalized join result.
 */
export function mapJoinFailure(code: number | string | Error | undefined): SteamJoinResult {
  if (code instanceof Error) {
    return mapJoinFailure(code.message);
  }
  if (typeof code === 'number') {
    switch (code) {
      case 1:
        return SteamJoinResult.FailedToJoin;
      case 2:
        return SteamJoinResult.CouldNotRetrieveAddress;
      case 15:
        return SteamJoinResult.SessionFull;
      case 17:
        return SteamJoinResult.CouldNotRetrieveAddress;
      case 34:
        return SteamJoinResult.SessionDoesNotExist;
      default:
        return SteamJoinResult.UnknownError;
    }
  }
  const text = (code ?? '').toLowerCase();
  if (text.includes('full')) return SteamJoinResult.SessionFull;
  if (text.includes('does not exist') || text.includes('not exist') || text.includes('invalid')) {
    return SteamJoinResult.SessionDoesNotExist;
  }
  if (text.includes('already')) return SteamJoinResult.AlreadyInSession;
  if (text.includes('timeout') || text.includes('connection')) {
    return SteamJoinResult.CouldNotRetrieveAddress;
  }
  if (text.includes('fail')) return SteamJoinResult.FailedToJoin;
  return SteamJoinResult.UnknownError;
}
/**
 * Normalizes a Steam event for IPC transport (e.g. Uint8Array to number[]).
 *
 * @param event - Event to encode.
 * @returns An IPC-safe event payload.
 */
export function encodeEvent(event: SteamEvent): SteamEvent {
  if (event.type === 'message-received') {
    return { ...event, data: Array.from(event.data) };
  }
  return event;
}
