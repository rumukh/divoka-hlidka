import * as THREE from 'three';

import type { Assets } from '../assets';
import { G } from '../globals';
import { clamp, damp, during, Eyes, type FoeBody, type FoePose, lerp, Paws, Pull, Rig, Soft, smoothstep, Spring, Stars, TAU, towards, v3 } from './foes-kit';
import { FALLS } from './foes-men';

/**
 * Buřt, the dachshund: a nose with a very long dog behind it. Sniffs, whirls his tail like a propeller, barks with flapping ears and
 * is terribly proud of every cone. While somebody has a task he sits up and begs.
 */

const CHANNELS = [
  'bow', 'arch', 'sway', 'neckX', 'neckY', 'headX', 'headY', 'headZ', 'ears', 'tail', 'wag', 'whirl',
  'jaw', 'tongue', 'smile', 'brows', 'worry', 'lids', 'low', 'beg', 'sit', 'lie', 'point', 'give', 'stars',
] as const;
export type BurtWish = Record<(typeof CHANNELS)[number], number>;

const WALK = { stride: 1.15, duty: 0.55, lift: 0.13, heel: 0.6, toe: 0.2, peak: 0.45 };
const RUN = { stride: 3.3, duty: 0.3, lift: 0.24, heel: 0.9, toe: 0.3, peak: 0.4 };
/** Sniffing pace, and from where on he gallops. */
const PACE = [5.5, 9] as const;
/** A bark takes so long. */
const WOOF = 0.34;
const FRONT = [0, 1] as const;
const HIND = [2, 3] as const;

export class Burt implements FoeBody {
  readonly root: THREE.Group;
  protected readonly rig: Rig;
  protected readonly paws: Paws;
  private readonly eyes: Eyes;
  private readonly soft = new Soft(CHANNELS);
  private readonly pull = new Pull();
  private readonly stars = new Stars(0.42, 5, 0.75);
  private readonly ears = [new Spring(120, 9), new Spring(120, 9)] as const;
  private readonly tips = [new Spring(90, 7), new Spring(90, 7)] as const;
  private readonly scarf = [new Spring(70, 6), new Spring(60, 5)] as const;
  /** How high he wants to be in the air, how high he is, and where his head is. */
  protected hop = 0;
  private aloft = 0;
  protected readonly head = v3();
  private readonly at = v3();
  private readonly frame = new THREE.Matrix4();
  private readonly clock = Math.random() * 9;
  private whirl = 0;
  private height = 0.8;
  private fall = 0;

  constructor(assets: Assets, shells = 20) {
    this.rig = new Rig(assets, 'hunters', 'burt', {
      reach: 2.2,
      height: 1.1,
      eyes: { iris: '#6b3410', wide: 0.74, pupil: 0.53 },
      coat: {
        shells,
        length: 0.046,
        density: 112,
        sleek: 0.25,
        shine: 1.2,
        lie: { arm: [0, -1, -0.3], fore: [0, -1, -0.3], paw: [0, -0.3, 0.7], thigh: [0, -0.8, -0.6], shin: [0, -1, -0.2], foot: [0, -1, 0], toes: [0, -0.2, 0.7], ear: [0, -1.1, -0.15], neck: [0, -0.9, -0.5], tail: [0, 0.4, -0.9], jaw: [0, -0.2, -0.9], chest: [0, -0.5, -0.8] },
      },
    });
    this.root = this.rig.root;
    const front = v3(0, 0.1, -1);
    const hind = v3(0, 0, 1);
    this.paws = new Paws(
      this.rig,
      [
        { bones: ['arm_l', 'fore_l', 'paw_l'], bend: front, walk: 0, run: 0.5, ball: 0.09 },
        { bones: ['arm_r', 'fore_r', 'paw_r'], bend: front, walk: 0.5, run: 0.58, ball: 0.09 },
        { bones: ['thigh_l', 'shin_l', 'foot_l', 'toes_l'], bend: hind, walk: 0.5, run: 0 },
        { bones: ['thigh_r', 'shin_r', 'foot_r', 'toes_r'], bend: hind, walk: 0, run: 0.07 },
      ],
      WALK,
      RUN,
      PACE,
    );
    this.eyes = new Eyes(this.rig, [-1.12, 0.5], [0.95, -0.25]);
    this.root.add(this.stars.group);
  }

