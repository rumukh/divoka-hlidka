/** Keyboard, mouse, gamepad and touch, turned into steering and named actions. */

export type Action = 'dash' | 'echo' | 'turbo' | 'hint' | 'read' | 'pause' | 'confirm' | 'back' | 'left' | 'right' | 'up' | 'down' | 'one' | 'two' | 'three' | 'four';

export type Device = 'keyboard' | 'mouse' | 'gamepad' | 'touch';

const KEYS: Record<string, Action> = {
  Space: 'dash',
  KeyE: 'echo',
  ShiftLeft: 'turbo',
  ShiftRight: 'turbo',
  KeyH: 'hint',
  KeyR: 'read',
  Escape: 'pause',
  KeyP: 'pause',
  Digit1: 'one',
  Digit2: 'two',
  Digit3: 'three',
  Digit4: 'four',
  Numpad1: 'one',
  Numpad2: 'two',
  Numpad3: 'three',
  Numpad4: 'four',
};
const PAD: readonly (Action | null)[] = ['dash', 'hint', 'echo', 'turbo', 'read', 'read', 'echo', 'turbo', null, 'pause', null, null, 'up', 'down', 'left', 'right'];

export class Input {
  /** Last used device, for the right button names. */
  device: Device = 'keyboard';
  /** Pointer in picture coordinates, -1 to 1, y up. */
  readonly pointer = { x: 0, y: 0, active: false };
  private readonly held = new Set<string>();
  /** Pressed since the last look, perhaps already let go: a short press must not get lost between two frames. */
  private readonly tapped = new Set<string>();
  private readonly fresh = new Set<Action>();
  private stick = { x: 0, y: 0 };
  /** The cross of a gamepad, next to its stick. */
  private cross = { x: 0, y: 0 };
  private touch: { id: number; x: number; y: number; dx: number; dy: number; at: number; moved: boolean } | null = null;
  private padBefore: boolean[] = [];
  private padStickBefore = { x: 0, y: 0 };
  /** Called for every new action (menus listen here). Returns true when it was used up there. */
  onAction: ((action: Action, device: Device) => boolean) | null = null;
  /** A tap or click into the 3D picture. */
  onTap: ((x: number, y: number) => void) | null = null;
  /** Keys typed while a number lock is open. */
  onType: ((key: string) => boolean) | null = null;
  onDevice: ((device: Device) => void) | null = null;
  /** Flight controls are active (keys do not scroll or move the focus). */
  flying = false;

  constructor(private readonly surface: HTMLElement) {
    addEventListener('keydown', this.keydown);
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    // Also in the menus: who taps there gets instructions for fingers from the start.
    addEventListener('pointerdown', (e) => this.use(e.pointerType === 'mouse' ? 'mouse' : 'touch'), { capture: true });
    surface.addEventListener('pointerdown', this.pointerdown);
    addEventListener('pointermove', this.pointermove);
    addEventListener('pointerup', this.pointerup);
    addEventListener('pointercancel', this.pointerup);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private use(device: Device): void {
    if (this.device === device) return;
    this.device = device;
    this.onDevice?.(device);
  }

  private emit(action: Action, device: Device): void {
    this.use(device);
    this.fresh.add(action);
    this.onAction?.(action, device);
  }

  private readonly keydown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
    // On a Czech keyboard the digits need Shift: what counts is the place of the key, not the character.
    const typed = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1] ?? e.key;
    if (this.onType && (!e.repeat || typed === 'Backspace') && this.onType(typed)) {
      e.preventDefault();
      this.use('keyboard');
      return;
    }
    if (this.flying && /^(Arrow|Space|Key[WASDEHRP]|Escape|Shift|Digit|Numpad|Tab)/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.held.add(e.code);
    this.tapped.add(e.code);
    this.use('keyboard');
    const action = KEYS[e.code];
    if (action) this.emit(action, 'keyboard');
    const arrow = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[e.code as 'ArrowLeft'];
    if (arrow) this.onAction?.(arrow, 'keyboard');
  };

  private place(e: PointerEvent): void {
    const box = this.surface.getBoundingClientRect();
    this.pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
    this.pointer.y = 1 - ((e.clientY - box.top) / box.height) * 2;
  }

