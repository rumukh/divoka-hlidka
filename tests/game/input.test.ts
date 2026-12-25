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
  const send = (type: string, code: string): void => listeners.get(type)?.({ code, key: code, target: null, preventDefault: () => undefined });
  const open = (): Input => new Input({ addEventListener: () => undefined } as unknown as HTMLElement);
  const middle = { x: 0, y: 0 };

  it('notice a key that is pressed and let go between two frames, exactly once', () => {
    const input = open();
    send('keydown', 'ArrowLeft');
    send('keyup', 'ArrowLeft');
    expect(input.steer(middle)).toEqual({ x: -1, y: 0 });
    expect(input.steer(middle)).toEqual({ x: 0, y: 0 });
  });

  it('keep steering while a key is held', () => {
    const input = open();
    send('keydown', 'KeyD');
    expect(input.steer(middle)).toEqual({ x: 1, y: 0 });
    expect(input.steer(middle)).toEqual({ x: 1, y: 0 });
    send('keyup', 'KeyD');
    expect(input.steer(middle)).toEqual({ x: 0, y: 0 });
  });
});