  update(dt: number, pose: FoePose): void {
    const t = G.uTime.value + this.clock;
    const { rig, soft, paws, pull } = this;
    pull.update(this.root, pose.speed, dt);
    paws.rest();
    paws.advance(dt, pose.speed, pull.turn);
    this.hop = 0;
    this.wish(pose, soft.clear(), t);
    this.aloft = Math.max(this.hop, this.aloft - FALLS * dt);
    const w = soft.settle(pose.mode === 'notice' ? 15 : 9, dt);
    this.body(w, t);
    this.face(dt, w, pose, t);
    paws.place();
    this.loose(dt, w, pose, t);
    rig.size('cone', pose.carry ? 1 : 0);
    rig.blow(pose.speed);
  }

  /** The pose he wants to be in. */
  protected wish(pose: FoePose, w: BurtWish, t: number): void {
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    const fast = smoothstep(pose.speed, PACE[0], PACE[1]);
    w.wag = 0.3;
    w.smile = 0.3;
    switch (pose.mode) {
      case 'walk':
      case 'search': {
        // The nose is on the ground, everything else follows it.
        const eager = pose.mode === 'search' ? 1.5 : 1;
        w.neckX = 1.05 + 0.06 * beat(3.1);
        w.headX = -0.62 + 0.035 * beat(26);
        w.neckY = 0.3 * eager * beat(1.9 * eager);
        w.headY = 0.35 * eager * beat(1.9 * eager, 0.5);
        w.bow = 0.05;
        w.sway = 0.1 * eager * beat(1.9 * eager, -0.8);
        w.whirl = 1;
        w.tail = 0.5;
        w.ears = 0.1;
        w.brows = 0.3 * beat(2.3);
        w.lids = 0.12;
        break;
      }
      case 'look':
        w.neckX = -0.12;
        w.headX = -0.1 + 0.03 * beat(1.7);
        w.neckY = pose.look * 0.35;
        w.headY = pose.look * 0.5;
        w.headZ = -0.2 * pose.look;
        w.ears = 0.55;
        w.brows = 0.8;
        w.wag = 0.5;
        w.jaw = 0.2;
        w.tongue = 0.35;
        w.smile = 0.8;
        w.tail = 0.3;
        break;
      case 'notice':
        // Like a real hunting dog, for once.
        w.point = 1;
        w.neckX = 0.22;
        w.headX = -0.3;
        w.bow = 0.06;
        w.ears = 0.8;
        w.brows = 1;
        w.worry = 0.4;
        w.lids = -0.1;
        w.wag = 0.12;
        w.tail = -0.25;
        w.smile = -0.2;
        break;
      case 'chase':
      case 'pounce':
      case 'fetch':
        if (pose.carry) {
          // Look what I have found!
          w.neckX = -0.3 + 0.05 * beat(5);
          w.headX = -0.12;
          w.headY = 0.2 * beat(2.2);
          w.headZ = 0.12 * beat(2.2, 1);
          w.ears = 0.35;
          w.brows = 1;
          w.lids = 0.28;
          w.low = 0.35;
          w.jaw = 0.32;
          w.smile = 1;
          w.whirl = 1;
          w.tail = 0.75;
          break;
        }
        w.neckX = 0.32 * fast;
        w.headX = -0.34 * fast - 0.05;
        w.jaw = 0.38;
        w.tongue = pose.mode === 'fetch' ? 1 : 0.4;
        w.smile = pose.mode === 'fetch' ? 1 : 0.5;
        w.brows = pose.mode === 'fetch' ? 0.9 : 0.1;
        w.worry = pose.mode === 'chase' ? -0.8 : 0.3;
        w.lids = pose.mode === 'chase' ? 0.1 : -0.1;
        w.tail = 0.55;
        w.wag = 0.6;
        break;
      case 'aim':
      case 'throw':
        // Come and play!
        w.bow = 0.3;
        w.neckX = -0.35;
        w.headX = -0.25;
        w.whirl = 1;
        w.tail = 0.9;
        w.jaw = 0.3;
        w.tongue = 0.6;
        w.smile = 1;
        w.brows = 0.8;
        w.ears = 0.4;
        break;
      case 'wait': {
        // Up on his behind for as long as he can, then down for a moment.
        const up = 1 - during(pose.t % 11, 8.4, 10.6, 0.5);
        w.beg = up;
        w.sit = 1;
        w.neckX = lerp(-0.25, 0.42, up);
        w.headX = lerp(-0.15, 0.55, up) + 0.04 * beat(2.1);
        w.headZ = 0.24 * Math.sin(t * 0.9) ** 3;
        w.headY = 0.12 * beat(0.7);
        w.brows = 0.9 + 0.3 * beat(1.3);
        w.worry = 0.9;
        w.wag = 1;
        w.jaw = 0.22 + 0.05 * beat(7);
        w.tongue = 0.8;
        w.smile = 0.9;
        w.ears = 0.15;
        w.lids = -0.1;
        break;
      }
      case 'sleep':
        w.lie = 1;
        w.neckX = 0.55;
        w.headX = -0.3;
        w.headZ = 0.14;
        w.lids = 1.05;
        w.low = 0.5;
        w.wag = 0.06;
        w.brows = -0.2;
        w.arch = 0.05 * beat(1.5);
        w.ears = -0.1;
        w.tail = -0.5;
        break;
      case 'dizzy':
        w.sit = 1;
        w.stars = 1;
        w.neckX = -0.1 + 0.22 * beat(3.1);
        w.headZ = 0.32 * beat(3.1, 1.6);
        w.headX = -0.05;
        w.lids = 0.42;
        w.low = 0.3;
        w.jaw = 0.3;
        w.tongue = 1;
        w.brows = 0.7;
        w.worry = 1;
        w.wag = 0.1;
        w.sway = 0.12 * beat(3.1, 0.6);
        break;
      case 'caught':
        // It was not me.
        w.sit = 1;
        w.neckX = 0.5;
        w.headX = 0.12;
        w.headY = 0.35 * Math.sin(t * 0.8);
        w.lids = 0.18;
        w.brows = 0.6;
        w.worry = 1.4;
        w.ears = -0.25;
        w.smile = -0.9;
        w.tail = -0.8;
        w.wag = 0.18;
        break;
    }
    if (pose.gaze && pose.mode !== 'walk' && pose.mode !== 'sleep') {
      const { yaw, pitch } = towards(this.head, pose.gaze);
      w.neckY = clamp(yaw, -1, 1) * 0.35;
      w.headY = clamp(yaw, -1.2, 1.2) * 0.45;
      w.headX += clamp(pitch, -0.7, 0.5) * (1 - w.beg) * 0.7;
    }
  }

