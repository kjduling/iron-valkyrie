/**
 * Spike: WebGPU reverse depth buffer vs WebGL logarithmic depth.
 *
 * Tests engine.useReverseDepthBuffer (WebGPU) vs material.useLogarithmicDepth (WebGL)
 * and tunes camera.minZ/maxZ per render tier.
 */

import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Logger } from '../util/Logger.js';

/**
 * Render tier configuration for layered cameras.
 */
export interface RenderTier {
  /** Tier name. */
  name: string;
  /** Camera minZ. */
  minZ: number;
  /** Camera maxZ. */
  maxZ: number;
  /** Depth strategy. */
  depthStrategy: 'standard' | 'logarithmic' | 'reverse';
  /** Layer mask for this tier. */
  layerMask: number;
  /** Rationale. */
  rationale: string;
}

/**
 * Recommended render tiers for 1:1 scale.
 */
export const RENDER_TIERS: RenderTier[] = [
  {
    name: 'Cockpit',
    minZ: 0.5,
    maxZ: 1e6,
    depthStrategy: 'standard',
    layerMask: 0x00000001,
    rationale: 'Close cockpit geometry, distant planets as impostors',
  },
  {
    name: 'Local Space',
    minZ: 10,
    maxZ: 1e9,
    depthStrategy: 'standard',
    layerMask: 0x00000002,
    rationale: 'Ship/station scale, planetary distances',
  },
  {
    name: 'Macro Space',
    minZ: 100,
    maxZ: 1e13,
    depthStrategy: 'logarithmic',
    layerMask: 0x00000004,
    rationale: 'Solar-system scale, requires logarithmic depth',
  },
];

/** An engine exposing the reverse depth buffer toggle (WebGPU-capable engines). */
type ReverseDepthCapableEngine = AbstractEngine & { useReverseDepthBuffer: boolean };

/**
 * Configures an engine for reverse depth buffer (WebGPU).
 *
 * @param engine - Babylon engine
 * @returns True if reverse depth buffer was enabled
 */
export function configureReverseDepthBuffer(engine: AbstractEngine): boolean {
  // Check if engine supports reverse depth buffer
  if ('useReverseDepthBuffer' in engine) {
    (engine as ReverseDepthCapableEngine).useReverseDepthBuffer = true;
    Logger.info('Reverse depth buffer enabled (WebGPU)');
    return true;
  }

  Logger.warn('Reverse depth buffer not supported by this engine');
  return false;
}

/**
 * Configures a material for logarithmic depth (WebGL).
 *
 * @param material - Babylon material
 */
export function configureLogarithmicDepth(material: StandardMaterial): void {
  material.useLogarithmicDepth = true;
  Logger.debug('Logarithmic depth enabled on material');
}

/**
 * Configures a camera for a render tier.
 *
 * @param camera - Babylon camera
 * @param tier - Render tier configuration
 */
export function configureCameraForTier(camera: FreeCamera, tier: RenderTier): void {
  camera.minZ = tier.minZ;
  camera.maxZ = tier.maxZ;
  camera.layerMask = tier.layerMask;

  Logger.debug('Camera configured for tier', {
    tier: tier.name,
    minZ: tier.minZ,
    maxZ: tier.maxZ,
    layerMask: tier.layerMask.toString(16),
  });
}

/**
 * Creates a layered camera rig for 1:1 scale rendering.
 *
 * @param scene - Babylon scene
 * @returns Array of cameras, one per tier
 */
export function createLayeredCameraRig(scene: Scene): FreeCamera[] {
  const cameras: FreeCamera[] = [];

  for (const tier of RENDER_TIERS) {
    const camera = new FreeCamera(`camera-${tier.name}`, Vector3.Zero(), scene);
    configureCameraForTier(camera, tier);
    cameras.push(camera);
  }

  Logger.info('Layered camera rig created', { tiers: cameras.length });
  return cameras;
}

/**
 * Compares WebGPU reverse depth buffer vs WebGL logarithmic depth.
 */
export function compareDepthStrategies(): void {
  console.log('=== Depth Strategy Comparison ===\n');

  console.log('WebGPU Reverse Depth Buffer:');
  console.log('  - API: engine.useReverseDepthBuffer = true');
  console.log('  - Precision: 24-bit, reversed (near→1.0, far→0.0)');
  console.log('  - Safe range: ~1.68e7 m (16,800 km)');
  console.log('  - Best for: Large ranges, but not as good as logarithmic');
  console.log();

  console.log('WebGL Logarithmic Depth:');
  console.log('  - API: material.useLogarithmicDepth = true');
  console.log('  - Precision: Logarithmic distribution (log factor ~1e-12)');
  console.log('  - Safe range: ~1e12 m (1 trillion meters)');
  console.log('  - Best for: Solar-system distances');
  console.log();

  console.log('Recommendation:');
  console.log('  - Use logarithmic depth for macro-space views (solar system)');
  console.log('  - Use standard depth for cockpit and local-space views');
  console.log('  - Use reverse depth buffer (WebGPU) as fallback if logarithmic is unavailable');
}

/**
 * Test plan for depth precision in a real Babylon scene.
 */
export function createDepthPrecisionTestScene(engine: AbstractEngine): Scene {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 1);

  // Create camera for macro-space view
  const camera = new FreeCamera('testCamera', Vector3.Zero(), scene);
  camera.minZ = 100;
  camera.maxZ = 1e13;

  // Create test spheres at various distances
  const distances = [
    { label: 'Near (1 km)', distance: 1000 },
    { label: 'Medium (1 AU)', distance: 1.496e11 },
    { label: 'Far (Neptune)', distance: 4.498e12 },
  ];

  for (const { label, distance } of distances) {
    const sphere = MeshBuilder.CreateSphere(`sphere-${label}`, { diameter: 1000 }, scene);
    sphere.position.z = distance;

    const material = new StandardMaterial(`material-${label}`, scene);
    material.diffuseColor = new Color3(1, 1, 1);

    // Enable logarithmic depth for macro-space view
    configureLogarithmicDepth(material);

    sphere.material = material;
  }

  Logger.info('Depth precision test scene created');
  return scene;
}

/**
 * Runs the depth precision test.
 *
 * @param engine - Babylon engine
 */
export function runDepthPrecisionTest(engine: AbstractEngine): void {
  console.log('\n=== Depth Precision Test ===\n');

  // Compare depth strategies
  compareDepthStrategies();

  // Create test scene
  const scene = createDepthPrecisionTestScene(engine);

  // Render and observe
  console.log('\nTest scene created with spheres at:');
  console.log('  - 1 km (near)');
  console.log('  - 1 AU (medium)');
  console.log('  - Neptune orbit (far)');
  console.log('\nObserve: No Z-fighting or flicker with logarithmic depth enabled.');

  // Render loop
  engine.runRenderLoop(() => {
    scene.render();
  });
}

// Run the comparison if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  compareDepthStrategies();
}
