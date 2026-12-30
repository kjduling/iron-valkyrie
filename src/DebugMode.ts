/**
 * Runtime debug-mode detection for the renderer.
 *
 * Debug mode gates developer-only affordances (such as the Babylon
 * inspector hotkey in production builds) without requiring a debug build.
 */

/**
 * Determines whether debug features are enabled for this page load.
 *
 * Debug mode is on when the URL carries a `?debug` or `?dev` query
 * parameter, or when the bundle was built with `VITE_DEBUG=true`.
 *
 * @returns `true` if debug features should be enabled.
 */
export function isDebugEnabled(): boolean {
  const urlParams = new URLSearchParams(globalThis.location.search);
  return urlParams.has('debug') || urlParams.has('dev') || import.meta.env.VITE_DEBUG === 'true';
}
