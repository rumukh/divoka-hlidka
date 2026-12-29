import * as THREE from 'three';

import type { Assets } from '../assets';
import { during, type FoePose, lerp, smoothstep, v3 } from './foes-kit';
import { Beast, type BeastWish } from './foes-beast';

/**
 * A cat of the town, black with a bell or ginger with white socks. Sleeps rolled up, opens one eye, leaps, misses, and washes a paw as if
 * nothing had happened.
 */

export type CatKind = 'black' | 'ginger';

const WALK = { stride: 1.7, duty: 0.6, lift: 0.17, heel: 0.6, toe: 0.2, peak: 0.45 };
const RUN = { stride: 4.6, duty: 0.24, lift: 0.36, heel: 0.95, toe: 0.35, peak: 0.42 };

const EYES = {
  black: { iris: '#c8d838', wide: 1.1, pupil: 0.62, slit: 0.42, white: '#e8f0a0' },
  ginger: { iris: '#5cb878', wide: 1.1, pupil: 0.62, slit: 0.42, white: '#d8f0c8' },
} as const;

export class Cat extends Beast {
  private readonly mouth = v3();
  private readonly m = new THREE.Matrix4();

  constructor(assets: Assets, shells = 22, kind: CatKind = 'black') {
    super(assets, {
      name: `cat_${kind}`,
      eyes: EYES[kind],
      coat: {
        shells,
        length: 0.085,
        density: 74,
        sleek: 0.5,
        shine: kind === 'black' ? 2.2 : 1.2,
        lie: { tail: [0, 0.05, -1], arm: [0, -1, -0.3], fore: [0, -1, -0.2], paw: [0, -0.3, 0.7], thigh: [0, -0.8, -0.6], shin: [0, -1, -0.2], foot: [0, -1, 0], toes: [0, -0.2, 0.7], neck: [0, -0.9, -0.4], ear: [0, 0.8, -0.2], jaw: [0, -0.3, -0.8] },
      },
      walk: WALK,
      run: RUN,
      pace: [4.2, 7.5],
      lids: [[-1.1, 0.5], [0.95, -0.25]],
      bound: { fold: 0.34, tip: 0.22, high: 0.4 },
      sit: { y: 0.33, z: -0.36, steep: 0.6, feet: 0.36 },
      flat: 0.555,
      head: 1.06,
    });
  }

