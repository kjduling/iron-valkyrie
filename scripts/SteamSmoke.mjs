import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const DEFAULT_APP_ID = 480;
function resolveAppId() {
  const parsed = Number.parseInt(process.env.STEAM_APP_ID ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_APP_ID;
}
async function main() {
  let steamworks;
  try {
    steamworks = require('steamworks.js');
  } catch (error) {
    console.error('[smoke] FAIL steamworks.js failed to load:', error);
    process.exit(1);
  }
  const appId = resolveAppId();
  let client;
  try {
    client = steamworks.init(appId);
  } catch (error) {
    console.error(`[smoke] FAIL Steam init failed for app ${appId}. Is Steam running?`);
    console.error(error);
    process.exit(1);
  }
  const pollUntil = async (query, done, { attempts, intervalMs }) => {
    let result = await query();
    /* eslint-disable no-await-in-loop -- retry poll: sequential BY DESIGN.
           Each attempt must settle (and the interval must elapse) before the next
           query fires; Promise.all over attempts would defeat the polling. */
    for (let attempt = 0; !done(result) && attempt < attempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
      result = await query();
    }
    /* eslint-enable no-await-in-loop */
    return result;
  };
  const ok = (message) => console.log(`[smoke] OK   ${message}`);
  const step = async (label, run) => {
    try {
      await run();
      return true;
    } catch (error) {
      console.error(`[smoke] FAIL ${label}:`, error?.message ?? error);
      process.exitCode = 1;
      return false;
    }
  };
  const steamId = client.localplayer.getSteamId().steamId64.toString();
  ok(`initialized app ${appId} as ${client.localplayer.getName()} (${steamId})`);
  await step('register steam callbacks', async () => {
    const handles = [client.callback.register(5, () => {}), client.callback.register(6, () => {})];
    for (const handle of handles) handle.disconnect();
    ok('LobbyChatUpdate + P2PSessionRequest registered and disconnected');
  });
  let lobby;
  const created = await step('create public lobby', async () => {
    lobby = await client.matchmaking.createLobby(2, 4);
    ok(`created lobby ${lobby.id}`);
  });
  if (created) {
    await step('set lobby metadata', async () => {
      lobby.setData('serverName', 'iron-valkyrie-smoke');
      lobby.setData('owner', client.localplayer.getName());
      lobby.setData('isPrivate', 'false');
      lobby.setData('projectTag', 'iron-valkyrie');
      ok('serverName/owner/isPrivate/projectTag written');
    });
    await step('list lobbies', async () => {
      const containsLobby = (entries) => entries.some((entry) => entry.id === lobby.id);
      const lobbies = await pollUntil(() => client.matchmaking.getLobbies(), containsLobby, {
        attempts: 10,
        intervalMs: 200,
      });
      if (!containsLobby(lobbies)) {
        const seen = lobbies.map((entry) => entry.id.toString()).join(', ') || 'none';
        throw new Error(
          `created lobby ${lobby.id} missing from getLobbies() after retries (saw: ${seen})`,
        );
      }
      ok(`getLobbies returned ${lobbies.length} entr(y/ies), ours included`);
    });
    await step('leave lobby', async () => {
      lobby.leave();
      ok('left lobby');
    });
  }
  await step('auth ticket for web api', async () => {
    const ticket = await client.auth.getAuthTicketForWebApi(steamId);
    const bytes = ticket.getBytes();
    if (bytes.length === 0) throw new Error('ticket was empty');
    ok(`generated ${bytes.length}-byte auth ticket`);
  });
  console.log(
    '[smoke] SKIP p2p loopback — a single client cannot receive its own P2P packets; ' +
      'two-instance verification lives in docs/steam-smoke-test.md Part B.',
  );
  if (process.exitCode) {
    console.error('[smoke] result: FAILED');
  } else {
    ok('result: all checks passed');
  }
  process.exit(process.exitCode ?? 0);
}
void main();
