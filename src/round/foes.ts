import { type Floor, type Land, type Offset, offset, topAt } from './land';
import type { FoeKind, Thing } from './types';

/**
 * Hunters, their dog and the cats of the town: where they walk, what they see, and what they do about it. They stay on the ground
 * of their own part of the way and never come to a stop.
 */

export type FoeState = 'walk' | 'look' | 'notice' | 'chase' | 'aim' | 'throw' | 'search' | 'dizzy' | 'fetch' | 'sleep' | 'pounce';

interface Nature {
  /** Units per second. */
  walk: number;
  run: number;
  /** How far he sees, in which angle to each side, and how near he smells or hears her in any direction. */
  sight: number;
  half: number;
  smell: number;
  /** Seconds until he is sure. */
  sure: number;
  throws: boolean;
}

const NATURE: Readonly<Record<FoeKind, Nature>> = {
  nimrod: { walk: 3.2, run: 8.9, sight: 18, half: 0.62, smell: 2.2, sure: 0.85, throws: true },
  pytlik: { walk: 2.5, run: 7.4, sight: 14, half: 0.72, smell: 1.9, sure: 1.25, throws: true },
  burt: { walk: 3.8, run: 10.4, sight: 11, half: 1, smell: 5, sure: 0.75, throws: false },
  cat: { walk: 3, run: 13, sight: 5, half: Math.PI, smell: 5, sure: 0.75, throws: false },
};

/** What comes after what, in seconds. */
const LOOK = 1.9;
const AIM = 0.62;
const THROW = 0.95;
/** Flight of a net, and how far around its middle it catches. */
export const NET_TIME = 0.5;
export const NET_WIDE = 1.65;
const AGAIN = 1.5;
const FORGET = 1.9;
const SEARCH = 2.5;
export const DIZZY = 4.2;
const POUNCE = 0.5;
/** Nobody looks up into the trees. */
const ABOVE = 5;
const TURN = 7;

export interface Net {
  s: number;
  x: number;
  y: number;
  toS: number;
  toX: number;
  toY: number;
  t: number;
}

export interface Foe {
  id: number;
  who: FoeKind;
  zone: string;
  beat: readonly { s: number; x: number }[];
  goal: number;
  back: boolean;
  s: number;
  x: number;
  y: number;
  /** Direction from the way to the right, and how far he turns his head. */
  face: number;
  look: number;
  speed: number;
  state: FoeState;
  /** Seconds in this state. */
  t: number;
  /** How sure he is that he has seen her, 0 to 1. */
  sure: number;
  sight: number;
  pace: number;
  /** Seconds since he saw her last, and where that was. */
  lost: number;
  lastS: number;
  lastX: number;
  /** Seconds until he can throw again. */
  again: number;
  net: Net | null;
  /** He stays between these places. */
  low: number;
  high: number;
  /** He has seen her at least once, and she has passed him. */
  spotted: boolean;
  passed: boolean;
  /** How often he has caught her. */
  catches: number;
}

/** What they can know about her. */
export interface Prey {
  s: number;
  x: number;
  y: number;
  vs: number;
  vx: number;
  /** Nobody sees her there. */
  hidden: boolean;
  /** Nobody can catch her at this moment. */
  safe: boolean;
  /** She runs, and can be heard. */
  loud: boolean;
}

export type FoeNews = 'notice' | 'seen' | 'lost' | 'net' | 'caught';

export function foeOf(thing: Extract<Thing, { kind: 'foe' }>, from: number, to: number, base: number, zone: string, id: number): Foe {
  const beat = thing.beat.map(([at, x]) => ({ s: from + at, x }));
  const first = beat[0] as { s: number; x: number };
  const nature = NATURE[thing.who];
  return {
    id,
    who: thing.who,
    zone,
    beat,
    goal: beat.length > 1 ? 1 : 0,
    back: false,
    s: first.s,
    x: first.x,
    y: base + (thing.y ?? 0),
    // Whoever stands there looks towards the one who comes.
    face: Math.PI,
    look: 0,
    speed: 0,
    state: thing.who === 'cat' ? 'sleep' : beat.length > 1 ? 'walk' : 'look',
    t: 0,
    sure: 0,
    sight: thing.sight ?? nature.sight,
    pace: thing.pace ?? 1,
    lost: 0,
    lastS: 0,
    lastX: 0,
    again: 0,
    net: null,
    low: from + 1,
    high: to - 1,
    spotted: false,
    passed: false,
    catches: 0,
  };
}

/** How far he sees, and in which angle to each side. */
export const sightOf = (f: Foe): { far: number; half: number } => ({ far: f.sight, half: NATURE[f.who].half });

