import * as THREE from 'three';

import type { Assets } from '../assets';
import { clamp, during, type FoePose, lerp, put, smoothstep, Spring, stand, v3 } from './foes-kit';
import { type BodyWish, Man, Pendulum, Trail } from './foes-men';

/**
 * Pytlík, Nimrod's helper: small, round and good-natured, a little afraid of the dark. He waddles, his lantern swings, and nets come out of
 * his sack. As soon as nobody hurries him he sits down on it and feeds a robin.
 */

const WALK = { stride: 1.62, duty: 0.6, lift: 0.17, heel: 0.4, toe: 0.25, peak: 0.45 };
const RUN = { stride: 3.5, duty: 0.32, lift: 0.4, heel: 0.9, toe: 0.3, peak: 0.42 };

type Carried = 'hand' | 'ground';

export class Pytlik extends Man {
  private readonly swing = new Pendulum(70, 2.6, 0.12);
  private readonly skirts = [new Trail(1, 90, 8), new Trail(1, 90, 8), new Trail(1, 70, 7)] as const;
  private readonly muffs = [new Spring(110, 7), new Spring(110, 7)] as const;
  private readonly load = new Spring(130, 9);
  private readonly slip = new Spring(60, 9);
  private readonly lampAt = v3();
  private readonly lampTurn = new THREE.Quaternion();
  private readonly sackAt = v3();
  private readonly sackTurn = new THREE.Quaternion();
  private readonly wanted = v3();
  private readonly turned = new THREE.Quaternion();
  private readonly mat = new THREE.Matrix4();
  private readonly angles = new THREE.Euler();
  protected lamp: Carried = 'hand';
  /** Where the neck of the sack is, how it hangs, and how flat it is; on his back if left out. */
  protected sack: { on: string; at: THREE.Vector3; tilt: number; lean: number; flat: number; rate: number } | null = null;
  protected readonly held = { on: 'root', at: v3(), tilt: 0, lean: 0, flat: 1, rate: 12 };
  private flat = 1;
  private readonly bird = { at: v3(), yaw: 0, peck: 0, flap: 0, size: 0 };
  private started = false;

  constructor(assets: Assets, shells = 14) {
    super(assets, {
      name: 'pytlik',
      height: 3.4,
      eyes: { iris: '#5a3216', wide: 0.56, pupil: 0.35 },
      walk: WALK,
      run: RUN,
      speeds: [3.2, 5.8],
      lids: [[-1.0, 0.5], [0.95, -0.1]],
      palm: [-0.058, -0.168, 0],
      ball: 0.27,
      stars: [0.62, 0.95],
      coat: { shells, length: 0.05, density: 150, lie: { muff: [0, -0.15, 0] } },
    });
  }

  /** Where his flame burns, in the space of the world. */
  flame(out: THREE.Vector3): THREE.Vector3 {
    return this.rig.node('lamp').localToWorld(out.set(0, -0.52, 0));
  }

  protected wish(pose: FoePose, w: BodyWish, t: number): void {
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    const [left, right] = this.hands;
    this.glance.set(0, 0);
    this.lamp = 'hand';
    this.sack = null;
    this.bird.size = 0;
    left.at.set(1.02, 1.3, 0.12);
    left.bend.set(1, 0.1, -0.7);
    left.fist = 1;
    this.strap();
    w.grin = 0.4;
    w.browL = w.browR = 0.35;
    w.angry = -0.45;
    switch (pose.mode) {
      case 'walk':
      case 'fetch':
        this.waddle(w, t);
        break;
      case 'look':
        this.lookout(w, pose.look, t);
        break;
      case 'notice':
        this.startled(w, pose.t, t);
        break;
      case 'chase':
        this.puff(w, t);
        break;
      case 'aim':
        this.aim(w, pose.t);
        break;
      case 'throw':
      case 'pounce':
        this.fling(w, pose.t);
        break;
      case 'search':
        this.search(w, pose, t);
        break;
      case 'dizzy':
        this.plump(w, pose.t, t);
        break;
      case 'wait':
        this.feed(w, pose.t, t);
        break;
      case 'sleep':
        this.seat(w, 1);
        right.on = 'root';
        right.at.set(-0.42, 1.24, 0.78);
        right.bend.set(-1, -0.4, -0.2);
        right.fist = 0.4;
        w.headX = 0.42 + 0.06 * beat(1.3);
        w.headZ = 0.2;
        w.lids = 1;
        w.browL = w.browR = 0;
        w.open = 0.2 + 0.25 * Math.max(0, beat(1.3, 1));
        w.wide = -0.8;
        w.curl = 0.1 + 0.03 * beat(1.3);
        break;
      case 'caught':
        this.tangled(w, t);
        break;
    }
    this.gait(w, { bob: 0.05, hop: 0.13, sway: 0.13, swing: 0.13, lean: 0.02, dash: 0.24 });
  }

