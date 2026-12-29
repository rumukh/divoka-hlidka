import * as THREE from 'three';

import type { Assets } from '../assets';
import { G } from '../globals';
import { clamp, type Coat, damp, Eyes, type FoeBody, type FoePose, lerp, Paws, Pull, Rig, Soft, Spring, Stars, type Step, TAU, towards, v3 } from './foes-kit';
import type { EyeLook } from './foes-looks';

/**
 * What the marten and the cats have in common: a long soft back, paws that stay where they stand, ears, whiskers and a tail that tells
 * everything. What they do with it is in marten.ts and cat.ts.
 */

const CHANNELS = [
  'low', 'bow', 'arch', 'sway', 'roll', 'rise', 'neckX', 'neckY', 'headX', 'headY', 'headZ', 'ears', 'flat', 'tail', 'curve', 'wag', 'side',
  'jaw', 'tongue', 'smile', 'brows', 'angry', 'lids', 'lidR', 'under', 'sit', 'beg', 'curled', 'leap', 'breath',
] as const;
export type BeastWish = Record<(typeof CHANNELS)[number], number>;

export interface BeastLook {
  name: string;
  eyes: EyeLook;
  coat: Coat;
  walk: Step;
  run: Step;
  /** Up to the first speed it walks, from the second on it gallops. */
  pace: readonly [number, number];
  /** Turns of the lids: upper one open and shut, lower one open and shut. */
  lids: readonly [readonly [number, number], readonly [number, number]];
  /** How much the back bends in a gallop, how much the body tips, and how high it flies. */
  bound: { fold: number; tip: number; high: number };
  /** Where the hips are when it sits, how steep its back is, and how far the hind feet come forward. */
  sit: { y: number; z: number; steep: number; feet: number };
  /** How low the belly is on the ground. */
  flat: number;
  head: number;
}

const FRONT = [0, 1] as const;
const HIND = [2, 3] as const;

export abstract class Beast implements FoeBody {
  readonly root: THREE.Group;
  protected readonly rig: Rig;
  protected readonly paws: Paws;
  protected readonly soft = new Soft(CHANNELS);
  protected readonly pull = new Pull();
  protected readonly clock = Math.random() * 9;
  /** Where the head is just now. */
  protected readonly head = v3();
  protected rate = 9;
  protected dizzy = false;
  private readonly eyes: Eyes;
  private readonly stars: Stars;
  private readonly ears = [new Spring(150, 10), new Spring(150, 10)] as const;
  private readonly lag = [new Spring(70, 8), new Spring(56, 7), new Spring(46, 6), new Spring(38, 5.5), new Spring(32, 5)] as const;
  private readonly at = v3();
  private readonly frame = new THREE.Matrix4();
  private height = 1;
  private fall = 0;

  protected constructor(
    assets: Assets,
    private readonly look: BeastLook,
  ) {
    this.rig = new Rig(assets, 'beasts', look.name, { reach: 3.2, height: 1.4, eyes: look.eyes, coat: look.coat });
    this.root = this.rig.root;
    const front = v3(0, 0.1, -1);
    const hind = v3(0, 0, 1);
    this.paws = new Paws(
      this.rig,
      [
        { bones: ['arm_l', 'fore_l', 'paw_l'], bend: front, walk: 0.25, run: 0.5, ball: 0.09 },
        { bones: ['arm_r', 'fore_r', 'paw_r'], bend: front, walk: 0.75, run: 0.57, ball: 0.09 },
        { bones: ['thigh_l', 'shin_l', 'foot_l', 'toes_l'], bend: hind, walk: 0, run: 0 },
        { bones: ['thigh_r', 'shin_r', 'foot_r', 'toes_r'], bend: hind, walk: 0.5, run: 0.05 },
      ],
      look.walk,
      look.run,
      look.pace,
    );
    this.eyes = new Eyes(this.rig, look.lids[0], look.lids[1]);
    this.stars = new Stars(0.44, 5, 0.8);
    this.root.add(this.stars.group);
  }

  /** The pose it wants to be in. */
  protected abstract wish(pose: FoePose, w: BeastWish, t: number): void;
  /** Paws that do something else than stand and go; called when the body is in its place. */
  protected busy?(pose: FoePose, w: BeastWish, t: number): void;

