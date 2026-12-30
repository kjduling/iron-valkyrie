import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { context } from 'esbuild';
import electronBinary from 'electron';
import { createServer } from 'vite';
import { appBuildTargets, root } from './ElectronBuild.mjs';
process.env.ELECTRON_DEV = '1';
let electron = null;
const vite = await createServer({
  root,
  cacheDir: join(root, 'node_modules', '.vite-electron', String(process.pid)),
});
await vite.listen();
const devServerUrl = vite.resolvedUrls?.local?.[0];
if (!devServerUrl) {
  throw new Error('Could not resolve the Vite dev server URL.');
}
console.log(`  renderer   ${devServerUrl}`);
function launchElectron() {
  const child = spawn(electronBinary, ['.'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, VITE_DEV_SERVER_URL: devServerUrl },
  });
  child.on('close', () => {
    if (electron === child) {
      electron = null;
    }
  });
  electron = child;
}
let relaunchTimer;
function scheduleRelaunch() {
  clearTimeout(relaunchTimer);
  relaunchTimer = setTimeout(() => {
    electron?.kill();
    launchElectron();
  }, 100);
}
await Promise.all(
  appBuildTargets().map(async (options) => {
    const buildContext = await context({
      ...options,
      plugins: [
        {
          name: 'relaunch-electron',
          setup(build) {
            build.onEnd((result) => {
              if (result.errors.length === 0) {
                scheduleRelaunch();
              }
            });
          },
        },
      ],
    });
    await buildContext.watch();
  }),
);
function shutdown() {
  clearTimeout(relaunchTimer);
  electron?.kill();
}
process.on('exit', () => electron?.kill());
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    shutdown();
    await vite.close();
    process.exit(0);
  });
}