  private body(w: BurtWish, t: number): void {
    const { rig, paws, at } = this;
    const { run } = paws;
    const moving = 1 - Math.max(w.sit, w.lie);
    const p = paws.phase * TAU;
    // In a gallop he folds up and stretches out; in a walk he waddles.
    const fold = run * moving * Math.cos(p - 5.5) * 0.3 + w.arch;
    const dive = run * moving * -0.16 * Math.cos(p - 1.57);
    const waddle = (1 - run) * moving * Math.sin(p) * 0.1;
    const breath = 0.012 * Math.sin(t * 3.4);
    const sit = Math.max(0, w.sit - w.beg);
    rig.turn('body', dive + w.bow - 0.32 * sit - 1.1 * w.beg, w.sway * 0.6, waddle * 0.6);
    rig.shift('body', 0, run * moving * (0.13 + 0.13 * Math.cos(p - 2.36)) + (1 - run) * moving * 0.016 * Math.cos(2 * p) - 0.1 * w.bow - 0.21 * w.lie + this.aloft, 0);
    rig.turn('loin', -fold * 0.8 - 0.16 * w.beg - 0.18 * sit, -w.sway * 0.8 - waddle * 1.3, 0);
    rig.turn('hips', -fold - 0.12 * w.beg - 0.3 * sit, -w.sway - waddle * 1.6, -waddle);
    rig.turn('ribs', fold * 0.7 + breath + 0.06 * w.beg + 0.02 * sit, w.sway * 0.8 + waddle, 0);
    rig.turn('chest', fold * 0.7 - breath + 0.1 * w.beg + 0.1 * sit, w.sway + waddle, waddle);
    // Sitting, his behind stays where it is.
    if (w.sit > 0.01) rig.hold('body', 'hips', at.set(0, lerp(0.28, 0.31, w.beg), -0.52), w.sit);
    rig.turn('neck', w.neckX - fold * 0.5 - dive * 0.6 - 0.3 * w.lie, w.neckY, 0);
    rig.turn('head', w.headX - fold * 0.35 - dive * 0.4, w.headY, w.headZ);
    this.legs(w, t);
  }

