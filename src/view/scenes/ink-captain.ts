import * as THREE from 'three';

import type { Assets } from '../assets';
import { gearMaterial } from '../gear';
import { G } from '../globals';
import { Kanka } from '../kanka';
import { kankaMaterial, Letters } from '../kanka-ink';
import { materialName } from '../surface';

/**
 * Captain Kaňka before anybody has to fight him: he sits by the river and drinks, bobbing up and down like the glass
 * bird that some people have on their desks, and later he jumps in. His gestures are those of kanka.ts.
 */

const { damp, lerp } = THREE.MathUtils;

/** How large he is, in units of the world for one of the model. */
export const LARGE = 3.2;
/** From the place on which he sits to the point around which he is built, in units of the model. */
const SEAT = { up: 1.28, back: 0.32 } as const;

const CHANNELS = ['lean', 'turn', 'tilt', 'headX', 'headY', 'headZ', 'aX', 'aY', 'aZ', 'bX', 'bY', 'bZ', 'legs', 'lids', 'brows', 'anger', 'dive'] as const;
type Pose = Record<(typeof CHANNELS)[number], number>;
const blank = (): Pose => Object.fromEntries(CHANNELS.map((c) => [c, 0])) as Pose;

export class Captain {
  /** Stands on the place where he sits, or in the middle of the ball when he flies. */
  readonly root = new THREE.Group();
  /** The letters that pop out of him. They live in the space of the world. */
  readonly letters = new Letters();
  /** 0 = upright, 1 = his nose is in the river. */
  dip = 0;
  /** 0 = he sits, 1 = he is in the air. */
  free = 0;
  private readonly holder = new THREE.Group();
  private readonly model: THREE.Object3D;
  private readonly parts = new Map<string, { node: THREE.Object3D; at: THREE.Vector3 }>();
  private readonly kanka: Kanka;
  private readonly now = blank();
  private readonly want = blank();
  private readonly m = { mode: 'wait' as 'wait' | 'charge', t: 0, recoil: 0, laugh: 0, dizzy: 0, spent: 0, soon: Infinity, words: 1 as const };
  private hop = 0;
  private readonly mouth = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(assets: Assets) {
    this.model = assets.clone('kanka');
    this.model.position.set(0, 0, 0);
    this.model.traverse((node) => {
      if (node !== this.model && node.name.startsWith('kanka_')) this.parts.set(node.name.slice(6), { node, at: node.position.clone() });
      if (!(node instanceof THREE.Mesh)) return;
      const name = materialName(node.material);
      node.material = kankaMaterial(name) ?? gearMaterial(name, 'boss');
      node.frustumCulled = false;
    });
    this.kanka = new Kanka(this.parts);
    this.holder.add(this.model);
    this.root.add(this.holder);
    this.root.visible = false;
  }

  /** A line of the story: when it is his, his mouth moves. */
  hear(line: string): void {
    this.kanka.hear(line);
  }

  /** He hiccups: the ball jumps, and a few of the letters that he has drunk get away. */
  hik(count = 7): void {
    this.hop = 1;
    this.kanka.jolt(1.1);
    this.spill(count);
  }

  private spill(count: number): void {
    const nose = this.parts.get('mouth')?.node ?? this.model;
    nose.getWorldPosition(this.mouth);
    this.up.set(0, 0.6, 1).applyQuaternion(this.root.quaternion).multiplyScalar(7);
    this.letters.burst({ position: this.mouth, count, velocity: this.up, spread: 7, size: 1.9, life: 3.4, rise: 6, radius: 1.2 }, G.uTime.value);
  }

  private set(name: string, x: number, y: number, z: number, up = 0): void {
    const part = this.parts.get(name);
    if (!part) return;
    part.node.rotation.set(x, y, z);
    part.node.position.set(part.at.x, part.at.y + up, part.at.z);
  }

  /** `ball`: he has rolled up and turns head over heels. `look`: where he turns his head, 1 = towards the hero. */
  update(dt: number, ball: boolean, look = 0): void {
    const { now, want, m, model, kanka, holder, dip, free } = this;
    const t = G.uTime.value;
    this.letters.update(t);
    if (!this.root.visible) return;
    m.mode = ball ? 'charge' : 'wait';
    for (const c of CHANNELS) want[c] = 0;
    kanka.pose(want, m, t);
    if (!ball) {
      // While he drinks he sees nothing else.
      const up = 1 - dip;
      want.headX = lerp(0.42 + 0.05 * Math.sin(t * 15), want.headX, up);
      want.headY = want.headY * up + 0.85 * look * up;
      want.turn += 0.25 * look * up;
      want.lids = lerp(0.75, want.lids, up);
      want.aX = lerp(0.9, want.aX, up);
      want.bX = lerp(0.9, want.bX, up);
      // His boots dangle, and go up when he goes down.
      want.legs = lerp(-1.15 + 0.22 * Math.sin(t * 3.3), 0.5, Math.max(dip, free));
    }
    for (const c of CHANNELS) now[c] = damp(now[c], want[c], ball ? 11 : 7, dt);
    this.hop = Math.max(0, this.hop - dt / 0.45);
    const lean = now.lean + kanka.roll;
    const swing = Math.sin(t * 1.9);
    // Around the middle of the ball when he turns over, or else around his seat.
    const middle = -0.27 * Math.max(now.dive, free);
    model.rotation.set(lean, now.turn, now.tilt, 'YXZ');
    model.scale.setScalar(LARGE);
    model.position.set(0, -middle * Math.cos(lean) * LARGE, -middle * Math.sin(lean) * LARGE);
    this.set('head', now.headX, now.headY, now.headZ + swing * 0.03);
    this.set('belly', swing * 0.05, Math.sin(t * 1.4) * 0.07, 0);
    this.set('arm_a', now.aX, now.aY, now.aZ);
    this.set('arm_b', now.bX, now.bY, now.bZ);
    this.set('legs', now.legs, 0, Math.sin(t * 1.7) * 0.04);
    this.set('lids', now.lids + (Math.sin(t * 0.9) > 0.985 ? 0.9 : 0), 0, 0);
    this.set('brow_l', 0, 0, -now.anger * 0.35, now.brows * 0.09);
    this.set('brow_r', 0, 0, now.anger * 0.35, now.brows * 0.09);
    this.set('tash', 0, 0, Math.sin(t * 9) * 0.03);
    this.set('helmet', 0, 0, 0, 0.25 * Math.sin(Math.PI * this.hop));
    kanka.move(dt, m, model, () => false);
    if (kanka.hiccup) {
      kanka.hiccup = false;
      if (dip < 0.3) this.spill(4);
    }
    // The seat is the pivot: he tips over it, down to the river and back.
    const a = 1.62 * dip;
    const [y, z] = [SEAT.up * (1 - free) * LARGE, -SEAT.back * (1 - free) * LARGE];
    holder.rotation.x = a;
    holder.position.set(0, y * Math.cos(a) - z * Math.sin(a) + 1.1 * Math.sin(Math.PI * this.hop), y * Math.sin(a) + z * Math.cos(a));
  }

  dispose(): void {
    this.kanka.dispose();
    this.letters.dispose();
  }
}
