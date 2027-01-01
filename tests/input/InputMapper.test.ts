/**
 * Unit tests for the InputMapper.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { InputMapper } from '../../src/input/InputMapper.js';
import type { ActionBinding, InputAdapter, SemanticAction } from '../../src/input/types.js';

/**
 * A mock adapter for testing InputMapper without DOM dependencies.
 */
class MockAdapter implements InputAdapter {
  public readonly deviceId: string;
  private readonly activeActions: Set<SemanticAction> = new Set();
  private readonly actionValues: Map<SemanticAction, number> = new Map();
  public updateCount = 0;
  public disposeCount = 0;

  constructor(deviceId: string) {
    this.deviceId = deviceId;
  }

  public setActive(action: SemanticAction, active: boolean): void {
    if (active) {
      this.activeActions.add(action);
      this.actionValues.set(action, 1.0);
    } else {
      this.activeActions.delete(action);
      this.actionValues.delete(action);
    }
  }

  public setAnalogValue(action: SemanticAction, value: number): void {
    this.actionValues.set(action, value);
  }

  public isActionActive(action: SemanticAction): boolean {
    return this.activeActions.has(action);
  }

  public getActionValue(action: SemanticAction): number {
    return this.actionValues.get(action) ?? 0;
  }

  public update(): void {
    this.updateCount++;
  }

  public dispose(): void {
    this.disposeCount++;
  }
}

describe('InputMapper', () => {
  let mapper: InputMapper;
  let adapter1: MockAdapter;
  let adapter2: MockAdapter;

  beforeEach(() => {
    mapper = new InputMapper();
    adapter1 = new MockAdapter('device-1');
    adapter2 = new MockAdapter('device-2');
  });

  describe('Adapter Registration', () => {
    it('should register an adapter', () => {
      mapper.registerAdapter(adapter1);
      expect(mapper.getAdapterIds()).toContain('device-1');
    });

    it('should throw when registering duplicate adapter', () => {
      mapper.registerAdapter(adapter1);
      expect(() => mapper.registerAdapter(adapter1)).toThrow('Adapter already registered');
    });

    it('should unregister an adapter and dispose it', () => {
      mapper.registerAdapter(adapter1);
      mapper.unregisterAdapter('device-1');
      expect(mapper.getAdapterIds()).not.toContain('device-1');
      expect(adapter1.disposeCount).toBe(1);
    });

    it('should handle unregistering non-existent adapter gracefully', () => {
      expect(() => mapper.unregisterAdapter('nonexistent')).not.toThrow();
    });
  });

  describe('Action Resolution', () => {
    it('should return false for unregistered actions', () => {
      expect(mapper.isActionActive('moveForward')).toBe(false);
    });

    it('should resolve active action from adapter', () => {
      mapper.registerAdapter(adapter1);
      adapter1.setActive('moveForward', true);
      expect(mapper.isActionActive('moveForward')).toBe(true);
    });

    it('should resolve action across multiple adapters', () => {
      mapper.registerAdapter(adapter1);
      mapper.registerAdapter(adapter2);
      adapter2.setActive('moveForward', true);
      expect(mapper.isActionActive('moveForward')).toBe(true);
    });

    it('should return false when no adapter has the action active', () => {
      mapper.registerAdapter(adapter1);
      mapper.registerAdapter(adapter2);
      expect(mapper.isActionActive('moveForward')).toBe(false);
    });
  });

  describe('Analog Values', () => {
    it('should return 0 for unregistered actions', () => {
      expect(mapper.getActionValue('lookYaw')).toBe(0);
    });

    it('should return analog value from adapter', () => {
      mapper.registerAdapter(adapter1);
      adapter1.setAnalogValue('lookYaw', 0.5);
      expect(mapper.getActionValue('lookYaw')).toBe(0.5);
    });

    it('should return max absolute value across adapters', () => {
      mapper.registerAdapter(adapter1);
      mapper.registerAdapter(adapter2);
      adapter1.setAnalogValue('lookYaw', 0.3);
      adapter2.setAnalogValue('lookYaw', 0.7);
      expect(mapper.getActionValue('lookYaw')).toBe(0.7);
    });

    it('should preserve sign of max absolute value', () => {
      mapper.registerAdapter(adapter1);
      mapper.registerAdapter(adapter2);
      adapter1.setAnalogValue('lookYaw', -0.8);
      adapter2.setAnalogValue('lookYaw', 0.3);
      expect(mapper.getActionValue('lookYaw')).toBe(-0.8);
    });
  });

  describe('Update Lifecycle', () => {
    it('should call update on all adapters', () => {
      mapper.registerAdapter(adapter1);
      mapper.registerAdapter(adapter2);
      mapper.update();
      expect(adapter1.updateCount).toBe(1);
      expect(adapter2.updateCount).toBe(1);
    });

    it('should call update multiple times', () => {
      mapper.registerAdapter(adapter1);
      mapper.update();
      mapper.update();
      mapper.update();
      expect(adapter1.updateCount).toBe(3);
    });
  });

  describe('Bindings', () => {
    it('should set and get bindings', () => {
      const bindings: ActionBinding[] = [{ action: 'moveForward', device: 'test', input: 'KeyW' }];
      mapper.setBindings('test', bindings);
      expect(mapper.getBindings('test')).toEqual(bindings);
    });

    it('should return empty array for unset bindings', () => {
      expect(mapper.getBindings('nonexistent')).toEqual([]);
    });
  });

  describe('Dispose', () => {
    it('should dispose all adapters', () => {
      mapper.registerAdapter(adapter1);
      mapper.registerAdapter(adapter2);
      mapper.dispose();
      expect(adapter1.disposeCount).toBe(1);
      expect(adapter2.disposeCount).toBe(1);
    });

    it('should clear adapters after dispose', () => {
      mapper.registerAdapter(adapter1);
      mapper.dispose();
      expect(mapper.getAdapterIds()).toEqual([]);
    });

    it('should clear bindings after dispose', () => {
      mapper.setBindings('test', []);
      mapper.dispose();
      expect(mapper.getBindings('test')).toEqual([]);
    });
  });
});
