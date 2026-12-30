/**
 * Unit tests for the Steamworks session/message manager.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  SteamManager,
  type SteamClientLike,
  type SteamLobbyLike,
  type SteamworksModule,
} from '../../electron/steam/SteamManager.js';
import {
  DEFAULT_MAX_PLAYERS,
  PROJECT_TAG,
  PROJECT_TAG_KEY,
  SteamJoinResult,
  type SteamEvent,
} from '../../src/net/SteamworksIntegration.js';
import { Logger, LogLevel } from '../../src/util/Logger.js';
const SELF = BigInt('76561198000000002');
const PEER = BigInt('76561198000000003');
const CB_LOBBY_CHAT_UPDATE = 5;
const CB_P2P_SESSION_REQUEST = 6;
interface LobbyOverrides {
  id?: bigint;
  memberCount?: bigint;
  memberLimit?: bigint | null;
  members?: Array<{
    steamId64: bigint;
  }>;
  data?: Record<string, string>;
  leaveThrows?: boolean;
}
const makeLobby = (overrides: LobbyOverrides = {}): SteamLobbyLike => {
  const data = new Map<string, string>(Object.entries(overrides.data ?? {}));
  const lobby: SteamLobbyLike = {
    id: overrides.id ?? BigInt('900'),
    join: vi.fn(async () => lobby),
    leave: vi.fn(() => {
      if (overrides.leaveThrows) throw new Error('leave failed');
    }),
    getMemberCount: vi.fn(() => overrides.memberCount ?? BigInt('2')),
    getMemberLimit: vi.fn(() =>
      overrides.memberLimit === undefined ? BigInt('8') : overrides.memberLimit,
    ),
    getOwner: vi.fn(() => ({ steamId64: overrides.members?.[0]?.steamId64 ?? SELF })),
    getMembers: vi.fn(() => overrides.members ?? [{ steamId64: PEER }]),
    setJoinable: vi.fn(() => true),
    setData: vi.fn((key: string, value: string) => {
      data.set(key, value);
      return true;
    }),
    getData: vi.fn((key: string) => data.get(key) ?? null),
  };
  return lobby;
};
interface ClientHarness {
  client: SteamClientLike;
  fire(name: number, value: unknown): void;
  joinSpy: ReturnType<typeof vi.fn> | null;
}
let joinLobbySpyForTest: ReturnType<typeof vi.fn> | null = null;
const makeClient = (
  overrides: {
    personaName?: string;
  } = {},
): ClientHarness => {
  const callbacks = new Map<number, Array<(value: never) => void>>();
  joinLobbySpyForTest = null;
  const client = {
    localplayer: {
      getSteamId: vi.fn(() => ({ steamId64: SELF })),
      getName: vi.fn(() => overrides.personaName ?? 'Kevin'),
    },
    matchmaking: {
      createLobby: vi.fn(async () => makeLobby()),
      joinLobby: vi.fn(async () => {
        const joined = makeLobby({
          id: BigInt('901'),
          members: [{ steamId64: SELF }, { steamId64: PEER }],
        });
        const joinSpy = vi.fn(async () => joined);
        const wrapper = { ...joined, join: joinSpy } satisfies SteamLobbyLike;
        joinLobbySpyForTest = joinSpy;
        return wrapper;
      }),
      getLobbies: vi.fn(async () => [] as SteamLobbyLike[]),
    },
    networking: {
      sendP2PPacket: vi.fn(() => true),
      isP2PPacketAvailable: vi.fn(() => 0),
      readP2PPacket: vi.fn(() => ({
        data: new Uint8Array(),
        size: 0,
        steamId: { steamId64: PEER },
      })),
      acceptP2PSession: vi.fn(),
    },
    auth: {
      getAuthTicketForWebApi: vi.fn(async () => ({ getBytes: () => new Uint8Array([9, 8, 7]) })),
    },
    callback: {
      register: vi.fn((name: number | string, handler: (value: never) => void) => {
        const handlers = callbacks.get(name as number) ?? [];
        handlers.push(handler);
        callbacks.set(name as number, handlers);
        return { disconnect: vi.fn() };
      }),
    },
  };
  return {
    client,
    fire: (name, value) => {
      for (const handler of callbacks.get(name) ?? []) handler(value as never);
    },
    get joinSpy() {
      return joinLobbySpyForTest;
    },
  };
};
interface SetupOptions {
  personaName?: string;
  initThrows?: boolean;
}
const setup = (options: SetupOptions = {}) => {
  const harness = makeClient(options);
  const steamworks: SteamworksModule = {
    init: vi.fn(() => {
      if (options.initThrows) throw new Error('Steam client not running');
      return harness.client;
    }),
    electronEnableSteamOverlay: vi.fn(),
  };
  const manager = new SteamManager(steamworks);
  const events: SteamEvent[] = [];
  manager.on('*', (event) => {
    events.push(event);
  });
  return {
    manager,
    steamworks,
    client: harness.client,
    fire: harness.fire,
    events,
    get joinSpy() {
      return harness.joinSpy;
    },
  };
};
const errorMessages = (events: SteamEvent[]): string[] =>
  events
    .filter(
      (
        e,
      ): e is Extract<
        SteamEvent,
        {
          type: 'error';
        }
      > => e.type === 'error',
    )
    .map((e) => e.message);
beforeAll(() => {
  Logger.setLogLevel(LogLevel.NONE);
});
afterEach(() => {
  vi.useRealTimers();
});
describe('init', () => {
  it('reports available with identity on success', () => {
    const { manager } = setup();
    const status = manager.init(480);
    expect(status.available).toBe(true);
    expect(status.appId).toBe(480);
    expect(status.error).toBeNull();
    expect(status.identity).toEqual({ steamId: SELF.toString(), personaName: 'Kevin' });
  });
  it('discards Steam placeholder persona names', () => {
    const { manager } = setup({ personaName: '[unknown]' });
    const status = manager.init(480);
    expect(status.available).toBe(true);
    expect(status.identity?.personaName).toBe('');
  });
  it('never throws when Steam is not running', () => {
    const { manager } = setup({ initThrows: true });
    const status = manager.init(480);
    expect(status.available).toBe(false);
    expect(status.error).toBe('Steam client not running');
    expect(status.identity).toBeNull();
  });
  it('degrades when the native module failed to load', () => {
    const manager = new SteamManager(null);
    const status = manager.init(480);
    expect(status.available).toBe(false);
    expect(status.error).toBe('steamworks.js module unavailable');
  });
  it('returns a defensive copy of the status', () => {
    const { manager } = setup();
    const status = manager.init(480);
    status.identity!.personaName = 'mutated';
    expect(manager.getStatus().identity?.personaName).toBe('Kevin');
  });
  it('stays available when callback registration fails', () => {
    const harness = makeClient();
    const steamworks: SteamworksModule = {
      init: vi.fn(() => harness.client),
      electronEnableSteamOverlay: vi.fn(),
    };
    (harness.client.callback.register as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('Failed to convert napi value into enum SteamCallback');
    });
    const manager = new SteamManager(steamworks);
    const events: SteamEvent[] = [];
    manager.on('*', (event) => events.push(event));
    const status = manager.init(480);
    expect(status.available).toBe(true);
    expect(status.error).toBeNull();
    expect(errorMessages(events).join('\n')).toContain('callback registration failed');
    expect(() => manager.getStatus()).not.toThrow();
  });
});
describe('hostSession', () => {
  it('creates a public lobby with default max players and advertises metadata', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    await expect(manager.hostSession()).resolves.toBe(true);
    expect(client.matchmaking.createLobby).toHaveBeenCalledWith(2, DEFAULT_MAX_PLAYERS);
    const lobby = await ((client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mock
      .results[0]!.value as Promise<SteamLobbyLike>);
    expect(lobby.setData).toHaveBeenCalledWith('serverName', '');
    expect(lobby.setData).toHaveBeenCalledWith('owner', 'Kevin');
    expect(lobby.setData).toHaveBeenCalledWith('isPrivate', 'false');
    expect(lobby.setData).toHaveBeenCalledWith(PROJECT_TAG_KEY, PROJECT_TAG);
    expect(events).toContainEqual({ type: 'host-complete', success: true });
  });
  it('honors serverName, maxPlayers and isPrivate options', async () => {
    const { manager, client } = setup();
    manager.init(480);
    await manager.hostSession({ serverName: 'Kevin Server', maxPlayers: 4, isPrivate: true });
    expect(client.matchmaking.createLobby).toHaveBeenCalledWith(0, 4);
  });
  it('destroys an existing session before creating a new one', async () => {
    const { manager, client } = setup();
    manager.init(480);
    await manager.hostSession();
    const firstLobby = await ((client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mock
      .results[0]!.value as Promise<SteamLobbyLike>);
    await manager.hostSession();
    expect(firstLobby.leave).toHaveBeenCalledTimes(1);
    expect(client.matchmaking.createLobby).toHaveBeenCalledTimes(2);
    expect(
      (firstLobby.leave as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]!,
    ).toBeLessThan(
      (client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mock.invocationCallOrder[1]!,
    );
  });
  it('reports failure without throwing when lobby creation fails', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    (client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('lobby backend down'),
    );
    await expect(manager.hostSession()).resolves.toBe(false);
    expect(events).toContainEqual({ type: 'host-complete', success: false });
    expect(errorMessages(events).join('\n')).toContain('lobby backend down');
  });
  it('degrades safely when Steam is unavailable', async () => {
    const { manager, events } = setup();
    await expect(manager.hostSession()).resolves.toBe(false);
    expect(errorMessages(events).join('\n')).toContain('unavailable');
  });
  it('survives a throwing sender during session probes', async () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    (client.networking.sendP2PPacket as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('network down');
    });
    await expect(manager.hostSession()).resolves.toBe(true);
  });
});
describe('findSessions', () => {
  it('maps lobbies to LobbyInfo and emits session-list-updated', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({
        id: BigInt('555'),
        memberCount: BigInt('3'),
        memberLimit: BigInt('8'),
        data: { serverName: 'S', owner: 'O', isPrivate: 'false', [PROJECT_TAG_KEY]: PROJECT_TAG },
      }),
    ]);
    const infos = await manager.findSessions();
    expect(infos).toEqual([
      {
        lobbyId: '555',
        serverName: 'S',
        ownerName: 'O',
        currentPlayers: 3,
        maxPlayers: 8,
        isPrivate: false,
      },
    ]);
    expect(events).toContainEqual({ type: 'session-list-updated', lobbies: infos, success: true });
  });
  it('slices the cache to maxResults', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({ id: BigInt('1'), data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
      makeLobby({ id: BigInt('2'), data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
      makeLobby({ id: BigInt('3'), data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
    ]);
    const infos = await manager.findSessions({ maxResults: 2 });
    expect(infos.map((info) => info.lobbyId)).toEqual(['1', '2']);
  });
  it('defaults a null member limit to DEFAULT_MAX_PLAYERS', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({ memberLimit: null, data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
    ]);
    const [info] = await manager.findSessions();
    expect(info!.maxPlayers).toBe(DEFAULT_MAX_PLAYERS);
  });
  it('reports failure without throwing when the query fails', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('query failed'),
    );
    await expect(manager.findSessions()).resolves.toEqual([]);
    expect(events).toContainEqual({ type: 'session-list-updated', lobbies: [], success: false });
    expect(errorMessages(events).join('\n')).toContain('query failed');
  });
  it('degrades safely when Steam is unavailable', async () => {
    const { manager } = setup();
    await expect(manager.findSessions()).resolves.toEqual([]);
  });
  it('excludes lobbies without the project tag', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({
        id: BigInt('555'),
        data: { serverName: 'Ours', [PROJECT_TAG_KEY]: PROJECT_TAG },
      }),
      makeLobby({ id: BigInt('777'), data: { serverName: 'Stranger' } }),
    ]);
    const infos = await manager.findSessions();
    expect(infos.map((info) => info.lobbyId)).toEqual(['555']);
  });
  it('filters by serverName case-insensitively', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({
        id: BigInt('1'),
        data: { serverName: 'Alpha Server', [PROJECT_TAG_KEY]: PROJECT_TAG },
      }),
      makeLobby({
        id: BigInt('2'),
        data: { serverName: 'Beta Server', [PROJECT_TAG_KEY]: PROJECT_TAG },
      }),
    ]);
    const infos = await manager.findSessions({ serverName: 'alpha server' });
    expect(infos.map((info) => info.lobbyId)).toEqual(['1']);
  });
  it('projectTag null disables the tag filter (debug mode)', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({ id: BigInt('777'), data: { serverName: 'Stranger' } }),
    ]);
    const infos = await manager.findSessions({ projectTag: null });
    expect(infos.map((info) => info.lobbyId)).toEqual(['777']);
  });
  it('caps the result after filtering', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({ id: BigInt('1'), data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
      makeLobby({ id: BigInt('2'), data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
      makeLobby({ id: BigInt('3'), data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
      makeLobby({ id: BigInt('4') }),
    ]);
    const infos = await manager.findSessions({ maxResults: 2 });
    expect(infos.map((info) => info.lobbyId)).toEqual(['1', '2']);
  });
  it('treats a throwing getData as absent lobby data', async () => {
    const { manager, client } = setup();
    manager.init(480);
    const badLobby = makeLobby({ id: BigInt('555') });
    (badLobby.getData as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('stale lobby');
    });
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([badLobby]);
    await expect(manager.findSessions()).resolves.toEqual([]);
  });
});
describe('joinSession', () => {
  it('joins by id with a typed success result', async () => {
    const harness = setup();
    const { manager, client, events } = harness;
    manager.init(480);
    await expect(manager.joinSession('901')).resolves.toBe(SteamJoinResult.Success);
    expect(client.matchmaking.joinLobby).toHaveBeenCalledWith(BigInt('901'));
    expect(harness.joinSpy).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual({
      type: 'join-complete',
      success: true,
      result: SteamJoinResult.Success,
    });
  });
  it('maps a full lobby to SessionFull', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    (client.matchmaking.joinLobby as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('Lobby is full'),
    );
    await expect(manager.joinSession('901')).resolves.toBe(SteamJoinResult.SessionFull);
    expect(events).toContainEqual({
      type: 'join-complete',
      success: false,
      result: SteamJoinResult.SessionFull,
    });
    expect(errorMessages(events).join('\n')).toContain('Lobby is full');
  });
  it('maps a non-existent lobby to SessionDoesNotExist', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.joinLobby as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('lobby does not exist'),
    );
    await expect(manager.joinSession('123')).resolves.toBe(SteamJoinResult.SessionDoesNotExist);
  });
  it('degrades safely when Steam is unavailable', async () => {
    const { manager } = setup();
    await expect(manager.joinSession('901')).resolves.toBe(SteamJoinResult.UnknownError);
  });
});
describe('joinSessionByIndex', () => {
  it('joins from the cached findSessions results', async () => {
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.getLobbies as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      makeLobby({ id: BigInt('555'), data: { [PROJECT_TAG_KEY]: PROJECT_TAG } }),
    ]);
    await manager.findSessions();
    await expect(manager.joinSessionByIndex(0)).resolves.toBe(SteamJoinResult.Success);
    expect(client.matchmaking.joinLobby).toHaveBeenCalledWith(BigInt('555'));
  });
  it('reports SessionDoesNotExist for an out-of-range index', async () => {
    const { manager, events } = setup();
    manager.init(480);
    await expect(manager.joinSessionByIndex(3)).resolves.toBe(SteamJoinResult.SessionDoesNotExist);
    expect(errorMessages(events).join('\n')).toContain('no cached session at index 3');
  });
});
describe('leaveSession', () => {
  it('leaves the lobby and emits session-destroyed', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    await manager.hostSession();
    const lobby = await ((client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mock
      .results[0]!.value as Promise<SteamLobbyLike>);
    await manager.leaveSession();
    expect(lobby.leave).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual({ type: 'session-destroyed', success: true });
  });
  it('reports failure when leaving throws', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    (client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      makeLobby({ leaveThrows: true }),
    );
    await manager.hostSession();
    await manager.leaveSession();
    expect(events).toContainEqual({ type: 'session-destroyed', success: false });
    expect(errorMessages(events).join('\n')).toContain('leave failed');
  });
  it('succeeds trivially with no active session', async () => {
    const { manager, events } = setup();
    manager.init(480);
    await manager.leaveSession();
    expect(events).toContainEqual({ type: 'session-destroyed', success: true });
  });
});
describe('sendToLobby', () => {
  it('broadcasts to every member except self', async () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    (client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      makeLobby({ members: [{ steamId64: SELF }, { steamId64: PEER }] }),
    );
    await manager.hostSession();
    const data = new Uint8Array([1, 2, 3]);
    expect(manager.sendToLobby(data)).toBe(true);
    const realSends = (
      client.networking.sendP2PPacket as ReturnType<typeof vi.fn>
    ).mock.calls.filter(
      ([, , payload]) =>
        !(
          payload instanceof Uint8Array &&
          payload.length === 2 &&
          payload[0] === 0x53 &&
          payload[1] === 0x4f
        ),
    );
    expect(realSends).toHaveLength(1);
    expect(realSends[0]).toEqual([PEER, 0, data]);
  });
  it('retries exactly three times per target, then fails with an error event', async () => {
    vi.useFakeTimers();
    const { manager, client, events } = setup();
    manager.init(480);
    await manager.hostSession();
    (client.networking.sendP2PPacket as ReturnType<typeof vi.fn>).mockReturnValue(false);
    expect(manager.sendToLobby(new Uint8Array([1]))).toBe(false);
    const realSends = (
      client.networking.sendP2PPacket as ReturnType<typeof vi.fn>
    ).mock.calls.filter(
      ([, , payload]) =>
        !(
          payload instanceof Uint8Array &&
          payload.length === 2 &&
          payload[0] === 0x53 &&
          payload[1] === 0x4f
        ),
    );
    expect(realSends).toHaveLength(3);
    expect(errorMessages(events).join('\n')).toContain('after 3 attempts');
  });
  it('treats a throwing sender as a failed attempt', async () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    await manager.hostSession();
    (client.networking.sendP2PPacket as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('network down');
    });
    expect(manager.sendToLobby(new Uint8Array([1]))).toBe(false);
    const realSends = (
      client.networking.sendP2PPacket as ReturnType<typeof vi.fn>
    ).mock.calls.filter(
      ([, , payload]) =>
        !(
          payload instanceof Uint8Array &&
          payload.length === 2 &&
          payload[0] === 0x53 &&
          payload[1] === 0x4f
        ),
    );
    expect(realSends).toHaveLength(3);
  });
  it('refuses to send without an active session', async () => {
    const { manager, events } = setup();
    manager.init(480);
    expect(manager.sendToLobby(new Uint8Array([1]))).toBe(false);
    expect(errorMessages(events).join('\n')).toContain('without an active session');
  });
  it('sends nothing — and surfaces no error — when the lobby shows no peers', async () => {
    vi.useFakeTimers();
    const { manager, client, events } = setup();
    manager.init(480);
    (client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      makeLobby({ members: [{ steamId64: SELF }] }),
    );
    await manager.hostSession();
    expect(manager.sendToLobby(new Uint8Array([1]))).toBe(true);
    expect(client.networking.sendP2PPacket).not.toHaveBeenCalled();
    expect(events.some((e) => e.type === 'error')).toBe(false);
  });
});
describe('inbound P2P pump', () => {
  it('drains queued packets to the message handler on each tick', () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    const received: Array<{
      from: string;
      data: Uint8Array;
    }> = [];
    manager.onMessage((from, data) => received.push({ from, data }));
    const packetData = new Uint8Array([7, 7]);
    (client.networking.isP2PPacketAvailable as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce(1)
      .mockReturnValue(0);
    (client.networking.readP2PPacket as ReturnType<typeof vi.fn>).mockReturnValue({
      data: packetData,
      size: packetData.length,
      steamId: { steamId64: PEER },
    });
    vi.advanceTimersByTime(10);
    expect(received).toEqual([{ from: PEER.toString(), data: packetData }]);
  });
  it('survives a throwing read without killing the interval', () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    manager.onMessage(() => {});
    (client.networking.isP2PPacketAvailable as ReturnType<typeof vi.fn>).mockReturnValue(1);
    (client.networking.readP2PPacket as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('transient');
    });
    expect(() => {
      vi.advanceTimersByTime(30);
    }).not.toThrow();
    expect(client.networking.readP2PPacket).toHaveBeenCalledTimes(3);
  });
  it('drains packets even without a message handler (probes must not queue up)', () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    (client.networking.isP2PPacketAvailable as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce(1)
      .mockReturnValue(0);
    vi.advanceTimersByTime(10);
    expect(client.networking.readP2PPacket).toHaveBeenCalledTimes(1);
  });
  it('drops session-open probes instead of delivering them', () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    const received: Uint8Array[] = [];
    manager.onMessage((_from, data) => received.push(data));
    (client.networking.isP2PPacketAvailable as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce(1)
      .mockReturnValue(0);
    (client.networking.readP2PPacket as ReturnType<typeof vi.fn>).mockReturnValue({
      data: new Uint8Array([0x53, 0x4f]),
      size: 2,
      steamId: { steamId64: PEER },
    });
    vi.advanceTimersByTime(10);
    expect(received).toEqual([]);
  });
  it('drops probes padded to the full read buffer (size-bounded)', () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    const received: Uint8Array[] = [];
    manager.onMessage((_from, data) => received.push(data));
    const padded = new Uint8Array(65536);
    padded[0] = 0x53;
    padded[1] = 0x4f;
    (client.networking.isP2PPacketAvailable as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce(1)
      .mockReturnValue(0);
    (client.networking.readP2PPacket as ReturnType<typeof vi.fn>).mockReturnValue({
      data: padded,
      size: 2,
      steamId: { steamId64: PEER },
    });
    vi.advanceTimersByTime(10);
    expect(received).toEqual([]);
  });
  it('delivers real messages sliced to the packet size and emits message-received', () => {
    vi.useFakeTimers();
    const { manager, client, events } = setup();
    manager.init(480);
    const received: Uint8Array[] = [];
    manager.onMessage((_from, data) => received.push(data));
    const padded = new Uint8Array(65536);
    padded[0] = 0x68;
    padded[1] = 0x69;
    (client.networking.isP2PPacketAvailable as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce(1)
      .mockReturnValue(0);
    (client.networking.readP2PPacket as ReturnType<typeof vi.fn>).mockReturnValue({
      data: padded,
      size: 2,
      steamId: { steamId64: PEER },
    });
    vi.advanceTimersByTime(10);
    expect(received).toHaveLength(1);
    expect(Array.from(received[0]!)).toEqual([0x68, 0x69]);
    const messageEvent = events.find((e) => e.type === 'message-received');
    expect(messageEvent).toBeDefined();
    expect(messageEvent).toMatchObject({ type: 'message-received', fromSteamId: PEER.toString() });
    expect(
      Array.from(
        (
          messageEvent as Extract<
            SteamEvent,
            {
              type: 'message-received';
            }
          >
        ).data,
      ),
    ).toEqual([0x68, 0x69]);
  });
});
describe('steam callbacks', () => {
  it('emits peer-joined and peer-left from lobbyChatUpdate', async () => {
    vi.useFakeTimers();
    const { manager, fire, events } = setup();
    manager.init(480);
    await manager.hostSession();
    fire(CB_LOBBY_CHAT_UPDATE, {
      lobby: BigInt('900'),
      user_changed: PEER,
      member_state_change: 0,
    });
    expect(events).toContainEqual({
      type: 'peer-joined',
      steamId: PEER.toString(),
      personaName: '',
    });
    fire(CB_LOBBY_CHAT_UPDATE, {
      lobby: BigInt('900'),
      user_changed: PEER,
      member_state_change: 1,
    });
    expect(events).toContainEqual({ type: 'peer-left', steamId: PEER.toString() });
  });
  it('accepts string member-state names as delivered by the napi boundary', async () => {
    vi.useFakeTimers();
    const { manager, fire, events } = setup();
    manager.init(480);
    await manager.hostSession();
    fire(CB_LOBBY_CHAT_UPDATE, {
      lobby: BigInt('900'),
      user_changed: PEER,
      member_state_change: 'Entered',
    });
    expect(events).toContainEqual({
      type: 'peer-joined',
      steamId: PEER.toString(),
      personaName: '',
    });
    fire(CB_LOBBY_CHAT_UPDATE, {
      lobby: BigInt('900'),
      user_changed: PEER,
      member_state_change: 'Left',
    });
    expect(events).toContainEqual({ type: 'peer-left', steamId: PEER.toString() });
  });
  it('ignores chat updates for other lobbies and duplicate joins', async () => {
    vi.useFakeTimers();
    const { manager, fire, events } = setup();
    manager.init(480);
    await manager.hostSession();
    fire(CB_LOBBY_CHAT_UPDATE, {
      lobby: BigInt('123'),
      user_changed: PEER,
      member_state_change: 0,
    });
    expect(events.some((e) => e.type === 'peer-joined')).toBe(false);
    fire(CB_LOBBY_CHAT_UPDATE, {
      lobby: BigInt('900'),
      user_changed: PEER,
      member_state_change: 0,
    });
    fire(CB_LOBBY_CHAT_UPDATE, {
      lobby: BigInt('900'),
      user_changed: PEER,
      member_state_change: 0,
    });
    expect(events.filter((e) => e.type === 'peer-joined')).toHaveLength(1);
  });
  it('auto-accepts incoming P2P sessions', () => {
    const { manager, client, fire } = setup();
    manager.init(480);
    fire(CB_P2P_SESSION_REQUEST, { remote: PEER });
    expect(client.networking.acceptP2PSession).toHaveBeenCalledWith(PEER);
  });
  it('survives a failing P2P session auto-accept', () => {
    const { manager, client, fire } = setup();
    manager.init(480);
    (client.networking.acceptP2PSession as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error('accept denied');
    });
    expect(() => fire(CB_P2P_SESSION_REQUEST, { remote: PEER })).not.toThrow();
    expect(client.networking.acceptP2PSession).toHaveBeenCalledWith(PEER);
  });
});
describe('getAuthTicket', () => {
  it('returns the ticket bytes as a number array', async () => {
    const { manager } = setup();
    manager.init(480);
    await expect(manager.getAuthTicket()).resolves.toEqual([9, 8, 7]);
  });
  it('reports failure without throwing', async () => {
    const { manager, client, events } = setup();
    manager.init(480);
    (client.auth.getAuthTicketForWebApi as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('ticket denied'),
    );
    await expect(manager.getAuthTicket()).resolves.toBeNull();
    expect(errorMessages(events).join('\n')).toContain('ticket denied');
  });
  it('degrades safely when Steam is unavailable', async () => {
    const { manager } = setup();
    await expect(manager.getAuthTicket()).resolves.toBeNull();
  });
});
describe('event subscriptions', () => {
  it('filters by event name and supports wildcard plus unsubscribe', async () => {
    const { manager } = setup();
    manager.init(480);
    const hostEvents: SteamEvent[] = [];
    const allEvents: SteamEvent[] = [];
    const unsubscribeHost = manager.on('host-complete', (event) => hostEvents.push(event));
    manager.on('*', (event) => allEvents.push(event));
    await manager.hostSession();
    expect(hostEvents).toHaveLength(1);
    expect(allEvents).toHaveLength(1);
    unsubscribeHost();
    await manager.leaveSession();
    expect(hostEvents).toHaveLength(1);
    expect(allEvents.some((e) => e.type === 'session-destroyed')).toBe(true);
  });
});
describe('shutdown', () => {
  it('stops the pump, disconnects callbacks and leaves the lobby', async () => {
    vi.useFakeTimers();
    const { manager, client } = setup();
    manager.init(480);
    await manager.hostSession();
    const lobby = await ((client.matchmaking.createLobby as ReturnType<typeof vi.fn>).mock
      .results[0]!.value as Promise<SteamLobbyLike>);
    const received: string[] = [];
    manager.onMessage((from) => received.push(from));
    manager.shutdown();
    expect(lobby.leave).toHaveBeenCalledTimes(1);
    for (const registration of (client.callback.register as ReturnType<typeof vi.fn>).mock
      .results) {
      expect(registration.value.disconnect).toHaveBeenCalled();
    }
    (client.networking.isP2PPacketAvailable as ReturnType<typeof vi.fn>).mockReturnValue(1);
    vi.advanceTimersByTime(50);
    expect(received).toEqual([]);
  });
  it('clears event handlers so nothing is emitted after shutdown', async () => {
    const { manager, events } = setup();
    manager.init(480);
    const countBefore = events.length;
    manager.shutdown();
    await manager.leaveSession();
    expect(events).toHaveLength(countBefore);
  });
  it('is safe to call before init or twice', () => {
    const manager = new SteamManager(null);
    expect(() => manager.shutdown()).not.toThrow();
    manager.init(480);
    expect(() => manager.shutdown()).not.toThrow();
  });
});
