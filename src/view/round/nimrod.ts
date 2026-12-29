import * as THREE from 'three';

import type { Assets } from '../assets';
import { clamp, during, type FoePose, lerp, put, smoothstep, Spring, stand, v3 } from './foes-kit';
import { Bag, type BodyWish, Man, Trail } from './foes-men';

/**
 * Nimrod, the greatest hunter in the world, as he believes. Struts like a heron, freezes on one leg when he notices something, runs with
 * long silly steps and trips over his own net. He is never without his butterfly net, his moustache and his feather.
 */

const WALK = { stride: 2.55, duty: 0.58, lift: 0.62, heel: 0.75, toe: 0.42, peak: 0.42 };
const RUN = { stride: 5.6, duty: 0.24, lift: 0.95, heel: 1.2, toe: 0.5, peak: 0.4 };

/** His hat from its place: when he looks into it. */
const INTO = { up: -0.36, fore: 0.6, tilt: 1.45 };

export class Nimrod extends Man {
  private readonly bag: Bag;
  private readonly tails = [new Trail(2, 60, 5.5), new Trail(2, 60, 5.5)] as const;
  private readonly feather = new Trail(3, 80, 5);
  private readonly tash = [new Spring(140, 8), new Spring(140, 8)] as const;
  private readonly wobble = new Spring(120, 6);
  private readonly at = v3();
  private readonly turn = new THREE.Quaternion();
  /** 1 = the net is over his own head. */
  private snared = 0;
  /** Air in the net. */
  private full = 0;

  constructor(assets: Assets, _shells?: number) {
    super(assets, {
      name: 'nimrod',
      height: 4,
      eyes: { iris: '#4a2c14', wide: 0.5, pupil: 0.31 },
      walk: WALK,
      run: RUN,
      speeds: [4, 7],
      lids: [[-0.98, 0.5], [0.95, -0.1]],
      palm: [-0.052, -0.15, 0],
      ball: 0.26,
      stars: [0.42, 0.62],
    });
    this.bag = new Bag(this.rig);
  }

  protected override placePole(at: THREE.Vector3, turn: THREE.Quaternion): void {
    put(this.rig, 'net', at);
    stand(this.rig, 'net', turn);
    this.at.copy(at);
    this.turn.copy(turn);
  }

  /** The net over the right shoulder. */
  private shoulderArms(): void {
    const { pole } = this;
    pole.on = 'chest';
    pole.at.set(-0.165, 2.36, 0.41);
    pole.tilt = -0.72;
    pole.roll = 0.7;
    const right = this.hands[1];
    right.hold = 1;
    right.along = 0;
    right.bend.set(-0.8, -0.7, -0.3);
  }

  /** The net stands on the ground beside him. */
  private planted(out = 0): void {
    const { pole } = this;
    pole.on = 'root';
    pole.at.set(-0.52 - out, 1.6, 0.26);
    pole.tilt = 0.02;
    pole.lean = 0.05;
    pole.roll = 0.75;
    const right = this.hands[1];
    right.hold = 1;
    right.along = 0.6;
    right.bend.set(-1, -0.6, -0.5);
  }

