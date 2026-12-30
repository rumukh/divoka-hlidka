import type { QualityLevel } from '../view/stage';

/**
 * Finds out how much this computer can draw in time. Pure logic: the times between pictures go in, a
 * gear comes out. It goes down at once as far as needed, and comes back up in small careful steps.
 */

export interface Gear {
  level: QualityLevel;
  /** Share of the resolution of that level. */
  scale: number;
  /** What a picture costs the graphics card, compared with "medium" in full resolution (measured). */
  cost: number;
}

export const GEARS: readonly Gear[] = [
  { level: 'high', scale: 1, cost: 2 },
  { level: 'high', scale: 0.86, cost: 1.7 },
  { level: 'medium', scale: 1, cost: 1 },
  { level: 'medium', scale: 0.86, cost: 0.86 },
  { level: 'medium', scale: 0.74, cost: 0.7 },
  { level: 'low', scale: 1, cost: 0.43 },
  { level: 'low', scale: 0.86, cost: 0.35 },
  { level: 'low', scale: 0.74, cost: 0.29 },
  { level: 'low', scale: 0.62, cost: 0.24 },
];

export const firstGear = (level: QualityLevel): number => Math.max(0, GEARS.findIndex((g) => g.level === level));

/** Milliseconds between two pictures: later than this is too late, and up to this it is in time. */
const LATE = 22.5;
const IN_TIME = 18.5;
/** What a step down aims at. */
const GOAL = 17;
/** A look ends after so many pictures, or after so many milliseconds with at least a few pictures. */
const PICTURES = 45;
const LOOK = 1200;
const FEW = 5;
/** Pictures that do not count after a change: the first ones prepare shaders and memory. */
const SETTLE = 4;
/** Without a sign of life for so long (ms) the page was held up. */
const STOPPED = 60;
/** Things must have gone well for so long before it tries more (ms), and at most this long after failures. */
const PATIENCE = 8000;
const LONGEST = 240000;

const middle = (list: readonly number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] as number;

export class Pace {
  /** Best gear for what is on the screen: a scene built with little detail cannot get more of it later. */
  private top: number;
  private readonly gaps: number[] = [];
  private sum = 0;
  private skip = SETTLE;
  private late = 0;
  private well = 0;
  private patience = PATIENCE;
  /** The last change was a try upwards. */
  private raised = false;
  /** Gear and time before the last step down, to see whether it helped. */
  private before: { gear: number; time: number } | null = null;
  /** Time between pictures (ms) that less work did not shorten: the screen or the processor sets the pace. */
  private floor = 0;

  constructor(public gear: number) {
    this.gear = Math.min(GEARS.length - 1, Math.max(0, gear));
    this.top = firstGear((GEARS[this.gear] as Gear).level);
  }

  /** A new scene is about to be built. When everything went well lately, it may be a better one. */
  build(): Gear {
    if (this.gear === this.top && this.top > 0 && this.well >= this.patience) {
      this.gear--;
      this.raised = true;
      this.well = 0;
    }
    this.top = firstGear((GEARS[this.gear] as Gear).level);
    this.before = null;
    this.rest();
    return GEARS[this.gear] as Gear;
  }

  /** Forgets the look that has just begun, after a pause or while something is loading. */
  rest(): void {
    this.gaps.length = 0;
    this.sum = 0;
    this.skip = SETTLE;
  }

  /** The time since the last picture (ms), and whether the page was held up meanwhile. True when the gear has changed. */
  picture(gap: number, held = false): boolean {
    // A page that was held up says nothing about the graphics card, and neither does the next picture, which catches up.
    if (held) this.skip = Math.max(this.skip, 2);
    if (this.skip > 0) {
      this.skip--;
      return false;
    }
    this.gaps.push(gap);
    this.sum += gap;
    if (this.gaps.length < FEW || (this.gaps.length < PICTURES && this.sum < LOOK)) return false;
    const time = middle(this.gaps);
    const span = this.sum;
    this.gaps.length = 0;
    this.sum = 0;
    const known = time > LATE && time <= this.floor * 1.25;
    const gear = known ? this.gear : this.judge(time, span);
    if (gear === this.gear) return false;
    this.gear = gear;
    this.rest();
    return true;
  }

  private judge(time: number, span: number): number {
    if (time <= LATE) {
      this.late = 0;
      this.before = null;
      this.floor = 0;
      if (time > IN_TIME) return this.gear;
      this.well += span;
      if (this.gear <= this.top || this.well < this.patience) return this.gear;
      this.well = 0;
      this.raised = true;
      return this.gear - 1;
    }
    this.well = 0;
    this.late++;
    // A little late may be a passing moment; look twice.
    if (this.late < (time > 40 ? 1 : 2)) return this.gear;
    this.late = 0;
    if (this.raised) {
      // The try was too much. Back, and more patience before the next one.
      this.raised = false;
      this.patience = Math.min(LONGEST, this.patience * 2);
      return this.gear + 1;
    }
    const { before } = this;
    if (before && time > before.time * 0.9) {
      const [now, then] = [GEARS[this.gear] as Gear, GEARS[before.gear] as Gear];
      const next = GEARS.findIndex((g, i) => i > this.gear && g.level !== now.level);
      // Fewer pixels did not help; fewer things to draw might.
      if (now.level === then.level && next > 0) return next;
      this.floor = before.time;
      this.before = null;
      return before.gear;
    }
    if (this.gear === GEARS.length - 1) return this.gear;
    this.before = { gear: this.gear, time };
    const { cost } = GEARS[this.gear] as Gear;
    const fits = GEARS.findIndex((g, i) => i > this.gear && (time * g.cost) / cost <= GOAL);
    return fits < 0 ? GEARS.length - 1 : fits;
  }
}

/**
 * Tells a busy computer from a slow graphics card. While the page waits for a slow card, a timer still comes in time. When other programs
 * take the whole processor, the timer stops as well, and drawing less would not help.
 */
export class Pulse {
  private last = 0;
  private stopped = false;

  /** Call it from a timer that comes much more often than pictures. */
  beat(now: number): void {
    if (now - this.last > STOPPED) this.stopped = true;
    this.last = now;
  }

  /** A new picture begins. True when the page was held up since the last one. */
  begin(now: number): boolean {
    this.beat(now);
    const { stopped } = this;
    this.stopped = false;
    return stopped;
  }

  /** The work for the picture is done. It was our own, and no timer can come meanwhile. */
  end(now: number): void {
    this.last = now;
  }
}
