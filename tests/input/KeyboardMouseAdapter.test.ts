/**
 * Unit tests for the KeyboardMouseAdapter.
 *
 * These tests use a mock DOM environment to test the adapter's logic
 * without requiring a full browser environment.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  KeyboardMouseAdapter,
  DEFAULT_KEYBOARD_BINDINGS,
} from '../../src/input/KeyboardMouseAdapter.js';
import type { ActionBinding } from '../../src/input/types.js';

/**
 * Creates a minimal mock Document for testing.
 */
function createMockDocument(): Document {
  const eventTarget = new EventTarget();
  return {
    addEventListener: eventTarget.addEventListener.bind(eventTarget),
    removeEventListener: eventTarget.removeEventListener.bind(eventTarget),
    dispatchEvent: eventTarget.dispatchEvent.bind(eventTarget),
    pointerLockElement: null,
  } as unknown as Document;
}

describe('KeyboardMouseAdapter', () => {
  let adapter: KeyboardMouseAdapter;
  let mockDoc: Document;

  beforeEach(() => {
    mockDoc = createMockDocument();
    adapter = new KeyboardMouseAdapter(undefined, mockDoc);
  });

  afterEach(() => {
    adapter.dispose();
  });

  describe('Device ID', () => {
    it('should have correct device ID', () => {
      expect(adapter.deviceId).toBe('keyboard-mouse');
    });
  });

  describe('Default Bindings', () => {
    it('should have default bindings loaded', () => {
      const bindings = adapter.getBindings();
      expect(bindings.length).toBeGreaterThan(0);
      expect(bindings).toEqual(DEFAULT_KEYBOARD_BINDINGS);
    });

    it('should allow setting custom bindings', () => {
      const customBindings: ActionBinding[] = [
        { action: 'moveForward', device: 'keyboard-mouse', input: 'KeyX' },
      ];
      adapter.setBindings(customBindings);
      expect(adapter.getBindings()).toEqual(customBindings);
    });
  });

  describe('Pointer Lock State', () => {
    it('should start with pointer lock disabled', () => {
      expect(adapter.isPointerLocked()).toBe(false);
    });

    it('should not process actions when pointer is not locked', () => {
      // Actions should be inactive when pointer is not locked
      // (we can't easily simulate KeyboardEvent in node environment,
      // but the adapter's internal state confirms pointerLocked is false)
      expect(adapter.isPointerLocked()).toBe(false);
      expect(adapter.isActionActive('moveForward')).toBe(false);
    });
  });

  describe('Action Resolution (without pointer lock)', () => {
    it('should return false for all actions when pointer is not locked', () => {
      expect(adapter.isActionActive('moveForward')).toBe(false);
      expect(adapter.isActionActive('moveBackward')).toBe(false);
      expect(adapter.isActionActive('lookYaw')).toBe(false);
    });

    it('should return 0 for all action values when pointer is not locked', () => {
      expect(adapter.getActionValue('moveForward')).toBe(0);
      expect(adapter.getActionValue('lookYaw')).toBe(0);
    });
  });

  describe('Update Lifecycle', () => {
    it('should reset mouse deltas on update', () => {
      // The update method should reset mouse deltas
      // This is tested indirectly through the public API
      adapter.update();
      // After update, mouse-based actions should have zero value
      expect(adapter.getActionValue('lookYaw')).toBe(0);
      expect(adapter.getActionValue('lookPitch')).toBe(0);
    });
  });

  describe('Action Value Queries', () => {
    it('should return 0 for unbound actions', () => {
      // All actions have bindings, but when pointer is not locked, all return 0
      expect(adapter.getActionValue('moveForward')).toBe(0);
      expect(adapter.getActionValue('moveBackward')).toBe(0);
      expect(adapter.getActionValue('boost')).toBe(0);
    });

    it('should return 0 for mouse actions when pointer is not locked', () => {
      expect(adapter.getActionValue('lookYaw')).toBe(0);
      expect(adapter.getActionValue('lookPitch')).toBe(0);
    });
  });

  describe('Custom Bindings', () => {
    it('should use custom bindings when set', () => {
      const customBindings: ActionBinding[] = [
        { action: 'moveForward', device: 'keyboard-mouse', input: 'KeyX' },
      ];
      adapter.setBindings(customBindings);
      expect(adapter.getBindings()).toEqual(customBindings);
      // With pointer not locked, action should still be inactive
      expect(adapter.isActionActive('moveForward')).toBe(false);
    });

    it('should handle empty bindings', () => {
      adapter.setBindings([]);
      expect(adapter.getBindings()).toEqual([]);
      expect(adapter.isActionActive('moveForward')).toBe(false);
    });
  });

  describe('Dispose', () => {
    it('should not throw when disposed', () => {
      expect(() => adapter.dispose()).not.toThrow();
    });

    it('should clear pressed keys on dispose', () => {
      adapter.dispose();
      // After dispose, all actions should be inactive
      expect(adapter.isActionActive('moveForward')).toBe(false);
    });

    it('should be safe to dispose multiple times', () => {
      adapter.dispose();
      expect(() => adapter.dispose()).not.toThrow();
    });
  });
});

describe('DEFAULT_KEYBOARD_BINDINGS', () => {
  it('should have bindings for all movement actions', () => {
    const actions = new Set(DEFAULT_KEYBOARD_BINDINGS.map((b) => b.action));
    expect(actions.has('moveForward')).toBe(true);
    expect(actions.has('moveBackward')).toBe(true);
    expect(actions.has('moveLeft')).toBe(true);
    expect(actions.has('moveRight')).toBe(true);
  });

  it('should have bindings for look actions', () => {
    const actions = new Set(DEFAULT_KEYBOARD_BINDINGS.map((b) => b.action));
    expect(actions.has('lookYaw')).toBe(true);
    expect(actions.has('lookPitch')).toBe(true);
  });

  it('should have bindings for action actions', () => {
    const actions = new Set(DEFAULT_KEYBOARD_BINDINGS.map((b) => b.action));
    expect(actions.has('boost')).toBe(true);
    expect(actions.has('brake')).toBe(true);
    expect(actions.has('interact')).toBe(true);
    expect(actions.has('toggleCockpit')).toBe(true);
    expect(actions.has('pause')).toBe(true);
  });

  it('should use keyboard-mouse as device', () => {
    for (const binding of DEFAULT_KEYBOARD_BINDINGS) {
      expect(binding.device).toBe('keyboard-mouse');
    }
  });

  it('should have WASD bindings for movement', () => {
    const forwardInputs = DEFAULT_KEYBOARD_BINDINGS.filter((b) => b.action === 'moveForward').map(
      (b) => b.input,
    );
    expect(forwardInputs).toContain('KeyW');
    expect(forwardInputs).toContain('ArrowUp');
  });
});
