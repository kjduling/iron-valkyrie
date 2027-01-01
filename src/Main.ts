/**
 * Browser entry point: creates the engine/scene, wires preview controls and
 * the render loop, and surfaces a fatal overlay when no renderer is available.
 */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Scene } from '@babylonjs/core/scene';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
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
import { createFloatingOriginManager } from './render/FloatingOriginManager.js';
import { createLayeredCameraRig } from './render/LayeredCameraRig.js';
import {
  ImpostorBenchmark,
  BENCHMARK_CONSTANTS,
  type BenchmarkTechnique,
} from './render/ImpostorBenchmark.js';
import { IMPOSTOR_BATCH_CONSTANTS } from './render/ImpostorBatch.js';
import type { IStarfield } from './render/IStarfield.js';
import type { ISun } from './render/ISun.js';
import type { IMercury } from './render/IMercury.js';
import type { ISpatialEntity } from './render/ISpatialEntity.js';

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

  // Input camera: handles WASD/mouse but is NOT in scene.activeCameras.
  // Its position drives the floating origin; its rotation drives the rig.
  const inputCamera = createPreviewCamera(scene);
  inputCamera.layerMask = IMPOSTOR_BATCH_CONSTANTS.allLayerMask;

  // Layered camera rig: 4 tier cameras in scene.activeCameras.
  const cameraRig = createLayeredCameraRig(scene);

  createPlaceholderLight(scene);
  const starfield: IStarfield = createStarfield(scene);
  const sun: ISun = createSun(scene);
  const mercury: IMercury = createMercury(scene);

  // Floating origin: tracks the input camera's position delta; entities
  // carry true float64 positions synced as camera-relative offsets.
  const floatingOrigin = createFloatingOriginManager(scene, inputCamera);
  floatingOrigin.register(sun as unknown as ISpatialEntity);
  floatingOrigin.register(mercury as unknown as ISpatialEntity);

  // Spike: impostor batching benchmark. Toggle with B (technique) and
  // G (log results); see design/Notes.md batching section.
  const benchmark = new ImpostorBenchmark(scene);
  let benchmarkTechnique: BenchmarkTechnique = 'thinInstance';
  benchmark.setTechnique(benchmarkTechnique);
  let benchmarkStart = 0;

  engine.runRenderLoop(() => {
    // Feed input camera orientation into the rig before rendering.
    // FreeCamera uses Euler rotation by default; convert to quaternion.
    if (inputCamera.rotationQuaternion) {
      cameraRig.masterRotation.copyFrom(inputCamera.rotationQuaternion);
    } else {
      Quaternion.FromEulerVectorToRef(inputCamera.rotation, cameraRig.masterRotation);
    }
    // Starfield follows the input camera's view direction.
    starfield.updateCamera(inputCamera);
    sun.update(engine.getDeltaTime() / 1000);
    mercury.update(engine.getDeltaTime() / 1000);
    benchmark.update(inputCamera);
    if (benchmark.isRunning) {
      const elapsed = (performance.now() - benchmarkStart) / 1000;
      if (elapsed >= BENCHMARK_CONSTANTS.sampleSeconds) {
        benchmark.endSampling();
        Logger.info('Impostor benchmark result', benchmark.collectResult());
      }
    }
    scene.render();
  });
  window.addEventListener('resize', () => {
    engine.resize();
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyB') {
      benchmarkTechnique = benchmarkTechnique === 'thinInstance' ? 'spriteManager' : 'thinInstance';
      benchmark.setTechnique(benchmarkTechnique);
      Logger.info('Impostor benchmark technique switched', { technique: benchmarkTechnique });
      return;
    }
    if (ev.code === 'KeyG') {
      benchmark.beginSampling();
      benchmarkStart = performance.now();
      Logger.info('Impostor benchmark sampling started', {
        technique: benchmarkTechnique,
        impostors: benchmark.impostorCount,
      });
      return;
    }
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