  protected wish(pose: FoePose, w: BodyWish, t: number): void {
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    const [left, right] = this.hands;
    this.glance.set(0, 0);
    this.full = 0;
    left.at.set(0.3, 1.86, 0.02);
    left.bend.set(0.5, 0, -1);
    right.at.set(-0.3, 1.86, 0.02);
    this.shoulderArms();
    w.tash = 0.1;
    w.browL = w.browR = 0.25;
    switch (pose.mode) {
      case 'walk':
      case 'fetch':
        this.strut(w, t);
        break;
      case 'look':
        // One hand above the eyes, like an admiral.
        this.planted();
        w.lean = 0.16;
        w.neckX = 0.2;
        w.headX = -0.22;
        w.headY = pose.look * 0.8;
        w.twist = pose.look * 0.35;
        w.browL = 0.75;
        w.browR = 0.3;
        w.low = 0.3;
        w.lids = 0.08;
        w.hatX = -0.3;
        w.hatUp = 0.03;
        this.salute(left);
        this.glance.set(clamp(pose.look, -1, 1) * 0.35, 0.04);
        this.feet[0].move.set(0.06, 0, 0.16);
        this.feet[0].yaw = 0.2;
        this.feet[1].yaw = -0.25;
        break;
      case 'notice':
        this.heron(w, t);
        break;
      case 'chase':
        this.chase(w, t);
        break;
      case 'aim':
        this.aim(w, pose.t);
        break;
      case 'throw':
      case 'pounce':
        this.strike(w, pose.t);
        break;
      case 'search':
        this.search(w, pose, t);
        break;
      case 'dizzy':
        this.stagger(w, pose.t, t);
        break;
      case 'wait':
        this.idle(w, pose.t, t);
        break;
      case 'sleep':
        // Even storks sleep on their feet.
        this.planted(-0.34);
        this.pole.at.z = 0.42;
        this.pole.lean = 0.1;
        left.hold = 1;
        left.along = 0.78;
        left.bend.set(1, -0.7, 0);
        w.lean = 0.3 + 0.03 * beat(1.4);
        w.neckX = 0.35;
        w.headX = 0.32 + 0.05 * beat(1.4);
        w.headZ = 0.12;
        w.lids = 1;
        w.browL = w.browR = -0.2;
        w.open = 0.18 + 0.16 * Math.max(0, beat(1.4, 1));
        w.down = 0.05;
        break;
      case 'caught':
        this.tangled(w, pose.t, t);
        break;
    }
    this.gait(w, { bob: 0.045, hop: 0.26, sway: 0.05, swing: 0.14, lean: -0.05, dash: 0.42 });
  }

  /** Every step is an event. The head goes to and fro like that of a heron. */
  private strut(w: BodyWish, t: number): void {
    const [left] = this.hands;
    const nod = Math.sin(2 * this.beat + 0.6) * this.going;
    w.neckX = 0.16 + 0.17 * nod;
    w.headX = -0.2 - 0.17 * nod;
    w.curl = -0.1;
    w.browL = 0.45;
    w.browR = 0.35;
    w.lids = 0.3;
    w.low = 0.1;
    w.grin = 0.5;
    w.tash = 0.25;
    w.headY = 0.18 * Math.sin(t * 0.7);
    this.glance.set(0.3 * Math.sin(t * 0.7), 0.06);
    const swing = -Math.cos(this.beat) * this.going;
    left.at.set(0.4 + 0.05 * Math.abs(swing), 1.95 + 0.09 * swing * swing + 0.05 * swing, 0.08 + 0.5 * swing);
    left.bend.set(1.2, 0, -1);
    left.fist = 0.45;
  }

  protected salute(hand: (typeof this.hands)[number]): void {
    hand.on = 'head';
    hand.at.set(0.27, 3.735, 0.225);
    hand.bend.set(1, -0.4, 0.1);
    hand.fingers.set(-0.95, 0.02, 0.32);
    hand.palm.set(0, -1, -0.25);
    hand.set = 1;
    hand.fist = 0.08;
  }

  /** There! He freezes on one leg and stretches his neck. */
  private heron(w: BodyWish, t: number): void {
    const [left] = this.hands;
    this.rate = 13;
    w.lean = 0.34;
    w.curl = 0.12;
    w.neckX = 0.6;
    w.headX = -0.86;
    w.browL = 1.5;
    w.browR = -0.35;
    w.lids = -0.05;
    w.low = 0.18;
    w.open = 0.2;
    w.wide = -0.6;
    w.tash = 0.55 + 0.3 * Math.sin(t * 34);
    w.fore = -0.12;
    w.side = 0.1;
    w.tilt = 0.05 + 0.03 * Math.sin(t * 5);
    this.feet[1].move.set(0.02, 0.62, 0.3);
    this.feet[1].heel = 0.75;
    left.at.set(0.68, 2.3, -0.3);
    left.bend.set(0.3, 1, -0.6);
    left.fingers.set(0.6, 0.1, -0.8);
    left.palm.set(0, -1, 0);
    left.set = 1;
    left.fist = 0;
  }