  private readonly pointerdown = (e: PointerEvent): void => {
    this.place(e);
    if (e.pointerType === 'mouse') {
      this.use('mouse');
      this.pointer.active = true;
      if (e.button === 2) this.emit('echo', 'mouse');
      else if (e.button === 1) {
        e.preventDefault();
        this.emit('turbo', 'mouse');
      } else {
        this.onTap?.(this.pointer.x, this.pointer.y);
        this.emit('dash', 'mouse');
      }
      return;
    }
    this.use('touch');
    if (!this.touch) this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, at: performance.now(), moved: false };
    else this.emit('dash', 'touch');
  };

  private readonly pointermove = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.place(e);
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) {
        this.pointer.active = true;
        this.use('mouse');
      }
      return;
    }
    if (this.touch?.id === e.pointerId) {
      this.touch.dx = e.clientX - this.touch.x;
      this.touch.dy = e.clientY - this.touch.y;
      if (Math.hypot(this.touch.dx, this.touch.dy) > 12) this.touch.moved = true;
    }
  };

  private readonly pointerup = (e: PointerEvent): void => {
    if (this.touch?.id !== e.pointerId) return;
    const quick = performance.now() - this.touch.at < 260 && !this.touch.moved;
    this.touch = null;
    if (quick) {
      this.place(e);
      this.onTap?.(this.pointer.x, this.pointer.y);
      this.emit('dash', 'touch');
    }
  };

  /** Presses an on-screen button. */
  press(action: Action): void {
    this.fresh.add(action);
    this.onAction?.(action, this.device);
  }

  /** Reads the gamepads; call once for each frame. All of them steer: nobody has to know which one counts. */
  poll(): void {
    const all = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()].filter((p): p is Gamepad => !!p?.connected) : [];
    // Other devices call themselves gamepads, too, and their axes may never rest in the middle.
    const standard = all.filter((p) => p.mapping === 'standard');
    const pads = standard.length > 0 ? standard : all.slice(0, 1);
    if (pads.length === 0) {
      this.stick = { x: 0, y: 0 };
      this.cross = { x: 0, y: 0 };
      this.padBefore = [];
      return;
    }
    const dead = (v: number): number => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    const axis = (i: number): number => dead(pads.map((p) => p.axes[i] ?? 0).reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)));
    const pressed = PAD.map((_, i) => pads.some((p) => p.buttons[i]?.pressed));
    this.stick = { x: axis(0), y: -axis(1) };
    this.cross = { x: Number(pressed[15]) - Number(pressed[14]), y: Number(pressed[12]) - Number(pressed[13]) };
    if (this.stick.x || this.stick.y) this.use('gamepad');
    pressed.forEach((down, i) => {
      const action = PAD[i];
      if (down && !this.padBefore[i] && action) {
        this.use('gamepad');
        // In a menu A confirms and B goes back, in flight they strike and ask for a hint. Never both.
        const menu = i === 0 ? 'confirm' : i === 1 ? 'back' : null;
        if (!menu || !this.onAction?.(menu, 'gamepad')) this.emit(action, 'gamepad');
      }
      this.padBefore[i] = down;
    });
    // The stick moves the focus in menus.
    const step = (axis: 'x' | 'y', negative: Action, positive: Action): void => {
      const v = this.stick[axis];
      const before = this.padStickBefore[axis];
      if (Math.abs(v) > 0.6 && Math.abs(before) <= 0.6) this.onAction?.(v < 0 ? negative : positive, 'gamepad');
    };
    step('x', 'left', 'right');
    step('y', 'down', 'up');
    this.padStickBefore = { ...this.stick };
  }

  /**
   * Steering from -1 to 1. The mouse gives a place to fly to, so the present position of the hero in
   * the corridor (-1 to 1) is needed. `shift` is how far the middle of the picture lies to the right,
   * as a part of its width.
   */
  steer(hero: { x: number; y: number }, shift = 0): { x: number; y: number } {
    let x = 0;
    let y = 0;
    const key = (...codes: string[]): boolean => codes.some((c) => this.held.has(c) || this.tapped.has(c));
    if (key('ArrowLeft', 'KeyA')) x -= 1;
    if (key('ArrowRight', 'KeyD')) x += 1;
    if (key('ArrowUp', 'KeyW')) y += 1;
    if (key('ArrowDown', 'KeyS')) y -= 1;
    this.tapped.clear();
    if (x || y) {
      this.pointer.active = false;
      return { x, y };
    }
    if (this.stick.x || this.stick.y) return { ...this.stick };
    if (this.cross.x || this.cross.y) return { ...this.cross };
    if (this.touch) {
      const reach = Math.max(46, Math.min(innerWidth, innerHeight) * 0.11);
      return { x: Math.max(-1, Math.min(1, this.touch.dx / reach)), y: Math.max(-1, Math.min(1, -this.touch.dy / reach)) };
    }
    if (this.device === 'mouse' && this.pointer.active) {
      const pull = (want: number, have: number): number => {
        const d = want - have;
        return Math.abs(d) < 0.03 ? 0 : Math.max(-1, Math.min(1, d * 3.2));
      };
      return { x: pull(Math.max(-1, Math.min(1, (this.pointer.x - 2 * shift) * 1.5)), hero.x), y: pull(Math.max(-1, Math.min(1, this.pointer.y * 1.6)), hero.y) };
    }
    return { x: 0, y: 0 };
  }

  /** True once for every press. */
  take(action: Action): boolean {
    return this.fresh.delete(action);
  }

  clear(): void {
    this.fresh.clear();
    this.held.clear();
    this.tapped.clear();
  }
}