  /** The right hand holds the strap of the sack. */
  private strap(): void {
    const right = this.hands[1];
    right.at.set(-0.62, 1.88, 0.42);
    right.bend.set(-0.9, -0.75, 0.1);
    right.fingers.set(0.55, 0.6, 0.15);
    right.palm.set(0.55, -0.35, -0.7);
    right.set = 1;
    right.fist = 0.92;
  }

  private waddle(w: BodyWish, t: number): void {
    const [left] = this.hands;
    const swing = -Math.cos(this.beat) * this.going;
    left.at.set(1.04, 1.3 + 0.05 * swing * swing, 0.1 + 0.28 * swing);
    w.headZ = 0.09 * Math.sin(this.beat - 0.2) * this.going;
    w.headY = 0.35 * Math.sin(t * 0.9);
    w.lids = 0.12;
    w.low = 0.12;
    w.grin = 0.7;
    // He hums.
    w.open = 0.2 * Math.max(0, Math.sin(t * 0.8) - 0.4) * (0.6 + 0.4 * Math.sin(t * 9));
    this.glance.set(0.4 * Math.sin(t * 0.9), -0.05);
  }

  /** Lantern up. What was that? */
  private lookout(w: BodyWish, look: number, t: number): void {
    const [left] = this.hands;
    const shiver = 0.012 * Math.sin(t * 41);
    left.at.set(0.98, 2.95 + shiver, 0.5);
    left.bend.set(1, -0.8, 0);
    w.twist = look * 0.45;
    w.headY = look * 0.75;
    w.lean = 0.06;
    w.neckX = 0.1;
    w.headX = -0.12;
    w.side = 0.02 * Math.sin(t * 41);
    w.browL = w.browR = 0.95;
    w.angry = -0.9;
    w.grin = -0.3;
    w.open = 0.12;
    w.wide = -0.5;
    w.lids = -0.05;
    this.glance.set(clamp(look, -1, 1) * 0.35, -0.02);
    this.feet[0].yaw = 0.15;
    this.feet[1].yaw = -0.15;
  }

  /** He jumps, pushes his glasses up and stares. */
  private startled(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const hop = Math.sin(Math.PI * clamp(s / 0.3, 0, 1));
    this.rate = 13;
    w.bounce += 0.34 * hop;
    w.lean = 0.3 - 0.35 * hop;
    w.neckX = 0.28;
    w.headX = -0.4;
    w.fore = -0.12;
    w.browL = 1.4;
    w.browR = 0.5;
    w.angry = -0.6;
    w.lids = -0.12;
    w.grin = -0.2;
    w.open = 0.6;
    w.wide = -0.7;
    left.at.set(0.9, 2.3, 0.78);
    left.bend.set(1, -0.6, -0.1);
    right.on = 'head';
    right.at.set(-0.42, 2.72 + 0.012 * Math.sin(t * 9), 0.56);
    right.bend.set(-1, -0.7, 0);
    right.fingers.set(0.62, 0.62, -0.05);
    right.palm.set(0.5, -0.3, -0.8);
    right.fist = 0.55;
    this.feet[0].move.set(0.06, 0.2 * hop, 0.18);
    this.feet[1].move.set(-0.06, 0.2 * hop, -0.08);
  }