  private chase(w: BodyWish, t: number): void {
    const [left, right] = this.hands;
    const { pole } = this;
    const p = this.beat;
    this.handRate = 13;
    w.neckX = 0.5 + 0.1 * Math.sin(2 * p + 1);
    w.headX = -0.82 + 0.12 * Math.sin(2 * p);
    w.angry = 0.75;
    w.browL = 0.3;
    w.browR = 0.1;
    w.open = 0.75 + 0.2 * Math.sin(t * 11);
    w.jaw = 0.6;
    w.wide = 0.6;
    w.low = 0.15;
    w.tash = 0.5;
    // The net waves above him, the other hand has nearly got her.
    pole.at.set(-0.36, 2.9 + 0.14 * Math.sin(2 * p), 0.3);
    pole.tilt = 0.25 + 0.42 * Math.sin(2 * p + 1);
    pole.lean = 0.16 + 0.12 * Math.sin(p);
    pole.roll = 1.1;
    right.bend.set(-1, -0.4, -0.4);
    right.along = -0.25;
    left.at.set(0.2, 2.66 + 0.1 * Math.sin(2 * p + 2), 0.84);
    left.bend.set(1, -0.5, 0);
    left.fingers.set(-0.1, 0.25, 1);
    left.palm.set(-0.35, -1, 0);
    left.set = 1;
    left.fist = 0.3 + 0.3 * Math.sin(t * 13);
  }

  /** Both hands on the pole. */
  private grip(apart: number): void {
    const [left, right] = this.hands;
    right.hold = left.hold = 1;
    right.along = -0.12;
    left.along = -0.12 - apart;
    right.bend.set(-1, -0.2, -0.4);
    left.bend.set(1, -0.3, 0.2);
  }

  private aim(w: BodyWish, t: number): void {
    const { pole } = this;
    const k = smoothstep(t, 0, 0.42);
    this.rate = 12;
    this.handRate = 15;
    this.grip(0.5);
    pole.at.set(-0.3 * k - 0.1, 2.72, lerp(0.25, 0.0, k));
    pole.tilt = lerp(-0.5, -1.75, k) + 0.04 * Math.sin(t * 60) * k;
    pole.lean = 0.35 * k;
    pole.roll = 0.3;
    w.twist = -0.75 * k;
    w.turn = -0.3 * k;
    w.headY = 0.75 * k;
    w.lean = -0.2 * k;
    w.down = 0.24 * k;
    w.fore = -0.22 * k;
    w.headX = 0.1;
    // One eye shut, tongue between the teeth.
    w.angry = 0.6;
    w.browL = 0.9;
    w.browR = -0.6;
    w.lids = 0.32;
    w.low = 0.5;
    w.grin = 0.8;
    w.tash = 0.7;
    this.feet[0].move.set(0.06, 0, 0.62);
    this.feet[1].move.set(-0.12, 0, -0.42);
    this.feet[1].yaw = -0.7;
    this.feet[1].heel = 0.15;
  }