  update(dt: number, pose: FoePose): void {
    const t = G.uTime.value + this.clock;
    const { rig, soft, paws, pull } = this;
    pull.update(this.root, pose.speed, dt);
    paws.rest();
    paws.advance(dt, pose.speed, pull.turn);
    this.rate = 9;
    this.dizzy = false;
    const want = soft.clear();
    this.wish(pose, want, t);
    if (pose.gaze && pose.mode !== 'sleep' && pose.mode !== 'walk' && pose.mode !== 'dizzy') this.watch(pose.gaze, want);
    const w = soft.settle(this.rate, dt);
    this.back(w, t);
    this.legs(w);
    this.busy?.(pose, w, t);
    paws.place();
    this.face(dt, w, pose);
    this.loose(dt, w, pose, t);
    rig.blow(pose.speed, 0.04);
  }

  /** Turns the head to a place, and the neck a little, too. */
  private watch(place: THREE.Vector3, w: BeastWish): void {
    const { yaw, pitch } = towards(this.head, place);
    w.neckY = clamp(yaw, -1.2, 1.2) * 0.4;
    w.headY = clamp(yaw, -1.4, 1.4) * 0.5;
    w.headX += clamp(pitch, -0.7, 0.6) * 0.7;
  }

  private back(w: BeastWish, t: number): void {
    const { rig, paws, look, at } = this;
    const { run } = paws;
    const rests = Math.max(w.sit, w.curled);
    const goes = (1 - rests) * (1 - w.leap);
    const p = paws.phase * TAU;
    // The hind legs land at 0, the front legs at half of it: between them it flies, stretched, and after them folded.
    const fold = run * goes * look.bound.fold * Math.cos(p - 5.5) + w.arch;
    const tip = -run * goes * look.bound.tip * Math.cos(p - 1.57);
    const high = run * goes * look.bound.high * (0.5 + 0.5 * Math.cos(p - 2.36));
    const stalk = (1 - run) * goes * Math.sin(p) * 0.07;
    const breath = Math.sin(t * (1.6 + 1.6 * w.breath)) * (0.012 + 0.02 * w.breath);
    const c = w.curled;
    rig.turn('body', tip + w.bow - look.sit.steep * w.sit - 0.62 * w.beg, w.sway * 0.5, stalk * 0.5 + w.roll);
    rig.shift('body', 0, high + w.rise - w.low - look.flat * c + (1 - run) * goes * 0.014 * Math.cos(2 * p), 0);
    rig.turn('loin', -fold * 0.75 - 0.1 * w.sit, -w.sway * 0.8 - stalk - 0.62 * c, 0);
    rig.turn('hips', -fold - 0.2 * w.sit, -w.sway - stalk * 1.2 - 0.85 * c, -stalk * 1.4);
    rig.turn('ribs', fold * 0.6 + breath, w.sway * 0.7 + stalk + 0.55 * c, 0);
    rig.turn('chest', fold * 0.7 - breath + 0.1 * w.sit, w.sway + stalk + 0.75 * c, stalk * 1.2);
    if (w.sit > 0.01) rig.hold('body', 'hips', at.set(0, look.sit.y, look.sit.z), w.sit);
    rig.turn('neck', w.neckX - fold * 0.5 - tip * 0.6, w.neckY + 0.7 * c, 0);
    rig.turn('head', w.headX - fold * 0.4 - tip * 0.5, w.headY + 0.35 * c, w.headZ);
    rig.size('head', look.head);
  }

  private legs(w: BeastWish): void {
    const { rig, paws } = this;
    const hang = Math.max(w.curled, w.beg);
    for (const i of FRONT) {
      const wish = paws.wishes[i] as (typeof paws.wishes)[number];
      const side = i ? -1 : 1;
      const n = i ? 'r' : 'l';
      wish.share = 1 - hang;
      // Lying, the elbows go back and the paws forward under the chin.
      rig.turn(`arm_${n}`, -0.75 * w.beg + 1.42 * w.curled, 0, side * 0.1 * hang);
      rig.turn(`fore_${n}`, -0.9 * w.beg - 2.95 * w.curled, 0, 0);
      rig.turn(`paw_${n}`, 1.5 * w.beg + 1.53 * w.curled, 0, 0);
      wish.move.set(-side * 0.03 * w.sit, 0.62 * w.leap, -0.1 * w.sit + 0.52 * w.leap + 0.22 * w.bow);
      wish.heel = -0.9 * w.leap;
    }
    for (const i of HIND) {
      const wish = paws.wishes[i] as (typeof paws.wishes)[number];
      const side = i === 3 ? -1 : 1;
      const n = i === 3 ? 'r' : 'l';
      wish.share = 1 - w.curled;
      rig.turn(`thigh_${n}`, -1.08 * w.curled, 0, 0);
      rig.turn(`shin_${n}`, 1.78 * w.curled, 0, 0);
      rig.turn(`foot_${n}`, -1.85 * w.curled, 0, 0);
      wish.move.set(side * 0.09 * w.sit, 0.3 * w.leap, this.look.sit.feet * w.sit - 0.62 * w.leap);
      // Sitting, the whole foot lies on the ground.
      wish.heel = -0.95 * w.sit + 1.1 * w.leap;
    }
  }

