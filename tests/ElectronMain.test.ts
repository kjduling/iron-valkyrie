/**
 * Unit tests for the Electron main-process wiring and helpers.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  configureSteamLogging,
  createMainWindow,
  enableSteamOverlay,
  initializeSteam,
  mainWindowOptions,
  registerAppLifecycle,
  registerSteamIpc,
  resolveRendererTarget,
  type SteamSessionLike,
} from '../electron/Main.js';
import { SteamIpc, SteamJoinResult, type SteamEvent } from '../src/net/SteamworksIntegration.js';
import { Logger, LogLevel } from '../src/util/Logger.js';
interface WindowOptions {
  width: number;
  height: number;
  fullscreen: boolean;
  title: string;
  backgroundColor: string;
  webPreferences: {
    preload: string;
    contextIsolation: boolean;
    nodeIntegration: boolean;
  };
}
const mocks = vi.hoisted(() => {
  const win = {
    loadURL: vi.fn(),
    loadFile: vi.fn(),
    webContents: { setWindowOpenHandler: vi.fn(), openDevTools: vi.fn(), send: vi.fn() },
  };
  const makeSteamClient = () => {
    const disconnect = vi.fn();
    return {
      disconnect,
      localplayer: {
        getSteamId: () => ({ steamId64: BigInt('76561198000000002') }),
        getName: () => 'Test',
      },
      matchmaking: {
        createLobby: vi.fn(),
        joinLobby: vi.fn(),
        getLobbies: vi.fn(async () => []),
      },
      networking: {
        sendP2PPacket: vi.fn(() => true),
        isP2PPacketAvailable: vi.fn(() => 0),
        readP2PPacket: vi.fn(),
        acceptP2PSession: vi.fn(),
      },
      auth: { getAuthTicketForWebApi: vi.fn() },
      callback: { register: vi.fn(() => ({ disconnect })) },
    };
  };
  const browserWindowCalls: unknown[] = [];
  const appOnCalls: Array<[string, () => void]> = [];
  return {
    win,
    browserWindowCalls,
    appOnCalls,
    electronBrowser: vi.fn(function (options: unknown) {
      browserWindowCalls.push(options);
      return win;
    }),
    getAllWindows: vi.fn(() => [win]),
    whenReady: vi.fn(() => Promise.resolve()),
    quit: vi.fn(),
    openExternal: vi.fn(),
    ipcHandle: vi.fn(),
    makeSteamClient,
    enableOverlay: vi.fn(),
    initClient: vi.fn(makeSteamClient),
  };
});
vi.mock('electron', () => ({
  app: {
    whenReady: mocks.whenReady,
    on: (event: string, listener: () => void) => {
      mocks.appOnCalls.push([event, listener]);
    },
    quit: mocks.quit,
    isPackaged: true,
  },
  BrowserWindow: Object.assign(mocks.electronBrowser, {
    getAllWindows: mocks.getAllWindows,
  }),
  ipcMain: { handle: mocks.ipcHandle },
  shell: { openExternal: mocks.openExternal },
}));
vi.mock('steamworks.js', () => ({
  electronEnableSteamOverlay: mocks.enableOverlay,
  init: mocks.initClient,
}));
function makeFakeWindow() {
  return {
    loadURL: vi.fn(),
    loadFile: vi.fn(),
    webContents: {
      openDevTools: vi.fn(),
      setWindowOpenHandler: vi.fn(),
    },
  };
}
function fakeDependencies(
  overrides: Partial<{
    devServerUrl: string | undefined;
    isDebug: boolean;
    rendererIndexPath: string;
    preloadPath: string;
  }> = {},
) {
  return {
    devServerUrl: undefined,
    isDebug: false,
    rendererIndexPath: '/fake/dist/index.html',
    preloadPath: '/fake/dist-electron/preload.cjs',
    ...overrides,
  };
}
async function loadMain(devServerUrl?: string, debug?: string): Promise<void> {
  if (devServerUrl === undefined) {
    delete process.env.VITE_DEV_SERVER_URL;
  } else {
    process.env.VITE_DEV_SERVER_URL = devServerUrl;
  }
  if (debug === undefined) {
    delete process.env.ELECTRON_DEBUG;
  } else {
    process.env.ELECTRON_DEBUG = debug;
  }
  delete process.env.STEAM_DEBUG;
  vi.resetModules();
  await import('../electron/Main.js');
  const results = mocks.whenReady.mock.results;
  const last = results[results.length - 1];
  expect(last, 'whenReady was never called').toBeDefined();
  await last?.value;
  await vi.dynamicImportSettled();
}
function handlerFor(event: string): () => void {
  const call = mocks.appOnCalls.find(([name]) => name === event);
  expect(call, `no handler registered for "${event}"`).toBeDefined();
  return call![1];
}
function handlerForChannel(channel: string): (event: unknown, ...args: unknown[]) => unknown {
  const matches = mocks.ipcHandle.mock.calls.filter((call) => call[0] === channel);
  expect(matches.length, `no handler registered for "${channel}"`).toBeGreaterThan(0);
  return matches[matches.length - 1]![1];
}
describe('resolveRendererTarget', () => {
  it('prefers the Vite dev server URL when one is configured', () => {
    expect(resolveRendererTarget('http://localhost:5173/', '/fake/dist/index.html')).toEqual({
      kind: 'url',
      url: 'http://localhost:5173/',
    });
  });
  it('falls back to the built renderer on disk otherwise', () => {
    expect(resolveRendererTarget(undefined, '/fake/dist/index.html')).toEqual({
      kind: 'file',
      path: '/fake/dist/index.html',
    });
  });
});
describe('mainWindowOptions', () => {
  it('opens a 1280x800 fullscreen window with the Iron Valkyrie title and black background', () => {
    const options = mainWindowOptions('/fake/preload.cjs');
    expect(options.width).toBe(1280);
    expect(options.height).toBe(800);
    expect(options.fullscreen).toBe(true);
    expect(options.title).toBe('Iron Valkyrie');
    expect(options.backgroundColor).toBe('#000000');
  });
  it('isolates the renderer from Node behind the preload bridge', () => {
    const { webPreferences } = mainWindowOptions('/fake/preload.cjs');
    expect(webPreferences?.preload).toBe('/fake/preload.cjs');
    expect(webPreferences?.contextIsolation).toBe(true);
    expect(webPreferences?.nodeIntegration).toBe(false);
  });
});
describe('createMainWindow with injected seams', () => {
  it('loads the dev server URL when one is configured', () => {
    const window = makeFakeWindow();
    createMainWindow({
      ...fakeDependencies({ devServerUrl: 'http://localhost:5173/' }),
      createWindow: () => window,
    });
    expect(window.loadURL).toHaveBeenCalledWith('http://localhost:5173/');
    expect(window.loadFile).not.toHaveBeenCalled();
  });
  it('loads the built renderer off disk otherwise', () => {
    const window = makeFakeWindow();
    createMainWindow({
      ...fakeDependencies(),
      createWindow: () => window,
    });
    expect(window.loadURL).not.toHaveBeenCalled();
    expect(window.loadFile).toHaveBeenCalledWith('/fake/dist/index.html');
  });
  it('opens detached devtools when debugging', () => {
    const window = makeFakeWindow();
    createMainWindow({ ...fakeDependencies({ isDebug: true }), createWindow: () => window });
    expect(window.webContents.openDevTools).toHaveBeenCalledWith({ mode: 'detach' });
  });
  it('leaves devtools closed by default', () => {
    const window = makeFakeWindow();
    createMainWindow({ ...fakeDependencies(), createWindow: () => window });
    expect(window.webContents.openDevTools).not.toHaveBeenCalled();
  });
  it('routes new-window requests through the injected external opener', () => {
    const window = makeFakeWindow();
    const openExternal = vi.fn();
    createMainWindow({
      ...fakeDependencies(),
      createWindow: () => window,
      openExternal,
    });
    const [handler] = window.webContents.setWindowOpenHandler.mock.calls[0] ?? [];
    expect(handler).toBeDefined();
    expect(handler!({ url: 'https://babylonjs.com' })).toEqual({ action: 'deny' });
    expect(openExternal).toHaveBeenCalledWith('https://babylonjs.com');
  });
  it('falls back to the real BrowserWindow and shell.openExternal when no seams are injected', async () => {
    createMainWindow(fakeDependencies());
    expect(mocks.electronBrowser).toHaveBeenCalledTimes(1);
    const [handler] = mocks.win.webContents.setWindowOpenHandler.mock.calls[0] ?? [];
    expect(handler).toBeDefined();
    handler?.({ url: 'https://example.com' });
    await vi.dynamicImportSettled();
    expect(mocks.openExternal).toHaveBeenCalledWith('https://example.com');
  });
});
describe('registerAppLifecycle with injected seams', () => {
  function makeAppLike() {
    const handlers = new Map<string, () => void>();
    const app = {
      on: (event: string, listener: () => void) => {
        handlers.set(event, listener);
      },
      quit: vi.fn(),
    };
    return { app, handlers };
  }
  it('recreates the window when macOS activates with none open', () => {
    const { app, handlers } = makeAppLike();
    const createWindow = vi.fn();
    registerAppLifecycle({ app, windowCount: () => 0, createWindow });
    handlers.get('activate')!();
    expect(createWindow).toHaveBeenCalledTimes(1);
  });
  it('does not recreate the window when one is already open', () => {
    const { app, handlers } = makeAppLike();
    const createWindow = vi.fn();
    registerAppLifecycle({ app, windowCount: () => 1, createWindow });
    handlers.get('activate')!();
    expect(createWindow).not.toHaveBeenCalled();
  });
  it('quits when the last window closes outside macOS', () => {
    const { app, handlers } = makeAppLike();
    registerAppLifecycle({
      app,
      windowCount: () => 0,
      createWindow: () => {},
      platform: () => 'win32',
    });
    handlers.get('window-all-closed')!();
    expect(app.quit).toHaveBeenCalledTimes(1);
  });
  it('stays alive when the last window closes on macOS', () => {
    const { app, handlers } = makeAppLike();
    registerAppLifecycle({
      app,
      windowCount: () => 0,
      createWindow: () => {},
      platform: () => 'darwin',
    });
    handlers.get('window-all-closed')!();
    expect(app.quit).not.toHaveBeenCalled();
  });
  it('reads process.platform directly when no platform seam is injected', () => {
    const originalPlatform = process.platform;
    const { app, handlers } = makeAppLike();
    registerAppLifecycle({ app, windowCount: () => 0, createWindow: () => {} });
    try {
      Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
      handlers.get('window-all-closed')!();
      expect(app.quit).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
    }
  });
});
describe('electron/Main module wiring', () => {
  const originalUrl = process.env.VITE_DEV_SERVER_URL;
  const originalDebug = process.env.ELECTRON_DEBUG;
  const originalPlatform = process.platform;
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.appOnCalls.length = 0;
    mocks.browserWindowCalls.length = 0;
    mocks.getAllWindows.mockReturnValue([mocks.win]);
  });
  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.VITE_DEV_SERVER_URL;
    } else {
      process.env.VITE_DEV_SERVER_URL = originalUrl;
    }
    if (originalDebug === undefined) {
      delete process.env.ELECTRON_DEBUG;
    } else {
      process.env.ELECTRON_DEBUG = originalDebug;
    }
    Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
    Logger.setLogLevel(LogLevel.ERROR);
  });
  it('creates an isolated window with the preload beside the main script', async () => {
    await loadMain();
    const [options] = mocks.browserWindowCalls;
    const windowOptions = options as WindowOptions;
    expect(windowOptions.webPreferences.contextIsolation).toBe(true);
    expect(windowOptions.webPreferences.nodeIntegration).toBe(false);
    expect(dirname(windowOptions.webPreferences.preload)).toBe(join(__dirname, '..', 'electron'));
  });
  it('loads the Vite dev server when one is configured', async () => {
    await loadMain('http://localhost:5173/');
    expect(mocks.win.loadURL).toHaveBeenCalledWith('http://localhost:5173/');
    expect(mocks.win.loadFile).not.toHaveBeenCalled();
  });
  it('loads the built renderer off disk otherwise', async () => {
    await loadMain();
    expect(mocks.win.loadURL).not.toHaveBeenCalled();
    expect(mocks.win.loadFile).toHaveBeenCalledWith(
      expect.stringContaining(join('dist', 'index.html')),
    );
  });
  it('opens devtools when ELECTRON_DEBUG is set', async () => {
    await loadMain(undefined, '1');
    expect(mocks.win.webContents.openDevTools).toHaveBeenCalledWith({ mode: 'detach' });
  });
  it('recreates the window when macOS activates with none open', async () => {
    await loadMain();
    mocks.getAllWindows.mockReturnValue([]);
    handlerFor('activate')();
    expect(mocks.electronBrowser).toHaveBeenCalledTimes(2);
  });
  it('does not recreate the window when one is already open', async () => {
    await loadMain();
    handlerFor('activate')();
    expect(mocks.electronBrowser).toHaveBeenCalledTimes(1);
  });
  it('quits when the last window closes on Windows and Linux', async () => {
    await loadMain();
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
    handlerFor('window-all-closed')();
    expect(mocks.quit).toHaveBeenCalledTimes(1);
  });
  it('stays alive when the last window closes on macOS', async () => {
    await loadMain();
    Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
    handlerFor('window-all-closed')();
    expect(mocks.quit).not.toHaveBeenCalled();
  });
  it('logs instead of dying when app ready rejects', async () => {
    const error = new Error('ready failed');
    mocks.whenReady.mockRejectedValueOnce(error);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(loadMain()).rejects.toThrow('ready failed');
    const logged = consoleError.mock.calls.map((call) => call.map(String).join(' '));
    expect(
      logged.some((line) => line.includes('Failed to start the Iron Valkyrie main process:')),
    ).toBe(true);
    consoleError.mockRestore();
  });
  it('attempts the Steam overlay when the module evaluates', async () => {
    await loadMain();
    expect(mocks.enableOverlay).toHaveBeenCalled();
  });
  it('starts the overlay bootstrap and steam init ahead of app ready in source order', () => {
    const source = readFileSync(join(__dirname, '..', 'electron', 'Main.ts'), 'utf8');
    const overlayCall = source.indexOf('void enableSteamOverlay();');
    const steamInitCall = source.indexOf('const steamInitialization = initializeSteam()');
    const whenReadyCall = source.lastIndexOf('.whenReady()');
    expect(overlayCall).toBeGreaterThan(-1);
    expect(steamInitCall).toBeGreaterThan(-1);
    expect(whenReadyCall).toBeGreaterThan(overlayCall);
    expect(whenReadyCall).toBeGreaterThan(steamInitCall);
  });
  it('registers every Steam invoke channel once the app is ready', async () => {
    await loadMain();
    const channels = new Set(mocks.ipcHandle.mock.calls.map((call) => call[0]));
    for (const channel of [
      SteamIpc.status,
      SteamIpc.host,
      SteamIpc.findSessions,
      SteamIpc.join,
      SteamIpc.leave,
      SteamIpc.send,
      SteamIpc.authTicket,
    ]) {
      expect(channels).toContain(channel);
    }
  });
  it('degrades to warnings when the steamworks.js binding is missing', async () => {
    const loggerWarn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    await initializeSteam({
      loadSteamworks: async () => {
        throw new Error('Cannot find module steamworksjs.node');
      },
    });
    const warnings = loggerWarn.mock.calls.map((call) => String(call[0]));
    expect(warnings).toContain('[steam] steamworks.js could not be loaded:');
    expect(warnings.some((warning) => warning.startsWith('[steam] unavailable:'))).toBe(true);
    const channels = new Set(mocks.ipcHandle.mock.calls.map((call) => call[0]));
    expect(channels).toContain(SteamIpc.status);
    expect(() => handlerFor('before-quit')()).not.toThrow();
    loggerWarn.mockRestore();
  });
  it('shuts Steam down and unsubscribes events on before-quit', async () => {
    const client = mocks.makeSteamClient();
    mocks.initClient.mockImplementation(() => client);
    await loadMain();
    const leave = handlerForChannel(SteamIpc.leave);
    await leave({});
    expect(mocks.win.webContents.send).toHaveBeenCalledTimes(1);
    handlerFor('before-quit')();
    expect(client.disconnect).toHaveBeenCalledTimes(2);
    await leave({});
    expect(mocks.win.webContents.send).toHaveBeenCalledTimes(1);
  });
});
describe('enableSteamOverlay', () => {
  it('appends the overlay switches when the module loads', async () => {
    const electronEnableSteamOverlay = vi.fn();
    await expect(
      enableSteamOverlay(async () => ({ electronEnableSteamOverlay })),
    ).resolves.toBeUndefined();
    expect(electronEnableSteamOverlay).toHaveBeenCalledTimes(1);
  });
  it('degrades to a warning when the native module fails to load', async () => {
    const loggerWarn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    await expect(
      enableSteamOverlay(async () => {
        throw new Error('no binding');
      }),
    ).resolves.toBeUndefined();
    expect(loggerWarn).toHaveBeenCalledWith(
      '[steam] overlay setup skipped (best-effort):',
      expect.any(Error),
    );
    loggerWarn.mockRestore();
  });
});
describe('configureSteamLogging', () => {
  const originalDebug = process.env.STEAM_DEBUG;
  afterEach(() => {
    if (originalDebug === undefined) {
      delete process.env.STEAM_DEBUG;
    } else {
      process.env.STEAM_DEBUG = originalDebug;
    }
    vi.restoreAllMocks();
  });
  it('enables debug logging for unpackaged runs', () => {
    delete process.env.STEAM_DEBUG;
    const spy = vi.spyOn(Logger, 'setLogLevel');
    configureSteamLogging({ isPackaged: false });
    expect(spy).toHaveBeenCalledWith(LogLevel.DEBUG);
  });
  it('enables debug logging in packaged runs when STEAM_DEBUG=1', () => {
    process.env.STEAM_DEBUG = '1';
    const spy = vi.spyOn(Logger, 'setLogLevel');
    configureSteamLogging({ isPackaged: true });
    expect(spy).toHaveBeenCalledWith(LogLevel.DEBUG);
  });
  it('stays quiet in packaged runs without STEAM_DEBUG', () => {
    delete process.env.STEAM_DEBUG;
    const spy = vi.spyOn(Logger, 'setLogLevel');
    configureSteamLogging({ isPackaged: true });
    expect(spy).toHaveBeenCalledWith(LogLevel.ERROR);
  });
});
describe('registerSteamIpc with a fake session', () => {
  function fakeSession() {
    const handlers: Array<(event: SteamEvent) => void> = [];
    const unsubscribe = vi.fn();
    const steam = {
      getStatus: vi.fn(() => ({ available: true, appId: 480, identity: null, error: null })),
      hostSession: vi.fn(async () => true),
      findSessions: vi.fn(async () => []),
      joinSession: vi.fn(async () => SteamJoinResult.Success),
      leaveSession: vi.fn(async () => {}),
      sendToLobby: vi.fn(() => true),
      getAuthTicket: vi.fn(async () => [1]),
      on: vi.fn((_evt: '*', handler: (event: SteamEvent) => void) => {
        handlers.push(handler);
        return unsubscribe;
      }),
    } satisfies SteamSessionLike;
    return { steam, handlers, unsubscribe };
  }
  it('registers one handler per invoke channel', () => {
    const { steam } = fakeSession();
    registerSteamIpc(steam);
    const channels = new Set(mocks.ipcHandle.mock.calls.map(([channel]) => channel));
    for (const channel of [
      SteamIpc.status,
      SteamIpc.host,
      SteamIpc.findSessions,
      SteamIpc.join,
      SteamIpc.leave,
      SteamIpc.send,
      SteamIpc.authTicket,
    ]) {
      expect(channels).toContain(channel);
    }
  });
  it('routes each channel to the manager method', async () => {
    const { steam } = fakeSession();
    registerSteamIpc(steam);
    expect(handlerForChannel(SteamIpc.status)({})).toEqual({
      available: true,
      appId: 480,
      identity: null,
      error: null,
    });
    await handlerForChannel(SteamIpc.host)({}, { serverName: 'S' });
    expect(steam.hostSession).toHaveBeenCalledWith({ serverName: 'S' });
    await handlerForChannel(SteamIpc.findSessions)({}, { maxResults: 3 });
    expect(steam.findSessions).toHaveBeenCalledWith({ maxResults: 3 });
    await handlerForChannel(SteamIpc.join)({}, '123');
    expect(steam.joinSession).toHaveBeenCalledWith('123');
    await handlerForChannel(SteamIpc.leave)({});
    expect(steam.leaveSession).toHaveBeenCalledTimes(1);
    handlerForChannel(SteamIpc.send)({}, [1, 2, 3]);
    expect(steam.sendToLobby).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]));
    await handlerForChannel(SteamIpc.authTicket)({});
    expect(steam.getAuthTicket).toHaveBeenCalledTimes(1);
  });
  it('fans events out to every window, encoding payloads', () => {
    const { steam, handlers } = fakeSession();
    registerSteamIpc(steam);
    handlers[handlers.length - 1]!({
      type: 'message-received',
      fromSteamId: '7',
      data: new Uint8Array([7, 8]) as unknown as number[],
    });
    expect(mocks.win.webContents.send).toHaveBeenCalledWith('steam:event', {
      type: 'message-received',
      fromSteamId: '7',
      data: [7, 8],
    });
  });
  it('returns the manager unsubscribe as its disposer', () => {
    const { steam, unsubscribe } = fakeSession();
    expect(registerSteamIpc(steam)).toBe(unsubscribe);
  });
});