  /** Over his head and down in front of him, with everything he has. */
  private strike(w: BodyWish, t: number): void {
    const { pole } = this;
    const k = smoothstep(t, 0, 0.17);
    const back = smoothstep(t, 0.58, 0.95);
    this.rate = 17;
    this.handRate = 34 - 20 * back;
    this.grip(0.5);
    const rings = 0.05 * Math.sin(t * 50) * k * (1 - smoothstep(t, 0.2, 0.5));
    pole.on = 'root';
    pole.at.set(lerp(lerp(-0.55, -0.02, k), -0.3, back), lerp(lerp(2.5, 1.36, k), 2.1, back), lerp(lerp(-0.25, 1.12, k), 0.6, back));
    pole.tilt = lerp(lerp(-1.95, 2.0, k), 0.6, back) - rings;
    pole.lean = 0.35 * (1 - k);
    pole.roll = 0.3 * (1 - k);
    this.full = 1 - back;
    const down = k * (1 - back);
    w.lean = 0.72 * down;
    w.curl = 0.32 * down;
    w.twist = 0.42 * down;
    w.down = 0.36 * down;
    w.fore = 0.28 * down;
    w.headX = -0.75 * down;
    w.neckX = 0.1;
    w.open = 0.95 * (1 - back);
    w.jaw = 1 - back;
    w.wide = 0.5;
    w.browL = w.browR = 0.9;
    w.lids = -0.1;
    w.tash = 1 - back;
    this.feet[0].move.set(0.04, 0, 0.78 * (1 - back));
    this.feet[1].move.set(-0.08, 0, -0.5 * (1 - back));
    this.feet[1].heel = 0.85 * (1 - back);
    this.feet[1].yaw = -0.35 * (1 - back);
  }

  /** Is she under his hat, perhaps? */
  private search(w: BodyWish, pose: FoePose, t: number): void {
    const { t: s } = pose;
    const [left] = this.hands;
    this.planted();
    this.handRate = 16;
    this.rate = 11;
    const off = during(s, 0.28, 1.62, 0.3);
    const scratch = smoothstep(s, 1.6, 1.85);
    w.hatUp = INTO.up * off + 0.3 * Math.sin(Math.PI * off) + 0.04 * scratch;
    w.hatFore = INTO.fore * off + 0.05 * scratch;
    w.hatX = INTO.tilt * off + 0.32 * scratch;
    w.hatZ = 0.16 * Math.sin(t * 17) * off * smoothstep(s, 0.75, 0.9);
    w.headX = 0.34 * off - 0.05;
    w.headY = pose.look * 0.7 * (1 - off);
    w.twist = pose.look * 0.3 * (1 - off);
    w.browL = lerp(0.9, 0.5, off);
    w.browR = lerp(0.1, 0.9, off);
    w.angry = -0.5;
    w.low = 0.2;
    w.open = 0.3 * off;
    w.wide = -0.4;
    w.lean = 0.08;
    w.tash = -0.25;
    this.glance.set(0, 0.3 * off - 0.1 * scratch);
    if (scratch > 0.5) {
      left.on = 'head';
      left.at.set(0.29, 3.6 + 0.045 * Math.sin(t * 19), -0.1);
      left.bend.set(1, 0.15, -0.2);
      left.fingers.set(-0.75, 0.5, -0.2);
      left.palm.set(-0.6, -0.8, 0.1);
      left.set = 1;
      left.fist = 0.42 + 0.16 * Math.sin(t * 19);
      return;
    }
    // The hand holds the brim, wherever the hat is.
    left.on = 'hat';
    left.at.set(0.42, 3.66, 0.02);
    left.bend.set(1, -0.7, 0);
    left.fingers.set(-1, 0.25, 0);
    left.palm.set(0.1, 1, 0);
    left.set = 1;
    left.fist = 0.62;
  }

