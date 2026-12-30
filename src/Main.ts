/**
 * Browser entry point: creates the engine/scene, wires preview controls and
 * the render loop, and surfaces a fatal overlay when no renderer is available.
 */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Scene } from '@babylonjs/core/scene';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import '@babylonjs/core/Debug/debugLayer';
import { Logger, LogLevel } from './util/Logger.js';
import { isDebugEnabled } from './DebugMode.js';
import { EngineFactory } from './engine/EngineFactory.js';
import { WebGpuEngineCandidate } from './engine/WebGpuEngineCandidate.js';
import { WebGlEngineCandidate } from './engine/WebGlEngineCandidate.js';
import { createPlaceholderLight, createPreviewCamera } from './render/SceneFactory.js';
import { createStarfield } from './render/Starfield.js';
import { createSun } from './render/Sun.js';
import { createMercury } from './render/Mercury.js';
import type { IStarfield } from './render/IStarfield.js';
import type { ISun } from './render/ISun.js';
import type { IMercury } from './render/IMercury.js';

/**
 * Locates the render canvas in the document.
 *
 * @returns The `#renderCanvas` element.
 * @throws {TypeError} If the element is missing or not a canvas.
 */
function getCanvas(): HTMLCanvasElement {
  const canvas = document.getElementById('renderCanvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new TypeError('Render canvas #renderCanvas not found in document');
  }
  return canvas;
}

/**
 * Replaces the loading overlay with a user-facing fatal error panel.
 *
 * @param error - The failure that prevented the renderer from starting.
 */
function showFatalError(error: unknown): void {
  Logger.error('No rendering engine could start on this device', error);
  const overlay = document.getElementById('loading-overlay');
  if (overlay !== null) {
    overlay.classList.add('hidden');
  }
  const panel = document.createElement('div');
  panel.id = 'fatal-error';
  const heading = document.createElement('h1');
  heading.textContent = 'Iron Valkyrie cannot start';
  const message = document.createElement('p');
  message.textContent =
    'This browser or device supports neither WebGPU nor WebGL 2, so the 3D ' +
    'renderer cannot start. Try an up-to-date Chrome, Edge, Firefox, or Safari ' +
    'with hardware acceleration enabled.';
  const detail = document.createElement('p');
  detail.className = 'fatal-error-detail';
  detail.textContent = `Details: ${error instanceof Error ? error.message : String(error)}`;
  panel.append(heading, message, detail);
  document.body.appendChild(panel);
}

/**
 * Boots the renderer: picks an engine, builds the scene, and runs the loop.
 */
async function start(): Promise<void> {
  Logger.setProduction(import.meta.env.PROD);
  Logger.setLogLevel(import.meta.env.DEV ? LogLevel.DEBUG : LogLevel.ERROR);
  Logger.info('Iron Valkyrie booting');
  const canvas = getCanvas();
  const engineFactory = new EngineFactory([
    new WebGpuEngineCandidate(),
    new WebGlEngineCandidate(),
  ]);
  let engine: AbstractEngine;
  try {
    engine = await engineFactory.create(canvas);
  } catch (error) {
    showFatalError(error);
    return;
  }
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 1);
  const camera = createPreviewCamera(scene);
  createPlaceholderLight(scene);
  const starfield: IStarfield = createStarfield(scene);
  starfield.updateCamera(camera);
  const sun: ISun = createSun(scene);
  const mercury: IMercury = createMercury(scene);
  engine.runRenderLoop(() => {
    starfield.updateCamera(camera);
    sun.update(engine.getDeltaTime() / 1000);
    mercury.update(engine.getDeltaTime() / 1000);
    scene.render();
  });
  window.addEventListener('resize', () => {
    engine.resize();
  });
  window.addEventListener('keydown', (ev) => {
    if (!(ev.shiftKey && ev.ctrlKey && ev.altKey && ev.code === 'KeyI')) {
      return;
    }
    if (import.meta.env.PROD && !isDebugEnabled()) {
      return;
    }
    if (scene.debugLayer.isVisible()) {
      scene.debugLayer.hide();
      return;
    }
    import('@babylonjs/inspector')
      .then(() => scene.debugLayer.show())
      .catch((error: unknown) => {
        Logger.warn('Failed to load the Babylon inspector', error);
      });
  });
  const overlay = document.getElementById('loading-overlay');
  if (overlay !== null) {
    overlay.classList.add('hidden');
  }
  Logger.info('Engine started');
}
start().catch(showFatalError);
