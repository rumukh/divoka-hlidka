import { type Floor, type Land, middleX, type Offset, offset, type Solid, standing, topAt } from './land';
import type { PostPerks } from './perks';
import type { WalkInput } from './types';

/**
 * How she runs, jumps, glides and climbs. One small step after another, without memory outside of the body itself: the round
 * moves her with it, and the bot tries out on a copy what would happen.
 */

export const RUN = 11.5;
export const JUMP = 15.6;
export const GLIDE = 12.8;
export const SINK = 4.1;
export const CLIMB = 7.6;
/** Half size of her feet and of her body, and her height. */
export const FOOT = 0.34;
export const WAIST = 0.46;
export const TALL = 1.2;
/** So much higher things she simply steps onto. */
export const STEP_UP = 0.62;
/** In the air only the edges of what is hardly above her feet. */
const LIP = 0.28;
/** An edge that is no higher than this above her feet is reached with a hop. */
const REACH = 1.35;
/** Around thicker trunks she does not swing past. */
const SLIM = 1.6;

const GRIP = 82;
const DRIFT = 38;
const RISE = 36;
const DROP = 54;
const FASTEST = 34;
/** A jump still counts so long after an edge (longer with `help`), and so long before landing. */
const COYOTE = 0.13;
const KIND = 0.19;
const EARLY = 0.15;
/** After a jump from a trunk she does not cling to it again at once. */
const LET_GO = 0.38;
/** How near to a trunk her middle is while she climbs. */
const CLING = 0.42;
/** As far around a trunk as she can still be seen. */
const AROUND = 1.75;
/** Fast as the wind. */
export const EXPRESS = 1.65;

/** Whoever would miss a landing above a gap by no more than this is carried there by the air, at most so fast. */
const NEARLY = 1.15;
const HELP = 3.6;
/** So many seconds before the landing the help begins, and in a glide, where there is time enough. */
const SOON = 0.62;
const SOON_GLIDE = 0.36;
/** On something narrower than this she is kept in the middle a little. */
const NARROW = 1.25;

export type Mode = 'ground' | 'air' | 'glide' | 'climb';

export interface Body {
  s: number;
  x: number;
  y: number;
  vs: number;
  vx: number;
  vy: number;
  mode: Mode;
  /** What she stands on or clings to; null = the ground, or nothing. */
  on: Solid | null;
  /** Where she looks: angle from the way to the right. */
  face: number;
  /** On a trunk: how far around it, 0 = on the side of the camera. */
  angle: number;
  /** On a wall: which way it faces. */
  normalS: number;
  normalX: number;
  coyote: number;
  early: number;
  letGo: number;
  /** What she has just jumped off. */
  left: Solid | null;
  /** Letting go of the button still makes the jump shorter. */
  rising: boolean;
  /** Units glided since she left the ground. */
  far: number;
}

export const newBody = (s = 0, x = 0, y = 0): Body => ({ s, x, y, vs: 0, vx: 0, vy: 0, mode: 'ground', on: null, face: 0, angle: 0, normalS: -1, normalX: 0, coyote: 0, early: 0, letGo: 0, left: null, rising: false, far: 0 });

/** What the body has to know about the world around it. */
export interface Around {
  land: Land;
  perks: PostPerks;
  /** She cannot go farther back or forward than this. */
  from: number;
  to: number;
  wind: { s: number; x: number };
  /** Speed of the rising air at a place, 0 = none. */
  lift(s: number, x: number, y: number, now: number): number;
  /** She sits on something that moves by itself with this speed; 0 = she runs. */
  ride: number;
  express: boolean;
  /** Kind hands for people: late jumps, near misses and narrow beams are forgiven a little. The bot goes without them. */
  help?: boolean;
}

export type Moment = 'jump' | 'bounce' | 'land' | 'open' | 'fold' | 'grab' | 'leave';
export type Tell = (what: Moment, value: number, solid: Solid | null) => void;
const silent: Tell = () => undefined;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const towards = (value: number, goal: number, by: number): number => (value < goal ? Math.min(goal, value + by) : Math.max(goal, value - by));

const o: Offset = { s: 0, x: 0, y: 0 };
const before: Offset = { s: 0, x: 0, y: 0 };
const ground: Floor = { y: 0, solid: null };