  /** Something has hit his hat: it sits on his nose, and the world goes round. */
  private stagger(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const { pole, feet } = this;
    const sits = smoothstep(s, 0.95, 1.35);
    const up = smoothstep(s, 3.3, 3.7);
    const reel = smoothstep(s, 0, 0.15) * (1 - sits);
    this.dizzy = s > 0.15 && s < 3.7;
    this.rate = s < 1.5 ? 12 : 8;
    w.hatUp = -0.2 * (1 - up) + 0.03 * up;
    w.hatFore = 0.075 * (1 - up);
    w.hatX = 0.14 * (1 - up) - 0.35 * up;
    w.hatZ = 0.1;
    w.open = 0.55 - 0.3 * sits;
    w.wide = 0.2;
    w.tash = -0.7 + 0.5 * up;
    w.angry = -0.8;
    w.browL = w.browR = 0.8 * up;
    w.lids = 0.35 * up;
    w.lean = -0.32 * Math.exp(-s * 6) + 0.2 * Math.sin(s * 8) * reel;
    w.tilt = 0.24 * Math.sin(s * 8.5) * reel;
    w.side = 0.2 * Math.sin(s * 8.5) * reel;
    w.headZ = 0.26 * Math.sin(t * 2.9) * (1 - up);
    w.headX = 0.12 + 0.16 * Math.cos(t * 2.9) * (1 - up);
    w.neckX = 0.1 * Math.cos(t * 2.9);
    // He sits down with his long legs in front of him.
    w.down = 1.47 * sits;
    w.fore = -0.4 * sits;
    w.curl = 0.2 * sits;
    w.tilt += 0.06 * Math.sin(t * 2.9) * sits;
    feet.forEach((foot, i) => {
      const side = i ? -1 : 1;
      const step = Math.sin(s * 8.5 + (i ? Math.PI : 0));
      foot.move.set(side * (0.1 + 0.22 * sits), 0.25 * Math.max(0, step) * reel + 0.46 * sits, 0.25 * step * reel + 1.12 * sits);
      foot.heel = -1.3 * sits;
      foot.yaw = side * 0.32 * sits;
    });
    for (const [i, hand] of [left, right].entries()) {
      const side = i ? -1 : 1;
      hand.hold = 0;
      hand.set = 1;
      if (sits < 0.5) {
        hand.at.set(side * (0.78 + 0.08 * Math.sin(s * 14 + i)), 2.75 + 0.3 * Math.sin(s * 11 + i * 2), 0.2);
        hand.bend.set(0, -1, -0.5);
        hand.fingers.set(side, 0.4, 0.2);
        hand.palm.set(0, -1, 0.3);
        hand.fist = 0;
      } else if (side > 0 && s > 3.05) {
        // Who has put out the light?
        hand.on = 'hat';
        hand.at.set(0.12, 3.66, 0.42);
        hand.bend.set(1, -0.6, 0.2);
        hand.fingers.set(-0.5, 0.7, -0.4);
        hand.palm.set(0, 0.4, -1);
        hand.fist = 0.3;
      } else {
        hand.on = 'root';
        hand.at.set(side * 0.52, 0.14, -0.62);
        hand.bend.set(side * 0.6, 0.2, -1);
        hand.fingers.set(side * 0.5, -0.15, -1);
        hand.palm.set(0, -1, 0);
        hand.fist = 0;
      }
    }
    // The net falls over.
    const lies = smoothstep(s, 0.12, 0.75);
    pole.on = 'root';
    pole.at.set(-0.95, lerp(1.6, 0.05, lies), lerp(0.3, -0.35, lies));
    pole.tilt = 1.57 * lies * lies;
    pole.roll = 1.35 * (1 - lies);
    pole.lean = 0.15 * lies;
  }

