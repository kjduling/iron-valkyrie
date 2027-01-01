/**
 * Browser entry point: creates the engine/scene, wires preview controls and
 * the render loop, and surfaces a fatal overlay when no renderer is available.
 */
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Scene } from '@babylonjs/core/scene';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { DoubleVector3 } from './render/DoubleVector3.js';
import '@babylonjs/core/Debug/debugLayer';
import { Logger, LogLevel } from './util/Logger.js';
import { isDebugEnabled } from './DebugMode.js';
import { EngineFactory } from './engine/EngineFactory.js';
import { WebGpuEngineCandidate } from './engine/WebGpuEngineCandidate.js';
import { WebGlEngineCandidate } from './engine/WebGlEngineCandidate.js';
import { createPlaceholderLight } from './render/SceneFactory.js';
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

  // Layered camera rig: 4 tier cameras in scene.activeCameras.
  const cameraRig = createLayeredCameraRig(scene);

  // Manual input handling: WASD keys + mouse movement drive the rig directly.
  // This avoids Babylon's multi-camera input processing issues.
  const keysPressed = new Set<string>();
  const mouseSensitivity = 0.002;
  let isPointerLocked = false;
  const moveSpeed = 10; // units per frame

  canvas.addEventListener('click', () => {
    Logger.debug('Canvas clicked — requesting pointer lock');
    const result = canvas.requestPointerLock() as unknown;
    if (result instanceof Promise) {
      result.catch((reason: unknown) => {
        Logger.warn('Pointer lock request rejected', reason);
      });
    }
  });

  document.addEventListener('pointerlockchange', () => {
    isPointerLocked = document.pointerLockElement === canvas;
    Logger.debug('Pointer lock changed', { locked: isPointerLocked });
  });

  document.addEventListener('keydown', (ev) => {
    if (isPointerLocked) keysPressed.add(ev.code);
  });

  document.addEventListener('keyup', (ev) => {
    keysPressed.delete(ev.code);
  });

  document.addEventListener('mousemove', (ev) => {
    if (!isPointerLocked) return;
    // Rotate the rig based on mouse movement.
    const yaw = -ev.movementX * mouseSensitivity;
    const pitch = -ev.movementY * mouseSensitivity;
    // Apply yaw around Y axis, then pitch around local X axis.
    const yawQuat = Quaternion.RotationAxis(Vector3.Up(), yaw);
    const pitchQuat = Quaternion.RotationAxis(Vector3.Right(), pitch);
    cameraRig.masterRotation = yawQuat.multiply(cameraRig.masterRotation);
    cameraRig.masterRotation = pitchQuat.multiply(cameraRig.masterRotation);
  });

  createPlaceholderLight(scene);
  const starfield: IStarfield = createStarfield(scene);
  const sun: ISun = createSun(scene);
  const mercury: IMercury = createMercury(scene);

  // Floating origin: entities carry true float64 positions synced as
  // camera-relative offsets. Movement is fed manually via moveCamera().
  const floatingOrigin = createFloatingOriginManager(scene, cameraRig.macroCamera);
  // Start the camera 600 units away from the sun so it's visible (sun radius ~116).
  floatingOrigin.setCameraPosition(new DoubleVector3(0, 0, -600));
  floatingOrigin.register(sun as unknown as ISpatialEntity);
  floatingOrigin.register(mercury as unknown as ISpatialEntity);

  // Spike: impostor batching benchmark. Toggle with B (technique) and
  // G (log results); see design/Notes.md batching section.
  const benchmark = new ImpostorBenchmark(scene);
  let benchmarkTechnique: BenchmarkTechnique = 'thinInstance';
  benchmark.setTechnique(benchmarkTechnique);
  let benchmarkStart = 0;

  engine.runRenderLoop(() => {
    // Process WASD movement if pointer is locked.
    if (isPointerLocked) {
      const forward = Vector3.Forward();
      const right = Vector3.Right();
      const moveDelta = Vector3.Zero();

      // Apply rig rotation to movement directions.
      const rotMatrix = Matrix.Identity();
      cameraRig.masterRotation.toRotationMatrix(rotMatrix);
      const rotatedForward = Vector3.TransformNormal(forward, rotMatrix);
      const rotatedRight = Vector3.TransformNormal(right, rotMatrix);

      if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) {
        moveDelta.addInPlace(rotatedForward.scale(moveSpeed));
      }
      if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) {
        moveDelta.addInPlace(rotatedForward.scale(-moveSpeed));
      }
      if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) {
        moveDelta.addInPlace(rotatedRight.scale(-moveSpeed));
      }
      if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) {
        moveDelta.addInPlace(rotatedRight.scale(moveSpeed));
      }

      // Feed movement to floating origin manager.
      if (moveDelta.lengthSquared() > 0) {
        floatingOrigin.moveCamera(new DoubleVector3(moveDelta.x, moveDelta.y, moveDelta.z));
      }
    }

    // Starfield follows the rig's view direction (use macro camera as reference).
    starfield.updateCamera(cameraRig.macroCamera);
    sun.update(engine.getDeltaTime() / 1000);
    mercury.update(engine.getDeltaTime() / 1000);
    benchmark.update(cameraRig.macroCamera);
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
    void (async () => {
      try {
        await import('@babylonjs/inspector');
        await scene.debugLayer.show();
      } catch (error: unknown) {
        Logger.warn('Failed to load the Babylon inspector', error);
      }
    })();
  });
  const overlay = document.getElementById('loading-overlay');
  if (overlay !== null) {
    overlay.classList.add('hidden');
  }
  Logger.info('Engine started');
}
start().catch(showFatalError);
