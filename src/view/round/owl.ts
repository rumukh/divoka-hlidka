import * as THREE from 'three';

import type { Assets } from '../assets';
import { G } from '../globals';
import { clamp, damp, during, Eyes, type FoeBody, type FoePose, lerp, Limb, Rig, smoothstep, Soft, stand, Stars, TAU, towards, v3 } from './foes-kit';

/**
 * Sova, the Ural owl: large, calm and majestic. Perched she only moves her head, but that very far. She flies without a sound: a few slow
 * beats, then a long glide; and she comes down with her wings like a wall and open talons. The middle of her body is always about 1.1 above
 * her root, also in the air.
 */

const CHANNELS = ['fly', 'brake', 'lean', 'turnX', 'headX', 'headY', 'headZ', 'side', 'sink', 'puff', 'lids', 'low', 'brows', 'jaw', 'legs', 'open', 'fan', 'beat', 'waddle'] as const;
type Wish = Record<(typeof CHANNELS)[number], number>;

/** Long feathers of the hand and of the forearm. */
const QUILLS = 8;
const FAN = 10;
/** Beats per second, and how long she beats and glides. */
const RATE = 1.75;
const BEATS = 1.7;
const GLIDE = 2.1;

export class Owl implements FoeBody {
  readonly root: THREE.Group;
  private readonly rig: Rig;
  private readonly eyes: Eyes;
  private readonly stars = new Stars(0.62, 5);
  private readonly soft = new Soft(CHANNELS);
  private readonly feet: readonly { limb: Limb; at: THREE.Vector3; n: 'l' | 'r'; side: number }[];
  private readonly clock = Math.random() * 9;
  private readonly head = v3();
  private readonly goal = v3();
  private readonly bend = v3(0, 0, -1);
  private readonly m = new THREE.Matrix4();
  private readonly level = new THREE.Quaternion();
  private phase = 0;
  private rate = 7;
  private dizzy = false;
  private bank = 0;
  private yaw = 0;

  constructor(assets: Assets, shells = 20) {
    this.rig = new Rig(assets, 'beasts', 'owl', {
      reach: 4.2,
      height: 2.2,
      eyes: { iris: '#a85a18', wide: 0.98, pupil: 0.74, white: '#2a1a12' },
      coat: { shells, length: 0.085, density: 58, sleek: 0.45, lie: { head: [0, -0.5, -0.5], neck: [0, -1, 0], chest: [0, -1, 0], body: [0, -1, 0], leg: [0, -1, 0], shank: [0, -1, 0], wing: [0, 0, -1], tail: [0, -0.8, -0.6], brow: [0, 0.5, 0] } },
    });
    const { rig } = this;
    this.root = rig.root;
    this.eyes = new Eyes(rig, [-1.0, 0.5], [0.95, -0.25]);
    this.feet = ([['l', 1], ['r', -1]] as const).map(([n, side]) => ({ n, side, limb: new Limb(rig, `leg_${n}`, `shank_${n}`, `foot_${n}`, v3(0, 0, -1)), at: v3().setFromMatrixPosition(rig.frame(`foot_${n}`, this.m)) }));
    this.root.add(this.stars.group);
  }

  update(dt: number, pose: FoePose): void {
    const t = G.uTime.value + this.clock;
    const want = this.soft.clear();
    this.rate = 7;
    this.dizzy = false;
    this.wish(pose, want, t);
    if (pose.gaze && pose.mode !== 'sleep' && pose.mode !== 'dizzy') {
      const { yaw, pitch } = towards(this.head, pose.gaze);
      want.headY = clamp(yaw, -2.5, 2.5);
      want.headX += clamp(pitch, -0.6, 0.7) * 0.8;
    }
    const w = this.soft.settle(this.rate, dt);
    this.steer(dt);
    this.body(w, t);
    if (w.waddle > 0.5) this.phase += pose.speed * dt * 0.9;
    this.legs(w, t);
    this.wings(dt, w, t);
    this.face(dt, w, pose);
    this.goal.set(0, 0.62, 0).applyMatrix4(this.rig.frame('head', this.m));
    this.stars.update(dt, t, this.dizzy, this.goal);
    this.rig.blow(pose.speed, 0.03);
  }