  /** Running is not what he was made for. */
  private puff(w: BodyWish, t: number): void {
    const [left, right] = this.hands;
    const p = this.beat;
    this.handRate = 14;
    left.at.set(0.98, 1.75 + 0.22 * Math.cos(p), 0.3 - 0.4 * Math.cos(p));
    left.bend.set(1, -0.4, -0.7);
    // One hand on his cap.
    right.on = 'head';
    right.at.set(-0.56, 3.02, 0.12);
    right.bend.set(-1, -0.25, 0.2);
    right.fingers.set(0.55, 0.8, 0.05);
    right.palm.set(0.8, -0.55, 0);
    right.fist = 0.15;
    w.headX = -0.24;
    w.headZ = 0.1 * Math.sin(p);
    w.open = 0.72 + 0.28 * Math.sin(t * 12);
    w.jaw = 0.4;
    w.wide = 0.1;
    w.browL = w.browR = 0.8;
    w.angry = -0.7;
    w.low = 0.2;
    w.grin = 0;
  }

  /** Both hands around the neck of the sack. */
  private grab(at: THREE.Vector3, on: string): void {
    this.hands.forEach((hand, i) => {
      const side = i ? -1 : 1;
      hand.on = on;
      hand.at.copy(at).add(this.wanted.set(side * 0.17, 0.02, -0.12));
      hand.bend.set(side, -0.6, 0);
      hand.fingers.set(-side * 0.35, 0.15, 0.9);
      hand.palm.set(-side, 0, -0.2);
      hand.set = 1;
      hand.fist = 0.85;
    });
  }

  protected hold(at: readonly [number, number, number], tilt: number, lean: number, rate: number, on = 'root'): void {
    this.held.on = on;
    this.held.at.set(...at);
    this.held.tilt = tilt;
    this.held.lean = lean;
    this.held.flat = 1;
    this.held.rate = rate;
    this.sack = this.held;
  }

  /** He swings the sack back over his right shoulder. */
  private aim(w: BodyWish, s: number): void {
    const k = smoothstep(s, 0, 0.4);
    this.lamp = 'ground';
    this.rate = 12;
    this.handRate = 16;
    this.hold([lerp(-0.2, -0.62, k), lerp(1.9, 2.5, k), lerp(0.6, 0.0, k)], lerp(0.2, 1.25, k), -0.35 * k, 14);
    this.grab(this.held.at, 'root');
    w.twist = -0.6 * k;
    w.lean = -0.16 * k;
    w.headY = 0.55 * k;
    w.down = 0.12 * k;
    w.fore = -0.12 * k;
    w.browL = w.browR = 0.2;
    w.angry = 0.5;
    w.lids = 0.2;
    w.low = 0.4;
    w.grin = 0.3;
    this.feet[0].move.set(0.04, 0, 0.32);
    this.feet[1].move.set(-0.06, 0, -0.24);
  }

  /** And over his head. He nearly goes along with it. */
  private fling(w: BodyWish, s: number): void {
    const k = smoothstep(s, 0, 0.2);
    const back = smoothstep(s, 0.62, 0.95);
    this.lamp = 'ground';
    this.rate = 15;
    this.handRate = 26;
    const over = Math.sin(Math.PI * k);
    this.hold([lerp(-0.62, 0, k), lerp(2.5, 1.62, k) + 0.55 * over, lerp(0, 1.02, k)], lerp(1.25, -1.25, k) + 0.9 * back, -0.35 * (1 - k), 26);
    this.grab(this.held.at, 'root');
    const on = k * (1 - back);
    w.lean = 0.62 * on;
    w.down = 0.1 * on;
    w.fore = 0.1 * on;
    w.headX = -0.45 * on;
    w.open = 0.9 * (1 - back);
    w.jaw = 0.5;
    w.browL = w.browR = 1;
    w.lids = s < 0.3 ? 0.9 : -0.1;
    // On one leg, and the other one looks for the ground.
    this.feet[0].move.set(0, 0, 0.3 * (1 - back));
    this.feet[1].move.set(0, 0.42 * on, -0.55 * on);
    this.feet[1].heel = 1.0 * on;
    w.tilt = 0.08 * Math.sin(s * 14) * on;
  }