/** One step of `dt` seconds. `now` is the time of everything that moves by itself, `then` the one of the step before. */
export function move(b: Body, input: WalkInput, w: Around, now: number, then: number, dt: number, tell: Tell = silent): void {
  const n = Math.hypot(input.x, input.y);
  const k = n > 1 ? 1 / n : 1;
  const ix = input.x * k;
  const iy = input.y * k;
  b.coyote = Math.max(0, b.coyote - dt);
  b.letGo = Math.max(0, b.letGo - dt);
  b.early = input.jump ? EARLY : Math.max(0, b.early - dt);
  if (b.mode === 'climb') {
    climb(b, ix, iy, w, now, dt, tell);
    return;
  }
  if (b.mode === 'ground' && b.on) carry(b, b.on, now, then, dt);
  steer(b, ix, iy, w, dt);
  if (b.early > 0 && (b.mode === 'ground' || b.coyote > 0)) {
    if (b.mode === 'ground' && b.on?.call) keepSpeed(b, b.on, now, then, dt);
    jump(b, w, tell);
  }
  if (b.mode !== 'ground') fly(b, input.hold, w, now, dt, tell);
  aid.s = aid.x = 0;
  if (w.help) help(b, ix, iy, w, now);
  shift(b, ix, iy, w, now, dt, tell);
  // She may have found something to climb.
  if ((b.mode as Mode) !== 'climb') settle(b, w, now, dt, tell);
}

/** What she stands on takes her along. */
function carry(b: Body, on: Solid, now: number, then: number, dt: number): void {
  offset(on, now, o);
  offset(on, then, before);
  b.s += o.s - before.s + (on.belt?.s ?? 0) * dt;
  b.x += o.x - before.x + (on.belt?.x ?? 0) * dt;
  b.y += o.y - before.y;
}

/** Whoever jumps on something that drives away goes on with its speed. */
function keepSpeed(b: Body, on: Solid, now: number, then: number, dt: number): void {
  offset(on, now, o);
  offset(on, then, before);
  b.vs += (o.s - before.s) / dt;
  b.vx += (o.x - before.x) / dt;
}

function steer(b: Body, ix: number, iy: number, w: Around, dt: number): void {
  const { perks, land } = w;
  if (w.ride > 0) {
    b.vs = towards(b.vs, w.ride, 26 * dt);
    b.vx = towards(b.vx, ix * 9.6, 34 * dt);
    b.face = Math.atan2(b.vx * 0.6, Math.max(1, b.vs));
    return;
  }
  const n = Math.hypot(ix, iy);
  let goalS = iy;
  let goalX = ix;
  let grip = DRIFT;
  let speed = RUN * perks.run * (w.express ? EXPRESS : 1);
  if (b.mode === 'ground') {
    grip = GRIP * (1 - 0.94 * (b.on ? b.on.slick : land.slick(b.s)));
    // Ice does not hold her, but it does not stop her either.
    if (grip < 20 && n < 0.1) grip = 4;
  } else if (b.mode === 'glide') {
    speed = GLIDE * perks.glide * (w.express ? 1.25 : 1);
    grip = 24;
    if (n < 0.2) {
      goalS = Math.cos(b.face) * 0.72;
      goalX = Math.sin(b.face) * 0.72;
    } else {
      // The air carries her as soon as she wants to go somewhere.
      goalS = iy / n;
      goalX = ix / n;
    }
  } else if (n < 0.1) grip = DRIFT * 0.3;
  const ds = goalS * speed - b.vs;
  const dx = goalX * speed - b.vx;
  const far = Math.hypot(ds, dx);
  const step = Math.min(1, (grip * dt) / Math.max(1e-6, far));
  b.vs += ds * step;
  b.vx += dx * step;
  if (n > 0.1) b.face = Math.atan2(ix, iy);
}

function jump(b: Body, w: Around, tell: Tell): void {
  b.vy = JUMP * Math.sqrt(w.perks.jump);
  if (b.mode === 'ground' && b.on?.belt) b.vs += b.on.belt.s;
  b.mode = 'air';
  b.on = null;
  b.early = 0;
  b.coyote = 0;
  b.rising = true;
  b.far = 0;
  tell('jump', 0, null);
}

