/**
 * Factory helpers for the placeholder preview scene (camera and light).
 */
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { Logger } from '../util/Logger.js';

/** Tuning constants for the preview camera and placeholder light. */
export const PREVIEW_CONSTANTS = {
  cameraName: 'previewCamera',
  lightName: 'previewLight',
  cameraStart: { x: 0, y: 0, z: -600 },
  cameraSpeed: 10,
  keyCodes: {
    up: [38, 87],
    down: [40, 83],
    left: [37, 65],
    right: [39, 68],
  },
  lightIntensity: 0.6,
} as const;
/**
 * Creates the free-fly preview camera and wires keyboard/mouse controls.
 *
 * @param scene - Scene that will own the camera.
 * @returns The configured preview camera.
 */
export function createPreviewCamera(scene: Scene): FreeCamera {
  Logger.trace('SceneFactory.createPreviewCamera');
  const { cameraStart } = PREVIEW_CONSTANTS;
  const camera = new FreeCamera(
    PREVIEW_CONSTANTS.cameraName,
    new Vector3(cameraStart.x, cameraStart.y, cameraStart.z),
    scene,
  );
  camera.speed = PREVIEW_CONSTANTS.cameraSpeed;
  camera.keysUp = [...PREVIEW_CONSTANTS.keyCodes.up];
  camera.keysDown = [...PREVIEW_CONSTANTS.keyCodes.down];
  camera.keysLeft = [...PREVIEW_CONSTANTS.keyCodes.left];
  camera.keysRight = [...PREVIEW_CONSTANTS.keyCodes.right];
  const canvas = scene.getEngine().getRenderingCanvas();
  if (!canvas) {
    Logger.debug('SceneFactory: no rendering canvas — preview controls not attached');
    return camera;
  }
  camera.attachControl(true);
  canvas.addEventListener('click', () => {
    Logger.debug('SceneFactory: canvas clicked — requesting pointer lock');
    const result = canvas.requestPointerLock() as unknown;
    if (result instanceof Promise) {
      result.catch((reason: unknown) => {
        Logger.warn('SceneFactory: pointer lock request rejected', reason);
      });
    }
  });
  Logger.debug('SceneFactory: preview controls attached', {
    keys: 'WASD + arrows',
    mouse: 'click for pointer lock',
  });
  return camera;
}
/**
 * Creates a soft hemispheric light so the preview scene is not unlit.
 *
 * @param scene - Scene that will own the light.
 * @returns The configured placeholder light.
 */
export function createPlaceholderLight(scene: Scene): HemisphericLight {
  Logger.trace('SceneFactory.createPlaceholderLight');
  const light = new HemisphericLight(PREVIEW_CONSTANTS.lightName, new Vector3(0, 1, 0), scene);
  light.intensity = PREVIEW_CONSTANTS.lightIntensity;
  Logger.debug('SceneFactory: placeholder light created', {
    name: light.name,
    intensity: light.intensity,
  });
  return light;
}
