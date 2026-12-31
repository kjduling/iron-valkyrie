/**
 * Unit tests for the preview scene factory helpers.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import {
  createPlaceholderLight,
  createPreviewCamera,
  PREVIEW_CONSTANTS,
} from '../../src/render/SceneFactory.js';
import { Logger } from '../../src/util/Logger.js';
describe('SceneFactory', () => {
  let engine: NullEngine;
  let scene: Scene;
  beforeAll(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  describe('createPreviewCamera', () => {
    it('creates a configured FreeCamera at the preview start position', () => {
      const camera = createPreviewCamera(scene);
      expect(camera).toBeInstanceOf(FreeCamera);
      expect(camera.name).toBe(PREVIEW_CONSTANTS.cameraName);
      const { cameraStart } = PREVIEW_CONSTANTS;
      expect(camera.position.asArray()).toEqual([cameraStart.x, cameraStart.y, cameraStart.z]);
      expect(camera.speed).toBe(PREVIEW_CONSTANTS.cameraSpeed);
    });
    it('maps WASD and the arrow keys onto the movement keys', () => {
      const camera = createPreviewCamera(scene);
      expect(camera.keysUp).toEqual([...PREVIEW_CONSTANTS.keyCodes.up]);
      expect(camera.keysDown).toEqual([...PREVIEW_CONSTANTS.keyCodes.down]);
      expect(camera.keysLeft).toEqual([...PREVIEW_CONSTANTS.keyCodes.left]);
      expect(camera.keysRight).toEqual([...PREVIEW_CONSTANTS.keyCodes.right]);
      expect(camera.keysUp).toContain(87);
      expect(camera.keysUp).toContain(38);
    });
    it('attaches controls and requests pointer lock on canvas click (DOM path)', () => {
      const addEventListener = vi.fn();
      const requestPointerLock = vi.fn();
      const canvas = { addEventListener, requestPointerLock };
      vi.spyOn(engine, 'getRenderingCanvas').mockReturnValue(
        canvas as unknown as HTMLCanvasElement,
      );
      const attachSpy = vi
        .spyOn(FreeCamera.prototype, 'attachControl')
        .mockImplementation(() => undefined);
      const camera = createPreviewCamera(scene);
      expect(attachSpy).toHaveBeenCalledWith(true);
      expect(addEventListener).toHaveBeenCalledWith('click', expect.any(Function));
      const clickHandler = addEventListener.mock.calls[0][1] as () => void;
      clickHandler();
      expect(requestPointerLock).toHaveBeenCalled();
      expect(camera.name).toBe(PREVIEW_CONSTANTS.cameraName);
    });
    it('logs and swallows a rejected pointer lock request', async () => {
      const addEventListener = vi.fn();
      const requestPointerLock = vi.fn().mockRejectedValue(new Error('pointer lock denied'));
      const canvas = { addEventListener, requestPointerLock };
      vi.spyOn(engine, 'getRenderingCanvas').mockReturnValue(
        canvas as unknown as HTMLCanvasElement,
      );
      vi.spyOn(FreeCamera.prototype, 'attachControl').mockImplementation(() => undefined);
      const warnSpy = vi.spyOn(Logger, 'warn').mockImplementation(() => undefined);
      createPreviewCamera(scene);
      const clickHandler = addEventListener.mock.calls[0][1] as () => void;
      clickHandler();
      await vi.waitFor(() => {
        expect(warnSpy).toHaveBeenCalledWith(
          'SceneFactory: pointer lock request rejected',
          expect.any(Error),
        );
      });
    });
    it('skips control attachment when there is no canvas (NullEngine path)', () => {
      const attachSpy = vi
        .spyOn(FreeCamera.prototype, 'attachControl')
        .mockImplementation(() => undefined);
      createPreviewCamera(scene);
      expect(engine.getRenderingCanvas()).toBeUndefined();
      expect(attachSpy).not.toHaveBeenCalled();
    });
  });
  describe('createPlaceholderLight', () => {
    it('creates a hemispheric light with the placeholder intensity', () => {
      const light = createPlaceholderLight(scene);
      expect(light).toBeInstanceOf(HemisphericLight);
      expect(light.name).toBe(PREVIEW_CONSTANTS.lightName);
      expect(light.intensity).toBe(PREVIEW_CONSTANTS.lightIntensity);
      expect(light.direction.asArray()).toEqual([0, 1, 0]);
    });
  });
});
