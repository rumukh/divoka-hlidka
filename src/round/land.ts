import { emptyFrame, FlightPath } from '../core/path';
import type { BlockSpec, Gap, Stretch, Sway, Thing } from './types';

/**
 * The ground and everything one can stand on, in way space. Pure functions of the time: the body asks them about now, the
 * bot about the next seconds, and the pictures draw the same.
 */

const TAU = Math.PI * 2;
/** Heights of the ground are kept for every half unit of the way. */
const FINE = 2;
/** Solids are looked up in slices of the way of this length. */
const SLICE = 12;
/** So long after breaking a weak block is back. */
export const MENDED = 4;
/** A swinging solid is never farther away from its place than this, for the look-up. */
const MARGIN = 2;

export interface Solid {
  id: number;
  kind: 'block' | 'trunk' | 'rope';
  look: string;
  /** Middle and half sizes at rest. For trunks both are the radius. */
  s: number;
  x: number;
  halfS: number;
  halfX: number;
  top: number;
  bottom: number;
  /** Rise of the upper side for each unit along the way and to the right. */
  riseS: number;
  riseX: number;
  /** Ropes: how far they lead to the right, and how deep they hang. */
  aside: number;
  sag: number;
  thin: boolean;
  rough: boolean;
  bounce: number;
  slick: number;
  belt: { s: number; x: number } | null;
  move: Sway | null;
  wheel: BlockSpec['wheel'] | null;
  weak: number;
  call: BlockSpec['call'] | null;
  /** When the signal was given, and when she stepped on a weak one; -1 = not yet. */
  called: number;
  worn: number;
  /** Where in the script it comes from, for the scenery. */
  zone: string;
}

/** How far a solid is from its place. */
export interface Offset {
  s: number;
  x: number;
  y: number;
}

export interface Hole extends Gap {
  /** Way positions, and the height of the water or the end of the fall. */
  from: number;
  to: number;
  left: number;
  right: number;
  y: number;
}

/** What is below somebody. */
export interface Floor {
  y: number;
  /** The solid, or null for the ground. */
  solid: Solid | null;
}

const ease = (t: number): number => t * t * (3 - 2 * t);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const still: Offset = { s: 0, x: 0, y: 0 };

/** Is it there at this moment? A weak block breaks under her and comes back. */
export function standing(solid: Solid, now: number): boolean {
  if (solid.weak <= 0 || solid.worn < 0) return true;
  const t = now - solid.worn;
  return t < solid.weak || t > solid.weak + MENDED;
}

/** How far it is from its place at this moment. */
export function offset(solid: Solid, now: number, out: Offset = still): Offset {
  out.s = 0;
  out.x = 0;
  out.y = 0;
  const { move, wheel, call } = solid;
  if (move) {
    const k = Math.sin((now / move.period + (move.phase ?? 0)) * TAU);
    out.s += (move.s ?? 0) * k;
    out.x += (move.x ?? 0) * k;
    out.y += (move.y ?? 0) * k;
  }
  if (wheel) {
    const a = (now / wheel.period + (wheel.phase ?? 0)) * TAU;
    out.s += (wheel.flat ? Math.cos(a) : Math.sin(a)) * wheel.radius;
    if (wheel.flat) out.x += Math.sin(a) * wheel.radius * wheel.flat;
    else out.y += Math.cos(a) * wheel.radius;
  }
  if (call && solid.called >= 0) {
    const k = ease(clamp((now - solid.called) / call.time, 0, 1));
    out.s += (call.s ?? 0) * k;
    out.x += (call.x ?? 0) * k;
    out.y += (call.y ?? 0) * k;
  }
  return out;
}

/** Height of the upper side at a place, for a solid that is moved by `o`. */
export function topAt(solid: Solid, s: number, x: number, o: Offset): number {
  const ds = s - solid.s - o.s;
  if (solid.kind === 'rope') {
    const t = clamp(ds / solid.halfS, -1, 1);
    return solid.top + o.y + solid.riseS * ds - solid.sag * (1 - t * t);
  }
  return solid.top + o.y + solid.riseS * ds + solid.riseX * (x - solid.x - o.x);
}

/** Middle of a solid across the way: ropes lead to the side. */
export const middleX = (solid: Solid, s: number, o: Offset): number => solid.x + o.x + (solid.aside !== 0 ? (solid.aside * (s - solid.s - o.s)) / (2 * solid.halfS) : 0);

/** The way of a round, or of one of its secret hollows. */
export class Land {
  readonly path: FlightPath;
  /** Height at which each stretch begins. */
  readonly bases: number[] = [];
  readonly solids: Solid[] = [];
  readonly holes: Hole[] = [];
  private readonly heights: Float32Array;
  private readonly depths: Float32Array;
  private readonly ice: { from: number; to: number; slick: number }[] = [];
  private readonly slices: Solid[][];
  /** Those that move far do not stay in their slices. */
  private readonly roaming: Solid[] = [];
  private readonly frame = emptyFrame();

