/**
 * BindingStore: manages binding persistence, validation, and default presets.
 *
 * The BindingStore loads/saves bindings through a pluggable BindingStorage
 * interface, validates them, and provides default presets per device type.
 * It also supports runtime rebinding via a capture-next-input flow.
 */
import type { ActionBinding, BindingStorage, SerializedBindings, SemanticAction } from './types.js';
import { ALL_SEMANTIC_ACTIONS } from './types.js';
import { DEFAULT_KEYBOARD_BINDINGS } from './KeyboardMouseAdapter.js';

/** Default binding presets keyed by device type. */
const DEFAULT_PRESETS: Record<string, readonly ActionBinding[]> = {
  'keyboard-mouse': DEFAULT_KEYBOARD_BINDINGS,
};

/**
 * In-memory storage for testing and environments without localStorage.
 */
export class MemoryStorage implements BindingStorage {
  private readonly store: Map<string, SerializedBindings> = new Map();

  public load(device: string): SerializedBindings | null {
    return this.store.get(device) ?? null;
  }

  public save(data: SerializedBindings): void {
    this.store.set(data.device, data);
  }

  public clear(device: string): void {
    this.store.delete(device);
  }
}

/**
 * Manages binding persistence, validation, and default presets.
 */
export class BindingStore {
  private readonly storage: BindingStorage;
  private readonly cache: Map<string, ActionBinding[]> = new Map();

  /**
   * @param storage - The storage backend for persistence.
   */
  constructor(storage: BindingStorage) {
    this.storage = storage;
  }

  /**
   * Loads bindings for a device type, falling back to defaults.
   *
   * @param device - The device type to load bindings for.
   * @returns The bindings for this device.
   */
  public loadBindings(device: string): ActionBinding[] {
    const cached = this.cache.get(device);
    if (cached !== undefined) {
      return cached;
    }

    const stored = this.storage.load(device);
    if (stored !== null && this.validateBindings(stored.bindings)) {
      const bindings = [...stored.bindings];
      this.cache.set(device, bindings);
      return bindings;
    }

    // Fall back to defaults.
    const defaults = this.getDefaults(device);
    this.cache.set(device, defaults);
    return defaults;
  }

  /**
   * Saves bindings for a device type.
   *
   * @param device - The device type.
   * @param bindings - The bindings to save.
   */
  public saveBindings(device: string, bindings: readonly ActionBinding[]): void {
    const data: SerializedBindings = { device, bindings: [...bindings] };
    this.storage.save(data);
    this.cache.set(device, [...bindings]);
  }

  /**
   * Resets bindings for a device type to defaults.
   *
   * @param device - The device type to reset.
   */
  public resetToDefaults(device: string): void {
    const defaults = this.getDefaults(device);
    this.saveBindings(device, defaults);
  }

  /**
   * Resets all bindings for a device type and clears storage.
   *
   * @param device - The device type to clear.
   */
  public clearBindings(device: string): void {
    this.storage.clear(device);
    this.cache.delete(device);
  }

  /**
   * Gets the default bindings for a device type.
   *
   * @param device - The device type.
   * @returns The default bindings, or an empty array if no preset exists.
   */
  public getDefaults(device: string): ActionBinding[] {
    const preset = DEFAULT_PRESETS[device];
    return preset !== undefined ? [...preset] : [];
  }

  /**
   * Rebinds an action to a new input.
   *
   * Removes any existing binding for the action on this device and adds
   * the new one. Returns the updated bindings.
   *
   * @param device - The device type.
   * @param action - The semantic action to rebind.
   * @param input - The new input identifier.
   * @returns The updated bindings.
   */
  public rebind(device: string, action: SemanticAction, input: string): ActionBinding[] {
    const current = this.loadBindings(device);
    // Remove existing bindings for this action on this device.
    const filtered = current.filter((b) => !(b.action === action && b.device === device));
    // Add the new binding.
    const newBinding: ActionBinding = { action, device, input };
    const updated = [...filtered, newBinding];
    this.saveBindings(device, updated);
    return updated;
  }

  /**
   * Adds a binding without removing existing ones for the same action.
   *
   * Useful for multi-key bindings (e.g. both W and ArrowUp for moveForward).
   *
   * @param device - The device type.
   * @param action - The semantic action.
   * @param input - The input identifier.
   * @returns The updated bindings.
   */
  public addBinding(device: string, action: SemanticAction, input: string): ActionBinding[] {
    const current = this.loadBindings(device);
    // Avoid duplicates.
    const exists = current.some(
      (b) => b.action === action && b.device === device && b.input === input,
    );
    if (exists) {
      return current;
    }
    const newBinding: ActionBinding = { action, device, input };
    const updated = [...current, newBinding];
    this.saveBindings(device, updated);
    return updated;
  }

  /**
   * Removes a binding.
   *
   * @param device - The device type.
   * @param action - The semantic action.
   * @param input - The input identifier.
   * @returns The updated bindings.
   */
  public removeBinding(device: string, action: SemanticAction, input: string): ActionBinding[] {
    const current = this.loadBindings(device);
    const updated = current.filter(
      (b) => !(b.action === action && b.device === device && b.input === input),
    );
    this.saveBindings(device, updated);
    return updated;
  }

  /**
   * Validates a list of bindings.
   *
   * Checks that all actions are valid semantic actions and that no
   * duplicate (action, device, input) triples exist.
   *
   * @param bindings - The bindings to validate.
   * @returns `true` if all bindings are valid.
   */
  public validateBindings(bindings: readonly ActionBinding[]): boolean {
    const seen = new Set<string>();
    for (const binding of bindings) {
      // Check that the action is a valid semantic action.
      if (!ALL_SEMANTIC_ACTIONS.includes(binding.action)) {
        return false;
      }
      // Check for duplicates.
      const key = `${binding.action}:${binding.device}:${binding.input}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
    }
    return true;
  }

  /**
   * Finds conflicts where the same input is bound to multiple actions.
   *
   * @param bindings - The bindings to check.
   * @returns A map of input identifiers to the actions they are bound to.
   */
  public findConflicts(bindings: readonly ActionBinding[]): Map<string, SemanticAction[]> {
    const inputToActions: Map<string, SemanticAction[]> = new Map();
    for (const binding of bindings) {
      const key = `${binding.device}:${binding.input}`;
      const existing = inputToActions.get(key);
      if (existing !== undefined) {
        existing.push(binding.action);
      } else {
        inputToActions.set(key, [binding.action]);
      }
    }
    // Filter to only entries with more than one action.
    const conflicts: Map<string, SemanticAction[]> = new Map();
    for (const [key, actions] of inputToActions) {
      if (actions.length > 1) {
        conflicts.set(key, actions);
      }
    }
    return conflicts;
  }
}
