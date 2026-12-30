/**
 * Unit tests for Steamworks integration constants and helpers.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_PLAYERS,
  DEFAULT_STEAM_APP_ID,
  PROJECT_TAG,
  PROJECT_TAG_KEY,
  SteamIpc,
  SteamJoinResult,
  encodeEvent,
  isUsablePersonaName,
  mapJoinFailure,
  resolveAppId,
  usablePersonaName,
  type SteamEvent,
} from '../../src/net/SteamworksIntegration.js';
describe('constants', () => {
  it('defaults to Valve Spacewar with a 16-player lobby cap', () => {
    expect(DEFAULT_STEAM_APP_ID).toBe(480);
    expect(DEFAULT_MAX_PLAYERS).toBe(16);
  });
  it('stamps every hosted lobby with the Iron Valkyrie project tag', () => {
    expect(PROJECT_TAG_KEY).toBe('projectTag');
    expect(PROJECT_TAG).toBe('iron-valkyrie');
  });
  it('names the IPC channels main and preload agree on', () => {
    expect(SteamIpc).toEqual({
      status: 'steam:status',
      host: 'steam:host',
      findSessions: 'steam:find-sessions',
      join: 'steam:join',
      leave: 'steam:leave',
      send: 'steam:send',
      authTicket: 'steam:auth-ticket',
      events: 'steam:event',
    });
  });
});
describe('resolveAppId', () => {
  it('returns the default when env is missing or empty', () => {
    expect(resolveAppId()).toBe(DEFAULT_STEAM_APP_ID);
    expect(resolveAppId({})).toBe(DEFAULT_STEAM_APP_ID);
    expect(resolveAppId({ STEAM_APP_ID: '' })).toBe(DEFAULT_STEAM_APP_ID);
    expect(resolveAppId({ STEAM_APP_ID: '   ' })).toBe(DEFAULT_STEAM_APP_ID);
  });
  it('parses a valid STEAM_APP_ID override', () => {
    expect(resolveAppId({ STEAM_APP_ID: '730' })).toBe(730);
  });
  it('falls back to the default for garbage or non-positive values', () => {
    expect(resolveAppId({ STEAM_APP_ID: 'not-a-number' })).toBe(DEFAULT_STEAM_APP_ID);
    expect(resolveAppId({ STEAM_APP_ID: '-5' })).toBe(DEFAULT_STEAM_APP_ID);
    expect(resolveAppId({ STEAM_APP_ID: '0' })).toBe(DEFAULT_STEAM_APP_ID);
  });
});
describe('mapJoinFailure', () => {
  it('maps numeric Steam result codes', () => {
    expect(mapJoinFailure(1)).toBe(SteamJoinResult.FailedToJoin);
    expect(mapJoinFailure(2)).toBe(SteamJoinResult.CouldNotRetrieveAddress);
    expect(mapJoinFailure(15)).toBe(SteamJoinResult.SessionFull);
    expect(mapJoinFailure(17)).toBe(SteamJoinResult.CouldNotRetrieveAddress);
    expect(mapJoinFailure(34)).toBe(SteamJoinResult.SessionDoesNotExist);
    expect(mapJoinFailure(9999)).toBe(SteamJoinResult.UnknownError);
  });
  it('maps error messages', () => {
    expect(mapJoinFailure(new Error('Lobby is full'))).toBe(SteamJoinResult.SessionFull);
    expect(mapJoinFailure('lobby does not exist')).toBe(SteamJoinResult.SessionDoesNotExist);
    expect(mapJoinFailure('already in a session')).toBe(SteamJoinResult.AlreadyInSession);
    expect(mapJoinFailure('connection timeout')).toBe(SteamJoinResult.CouldNotRetrieveAddress);
    expect(mapJoinFailure('join failed')).toBe(SteamJoinResult.FailedToJoin);
  });
  it('returns UnknownError for undefined or unrecognized input', () => {
    expect(mapJoinFailure(undefined)).toBe(SteamJoinResult.UnknownError);
    expect(mapJoinFailure('something weird')).toBe(SteamJoinResult.UnknownError);
  });
});
describe('persona name helpers', () => {
  it('rejects Steam placeholder names and blanks', () => {
    expect(isUsablePersonaName('[unknown]')).toBe(false);
    expect(isUsablePersonaName('[UNKNOWN PERSON]')).toBe(false);
    expect(isUsablePersonaName('')).toBe(false);
    expect(isUsablePersonaName('   ')).toBe(false);
    expect(isUsablePersonaName(null)).toBe(false);
    expect(isUsablePersonaName(undefined)).toBe(false);
  });
  it('accepts real names, including clan-tag prefixes', () => {
    expect(isUsablePersonaName('[DdS] Kevin')).toBe(true);
    expect(usablePersonaName('  Kevin  ')).toBe('Kevin');
    expect(usablePersonaName('[unknown]')).toBeNull();
  });
});
describe('encodeEvent', () => {
  it('normalizes message-received payloads to plain number arrays', () => {
    const event: SteamEvent = {
      type: 'message-received',
      fromSteamId: '76561198000000000',
      data: [1, 2, 3],
    };
    const encoded = encodeEvent(event);
    expect(encoded).toEqual(event);
    expect(
      Array.isArray(
        (
          encoded as {
            data: number[];
          }
        ).data,
      ),
    ).toBe(true);
  });
  it('converts Uint8Array payloads (as emitted by the pump) to number arrays', () => {
    const event = {
      type: 'message-received',
      fromSteamId: '76561198000000000',
      data: new Uint8Array([1, 2, 3]),
    } as unknown as SteamEvent;
    const encoded = encodeEvent(event) as Extract<
      SteamEvent,
      {
        type: 'message-received';
      }
    >;
    expect(encoded.data).toEqual([1, 2, 3]);
    expect(Array.isArray(encoded.data)).toBe(true);
  });
  it('passes other events through unchanged', () => {
    const event: SteamEvent = { type: 'host-complete', success: true };
    expect(encodeEvent(event)).toBe(event);
  });
});