function fly(b: Body, hold: boolean, w: Around, now: number, dt: number, tell: Tell): void {
  if (b.mode === 'air' && hold && b.vy < 1.5 && w.ride === 0) {
    b.mode = 'glide';
    tell('open', 0, null);
  } else if (b.mode === 'glide' && !hold) {
    b.mode = 'air';
    tell('fold', b.far, null);
  }
  if (b.mode === 'glide') {
    const lift = w.lift(b.s, b.x, b.y, now);
    const goal = lift > 0 ? lift : -SINK * w.perks.sink;
    b.vy = towards(b.vy, goal, (b.vy < goal ? 78 : 30) * dt);
    b.far += Math.hypot(b.vs, b.vx) * dt;
    return;
  }
  if (b.rising && !hold && b.vy > 0) {
    b.vy *= 0.52;
    b.rising = false;
  }
  if (b.vy <= 0) b.rising = false;
  b.vy = Math.max(-FASTEST, b.vy - (b.vy > 0 ? RISE : DROP) * dt);
}

const aid = { s: 0, x: 0 };

/**
 * Kind hands. In the air: whoever would miss the edge of something by a hair is carried there. On a beam or a rope: she is kept in the
 * middle. Never against what the player wants.
 */
function help(b: Body, ix: number, iy: number, w: Around, now: number): void {
  if (w.ride > 0) return;
  const { land } = w;
  if (b.mode === 'ground') {
    const { on } = b;
    if (!on || on.kind === 'trunk' || on.halfX > NARROW || Math.abs(iy) < 0.4 || Math.abs(ix) > 0.5) return;
    offset(on, now, o);
    const s = clamp(b.s + b.vs * 0.22, on.s + o.s - on.halfS, on.s + o.s + on.halfS);
    aid.x = clamp((middleX(on, s, o) - b.x) * 4, -2.2, 2.2);
    return;
  }
  if (b.vy > 4) return;
  const glides = b.mode === 'glide';
  if (glides && b.vy > 0) return;
  const push = glides ? 1 : 0.7;
  const vs = b.vs + w.wind.s * push;
  const vx = b.vx + w.wind.x * push;
  const until = (y: number): number => (glides ? (b.y - y) / Math.max(1, -b.vy) : (b.vy + Math.sqrt(b.vy * b.vy + 2 * DROP * Math.max(0, b.y - y))) / DROP);
  // Where the ground would catch her, or not.
  const down = until(land.ground(b.s));
  if (land.ground(b.s) <= b.y && !land.hole(b.s + vs * down, b.x + vx * down)) return;
  const soon = glides ? SOON_GLIDE : SOON;
  let least = NEARLY;
  let missS = 0;
  let missX = 0;
  let time = 0;
  for (const solid of land.near(b.s + vs * 0.3)) {
    if (!standing(solid, now) || (b.letGo > 0 && solid === b.left)) continue;
    offset(solid, now, o);
    const top = topAt(solid, clamp(b.s, solid.s + o.s - solid.halfS, solid.s + o.s + solid.halfS), clamp(b.x, solid.x + o.x - solid.halfX, solid.x + o.x + solid.halfX), o);
    if (top > b.y + LIP) continue;
    const t = until(top);
    if (t > soon || t < 0.01) continue;
    offset(solid, now + t, o);
    const s = b.s + vs * t;
    const x = b.x + vx * t;
    const ds = s - solid.s - o.s;
    const dx = x - middleX(solid, s, o);
    let outS = Math.sign(ds) * Math.max(0, Math.abs(ds) - solid.halfS - FOOT * 0.5);
    let outX = Math.sign(dx) * Math.max(0, Math.abs(dx) - solid.halfX - FOOT * 0.5);
    if (solid.kind === 'trunk') {
      const far = Math.hypot(ds, dx);
      const out = Math.max(0, far - solid.halfS);
      outS = far > 0.01 ? (ds / far) * out : 0;
      outX = far > 0.01 ? (dx / far) * out : 0;
    }
    const miss = Math.hypot(outS, outX);
    // She lands by herself.
    if (miss === 0) return;
    if (miss < least) [least, missS, missX, time] = [miss, -outS, -outX, t];
  }
  // The edge of the ground behind a gap.
  if (time === 0 && down < soon) {
    const speed = Math.hypot(vs, vx);
    for (let far = 0.25; speed > 2 && far < NEARLY; far += 0.25) {
      const s = b.s + vs * down + (vs / speed) * far;
      const x = b.x + vx * down + (vx / speed) * far;
      if (land.hole(s, x) || land.ground(s) > b.y + LIP) continue;
      [missS, missX, time] = [(vs / speed) * far, (vx / speed) * far, down];
      break;
    }
  }
  if (time === 0) return;
  const far = Math.hypot(missS, missX);
  if ((iy * missS + ix * missX) / far < -0.35 || missS * vs + missX * vx < -0.2 * far * Math.hypot(vs, vx)) return;
  const pull = Math.min(HELP, far / Math.max(0.05, time)) / far;
  aid.s = missS * pull;
  aid.x = missX * pull;
}