  /** Perhaps she is in the sack already? */
  private search(w: BodyWish, pose: FoePose, t: number): void {
    const [left, right] = this.hands;
    const { t: s } = pose;
    const inside = during(s, 0.1, 1.45, 0.3);
    if (inside > 0.5) {
      this.lamp = 'ground';
      this.hold([0, 1.72, 0.98], -0.12, 0.05 * Math.sin(t * 13), 12);
      this.grab(this.held.at, 'root');
      w.lean = 0.2;
      w.neckX = 0.25;
      w.headX = 0.42;
      w.headZ = 0.15 * Math.sin(t * 5);
      w.browL = 1.1;
      w.browR = 0.4;
      w.low = 0.2;
      w.open = 0.2;
      w.wide = -0.4;
      this.glance.set(0, 0.35);
      return;
    }
    left.at.set(0.95, 2.6, 0.55);
    left.bend.set(1, -0.7, 0);
    right.on = 'head';
    right.at.set(-0.5, 3.14, -0.16 + 0.05 * Math.sin(t * 18));
    right.bend.set(-1, 0.1, 0);
    right.fingers.set(0.7, 0.45, 0.1);
    right.palm.set(0.6, -0.8, 0);
    right.fist = 0.4 + 0.15 * Math.sin(t * 18);
    w.hatX = 0.08 * Math.sin(t * 18);
    w.hatZ = 0.16;
    w.headZ = -0.16;
    w.headY = pose.look * 0.6;
    w.twist = pose.look * 0.3;
    w.browL = 0.9;
    w.browR = 0.5;
    w.angry = -0.9;
    w.grin = -0.6;
    w.low = 0.2;
    this.glance.set(clamp(pose.look, -1, 1) * 0.3, 0.05);
  }

  /** His cap is over his eyes, and he sits down with a bump. */
  private plump(w: BodyWish, s: number, t: number): void {
    const down = smoothstep(s, 0.5, 0.85);
    const up = smoothstep(s, 3.35, 3.75);
    const reel = smoothstep(s, 0, 0.12) * (1 - down);
    const bump = during(s, 0.82, 1.15, 0.12);
    this.dizzy = s > 0.15 && s < 3.7;
    this.rate = 11;
    this.lamp = 'ground';
    w.hatUp = -0.2 * (1 - up);
    w.hatFore = 0.05 * (1 - up);
    w.hatX = 0.2 * (1 - up) - 0.15 * up;
    w.hatZ = 0.06;
    w.down = 0.68 * down - 0.09 * bump;
    w.fore = -0.22 * down;
    w.lean = -0.18 * down + 0.16 * Math.sin(s * 9) * reel;
    w.tilt = 0.24 * Math.sin(s * 9.5) * reel + 0.05 * Math.sin(t * 3) * down;
    w.headX = 0.1 + 0.12 * Math.cos(t * 3);
    w.headZ = 0.22 * Math.sin(t * 3) * (1 - up);
    w.open = 0.5 - 0.2 * down;
    w.wide = -0.2;
    w.grin = 0.6 * down;
    w.browL = w.browR = up;
    w.lids = 0.5 * up;
    this.hands.forEach((hand, i) => {
      const side = i ? -1 : 1;
      hand.on = 'root';
      hand.set = 1;
      hand.fist = 0.1;
      if (down < 0.5) {
        hand.at.set(side * 1.25, 2.1 + 0.3 * Math.sin(s * 12 + i * 2), 0.15);
        hand.fingers.set(side, 0.3, 0.2);
        hand.palm.set(0, -1, 0.2);
      } else {
        hand.at.set(side * 0.98, 0.86, 0.12);
        hand.fingers.set(side * 0.3, -1, 0.25);
        hand.palm.set(-side, 0, 0);
      }
      hand.bend.set(side, 0.2, -0.7);
      const foot = this.feet[i] as (typeof this.feet)[number];
      foot.move.set(side * 0.14 * down, 0.36 * down + 0.2 * Math.max(0, side * Math.sin(s * 9.5)) * reel, 0.5 * down);
      foot.heel = -1.05 * down;
      foot.yaw = side * 0.3 * down;
    });
  }