  constructor(
    readonly stretches: readonly Stretch[],
    count: () => number,
    start?: { x: number; y: number; z: number },
  ) {
    this.path = new FlightPath(stretches, start);
    const { length } = this.path;
    this.heights = new Float32Array(Math.ceil(length * FINE) + 2);
    this.depths = new Float32Array(this.heights.length);
    this.slices = Array.from({ length: Math.ceil(length / SLICE) + 1 }, () => []);
    let base = 0;
    stretches.forEach((stretch, i) => {
      const from = this.path.starts[i] as number;
      this.bases.push(base);
      if (stretch.country) this.model(this.depths, stretch.country, stretch.length, from, base, false);
      const end = this.model(this.heights, stretch.land ?? [], stretch.length, from, base);
      if (!stretch.country) this.model(this.depths, stretch.land ?? [], stretch.length, from, base);
      base = end;
      if (stretch.slick) this.ice.push({ from, to: from + stretch.length, slick: stretch.slick });
      for (const thing of stretch.things ?? []) if (thing.kind === 'block' || thing.kind === 'trunk' || thing.kind === 'rope') {
        const middle = thing.kind === 'trunk' ? thing.at : thing.kind === 'rope' ? thing.from[0] : thing.at + thing.long / 2;
        this.solids.push(solidOf(thing, from, thing.low ? this.ground(from + middle) : (this.bases[i] as number), stretch.zone, count()));
      }
      for (const gap of stretch.gaps ?? []) {
        const edge = this.bases[i] as number;
        this.holes.push({ ...gap, from: from + gap.from, to: from + gap.to, left: gap.left ?? -999, right: gap.right ?? 999, y: gap.y === undefined ? Math.min(this.ground(from + gap.from), this.ground(from + gap.to)) - (gap.look === 'water' ? 1.2 : 14) : edge + gap.y });
      }
    });
    // Behind the end everything goes on as it was, also the country below something built.
    const last = Math.floor(length * FINE);
    const under = stretches[stretches.length - 1]?.country ? (this.depths[last - 1] as number) : base;
    for (let i = last; i < this.heights.length; i++) {
      this.heights[i] = base;
      this.depths[i] = under;
    }
    this.holes.sort((a, b) => a.from - b.from);
    for (const solid of this.solids) this.file(solid);
  }

  /** Writes down the heights of a stretch, which begin at 0 unless they say something else; returns the one at its end. */
  private model(heights: Float32Array, land: readonly (readonly [number, number])[], length: number, from: number, base: number, joined = true): number {
    const points: (readonly [number, number])[] = joined || land[0]?.[0] !== 0 ? [[0, joined ? 0 : (land[0]?.[1] ?? 0)], ...land.filter(([at]) => at > 0)] : [...land];
    const last = points[points.length - 1] as readonly [number, number];
    if (last[0] < length) points.push([length, last[1]]);
    let k = 0;
    for (let i = Math.ceil(from * FINE); i <= Math.ceil((from + length) * FINE) && i < heights.length; i++) {
      const at = i / FINE - from;
      while (k < points.length - 2 && at > (points[k + 1] as readonly [number, number])[0]) k++;
      const [a, y0] = points[k] as readonly [number, number];
      const [b, y1] = points[k + 1] as readonly [number, number];
      heights[i] = base + y0 + (y1 - y0) * ease(clamp((at - a) / Math.max(0.01, b - a), 0, 1));
    }
    return base + (points[points.length - 1] as readonly [number, number])[1];
  }

  private file(solid: Solid): void {
    const { move, wheel, call } = solid;
    const swing = Math.max(Math.abs(move?.s ?? 0), wheel?.radius ?? 0, Math.abs(call?.s ?? 0));
    if (swing > SLICE) {
      this.roaming.push(solid);
      return;
    }
    const reach = solid.halfS + swing + MARGIN;
    const first = clamp(Math.floor((solid.s - reach) / SLICE), 0, this.slices.length - 1);
    const last = clamp(Math.floor((solid.s + reach) / SLICE), 0, this.slices.length - 1);
    for (let i = first; i <= last; i++) (this.slices[i] as Solid[]).push(solid);
  }

  /** Everything solid that may be near a place of the way. */
  near(s: number): readonly Solid[] {
    const slice = this.slices[clamp(Math.floor(s / SLICE), 0, this.slices.length - 1)] as Solid[];
    return this.roaming.length > 0 ? [...slice, ...this.roaming] : slice;
  }

  /** Height of the ground, as if there were no gaps. */
  ground(s: number): number {
    return read(this.heights, s);
  }

