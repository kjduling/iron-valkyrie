/**
 * One catalog star from the bundled starfield data.
 */
export interface StarRecord {
  /** Right ascension in degrees (ICRS, 0–360). */
  raDeg: number;
  /** Declination in degrees (ICRS, −90…+90). */
  decDeg: number;
  /** Apparent visual magnitude; lower values are brighter. */
  magnitude: number;
}
