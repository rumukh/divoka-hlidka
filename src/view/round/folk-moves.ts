import * as THREE from 'three';

import { G } from '../globals';
import type { Joint, Rig } from './folk-rig';

/**
 * How a body moves. An act (folk-woods.ts and the like) says for every moment what somebody does, as a `Gesture`; everything
 * else happens here: springs lead from one gesture to the next, the arms find their way to a place, the feet stay on the
 * ground, whatever hangs swings along, and everybody breathes, blinks and looks at somebody.
 */

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** What moves with springs. Everything is 0 at rest; angles in radians, lengths in units. */
const CHANNELS = [
  // The whole body and the trunk. `lean` forwards, `twist` to the left, `tilt` to the right side of the player, `squash` flatter.
  'x', 'z', 'lean', 'twist', 'tilt', 'bow', 'turn', 'roll', 'squash', 'puff',
  // The head: down, to the left, to the side, and stretched forwards.
  'nod', 'shake', 'tip', 'reach',
  // The face, 0 to 1: open mouth, closed eyes, laughing eyes, wide pupils; `sad`: the lids slope outwards.
  'jaw', 'lids', 'smile', 'wide', 'sad', 'brow', 'perk', 'wag',
  // Feet off the ground.
  'footL', 'footR',
  // Shoulders, and three things that only this figure has.
  'shrug', 'one', 'two', 'three',
] as const;
type Channel = (typeof CHANNELS)[number];

/** Where a hand is to be, counted from the chest, and how it is turned. */
export interface Hand {
  readonly at: THREE.Vector3;
  readonly turn: THREE.Euler;
  /** Which way the elbow points. */
  readonly elbow: THREE.Vector3;
  /** 0 = `turn` bends the wrist, 1 = `turn` counts from the chest, wherever the arm comes from: for whatever is held upright. */
  steady: number;
}

export interface Gesture extends Record<Channel, number> {
  /** Height above the ground and turns around the upright axis: they are set directly, without a spring. */
  hop: number;
  spin: number;
  left: Hand;
  right: Hand;
  /** The letter: how much of it is there (0 to 1), where, and how it is turned, counted from what it hangs on. */
  letter: number;
  mail: { readonly at: THREE.Vector3; readonly turn: THREE.Euler };
  /** How far the eyes leave the one they look at: to the left and up. */
  away: THREE.Vector2;
  /** 1 = the head follows the eyes. */
  attention: number;
  /** Tears of joy, 0 to 1. */
  tears: number;
}

interface Spring {
  value: number;
  speed: number;
}

const STEP = 1 / 90;
/** Leads a value to a goal: quick and with a little too much swing. */
function pull(s: Spring, goal: number, stiff: number, damp: number, dt: number): void {
  for (let rest = dt; rest > 1e-5; rest -= STEP) {
    const h = Math.min(rest, STEP);
    s.speed += ((goal - s.value) * stiff - s.speed * damp) * h;
    s.value += s.speed * h;
  }
}

/** 0 before `from`, 1 after `to`. */
export const rise = (t: number, from: number, to: number): number => smoothstep(t, from, to);
/** Up between `a` and `b`, down between `c` and `d`. */
export const span = (t: number, a: number, b: number, c: number, d: number): number => smoothstep(t, a, b) * (1 - smoothstep(t, c, d));
/** A jump that begins at `at` and takes `long` seconds: 0 to 1 and back. */
export const leap = (t: number, at: number, long: number): number => {
  const k = (t - at) / long;
  return k > 0 && k < 1 ? 4 * k * (1 - k) : 0;
};
export const wave = (t: number, speed: number, lag = 0): number => Math.sin(t * speed + lag);

const freeHand = (): Hand => ({ at: new THREE.Vector3(), turn: new THREE.Euler(0, 0, 0, 'YXZ'), elbow: new THREE.Vector3(), steady: 0 });

/** Several values that go to their goals together. */
class Springs {
  private readonly all: Spring[];
  private fresh = true;

  constructor(count: number) {
    this.all = Array.from({ length: count }, () => ({ value: 0, speed: 0 }));
  }

  to(goals: readonly number[], stiff: number, dt: number): void {
    this.all.forEach((s, i) => {
      if (this.fresh) s.value = goals[i] as number;
      else pull(s, goals[i] as number, stiff, 1.5 * Math.sqrt(stiff), dt);
    });
    this.fresh = false;
  }

  get(i: number): number {
    return (this.all[i] as Spring).value;
  }

  forget(): void {
    this.fresh = true;
  }
}

