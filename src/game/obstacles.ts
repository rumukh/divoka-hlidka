import type { Entity, EntityKind } from './types';

/**
 * Where obstacles are at a moment, and how close somebody is to them. Pure functions of the time: the
 * flight asks them about now, the bot about the next second, and the pictures show the same.
 */

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export const OBSTACLES: ReadonlySet<EntityKind> = new Set(['post', 'beam', 'ball', 'fall', 'wall', 'hoop', 'rotor', 'jet']);

/** Pendulums hang from this height above the path and swing this far to each side (radians). */
export const PENDULUM = { pivot: 14, swing: 0.3, pace: 1.5 };

/** Obstacles that grow thinner towards their free end, like their models: share of the radius there, and over which length. */
const TAPER: Readonly<Record<string, readonly [number, number]>> = {
  stalactite: [0.35, 4],
  stalagmite: [0.35, 4],
  crystal: [0.4, 4],
  stone: [0.35, 1.6],
  chimney: [0.5, 1.6],
};

/**
 * Things that hang: how high their body is and how wide what holds it, both in radii. `keel`: how wide
 * the body is at its lowest point, when it is not flat there. Those with an `axle` (height above the
 * path) swing around it, so that their ropes lean while the body moves.
 */
const HANGING: Readonly<Record<string, { body: number; rope: number; keel?: number; axle?: number }>> = {
  bell: { body: 1.3, rope: 0.62, axle: 12 },
  swing: { body: 1.95, rope: 0.55, keel: 0.4, axle: 11.6 },
  weight: { body: 2, rope: 0.25 },
};

/** Looks that a strong dash can burst. In the library: paper, glass and thin wood, but nothing that is alive. */
export const CRUMBLY: ReadonlySet<string> = new Set([
  'crystal', 'stalactite', 'stalagmite', 'stone', 'mushroom', 'web', 'boards', 'crate', 'ice', 'pillar', 'islet', 'log', 'trunk', 'chimney', 'laundry', 'lampion', 'barrel', 'thorn',
  'pile', 'tome', 'tumbler', 'plank', 'ladder', 'stand', 'boat', 'bottle', 'pencil', 'ruler', 'quill', 'shaving',
  'papertree', 'bloom', 'mound', 'cloudlet', 'bough', 'washing', 'hedge', 'plane', 'crane', 'horse', 'blackpine', 'loose',
  'jar', 'parcel', 'paperball', 'candle', 'sausages', 'waxstick',
]);

/** Seconds of warning before a jet bursts out. */
export const JET_WARNING = 0.75;

/** Angle of a pendulum at a moment, positive to the right. */
export const swingAt = (e: Entity, time: number): number => Math.sin(time * PENDULUM.pace + e.phase) * PENDULUM.swing;

/** Angle of the first arm of a rotor at a moment, counter-clockwise from the right as the player sees it. */
export const rotorAngle = (e: Entity, time: number): number => (time * e.spin + e.phase) * TAU;

/** 0 = quiet, rising to 1 = about to burst out, 2 = on. */
export function jetAt(e: Entity, time: number): number {
  const { cycle } = e;
  if (!cycle) return 0;
  const t = ((((time / cycle.period + cycle.phase) % 1) + 1) % 1) * cycle.period;
  if (t < cycle.on) return 2;
  const left = cycle.period - t;
  return left < JET_WARNING ? 1 - left / JET_WARNING : 0;
}

export interface Spot {
  x: number;
  y: number;
}

/** Place of an obstacle in the corridor. For posts, `y` is only how far they are pushed up or down. */
export function placeAt(e: Entity, time: number, out: Spot): Spot {
  out.x = e.baseX;
  out.y = e.baseY;
  const { move, cross } = e;
  if (move) {
    const k = Math.sin((time / move.period + (move.phase ?? 0)) * TAU);
    out.x += (move.x ?? 0) * k;
    out.y += (move.y ?? 0) * k;
  }
  if (cross && e.began >= 0) {
    const t = clamp((time - e.began) / cross.time, 0, 1);
    out.x = e.baseX + (cross.x - e.baseX) * t;
    out.y = e.baseY + (cross.y - e.baseY) * t + Math.sin(t * Math.PI) * cross.high;
  }
  return out;
}

/** Distance from the axis of an obstacle (or from the centre of a ball) at which it is hit, at height `y`. */
export function girth(e: Entity, y: number): number {
  // Floating rocks are pointed at the bottom.
  if (e.kind === 'ball') return e.look === 'islet' ? e.radius * (1 - 0.45 * clamp((e.y - y) / e.radius, 0, 1)) : e.radius;
  const hangs = e.kind === 'post' && e.low > -50 ? HANGING[e.look] : undefined;
  if (hangs) {
    const up = (y - e.low) / e.radius;
    const { keel = 1 } = hangs;
    return e.radius * (up > hangs.body ? hangs.rope : Math.min(1, keel + (1 - keel) * Math.max(0, up)));
  }
  const taper = e.kind === 'beam' ? undefined : TAPER[e.look];
  if (!taper) return e.radius;
  const end = e.low > -50 ? y - e.low : e.high < 50 ? e.high - y : Infinity;
  return e.radius * Math.min(1, taper[0] + ((1 - taper[0]) * Math.max(0, end)) / taper[1]);
}

