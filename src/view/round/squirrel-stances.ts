import * as THREE from 'three';

import { TAIL_PIECES } from './squirrel-rig';

/**
 * How she holds herself. A stance is a list of places and directions in the space of the model; every way of moving writes
 * one, and what is seen is a mixture of them. Arms and legs are bent later so that the paws are where the stance wants them.
 */

export type Pair = readonly [THREE.Vector3, THREE.Vector3];
const vector = (): THREE.Vector3 => new THREE.Vector3();
const both = (): Pair => [vector(), vector()];
const RAD = Math.PI / 180;

export class Stance {
  /** Middle of the hips; turns of hips, chest and head: forward (0 = upright, 90° = on all fours), to her left, to her right side. */
  readonly hips = vector();
  readonly hipsTurn = vector();
  readonly chestTurn = vector();
  readonly headTurn = vector();
  /** Left and right: place of the wrist, direction of the fingers, of the palm, and to which side the elbow points. */
  readonly hands = both();
  readonly fingers = both();
  readonly palms = both();
  readonly elbows = both();
  /** Ankle, toes, sole, knee. */
  readonly feet = both();
  readonly toes = both();
  readonly soles = both();
  readonly knees = both();
  /** Direction of every piece of the tail: up, and to her left (radians); its flat side turns more and more to the side by z. */
  readonly tail = Array.from({ length: TAIL_PIECES }, vector);
  /** Ears back, ears apart, length of the back. */
  readonly ears = vector();
  /** Lids closed, mouth open, brows up. */
  readonly face = vector();
  /** The gliding skin; place of the bag (0 = at her side, 1 = on her back); 1 = the bag lies on her, 0 = it hangs. */
  readonly more = vector();

  private readonly all: readonly THREE.Vector3[] = [
    this.hips, this.hipsTurn, this.chestTurn, this.headTurn, ...this.hands, ...this.fingers, ...this.palms, ...this.elbows,
    ...this.feet, ...this.toes, ...this.soles, ...this.knees, ...this.tail, this.ears, this.face, this.more,
  ];

  copy(from: Stance): this {
    this.all.forEach((v, i) => v.copy(from.all[i] as THREE.Vector3));
    return this;
  }

  /** Goes the share `k` of the way to another stance. */
  lerp(to: Stance, k: number): this {
    if (k > 0) this.all.forEach((v, i) => v.lerp(to.all[i] as THREE.Vector3, k));
    return this;
  }
}

/** Mirrors a place or a direction: `x` is towards the outside. */
function pair(target: Pair, x: number, y: number, z: number): void {
  target[0].set(x, y, z);
  target[1].set(-x, y, z);
}

/**
 * The camera looks down at her from behind: a tail that rises by about 30 degrees would point right at it and show nothing
 * of its shape. So it is carried steeply while she stands, and low while she runs and glides. Here: height and bend of every
 * piece (degrees), swing to her left, and how far it turns its flat side.
 */
function lay(s: Stance, first: number, bend: number, side = 0, turn = 0, curl = 0): void {
  for (let k = 0; k < TAIL_PIECES; k++) (s.tail[k] as THREE.Vector3).set((first + bend * k + curl * k * k) * RAD, (side * (k + 1)) / TAIL_PIECES, turn * Math.min(1, k / 2));
}

/** A wave that runs through the tail. `high`: up and down, `wide`: from side to side. */
function wave(s: Stance, phase: number, high: number, wide: number, lag = 0.1): void {
  for (let k = 0; k < TAIL_PIECES; k++) {
    const a = (phase - k * lag) * Math.PI * 2;
    const grown = (k + 1) / TAIL_PIECES;
    const piece = s.tail[k] as THREE.Vector3;
    piece.x += Math.sin(a) * high * grown;
    piece.y += Math.cos(a) * wide * grown;
  }
}

/** What the ways of moving have to know. Everything is already smooth. */
export interface Motion {
  time: number;
  /** Rounds of the paws on the ground and on the bark. */
  stride: number;
  grip: number;
  speed: number;
  rise: number;
  steer: number;
  climbX: number;
  climbY: number;
  express: number;
  calm: number;
  /** She slows down in the air. */
  brake: number;
}

/** Units per second at speed 1, and up a trunk. */
const RUN = 11.5;
const CLIMB = 7.6;
/** Height of the wrist and the ankle above the ground. */
const WRIST = 0.032;
const ANKLE = 0.055;

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
/** Softly from 0 at `a` to 1 at `b`; `a` may be the larger one. */
export const ease = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const fract = (x: number): number => x - Math.floor(x);
/** Sine and cosine of so many full rounds. */
const turn = (x: number): number => Math.sin(x * Math.PI * 2);
const swing = (x: number): number => Math.cos(x * Math.PI * 2);

// --------------------------------------------------------------------------------- standing