  private face(dt: number, w: BeastWish, pose: FoePose): void {
    const { rig } = this;
    rig.turn('jaw', w.jaw * 0.85);
    rig.size('tongue', 1, 1, 0.4 + w.tongue);
    rig.turn('tongue', 0.5 * w.tongue);
    for (const [n, side] of [['l', 1], ['r', -1]] as const) {
      rig.shift(`brow_${n}`, -side * 0.01 * w.angry, 0.022 * w.brows - 0.016 * w.angry, 0.006);
      rig.turn(`brow_${n}`, 0, 0, side * 0.45 * w.angry);
      rig.shift(`lip_${n}`, side * 0.01 * w.smile, 0.024 * w.smile, -0.01 * w.smile);
    }
    const asleep = pose.mode === 'sleep' || pose.mode === 'dizzy';
    this.eyes.update(dt, { lids: Math.max(0, 0.05 + w.lids), right: Math.max(0, 0.05 + w.lids + w.lidR), low: w.under, place: asleep ? undefined : pose.gaze, yaw: w.headY * 0.4, pupil: this.pupil });
    this.head.setFromMatrixPosition(rig.frame('head', this.frame));
  }
  /** Size of the pupils, 1 = as usual. */
  protected pupil = 1;

  private loose(dt: number, w: BeastWish, pose: FoePose, t: number): void {
    const { rig, pull, head, at } = this;
    const rise = dt > 0 ? clamp((head.y - this.height) / dt, -4, 4) : 0;
    this.height = head.y;
    this.fall = damp(this.fall, rise, 20, dt);
    const wind = clamp(pose.speed * 0.045, 0, 0.55);
    this.ears.forEach((ear, i) => {
      const side = i ? -1 : 1;
      const n = i ? 'r' : 'l';
      const twitch = Math.sin(t * 0.9 + i * 2.1) > 0.985 ? 0.5 : 0;
      const back = ear.to(0.2 * w.ears - 0.85 * w.flat - wind * 0.7 - this.fall * 0.06 - twitch, dt);
      rig.turn(`ear_${n}`, back, side * (0.25 * w.ears - 0.5 * w.flat), -side * (0.45 * w.flat + 0.1 * wind));
      rig.turn(`eartip_${n}`, back * 0.35, 0, 0);
    });
    // Every piece of the tail does later what the one before it has done.
    const beat = paws(this.paws.phase, this.paws.run);
    // Sitting, the tail lies behind on the ground, however steep the back is.
    const steep = rig.node('body').rotation.x + rig.node('loin').rotation.x + rig.node('hips').rotation.x;
    const lies = [-steep - 0.42, 0.26, 0.14, 0.05, 0];
    // Rolled up, it goes down to the ground first and then around everything.
    const round = [-0.8, 0.16, 0.17, -0.32, -0.23];
    this.lag.forEach((spring, i) => {
      const side = Math.sin(t * lerp(1.7, 5.2, clamp(w.wag, 0, 1)) - i * 0.62) * (0.07 + 0.26 * w.wag) - pull.turn * 0.05 + w.side * 0.42 - 0.62 * w.curled;
      const up = w.tail * (i === 0 ? 0.95 : 0.12) + w.curve * (0.12 + 0.16 * i) - this.fall * 0.05 + beat * (0.16 + 0.03 * i) + (lies[i] as number) * w.sit + (round[i] as number) * w.curled;
      rig.turn(`tail${i + 1}`, spring.to(up, dt), side, 0);
    });
    at.set(0, 0.34, 0.1).applyMatrix4(rig.frame('head', this.frame));
    this.stars.update(dt, t, this.dizzy, at);
  }

  dispose(): void {
    this.stars.group.removeFromParent();
    this.rig.dispose();
  }
}

/** The tail goes up when the behind goes down. */
const paws = (phase: number, run: number): number => run * Math.cos(phase * TAU - 0.4);