/** Where the axis of a post is at height `y`, when its body is at `x`: whatever swings leans. */
export function axisAt(e: Entity, x: number, y: number, time: number): number {
  if (e.look === 'pendulum') return e.baseX + (PENDULUM.pivot - y) * Math.tan(swingAt(e, time));
  const axle = e.kind === 'post' && e.low > -50 ? HANGING[e.look]?.axle : undefined;
  if (axle === undefined) return x;
  return e.baseX + (x - e.baseX) * clamp((axle - y) / (axle - e.low - e.radius), 0, 1.15);
}

/** Half of the length along the path in which an obstacle can be hit. */
export function depthOf(e: Entity): number {
  if (e.kind === 'wall' || e.kind === 'hoop') return 0.9;
  if (e.kind === 'rotor') return e.radius * 0.6 + 0.6;
  return e.radius + 0.6;
}

const spot: Spot = { x: 0, y: 0 };

/**
 * Free space between the middle of a body at (x, y) and the surface of an obstacle. A body with the
 * radius `body` touches it when this is not more than its radius. Infinity = not in reach at all.
 */
export function gapTo(e: Entity, x: number, y: number, time: number, body: number): number {
  const p = placeAt(e, time, spot);
  switch (e.kind) {
    case 'beam':
      if (x < e.low - body || x > e.high + body) return Infinity;
      return Math.abs(y - p.y) - e.radius;
    case 'ball':
      return Math.hypot(x - p.x, y - p.y) - girth(e, y - p.y + e.y);
    case 'post':
    case 'fall': {
      if (y < e.low + p.y - body || y > e.high + p.y + body) return Infinity;
      const px = axisAt(e, p.x, y - p.y, time);
      // Near the top of a post, slide over it.
      const above = e.high < 50 && y > e.high + p.y - 0.4 ? 0.5 : 0;
      return Math.hypot(x - px, above) - girth(e, y - p.y);
    }
    case 'wall': {
      let best = -Infinity;
      for (const hole of e.holes) {
        const dx = Math.abs(x - p.x - hole.x);
        const dy = Math.abs(y - p.y - hole.y);
        best = Math.max(best, hole.round ? (1 - Math.hypot(dx / hole.w, dy / hole.h)) * Math.min(hole.w, hole.h) : Math.min(hole.w - dx, hole.h - dy));
      }
      // The edge of a hole forgives a little.
      return best + body * 0.4;
    }
    case 'hoop':
      return Math.abs(Math.hypot(x - p.x, y - p.y) - e.long) - e.radius;
    case 'rotor': {
      const dx = x - p.x;
      const dy = y - p.y;
      const r = Math.hypot(dx, dy);
      const step = TAU / e.arms;
      let turn = (Math.atan2(dy, dx) - rotorAngle(e, time)) % step;
      if (turn > step / 2) turn -= step;
      else if (turn < -step / 2) turn += step;
      const along = r * Math.cos(turn);
      const aside = Math.abs(r * Math.sin(turn));
      const arm = along < 0 ? r : along > e.long ? Math.hypot(along - e.long, aside) : aside;
      return Math.min(arm, r - e.radius * 0.6) - e.radius;
    }
    case 'jet': {
      if (jetAt(e, time) < 2) return Infinity;
      if (e.flat) return x < e.low - body || x > e.high + body ? Infinity : Math.abs(y - p.y) - e.radius;
      return y < e.low - body || y > e.high + body ? Infinity : Math.abs(x - p.x) - e.radius;
    }
    default:
      return Infinity;
  }
}

/** Direction from an obstacle to a body that touches it, for the blow it gets. Not normalised. */
export function awayFrom(e: Entity, x: number, y: number, time: number, out: Spot): Spot {
  const p = placeAt(e, time, spot);
  out.x = 0;
  out.y = 0;
  switch (e.kind) {
    case 'beam':
      out.y = Math.sign(y - p.y) || 1;
      break;
    case 'post':
    case 'fall':
      out.x = x - axisAt(e, p.x, y - p.y, time) || 0.3;
      if (e.high < 50 && y > e.high + p.y - 0.4) out.y = 0.5;
      break;
    case 'jet':
      // It carries the hero along.
      if (e.flat) out.x = e.low < -50 ? 1 : -1;
      else out.y = e.low < -50 ? 1 : -1;
      break;
    case 'hoop': {
      const inside = Math.hypot(x - p.x, y - p.y) < e.long ? -1 : 1;
      out.x = (x - p.x) * inside;
      out.y = (y - p.y) * inside;
      break;
    }
    case 'wall':
      break;
    default:
      out.x = x - p.x || 0.3;
      out.y = y - p.y;
  }
  return out;
}