/** Upright on her hind legs, paws in front of her chest. */
export function stand(s: Stance, m: Motion): void {
  const breath = Math.sin(m.time * 2.7);
  const sway = Math.sin(m.time * 0.9) * (1 - 0.6 * m.calm);
  s.hips.set(0.012 * sway, 0.318 + 0.005 * breath, 0);
  s.hipsTurn.set(0.05, 0, 0.02 * sway);
  s.chestTurn.set(-0.015 * breath, 0, -0.03 * sway);
  s.headTurn.set(0.03 + 0.012 * breath, 0, 0.03 * sway);
  pair(s.hands, 0.088, 0.485 + 0.008 * breath, 0.232);
  pair(s.fingers, -0.8, -0.3, 0.35);
  pair(s.palms, -0.25, -0.35, -0.9);
  pair(s.elbows, 0.85, -0.75, -0.3);
  pair(s.feet, 0.142, ANKLE, 0.03);
  pair(s.toes, 0.24, 0, 1);
  pair(s.soles, 0, -1, 0);
  pair(s.knees, 0.45, 0.1, 1);
  lay(s, 12, 13, -0.55, 0, -0.6);
  wave(s, m.time * 0.32, 0.05, 0.1 * (1 - 0.6 * m.calm), 0.12);
  s.ears.set(0, 0, 1);
  s.face.set(0, 0.78, 0);
  s.more.set(0, 0, 0);
}

/** One paw holds the strap, the other one lies on the bag. */
export function mind(s: Stance, m: Motion): void {
  const breath = Math.sin(m.time * 2.7);
  s.hands[1].set(-0.075, 0.515 + 0.008 * breath, 0.225);
  s.fingers[1].set(0.8, 0.45, 0.1);
  s.palms[1].set(0.15, -0.3, -1);
  s.elbows[1].set(-0.5, -1, -0.35);
  s.hands[0].set(0.225, 0.435 + 0.004 * breath, 0.18);
  s.fingers[0].set(-0.1, -0.35, 1);
  s.palms[0].set(-0.3, -1, -0.2);
  s.elbows[0].set(0.6, -0.7, -0.6);
}

/** One paw on the umbrella, the other one on her hip. */
export function lean(s: Stance, m: Motion): void {
  const breath = Math.sin(m.time * 2.7);
  s.hands[1].set(-0.31, 0.475 + 0.004 * breath, 0.2);
  s.fingers[1].set(0.1, -0.35, 1);
  s.palms[1].set(0, -1, -0.3);
  s.elbows[1].set(-1, -0.5, -0.4);
  s.hands[0].set(0.225, 0.425 + 0.006 * breath, 0.06);
  s.fingers[0].set(-0.75, -0.45, 0.5);
  s.palms[0].set(-0.6, -0.1, -0.8);
  s.elbows[0].set(1, 0, -0.75);
  s.hips.x += 0.025;
  s.hipsTurn.z -= 0.07;
  s.chestTurn.z += 0.09;
  s.headTurn.z -= 0.07;
}

/** Small quick steps on two legs. */
export function walk(s: Stance, m: Motion): void {
  stand(s, m);
  const way = Math.min(0.36, 3 * m.speed);
  const duty = 0.56;
  s.hips.x += 0.03 * turn(m.stride + 0.14);
  s.hips.y += 0.012 + 0.016 * swing(m.stride * 2 + 0.05);
  s.hipsTurn.set(0.16, 0.18 * turn(m.stride), 0.08 * turn(m.stride + 0.14));
  s.chestTurn.set(0.14, -0.2 * turn(m.stride), -0.06 * turn(m.stride + 0.14));
  s.headTurn.set(0.04, 0, 0.05 * turn(m.stride + 0.1));
  for (const i of [0, 1] as const) {
    const u = fract(m.stride + i * 0.5);
    paw(s.feet[i], u, duty, way * 0.5 + 0.03, way, 0.075, ANKLE);
    const lifted = u > duty ? Math.sin(((u - duty) / (1 - duty)) * Math.PI) : 0;
    s.toes[i].set(i === 0 ? 0.2 : -0.2, -0.75 * lifted * (u < (1 + duty) / 2 ? 1 : 0.1), 1);
    s.soles[i].set(0, -1, -0.7 * lifted);
    s.hands[i].z -= 0.05 * turn(m.stride + i * 0.5);
    s.hands[i].y += 0.02 * turn(m.stride * 2 + 0.2);
  }
  lay(s, 14, 14, 0.25 * turn(m.stride), 0, -0.7);
  s.face.y = 0.85;
}

/**
 * The way of a paw that touches the ground for the share `duty` of every round: there it moves back exactly as fast as the
 * ground, otherwise it swings forward. `ahead`: where it lands, `way`: how far it is carried back.
 */
