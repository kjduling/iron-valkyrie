/**
 * Electron main-process entry point and window/Steam wiring helpers.
 */
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import type { BrowserWindowConstructorOptions } from 'electron';
import { join } from 'node:path';
import {
  SteamIpc,
  encodeEvent,
  resolveAppId,
  type FindSessionsOptions,
  type HostOptions,
  type LobbyInfo,
  type SteamEvent,
  type SteamJoinResult,
  type SteamStatus,
} from '../src/net/SteamworksIntegration.js';
import { Logger, LogLevel } from '../src/util/Logger.js';
import { SteamManager, type SteamworksModule } from './steam/SteamManager.js';
/** Export `RendererTarget`. */
export type RendererTarget =
  | {
      readonly kind: 'url';
      readonly url: string;
    }
  | {
      readonly kind: 'file';
      readonly path: string;
    };
/**
 * ResolveRendererTarget.
 */
export function resolveRendererTarget(
  devServerUrl: string | undefined,
  rendererIndexPath: string,
): RendererTarget {
  return devServerUrl
    ? { kind: 'url', url: devServerUrl }
    : { kind: 'file', path: rendererIndexPath };
}
/**
 * MainWindowOptions.
 * @param preloadPath - Input parameter.
 * @returns Result value.
 */
export function mainWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
  return {
    width: 1280,
    height: 800,
    kiosk: false,
    autoHideMenuBar: false,
    fullscreenable: true,
    fullscreen: true,
    title: 'Iron Valkyrie',
    backgroundColor: '#000000',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
}
/** Export `WindowLike`. */
export interface WindowLike {
  loadURL(url: string): unknown;
  loadFile(path: string): unknown;
  readonly webContents: {
    openDevTools(options: { readonly mode: 'detach' }): void;
    setWindowOpenHandler(
      handler: (details: { readonly url: string }) => {
        readonly action: 'deny';
      },
    ): void;
  };
}
/** Export `MainWindowDependencies`. */
export interface MainWindowDependencies {
  readonly devServerUrl: string | undefined;
  readonly isDebug: boolean;
  readonly rendererIndexPath: string;
  readonly preloadPath: string;
  readonly createWindow?: (options: BrowserWindowConstructorOptions) => WindowLike;
  readonly openExternal?: (url: string) => unknown;
}
/**
 * CreateMainWindow.
 * @param deps - Input parameter.
 * @returns Result value.
 */
export function createMainWindow(deps: MainWindowDependencies): WindowLike {
  Logger.trace('createMainWindow', { devServerUrl: deps.devServerUrl || null });
  const window = (deps.createWindow ?? ((options) => new BrowserWindow(options)))(
    mainWindowOptions(deps.preloadPath),
  );
  const target = resolveRendererTarget(deps.devServerUrl, deps.rendererIndexPath);
  if (target.kind === 'url') {
    Logger.debug(`loading renderer from Vite dev server: ${target.url}`);
    void window.loadURL(target.url);
  } else {
    Logger.debug(`loading renderer from disk: ${target.path}`);
    void window.loadFile(target.path);
  }
  if (deps.isDebug) {
    Logger.debug('ELECTRON_DEBUG=1: opening detached devtools');
    window.webContents.openDevTools({ mode: 'detach' });
  }
  window.webContents.setWindowOpenHandler(({ url }) => {
    Logger.debug(`denied in-app window open, handing URL to system browser: ${url}`);
    void (deps.openExternal ?? ((targetUrl: string) => shell.openExternal(targetUrl)))(url);
    return { action: 'deny' };
  });
  Logger.info('main window created', { width: 1280, height: 800 });
  return window;
}
/** Export `AppLike`. */
export interface AppLike {
  on(event: 'activate', listener: () => void): void;
  on(event: 'window-all-closed', listener: () => void): void;
  on(event: 'before-quit', listener: () => void): void;
  quit(): void;
}
/** Export `LifecycleDependencies`. */
export interface LifecycleDependencies {
  readonly app: AppLike;
  readonly windowCount: () => number;
  readonly createWindow: () => void;
  readonly platform?: () => NodeJS.Platform;
}
/**
 * RegisterAppLifecycle.
 * @param deps - Input parameter.
 */