  /** The sack is an armchair, too. */
  private seat(w: BodyWish, on: number): void {
    this.lamp = 'ground';
    this.hold([0, lerp(1.9, 1.34, on), lerp(-0.6, -0.42, on)], 0.04, 0, 9);
    this.held.flat = lerp(1, 0.6, on);
    w.down = 0.24 * on;
    w.fore = -0.46 * on;
    w.lean = -0.06 * on;
    this.feet.forEach((foot, i) => {
      foot.move.set((i ? -1 : 1) * 0.08 * on, 0, 0.14 * on);
      foot.yaw = (i ? -1 : 1) * 0.12 * on;
    });
  }

  /** While somebody thinks he has company. */
  private feed(w: BodyWish, s: number, t: number): void {
    const [left, right] = this.hands;
    const { bird } = this;
    const on = smoothstep(s, 0.05, 0.6);
    this.seat(w, on);
    // It comes, picks crumbs from the ground, then from his hand, and goes back.
    const come = smoothstep(s, 0.7, 1.7);
    const round = Math.max(0, s - 2) % 12;
    const near = during(round, 3.6, 10.4, 0.7);
    const eats = during(round, 4.6, 9.9, 0.2);
    left.on = 'root';
    left.at.set(0.6, 1.36, 0.98);
    left.bend.set(1, -0.8, -0.2);
    left.fingers.set(-0.45, 0.02, 0.9);
    left.palm.set(0.05, 1, 0);
    left.set = 1;
    left.fist = 0.12;
    right.on = 'root';
    // He strews crumbs, or keeps very still.
    const strew = (1 - near) * Math.sin(t * 5.5) * during(round, 0.2, 3, 0.4);
    right.at.set(-0.5 + 0.12 * strew, 1.36 + 0.06 * strew, 0.92);
    right.bend.set(-1, -0.6, -0.2);
    right.fingers.set(0.4, -0.5, 0.75);
    right.palm.set(0.3, -0.8, 0);
    right.set = 1;
    right.fist = 0.5;
    const laugh = eats * Math.max(0, Math.sin(round * 1.9));
    w.headX = 0.3 - 0.05 * eats;
    w.headY = lerp(-0.12, 0.34, near);
    w.headZ = lerp(0.1, -0.14, near) + 0.05 * Math.sin(t * 1.1);
    w.neckX = 0.1;
    w.curl = 0.06;
    w.grin = 1.2;
    w.low = 0.35 + 0.35 * laugh;
    w.lids = 0.12 + 0.3 * laugh;
    w.browL = w.browR = 0.6 + 0.4 * laugh;
    w.open = 0.12 + 0.3 * laugh;
    w.bounce += 0.02 * laugh * Math.sin(t * 22);
    // The bird: hops on the ground, sits on his fingers.
    const hop = Math.floor(round / 0.7);
    const far = 1.62 + 0.22 * Math.sin(hop * 2.1);
    const aside = 0.05 + 0.4 * Math.sin(hop * 1.3);
    const jump = Math.max(0, Math.sin(Math.PI * clamp((round % 0.7) / 0.22, 0, 1))) * (1 - near);
    this.wanted.set(0.44, 1.41, 1.32);
    bird.at.set(aside, 0.09 * jump, far).lerp(this.wanted, near);
    bird.at.y += 0.35 * Math.sin(Math.PI * near) * (near > 0.02 && near < 0.98 ? 1 : 0) + 2.6 * (1 - come);
    bird.at.x += 1.6 * (1 - come);
    bird.at.z += 1.2 * (1 - come);
    bird.yaw = lerp(Math.PI + 1.2 * Math.sin(hop * 1.7), Math.PI + 0.3, near);
    bird.peck = Math.max(0, Math.sin(round * 9)) * (near > 0.98 || near < 0.02 ? smoothstep(Math.sin(round * 2.3), -0.2, 0.3) : 0);
    bird.flap = (near > 0.02 && near < 0.98) || come < 1 ? 1 : 0;
    bird.size = s > 0.7 ? 1 : 0;
    this.watched.copy(bird.at).setY(bird.at.y + 0.15);
  }
  private readonly watched = v3();