  /** Friendly boredom, for as long as the heroine has to think. */
  private idle(w: BodyWish, s: number, t: number): void {
    const [left] = this.hands;
    this.planted();
    const round = (s + 2) % 13;
    const twirl = during(round, 5, 9.4, 0.5);
    const watch = during(round, 9.6, 12.8, 0.4);
    const rock = Math.sin(t * 2.4) * (1 - twirl) * (1 - watch * 0.7);
    for (const foot of this.feet) {
      foot.heel = rock > 0 ? 0.42 * rock : 0.3 * rock;
      foot.yaw = foot === this.feet[0] ? 0.18 : -0.18;
    }
    w.fore = 0.07 * rock;
    w.bounce += 0.075 * Math.max(0, rock) + 0.02 * Math.max(0, -rock);
    w.lean = 0.06 * rock - 0.05;
    w.headX = -0.08 * rock - 0.05;
    w.browL = 0.5 + 0.5 * twirl;
    w.browR = 0.5;
    w.lids = 0.34 - 0.2 * watch;
    w.low = 0.12;
    w.tash = 0.2;
    // He whistles.
    const whistle = (1 - twirl) * (1 - watch);
    w.open = 0.32 * whistle * (0.6 + 0.4 * Math.sin(t * 5.3));
    w.wide = -1.5 * whistle;
    w.grin = 1 - whistle;
    w.headZ = 0.08 * Math.sin(t * 1.2) - 0.12 * twirl;
    w.headY = 0.25 * Math.sin(t * 0.6) * whistle + 0.1 * twirl;
    this.glance.set(lerp(0.4 * Math.sin(t * 0.6), 0.5, twirl), lerp(-0.12, 0.18, twirl));
    if (twirl > 0.3) {
      const a = t * 7;
      left.on = 'head';
      left.at.set(0.47 + 0.018 * Math.cos(a), 3.17 + 0.018 * Math.sin(a), 0.24);
      left.bend.set(1, -0.9, 0);
      left.fingers.set(-0.45, 0.9, -0.1);
      left.palm.set(-0.5, -0.2, -0.8);
      left.set = 1;
      left.fist = 0.5;
      w.curlL = 0.45 + 0.2 * Math.sin(a);
      return;
    }
    // One hand on his hip.
    left.on = 'hips';
    left.at.set(0.345, 2.06, 0.06);
    left.bend.set(1, 0.15, -0.55);
    left.fingers.set(-0.35, -0.45, 0.85);
    left.palm.set(-1, -0.1, -0.35);
    left.set = 1;
    left.fist = 0.55;
  }

  /** Caught, at last. Only the wrong one. */
  private tangled(w: BodyWish, s: number, t: number): void {
    const { pole, hands, feet } = this;
    this.rate = 12;
    this.handRate = 14;
    const fuss = 0.6 + 0.4 * Math.sin(t * 1.3);
    const hop = Math.abs(Math.sin(t * 6.2)) * fuss;
    w.bounce += 0.1 * hop;
    w.lean = 0.12 * Math.sin(t * 3.1);
    w.tilt = 0.12 * Math.sin(t * 6.2);
    w.twist = 0.35 * Math.sin(t * 3.1 + 1) * fuss;
    w.headX = 0.1 * Math.sin(t * 6.2);
    w.headY = 0.4 * Math.sin(t * 2.1);
    w.hatUp = -0.05;
    w.hatX = 0.2;
    w.hatZ = 0.18;
    w.open = 0.5 + 0.4 * Math.sin(t * 9) * fuss;
    w.jaw = 0.4;
    w.wide = 0.4;
    w.browL = 1.1;
    w.browR = 0.7;
    w.angry = -0.5;
    w.lids = -0.08;
    w.tash = 0.5 * Math.sin(t * 9);
    for (const [i, hand] of hands.entries()) {
      const side = i ? -1 : 1;
      const push = Math.max(0, Math.sin(t * 6.2 + i * Math.PI));
      hand.hold = 0;
      hand.set = 1;
      hand.at.set(side * (0.24 + 0.16 * push), 2.62 + 0.28 * push, 0.34 + 0.1 * push);
      hand.bend.set(side, -1, -0.1);
      hand.fingers.set(side * 0.2, 1, 0.25);
      hand.palm.set(0, -0.2, 1);
      hand.fist = 0.45 - 0.3 * push;
      (feet[i] as (typeof feet)[number]).move.set(side * 0.05, 0.12 * hop * push, 0);
    }
    // The pole leads from the hoop down to the ground.
    pole.on = 'root';
    this.at0.set(-0.3, 1.62 + 0.1 * hop, 0.46);
    this.d0.set(-1.0, 0.03, 2.9).sub(this.at0).normalize();
    pole.at.copy(this.at0).addScaledVector(this.d0, 1.5);
    pole.tilt = Math.atan2(-this.d0.z, -this.d0.y);
    pole.lean = Math.asin(clamp(this.d0.x, -1, 1));
    if (s < 0.05) this.snared = 0;
  }
  private readonly at0 = v3();
  private readonly d0 = v3();

