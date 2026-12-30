import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export function appBuildTargets() {
  return [
    { name: 'main', entryPoint: 'electron/Main.ts' },
    { name: 'preload', entryPoint: 'electron/Preload.ts' },
  ].map(({ name, entryPoint }) => ({
    entryPoints: [join(root, entryPoint)],
    outfile: join(root, 'dist-electron', `${name}.cjs`),
    bundle: true,
    external: ['electron', 'steamworks.js'],
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    sourcemap: true,
    logLevel: 'info',
  }));
}
