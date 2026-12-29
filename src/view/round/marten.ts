import type { Assets } from '../assets';
import { during, type FoePose, lerp, smoothstep } from './foes-kit';
import { Beast, type BeastWish } from './foes-beast';

/**
 * Kuna, the pine marten: long, quick, and nobody hears her. She bounds along branches and up trunks (whoever moves her turns her root the
 * way the branch leads), crouches, leaps with open claws, and stands up like a little bear when she does not know what to do.
 */

const WALK = { stride: 1.75, duty: 0.56, lift: 0.17, heel: 0.55, toe: 0.2, peak: 0.45 };
const RUN = { stride: 4.6, duty: 0.24, lift: 0.34, heel: 0.95, toe: 0.35, peak: 0.42 };

export class Marten extends Beast {
  constructor(assets: Assets, shells = 22) {
    super(assets, {
      name: 'marten',
      eyes: { iris: '#f0a020', wide: 0.98, pupil: 0.56, white: '#fff2d8' },
      coat: {
        shells,
        length: 0.13,
        density: 58,
        sleek: 0.5,
        shine: 1.35,
        lie: { tail: [0, 0.05, -1.25], arm: [0, -1, -0.4], fore: [0, -1, -0.3], paw: [0, -0.3, 0.7], thigh: [0, -0.8, -0.7], shin: [0, -1, -0.3], foot: [0, -1, 0], toes: [0, -0.2, 0.7], neck: [0, -0.8, -0.6], ear: [0, 0.8, -0.3], jaw: [0, -0.2, -0.9] },
      },
      walk: WALK,
      run: RUN,
      pace: [4.5, 8],
      lids: [[-1.05, 0.5], [0.9, -0.25]],
      bound: { fold: 0.42, tip: 0.24, high: 0.42 },
      sit: { y: 0.35, z: -0.62, steep: 0.55, feet: 0.62 },
      flat: 0.45,
      head: 1.14,
    });
  }

