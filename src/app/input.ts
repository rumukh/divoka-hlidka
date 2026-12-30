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
/** Bits of a mouse that are down, and the numbers of their buttons. */
const BUTTONS = [[1, 0], [2, 2], [4, 1]] as const;

export class Input {
  /** Last used device, for the right button names. */
  device: Device = 'keyboard';
  /** Pointer in picture coordinates, -1 to 1, y up. */
  readonly pointer = { x: 0, y: 0, active: false };
  private readonly held = new Set<string>();
  /** Pressed since the last look, perhaps already let go: a short press must not get lost between two frames. */
  private readonly tapped = new Set<string>();
  private readonly fresh = new Set<Action>();
  /** What is held down now, by a key, a button or a finger, and since when. */
  private readonly presses = new Map<string, { action: Action; at: number }>();
  /** Presses that began and ended between two looks: seconds of them that have not been played yet. */
  private readonly brief = new Map<Action, number>();
  /** Buttons of the mouse that went down over the picture. */
  private buttons = 0;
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
  /** The gamepad in use has gone: it fell asleep, or its battery is empty. */
  onLost: (() => void) | null = null;
  /** Flight controls are active (keys do not scroll or move the focus). */
  flying = false;
  /** On foot, in world 2: a stick on the left, whose place follows the finger, and jumping on the right. */
  walking = false;
  /** Share of the width in which the first finger is the stick. */
  zone = 0.62;