/** Moves her across the ground and out of everything solid. Whoever runs into a trunk begins to climb. */
function shift(b: Body, ix: number, iy: number, w: Around, now: number, dt: number, tell: Tell): void {
  const { land } = w;
  const push = b.mode === 'glide' ? 1 : b.mode === 'air' ? 0.7 : 0.35;
  const step = b.mode === 'ground' ? STEP_UP : LIP;
  let s = clamp(b.s + (b.vs + w.wind.s * push + aid.s) * dt, w.from, w.to);
  let x = b.x + (b.vx + w.wind.x * push + aid.x) * dt;
  // A bank that is too steep, or the edge of a gap from below.
  const bank = land.hole(s, x) ? -Infinity : land.ground(s);
  // Whoever flies against a slope may not get so deep into it that the ground does not catch her any more.
  const against = b.mode !== 'ground' && bank > land.ground(b.s) + 0.01 && !land.hole(b.s, b.x);
  if (bank - b.y > (against ? LIP : STEP_UP)) {
    if (b.mode !== 'ground' && bank - b.y < REACH) hop(b, bank);
    s = b.s;
    if (!land.hole(s, x) && land.ground(s) - b.y > STEP_UP) x = b.x;
    b.vs *= 0.5;
  }
  const wide = Math.max(0.6, land.width(s) - WAIST);
  if (Math.abs(x) > wide) {
    x = clamp(x, -wide, wide);
    b.vx = 0;
  }
  for (const solid of land.near(s)) {
    if (solid.thin || !standing(solid, now) || (b.letGo > 0 && solid === b.left)) continue;
    offset(solid, now, o);
    if (b.y + TALL * 0.8 < solid.bottom + o.y) continue;
    const ds = s - solid.s - o.s;
    const dx = x - solid.x - o.x;
    if (solid.kind === 'trunk') {
      const gap = Math.hypot(ds, dx);
      const near = solid.halfS + WAIST;
      const top = solid.top + o.y;
      if (gap >= near || top - b.y < step) continue;
      const cos = gap > 0.01 ? ds / gap : -1;
      const sin = gap > 0.01 ? dx / gap : 0;
      const into = -(iy * cos + ix * sin);
      if (b.letGo <= 0 && into > 0.5) {
        grab(b, solid, tell);
        b.angle = clamp(Math.atan2(sin, -cos), -AROUND, AROUND);
        return;
      }
      if (b.mode !== 'ground' && top - b.y < REACH && into > 0.2) hop(b, top);
      s = solid.s + o.s + cos * near;
      x = solid.x + o.x + sin * near;
      continue;
    }
    const deepS = solid.halfS + WAIST - Math.abs(ds);
    const deepX = solid.halfX + WAIST - Math.abs(dx);
    if (deepS <= 0 || deepX <= 0) continue;
    const top = topAt(solid, clamp(s, solid.s + o.s - solid.halfS, solid.s + o.s + solid.halfS), clamp(x, solid.x + o.x - solid.halfX, solid.x + o.x + solid.halfX), o);
    if (top - b.y < step) continue;
    const along = deepS < deepX;
    const normalS = along ? Math.sign(ds) || -1 : 0;
    const normalX = along ? 0 : Math.sign(dx) || 1;
    const into = -(iy * normalS + ix * normalX);
    if (solid.rough && b.letGo <= 0 && into > 0.5) {
      grab(b, solid, tell);
      b.normalS = normalS;
      b.normalX = normalX;
      return;
    }
    if (b.mode !== 'ground' && top - b.y < REACH && into > 0.2) hop(b, top);
    if (along) {
      s = solid.s + o.s + normalS * (solid.halfS + WAIST);
      if (b.vs * normalS < 0) b.vs = 0;
    } else {
      x = solid.x + o.x + normalX * (solid.halfX + WAIST);
      if (b.vx * normalX < 0) b.vx = 0;
    }
  }
  b.s = s;
  b.x = x;
}