  /** He does not mind the net so much. Waves, shrugs, tries again. */
  private tangled(w: BodyWish, t: number): void {
    const [left, right] = this.hands;
    this.lamp = 'ground';
    const push = Math.sin(t * 4.6);
    w.tilt = 0.09 * Math.sin(t * 2.3);
    w.twist = 0.2 * Math.sin(t * 2.3 + 1);
    w.bounce += 0.05 * Math.abs(push);
    w.headY = 0.35 * Math.sin(t * 1.1);
    w.headX = -0.05;
    w.browL = w.browR = 1;
    w.angry = -1.1;
    w.grin = 0.5;
    w.open = 0.25 + 0.2 * Math.max(0, Math.sin(t * 7));
    w.hatZ = 0.12;
    w.hatUp = -0.04;
    // One hand waves: it is me!
    left.at.set(0.56, 2.38 + 0.05 * Math.sin(t * 9), 0.5);
    left.bend.set(1, -0.8, 0);
    left.fingers.set(0.3 * Math.sin(t * 9), 1, 0.2);
    left.palm.set(0, 0, 1);
    left.set = 1;
    left.fist = 0.05;
    right.at.set(-0.5, 2.0 + 0.12 * push, 0.66 + 0.06 * push);
    right.bend.set(-1, -0.8, 0);
    right.fingers.set(-0.1, 1, 0.3);
    right.palm.set(0, -0.2, 1);
    right.fist = 0.4;
  }

  protected loose(dt: number, pose: FoePose, t: number): void {
    const { rig, pull, body } = this;
    const w = body.now;
    const wind = clamp(pose.speed * 0.055, 0, 0.5);
    const sits = smoothstep(w.down, 0.15, 0.6);
    for (const [i, trail] of this.skirts.entries()) {
      if (i === 2) {
        const [back = 0] = trail.update(dt, wind * 0.7 - pull.forward * 0.006 - this.fall * 0.06 + 0.12 * Math.sin(this.beat * 2) * wind);
        rig.turn('skirt', clamp(back, -0.1, 0.8) - w.lean * 0.4 + 0.95 * sits, 0, 0.05 * Math.sin(this.beat) * this.going);
        continue;
      }
      const side = i ? -1 : 1;
      const knee = clamp(this.lifted(side), 0, 1.5);
      const [front = 0] = trail.update(dt, -knee * 0.72 - pull.forward * 0.004 + this.fall * 0.04);
      rig.turn(`skirt_${i ? 'r' : 'l'}`, clamp(front, -1.2, 0.15) - w.lean * 0.35, 0, side * (0.04 + 0.1 * knee));
    }
    // Flaps of the cap, the cap itself, the glasses.
    for (const [i, muff] of this.muffs.entries()) {
      const side = i ? -1 : 1;
      const out = muff.to(clamp(-this.fall * 0.16 + wind * 0.5, -0.1, 0.9), dt);
      rig.turn(`muff_${i ? 'r' : 'l'}`, wind * 0.9 - w.headX * 0.3, 0, side * Math.max(-0.05, out));
    }
    rig.shift('hat', w.hatSide, w.hatUp, w.hatFore);
    rig.turn('hat', w.hatX, 0, w.hatZ);
    const down = this.slip.to(pose.mode === 'notice' ? 0 : 0.03 + 0.03 * wind + 0.01 * Math.sin(t * 0.6), dt);
    rig.shift('glasses', 0, -down, down * 0.35);
    rig.size('nose', 1 + (pose.mode === 'notice' ? 0.03 * Math.sin(t * 20) : 0));
    this.placeLamp(dt, pose);
    this.placeSack(dt, pose);
    this.placeBird(t);
    const caught = pose.mode === 'caught';
    const drop = caught ? smoothstep(pose.t, 0, 0.22) : 0;
    rig.size('snare', caught ? lerp(0.6, 1, drop) : 0, caught ? 1 + 0.02 * Math.sin(t * 4.6) : 0);
    rig.shift('snare', 0, 1.2 * (1 - drop) ** 2, 0);
    this.started = true;
  }