  protected wish(pose: FoePose, w: BeastWish, t: number): void {
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    w.wag = 0.2;
    w.ears = 0.4;
    this.pupil = 1;
    switch (pose.mode) {
      case 'walk':
      case 'fetch':
        // Paw before paw, the tail like a question mark.
        w.neckX = 0.12 + 0.06 * Math.cos(this.paws.phase * Math.PI * 4);
        w.headX = -0.12 - 0.05 * Math.cos(this.paws.phase * Math.PI * 4);
        w.headY = 0.3 * beat(0.8);
        w.tail = 1.15;
        w.curve = -0.5;
        w.lids = 0.3;
        w.smile = 0.4;
        break;
      case 'look':
      case 'search':
        this.sits(w);
        w.neckY = pose.look * 0.4;
        w.headY = pose.look * 0.6;
        w.ears = 1;
        w.brows = 0.5;
        w.wag = 0.5;
        break;
      case 'notice':
        // One eye, one ear. The rest is still asleep.
        this.asleep(w);
        w.lids = 0.12;
        w.lidR = 0.9;
        w.under = 0.12;
        w.headX = -0.45;
        w.neckX = 0.85;
        w.headZ = 0.12;
        w.ears = 0.9;
        w.flat = 0;
        w.brows = 0.6;
        this.pupil = 1.2;
        break;
      case 'chase':
        w.neckX = 0.15;
        w.headX = -0.2;
        w.flat = 0.5;
        w.angry = 0.5;
        w.tail = 0.25;
        w.wag = 0.1;
        this.pupil = 1.3;
        break;
      case 'aim':
        this.rate = 14;
        w.low = 0.34;
        w.bow = 0.14;
        w.neckX = 0.25;
        w.headX = -0.42;
        w.sway = 0.12 * beat(14);
        w.ears = 1;
        w.angry = 0.5;
        w.tail = 0.1;
        w.wag = 1;
        this.pupil = 1.5;
        break;
      case 'pounce':
      case 'throw': {
        const k = smoothstep(pose.t, 0, 0.12);
        this.rate = 18;
        w.leap = k;
        w.rise = 0.4 * k;
        w.bow = lerp(-0.45, 0.25, smoothstep(pose.t, 0.08, 0.5));
        w.arch = -0.14 * k;
        w.headX = -0.1;
        w.jaw = 0.3;
        w.flat = 0.6;
        w.angry = 0.6;
        w.tail = 0.4;
        w.curve = 0.3;
        this.pupil = 1.6;
        break;
      }
      case 'wait': {
        this.sits(w);
        const { lick, ear } = this.washing(pose.t);
        const lap = Math.sin(t * 7.5);
        w.neckX = 0.1 + 0.16 * lick;
        w.headX = 0.05 + (0.28 - 0.17 * lap) * lick + 0.5 * ear;
        w.headY = -0.24 * lick - 0.2 * ear;
        w.headZ = -0.12 * lick - 0.35 * ear;
        w.jaw = 0.3 * lick;
        w.tongue = lick * (0.7 + 0.7 * Math.max(0, lap));
        w.lids = 0.3 + 0.2 * lick + 0.3 * ear;
        w.smile = 0.6;
        w.flat = 0.5 * ear;
        break;
      }
      case 'sleep':
        this.asleep(w);
        w.lids = 1;
        w.breath = 1;
        w.ears = 0.1;
        w.wag = 0.03;
        break;
      case 'dizzy':
        this.dizzy = true;
        this.sits(w);
        w.neckX = 0.22 * beat(3);
        w.headZ = 0.3 * beat(3, 1.6);
        w.lids = 0.4;
        w.lidR = 0.25;
        w.under = 0.3;
        w.jaw = 0.25;
        w.tongue = 0.9;
        w.angry = -0.7;
        w.flat = 0.5;
        break;
      case 'caught':
        // Offended.
        this.sits(w);
        w.headY = 0.9;
        w.neckY = 0.5;
        w.headX = -0.2;
        w.lids = 0.45;
        w.flat = 0.6;
        w.angry = 0.5;
        w.smile = -0.8;
        w.wag = 0.8;
        break;
    }
  }

  private sits(w: BeastWish): void {
    w.sit = 1;
    w.neckX = -0.05;
    w.headX = 0.12;
    w.side = 0.9;
  }

  private asleep(w: BeastWish): void {
    w.curled = 1;
    w.neckX = 1.08;
    w.headX = -0.46;
    w.headZ = 0.3;
    w.roll = 0.1;
    w.smile = 0.8;
    w.flat = 0.15;
  }

  /** First the paw, then with the paw behind the ear. */
  private washing(s: number): { lick: number; ear: number } {
    const round = (s + 0.2) % 8;
    return { lick: during(round, 0.4, 4.2, 0.4), ear: during(round, 4.3, 6.4, 0.35) };
  }

  protected override busy(pose: FoePose, _w: BeastWish, t: number): void {
    if (pose.mode !== 'wait') return;
    const { lick, ear } = this.washing(pose.t);
    const up = Math.max(lick, ear);
    if (up < 0.01) return;
    const wish = this.paws.wishes[1] as (typeof this.paws.wishes)[number];
    const { m, mouth } = this;
    this.rig.frame('head', m);
    const rub = Math.sin(t * 7.5);
    mouth.set(lerp(-0.02, -0.2, ear), lerp(-0.13, 0.08 + 0.12 * rub, ear), lerp(0.44, 0.2, ear)).applyMatrix4(m);
    // The paws count from their places on the ground.
    mouth.sub(this.places.set(-0.145, 0, 0.54));
    mouth.y -= 0.02 - 0.03 * rub * lick;
    wish.move.lerp(mouth, up);
    wish.heel = lerp(0, 1.9, up);
  }
  private readonly places = v3();
}