const o: Offset = { s: 0, x: 0, y: 0 };
const floor: Floor = { y: 0, solid: null };
const turnBy = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Is something between the two that is higher than his eyes? */
function blocked(f: Foe, prey: Prey, land: Land, now: number): boolean {
  const eyes = Math.max(f.y + 2.4, prey.y + 0.8);
  for (let k = 1; k < 6; k++) {
    const s = f.s + ((prey.s - f.s) * k) / 6;
    const x = f.x + ((prey.x - f.x) * k) / 6;
    for (const solid of land.near(s)) {
      if (solid.thin) continue;
      offset(solid, now, o);
      const ds = Math.abs(s - solid.s - o.s);
      const dx = Math.abs(x - solid.x - o.x);
      const inside = solid.kind === 'trunk' ? Math.hypot(ds, dx) < solid.halfS : ds < solid.halfS && dx < solid.halfX;
      if (inside && topAt(solid, s, x, o) > eyes && solid.bottom + o.y < eyes) return true;
    }
  }
  return false;
}

/** Does he see, smell or hear her now? */
export function sees(f: Foe, prey: Prey, land: Land, now: number): boolean {
  const { half, smell } = NATURE[f.who];
  const ds = prey.s - f.s;
  const dx = prey.x - f.x;
  const far = Math.hypot(ds, dx);
  const high = prey.y - f.y;
  if (high > ABOVE || high < -3.5) return false;
  if (f.who === 'cat') return far < smell && Math.abs(high) < 2.5 && prey.loud && !prey.hidden;
  if (prey.hidden) return f.who === 'burt' && far < 3;
  if (far < smell && Math.abs(high) < 2.6) return true;
  if (far > f.sight) return false;
  return Math.abs(turnBy(Math.atan2(dx, ds) - f.face - f.look)) < half && !blocked(f, prey, land, now);
}

function enter(f: Foe, state: FoeState): void {
  f.state = state;
  f.t = 0;
}

/** Turns towards a direction. */
const face = (f: Foe, angle: number, dt: number): void => {
  f.face = turnBy(f.face + turnBy(angle - f.face) * (1 - Math.exp(-dt * TURN)));
};

/** One step towards a place. Returns the distance that is left; he stops in front of gaps, steps and walls. */
function go(f: Foe, s: number, x: number, speed: number, land: Land, now: number, dt: number): number {
  const ds = s - f.s;
  const dx = x - f.x;
  const far = Math.hypot(ds, dx);
  f.speed = 0;
  if (far < 0.15) return 0;
  face(f, Math.atan2(dx, ds), dt);
  const step = Math.min(far, speed * dt);
  const wide = land.width(f.s) - 0.9;
  const toS = Math.min(f.high, Math.max(f.low, f.s + (ds / far) * step));
  const toX = Math.min(wide, Math.max(-wide, f.x + (dx / far) * step));
  const below = land.floor(toS, toX, f.y, now, 0.3, 0.9, floor);
  if (!below || f.y - below.y > 1.4) return far;
  for (const solid of land.near(toS)) {
    if (solid.thin) continue;
    offset(solid, now, o);
    const reach = solid.kind === 'trunk' ? Math.hypot(toS - solid.s - o.s, toX - solid.x - o.x) - solid.halfS : Math.max(Math.abs(toS - solid.s - o.s) - solid.halfS, Math.abs(toX - solid.x - o.x) - solid.halfX);
    if (reach < 0.45 && topAt(solid, toS, toX, o) - f.y > 0.9 && solid.bottom + o.y < f.y + 3) return far;
  }
  f.speed = Math.hypot(toS - f.s, toX - f.x) / dt;
  f.s = toS;
  f.x = toX;
  f.y = below.y;
  return far - step;
}

/** The nearest place of his beat becomes the next one. */
function goBack(f: Foe): void {
  let best = 0;
  f.beat.forEach((place, i) => {
    const than = f.beat[best] as { s: number; x: number };
    if (Math.hypot(place.s - f.s, place.x - f.x) < Math.hypot(than.s - f.s, than.x - f.x)) best = i;
  });
  f.goal = best;
  enter(f, 'walk');
}

/** A cone has hit his hat, or the dog runs after it. */
export function hitFoe(f: Foe, s: number, x: number): void {
  f.sure = 0;
  f.net = null;
  f.look = 0;
  f.lastS = s;
  f.lastX = x;
  enter(f, f.who === 'burt' ? 'fetch' : 'dizzy');
}

/** Whoever has caught her falls over himself afterwards. The more often it happens, the longer she has to get away. */
export function stumble(f: Foe): void {
  f.sure = 0;
  f.net = null;
  f.catches = Math.min(3, f.catches + 1);
  enter(f, 'dizzy');
  f.t = DIZZY - 1 - 3.4 * f.catches;
}