  /** The lantern hangs from his fist, or stands beside him. */
  private placeLamp(dt: number, pose: FoePose): void {
    const { rig, lampAt, lampTurn, wanted, turned, mat } = this;
    const quick = this.started ? 1 - Math.exp(-dt * 14) : 1;
    if (this.lamp === 'hand') {
      rig.frame('hand_l', mat);
      wanted.set(-0.058, -0.168, 0).applyMatrix4(mat);
      // At once, or the handle would leave the hand.
      lampAt.lerp(wanted, this.started ? 1 - Math.exp(-dt * 60) : 1);
      const way = this.swing.update(dt, lampAt, pose.speed * 0.5);
      turned.setFromUnitVectors(DOWN, way).multiply(ACROSS);
      lampTurn.slerp(turned, this.started ? 1 - Math.exp(-dt * 40) : 1);
    } else {
      wanted.set(1.22, 0.8, 0.34);
      lampAt.lerp(wanted, quick);
      this.swing.update(dt, lampAt, 0);
      lampTurn.slerp(turned.identity(), quick);
    }
    put(rig, 'lamp', lampAt);
    stand(rig, 'lamp', lampTurn);
  }

  /** On his back it hops behind every step. */
  private placeSack(dt: number, pose: FoePose): void {
    const { rig, sackAt, sackTurn, wanted, turned, sack, mat } = this;
    const hops = this.load.to(clamp(-this.fall * 0.05, -0.12, 0.2), dt);
    this.moved(sack?.on ?? 'chest', mat);
    if (sack) {
      wanted.copy(sack.at).applyMatrix4(mat);
      turned.setFromRotationMatrix(mat).multiply(Q.setFromEuler(this.angles.set(sack.tilt, 0, sack.lean)));
    } else {
      wanted.copy(this.placeOf('sack')).applyMatrix4(mat);
      wanted.y += hops;
      const swing = 0.09 * Math.sin(this.beat - 0.8) * this.going;
      turned.setFromRotationMatrix(mat).multiply(Q.setFromEuler(this.angles.set(clamp(pose.speed * 0.03, 0, 0.3) + hops * 1.2, 0, swing)));
    }
    const k = this.started ? 1 - Math.exp(-dt * (sack?.rate ?? 16)) : 1;
    sackAt.lerp(wanted, k);
    sackTurn.slerp(turned, k);
    this.flat += ((sack?.flat ?? 1) - this.flat) * k;
    put(rig, 'sack', sackAt);
    stand(rig, 'sack', sackTurn);
    const wide = 1 + 0.45 * (1 - this.flat);
    rig.size('sack', wide, this.flat, wide);
    rig.turn('sack2', hops * 0.9, 0, 0.08 * Math.sin(this.beat - 1.6) * this.going);
  }

  private placeBird(t: number): void {
    const { rig, bird } = this;
    rig.size('bird', bird.size * 1.15);
    if (!bird.size) return;
    put(rig, 'bird', bird.at);
    rig.turn('bird', 0.75 * bird.peck - 0.35 * bird.flap, bird.yaw, 0);
    rig.turn('bird_head', 0.8 * bird.peck, 0.35 * Math.sin(Math.floor(t * 2.1) * 2.7) * (1 - bird.peck), 0);
    for (const side of [1, -1]) rig.turn(`bird_${side > 0 ? 'l' : 'r'}`, 0, 0, side * bird.flap * (1.1 + 0.9 * Math.sin(t * 58)));
  }

  /** While he feeds it he only has eyes for the bird. */
  override update(dt: number, pose: FoePose): void {
    super.update(dt, pose.mode === 'wait' && this.bird.size ? { ...pose, gaze: this.watched } : pose);
  }
}

const DOWN = v3(0, -1, 0);
const Q = new THREE.Quaternion();
/** The handle runs through his fist from front to back. */
const ACROSS = new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), Math.PI / 2);