class Arm {
  readonly hand = freeHand();
  private readonly springs = new Springs(7);
  private readonly goal = new THREE.Vector3();
  private readonly upper = new THREE.Vector3();
  private readonly lower = new THREE.Vector3();
  private readonly restU = new THREE.Matrix4();
  private readonly restL = new THREE.Matrix4();
  readonly rest = new THREE.Vector3();
  private readonly long: [number, number];

  constructor(
    private readonly shoulder: Joint,
    private readonly fore: Joint,
    private readonly wrist: Joint,
    readonly side: 1 | -1,
  ) {
    this.upper.copy(fore.at);
    this.lower.copy(wrist.at);
    this.long = [this.upper.length(), this.lower.length()];
    this.rest.copy(shoulder.at).add(fore.at).add(wrist.at);
    this.elbowAt(this.hand.elbow);
    frame(this.restU, this.upper, this.hand.elbow);
    frame(this.restL, this.lower, this.hand.elbow);
    this.restU.transpose();
    this.restL.transpose();
  }

  private elbowAt(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.side, -0.15, -0.55);
  }

  /** Back to where the hand hangs. */
  relax(): void {
    this.hand.at.copy(this.rest);
    this.hand.turn.set(0, 0, 0);
    this.hand.steady = 0;
    this.elbowAt(this.hand.elbow);
  }

  move(dt: number, stiff: number, shrug: number, out: (p: THREE.Vector3) => void): void {
    const { hand, springs, goal } = this;
    springs.to([hand.at.x, hand.at.y, hand.at.z, hand.turn.x, hand.turn.y, hand.turn.z, hand.steady], stiff, dt);
    goal.set(springs.get(0), springs.get(1), springs.get(2));
    out(goal);
    const { node, at } = this.shoulder;
    node.position.copy(at).y += shrug;
    goal.sub(node.position);
    this.bend(goal);
    const wrist = this.wrist.node;
    wrist.rotation.set(springs.get(3), springs.get(4), springs.get(5), 'YXZ');
    const steady = clamp(springs.get(6), 0, 1);
    if (steady < 0.001) return;
    q1.copy(node.quaternion).multiply(this.fore.node.quaternion).invert().multiply(q2.copy(wrist.quaternion));
    wrist.quaternion.slerp(q1, steady);
  }

  /** Two bones, one place: the elbow goes where `hand.elbow` points. */
  private bend(goal: THREE.Vector3): void {
    const [a, b] = this.long;
    const far = clamp(goal.length(), Math.abs(a - b) + 0.01, (a + b) * 0.998);
    v1.copy(goal).normalize();
    const open = Math.acos(clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1));
    v2.copy(this.hand.elbow).addScaledVector(v1, -this.hand.elbow.dot(v1)).normalize();
    v3.copy(v1).multiplyScalar(Math.cos(open)).addScaledVector(v2, Math.sin(open));
    v4.copy(v1).multiplyScalar(far).addScaledVector(v3, -a);
    q1.setFromRotationMatrix(frame(m1, v3, v2).multiply(this.restU));
    q2.setFromRotationMatrix(frame(m1, v4, v2).multiply(this.restL));
    this.shoulder.node.quaternion.copy(q1);
    this.fore.node.quaternion.copy(q1.invert().multiply(q2));
  }
}

/** A matrix whose Y goes along `way` and whose X comes as near to `side` as possible. */
function frame(out: THREE.Matrix4, way: THREE.Vector3, side: THREE.Vector3): THREE.Matrix4 {
  f1.copy(way).normalize();
  f2.copy(side).addScaledVector(f1, -side.dot(f1)).normalize();
  return out.makeBasis(f2, f1, f3.crossVectors(f2, f1));
}

/** Something that hangs or stands on a body and lags behind it: an ear, a tail, the end of a scarf. */
interface Loose {
  joint: Joint;
  stiff: number;
  damp: number;
  much: number;
  x: Spring;
  z: Spring;
  readonly was: THREE.Vector3;
  readonly speed: THREE.Vector3;
}

export interface BodyOptions {
  /** Middle and radii of the trunk, which the hands may not enter, counted from the chest. */
  trunk?: readonly [y: number, z: number, x: number, tall: number, deep: number];
  /** Bones that swing along: name, stiffness (small = lazy), how much. */
  loose?: readonly (readonly [name: string, stiff: number, much: number])[];
  /** What hangs straight down, wherever the hand is that holds it: a basket, a lantern. */
  plumb?: readonly string[];
  /** How far the head turns to follow somebody (radians). */
  neck?: number;
  /** How far the lids are open when nothing happens (radians), and those below. */
  lids?: number;
  low?: number;
  /** Breaths per second and their depth. */
  breath?: readonly [number, number];
  /** Quickness of all springs, 1 = middling. */
  brisk?: number;
  /** Size of the letter, compared with that of the others. */
  letter?: number;
}

