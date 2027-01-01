/**
 * Input mapping system: semantic actions, device adapters, and binding persistence.
 *
 * This module provides a device-agnostic input layer that abstracts physical
 * device inputs into semantic actions. Controllers query semantic actions
 * instead of raw key codes, making it trivial to add new device types.
 *
 * @example
 * ```ts
 * const mapper = new InputMapper();
 * const adapter = new KeyboardMouseAdapter();
 * mapper.registerAdapter(adapter);
 *
 * const store = new BindingStore(new MemoryStorage());
 * mapper.setBindings('keyboard-mouse', store.loadBindings('keyboard-mouse'));
 *
 * // Each frame:
 * mapper.update();
 * if (mapper.isActionActive('moveForward')) { ... }
 * ```
 */
export type {
  SemanticAction,
  ActionBinding,
  InputAdapter,
  SerializedBindings,
  BindingStorage,
} from './types.js';
export { ALL_SEMANTIC_ACTIONS } from './types.js';

export { InputMapper } from './InputMapper.js';
export { KeyboardMouseAdapter, DEFAULT_KEYBOARD_BINDINGS } from './KeyboardMouseAdapter.js';
export { BindingStore, MemoryStorage } from './BindingStore.js';
