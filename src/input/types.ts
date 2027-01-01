/**
 * Core types for the input mapping system.
 *
 * This module is pure TypeScript with no Babylon.js or DOM dependency,
 * making it fully testable in isolation.
 */

/**
 * Semantic actions that controllers query instead of raw key codes.
 *
 * Each action represents a device-agnostic intent (e.g. "move forward")
 * that can be bound to any physical input on any device type.
 */
export type SemanticAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'moveUp'
  | 'moveDown'
  | 'lookYaw'
  | 'lookPitch'
  | 'boost'
  | 'brake'
  | 'interact'
  | 'toggleCockpit'
  | 'pause';

/** All semantic actions in a stable order. */
export const ALL_SEMANTIC_ACTIONS: readonly SemanticAction[] = [
  'moveForward',
  'moveBackward',
  'moveLeft',
  'moveRight',
  'moveUp',
  'moveDown',
  'lookYaw',
  'lookPitch',
  'boost',
  'brake',
  'interact',
  'toggleCockpit',
  'pause',
] as const;

/**
 * A binding that maps a semantic action to a physical input on a device.
 *
 * The `device` field identifies the adapter type (e.g. "keyboard-mouse").
 * The `input` field is the adapter-specific input identifier (e.g. "KeyW",
 * "ArrowUp", "mouseDeltaX").
 */
export interface ActionBinding {
  /** The semantic action this binding triggers. */
  readonly action: SemanticAction;
  /** The device/adapter type (e.g. "keyboard-mouse", "gamepad"). */
  readonly device: string;
  /** The adapter-specific input identifier (e.g. "KeyW", "button:0"). */
  readonly input: string;
}

/**
 * An adapter that translates raw device events into semantic action states.
 *
 * Adapters are registered with the InputMapper and queried each frame.
 * Each adapter owns its own event listeners and internal state.
 */
export interface InputAdapter {
  /** Unique identifier for this adapter type (e.g. "keyboard-mouse"). */
  readonly deviceId: string;

  /**
   * Returns whether the given semantic action is currently active.
   *
   * @param action - The semantic action to query.
   * @returns `true` if the action is active, `false` otherwise.
   */
  isActionActive(action: SemanticAction): boolean;

  /**
   * Returns the analog value for the given semantic action.
   *
   * For digital actions (boolean), this returns 1.0 when active and 0.0
   * when inactive. For analog actions (e.g. lookYaw from mouse delta),
   * this returns the raw analog value.
   *
   * @param action - The semantic action to query.
   * @returns The analog value in the range [-1, 1] or [0, 1].
   */
  getActionValue(action: SemanticAction): number;

  /**
   * Called each frame before action queries. Adapters use this to
   * process accumulated events and reset per-frame state.
   */
  update(): void;

  /**
   * Removes all event listeners and releases resources.
   */
  dispose(): void;
}

/**
 * Persisted binding data that can be serialized to/from storage.
 */
export interface SerializedBindings {
  /** The device type these bindings belong to. */
  readonly device: string;
  /** The list of bindings. */
  readonly bindings: readonly ActionBinding[];
}

/**
 * Storage interface for binding persistence.
 *
 * Abstracted so the BindingStore can work with localStorage, Steam Cloud,
 * or an in-memory store for testing.
 */
export interface BindingStorage {
  /**
   * Loads serialized bindings for a device type.
   *
   * @param device - The device type to load bindings for.
   * @returns The serialized bindings, or `null` if none exist.
   */
  load(device: string): SerializedBindings | null;

  /**
   * Saves serialized bindings for a device type.
   *
   * @param data - The serialized bindings to save.
   */
  save(data: SerializedBindings): void;

  /**
   * Removes all stored bindings for a device type.
   *
   * @param device - The device type to clear.
   */
  clear(device: string): void;
}
