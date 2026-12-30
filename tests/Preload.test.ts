/**
 * Unit tests for the Electron preload bridge surface.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SteamBridge, SteamEvent } from '../src/net/SteamworksIntegration.js';
const mocks = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn(),
  invoke: vi.fn(),
  on: vi.fn(),
  removeListener: vi.fn(),
}));
vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: mocks.exposeInMainWorld },
  ipcRenderer: {
    invoke: mocks.invoke,
    on: mocks.on,
    removeListener: mocks.removeListener,
  },
}));
async function loadExposed(): Promise<Map<string, Record<string, unknown>>> {
  vi.resetModules();
  await import('../electron/Preload.js');
  const exposed = new Map<string, Record<string, unknown>>();
  for (const call of mocks.exposeInMainWorld.mock.calls) {
    exposed.set(call[0] as string, call[1] as Record<string, unknown>);
  }
  return exposed;
}
async function loadSteamBridge(): Promise<SteamBridge> {
  const exposed = await loadExposed();
  return exposed.get('steam') as unknown as SteamBridge;
}
describe('electron/Preload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it('exposes exactly the electronInfo and steam keys', async () => {
    const exposed = await loadExposed();
    expect([...exposed.keys()]).toEqual(['electronInfo', 'steam']);
    expect(mocks.exposeInMainWorld).toHaveBeenCalledTimes(2);
  });
  it('reports the platform and the Electron version', async () => {
    const exposed = await loadExposed();
    expect(exposed.get('electronInfo')).toEqual({
      platform: process.platform,
      electronVersion: process.versions.electron,
    });
  });
  it('reports the real Electron version when running inside the runtime', async () => {
    const original = process.versions.electron;
    Object.defineProperty(process.versions, 'electron', {
      value: '9.9.9',
      configurable: true,
    });
    try {
      const exposed = await loadExposed();
      expect(exposed.get('electronInfo')?.electronVersion).toBe('9.9.9');
    } finally {
      Object.defineProperty(process.versions, 'electron', {
        value: original,
        configurable: true,
      });
    }
  });
  it('routes every bridge method to its IPC channel', async () => {
    mocks.invoke.mockResolvedValue('sentinel');
    const steam = await loadSteamBridge();
    await expect(steam.getStatus()).resolves.toBe('sentinel');
    expect(mocks.invoke).toHaveBeenCalledWith('steam:status');
    await steam.hostSession({ serverName: 'S' });
    expect(mocks.invoke).toHaveBeenCalledWith('steam:host', { serverName: 'S' });
    await steam.findSessions({ maxResults: 2 });
    expect(mocks.invoke).toHaveBeenCalledWith('steam:find-sessions', { maxResults: 2 });
    await steam.joinSession('123');
    expect(mocks.invoke).toHaveBeenCalledWith('steam:join', '123');
    await steam.leaveSession();
    expect(mocks.invoke).toHaveBeenCalledWith('steam:leave');
    await steam.getAuthTicket();
    expect(mocks.invoke).toHaveBeenCalledWith('steam:auth-ticket');
  });
  it('normalizes sendToLobby payloads to plain number arrays', async () => {
    const steam = await loadSteamBridge();
    await steam.sendToLobby(new Uint8Array([1, 2, 3]));
    expect(mocks.invoke).toHaveBeenCalledWith('steam:send', [1, 2, 3]);
  });
  it('delivers pushed events and unsubscribes on demand', async () => {
    type Listener = (ipcEvent: unknown, event: SteamEvent) => void;
    const listeners: Listener[] = [];
    mocks.on.mockImplementation((_channel: string, listener: Listener) => {
      listeners.push(listener);
    });
    mocks.removeListener.mockImplementation((_channel: string, listener: Listener) => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    });
    const steam = await loadSteamBridge();
    const received: SteamEvent[] = [];
    const unsubscribe = steam.onEvent((event) => received.push(event));
    expect(listeners).toHaveLength(1);
    const [channel] = mocks.on.mock.calls[0] ?? [];
    expect(channel).toBe('steam:event');
    listeners[0]!({}, { type: 'error', message: 'boom' } satisfies SteamEvent);
    expect(received).toEqual([{ type: 'error', message: 'boom' }]);
    unsubscribe();
    expect(mocks.removeListener).toHaveBeenCalledWith('steam:event', expect.any(Function));
    expect(listeners).toHaveLength(0);
    expect(received).toHaveLength(1);
  });
  it('does not leak ipcRenderer or any extra keys into the renderer', async () => {
    const exposed = await loadExposed();
    for (const payload of exposed.values()) {
      expect(payload).not.toHaveProperty('ipcRenderer');
    }
    expect(Object.keys(exposed.get('electronInfo') as Record<string, unknown>).sort()).toEqual([
      'electronVersion',
      'platform',
    ]);
    expect(Object.keys(exposed.get('steam') as Record<string, unknown>).sort()).toEqual([
      'findSessions',
      'getAuthTicket',
      'getStatus',
      'hostSession',
      'joinSession',
      'leaveSession',
      'onEvent',
      'sendToLobby',
    ]);
  });
});