  /** Height of the country, which lies below the ground where that is something built. */
  country(s: number): number {
    return read(this.depths, s);
  }

  /** The gap at a place, if there is one. */
  hole(s: number, x: number): Hole | null {
    for (const hole of this.holes) {
      if (hole.from > s) return null;
      if (s < hole.to && x > hole.left && x < hole.right) return hole;
    }
    return null;
  }

  /** How little grip the ground has here, 0 to 1. */
  slick(s: number): number {
    for (const { from, to, slick } of this.ice) if (s >= from && s < to) return slick;
    return 0;
  }

  /** Half width of the place where she can go. */
  width(s: number): number {
    return this.path.frame(s, this.frame).width;
  }

  /** Index of the stretch at `s`. */
  stretch(s: number): number {
    return this.path.section(s);
  }

  /**
   * The highest thing below `y` to stand on with feet of the half size `foot`; null above a gap. `step`: what is so much higher counts,
   * too, because one steps onto it. `without`: a solid that does not count.
   */
  floor(s: number, x: number, y: number, now: number, foot: number, step: number, out: Floor, without: Solid | null = null): Floor | null {
    let found = false;
    if (!this.hole(s, x)) {
      out.y = this.ground(s);
      out.solid = null;
      found = out.y <= y + step;
    }
    for (const solid of this.near(s)) {
      if (solid === without || !standing(solid, now)) continue;
      const o = offset(solid, now, moved);
      const ds = Math.abs(s - solid.s - o.s);
      const dx = Math.abs(x - middleX(solid, s, o));
      if (solid.kind === 'trunk') {
        if (Math.hypot(ds, dx) > solid.halfS + foot * 0.6) continue;
      } else if (ds > solid.halfS + foot || dx > solid.halfX + foot) continue;
      // At the edge of a slanting roof the height of the edge counts, not of the air beside it.
      const top = topAt(solid, clamp(s, solid.s + o.s - solid.halfS, solid.s + o.s + solid.halfS), clamp(x, solid.x + o.x - solid.halfX, solid.x + o.x + solid.halfX), o);
      if (top > y + step || (found && top <= out.y)) continue;
      out.y = top;
      out.solid = solid;
      found = true;
    }
    return found ? out : null;
  }
}
const moved: Offset = { s: 0, x: 0, y: 0 };

function read(heights: Float32Array, s: number): number {
  const at = clamp(s * FINE, 0, heights.length - 1.001);
  const i = Math.floor(at);
  const a = heights[i] as number;
  return a + ((heights[i + 1] as number) - a) * (at - i);
}

function solidOf(thing: Extract<Thing, { kind: 'block' | 'trunk' | 'rope' }>, from: number, base: number, zone: string, id: number): Solid {
  const plain: Omit<Solid, 'kind' | 's' | 'x' | 'halfS' | 'halfX' | 'top' | 'bottom'> = {
    id,
    look: thing.look,
    zone,
    riseS: 0,
    riseX: 0,
    aside: 0,
    sag: 0,
    thin: false,
    rough: false,
    bounce: 0,
    slick: 0,
    belt: null,
    move: null,
    wheel: null,
    weak: 0,
    call: null,
    called: -1,
    worn: -1,
  };
  if (thing.kind === 'trunk') {
    const { at, x, radius, top, bottom = -4 } = thing;
    return { ...plain, kind: 'trunk', s: from + at, x, halfS: radius, halfX: radius, top: base + top, bottom: base + bottom, rough: true };
  }
  if (thing.kind === 'rope') {
    const [a, x0, y0] = thing.from;
    const [b, x1, y1] = thing.to;
    const half = (b - a) / 2;
    const top = base + (y0 + y1) / 2;
    return { ...plain, kind: 'rope', s: from + a + half, x: (x0 + x1) / 2, halfS: half, halfX: 0.42, top, bottom: top - 0.3, riseS: (y1 - y0) / (b - a), aside: x1 - x0, sag: thing.sag ?? 0, thin: true };
  }
  const { at, long, x, wide, top, tall = 1 } = thing;
  return {
    ...plain,
    kind: 'block',
    s: from + at + long / 2,
    x,
    halfS: long / 2,
    halfX: wide / 2,
    top: base + top,
    bottom: base + top - tall,
    riseS: thing.lean?.s ?? 0,
    riseX: thing.lean?.x ?? 0,
    thin: thing.thin ?? false,
    rough: thing.rough ?? false,
    bounce: thing.bounce ?? 0,
    slick: thing.slick ?? 0,
    belt: thing.belt ? { s: thing.belt.s ?? 0, x: thing.belt.x ?? 0 } : null,
    move: thing.move ?? null,
    wheel: thing.wheel ?? null,
    weak: thing.weak ?? 0,
    call: thing.call ?? null,
  };
}