function paw(out: THREE.Vector3, u: number, duty: number, ahead: number, way: number, lift: number, low: number): void {
  if (u < duty) {
    out.z = ahead - (way * u) / duty;
    out.y = low;
    return;
  }
  const t = (u - duty) / (1 - duty);
  const slope = -0.45 * (way / duty) * (1 - duty);
  const t2 = t * t;
  const t3 = t2 * t;
  out.z = (2 * t3 - 3 * t2 + 1) * (ahead - way) + (t3 - 2 * t2 + t) * slope + (3 * t2 - 2 * t3) * ahead + (t3 - t2) * slope;
  out.y = low + lift * Math.sin(Math.PI * t ** 0.85);
}

// --------------------------------------------------------------------------------- running

/** Rounds per second at a speed. */
export const strides = (speed: number): number => (speed < 0.34 ? (0.56 * RUN * speed) / Math.max(0.02, Math.min(0.36, 3 * speed)) : 2.45 + 1.4 * speed);

/** In long leaps on all fours: the hind paws push her off, the front paws catch her, and her back works like a spring. */
export function run(s: Stance, m: Motion): void {
  const phase = m.stride;
  const pace = Math.max(0.3, m.speed);
  const rate = strides(pace);
  const flat = m.express;
  /** 1 = all paws below her, -1 = stretched out. */
  const gather = swing(phase - 0.92);
  const hop = 0.045 + 0.03 * Math.min(1, pace);
  s.hips.set(0, 0.395 - 0.05 * flat + hop * turn(phase - 0.2) + 0.02 * swing(phase * 2 - 0.7), -0.2 + 0.05 * gather);
  const nod = 14 * swing(phase - 0.6);
  // Her back gets round, but hardly ever hollow.
  const round = gather > 0 ? gather : 0.25 * gather;
  s.hipsTurn.set((90 + nod - 30 * round) * RAD, 0, 0);
  s.chestTurn.set((84 + nod * 0.8 + 20 * round) * RAD, 0, 0);
  s.headTurn.set((4 - 6 * flat - 0.3 * nod + 5 * gather) * RAD, 0, 0);
  s.ears.set(0.35 + 0.7 * flat, 0.05, 1.14 - 0.14 * gather + 0.04 * flat);
  for (const i of [0, 1] as const) {
    const out = i === 0 ? 1 : -1;
    // Hind paws nearly together, front paws one after the other.
    const hind = fract(phase - i * 0.035);
    const front = fract(phase - 0.49 - i * 0.075);
    const push = 0.98;
    const hold = 0.7;
    const hindDuty = Math.min(0.6, (push * rate) / (RUN * pace));
    const frontDuty = Math.min(0.5, (hold * rate) / (RUN * pace));
    const foot = s.feet[i];
    const hand = s.hands[i];
    paw(foot, hind, hindDuty, 0.38, push, 0.2, ANKLE);
    paw(hand, front, frontDuty, 0.76, hold, 0.2, WRIST);
    foot.x = out * lerp(0.2, 0.13, ease(hindDuty, 1, hind));
    hand.x = out * lerp(0.1, 0.14, ease(frontDuty, 1, front));
    direct(s.toes[i], s.soles[i], hind, hindDuty, out * 0.12, 1.5);
    direct(s.fingers[i], s.palms[i], front, frontDuty, out * 0.05, 1.25);
    s.elbows[i].set(out * 0.45, -0.1, -1);
    s.knees[i].set(out * 0.5, 0.25, 1);
  }
  lay(s, lerp(-9, -12, flat), lerp(-1, 0.5, flat), 0, 0.12, 0);
  wave(s, phase - 0.12, 0.3 - 0.12 * flat, 0.09, 0.085);
  s.face.set(0.12 * flat, 0.72 + 0.28 * flat, 0);
  s.more.set(0, 0.8, 1);
}

/** Paws lie flat on the ground, roll off over their tips, trail behind and are ready again before they land. */
function direct(tips: THREE.Vector3, soles: THREE.Vector3, u: number, duty: number, out: number, back: number): void {
  const roll = ease(duty * 0.55, duty, u) * 0.9;
  const trail = ease(duty, duty + (1 - duty) * 0.22, u) - ease(duty + (1 - duty) * 0.35, duty + (1 - duty) * 0.75, u);
  const a = roll * (u < duty ? 1 : 1 - ease(duty + (1 - duty) * 0.35, duty + (1 - duty) * 0.75, u)) + trail * back;
  const ready = 0.3 * ease(duty + (1 - duty) * 0.6, duty + (1 - duty) * 0.8, u) * ease(1, 0.96, u);
  tips.set(out, -Math.sin(a) + ready, Math.cos(a));
  soles.set(0, -Math.cos(a), -Math.sin(a) + ready);
}

// --------------------------------------------------------------------------------- in the air