  private legs(w: BurtWish, t: number): void {
    const { rig, paws } = this;
    const up = w.beg;
    FRONT.forEach((i) => {
      const wish = paws.wishes[i] as (typeof paws.wishes)[number];
      const side = i ? 'r' : 'l';
      const sign = i ? -1 : 1;
      // Begging, the paws hang in front of the chest and paddle a little.
      wish.share = 1 - up;
      const paddle = 0.16 * Math.sin(t * 7 + i * 2.6);
      rig.turn(`arm_${side}`, (-0.55 + paddle) * up, 0, sign * 0.12 * up);
      rig.turn(`fore_${side}`, (-1.15 + paddle) * up, 0, 0);
      rig.turn(`paw_${side}`, 1.5 * up, 0, 0);
      const sit = Math.max(0, w.sit - up);
      wish.move.set(sign * 0.03 * sit, 0, -0.14 * sit + 0.24 * w.bow + 0.2 * w.lie);
      wish.move.y += this.aloft * 0.95;
      wish.move.z += this.aloft * 0.3;
      if (i) wish.move.y += 0.2 * w.point;
      if (i) wish.move.z += 0.02 * w.point;
      wish.heel = i ? 1.25 * w.point : 0;
      if (!i) wish.move.add(this.at.set(0.05 * w.give, 0.4 * w.give, 0.34 * w.give));
    });
    HIND.forEach((i) => {
      const wish = paws.wishes[i] as (typeof paws.wishes)[number];
      const sign = i === 3 ? -1 : 1;
      wish.move.set(sign * (0.085 * w.sit + 0.1 * w.lie), this.aloft * 0.8, 0.42 * w.sit + 0.12 * w.lie - this.aloft * 0.4);
    });
  }

  private face(dt: number, w: BurtWish, pose: FoePose, t: number): void {
    const { rig } = this;
    // Woof! The whole head goes along.
    const barks = pose.mode === 'chase';
    const k = (pose.t % WOOF) / WOOF;
    const woof = barks && Math.floor(pose.t / WOOF) % 4 !== 3 ? Math.sin(Math.PI * Math.min(1, k * 1.5)) : 0;
    if (woof > 0) rig.node('head').rotation.x -= 0.22 * woof;
    rig.turn('jaw', w.jaw * 0.8 + 0.42 * woof);
    rig.size('tongue', 1, 1, 0.5 + 0.9 * w.tongue);
    rig.turn('tongue', 0.35 * w.tongue + 0.06 * Math.sin(t * 9) * w.tongue);
    rig.turn('cone', w.jaw * 0.2);
    for (const [side, sign] of [['l', 1], ['r', -1]] as const) {
      rig.shift(`brow_${side}`, -sign * 0.006 * w.worry, 0.026 * w.brows + 0.018 * w.worry * (w.worry > 0 ? 0.6 : 1), 0.008);
      rig.turn(`brow_${side}`, 0, 0, sign * -0.35 * w.worry);
      rig.shift(`lip_${side}`, sign * 0.014 * w.smile, 0.03 * w.smile, -0.012 * w.smile);
    }
    this.eyes.update(dt, { lids: Math.max(0, 0.06 + w.lids + 0.3 * woof), low: w.low, place: pose.mode === 'sleep' ? undefined : pose.gaze, pitch: pose.mode === 'walk' ? 0.25 : -0.25 * w.beg + 0.1, yaw: w.headY * 0.5, pupil: pose.mode === 'notice' ? 0.85 : 1.06 });
    this.head.setFromMatrixPosition(rig.frame('head', this.frame));
  }

