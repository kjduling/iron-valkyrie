/**
 * Spike: Camera-anchored rendering prototype.
 *
 * Demonstrates the floating-origin technique in a Babylon scene:
 * 1. Camera stays at (0, 0, 0) in simulation space
 * 2. Entity positions are stored as float64 (DoubleVector3)
 * 3. Entity meshes are written as camera-relative offsets (float32-safe)
 *
 * This prototype creates a simple scene with Mercury orbiting the sun,
 * and demonstrates that camera-anchored rendering prevents vertex jitter
 * even at solar-system distances.
 */

import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { DoubleVector3 } from './DoubleVector3.js';
import { mercuryPositionAtDays1to1, MERCURY_1TO1_CONSTANTS } from './MercuryOrbit1to1.js';

/**
 * Camera-anchored entity: separates simulation position (float64) from
 * Babylon mesh position (float32).
 */
export class CameraAnchoredEntity {
  /** True simulation position in float64 (meters from origin). */
  public readonly worldPosition = new DoubleVector3();

  /** Babylon mesh (position is camera-relative, float32-safe). */
  public mesh: Mesh | null = null;

  /**
   * Updates the mesh position to be camera-relative.
   *
   * @param cameraWorldPos - Camera position in simulation space (float64)
   */
  public updateMeshPosition(cameraWorldPos: DoubleVector3): void {
    if (!this.mesh) return;

    // Compute camera-relative position (float64)
    const relative = this.worldPosition.toCameraRelative(cameraWorldPos);

    // Write to Babylon mesh (float32 conversion happens here)
    this.mesh.position.set(relative.x, relative.y, relative.z);
  }

  /**
   * Disposes the mesh.
   */
  public dispose(): void {
    this.mesh?.dispose(false, true);
    this.mesh = null;
  }
}

/**
 * Camera-anchored scene: manages the floating origin and camera-relative rendering.
 */
export class CameraAnchoredScene {
  /** Babylon scene. */
  public readonly scene: Scene;

  /** Camera (stays at origin in simulation space). */
  public readonly camera: FreeCamera;

  /** Camera position in simulation space (float64). */
  public readonly cameraWorldPos = new DoubleVector3(0, 0, 0);

  /** Sun entity (at origin). */
  public readonly sun: CameraAnchoredEntity;

  /** Mercury entity. */
  public readonly mercury: CameraAnchoredEntity;

  /** Simulation time in days since epoch. */
  private simulationDays = 0;

  /**
   * Creates a camera-anchored scene.
   *
   * @param engine - Babylon engine
   */
  public constructor(engine: AbstractEngine) {
    this.scene = new Scene(engine);
    this.scene.clearColor = new Color4(0, 0, 0, 1);

    // Camera at origin (simulation space)
    this.camera = new FreeCamera('camera', Vector3.Zero(), this.scene);
    this.camera.setTarget(Vector3.Zero());
    this.camera.attachControl(this.scene.getEngine().getRenderingCanvas()!, true);

    // Lighting
    const hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), this.scene);
    hemiLight.intensity = 0.3;

    const sunLight = new PointLight('sunLight', Vector3.Zero(), this.scene);
    sunLight.intensity = 2;
    sunLight.range = 1e12; // Large range for solar-system scale

    // Sun at origin
    this.sun = new CameraAnchoredEntity();
    const sunMesh = MeshBuilder.CreateSphere(
      'sun',
      { diameter: 2 * MERCURY_1TO1_CONSTANTS.radiusM * 10 },
      this.scene,
    );
    const sunMaterial = new StandardMaterial('sunMaterial', this.scene);
    sunMaterial.emissiveTexture = new Texture('textures/2k_sun.jpg', this.scene);
    sunMaterial.emissiveColor = new Color3(1, 1, 1);
    sunMaterial.disableLighting = true;
    sunMesh.material = sunMaterial;
    this.sun.mesh = sunMesh;
    this.sun.worldPosition.x = 0;
    this.sun.worldPosition.y = 0;
    this.sun.worldPosition.z = 0;

    // Mercury
    this.mercury = new CameraAnchoredEntity();
    const mercuryMesh = MeshBuilder.CreateSphere(
      'mercury',
      { diameter: 2 * MERCURY_1TO1_CONSTANTS.radiusM },
      this.scene,
    );
    const mercuryMaterial = new StandardMaterial('mercuryMaterial', this.scene);
    mercuryMaterial.diffuseTexture = new Texture('textures/2k_mercury.jpg', this.scene);
    mercuryMaterial.specularColor = new Color3(0.1, 0.1, 0.1);
    mercuryMesh.material = mercuryMaterial;
    this.mercury.mesh = mercuryMesh;

    // Initial position
    this.updateSimulation(0);
  }

  /**
   * Updates the simulation by a time step.
   *
   * @param dtSeconds - Elapsed time in seconds
   */
  public updateSimulation(dtSeconds: number): void {
    // Advance simulation time (1 second = 1 day for fast demo)
    this.simulationDays += dtSeconds;

    // Update Mercury's position in simulation space (float64)
    const mercuryPos = mercuryPositionAtDays1to1(this.simulationDays);
    this.mercury.worldPosition.copyFrom(mercuryPos);

    // Update mesh positions to be camera-relative
    this.sun.updateMeshPosition(this.cameraWorldPos);
    this.mercury.updateMeshPosition(this.cameraWorldPos);
  }

  /**
   * Moves the camera in simulation space.
   *
   * @param delta - Camera movement in simulation space (float64)
   */
  public moveCamera(delta: DoubleVector3): void {
    this.cameraWorldPos.add(delta);
  }

  /**
   * Renders the scene.
   */
  public render(): void {
    this.scene.render();
  }

  /**
   * Disposes resources.
   */
  public dispose(): void {
    this.sun.dispose();
    this.mercury.dispose();
    this.scene.dispose();
  }
}

/**
 * Creates a camera-anchored scene with Mercury orbiting the sun.
 *
 * @param engine - Babylon engine
 * @returns Camera-anchored scene
 */
export function createCameraAnchoredScene(engine: AbstractEngine): CameraAnchoredScene {
  return new CameraAnchoredScene(engine);
}