/** Off the ground with a stretch, then small like a ball, then all paws towards the landing. */
export function air(s: Stance, m: Motion): void {
  const up = ease(0.35, 0.95, m.rise);
  const down = ease(-0.15, -0.9, m.rise);
  const ball = 1 - Math.max(up, down);
  const far = clamp(m.speed, 0, 1.2);
  const lean = lerp(24, 66, Math.min(1, far));
  const flutter = Math.sin(m.time * 19) * down;
  const pitch = lean - 14 * up * far + 12 * down + 10 * ball;
  s.hips.set(0, 0.38 + 0.05 * up + 0.03 * ball + 0.05 * down, lerp(-0.02, -0.17, far) - 0.03 * ball);
  s.hipsTurn.set((pitch - 26 * ball + 6 * down) * RAD, 0, 0);
  s.chestTurn.set((pitch + 16 * ball - 12 * up) * RAD, 0, 0);
  s.headTurn.set(lerp(lerp(-14, 2, far), 16, down) * RAD, 0, 0);
  s.ears.set(0.35 * up - 0.45 * down, 0.12 * down, 1 + 0.12 * up - 0.05 * ball + 0.04 * down);
  pair(s.hands, 0.15 + 0.03 * down, lerp(lerp(0.53, 0.86 - 0.24 * far, up), 0.34, down), lerp(lerp(0.33, 0.32 + 0.3 * far, up), 0.5, down));
  pair(s.fingers, 0.05, lerp(-0.5, 0.35, up) - 0.2 * down, 1);
  pair(s.palms, -0.1, -1, lerp(-0.6, 0.3, down));
  pair(s.elbows, 0.75, -0.55, -0.65);
  pair(s.feet, 0.16 + 0.03 * down, lerp(lerp(0.27, 0.03, up), 0.1, down), lerp(lerp(0.13, -0.2 - 0.26 * far, up), 0.2, down));
  pair(s.toes, 0.15, lerp(lerp(-0.1, -1.1, up), 0.45, down), lerp(1, 0.25, up));
  pair(s.soles, 0, lerp(-1, -0.25, up), lerp(-0.1, -1, up) + 0.6 * down);
  pair(s.knees, 0.6, 0.35, 1);
  s.hands[0].y += 0.02 * flutter;
  s.hands[1].y -= 0.02 * flutter;
  lay(s, lerp(lerp(2, -34, up), 34, down), lerp(lerp(10, 2, up), 7, down), 0.75 * down, 0.35 * (1 - up), 0);
  s.face.set(0, 0.8 + 0.2 * up, 0.5 * down);
  s.more.set(0, 0.8, 1);
}

/** Arms and legs far apart, the skin between them full of air. */
export function glide(s: Stance, m: Motion): void {
  const drift = Math.sin(m.time * 1.9);
  const shiver = Math.sin(m.time * 23) * 0.004;
  const brake = m.brake;
  const pitch = 84 - 38 * brake + 5 * clamp(-m.rise - 0.26, -0.4, 1) + 2.5 * drift;
  s.hips.set(0, 0.42 + 0.012 * drift, -0.24 + 0.1 * brake);
  s.hipsTurn.set((pitch + 3) * RAD, 0, 0);
  s.chestTurn.set((pitch - 5) * RAD, 0, 0);
  s.headTurn.set((6 - 8 * brake + 2 * drift) * RAD, 0, 0);
  s.ears.set(0.5 - 0.4 * brake, 0.06, 1.12);
  const lift = 0.05 + 0.02 * drift + shiver;
  for (const i of [0, 1] as const) {
    const out = i === 0 ? 1 : -1;
    // The paws on the inner side of a curve go down and back.
    const inner = out * m.steer;
    s.hands[i].set(out * (0.96 - 0.05 * Math.abs(m.steer) - 0.1 * brake), 0.54 + lift + 0.12 * inner + 0.22 * brake, 0.4 + 0.08 * inner + 0.12 * brake);
    s.fingers[i].set(out, 0.1, 0.42);
    s.palms[i].set(0, -1, 0.35 * brake);
    s.elbows[i].set(out * 0.1, 0.35, -1);
    s.feet[i].set(out * (0.8 - 0.1 * brake), 0.42 + lift * 0.7 + 0.09 * inner - 0.1 * brake, -0.6 + 0.05 * inner + 0.24 * brake);
    s.toes[i].set(out * 0.9, -0.05, -0.62 + 0.7 * brake);
    s.soles[i].set(0, -1, 0.5 * brake);
    s.knees[i].set(out * 0.5, 0.3, 0.8);
  }
  lay(s, lerp(-14, 24, brake), lerp(-0.5, 7, brake), 0.55 * m.steer, 0.25 * m.steer, 0);
  wave(s, m.time * 1.1, 0.06, 0.05, 0.12);
  s.face.set(0, 1, 0.3 + 0.5 * brake);
  s.more.set(1, 1, 1);
}