  constructor(private readonly surface: HTMLElement) {
    addEventListener('keydown', this.keydown);
    addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      this.up(`key:${e.code}`);
    });
    addEventListener('blur', () => {
      this.held.clear();
      this.letGo();
    });
    // Also in the menus: who taps there gets instructions for fingers from the start.
    addEventListener('pointerdown', (e) => this.use(e.pointerType === 'mouse' ? 'mouse' : 'touch'), { capture: true });
    surface.addEventListener('pointerdown', this.pointerdown);
    addEventListener('pointermove', this.pointermove);
    addEventListener('pointerup', this.pointerup);
    addEventListener('pointercancel', this.pointerup);
    // Whoever leaves the window with the mouse does not want her to run on for ever.
    addEventListener('pointerout', (e) => {
      if (this.walking && e.pointerType === 'mouse' && !e.relatedTarget) this.pointer.active = false;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('gamepaddisconnected', ({ gamepad }) => {
      if (this.device === 'gamepad' && this.gamepads().every((p) => p.index === gamepad.index)) this.onLost?.();
    });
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

  /** A press that lasts until it is let go. */
  private down(token: string, action: Action, device: Device): void {
    this.presses.set(token, { action, at: performance.now() });
    this.emit(action, device);
  }

  private up(token: string): void {
    const press = this.presses.get(token);
    if (!press) return;
    this.presses.delete(token);
    // Nobody has looked meanwhile: it still has to last as long as it did, or a jump would depend on the number of pictures.
    if (this.fresh.has(press.action)) this.brief.set(press.action, (performance.now() - press.at) / 1000);
  }

  private letGo(): void {
    this.presses.clear();
    this.brief.clear();
    this.buttons = 0;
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
    if (action) this.down(`key:${e.code}`, action, 'keyboard');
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
      if (e.button === 1) e.preventDefault();
      this.buttons = e.buttons;
      this.click(e.button);
      return;
    }
    this.use('touch');
    const steers = !this.walking || e.clientX < innerWidth * this.zone;
    if (!this.touch && steers) this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, at: performance.now(), moved: false };
    else this.down(`finger:${e.pointerId}`, 'dash', 'touch');
  };

  private click(button: number): void {
    if (button !== 1 && button !== 2) this.onTap?.(this.pointer.x, this.pointer.y);
    this.down(`mouse:${button}`, button === 2 ? 'echo' : button === 1 ? 'turbo' : 'dash', 'mouse');
  }

  /** While one button is down, the browser tells of the others only by a movement. */
  private chord(now: number): void {
    const before = this.buttons;
    this.buttons = now;
    for (const [bit, button] of BUTTONS) {
      if (now & ~before & bit) this.click(button);
      else if (before & ~now & bit) this.up(`mouse:${button}`);
    }
  }

  /** How far a finger has to go for the greatest speed. */
  private get reach(): number {
    return Math.max(46, Math.min(innerWidth, innerHeight) * 0.11);
  }

  /** The finger that steers: where its stick lies, and how far it has been pulled. */
  get finger(): { x: number; y: number; dx: number; dy: number; reach: number } | null {
    return this.touch && { x: this.touch.x, y: this.touch.y, dx: this.touch.dx, dy: this.touch.dy, reach: this.reach };
  }

  private readonly pointermove = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') {
      this.place(e);
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) {
        this.pointer.active = true;
        this.use('mouse');
      }
      if (this.walking && this.buttons) this.chord(e.buttons);
      return;
    }
    const { touch } = this;
    if (touch?.id !== e.pointerId) return;
    touch.dx = e.clientX - touch.x;
    touch.dy = e.clientY - touch.y;
    const far = Math.hypot(touch.dx, touch.dy);
    if (far > 12) touch.moved = true;
    if (!this.walking || far <= this.reach) return;
    // The stick comes along with a finger that has gone too far. So it can turn back at once.
    const k = this.reach / far;
    touch.x += touch.dx * (1 - k);
    touch.y += touch.dy * (1 - k);
    touch.dx *= k;
    touch.dy *= k;
  };

  private readonly pointerup = (e: PointerEvent): void => {
    this.up(`finger:${e.pointerId}`);
    if (e.pointerType === 'mouse') this.chord(0);
    if (this.touch?.id !== e.pointerId) return;
    const length = performance.now() - this.touch.at;
    const quick = length < 260 && !this.touch.moved;
    this.touch = null;
    if (quick) {
      this.place(e);
      this.onTap?.(this.pointer.x, this.pointer.y);
      this.emit('dash', 'touch');
      this.brief.set('dash', length / 1000);
    }
  };

  /** Presses an on-screen button. `pointer`: the press lasts until this finger is taken away. */
  press(action: Action, pointer?: number): void {
    if (pointer !== undefined) this.presses.set(`finger:${pointer}`, { action, at: performance.now() });
    this.fresh.add(action);
    this.onAction?.(action, this.device);
  }

  /** The gamepads that are there. Other devices call themselves so, too: pedals whose axes never rest, speakerphones without any. */
  private gamepads(): Gamepad[] {
    const all = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()].filter((p): p is Gamepad => !!p?.connected && p.axes.length > 1) : [];
    const standard = all.filter((p) => p.mapping === 'standard');
    return standard.length > 0 ? standard : all.slice(0, 1);
  }

  /** Reads the gamepads; call once for each frame. All of them steer: nobody has to know which one counts. */
  poll(): void {
    const pads = this.gamepads();
    if (pads.length === 0) {
      this.stick = { x: 0, y: 0 };
      this.cross = { x: 0, y: 0 };
      this.padBefore = [];
      PAD.forEach((_, i) => this.up(`pad:${i}`));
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
        if (!menu || !this.onAction?.(menu, 'gamepad')) this.down(`pad:${i}`, action, 'gamepad');
      }
      if (!down) this.up(`pad:${i}`);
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

  /** What keys, sticks and fingers want, from -1 to 1, or null when nobody touches them. */
  private pushed(): { x: number; y: number } | null {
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
    if (this.touch) return { x: Math.max(-1, Math.min(1, this.touch.dx / this.reach)), y: Math.max(-1, Math.min(1, -this.touch.dy / this.reach)) };
    return null;
  }

  /**
   * Steering from -1 to 1. The mouse gives a place to fly to, so the present position of the hero in
   * the corridor (-1 to 1) is needed. `shift` is how far the middle of the picture lies to the right,
   * as a part of its width.
   */
  steer(hero: { x: number; y: number }, shift = 0): { x: number; y: number } {
    const pushed = this.pushed();
    if (pushed) return pushed;
    if (this.device === 'mouse' && this.pointer.active) {
      const pull = (want: number, have: number): number => {
        const d = want - have;
        return Math.abs(d) < 0.03 ? 0 : Math.max(-1, Math.min(1, d * 3.2));
      };
      return { x: pull(Math.max(-1, Math.min(1, (this.pointer.x - 2 * shift) * 1.5)), hero.x), y: pull(Math.max(-1, Math.min(1, this.pointer.y * 1.6)), hero.y) };
    }
    return { x: 0, y: 0 };
  }

  /** Where she walks, from -1 to 1: to the right, and forward. `towards`: which way the pointer of the mouse lies from her. */
  walk(towards: (x: number, y: number) => { x: number; y: number }): { x: number; y: number } {
    return this.pushed() ?? (this.device === 'mouse' && this.pointer.active ? towards(this.pointer.x, this.pointer.y) : { x: 0, y: 0 });
  }

  /** True once for every press. */
  take(action: Action): boolean {
    return this.fresh.delete(action);
  }

  /** Is it held down during the next `dt` seconds? Ask once for every step. */
  holds(action: Action, dt: number): boolean {
    for (const press of this.presses.values()) if (press.action === action) return true;
    const left = this.brief.get(action) ?? 0;
    if (left <= 0) return false;
    this.brief.set(action, left - dt);
    return true;
  }

  clear(): void {
    this.fresh.clear();
    this.held.clear();
    this.tapped.clear();
    this.letGo();
  }
}