/** Pulls herself up over an edge. */
function hop(b: Body, edge: number): void {
  b.vy = Math.max(b.vy, Math.sqrt(2 * RISE * Math.max(0.1, edge - b.y + 0.22)));
  b.rising = false;
  if (b.mode === 'glide') b.mode = 'air';
}

function settle(b: Body, w: Around, now: number, dt: number, tell: Tell): void {
  const { land } = w;
  if (b.mode === 'ground') {
    const floor = land.floor(b.s, b.x, b.y, now, FOOT, STEP_UP, ground);
    // Down a slope she stays on the ground, over an edge she runs into the air.
    if (floor && b.y - floor.y < 0.42 + Math.hypot(b.vs, b.vx) * dt * 1.2) {
      b.y = floor.y;
      b.vy = 0;
      if (floor.solid !== b.on) {
        b.on = floor.solid;
        if (floor.solid?.bounce) spring(b, floor.solid, tell);
        else tell('land', 0, floor.solid);
      }
      return;
    }
    b.mode = 'air';
    b.on = null;
    b.vy = 0;
    b.coyote = w.help ? KIND : COYOTE;
    b.rising = false;
    b.far = 0;
  }
  let y = b.y + b.vy * dt;
  if (b.vy > 0) {
    for (const solid of land.near(b.s)) {
      if (solid.thin || solid.kind === 'trunk' || !standing(solid, now)) continue;
      offset(solid, now, o);
      if (Math.abs(b.s - solid.s - o.s) > solid.halfS + FOOT || Math.abs(b.x - middleX(solid, b.s, o)) > solid.halfX + FOOT) continue;
      const roof = solid.bottom + o.y - TALL;
      if (b.y <= roof + 0.05 && y > roof) {
        y = roof;
        b.vy = 0;
      }
    }
  } else {
    const floor = land.floor(b.s, b.x, b.y, now, FOOT, LIP, ground);
    if (floor && y <= floor.y) {
      const speed = -b.vy;
      b.y = floor.y;
      b.vy = 0;
      if (b.mode === 'glide') tell('fold', b.far, floor.solid);
      b.mode = 'ground';
      b.on = floor.solid;
      if (floor.solid?.bounce) spring(b, floor.solid, tell);
      else tell('land', speed, floor.solid);
      return;
    }
  }
  b.y = y;
}

function spring(b: Body, solid: Solid, tell: Tell): void {
  b.vy = solid.bounce;
  b.mode = 'air';
  b.on = null;
  b.rising = false;
  b.coyote = 0;
  b.far = 0;
  tell('bounce', solid.bounce, solid);
}

// ------------------------------------------------------------------------------ climbing

function grab(b: Body, solid: Solid, tell: Tell): void {
  if (b.mode === 'glide') tell('fold', b.far, solid);
  b.mode = 'climb';
  b.on = solid;
  b.vs = b.vx = b.vy = 0;
  b.rising = false;
  tell('grab', 0, solid);
}

function release(b: Body, tell: Tell): void {
  b.left = b.on;
  b.on = null;
  b.letGo = LET_GO;
  b.mode = 'air';
  b.far = 0;
  tell('leave', 0, b.left);
}

