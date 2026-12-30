import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input } from '../../src/app/input';

describe('controls', () => {
  const listeners = new Map<string, (event: unknown) => void>();
  beforeEach(() => {
    vi.stubGlobal('addEventListener', (type: string, listener: (event: unknown) => void) => listeners.set(type, listener));
    vi.stubGlobal('HTMLInputElement', class {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    listeners.clear();
  });
  const send = (type: string, code: string, key = code, repeat = false): void => listeners.get(type)?.({ code, key, repeat, target: null, preventDefault: () => undefined });
  const open = (): Input => new Input({ addEventListener: () => undefined } as unknown as HTMLElement);
  const middle = { x: 0, y: 0 };

  it('notice a key that is pressed and let go between two frames, exactly once', () => {
    const input = open();
    send('keydown', 'ArrowLeft');
    send('keyup', 'ArrowLeft');
    expect(input.steer(middle)).toEqual({ x: -1, y: 0 });
    expect(input.steer(middle)).toEqual({ x: 0, y: 0 });
  });

  it('read digits from the place of the key, because a Czech keyboard has letters there', () => {
    const input = open();
    const typed: string[] = [];
    input.onType = (key) => typed.push(key) > 0;
    for (const [i, letter] of [...'+ěščřžýáíé'].entries()) send('keydown', `Digit${(i + 1) % 10}`, letter);
    send('keydown', 'Numpad7', '7');
    send('keydown', 'Digit1', '1');
    expect(typed.join('')).toBe('123456789071');
  });

  it('type a digit once however long its key is held', () => {
    const input = open();
    const typed: string[] = [];
    input.onType = (key) => typed.push(key) > 0;
    send('keydown', 'Digit4', '4');
    send('keydown', 'Digit4', '4', true);
    send('keydown', 'Digit4', '4', true);
    expect(typed).toEqual(['4']);
  });

  it('keep steering while a key is held', () => {
    const input = open();
    send('keydown', 'KeyD');
    expect(input.steer(middle)).toEqual({ x: 1, y: 0 });
    expect(input.steer(middle)).toEqual({ x: 1, y: 0 });
    send('keyup', 'KeyD');
    expect(input.steer(middle)).toEqual({ x: 0, y: 0 });
  });

  describe('of a gamepad', () => {
    const pad = (more: { index?: number; mapping?: string; axes?: number[]; pressed?: number[] } = {}): unknown => ({
      index: more.index ?? 0,
      connected: true,
      mapping: more.mapping ?? 'standard',
      axes: more.axes ?? [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: more.pressed?.includes(i) ?? false })),
    });
    const connect = (...pads: unknown[]): void => void vi.stubGlobal('navigator', { getGamepads: () => [null, ...pads] });

    it('steer with the cross as well as with the stick', () => {
      const input = open();
      connect(pad({ pressed: [14, 12] }));
      input.poll();
      expect(input.steer(middle)).toEqual({ x: -1, y: 1 });
      connect(pad({ axes: [1, 0] }));
      input.poll();
      expect(input.steer(middle)).toEqual({ x: 1, y: -0 });
    });

    it('come from whichever gamepad is used, but not from a device that only claims to be one', () => {
      const input = open();
      connect(pad({ mapping: '', axes: [1, 1] }), pad(), pad({ axes: [-1, 0], pressed: [0] }));
      input.poll();
      expect(input.steer(middle).x).toBe(-1);
      expect(input.take('dash')).toBe(true);
    });

    it('do not come from a device without sticks, even when it is the only one', () => {
      const input = open();
      // A speakerphone, as Chrome shows it.
      connect(pad({ mapping: '', axes: [], pressed: [0] }));
      input.poll();
      expect(input.take('dash')).toBe(false);
      expect(input.device).toBe('keyboard');
    });

    it('tell when the last gamepad falls asleep while it is in use', () => {
      const input = open();
      let lost = 0;
      input.onLost = () => lost++;
      const sleep = (index: number): void => listeners.get('gamepaddisconnected')?.({ gamepad: { index } });
      connect(pad());
      sleep(0);
      expect(lost, 'nobody plays with it').toBe(0);
      connect(pad({ pressed: [0] }), pad({ index: 1 }));
      input.poll();
      sleep(1);
      expect(lost, 'another one is left').toBe(0);
      connect(pad());
      sleep(0);
      expect(lost).toBe(1);
    });

    it('do one thing for each press: in a menu or in flight', () => {
      const input = open();
      let menu = true;
      const seen: string[] = [];
      input.onAction = (action) => {
        seen.push(action);
        return menu;
      };
      const push = (button: number): void => {
        connect(pad({ pressed: [button] }));
        input.poll();
        connect(pad());
        input.poll();
      };
      push(0);
      push(1);
      expect(seen).toEqual(['confirm', 'back']);
      expect(input.take('dash'), 'no strike after "go on" in the pause').toBe(false);
      menu = false;
      push(0);
      expect(input.take('dash')).toBe(true);
    });
  });

  describe('on foot', () => {
    const surface = new Map<string, (event: unknown) => void>();
    let now = 0;
    beforeEach(() => {
      now = 1000;
      surface.clear();
      vi.stubGlobal('innerWidth', 1000);
      vi.stubGlobal('innerHeight', 500);
      vi.stubGlobal('performance', { now: () => now });
    });
    const walker = (walking = true): Input => {
      const input = new Input({
        addEventListener: (type: string, listener: (event: unknown) => void) => surface.set(type, listener),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
      } as unknown as HTMLElement);
      input.walking = walking;
      return input;
    };
    const event = (more: object): object => ({ pointerId: 1, pointerType: 'touch', button: 0, buttons: 1, movementX: 5, movementY: 5, clientX: 0, clientY: 250, preventDefault: () => undefined, ...more });
    const down = (more: object): void => surface.get('pointerdown')?.(event(more));
    const move = (more: object): void => listeners.get('pointermove')?.(event(more));
    const up = (more: object): void => listeners.get('pointerup')?.(event(more));
    const straight = (): { x: number; y: number } => ({ x: 0, y: 1 });
    /** Steps of the game for which a button counts as held. */
    const steps = (input: Input): number => {
      let n = 0;
      while (n < 100 && input.holds('dash', 1 / 60)) n++;
      return n;
    };

    it('hold a jump until the key is let go', () => {
      const input = walker();
      send('keydown', 'Space');
      expect(input.take('dash')).toBe(true);
      expect(input.holds('dash', 1 / 60)).toBe(true);
      now += 900;
      expect(input.holds('dash', 1 / 60)).toBe(true);
      send('keyup', 'Space');
      expect(input.holds('dash', 1 / 60)).toBe(false);
    });

    it('make a short press between two pictures as long as it was, however slow the computer is', () => {
      const input = walker();
      send('keydown', 'Space');
      now += 100;
      send('keyup', 'Space');
      expect(input.take('dash')).toBe(true);
      expect(steps(input)).toBeGreaterThanOrEqual(5);
      expect(steps(input)).toBe(0);
    });

    it('let go of everything when the window is left', () => {
      const input = walker();
      send('keydown', 'Space');
      send('keydown', 'ArrowUp');
      listeners.get('blur')?.({});
      input.take('dash');
      expect(input.holds('dash', 1 / 60)).toBe(false);
      input.walk(straight);
      expect(input.walk(straight)).toEqual({ x: 0, y: 0 });
    });

    it('hold a button of a gamepad, and let go when it is pulled out', () => {
      const input = walker();
      const pads = (...pressed: boolean[]): void => void vi.stubGlobal('navigator', { getGamepads: () => pressed.map((on) => ({ connected: true, mapping: 'standard', axes: [0, 0], buttons: [{ pressed: on }] })) });
      pads(true);
      input.poll();
      input.poll();
      expect(input.take('dash')).toBe(true);
      expect(input.holds('dash', 1 / 60)).toBe(true);
      pads();
      input.poll();
      expect(input.holds('dash', 1 / 60)).toBe(false);
    });

    it('steer with the left thumb and jump with the right one, for as long as it stays down', () => {
      const input = walker();
      down({ pointerId: 7, clientX: 200 });
      move({ pointerId: 7, clientX: 200, clientY: 250 - 55 });
      down({ pointerId: 8, clientX: 900 });
      expect(input.walk(straight).y).toBe(1);
      expect(input.take('dash')).toBe(true);
      expect(input.holds('dash', 1 / 60)).toBe(true);
      up({ pointerId: 8, clientX: 900 });
      expect(input.holds('dash', 1 / 60)).toBe(false);
      expect(input.walk(straight).y).toBe(1);
      up({ pointerId: 7, clientX: 200 });
      expect(input.walk(straight)).toEqual({ x: 0, y: 0 });
    });

    it('take the stick along with the finger, so that she turns back at once', () => {
      const input = walker();
      down({ clientX: 200 });
      move({ clientX: 420 });
      expect(input.walk(straight).x).toBe(1);
      move({ clientX: 420 - 80 });
      expect(input.walk(straight).x).toBeLessThan(0);
    });

    it('jump when a button on the screen is held', () => {
      const input = walker();
      input.press('dash', 9);
      expect(input.take('dash')).toBe(true);
      expect(input.holds('dash', 1 / 60)).toBe(true);
      up({ pointerId: 9 });
      expect(input.holds('dash', 1 / 60)).toBe(false);
    });

    it('throw with the right button while the left one is held for gliding', () => {
      const input = walker();
      down({ pointerType: 'mouse' });
      expect(input.take('dash')).toBe(true);
      // The browser tells of a second button only by a movement.
      move({ pointerType: 'mouse', buttons: 3 });
      expect(input.take('echo')).toBe(true);
      expect(input.holds('dash', 1 / 60)).toBe(true);
      move({ pointerType: 'mouse', buttons: 2 });
      expect(input.holds('dash', 1 / 60)).toBe(false);
      expect(input.walk(straight)).toEqual({ x: 0, y: 1 });
    });

    it('leave the air as it was: there the first finger steers wherever it is', () => {
      const input = walker(false);
      down({ clientX: 900 });
      move({ clientX: 1200 });
      expect(input.steer(middle).x).toBe(1);
      move({ clientX: 1200 - 80 });
      expect(input.steer(middle).x, 'the stick stays where the finger came down').toBe(1);
      expect(input.take('dash')).toBe(false);
    });
  });
});
