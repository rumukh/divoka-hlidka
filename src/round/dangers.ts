import type { Land } from './land';
import type { Cycle, DangerSpec, Sway } from './types';

/**
 * Where everything that hurts is at a moment, and how near it is to her. Pure functions of the time, used by the round, by the
 * bot for the next second, and by the pictures.
 */

const TAU = Math.PI * 2;
const G = 44;
/** Seconds of warning before something bursts out. */
export const WARNING = 0.8;
/** A thing that falls starts when she is so near. */
const NEAR = 15;
/** Middle and radius of her body, for everything that touches it. */
const BELLY = 0.6;
const ROUND = 0.42;

export interface Danger {
  id: number;
  look: string;
  zone: string;
  shape: DangerSpec['shape'];
  /** Way position of its place, and height of its middle; `low`: it lies on the ground. */
  s: number;
  x: number;
  y: number;
  low: boolean;
  /** Half sizes along the way, across and upright. Balls: three times the radius. Bars: length, thickness, height. */
  size: readonly [number, number, number];
  move: Sway | null;
  run: DangerSpec['run'] | null;
  turn: number;
  cycle: Cycle | null;
  drop: number;
  /** When it started to fall, or -1. */
  began: number;
  /** She has passed it. */
  passed: boolean;
  /** It was on at the last look, for the sound. */
  on: boolean;
}

/** One of the things that a danger consists of at a moment. */
export interface Instance {
  s: number;
  x: number;
  /** Height of its middle. */
  y: number;
  /** Bars: angle. Runners: how far they have come. */
  turn: number;
  /** 0 = harmless, up to 1 = about to burst out, 2 = hurts. */
  power: number;
  /** Share of its size, for things that grow. */
  scale: number;
}

export const newInstance = (): Instance => ({ s: 0, x: 0, y: 0, turn: 0, power: 0, scale: 1 });

export function dangerOf(spec: DangerSpec, from: number, base: number, zone: string, id: number): Danger {
  const size = typeof spec.size === 'number' ? ([spec.size, spec.size, spec.size] as const) : spec.size;
  return {
    id,
    look: spec.look,
    zone,
    shape: spec.shape,
    s: from + spec.at,
    x: spec.x,
    y: base + (spec.y ?? 0),
    low: spec.y === undefined,
    size,
    move: spec.move ?? null,
    run: spec.run ?? null,
    turn: spec.turn ?? 0,
    cycle: spec.cycle ?? null,
    drop: spec.drop ?? 0,
    began: -1,
    passed: false,
    on: false,
  };
}

/** How long one runner needs for its way. */
const life = (run: NonNullable<Danger['run']>): number => Math.hypot(run.s ?? 0, run.x ?? 0) / run.speed;

/** Of how many things it can consist at the same time. */
export const instances = ({ run }: Danger): number => (run ? Math.max(1, Math.ceil(life(run) / run.every)) : 1);

/** Quiet, warning or on. */
export function powerAt(cycle: Cycle, now: number): number {
  const t = ((((now / cycle.period + (cycle.phase ?? 0)) % 1) + 1) % 1) * cycle.period;
  if (t < cycle.on) return 2;
  const left = cycle.period - t;
  return left < WARNING ? 1 - left / WARNING : 0;
}

/** Where the instance `i` is; false when it is not there at all. */
export function placeDanger(d: Danger, i: number, now: number, land: Land, out: Instance): boolean {
  out.s = d.s;
  out.x = d.x;
  out.turn = d.turn * now * TAU;
  out.power = d.cycle ? powerAt(d.cycle, now) : 2;
  out.scale = 1;
  const { move, run } = d;
  if (move) {
    const k = Math.sin((now / move.period + (move.phase ?? 0)) * TAU);
    out.s += (move.s ?? 0) * k;
    out.x += (move.x ?? 0) * k;
  }
  let up = 0;
  if (run) {
    const t = ((((now / run.every + (run.phase ?? 0)) % 1) + 1) % 1) * run.every + i * run.every;
    const whole = life(run);
    if (t > whole) return false;
    const far = t / whole;
    out.s += (run.s ?? 0) * far;
    out.x += (run.x ?? 0) * far;
    out.turn = t * run.speed;
    if (run.grow !== undefined) out.scale = run.grow + (1 - run.grow) * far;
    if (run.hop) up = Math.abs(Math.sin((t * run.speed) / 4)) * run.hop;
    if (run.y) up += run.y * far;
  }
  out.y = (d.low ? (land.hole(out.s, out.x)?.y ?? land.ground(out.s)) + d.size[2] * out.scale : d.y) + up;
  if (move) out.y += (move.y ?? 0) * Math.sin((now / move.period + (move.phase ?? 0)) * TAU);
  if (d.drop > 0) {
    const fallen = d.began < 0 ? 0 : 0.5 * G * (now - d.began) ** 2;
    out.y += Math.max(0, d.drop - fallen);
    out.power = d.began < 0 ? 0 : fallen < d.drop + 0.6 ? 2 : 0;
  }
  return true;
}

const at: Instance = newInstance();

/** Free space between her body at (s, x, y) and the danger at a moment; not more than 0 = it touches her. */
export function gapTo(d: Danger, now: number, land: Land, s: number, x: number, y: number): number {
  let least = Infinity;
  for (let i = 0; i < instances(d); i++) {
    if (!placeDanger(d, i, now, land, at) || at.power < 2) continue;
    const ds = s - at.s;
    const dx = x - at.x;
    const dy = y + BELLY - at.y;
    const [a, b, c] = [d.size[0] * at.scale, d.size[1] * at.scale, d.size[2] * at.scale];
    let gap: number;
    if (d.shape === 'ball') gap = Math.hypot(ds, dx, dy) - a;
    else if (d.shape === 'box') {
      const qs = Math.abs(ds) - a;
      const qx = Math.abs(dx) - b;
      const qy = Math.abs(dy) - c - (BELLY - ROUND);
      gap = Math.hypot(Math.max(qs, 0), Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qs, qx, qy), 0);
    } else {
      const cos = Math.cos(at.turn);
      const sin = Math.sin(at.turn);
      const along = Math.abs(ds * cos + dx * sin) - a;
      const aside = Math.abs(dx * cos - ds * sin) - b;
      const high = Math.abs(dy) - c - (BELLY - ROUND);
      gap = Math.hypot(Math.max(along, 0), Math.max(aside, 0), Math.max(high, 0)) + Math.min(Math.max(along, aside, high), 0);
    }
    least = Math.min(least, gap - ROUND);
  }
  return least;
}

/** Direction from the danger (from the nearest of its things) to her, for the blow she gets. */
export function awayFrom(d: Danger, now: number, land: Land, s: number, x: number): { s: number; x: number } {
  const away = { s: -1, x: 0 };
  let least = Infinity;
  for (let i = 0; i < instances(d); i++) {
    if (!placeDanger(d, i, now, land, at)) continue;
    const ds = s - at.s;
    const dx = x - at.x;
    const n = Math.hypot(ds, dx);
    if (n >= least || n < 0.05) continue;
    least = n;
    away.s = ds / n;
    away.x = dx / n;
  }
  return away;
}

/** Does it start to fall now? */
export const falls = (d: Danger, now: number, s: number, x: number): boolean => {
  if (d.drop <= 0 || d.began >= 0 || Math.abs(d.x - x) > 7 || d.s - s > NEAR || d.s < s - 1) return false;
  d.began = now;
  return true;
};