/** Hangs from an umbrella beside her head, legs dangling. */
export function dangle(s: Stance, m: Motion): void {
  const swing_ = Math.sin(m.time * 2.4);
  const brake = m.brake;
  s.hips.set(-0.02 + 0.03 * swing_ - 0.05 * m.steer, 0.4 + 0.015 * Math.sin(m.time * 1.9), -0.13 + 0.12 * brake);
  s.hipsTurn.set((34 - 34 * brake) * RAD, 0.12 * m.steer, -0.24 + 0.07 * swing_);
  s.chestTurn.set((20 - 14 * brake) * RAD, -0.1 * m.steer, -0.3 + 0.03 * swing_);
  s.headTurn.set(-0.02 - 0.1 * brake, 0, -0.1 + 0.04 * swing_);
  // Upright they would go through the umbrella.
  s.ears.set(1.05, 0.22, 1.06);
  s.hands[1].set(-0.23, 1.1, 0.3);
  s.hands[0].set(-0.225, 0.93, 0.27);
  for (const i of [0, 1] as const) {
    const out = i === 0 ? 1 : -1;
    const kick = Math.sin(m.time * 5.2 + i * Math.PI);
    s.fingers[i].set(i === 0 ? -0.9 : 0.75, 0.15, i === 0 ? 0.2 : 0.35);
    s.palms[i].set(i === 0 ? -0.2 : 0.4, 0, i === 0 ? 1 : -1);
    s.elbows[i].set(out, -0.7, 0.35);
    s.feet[i].set(out * 0.12 + s.hips.x, 0.09 + 0.05 * kick + 0.06 * brake, -0.33 + 0.05 * kick + 0.42 * brake);
    s.toes[i].set(out * 0.12, -0.85 + 1.1 * brake, 0.5 + 0.4 * brake);
    s.soles[i].set(0, -0.5, -0.85 + brake);
    s.knees[i].set(out * 0.4, 0.2, 1);
  }
  lay(s, lerp(-8, 25, brake), lerp(6, 9, brake), 0.35 * m.steer + 0.12 * swing_, 0, 0);
  wave(s, m.time * 0.9, 0.1, 0.08, 0.12);
  s.face.set(0, 1, 0.4);
  s.more.set(0, 0.8, 1);
}

// --------------------------------------------------------------------------------- climbing

/** The bark is an upright wall in front of her. */
const BARK = 0.35;

export const grips = (x: number, y: number): number => (0.42 * CLIMB * Math.hypot(x, y)) / Math.max(0.05, reach(x, y));
const reach = (x: number, y: number): number => Math.min(0.6, 1.4 * Math.hypot(x, y));

/** Belly to the trunk, head up. Paws move crosswise and hold on while she pulls herself past them. */
export function climb(s: Stance, m: Motion): void {
  const { climbX: x, climbY: y } = m;
  const far = Math.hypot(x, y);
  const way = reach(x, y);
  const dirX = far > 0.01 ? -x / far : 0;
  const dirY = far > 0.01 ? y / far : 0;
  const busy = Math.min(1, far * 2);
  const breath = Math.sin(m.time * 2.7) * (1 - busy);
  const tilt = 0.55 * x;
  const sway = turn(m.grip) * busy;
  s.hips.set(0.035 * sway * Math.abs(dirY), 0.36 + 0.02 * swing(m.grip * 2) * busy, 0.09 - 0.012 * breath);
  s.hipsTurn.set(-0.08, 0.1 * sway, tilt * 0.8 + 0.16 * sway);
  s.chestTurn.set(-0.02, -0.12 * sway, tilt - 0.14 * sway);
  s.headTurn.set(-0.5 + 0.25 * Math.max(0, -y), -0.35 * x, tilt * 0.45);
  s.ears.set(0.1 + 0.25 * busy, 0, 1.06);
  for (const i of [0, 1] as const) {
    const out = i === 0 ? 1 : -1;
    const hand = fract(m.grip + i * 0.5);
    const foot = fract(m.grip + i * 0.5 + 0.5);
    hold(s.hands[i], hand, dirX, dirY, way, out * 0.27, 0.83 + 0.03 * out * (1 - busy), 0.03);
    hold(s.feet[i], foot, dirX, dirY, way, out * 0.27, 0.16 - 0.05 * out * (1 - busy), 0.055);
    s.fingers[i].set(out * 0.35 - 0.3 * x, 1, 0.12);
    s.palms[i].set(0, 0.1, 1);
    s.elbows[i].set(out, -0.55, -0.35);
    s.toes[i].set(out * 0.75, 0.75, 0.1);
    s.soles[i].set(0, 0, 1);
    s.knees[i].set(out, 0.35, -0.3);
  }
  // Down along the trunk: seen from behind, a tip that curls up would look cut off.
  lay(s, -68, 4.5, 0.35 * x, 0.1, 0);
  wave(s, m.grip + 0.2, 0.05 + 0.1 * busy, 0.16 * busy, 0.1);
  wave(s, m.time * 0.3, 0.05, 0.12 * (1 - busy), 0.1);
  s.face.set(0, 0.5 + 0.3 * busy, 0.2);
  s.more.set(0, 0.8, 1);
}

