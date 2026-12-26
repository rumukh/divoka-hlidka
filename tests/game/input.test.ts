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
    const pad = (more: { mapping?: string; axes?: number[]; pressed?: number[] } = {}): unknown => ({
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
});