  /** In a curve she leans into it. */
  private steer(dt: number): void {
    const e = this.root.matrixWorld.elements;
    this.root.updateWorldMatrix(true, false);
    const yaw = Math.atan2(e[8] as number, e[10] as number);
    const turn = dt > 0 ? clamp(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) / dt, -4, 4) : 0;
    this.yaw = yaw;
    this.bank = damp(this.bank, -turn * 0.28, 5, dt);
  }

  private wish(pose: FoePose, w: Wish, t: number): void {
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    const { t: s } = pose;
    switch (pose.mode) {
      case 'wait': {
        // Her head goes to one side, farther than one believes, and back; then she tilts it.
        const round = (s + 1) % 13;
        w.headY = 2.55 * during(round, 1, 4.6, 0.9) - 2.7 * during(round, 5.6, 9.2, 0.9);
        w.headZ = 0.55 * during(round, 10, 12.4, 0.5);
        w.lids = 0.12 + 0.75 * during(round, 4.7, 5.5, 0.3);
        w.puff = 0.6 * during(round, 9.2, 10.4, 0.4);
        w.side = 0.02 * beat(0.9);
        this.rate = 5.5;
        break;
      }
      case 'look':
      case 'search':
        w.headY = pose.look * 1.7;
        w.brows = 0.4;
        w.lean = 0.08;
        this.rate = 8;
        break;
      case 'sleep':
        w.lids = 1;
        w.low = 0.4;
        w.sink = 1;
        w.puff = 0.8 + 0.12 * beat(1.3);
        w.headX = 0.22 + 0.02 * beat(1.3);
        w.side = 0.03 * beat(0.65);
        w.lean = 0.05;
        break;
      case 'notice':
        // She measures how far it is: her head swings from side to side.
        this.rate = 12;
        w.lean = 0.3;
        w.headX = -0.26;
        w.side = 0.13 * beat(5.5);
        w.headZ = 0.16 * beat(5.5, 0.7);
        w.brows = 1;
        w.lids = -0.1;
        w.puff = -0.5;
        break;
      case 'walk':
      case 'fetch':
        w.waddle = 1;
        w.lean = 0.24;
        w.headX = -0.2;
        w.side = 0.07 * Math.sin(this.phase * TAU);
        break;
      case 'chase':
      case 'aim':
        w.fly = 1;
        w.lean = 1.2;
        w.headX = -1.02;
        w.legs = -1;
        w.fan = 0.45;
        w.beat = 1 - smoothstep((s % (BEATS + GLIDE)) / BEATS, 0.86, 1);
        w.lids = 0.12;
        w.brows = -0.3;
        break;
      case 'pounce':
      case 'throw': {
        // Down with narrow wings; just before the end she stands in the air.
        const k = smoothstep(s, 0.05, 0.4);
        this.rate = 11;
        w.fly = 1;
        w.lean = lerp(1.35, -0.22, k);
        w.headX = lerp(-1.1, 0.12, k);
        w.brake = k;
        w.legs = lerp(-1, 1, k);
        w.open = k;
        w.fan = lerp(0.2, 1.1, k);
        w.beat = 0.28 * k;
        w.lids = -0.1;
        w.brows = -0.8;
        w.jaw = 0.3 * k;
        break;
      }
      case 'dizzy':
        this.dizzy = true;
        w.headX = 0.16 * beat(2.8);
        w.headZ = 0.34 * beat(2.8, 1.6);
        w.headY = 0.4 * beat(1.4);
        w.side = 0.08 * beat(2.8, 0.7);
        w.lids = 0.42;
        w.low = 0.2;
        w.jaw = 0.35;
        w.puff = 0.7;
        break;
      case 'caught':
        w.puff = 1;
        w.sink = 0.5;
        w.lids = 0.4;
        w.brows = -1;
        w.headY = 0.5 * beat(0.9);
        break;
    }
  }

  private body(w: Wish, t: number): void {
    const { rig } = this;
    const breath = 0.008 * Math.sin(t * 1.7);
    const fluff = 1 + 0.07 * w.puff + breath;
    // In the air she turns around her middle.
    const rise = 0.28 * w.fly;
    const sway = w.fly * 0.05 * Math.sin(this.phase * TAU + 1.6) * w.beat;
    rig.shift('body', w.side * 0.4, rise - 0.03 * w.sink - sway * 2.2, -0.12 * w.fly * Math.max(0, w.lean));
    rig.turn('body', w.lean * 0.8, 0, -w.side * 0.6 + this.bank * w.fly);
    rig.turn('chest', w.lean * 0.2, 0, 0);
    rig.size('chest', fluff, 1, fluff);
    // Her neck is long, one only does not see it.
    rig.shift('neck', w.side, -0.05 * w.sink + 0.05 * w.brows * (1 - w.fly), 0);
    rig.turn('neck', w.headX * 0.3, 0, 0);
    rig.size('neck', 1 / fluff, 1, 1 / fluff);
    // The turn of the head is around the upright, whatever the body does.
    const q = this.level.setFromEuler(ANGLES.set(w.headX * 0.7 + w.lean + w.headX * 0.3, w.headY, w.headZ + this.bank * 0.3, 'YXZ'));
    stand(rig, 'head', q);
    this.head.setFromMatrixPosition(rig.frame('head', this.m));
  }

  private legs(w: Wish, t: number): void {
    const { rig, goal, bend } = this;
    for (const { limb, at, n, side } of this.feet) {
      const step = Math.sin(this.phase * TAU + (side > 0 ? 0 : Math.PI)) * w.waddle;
      const away = Math.max(w.fly, Math.abs(w.legs));
      // Tucked in behind, or thrown forward with open talons.
      rig.turn(`leg_${n}`, w.legs > 0 ? -1.15 * w.legs - w.lean * 0.6 : -0.75 * w.legs * away, 0, side * 0.12 * Math.max(0, w.legs));
      rig.turn(`shank_${n}`, w.legs > 0 ? -0.35 * w.legs : -0.9 * w.legs, 0, 0);
      rig.turn(`foot_${n}`, w.legs > 0 ? 0.35 * w.legs + 0.08 * Math.sin(t * 9 + side) : -0.5 * w.legs, 0, 0);
      goal.copy(at);
      goal.y += 0.12 * Math.max(0, step);
      goal.z += 0.12 * Math.cos(this.phase * TAU + (side > 0 ? 0 : Math.PI)) * w.waddle;
      limb.reach(goal, bend, 1 - away);
      stand(rig, `foot_${n}`, UPRIGHT, 1 - away);
      const grip = w.open;
      const tucked = Math.max(0, -w.legs);
      rig.turn(`toe_${n}`, -0.7 * grip + 1.1 * tucked, 0, 0);
      rig.turn(`hook_${n}`, 0.85 * grip - 0.9 * tucked, 0, 0);
      rig.size(`leg_${n}`, 1 + 0.4 * grip);
    }
  }

  private wings(dt: number, w: Wish, t: number): void {
    const { rig } = this;
    const out = smoothstep(w.fly, 0.12, 0.7);
    if (w.waddle < 0.5) this.phase += dt * RATE * (0.35 + 0.65 * w.beat);
    const p = this.phase * TAU;
    const down = Math.sin(p);
    // Down quickly with a wide wing, up slowly with a bent one.
    const lift = lerp(0.16 + 0.03 * Math.sin(t * 1.3), 0.14 + 0.62 * down, w.beat) + 0.16 * w.brake;
    const folds = w.beat * Math.max(0, Math.cos(p)) * 0.55 + (1 - out) * 1.2;
    for (const [n, side] of [['l', 1], ['r', -1]] as const) {
      rig.size(`cape_${n}`, out > 0.02 ? 0 : 1);
      rig.size(`wing1_${n}`, out > 0.02 ? lerp(0.45, 1, out) : 0);
      if (out <= 0.02) continue;
      // The wings stay level while the body tips; when she brakes they stand upright.
      const tilt = -w.lean - 1.3 * w.brake - 0.16 * w.beat * Math.cos(p);
      rig.turn(`wing1_${n}`, tilt, side * (0.12 - 0.55 * folds + 0.12 * w.brake), side * lift);
      rig.turn(`wing2_${n}`, 0, side * 0.75 * folds, side * (0.1 - 0.3 * folds + 0.24 * Math.sin(p - 0.7) * w.beat));
      rig.turn(`wing3_${n}`, 0, side * (-0.95 * folds + 0.1 * w.brake), side * (0.14 + 0.34 * Math.sin(p - 1.3) * w.beat - 0.12 * w.brake));
      for (let i = 0; i < QUILLS; i++) {
        const k = i / (QUILLS - 1);
        // The fingers of the wing spread and bend upwards under her weight.
        rig.turn(`p${i}_${n}`, 0, side * (0.75 * folds * k - 0.12 * w.brake * k), side * k * (0.16 - 0.22 * Math.cos(p - 0.5) * w.beat + 0.1 * w.brake + 0.02 * Math.sin(t * 13 + i)));
        rig.turn(`s${i}_${n}`, -0.05 * w.beat * Math.cos(p - 0.5), -side * 0.3 * folds * (1 - k), 0);
      }
    }
    rig.turn('tail', 0.18 * (1 - w.fly) - 0.62 * w.lean * w.fly + 0.5 * w.brake + 0.05 * Math.sin(t * 1.1), 0, 0.3 * this.bank);
    for (let i = 0; i < FAN; i++) {
      const k = (i - (FAN - 1) / 2) / ((FAN - 1) / 2);
      // Around the axis that stands upright on the feathers.
      rig.node(`fan${i}`).quaternion.setFromAxisAngle(SPREAD, k * 0.72 * w.fan);
    }
  }

  private face(dt: number, w: Wish, pose: FoePose): void {
    const { rig } = this;
    rig.turn('jaw', 0.5 * w.jaw);
    for (const [n, side] of [['l', 1], ['r', -1]] as const) {
      rig.shift(`brow_${n}`, 0, 0.022 * w.brows, 0.008);
      rig.turn(`brow_${n}`, 0, 0, -side * 0.4 * Math.min(0, w.brows));
    }
    const free = pose.mode === 'sleep' || pose.mode === 'dizzy';
    this.eyes.update(dt, { lids: Math.max(0, 0.06 + w.lids), low: w.low, place: free ? undefined : pose.gaze, pupil: pose.mode === 'notice' ? 1.12 : 1 });
  }

  dispose(): void {
    this.stars.group.removeFromParent();
    this.rig.dispose();
  }
}

const ANGLES = new THREE.Euler();
const UPRIGHT = new THREE.Quaternion();
/** Upright on the feathers of the tail, which point down and back. */
const SPREAD = v3(0, -0.66, 0.75).normalize();
