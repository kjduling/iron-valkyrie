/**
 * Unit tests for the BindingStore.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { BindingStore, MemoryStorage } from '../../src/input/BindingStore.js';
import { DEFAULT_KEYBOARD_BINDINGS } from '../../src/input/KeyboardMouseAdapter.js';
import type { ActionBinding, SemanticAction } from '../../src/input/types.js';

describe('BindingStore', () => {
  let storage: MemoryStorage;
  let store: BindingStore;

  beforeEach(() => {
    storage = new MemoryStorage();
    store = new BindingStore(storage);
  });

  describe('Default Presets', () => {
    it('should return default keyboard bindings', () => {
      const defaults = store.getDefaults('keyboard-mouse');
      expect(defaults.length).toBeGreaterThan(0);
      expect(defaults[0].device).toBe('keyboard-mouse');
    });

    it('should return empty array for unknown device', () => {
      const defaults = store.getDefaults('unknown-device');
      expect(defaults).toEqual([]);
    });

    it('should load defaults when no stored bindings exist', () => {
      const bindings = store.loadBindings('keyboard-mouse');
      expect(bindings).toEqual(DEFAULT_KEYBOARD_BINDINGS);
    });
  });

  describe('Persistence', () => {
    it('should save and load bindings', () => {
      const bindings: ActionBinding[] = [{ action: 'moveForward', device: 'test', input: 'KeyW' }];
      store.saveBindings('test', bindings);
      const loaded = store.loadBindings('test');
      expect(loaded).toEqual(bindings);
    });

    it('should cache loaded bindings', () => {
      const bindings: ActionBinding[] = [{ action: 'moveForward', device: 'test', input: 'KeyW' }];
      store.saveBindings('test', bindings);
      const first = store.loadBindings('test');
      const second = store.loadBindings('test');
      expect(first).toBe(second); // Same reference from cache
    });

    it('should clear bindings', () => {
      store.saveBindings('test', [{ action: 'moveForward', device: 'test', input: 'KeyW' }]);
      store.clearBindings('test');
      const loaded = store.loadBindings('test');
      // Should fall back to defaults (empty for unknown device)
      expect(loaded).toEqual([]);
    });
  });

  describe('Reset to Defaults', () => {
    it('should reset to default bindings', () => {
      store.saveBindings('keyboard-mouse', [
        { action: 'moveForward', device: 'keyboard-mouse', input: 'KeyX' },
      ]);
      store.resetToDefaults('keyboard-mouse');
      const loaded = store.loadBindings('keyboard-mouse');
      expect(loaded).toEqual(DEFAULT_KEYBOARD_BINDINGS);
    });
  });

  describe('Rebinding', () => {
    it('should rebind an action to a new input', () => {
      const updated = store.rebind('keyboard-mouse', 'moveForward', 'KeyX');
      const forwardBindings = updated.filter((b) => b.action === 'moveForward');
      expect(forwardBindings.length).toBe(1);
      expect(forwardBindings[0].input).toBe('KeyX');
    });

    it('should remove old bindings when rebinding', () => {
      const updated = store.rebind('keyboard-mouse', 'moveForward', 'KeyX');
      const forwardBindings = updated.filter((b) => b.action === 'moveForward');
      // Should not have KeyW or ArrowUp anymore
      expect(forwardBindings.some((b) => b.input === 'KeyW')).toBe(false);
      expect(forwardBindings.some((b) => b.input === 'ArrowUp')).toBe(false);
    });

    it('should persist rebinding', () => {
      store.rebind('keyboard-mouse', 'moveForward', 'KeyX');
      const loaded = store.loadBindings('keyboard-mouse');
      const forwardBindings = loaded.filter((b) => b.action === 'moveForward');
      expect(forwardBindings.length).toBe(1);
      expect(forwardBindings[0].input).toBe('KeyX');
    });
  });

  describe('Add/Remove Bindings', () => {
    it('should add a binding without removing existing', () => {
      const updated = store.addBinding('keyboard-mouse', 'moveForward', 'KeyX');
      const forwardBindings = updated.filter((b) => b.action === 'moveForward');
      // Should have KeyW, ArrowUp, and KeyX
      expect(forwardBindings.length).toBe(3);
      expect(forwardBindings.some((b) => b.input === 'KeyX')).toBe(true);
    });

    it('should not add duplicate binding', () => {
      const updated = store.addBinding('keyboard-mouse', 'moveForward', 'KeyW');
      const forwardBindings = updated.filter((b) => b.action === 'moveForward');
      // Should still have only KeyW and ArrowUp
      expect(forwardBindings.length).toBe(2);
    });

    it('should remove a binding', () => {
      const updated = store.removeBinding('keyboard-mouse', 'moveForward', 'KeyW');
      const forwardBindings = updated.filter((b) => b.action === 'moveForward');
      expect(forwardBindings.some((b) => b.input === 'KeyW')).toBe(false);
      expect(forwardBindings.some((b) => b.input === 'ArrowUp')).toBe(true);
    });
  });

  describe('Validation', () => {
    it('should validate correct bindings', () => {
      const bindings: ActionBinding[] = [
        { action: 'moveForward', device: 'test', input: 'KeyW' },
        { action: 'moveBackward', device: 'test', input: 'KeyS' },
      ];
      expect(store.validateBindings(bindings)).toBe(true);
    });

    it('should reject invalid semantic action', () => {
      const bindings = [
        { action: 'invalidAction' as SemanticAction, device: 'test', input: 'KeyW' },
      ];
      expect(store.validateBindings(bindings)).toBe(false);
    });

    it('should reject duplicate bindings', () => {
      const bindings: ActionBinding[] = [
        { action: 'moveForward', device: 'test', input: 'KeyW' },
        { action: 'moveForward', device: 'test', input: 'KeyW' },
      ];
      expect(store.validateBindings(bindings)).toBe(false);
    });

    it('should allow same input for different actions', () => {
      const bindings: ActionBinding[] = [
        { action: 'moveForward', device: 'test', input: 'KeyW' },
        { action: 'moveBackward', device: 'test', input: 'KeyS' },
      ];
      expect(store.validateBindings(bindings)).toBe(true);
    });
  });

  describe('Conflict Detection', () => {
    it('should detect no conflicts in valid bindings', () => {
      const bindings: ActionBinding[] = [
        { action: 'moveForward', device: 'test', input: 'KeyW' },
        { action: 'moveBackward', device: 'test', input: 'KeyS' },
      ];
      const conflicts = store.findConflicts(bindings);
      expect(conflicts.size).toBe(0);
    });

    it('should detect conflict when same input bound to multiple actions', () => {
      const bindings: ActionBinding[] = [
        { action: 'moveForward', device: 'test', input: 'KeyW' },
        { action: 'moveBackward', device: 'test', input: 'KeyW' },
      ];
      const conflicts = store.findConflicts(bindings);
      expect(conflicts.size).toBe(1);
      expect(conflicts.get('test:KeyW')).toEqual(['moveForward', 'moveBackward']);
    });

    it('should not conflict across different devices', () => {
      const bindings: ActionBinding[] = [
        { action: 'moveForward', device: 'keyboard', input: 'KeyW' },
        { action: 'moveBackward', device: 'gamepad', input: 'KeyW' },
      ];
      const conflicts = store.findConflicts(bindings);
      expect(conflicts.size).toBe(0);
    });
  });
});

describe('MemoryStorage', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('should return null for unknown device', () => {
    expect(storage.load('unknown')).toBeNull();
  });

  it('should save and load bindings', () => {
    const data = {
      device: 'test',
      bindings: [{ action: 'moveForward' as const, device: 'test', input: 'KeyW' }],
    };
    storage.save(data);
    expect(storage.load('test')).toEqual(data);
  });

  it('should clear bindings', () => {
    storage.save({
      device: 'test',
      bindings: [{ action: 'moveForward', device: 'test', input: 'KeyW' }],
    });
    storage.clear('test');
    expect(storage.load('test')).toBeNull();
  });
});
