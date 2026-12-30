/**
 * Preload bridge exposing a minimal, safe API to the renderer.
 */
import { contextBridge, ipcRenderer } from 'electron';
import {
  SteamIpc,
  type FindSessionsOptions,
  type HostOptions,
  type SteamBridge,
  type SteamEvent,
} from '../src/net/SteamworksIntegration.js';
import type { ElectronInfo } from './ElectronInfo.js';
declare global {
  interface Window {
    electronInfo: ElectronInfo;
    steam: SteamBridge;
  }
}
contextBridge.exposeInMainWorld('electronInfo', {
  platform: process.platform,
  electronVersion: process.versions.electron,
} satisfies ElectronInfo);
const steamBridge: SteamBridge = {
  getStatus: () => ipcRenderer.invoke(SteamIpc.status),
  hostSession: (options?: HostOptions) => ipcRenderer.invoke(SteamIpc.host, options),
  findSessions: (options?: FindSessionsOptions) =>
    ipcRenderer.invoke(SteamIpc.findSessions, options),
  joinSession: (lobbyId: string) => ipcRenderer.invoke(SteamIpc.join, lobbyId),
  leaveSession: () => ipcRenderer.invoke(SteamIpc.leave),
  sendToLobby: (data: Uint8Array) => ipcRenderer.invoke(SteamIpc.send, Array.from(data)),
  getAuthTicket: () => ipcRenderer.invoke(SteamIpc.authTicket),
  onEvent: (callback: (event: SteamEvent) => void) => {
    const listener = (_ipcEvent: unknown, event: SteamEvent): void => {
      callback(event);
    };
    ipcRenderer.on(SteamIpc.events, listener);
    return () => {
      ipcRenderer.removeListener(SteamIpc.events, listener);
    };
  },
};
contextBridge.exposeInMainWorld('steam', steamBridge);
