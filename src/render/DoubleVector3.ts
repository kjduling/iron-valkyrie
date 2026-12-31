/**
 * Float64 vector for solar-system-scale simulation positions.
 *
 * JavaScript numbers are IEEE 754 float64 (~15-16 significant digits).
 * Solar-system distances (1 AU = 1.496e11 m) keep sub-meter precision.
 * This class simulates positions in float64 and converts to float32 only
 * for GPU rendering via camera-relative offsets.
 *
 * @see design/Notes.md Part 1 — Floating Origin System
 */

/**
 * A 3D vector using JavaScript's native float64 (IEEE 754 double).
 *
 * Unlike Babylon's Vector3 (which is also float64 on the CPU but gets
 * converted to float32 for GPU upload), this class is explicitly designed
 * for simulation-space positions that must maintain precision across
 * solar-system distances.
 */
export class DoubleVector3 {
  /** X component in simulation space (meters). */
  public x: number;
  /** Y component in simulation space (meters). */
  public y: number;
  /** Z component in simulation space (meters). */
  public z: number;

  /**
   * Creates a new DoubleVector3.
   *
   * @param x - X component (default 0).
   * @param y - Y component (default 0).
   * @param z - Z component (default 0).
   */
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  /**
   * Sets the vector components in place.
   *
   * @param x - New X component.
   * @param y - New Y component.
   * @param z - New Z component.
   * @returns This vector for chaining.
   */
  public set(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }

  /**
   * Adds another vector to this one (mutates in place).
   *
   * @param other - Vector to add.
   * @returns This vector for chaining.
   */
  public add(other: DoubleVector3): this {
    this.x += other.x;
    this.y += other.y;
    this.z += other.z;
    return this;
  }

  /**
   * Subtracts another vector from this one (mutates in place).
   *
   * @param other - Vector to subtract.
   * @returns This vector for chaining.
   */
  public subtract(other: DoubleVector3): this {
    this.x -= other.x;
    this.y -= other.y;
    this.z -= other.z;
    return this;
  }

  /**
   * Scales this vector by a scalar (mutates in place).
   *
   * @param scalar - Scale factor.
   * @returns This vector for chaining.
   */
  public scale(scalar: number): this {
    this.x *= scalar;
    this.y *= scalar;
    this.z *= scalar;
    return this;
  }

  /**
   * Returns the Euclidean distance to another vector.
   *
   * @param other - Target vector.
   * @returns Distance in simulation units.
   */
  public distanceTo(other: DoubleVector3): number {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    const dz = this.z - other.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  /**
   * Returns the magnitude (length) of this vector.
   *
   * @returns Vector length in simulation units.
   */
  public magnitude(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }

  /**
   * Copies values from another DoubleVector3 (mutates in place).
   *
   * @param other - Source vector.
   * @returns This vector for chaining.
   */
  public copyFrom(other: DoubleVector3): this {
    this.x = other.x;
    this.y = other.y;
    this.z = other.z;
    return this;
  }

  /**
   * Returns a new DoubleVector3 with the same values.
   *
   * @returns A clone of this vector.
   */
  public clone(): DoubleVector3 {
    return new DoubleVector3(this.x, this.y, this.z);
  }

  /**
   * Converts to a plain object for GPU rendering.
   *
   * IMPORTANT: This is where float64 → float32 conversion happens.
   * For camera-anchored rendering, subtract the camera position first
   * to keep values within float32 precision range (~1e7 m safe).
   *
   * @returns Plain object with x, y, z components.
   */
  public toVector3(): { x: number; y: number; z: number } {
    return { x: this.x, y: this.y, z: this.z };
  }

  /**
   * Computes the camera-relative position for GPU rendering.
   *
   * This is the core floating-origin technique: subtract the camera's
   * float64 position from this entity's float64 position, then convert
   * to float32 for GPU upload. The result is always within ~1000 units
   * of origin, safe for float32 precision.
   *
   * @param cameraWorldPos - Camera position in simulation space (float64).
   * @returns Camera-relative position as a plain object (float32-safe).
   */
  public toCameraRelative(cameraWorldPos: DoubleVector3): { x: number; y: number; z: number } {
    return {
      x: this.x - cameraWorldPos.x,
      y: this.y - cameraWorldPos.y,
      z: this.z - cameraWorldPos.z,
    };
  }

  /**
   * Returns a string representation for debugging.
   *
   * @returns Debug string.
   */
  public toString(): string {
    return `DoubleVector3(${this.x}, ${this.y}, ${this.z})`;
  }
}

/**
 * Convenience factory function.
 *
 * @param x - X component (default 0).
 * @param y - Y component (default 0).
 * @param z - Z component (default 0).
 * @returns A new DoubleVector3.
 */
export function doubleVector3(x = 0, y = 0, z = 0): DoubleVector3 {
  return new DoubleVector3(x, y, z);
}