export function registerAppLifecycle(deps: LifecycleDependencies): void {
  deps.app.on('activate', () => {
    Logger.debug('macOS activate: checking for open windows');
    if (deps.windowCount() === 0) {
      Logger.debug('macOS activate: no windows open, recreating');
      deps.createWindow();
    }
  });
  deps.app.on('window-all-closed', () => {
    if ((deps.platform ?? (() => process.platform))() !== 'darwin') {
      Logger.debug('last window closed: quitting');
      deps.app.quit();
    } else {
      Logger.debug('last window closed on darwin: app stays alive (macOS convention)');
    }
  });
}
/** Export `SteamSessionLike`. */
export interface SteamSessionLike {
  getStatus(): SteamStatus;
  hostSession(options?: HostOptions): Promise<boolean>;
  findSessions(options?: FindSessionsOptions): Promise<LobbyInfo[]>;
  joinSession(lobbyId: string): Promise<SteamJoinResult>;
  leaveSession(): Promise<void>;
  sendToLobby(data: Uint8Array): boolean;
  getAuthTicket(): Promise<number[] | null>;
  on(evt: '*', handler: (event: SteamEvent) => void): () => void;
}
/**
 * EnableSteamOverlay.
 */
export function enableSteamOverlay(
  loadSteamworks: () => Promise<{
    electronEnableSteamOverlay(): void;
  }> = () => import('steamworks.js'),
): Promise<void> {
  return loadSteamworks()
    .then((steamworks) => {
      steamworks.electronEnableSteamOverlay();
    })
    .catch((error) => {
      Logger.warn('[steam] overlay setup skipped (best-effort):', error);
    });
}
/**
 * ConfigureSteamLogging.
 * @param packagedApp - Input parameter.
 */
export function configureSteamLogging(packagedApp: { isPackaged: boolean }): void {
  const verbose = process.env.STEAM_DEBUG === '1' || !packagedApp.isPackaged;
  Logger.setLogLevel(verbose ? LogLevel.DEBUG : LogLevel.ERROR);
}
/**
 * RegisterSteamIpc.
 * @param steam - Input parameter.
 * @returns Result value.
 */
export function registerSteamIpc(steam: SteamSessionLike): () => void {
  ipcMain.handle(SteamIpc.status, () => steam.getStatus());
  ipcMain.handle(SteamIpc.host, (_event, options?: HostOptions) => steam.hostSession(options));
  ipcMain.handle(SteamIpc.findSessions, (_event, options?: FindSessionsOptions) =>
    steam.findSessions(options),
  );
  ipcMain.handle(SteamIpc.join, (_event, lobbyId: string) => steam.joinSession(lobbyId));
  ipcMain.handle(SteamIpc.leave, () => steam.leaveSession());
  ipcMain.handle(SteamIpc.send, (_event, data: number[]) =>
    steam.sendToLobby(new Uint8Array(data)),
  );
  ipcMain.handle(SteamIpc.authTicket, () => steam.getAuthTicket());
  return steam.on('*', (event) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(SteamIpc.events, encodeEvent(event));
    }
  });
}
/** Export `SteamDependencies`. */
export interface SteamDependencies {
  readonly loadSteamworks?: () => Promise<SteamworksModule>;
}
/**
 * InitializeSteam.
 * @param deps - Input parameter.
 */
export async function initializeSteam(deps: SteamDependencies = {}): Promise<void> {
  configureSteamLogging(app);
  let steamworksModule: SteamworksModule | null = null;
  try {
    steamworksModule = await (
      deps.loadSteamworks ?? (() => import('steamworks.js') as unknown as Promise<SteamworksModule>)
    )();
  } catch (error) {
    Logger.warn('[steam] steamworks.js could not be loaded:', error);
  }
  const steam = new SteamManager(steamworksModule);
  const status = steam.init(resolveAppId(process.env));
  if (!status.available) {
    Logger.warn('[steam] unavailable:', status.error);
  }
  const unregisterEvents = registerSteamIpc(steam);
  app.on('before-quit', () => {
    unregisterEvents();
    steam.shutdown();
  });
}
function runtimeDependencies(): MainWindowDependencies {
  return {
    devServerUrl: process.env.VITE_DEV_SERVER_URL,
    isDebug: process.env.ELECTRON_DEBUG === '1',
    rendererIndexPath: join(__dirname, '..', 'dist', 'index.html'),
    preloadPath: join(__dirname, 'preload.cjs'),
  };
}
function configureLogging(): void {
  const production = app.isPackaged;
  const verbose = process.env.ELECTRON_DEBUG === '1' || !app.isPackaged;
  Logger.setProduction(production);
  Logger.setLogLevel(verbose ? LogLevel.DEBUG : LogLevel.ERROR);
  Logger.debug('main-process logging configured', { production, verbose });
}
configureLogging();
void enableSteamOverlay();
const steamInitialization = initializeSteam().catch((error) => {
  Logger.error('[steam] initialization failed:', error);
});
app
  .whenReady()
  .then(async () => {
    await steamInitialization;
    createMainWindow(runtimeDependencies());
    registerAppLifecycle({
      app,
      windowCount: () => BrowserWindow.getAllWindows().length,
      createWindow: () => {
        createMainWindow(runtimeDependencies());
      },
    });
  })
  .catch((error) => {
    Logger.error('Failed to start the Iron Valkyrie main process:', error);
  });
