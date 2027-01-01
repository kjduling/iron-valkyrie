/**
 * Render layer bitmask constants for the layered camera rig.
 *
 * Each layer corresponds to a distance tier rendered by a dedicated camera
 * in scene.activeCameras. Every mesh in the scene MUST have its layerMask
 * explicitly assigned to one of these constants — Babylon's default
 * (0x0FFFFFFF) would cause a mesh to render in every camera.
 *
 * @see design/Notes.md Part 2 — Layered Camera Frustums
 */

/**
 * Render layer bitmask constants.
 *
 * - SKYBOX: Starfield / Milky Way backdrop (infinite distance)
 * - MACRO: Stars, planets, moons, orbit lines (solar-system scale)
 * - LOCAL: Nearby ships, stations, asteroids (local space)
 * - COCKPIT: Player cockpit, HUD elements, pilot hands
 */
export const RenderLayers = {
  SKYBOX: 0x00000001,
  MACRO: 0x00000002,
  LOCAL: 0x00000004,
  COCKPIT: 0x00000008,
} as const;

/** Type representing a valid render layer value. */
export type RenderLayer = (typeof RenderLayers)[keyof typeof RenderLayers];

/**
 * Returns a bitmask that includes all render layers.
 * Useful for cameras or systems that need to see everything.
 *
 * @returns Combined bitmask of all layers.
 */
export function allRenderLayers(): number {
  return RenderLayers.SKYBOX | RenderLayers.MACRO | RenderLayers.LOCAL | RenderLayers.COCKPIT;
}