const CLOSED = 0.34;
/** Lids that slope outwards a little look friendly. */
const KIND = 0.3;

export class Body {
  readonly gesture: Gesture;
  private readonly now = Object.fromEntries(CHANNELS.map((c) => [c, { value: 0, speed: 0 }])) as Record<Channel, Spring>;
  readonly arms: { left: Arm | null; right: Arm | null };
  private readonly loose: Loose[] = [];
  private readonly options: Required<Pick<BodyOptions, 'lids' | 'low' | 'breath' | 'brisk'>> & BodyOptions;
  /** Everybody has a rhythm of his own. */
  readonly beat = Math.random() * 100;
  private blink = 1 + Math.random() * 3;
  private shut = 0;
  private glance = 0;
  private readonly dart = new THREE.Vector2();
  private readonly look = new THREE.Vector2();
  private readonly wind = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private first = true;
  private readonly post = new Springs(6);
  private readonly shown: Spring = { value: 0, speed: 0 };
  /** The letter, as soon as there is one; it hangs on the chest, on the head or on the ground. */
  mail: THREE.Object3D | null = null;

  constructor(
    readonly rig: Rig,
    options: BodyOptions = {},
  ) {
    this.options = { lids: -0.92, low: 0.92, breath: [0.32, 0.018], brisk: 1, ...options };
    const arm = (s: 'l' | 'r'): Arm | null => (rig.has(`arm_${s}`) ? new Arm(rig.joint(`arm_${s}`), rig.joint(`fore_${s}`), rig.joint(`hand_${s}`), s === 'l' ? 1 : -1) : null);
    this.arms = { left: arm('l'), right: arm('r') };
    const hand = (a: Arm | null): Hand => a?.hand ?? freeHand();
    this.gesture = {
      ...(Object.fromEntries(CHANNELS.map((c) => [c, 0])) as Record<Channel, number>),
      hop: 0, spin: 0, letter: 0, mail: { at: new THREE.Vector3(), turn: new THREE.Euler(0, 0, 0, 'YXZ') }, attention: 1, tears: 0, away: new THREE.Vector2(), left: hand(this.arms.left), right: hand(this.arms.right),
    };
    for (const [name, stiff, much] of options.loose ?? []) {
      if (!rig.has(name)) continue;
      this.loose.push({ joint: rig.joint(name), stiff, damp: 1.1 * Math.sqrt(stiff), much, x: { value: 0, speed: 0 }, z: { value: 0, speed: 0 }, was: new THREE.Vector3(), speed: new THREE.Vector3() });
    }
  }

  /** Forgets the gesture of the last picture; the act fills it in again. */
  clear(): Gesture {
    const g = this.gesture;
    for (const c of CHANNELS) g[c] = 0;
    g.hop = g.spin = g.letter = g.tears = 0;
    g.mail.at.set(0, 0, 0);
    g.mail.turn.set(0, 0, 0);
    g.attention = 1;
    g.away.set(0, 0);
    this.arms.left?.relax();
    this.arms.right?.relax();
    return g;
  }

  value(channel: Channel): number {
    return this.now[channel].value;
  }

  /** `eyes`: what somebody looks at, in the space of the model. */
  move(dt: number, eyes: THREE.Vector3): void {
    const { gesture: g, now, options, rig } = this;
    const t = G.uTime.value + this.beat;
    const k = options.brisk;
    for (const c of CHANNELS) {
      const quick = c === 'jaw' || c === 'lids' || c === 'smile' ? 420 : c === 'nod' || c === 'shake' || c === 'tip' ? 90 : c === 'turn' ? 60 : 130;
      if (this.first) now[c].value = g[c];
      else pull(now[c], g[c], quick * k, 1.45 * Math.sqrt(quick * k), dt);
    }
    const v = (c: Channel): number => now[c].value;
    const breath = Math.sin(t * Math.PI * 2 * options.breath[0]);

    // The whole.
    const { model } = rig;
    model.position.set(v('x'), g.hop, v('z'));
    model.rotation.set(v('roll'), v('turn') + g.spin, 0, 'YXZ');
    const flat = v('squash');

    this.set('hips', v('lean') * 0.45 + v('bow') * 0.5, v('twist') * 0.35, v('tilt') * 0.5, v('tilt') * -0.1, -0.35 * flat);
    this.size('hips', 1 + flat * 0.55, 1 - flat, 1 + flat * 0.55);
    this.set('chest', v('lean') * 0.55 + v('bow') * 0.5, v('twist') * 0.65, -v('tilt') * 0.22, 0, 0.006 * breath);
    const swell = breath * options.breath[1] + v('puff');
    this.size('chest', 1 + swell, 1 + swell * 0.4, 1 + swell * 1.2);

    this.face(dt, t, eyes, flat, swell);

    // The arms, once the trunk stands.
    const stiff = 95 * k;
    const lift = 0.012 * breath + 0.12 * v('shrug');
    const out = (p: THREE.Vector3): void => this.keepOut(p);
    this.arms.left?.move(dt, stiff, lift, out);
    this.arms.right?.move(dt, stiff, lift, out);
    for (const [name, c] of [['foot_l', 'footL'], ['foot_r', 'footR']] as const) {
      const up = v(c);
      const { hop } = g;
      this.set(name, 0.9 * up + 0.5 * smoothstep(hop, 0, 0.4), 0, 0, 0, up, 0.2 * up);
    }
    for (const name of ['hind_l', 'hind_r']) this.set(name, -0.4 * smoothstep(g.hop, 0, 0.4), 0, 0);
    if (this.mail) this.carry(this.mail, dt, stiff);
    this.swing(dt, t);
    this.first = false;
  }