  protected wish(pose: FoePose, w: BeastWish, t: number): void {
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    w.wag = 0.25;
    w.ears = 0.4;
    w.tail = 0.05;
    this.pupil = 1;
    switch (pose.mode) {
      case 'walk':
      case 'fetch':
      case 'search':
        // She slinks: low, with her nose in front.
        w.low = 0.1;
        w.neckX = 0.42 + 0.05 * beat(2.1);
        w.headX = -0.36;
        w.headY = (pose.mode === 'search' ? 0.7 : 0.35) * beat(1.3);
        w.neckY = 0.25 * beat(1.3, -0.4);
        w.angry = 0.45;
        w.lids = 0.16;
        w.tail = 0.1;
        w.curve = 0.2;
        break;
      case 'look':
        w.neckX = -0.3;
        w.headX = 0.12;
        w.neckY = pose.look * 0.4;
        w.headY = pose.look * 0.55;
        w.headZ = -0.15 * pose.look;
        w.ears = 1;
        w.brows = 0.6;
        w.tail = 0.3;
        w.curve = 0.5;
        break;
      case 'notice':
        // One heartbeat long she is a statue.
        this.rate = 16;
        w.low = 0.2;
        w.neckX = 0.35;
        w.headX = -0.38;
        w.ears = 1.2;
        w.angry = 0.9;
        w.lids = 0.08;
        w.under = 0.2;
        w.wag = 0.05;
        w.tail = 0.25;
        w.curve = 0.5 + 0.12 * beat(14);
        this.pupil = 1.25;
        break;
      case 'chase':
        w.neckX = 0.2;
        w.headX = -0.24;
        w.flat = 0.45;
        w.angry = 0.8;
        w.lids = 0.12;
        w.under = 0.2;
        w.jaw = 0.22 + 0.12 * beat(11);
        w.tongue = 0.2;
        w.tail = 0.12;
        w.wag = 0.12;
        break;
      case 'aim':
        // Ready to jump, and the behind cannot wait.
        this.rate = 14;
        w.low = 0.3;
        w.bow = 0.16;
        w.arch = 0.12;
        w.neckX = 0.1;
        w.headX = -0.3;
        w.sway = 0.1 * beat(15);
        w.ears = 1;
        w.angry = 1;
        w.lids = 0.15;
        w.under = 0.25;
        w.tail = 0.5;
        w.curve = 0.5;
        w.wag = 0.8;
        this.pupil = 1.35;
        break;
      case 'pounce':
      case 'throw': {
        const k = smoothstep(pose.t, 0, 0.12);
        this.rate = 18;
        w.leap = k;
        w.rise = 0.34 * k;
        w.bow = lerp(-0.4, 0.22, smoothstep(pose.t, 0.08, 0.5));
        w.arch = -0.16 * k;
        w.neckX = -0.1;
        w.headX = -0.12;
        w.jaw = 0.6 * k;
        w.tongue = 0.2;
        w.flat = 0.7;
        w.angry = 1;
        w.tail = 0.15;
        w.lids = 0;
        break;
      }
      case 'wait': {
        // She sits up and looks who is there; then she washes her face.
        const round = (pose.t + 0.4) % 9;
        const wash = during(round, 5.2, 8.4, 0.4);
        w.sit = 1;
        w.beg = 1 - 0.25 * wash;
        w.neckX = 0.3 + 0.35 * wash;
        w.headX = 0.42 + 0.22 * wash * (1 + beat(8));
        w.headY = 0.75 * Math.sin(t * 0.8) ** 3 * (1 - wash);
        w.headZ = 0.14 * beat(1.1) + 0.25 * wash * beat(4);
        w.ears = 0.8;
        w.brows = 0.7;
        w.smile = 0.7;
        w.lids = 0.05 + 0.6 * wash;
        w.side = 0.35;
        w.tail = 0;
        w.wag = 0.3;
        break;
      }
      case 'sleep':
        w.curled = 1;
        w.lids = 1;
        w.breath = 1;
        w.neckX = 0.84;
        w.headX = -0.32;
        w.headZ = 0.25;
        w.roll = 0.1;
        w.flat = 0.25;
        w.wag = 0.04;
        w.smile = 0.6;
        w.tail = 0;
        break;
      case 'dizzy':
        this.dizzy = true;
        w.sit = 1;
        w.neckX = 0.25 * beat(3);
        w.headZ = 0.32 * beat(3, 1.6);
        w.lids = 0.4;
        w.under = 0.3;
        w.jaw = 0.3;
        w.tongue = 0.9;
        w.brows = 0.8;
        w.angry = -0.8;
        w.flat = 0.4;
        w.sway = 0.1 * beat(3, 0.6);
        w.tail = 0;
        break;
      case 'caught':
        w.low = 0.24;
        w.arch = 0.2;
        w.headX = 0.1;
        w.headY = 0.4 * beat(1.2);
        w.flat = 1;
        w.angry = -0.9;
        w.brows = 0.5;
        w.lids = 0.1;
        w.tail = -0.35;
        break;
    }
  }

  /** The forepaws rub her cheeks. */
  protected override busy(pose: FoePose, w: BeastWish, t: number): void {
    if (pose.mode !== 'wait') return;
    const wash = during((pose.t + 0.4) % 9, 5.2, 8.4, 0.4);
    if (wash < 0.01) return;
    for (const [n, side] of [['l', 1], ['r', -1]] as const) {
      const rub = 0.22 * Math.sin(t * 8 + (side > 0 ? 0 : 0.5));
      this.rig.turn(`arm_${n}`, -0.75 * w.beg - (0.75 - rub) * wash, 0, -side * 0.12 * wash);
      this.rig.turn(`fore_${n}`, -0.9 * w.beg - 1.1 * wash - rub * wash, 0, 0);
    }
  }
}