/** A paw holds on for a while, then reaches out in the direction she goes. */
function hold(out: THREE.Vector3, u: number, dirX: number, dirY: number, way: number, x: number, y: number, thick: number): void {
  const duty = 0.42;
  const t = (u - duty) / (1 - duty);
  const along = u < duty ? 0.5 - u / duty : -0.5 + t * t * (3 - 2 * t);
  const off = u < duty ? 0 : Math.sin(t * Math.PI) * 0.09 * Math.min(1, way * 4);
  out.set(x + dirX * along * way, y + dirY * along * way, BARK - thick - off);
}

// ------------------------------------------------------------------------------ on something else

/** Crouches on something that carries her, paws on it, and leans into the curves. */
export function ride(s: Stance, m: Motion): void {
  const bump = Math.sin(m.time * 21) * 0.006 + Math.sin(m.time * 8.3) * 0.012;
  const lean = m.steer;
  s.hips.set(-0.05 * lean, 0.25 + bump, -0.16);
  s.hipsTurn.set(38 * RAD, 0, 0.16 * lean);
  s.chestTurn.set(52 * RAD, 0.12 * -lean, 0.3 * lean);
  s.headTurn.set(6 * RAD, -0.25 * lean, 0.12 * lean);
  s.ears.set(0.6, 0.05, 1.02);
  for (const i of [0, 1] as const) {
    const out = i === 0 ? 1 : -1;
    // One paw holds on, the one on the outer side of the curve balances.
    const free = clamp(out * lean, 0, 1);
    s.hands[i].set(out * (0.17 + 0.3 * free), WRIST + 0.42 * free + bump * 2 * free, 0.34 - 0.14 * free);
    s.fingers[i].set(out * (0.1 + free), 0.5 * free, 1 - 0.6 * free);
    s.palms[i].set(0, -1, 0);
    s.elbows[i].set(out, 0.1, -0.7);
    s.feet[i].set(out * 0.21, ANKLE, 0.02);
    s.toes[i].set(out * 0.35, 0, 1);
    s.soles[i].set(0, -1, 0);
    s.knees[i].set(out * 0.8, 0.5, 1);
  }
  lay(s, -2, 3.5, -0.6 * lean, 0.25, 0);
  wave(s, m.time * 2.3, 0.07, 0.08, 0.13);
  s.face.set(0.05, 0.95, 0.2);
  s.more.set(0, 0.8, 1);
}

/** Rolled up in a net: pushes with all four paws, one after the other. */
export function caught(s: Stance, m: Motion): void {
  const t = m.time * 2.3;
  const kick = (k: number): number => Math.max(0, Math.sin((t + k) * Math.PI * 2)) ** 1.6;
  const shake = Math.sin(t * Math.PI * 4);
  s.hips.set(0.03 * turn(t), 0.24 + 0.02 * Math.abs(turn(t)), -0.03);
  s.hipsTurn.set(-0.25, 0.2 * turn(t), 0.12 * turn(t + 0.1));
  s.chestTurn.set(0.4, -0.35 * turn(t), 0.16 * turn(t + 0.3));
  s.headTurn.set(0.22 + 0.1 * shake, 0.4 * turn(t + 0.4), 0.2 * turn(t + 0.15));
  s.ears.set(0.7, 0.2, 0.96);
  for (const i of [0, 1] as const) {
    const out = i === 0 ? 1 : -1;
    const arm = kick(i * 0.5);
    const leg = kick(i * 0.5 + 0.25);
    s.hands[i].set(out * (0.16 + 0.17 * arm), 0.46 + 0.2 * arm, 0.24 + 0.1 * arm);
    s.fingers[i].set(out * 0.4 * arm, 0.8, 0.5);
    s.palms[i].set(out * 0.4, 0, 1);
    s.elbows[i].set(out, -0.7, -0.2);
    s.feet[i].set(out * (0.15 + 0.08 * leg), 0.09 + 0.1 * leg, 0.23 + 0.2 * leg);
    s.toes[i].set(out * 0.2, 0.8, 0.7);
    s.soles[i].set(0, -0.6, 0.9);
    s.knees[i].set(out * 0.7, 0.8, 0.5);
  }
  lay(s, -8, 18, 0.9, 0.4, 0);
  wave(s, t, 0.2, 0.3, 0.12);
  s.face.set(0.1, 0.35, -0.8);
  s.more.set(0, 0.5, 1);
}

// --------------------------------------------------------------------------------- on top of it

