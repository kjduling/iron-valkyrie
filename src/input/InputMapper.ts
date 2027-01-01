/**
 * InputMapper: resolves semantic actions from registered device adapters.
 *
 * The InputMapper is the central query point for controllers. Instead of
 * checking raw key codes, controllers ask the mapper for semantic actions:
 *
 * ```ts
 * if (inputMapper.isActionActive('moveForward')) { ... }
 * ```
 *
 * Adapters are pluggable — adding a new device type requires only a new
 * adapter class, no changes to the mapper or controllers.
 */
import type { ActionBinding, InputAdapter, SemanticAction } from './types.js';

/**
 * Resolves semantic actions from registered device adapters.
 *
 * Each frame, call `update()` to let adapters process accumulated events,
 * then query actions via `isActionActive()` or `getActionValue()`.
 */
export class InputMapper {
  /** Registered adapters keyed by device ID. */
  private readonly adapters: Map<string, InputAdapter> = new Map();

  /** Current bindings keyed by device ID. */
  private readonly bindings: Map<string, readonly ActionBinding[]> = new Map();

  /**
   * Registers a device adapter with the mapper.
   *
   * @param adapter - The adapter to register.
   * @throws {Error} If an adapter with the same deviceId is already registered.
   */
  public registerAdapter(adapter: InputAdapter): void {
    if (this.adapters.has(adapter.deviceId)) {
      throw new Error(`Adapter already registered: ${adapter.deviceId}`);
    }
    this.adapters.set(adapter.deviceId, adapter);
  }

  /**
   * Unregisters a device adapter and removes its bindings.
   *
   * @param deviceId - The device ID to unregister.
   */
  public unregisterAdapter(deviceId: string): void {
    const adapter = this.adapters.get(deviceId);
    if (adapter !== undefined) {
      adapter.dispose();
      this.adapters.delete(deviceId);
    }
    this.bindings.delete(deviceId);
  }

  /**
   * Sets the bindings for a device type.
   *
   * @param deviceId - The device type.
   * @param bindings - The bindings for this device.
   */
  public setBindings(deviceId: string, bindings: readonly ActionBinding[]): void {
    this.bindings.set(deviceId, bindings);
  }

  /**
   * Gets the current bindings for a device type.
   *
   * @param deviceId - The device type.
   * @returns The bindings, or an empty array if none are set.
   */
  public getBindings(deviceId: string): readonly ActionBinding[] {
    return this.bindings.get(deviceId) ?? [];
  }

  /**
   * Calls `update()` on all registered adapters.
   *
   * Must be called once per frame before querying actions.
   */
  public update(): void {
    for (const adapter of this.adapters.values()) {
      adapter.update();
    }
  }

  /**
   * Returns whether the given semantic action is active on any registered adapter.
   *
   * @param action - The semantic action to query.
   * @returns `true` if any adapter reports the action as active.
   */
  public isActionActive(action: SemanticAction): boolean {
    for (const adapter of this.adapters.values()) {
      if (adapter.isActionActive(action)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns the analog value for the given semantic action from any adapter.
   *
   * Returns the maximum absolute value across all adapters, preserving sign.
   * For digital actions, this is 1.0 when active and 0.0 when inactive.
   *
   * @param action - The semantic action to query.
   * @returns The analog value.
   */
  public getActionValue(action: SemanticAction): number {
    let maxAbs = 0;
    let result = 0;
    for (const adapter of this.adapters.values()) {
      const value = adapter.getActionValue(action);
      if (Math.abs(value) > maxAbs) {
        maxAbs = Math.abs(value);
        result = value;
      }
    }
    return result;
  }

  /**
   * Returns all registered adapter device IDs.
   */
  public getAdapterIds(): string[] {
    return [...this.adapters.keys()];
  }

  /**
   * Disposes all adapters and clears all state.
   */
  public dispose(): void {
    for (const adapter of this.adapters.values()) {
      adapter.dispose();
    }
    this.adapters.clear();
    this.bindings.clear();
  }
}