  /** Ears, tail and scarf. */
  private loose(dt: number, w: BurtWish, pose: FoePose, t: number): void {
    const { rig, pull, head, ears, tips } = this;
    // What hangs stays behind when the head goes up, and flies up when it goes down.
    const rise = dt > 0 ? clamp((head.y - this.height) / dt, -3, 3) : 0;
    this.height = head.y;
    this.fall = damp(this.fall, rise, 22, dt);
    const wind = clamp(pose.speed * 0.05, 0, 0.62);
    const hang = rig.node('neck').rotation.x + rig.node('head').rotation.x + rig.node('body').rotation.x;
    ears.forEach((ear, i) => {
      const sign = i ? -1 : 1;
      const side = i ? 'r' : 'l';
      const out = ear.to(0.1 + 0.28 * w.ears - this.fall * 0.42 + wind * 0.5 + sign * pull.turn * 0.12 - sign * rig.node('head').rotation.z * 0.7, dt);
      const back = wind * 1.15 - hang * 0.75 - pull.forward * 0.012 - 0.35 * w.ears;
      rig.turn(`ear1_${side}`, back, 0, sign * clamp(out, -0.12, 2));
      const tip = (tips[i] as Spring).to(-this.fall * 0.5 + wind * 0.4 - 0.12 * w.ears, dt);
      rig.turn(`ear2_${side}`, back * 0.25, 0, sign * clamp(tip, -0.5, 1.3));
    });
    this.wagging(dt, w, t);
    const [a, b] = this.scarf;
    const flow = a.to(-hang * 0.4 - pull.forward * 0.02 + wind * 1.3 + this.fall * 0.1, dt);
    rig.turn('scarf_a', clamp(flow, -1.2, 1.4), 0, pull.turn * 0.1);
    rig.turn('scarf_b', b.to(flow * 0.8 + 0.1 * Math.sin(t * 9) * wind, dt), 0, 0);
    rig.turn('scarf_c', -wind * 0.6 + 0.12 * Math.sin(t * 11) * wind, 0, 0.2 * Math.sin(t * 8) * wind);
    this.at.set(0, 0.3, 0.12).applyMatrix4(rig.frame('head', this.frame));
    this.stars.update(dt, t, w.stars > 0.5, this.at);
  }

  private wagging(dt: number, w: BurtWish, t: number): void {
    const { rig } = this;
    this.whirl += dt * lerp(9, 17, w.whirl) * (0.7 + 0.3 * w.wag);
    const steep = rig.node('body').rotation.x + rig.node('loin').rotation.x + rig.node('hips').rotation.x;
    for (let i = 0; i < 4; i++) {
      const lag = this.whirl - i * 0.38;
      const swing = Math.sin(lag);
      const side = swing * lerp(0.42 * w.wag, 0.36, w.whirl);
      const up = lerp(0, Math.cos(lag) * 0.34, w.whirl);
      rig.turn(`tail${i + 1}`, w.tail * (i ? 0.2 : 0.75) + up + (i ? 0.08 : -steep - 0.3) * w.sit + (i === 3 ? 0.05 * Math.sin(t * 19) : 0), side, 0);
    }
  }

  dispose(): void {
    this.rig.dispose();
    this.stars.group.removeFromParent();
  }
}