/** Close to the ground, ears back, not a breath. */
export function crouch(s: Stance, m: Motion): void {
  const tremble = Math.sin(m.time * 31) * 0.0018;
  s.hips.set(tremble, 0.225, -0.14);
  s.hipsTurn.set(56 * RAD, 0, 0);
  s.chestTurn.set(84 * RAD, 0, 0);
  s.headTurn.set(4 * RAD, 0.16 * Math.sin(m.time * 0.7), 0);
  s.ears.set(1.15, -0.1, 0.98);
  pair(s.hands, 0.12, WRIST, 0.3);
  pair(s.fingers, 0.1, 0, 1);
  pair(s.palms, 0, -1, 0);
  pair(s.elbows, 0.8, 0.1, -0.8);
  pair(s.feet, 0.2, ANKLE, 0);
  pair(s.toes, 0.35, 0, 1);
  pair(s.soles, 0, -1, 0);
  pair(s.knees, 0.8, 0.4, 1);
  lay(s, -12, 3, 1.35, 0.2, 0);
  s.face.set(-0.12, 0, 0.7);
  s.more.set(0, 0.8, 1);
}

/** Dizzy: sits on her tail, and everything goes round. */
export function dizzy(s: Stance, m: Motion): void {
  const t = m.time * 1.15;
  s.hips.set(0.02 * turn(t), 0.215, -0.06);
  s.hipsTurn.set(-0.16 + 0.08 * swing(t), 0, 0.12 * turn(t));
  s.chestTurn.set(0.06 + 0.12 * swing(t - 0.06), 0, 0.2 * turn(t - 0.06));
  s.headTurn.set(0.1 + 0.2 * swing(t - 0.14), 0, 0.34 * turn(t - 0.14));
  s.ears.set(0.4, 0.35, 0.97);
  pair(s.hands, 0.21, 0.27, 0.17);
  pair(s.fingers, 0.5, -0.5, 0.8);
  pair(s.palms, -0.2, -1, -0.2);
  pair(s.elbows, 0.9, -0.3, -0.6);
  pair(s.feet, 0.17, 0.075, 0.33);
  pair(s.toes, 0.35, 0.9, 0.5);
  pair(s.soles, 0, -0.45, 1);
  pair(s.knees, 0.7, 0.9, 0.3);
  lay(s, -10, 2, 0.7, 0.3, 0);
  s.face.set(0.42, 0.25, 0.4);
  s.more.set(0, 0, 0);
}

/** `t` runs from 0 to 1 while she hops up, throws her arms in the air and turns around. */
export function cheer(s: Stance, m: Motion, t: number): void {
  stand(s, m);
  const up = Math.sin(Math.min(1, Math.max(0, (t - 0.12) / 0.7)) * Math.PI);
  const crouched = ease(0, 0.1, t) * ease(0.22, 0.12, t) + 0.8 * ease(0.8, 0.86, t) * ease(1, 0.88, t);
  s.hips.y += 0.42 * up - 0.085 * crouched;
  s.hipsTurn.x += 0.25 * crouched - 0.12 * up;
  s.chestTurn.x += 0.3 * crouched - 0.18 * up;
  s.headTurn.x -= 0.2 * up - 0.1 * crouched;
  const high = ease(0.08, 0.26, t) * ease(1, 0.8, t);
  for (const i of [0, 1] as const) {
    const out = i === 0 ? 1 : -1;
    s.hands[i].lerp(goal.set(out * 0.33, 0.9 + 0.42 * up + 0.03 * Math.sin(m.time * 26 + i), 0.1), high);
    s.fingers[i].lerp(goal.set(out * 0.6, 1, 0.2), high);
    s.palms[i].lerp(goal.set(-out * 0.3, 0.1, 1), high);
    s.elbows[i].lerp(goal.set(out, -0.6, -0.2), high);
    s.feet[i].y += 0.42 * up - 0.03 * up;
    s.feet[i].x += out * 0.06 * up;
    s.feet[i].z -= 0.06 * up;
    s.toes[i].y -= 1.1 * up;
    s.soles[i].z -= 0.8 * up;
  }
  s.ears.set(-0.2 * up, 0.2 * up, 1 + 0.12 * up - 0.1 * crouched);
  s.face.set(0, 1.1, 1);
}
const goal = new THREE.Vector3();

/** The right arm after a throw: from high above the shoulder down across her body. `t` runs from 0 to 1. */
export function hurl(s: Stance, t: number, strength: number): void {
  const chestZ = Math.sin(s.chestTurn.x) * 0.3 + s.hips.z;
  const chestY = Math.cos(s.chestTurn.x) * 0.3 + s.hips.y;
  const a = lerp(-0.5, 2.35, ease(0, 0.55, t));
  goal.set(lerp(-0.26, 0.05, ease(0.1, 0.7, t)), chestY + 0.1 + 0.36 * Math.cos(a), chestZ + 0.05 + 0.4 * Math.sin(a));
  s.hands[1].lerp(goal, strength);
  s.fingers[1].lerp(goal.set(0.1, Math.cos(a + 0.5), Math.sin(a + 0.5)), strength);
  s.palms[1].lerp(goal.set(0, -Math.sin(a + 0.5), Math.cos(a + 0.5)), strength);
  s.elbows[1].lerp(goal.set(-1, -0.3, -0.5), strength);
  s.chestTurn.y += lerp(-0.45, 0.4, ease(0, 0.5, t)) * strength;
  s.chestTurn.x += lerp(-0.12, 0.2, ease(0, 0.5, t)) * strength;
  s.headTurn.y += 0.1 * strength;
}

