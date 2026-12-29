import { describe, expect, it } from 'vitest';

import { headFor, lean, wayTo } from '../../src/app/post-steer';

/** The camera stands behind and above her. Up in the picture is forward on the way. */
const eye = { x: 0, y: 3, z: 6 };
const her = { x: 0, y: 0, z: 0 };
const ray = (x: number, y: number, z: number): { x: number; y: number; z: number } => ({ x: x - eye.x, y: y - eye.y, z: z - eye.z });

describe('running towards the pointer', () => {
  it('finds the place on the ground that lies under it', () => {
    const { x, s } = wayTo(eye, ray(2, 0, -4), her, 0);
    expect(x).toBeCloseTo(2);
    expect(s).toBeCloseTo(4);
  });

  it('turns with the way', () => {
    // The way leads to the right, so what lies to the right of the picture lies ahead.
    const { x, s } = wayTo(eye, ray(5, 0, 0), her, Math.PI / 2);
    expect(x).toBeCloseTo(0);
    expect(s).toBeCloseTo(5);
  });

  it('takes the sky for the direction below it', () => {
    const { x, s } = wayTo(eye, { x: 0.5, y: 0.4, z: -1 }, her, 0);
    expect(s).toBeGreaterThan(40);
    expect(x / s).toBeCloseTo(0.5 / 1, 0);
  });

  it('stands still next to her, and gets faster with the distance', () => {
    expect(headFor({ x: 0.3, s: 0.6 })).toEqual({ x: 0, y: 0 });
    const near = headFor({ x: 0, s: 1.4 }).y;
    expect(near).toBeGreaterThan(0.3);
    expect(near).toBeLessThan(0.8);
    const far = headFor({ x: -30, s: 40 });
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
    expect(far.x).toBeCloseTo(-0.6);
  });

  it('leans to one side only when there is a reason to', () => {
    expect(lean(0.1, 0.15, 1)).toBe(0);
    expect(lean(-3, 0.15, 1)).toBe(-1);
    expect(lean(0.5, 0.15, 1)).toBeGreaterThan(0.3);
    expect(lean(0.5, 0.15, 1)).toBeLessThan(1);
  });
});
