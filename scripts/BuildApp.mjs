import { build } from 'esbuild';
import { appBuildTargets } from './ElectronBuild.mjs';
await Promise.all(appBuildTargets().map((options) => build(options)));
