import { describe, expect, it } from 'vitest';

import { firstGear, type Gear, GEARS, Pace, Pulse } from '../../src/app/pace';

/** A computer: how long a picture takes in a gear. The screen shows pictures only at its own pace. */
interface Machine {
  /** Time of the graphics card for "medium" (ms). */
  card: number;
  /** Time of the processor in each level (ms). */
  processor?: Partial<Record<Gear['level'], number>>;
  /** Pictures per second of the screen. */
  screen?: number;
}

const gap = ({ card, processor = {}, screen = 60 }: Machine, gear: number): number => {
  const { level, cost } = GEARS[gear] as Gear;
  const beat = 1000 / screen;
  return Math.ceil(Math.max(card * cost, processor[level] ?? 3) / beat - 0.02) * beat;
};

/** Lets the time run and notes the gear at every change. */
function run(pace: Pace, machine: Machine, seconds: number): { gears: number[]; times: number[]; changes: number } {
  const gears = [pace.gear];
  const times = [0];
  let t = 0;
  while (t < seconds * 1000) {
    const g = gap(machine, pace.gear);
    t += g;
    if (pace.picture(g)) {
      gears.push(pace.gear);
      times.push(t / 1000);
    }
  }
  return { gears, times, changes: gears.length - 1 };
}

const label = (gear: number): string => `${(GEARS[gear] as Gear).level} ${(GEARS[gear] as Gear).scale}`;

describe('the pace of drawing', () => {
  it('leaves a fast computer alone', () => {
    const pace = new Pace(firstGear('high'));
    expect(run(pace, { card: 3 }, 300).changes).toBe(0);
  });

  it('finds the right gear for a slow card within a few seconds, and stays in time', () => {
    for (const card of [24, 32, 40, 52]) {
      const machine = { card };
      const pace = new Pace(firstGear('medium'));
      const { times } = run(pace, machine, 8);
      expect(gap(machine, pace.gear), `card ${card} ms: ${label(pace.gear)}`).toBeLessThan(18);
      expect(times[1], `card ${card} ms`).toBeLessThan(4);
      // Later it may try more now and then, but most of the time it is in time.
      let good = 0;
      let all = 0;
      for (let t = 0; t < 240000; ) {
        const g = gap(machine, pace.gear);
        t += g;
        all += g;
        if (g < 18) good += g;
        pace.picture(g);
      }
      expect(good / all, `card ${card} ms`).toBeGreaterThan(0.93);
    }
  });

  it('ends in the last gear when even that is too slow, after one step', () => {
    const pace = new Pace(firstGear('medium'));
    const { gears, times } = run(pace, { card: 250 }, 60);
    expect(pace.gear).toBe(GEARS.length - 1);
    expect(gears).toHaveLength(2);
    expect(times[1]).toBeLessThan(4);
  });

  it('does not make the picture worse when the screen is slow and not the computer', () => {
    for (const level of ['high', 'medium'] as const) {
      const pace = new Pace(firstGear(level));
      run(pace, { card: 3, screen: 30 }, 40);
      expect(label(pace.gear)).toBe(`${level} 1`);
    }
  });

  it('still helps when a slow screen is followed by a scene that is really too heavy', () => {
    const pace = new Pace(firstGear('high'));
    run(pace, { card: 3, screen: 30 }, 40);
    expect(label(pace.gear)).toBe('high 1');
    const heavy = { card: 80, screen: 30 };
    expect(gap(heavy, pace.gear)).toBeGreaterThan(120);
    run(pace, heavy, 15);
    expect(gap(heavy, pace.gear)).toBeLessThan(34);
  });

  it('draws fewer things, not only fewer pixels, when the processor is the slow part', () => {
    const machine = { card: 8, processor: { medium: 30, low: 14 } };
    const pace = new Pace(firstGear('medium'));
    run(pace, machine, 20);
    expect((GEARS[pace.gear] as Gear).level).toBe('low');
    expect(gap(machine, pace.gear)).toBeLessThan(18);
  });

  it('goes back up after a passing slow moment', () => {
    const pace = new Pace(firstGear('medium'));
    run(pace, { card: 60 }, 6);
    expect(pace.gear).toBeGreaterThan(firstGear('medium'));
    run(pace, { card: 6 }, 120);
    expect(label(pace.gear)).toBe('medium 1');
  });

  it('gets more detail only with a new scene, and takes it back when it is too much', () => {
    const pace = new Pace(firstGear('low'));
    run(pace, { card: 5 }, 60);
    expect(label(pace.gear)).toBe('low 1');
    expect(pace.build().level).toBe('medium');
    run(pace, { card: 5 }, 60);
    expect(label(pace.gear)).toBe('medium 1');

    const weak = new Pace(firstGear('low'));
    run(weak, { card: 33 }, 60);
    expect(weak.build().level).toBe('medium');
    run(weak, { card: 33 }, 5);
    expect(label(weak.gear)).toBe('low 1');
  });

  it('does not judge the first pictures after a pause', () => {
    const pace = new Pace(firstGear('high'));
    for (let n = 0; n < 40; n++) {
      pace.rest();
      for (let k = 0; k < 4; k++) expect(pace.picture(400)).toBe(false);
    }
    expect(pace.gear).toBe(0);
  });

  it('does not take a busy computer for a slow card', () => {
    // As recorded on a fast one, while programs of higher priority took the whole processor. Below zero: the page stood still.
    const recorded = [34, 33, -150, -100, -384, 19, -966, 50, 50];
    const changes = (known: boolean): number => {
      const pace = new Pace(firstGear('high'));
      let n = 0;
      for (let calm = 0; calm < 45; calm++) for (const gap of [...Array<number>(calm).fill(17), ...recorded]) n += Number(pace.picture(Math.abs(gap), known && gap < 0));
      return n;
    };
    expect(changes(false)).toBeGreaterThan(0);
    expect(changes(true)).toBe(0);
  });
});

describe('the pulse of the page', () => {
  it('stops when other programs take the processor, but not for a slow card or for long work of its own', () => {
    const pulse = new Pulse();
    let now = 0;
    /** The next picture comes after `gap` ms, and drawing it takes `work` ms. The timer comes every 10 ms, but not during the stop. */
    const next = (gap: number, work: number, stop?: readonly [from: number, to: number]): boolean => {
      for (let t = 10; t < gap; t += 10) if (!stop || t < stop[0] || t > stop[1]) pulse.beat(now + t);
      now += gap;
      const held = pulse.begin(now);
      now += work;
      pulse.end(now);
      return held;
    };
    expect(next(17, 6), 'in time').toBe(false);
    expect(next(250, 6), 'slow card').toBe(false);
    expect(next(17, 400), 'long work').toBe(false);
    expect(next(17, 6), 'after long work').toBe(false);
    expect(next(900, 6, [20, 880]), 'held up').toBe(true);
    expect(next(17, 6), 'afterwards').toBe(false);
  });
});