// ------------------------------------------------------------------------------- little things

export type Gesture = 'wash' | 'scratch' | 'salute' | 'sniff' | 'stretch';
export const GESTURES: readonly (readonly [name: Gesture, seconds: number])[] = [['wash', 2.6], ['scratch', 1.7], ['salute', 1.5], ['sniff', 1.8], ['stretch', 2.4]];

/** What she does while she waits. `t` runs from 0 to 1. */
export function fidget(s: Stance, m: Motion, what: Gesture, t: number): void {
  const k = ease(0, 0.16, t) * ease(1, 0.84, t);
  if (what === 'wash') {
    // Both paws rub her cheeks.
    const rub = Math.sin(m.time * 19);
    for (const i of [0, 1] as const) {
      const out = i === 0 ? 1 : -1;
      s.hands[i].lerp(goal.set(out * 0.12, 0.73 + 0.03 * rub * out + 0.02 * rub, 0.3), k);
      s.fingers[i].lerp(goal.set(-out * 0.35, 1, 0), k);
      s.palms[i].lerp(goal.set(-out * 0.2, 0, -1), k);
      s.elbows[i].lerp(goal.set(out, -0.8, 0), k);
    }
    s.headTurn.x += (0.2 + 0.05 * rub) * k;
    s.face.x += 0.85 * k;
    s.face.y -= 0.6 * k;
  } else if (what === 'scratch') {
    // One paw behind her ear, eyes closed with pleasure.
    const rub = Math.sin(m.time * 34);
    s.hands[0].lerp(goal.set(0.3 + 0.012 * rub, 0.97 + 0.035 * rub, 0.03), k);
    s.fingers[0].lerp(goal.set(-0.25, 1, -0.2), k);
    s.palms[0].lerp(goal.set(-1, 0, 0), k);
    s.elbows[0].lerp(goal.set(1, -0.2, 0.2), k);
    s.headTurn.z -= 0.3 * k;
    s.headTurn.x += 0.08 * k;
    s.face.x += 0.7 * k;
    s.face.y -= 0.35 * k;
    s.ears.y += 0.25 * k + 0.08 * rub * k;
  } else if (what === 'salute') {
    // Two fingers to the cap: at your service.
    s.hands[1].lerp(goal.set(-0.235, 1.035, 0.215), k);
    s.fingers[1].lerp(goal.set(0.75, 0.65, 0.1), k);
    s.palms[1].lerp(goal.set(0.2, -0.3, 1), k);
    s.elbows[1].lerp(goal.set(-1, -0.25, 0.1), k);
    s.chestTurn.x -= 0.09 * k;
    s.headTurn.x -= 0.06 * k;
    s.hips.y += 0.012 * k;
    s.face.y += 0.35 * k;
    s.face.z += 0.6 * k;
  } else if (what === 'sniff') {
    // On tiptoe, nose in the wind.
    const sniff = Math.sin(m.time * 27);
    s.hips.y += 0.04 * k;
    s.chestTurn.x -= 0.1 * k;
    s.headTurn.x -= (0.24 + 0.018 * sniff) * k;
    s.headTurn.y += 0.35 * Math.sin(t * Math.PI * 2) * k;
    s.face.y -= 0.55 * k;
    s.face.z += 0.4 * k;
    for (const foot of [0, 1] as const) {
      s.feet[foot].y += 0.03 * k;
      s.toes[foot].y -= 0.5 * k;
      s.soles[foot].z -= 0.4 * k;
    }
  } else {
    // Arms wide, a yawn.
    for (const i of [0, 1] as const) {
      const out = i === 0 ? 1 : -1;
      s.hands[i].lerp(goal.set(out * 0.44, 0.78, 0.02), k);
      s.fingers[i].lerp(goal.set(out, 0.8, 0), k);
      s.palms[i].lerp(goal.set(0, -0.3, 1), k);
      s.elbows[i].lerp(goal.set(0, -1, -0.4), k);
    }
    s.hips.y += 0.02 * k;
    s.chestTurn.x -= 0.2 * k;
    s.headTurn.x -= 0.22 * k;
    s.face.x += 0.8 * k;
    s.face.y += 0.5 * k;
    s.ears.x += 0.5 * k;
  }
}