  protected loose(dt: number, pose: FoePose, t: number): void {
    const { rig, pull, body } = this;
    const w = body.now;
    const wind = clamp(pose.speed * 0.055, 0, 0.55);
    const slow = -pull.forward * 0.012;
    const lean = w.lean * 0.45;
    // Coat tails fly, and make room for the knees in front.
    for (const [i, trail] of this.tails.entries()) {
      const side = i ? -1 : 1;
      const n = i ? 'r' : 'l';
      const knee = this.lifted(side);
      const [root = 0, tip = 0] = trail.update(dt, wind * 1.5 + slow + this.fall * -0.12 + 0.25 * Math.sin(this.beat * 2 + i) * wind + Math.max(0, -knee) * 0.5 + 1.45 * smoothstep(w.down, 0.8, 1.5));
      rig.turn(`tail1_${n}`, clamp(root, -0.1, 1.5) - lean, 0, side * (0.06 + wind * 0.25));
      rig.turn(`tail2_${n}`, clamp(tip * 0.8 - root * 0.2, -0.4, 1.1), 0, 0);
      rig.turn(`flap_${n}`, -clamp(knee, 0, 1.45) * 0.86 - lean, 0, side * (0.03 + 0.1 * clamp(knee, 0, 1)));
    }
    this.hat(dt, w, pose, t, wind);
    this.moustache(dt, w, pose, t, wind);
    const caught = pose.mode === 'caught';
    this.snared = caught ? Math.min(1, this.snared + dt * 5) : 0;
    const fell = this.snared;
    rig.size('snare', caught ? lerp(0.6, 1, fell) : 0, caught ? 1 + 0.03 * Math.sin(t * 6.2) : 0);
    rig.shift('snare', 0, 1.3 * (1 - fell) ** 2, 0);
    rig.size('ring', caught ? 0 : 1);
    this.bag.update(dt, this.turn, this.at, pose.speed, this.full);
  }

  private hat(dt: number, w: BodyWish, pose: FoePose, t: number, wind: number): void {
    const { rig } = this;
    // It jumps a little with every step.
    const jump = this.wobble.to(clamp(-this.fall * 0.022, -0.06, 0.1), dt);
    rig.shift('hat', w.hatSide, w.hatUp + Math.max(0, jump), w.hatFore);
    rig.turn('hat', w.hatX - wind * 0.12 + jump * 0.8, 0, w.hatZ);
    const flow = -wind * 0.75 - this.pull.forward * 0.006 + 0.06 * Math.sin(t * 2.1) + wind * 0.35 * Math.sin(t * 17);
    const [a = 0, b = 0, c = 0] = this.feather.update(dt, flow - this.fall * 0.1);
    const shake = pose.mode === 'notice' ? 0.05 * Math.sin(t * 34) : 0;
    rig.turn('plume1', a * 0.7 + shake, wind * 0.9, 0.05 * Math.sin(t * 1.7));
    // In the wind it streams back and is hardly bent any more.
    rig.turn('plume2', b * 0.5 + shake + wind * 0.9, wind * 0.3, 0.07 * Math.sin(t * 2.3 + 1));
    rig.turn('plume3', c * 0.6 + shake + wind * 1.7, 0, 0.1 * Math.sin(t * 2.9 + 2) + wind * 0.25 * Math.sin(t * 21));
  }

  private moustache(dt: number, w: BodyWish, pose: FoePose, t: number, wind: number): void {
    const { rig } = this;
    for (const [i, spring] of this.tash.entries()) {
      const side = i ? -1 : 1;
      const n = i ? 'r' : 'l';
      const up = spring.to(w.tash * 0.3 - this.fall * 0.07, dt);
      rig.turn(`tash1_${n}`, 0, side * wind * 0.55, side * up);
      rig.turn(`tash2_${n}`, 0, side * wind * 0.5, side * (up * 0.7 + (i ? w.curlR : w.curlL) + wind * 0.12 * Math.sin(t * 19 + i)));
    }
    const sniff = pose.mode === 'notice' ? 0.05 * Math.abs(Math.sin(t * 9)) : 0;
    rig.size('nose', 1 + sniff);
  }
}
