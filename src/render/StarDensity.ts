/**
 * Star catalog density presets used by the starfield renderer.
 *
 * - `'dense'` — every catalog star (down to magnitude 8.5).
 * - `'sparse'` — only the brightest stars (down to magnitude 6.35).
 */
export type StarDensity = 'sparse' | 'dense';