/** One step of a foe. `quiet`: how much longer than usual he needs to be sure. */
export function updateFoe(f: Foe, prey: Prey, land: Land, now: number, dt: number, quiet: number, tell: (what: FoeNews, f: Foe) => void): void {
  const nature = NATURE[f.who];
  f.t += dt;
  f.again = Math.max(0, f.again - dt);
  flyNet(f, prey, dt, tell);
  const seen = !prey.safe && sees(f, prey, land, now);
  const far = Math.hypot(prey.s - f.s, prey.x - f.x);
  const wary = f.state === 'walk' || f.state === 'look' || f.state === 'notice' || f.state === 'sleep';
  if (wary) f.sure = seen ? Math.min(1, f.sure + (dt / (nature.sure * quiet)) * Math.max(0.55, 1.6 - far / f.sight)) : Math.max(0, f.sure - dt * 0.55);
  if (seen) {
    f.lost = 0;
    f.lastS = prey.s;
    f.lastX = prey.x;
  } else f.lost += dt;
  switch (f.state) {
    case 'walk': {
      f.look *= Math.exp(-dt * 6);
      const place = f.beat[f.goal] as { s: number; x: number };
      const before = f.s;
      if (go(f, place.s, place.x, nature.walk * f.pace, land, now, dt) < 0.2 || (f.t > 1 && Math.abs(f.s - before) + f.speed < 1e-4)) enter(f, f.who === 'cat' ? 'sleep' : 'look');
      if (f.sure > 0.25) startle(f, tell);
      break;
    }
    case 'look':
      f.speed = 0;
      f.look = Math.sin(f.t * (f.beat.length > 1 ? 3.2 : 1.1)) * (f.beat.length > 1 ? 0.95 : 1.25);
      if (f.sure > 0.25) startle(f, tell);
      else if (f.beat.length > 1 && f.t > LOOK) {
        if (f.goal + (f.back ? -1 : 1) < 0 || f.goal + (f.back ? -1 : 1) >= f.beat.length) f.back = !f.back;
        f.goal += f.back ? -1 : 1;
        enter(f, 'walk');
      }
      break;
    case 'sleep':
      f.speed = 0;
      if (f.sure > 0.25) startle(f, tell);
      break;
    case 'notice':
      f.speed = 0;
      f.look *= Math.exp(-dt * 8);
      face(f, Math.atan2(f.lastX - f.x, f.lastS - f.s), dt);
      if (f.sure >= 1) {
        f.spotted = true;
        enter(f, f.who === 'cat' ? 'pounce' : 'chase');
        tell('seen', f);
      } else if (f.sure <= 0.02) enter(f, f.who === 'cat' ? 'sleep' : 'walk');
      break;
    case 'chase':
      go(f, f.lastS, f.lastX, nature.run * f.pace, land, now, dt);
      if (f.lost > FORGET) {
        enter(f, 'search');
        tell('lost', f);
      } else if (seen && !prey.safe && far < 1.3 && Math.abs(prey.y - f.y) < 1.5) tell('caught', f);
      else if (nature.throws && seen && f.again <= 0 && far < 9.5 && Math.abs(prey.y - f.y) < 3.6) enter(f, 'aim');
      break;
    case 'aim':
      f.speed = 0;
      face(f, Math.atan2(prey.x - f.x, prey.s - f.s), dt);
      if (f.t < AIM) break;
      // He throws where she is going to be.
      f.net = { s: f.s, x: f.x, y: f.y + 2.4, toS: prey.s + clampLead(prey.vs), toX: prey.x + clampLead(prey.vx), toY: prey.y, t: 0 };
      enter(f, 'throw');
      tell('net', f);
      break;
    case 'throw':
      f.speed = 0;
      if (f.t < THROW) break;
      f.again = AGAIN;
      enter(f, 'chase');
      break;
    case 'search':
      f.speed = 0;
      f.look = Math.sin(f.t * 3.6) * 1.1;
      if (seen) enter(f, 'chase');
      else if (f.t > SEARCH) goBack(f);
      break;
    case 'dizzy':
      f.speed = 0;
      if (f.t > DIZZY) enter(f, 'search');
      break;
    case 'fetch':
      // To the cone, and proudly home with it.
      if (f.t < 2.2) go(f, f.lastS, f.lastX, nature.run, land, now, dt);
      else {
        const home = f.beat[0] as { s: number; x: number };
        go(f, home.s, home.x, nature.walk * 1.5, land, now, dt);
        if (f.t > 7) goBack(f);
      }
      break;
    case 'pounce':
      go(f, f.lastS, f.lastX, nature.run, land, now, dt);
      if (!prey.safe && far < 1.3 && Math.abs(prey.y - f.y) < 1.6) tell('caught', f);
      else if (f.t > POUNCE) {
        f.sure = 0;
        goBack(f);
      }
      break;
  }
}

const clampLead = (v: number): number => Math.min(6, Math.max(-6, v * NET_TIME));

function startle(f: Foe, tell: (what: FoeNews, f: Foe) => void): void {
  enter(f, 'notice');
  tell('notice', f);
}

function flyNet(f: Foe, prey: Prey, dt: number, tell: (what: FoeNews, f: Foe) => void): void {
  const { net } = f;
  if (!net) return;
  net.t += dt;
  if (net.t < NET_TIME) return;
  f.net = null;
  if (!prey.safe && Math.hypot(prey.s - net.toS, prey.x - net.toX) < NET_WIDE && Math.abs(prey.y - net.toY) < 1.9) tell('caught', f);
}