  /** The letter goes where the hands go. It pops up, and is gone as quickly. */
  private carry(mail: THREE.Object3D, dt: number, stiff: number): void {
    const { at, turn } = this.gesture.mail;
    pull(this.shown, this.gesture.letter, 260, 17, dt);
    mail.visible = this.shown.value > 0.02;
    if (!mail.visible) this.post.forget();
    this.post.to([at.x, at.y, at.z, turn.x, turn.y, turn.z], stiff, dt);
    const { post } = this;
    mail.position.set(post.get(0), post.get(1), post.get(2));
    mail.rotation.set(post.get(3), post.get(4), post.get(5), 'YXZ');
    mail.scale.setScalar(Math.max(0.001, this.shown.value) * (this.options.letter ?? 1));
    // Both hands are needed for it: whatever was in one of them is gone for so long.
    const kept = clamp(1 - this.shown.value * 1.3, 0.001, 1);
    this.size('toy', kept);
    this.size('tool', kept);
  }

  /** Head and eyes. */
  private face(dt: number, t: number, eyes: THREE.Vector3, flat: number, swell: number): void {
    const { gesture: g, options, rig } = this;
    const v = (c: Channel): number => this.now[c].value;
    const head = rig.joint('head');

    // Eyes never stand still: they dart about in the face they look at.
    this.glance -= dt;
    if (this.glance < 0) {
      this.glance = 0.5 + Math.random() * 1.9;
      this.dart.set((Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.06);
    }
    (head.node.parent as THREE.Object3D).updateWorldMatrix(true, false);
    p1.copy(eyes);
    rig.model.parent?.localToWorld(p1);
    p2.copy(p1);
    (head.node.parent as THREE.Object3D).worldToLocal(p2).sub(head.at);
    const { neck = 1 } = options;
    const yaw = clamp(Math.atan2(p2.x, neck > 1.2 ? p2.z : Math.max(0.2, p2.z)), -neck, neck);
    const pitch = clamp(Math.atan2(p2.y - 0.2, Math.hypot(p2.x, p2.z)), -0.6, 0.6);
    const follow = 1 - Math.exp(-dt * 5);
    this.look.x += (yaw * (neck > 1.2 ? 0.85 : 0.62) * g.attention - this.look.x) * (this.first ? 1 : follow);
    this.look.y += (pitch * 0.55 * g.attention - this.look.y) * (this.first ? 1 : follow);
    this.set('head', v('nod') - this.look.y + 0.02 * Math.sin(t * 0.83), v('shake') + this.look.x + 0.025 * Math.sin(t * 0.61), v('tip') + 0.02 * Math.sin(t * 0.47), 0, 0, v('reach'));
    this.size('head', 1 / (1 + flat * 0.3) / (1 + swell), 1 / (1 - flat * 0.6) / (1 + swell * 0.4), 1 / (1 + flat * 0.3) / (1 + swell * 1.2));
    this.set('jaw', v('jaw') * 0.44, 0, 0);

    this.blink -= dt;
    if (this.blink < 0) {
      this.blink = Math.random() < 0.18 ? 0.22 : 1.8 + Math.random() * 3.6;
      this.shut = 1;
    }
    this.shut = Math.max(0, this.shut - dt * 6.2);
    const blinked = Math.sin(Math.min(1, this.shut) * Math.PI);
    const laugh = clamp(v('smile'), 0, 1);
    const closed = clamp(Math.max(blinked * (1 - laugh * 0.6), v('lids')), -0.7, 1);
    // Laughing eyes are closed from below, tired ones from above.
    const upper = lerp(lerp(options.lids, CLOSED, closed), -0.46, laugh * laugh);
    const lower = lerp(lerp(options.low, 0.3, closed), -0.43, laugh);
    for (const [s, name] of [[1, 'l'], [-1, 'r']] as const) {
      this.set(`lid_${name}`, upper, 0, -s * (v('sad') + KIND) * 0.42);
      this.set(`low_${name}`, lower, 0, 0);
      this.set(`brow_${name}`, 0, 0, -s * v('sad') * 0.35, 0, 0.07 * v('brow'));
      const ear = rig.has(`ear_${name}`) ? rig.joint(`ear_${name}`) : null;
      if (ear) ear.node.userData.lift = v('perk') * -0.35;
    }
    p1.x += g.away.x + this.dart.x * p1.distanceTo(head.node.getWorldPosition(p2)) * 0.35;
    p1.y += g.away.y + this.dart.y;
    head.node.updateWorldMatrix(true, true);
    rig.gaze(p1, 1 + 0.28 * v('wide'));
    rig.weep(g.tears, t);
  }

  /** Hands do not go through the belly. */
  private keepOut(p: THREE.Vector3): void {
    const { trunk } = this.options;
    if (!trunk) return;
    const [y, z, rx, ry, rz] = trunk;
    v1.set(p.x / rx, (p.y - y) / ry, (p.z - z) / rz);
    const d = v1.length();
    if (d >= 1 || d < 0.01) return;
    p.x += (v1.x / d) * (1 - d) * rx * 0.5;
    p.z += (Math.sign(v1.z || 1) * Math.sqrt(Math.max(0, 1 - v1.x * v1.x - v1.y * v1.y)) - v1.z) * rz;
  }

  private swing(dt: number, t: number): void {
    const { rig, options } = this;
    rig.model.updateWorldMatrix(true, true);
    const whole = v2.setFromMatrixPosition(rig.model.matrixWorld);
    if (this.first) this.last.copy(whole);
    if (dt > 0) this.speed.lerp(v3.subVectors(whole, this.last).divideScalar(dt), 1 - Math.exp(-dt * 12));
    this.last.copy(whole);
    this.wind.copy(this.speed).multiplyScalar(-0.22).clampLength(0, 1.4).y -= 0.12;
    rig.blow(this.wind);
    for (const part of this.loose) {
      const { joint, was, speed, x, z } = part;
      joint.node.getWorldPosition(v1);
      if (this.first || was.distanceToSquared(v1) > 4) {
        was.copy(v1);
        speed.set(0, 0, 0);
      }
      if (dt > 0) speed.lerp(v2.subVectors(v1, was).divideScalar(dt), 1 - Math.exp(-dt * 18));
      was.copy(v1);
      (joint.node.parent as THREE.Object3D).getWorldQuaternion(q1).invert();
      v2.copy(speed).applyQuaternion(q1);
      const much = part.much;
      pull(x, clamp(-v2.z * 0.3 - v2.y * 0.22, -1, 1) * much, part.stiff, part.damp, dt);
      pull(z, clamp(v2.x * 0.3, -1, 1) * much, part.stiff, part.damp, dt);
      if (options.plumb?.includes(joint.name)) {
        rig.model.getWorldQuaternion(q2);
        joint.node.quaternion.copy(q1).multiply(q2).multiply(q3.setFromEuler(e1.set(x.value, 0, z.value)));
        continue;
      }
      const lift = (joint.node.userData.lift as number | undefined) ?? 0;
      joint.node.rotation.set(x.value + lift + 0.03 * much * Math.sin(t * 1.3 + joint.at.x), 0, z.value + 0.03 * much * Math.sin(t * 1.1 + joint.at.y), 'YXZ');
    }
  }

  /** Turns a bone, and moves it away from its place. */
  set(name: string, x: number, y: number, z: number, right = 0, up = 0, forward = 0): void {
    if (!this.rig.has(name)) return;
    const { node, at } = this.rig.joint(name);
    node.rotation.set(x, y, z, 'YXZ');
    node.position.set(at.x + right, at.y + up, at.z + forward);
  }

  size(name: string, x: number, y = x, z = x): void {
    if (this.rig.has(name)) this.rig.joint(name).node.scale.set(x, y, z);
  }
}

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const p2 = new THREE.Vector3();
const f1 = new THREE.Vector3();
const f2 = new THREE.Vector3();
const f3 = new THREE.Vector3();
const m1 = new THREE.Matrix4();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const e1 = new THREE.Euler();