function climb(b: Body, ix: number, iy: number, w: Around, now: number, dt: number, tell: Tell): void {
  const solid = b.on as Solid;
  if (!standing(solid, now)) {
    release(b, tell);
    return;
  }
  offset(solid, now, o);
  const { land, perks } = w;
  const round = solid.kind === 'trunk';
  const middleS = solid.s + o.s;
  const middleX = solid.x + o.x;
  const pace = CLIMB * perks.climb * (w.express ? 1.5 : 1);
  // Up is forward; on a wall beside the way it is also "into the wall".
  const up = round || b.normalS !== 0 ? iy : clamp(iy - ix * b.normalX, -1, 1);
  if (b.early > 0) {
    leapOff(b, ix, iy, round, w, tell);
    return;
  }
  b.vy = up * pace;
  const y = b.y + b.vy * dt;
  let outS = b.normalS;
  let outX = b.normalX;
  let top = solid.top + o.y;
  if (round) {
    const radius = solid.halfS + CLING;
    b.angle = clamp(b.angle + (ix * pace * dt) / radius, -AROUND, AROUND);
    outS = -Math.cos(b.angle);
    outX = Math.sin(b.angle);
    b.s = middleS + outS * radius;
    b.x = middleX + outX * radius;
  } else {
    if (b.normalS !== 0) {
      b.s = middleS + b.normalS * (solid.halfS + CLING);
      b.x = clamp(b.x + ix * pace * dt, middleX - solid.halfX + 0.2, middleX + solid.halfX - 0.2);
    } else b.x = middleX + b.normalX * (solid.halfX + CLING);
    top = topAt(solid, clamp(b.s, middleS - solid.halfS, middleS + solid.halfS), clamp(b.x, middleX - solid.halfX, middleX + solid.halfX), o);
  }
  b.face = Math.atan2(-outX, -outS);
  if (up > 0.1) {
    if (y >= top - 0.35) {
      // Over the edge.
      b.y = y;
      release(b, tell);
      b.vy = 9.2;
      b.vs = -outS * (3.4 + (round ? solid.halfS : 0));
      b.vx = -outX * (3.4 + (round ? solid.halfS : 0));
      return;
    }
    // A platform around the trunk: she stands on it, and can climb on from there.
    const deck = land.floor(b.s, b.x, y, now, FOOT, 0, ground, solid);
    if (deck?.solid && deck.y > b.y + 0.001) {
      b.y = deck.y;
      stand(b, deck.solid, tell);
      return;
    }
  } else if (up < -0.1) {
    const deck = land.floor(b.s, b.x, b.y, now, FOOT, 0.2, ground, solid);
    if (deck && y <= deck.y) {
      b.y = deck.y;
      stand(b, deck.solid, tell);
      return;
    }
    if (y < solid.bottom + o.y) {
      release(b, tell);
      b.vy = 0;
      return;
    }
  }
  b.y = y;
}

function stand(b: Body, on: Solid | null, tell: Tell): void {
  b.left = b.on;
  b.letGo = 0.16;
  b.mode = 'ground';
  b.on = on;
  b.vs = b.vx = b.vy = 0;
  tell('leave', 0, b.left);
  tell('land', 0, on);
}

/** Off in the direction that is pressed, or straight away from the trunk. */
function leapOff(b: Body, ix: number, iy: number, round: boolean, w: Around, tell: Tell): void {
  const outS = round ? -Math.cos(b.angle) : b.normalS;
  const outX = round ? Math.sin(b.angle) : b.normalX;
  const n = Math.hypot(ix, iy);
  let ds = n > 0.3 ? iy / n : outS;
  let dx = n > 0.3 ? ix / n : outX;
  // Never through a wall. Around a slim trunk she swings past its side.
  const into = -(ds * outS + dx * outX);
  if (into > 0.2 && !(round && (b.on as Solid).halfS < SLIM)) {
    ds += outS * into * 1.4;
    dx += outX * into * 1.4;
  } else if (into > 0.2) dx += (Math.sign(outX) || Math.sign(ix) || 1) * 0.55;
  const speed = RUN * 0.92 * w.perks.run;
  release(b, tell);
  b.vs = ds * speed;
  b.vx = dx * speed;
  b.vy = JUMP * 0.9 * Math.sqrt(w.perks.jump);
  b.early = 0;
  b.rising = true;
  b.face = Math.atan2(dx, ds);
  tell('jump', 0, null);
}
