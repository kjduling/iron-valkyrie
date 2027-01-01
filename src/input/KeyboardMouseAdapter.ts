/**
 * KeyboardMouseAdapter: translates keyboard and mouse events into semantic actions.
 *
 * This adapter owns its own DOM event listeners and translates raw key codes
 * and mouse deltas into semantic action states. It is the default adapter
 * for desktop play and replaces the inline input handling in Main.ts.
 *
 * The adapter is DOM-dependent (it attaches listeners to `document` and
 * `window`), but the action resolution logic is pure and testable by
 * injecting synthetic events.
 */
import type { ActionBinding, InputAdapter, SemanticAction } from './types.js';

/** Default bindings for keyboard/mouse. */
export const DEFAULT_KEYBOARD_BINDINGS: readonly ActionBinding[] = [
  { action: 'moveForward', device: 'keyboard-mouse', input: 'KeyW' },
  { action: 'moveForward', device: 'keyboard-mouse', input: 'ArrowUp' },
  { action: 'moveBackward', device: 'keyboard-mouse', input: 'KeyS' },
  { action: 'moveBackward', device: 'keyboard-mouse', input: 'ArrowDown' },
  { action: 'moveLeft', device: 'keyboard-mouse', input: 'KeyA' },
  { action: 'moveLeft', device: 'keyboard-mouse', input: 'ArrowLeft' },
  { action: 'moveRight', device: 'keyboard-mouse', input: 'KeyD' },
  { action: 'moveRight', device: 'keyboard-mouse', input: 'ArrowRight' },
  { action: 'moveUp', device: 'keyboard-mouse', input: 'KeyQ' },
  { action: 'moveDown', device: 'keyboard-mouse', input: 'KeyE' },
  { action: 'lookYaw', device: 'keyboard-mouse', input: 'mouseDeltaX' },
  { action: 'lookPitch', device: 'keyboard-mouse', input: 'mouseDeltaY' },
  { action: 'boost', device: 'keyboard-mouse', input: 'ShiftLeft' },
  { action: 'brake', device: 'keyboard-mouse', input: 'Space' },
  { action: 'interact', device: 'keyboard-mouse', input: 'KeyF' },
  { action: 'toggleCockpit', device: 'keyboard-mouse', input: 'KeyC' },
  { action: 'pause', device: 'keyboard-mouse', input: 'Escape' },
] as const;

/**
 * Keyboard and mouse adapter.
 *
 * Tracks which keys are pressed and accumulates mouse deltas per frame.
 * The `update()` method resets per-frame mouse deltas after they have been
 * consumed by the controller.
 */
export class KeyboardMouseAdapter implements InputAdapter {
  public readonly deviceId = 'keyboard-mouse';

  /** Set of currently pressed key codes. */
  private readonly pressedKeys: Set<string> = new Set();

  /** Accumulated mouse X delta since last update. */
  private mouseDeltaX = 0;

  /** Accumulated mouse Y delta since last update. */
  private mouseDeltaY = 0;

  /** Current bindings for this adapter. */
  private bindings: readonly ActionBinding[] = [...DEFAULT_KEYBOARD_BINDINGS];

  /** Whether pointer lock is active (gates key/mouse processing). */
  private pointerLocked = false;

  /** The document reference for event listeners. */
  private readonly doc: Document;

  /** The target element for pointer lock. */
  private readonly target: EventTarget | undefined;

  /** Bound event handler references for cleanup. */
  private readonly onKeyDown: (ev: Event) => void;
  private readonly onKeyUp: (ev: Event) => void;
  private readonly onMouseMove: (ev: Event) => void;
  private readonly onPointerLockChange: () => void;

  /**
   * @param target - The DOM element to attach listeners to (defaults to document).
   * @param doc - The document to use (defaults to global document). Useful for testing.
   */
  constructor(target?: EventTarget, doc?: Document) {
    this.doc = doc ?? document;
    this.target = target;

    this.onKeyDown = (ev: Event) => {
      if (this.pointerLocked && ev instanceof KeyboardEvent) {
        this.pressedKeys.add(ev.code);
      }
    };

    this.onKeyUp = (ev: Event) => {
      if (ev instanceof KeyboardEvent) {
        this.pressedKeys.delete(ev.code);
      }
    };

    this.onMouseMove = (ev: Event) => {
      if (this.pointerLocked && ev instanceof MouseEvent) {
        this.mouseDeltaX += ev.movementX;
        this.mouseDeltaY += ev.movementY;
      }
    };

    this.onPointerLockChange = () => {
      this.pointerLocked = this.doc.pointerLockElement === (this.target as Element | null);
    };

    this.doc.addEventListener('keydown', this.onKeyDown);
    this.doc.addEventListener('keyup', this.onKeyUp);
    this.doc.addEventListener('mousemove', this.onMouseMove);
    this.doc.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  /**
   * Sets the bindings for this adapter.
   *
   * @param bindings - The new bindings.
   */
  public setBindings(bindings: readonly ActionBinding[]): void {
    this.bindings = bindings;
  }

  /**
   * Gets the current bindings.
   */
  public getBindings(): readonly ActionBinding[] {
    return this.bindings;
  }

  /**
   * Returns whether pointer lock is currently active.
   */
  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  /**
   * Returns whether the given semantic action is currently active.
   *
   * For keyboard actions, checks if any bound key is pressed.
   * For mouse actions (lookYaw/lookPitch), returns true if there is
   * non-zero mouse movement.
   */
  public isActionActive(action: SemanticAction): boolean {
    if (!this.pointerLocked) return false;

    const actionBindings = this.bindings.filter((b) => b.action === action);
    for (const binding of actionBindings) {
      if (binding.input === 'mouseDeltaX' || binding.input === 'mouseDeltaY') {
        // Mouse actions are analog — active if there's movement.
        if (binding.input === 'mouseDeltaX' && this.mouseDeltaX !== 0) return true;
        if (binding.input === 'mouseDeltaY' && this.mouseDeltaY !== 0) return true;
      } else if (this.pressedKeys.has(binding.input)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns the analog value for the given semantic action.
   *
   * For keyboard actions, returns 1.0 if active, 0.0 otherwise.
   * For mouse actions, returns the accumulated delta.
   */
  public getActionValue(action: SemanticAction): number {
    if (!this.pointerLocked) return 0;

    const actionBindings = this.bindings.filter((b) => b.action === action);
    for (const binding of actionBindings) {
      if (binding.input === 'mouseDeltaX') {
        return this.mouseDeltaX;
      }
      if (binding.input === 'mouseDeltaY') {
        return this.mouseDeltaY;
      }
      if (this.pressedKeys.has(binding.input)) {
        return 1.0;
      }
    }
    return 0;
  }

  /**
   * Resets per-frame mouse deltas. Called by the InputMapper each frame
   * after controllers have consumed the values.
   */
  public update(): void {
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
  }

  /**
   * Removes all event listeners.
   */
  public dispose(): void {
    this.doc.removeEventListener('keydown', this.onKeyDown);
    this.doc.removeEventListener('keyup', this.onKeyUp);
    this.doc.removeEventListener('mousemove', this.onMouseMove);
    this.doc.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.pressedKeys.clear();
  }
}
