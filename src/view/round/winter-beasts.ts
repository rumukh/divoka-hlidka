import * as THREE from 'three';

import { Random } from '../../core/rng';
import { board, bough, join, lerp, mottled, part, skin, tone, turned, type Vec } from './shapes';

/**
 * Small extras of the winter wood: deer at the feeder, hares, bullfinches on the branches. They know only a few things: to eat, to look up, to
 * run or fly away. Model space: +Z is where they look.
 */

const { damp, clamp } = THREE.MathUtils;

/** An egg along Z, thicker or thinner at its ends. */
const egg = (at: Vec, half: number, wide: number, high: number, color: THREE.Color, o: { front?: number; back?: number; belly?: THREE.Color; seed?: number } = {}): THREE.BufferGeometry => {
  const { front = 0.8, back = 0.8, belly, seed = 0 } = o;
  const g = turned([0, 0, 0], [[-half, 0.02], [-half * 0.86, back * 0.62], [-half * 0.45, back + (1 - back) * 0.6], [0, 1], [half * 0.5, front + (1 - front) * 0.6], [half * 0.88, front * 0.6], [half, 0.02]], (_i, a, p, out) => {
    mottled(out, color, p, 0.1, 2, seed);
    // Turned later: the side of the belly is at a = half a circle further.
    if (belly && Math.sin(a) < -0.45) out.lerp(belly, 0.8);
  }, { sides: 14, wideX: wide, wideZ: high });
  return g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).translate(...at);
};

// ------------------------------------------------------------------------------------------ deer

export type DeerMode = 'eat' | 'look' | 'run';

/** A roe deer in its grey winter coat, about 3.3 tall. */
export class Deer {
  readonly root = new THREE.Group();
  mode: DeerMode = 'eat';
  private readonly neck = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly ears: THREE.Object3D[] = [];
  private phase: number;
  private down = 1;

  constructor(seed: number, size = 1) {
    const random = new Random(`deer${seed}`);
    this.phase = random.range(0, 9);
    const fur = tone('#8f7b69');
    const dark = tone('#6a5748');
    const pale = tone('#d9c8b2');
    const white = tone('#fff8ec');
    const { root, body, neck } = this;
    root.add(body);
    body.position.y = 1.95;
    const torso = [egg([0, 0.1, -0.05], 1.15, 0.46, 0.55, fur, { front: 0.82, back: 0.95, belly: pale }), egg([0, 0.2, -0.78], 0.55, 0.46, 0.52, fur, { back: 0.8 })];
    // The white patch at its back is called a mirror.
    torso.push(egg([0, 0.24, -1.16], 0.2, 0.3, 0.34, white));
    body.add(part(join(torso), 'skin'));
    neck.position.set(0, 0.35, 0.85);
    const head = [
      bough([[0, -0.25, -0.15], [0, 0.35, 0.22], [0, 0.95, 0.42]], (t) => lerp(0.34, 0.2, t), (t, _a, p, out) => mottled(out, fur, p, 0.1, 2).lerp(white, t > 0.42 && t < 0.62 && p.z > 0.3 ? 0.6 : 0), { sides: 10, rows: 9, rough: 0 }),
      egg([0, 1.12, 0.62], 0.42, 0.22, 0.24, fur, { front: 0.55, belly: pale }),
      egg([0, 1.05, 0.98], 0.13, 0.1, 0.1, tone('#2a2224')),
    ];
    neck.add(part(join(head), 'skin'));
    const eyes = [-1, 1].map((side) => turned([side * 0.19, 1.2, 0.68], [[-0.07, 0.01], [0, 0.07], [0.07, 0.01]], (_i, _a, _p, out) => out.copy(tone('#1c1416')), { sides: 8 }));
    neck.add(part(join(eyes), 'claw'));
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.16, 1.28, 0.42);
      ear.add(part(egg([side * 0.1, 0.22, 0], 0.09, 0.13, 0.28, tone('#7d6a5a'), { belly: pale }), 'skin'));
      ear.rotation.z = -side * 0.55;
      this.ears.push(ear);
      neck.add(ear);
    }
    body.add(neck);
    for (const [x, z] of [[-0.26, 0.72], [0.26, 0.72], [-0.28, -0.86], [0.28, -0.86]] as const) {
      const leg = new THREE.Group();
      leg.position.set(x, 0, z);
      const bend = z > 0 ? 0.06 : -0.16;
      leg.add(part(bough([[0, 0.1, 0], [0, -0.75, bend * 1.4], [0, -1.35, bend * -0.4], [0, -1.92, 0.04]], (t) => lerp(z > 0 ? 0.17 : 0.24, 0.065, Math.min(1, t * 1.5)), (t, _a, p, out) => mottled(out, t > 0.93 ? tone('#2a2224') : dark, p, 0.1, 2), { sides: 7, rows: 10, rough: 0 }), 'skin'));
      this.legs.push(leg);
      body.add(leg);
    }
    root.scale.setScalar(size);
  }

  update(dt: number): void {
    this.phase += dt;
    const { mode, phase, neck, body, legs, ears } = this;
    const run = mode === 'run';
    this.down = damp(this.down, mode === 'eat' ? 1 : 0, 4, dt);
    const chew = Math.sin(phase * 7) * 0.04 * this.down;
    neck.rotation.x = this.down * (0.75 + 0.18 * Math.sin(phase * 0.7)) + chew + (run ? 0.25 + 0.12 * Math.sin(phase * 13) : 0);
    neck.rotation.y = (1 - this.down) * 0.5 * Math.sin(phase * 0.9);
    ears.forEach((ear, i) => (ear.rotation.x = 0.18 * Math.sin(phase * 2.3 + i * 2) + (Math.sin(phase * 0.9 + i) > 0.93 ? 0.5 * Math.sin(phase * 30) : 0)));
    const beat = phase * 13;
    body.position.y = 1.95 + (run ? 0.5 * Math.abs(Math.sin(beat / 2)) : 0.02 * Math.sin(phase * 1.6));
    body.rotation.x = run ? 0.16 * Math.sin(beat) : 0;
    legs.forEach((leg, i) => (leg.rotation.x = run ? (i < 2 ? 0.95 : -0.95) * Math.sin(beat + (i % 2) * 0.5) - 0.1 : damp(leg.rotation.x, 0, 8, dt)));
  }
}

// ------------------------------------------------------------------------------------------ hares

/** A mountain hare, about 1.2 long. `white` 0 to 1: how far it has changed its coat. */
export class Hare {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly hind = new THREE.Group();
  private readonly ears = new THREE.Group();
  private t: number;
  /** It hops with this speed; 0 = it sits. */
  speed = 0;

  constructor(seed: number, white = 1) {
    const random = new Random(`hare${seed}`);
    this.t = random.range(0, 5);
    const coat = tone('#8a745c').clone().lerp(tone('#f6f8ff'), white);
    const pale = tone('#ffffff');
    const { root, body, hind, ears } = this;
    root.add(body);
    body.position.y = 0.42;
    body.add(part(join([egg([0, 0.02, -0.05], 0.55, 0.27, 0.3, coat, { front: 0.68, back: 1, belly: pale }), egg([0, 0.3, 0.5], 0.27, 0.18, 0.19, coat, { front: 0.6 }), egg([0, 0.08, -0.6], 0.13, 0.12, 0.12, pale), egg([0, 0.27, 0.76], 0.05, 0.05, 0.04, tone('#5a3a3a'))]), 'skin'));
    body.add(part(join([-1, 1].map((side) => turned([side * 0.15, 0.36, 0.58], [[-0.045, 0.01], [0, 0.045], [0.045, 0.01]], (_i, _a, _p, out) => out.copy(tone('#1c1416')), { sides: 7 }))), 'claw'));
    ears.position.set(0, 0.44, 0.42);
    ears.add(part(join([-1, 1].map((side) => bough([[side * 0.07, 0, 0], [side * 0.11, 0.28, -0.08], [side * 0.14, 0.56, -0.2]], (t) => 0.075 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) + 0.012, (t, _a, _p, out) => out.copy(t > 0.84 ? tone('#2a2224') : coat), { sides: 7, rows: 8, rough: 0 }))), 'skin'));
    body.add(ears);
    hind.position.set(0, -0.1, -0.3);
    hind.add(part(join([-1, 1].flatMap((side) => [egg([side * 0.24, 0, -0.02], 0.26, 0.13, 0.22, coat), egg([side * 0.25, -0.26, 0.18], 0.3, 0.08, 0.07, pale)])), 'skin'));
    body.add(hind, part(join([-1, 1].map((side) => bough([[side * 0.13, 0, 0.35], [side * 0.14, -0.22, 0.42], [side * 0.14, -0.38, 0.46]], () => 0.065, (_t, _a, _p, out) => out.copy(pale), { sides: 6, rows: 4, rough: 0 }))), 'skin'));
  }

  update(dt: number): void {
    this.t += dt;
    const { t, body, hind, ears, speed } = this;
    const k = clamp(speed / 6, 0, 1);
    const hop = (t * 2.6) % 1;
    const air = Math.sin(hop * Math.PI) * k;
    body.position.y = 0.42 + 0.75 * air;
    body.rotation.x = k * lerp(-0.5, 0.45, hop);
    hind.rotation.x = k * lerp(1.1, -0.7, hop);
    ears.rotation.x = -0.35 * air + (k < 0.1 ? 0.1 * Math.sin(t * 1.7) + (Math.sin(t * 1.1) > 0.94 ? 0.25 * Math.sin(t * 26) : 0) : 0);
  }
}

// ------------------------------------------------------------------------------------------ birds

/** A bullfinch: a red breast, a black cap. It flies off when somebody comes near. */
class Bird {
  readonly root = new THREE.Group();
  private readonly wings: THREE.Group[] = [];
  private readonly home = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private t = -1;
  private readonly lag: number;

  constructor(at: THREE.Vector3, turn: number, seed: number) {
    this.home.copy(at);
    this.lag = seed * 1.7;
    const red = tone('#e65a2e');
    const grey = tone('#8a95aa');
    const black = tone('#23222c');
    const { root } = this;
    root.add(part(join([egg([0, 0.24, 0], 0.27, 0.19, 0.2, grey, { front: 0.9, back: 0.5, belly: red }), egg([0, 0.24, 0.1], 0.18, 0.18, 0.18, red), egg([0, 0.43, 0.14], 0.14, 0.13, 0.13, black), turned([0, 0.42, 0.28], [[-0.05, 0.01], [0, 0.045], [0.06, 0.01]], (_i, _a, _p, out) => out.copy(black), { sides: 6 }), board([0, 0.2, -0.36], [0.12, 0.03, 0.3], black, { tilt: 0.3, bevel: 0.01 })]), 'skin'));
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.15, 0.32, 0.02);
      wing.add(part(skin(3, 5, (i, k, out) => out.set(side * (k / 5) * 0.5, 0.01 * i, 0.13 - i * 0.15 * (1 - (k / 5) * 0.5)), (_i, k, _p, out) => out.copy(k > 2 ? black : grey), true), 'cloth'));
      this.wings.push(wing);
      root.add(wing);
    }
    root.position.copy(at);
    root.rotation.y = turn;
  }

  update(dt: number, now: number, hero: THREE.Vector3): boolean {
    const { root, home, way, wings } = this;
    const near = root.position.distanceTo(hero);
    let start = false;
    if (this.t < 0 && near < 7.5) {
      this.t = 0;
      start = true;
      way.subVectors(home, hero).setY(0).normalize();
      root.rotation.y = Math.atan2(way.x, way.z);
    }
    if (this.t < 0) {
      root.position.y = home.y + 0.05 * Math.max(0, Math.sin(now * 5 + this.lag)) ** 6;
      wings.forEach((wing, i) => (wing.rotation.z = (i ? -1 : 1) * 1.25));
      root.visible = near < 70;
      return false;
    }
    this.t += dt;
    const { t } = this;
    root.position.copy(home).addScaledVector(way, 9 * t).setY(home.y + 4.6 * t - 0.5 * t * t + 0.25 * Math.sin(t * 9));
    wings.forEach((wing, i) => (wing.rotation.z = (i ? -1 : 1) * 0.95 * Math.sin(t * 34)));
    root.visible = t < 4;
    if (t > 6 && near > 60) this.t = -1;
    return start;
  }
}

/** All birds of a round. */
export class Birds {
  readonly group = new THREE.Group();
  private readonly all: Bird[] = [];

  add(at: THREE.Vector3, turn: number): void {
    const bird = new Bird(at, turn, this.all.length);
    this.all.push(bird);
    this.group.add(bird.root);
  }

  /** Returns how many have just been startled. */
  update(dt: number, now: number, hero: THREE.Vector3): number {
    return this.all.reduce((n, bird) => n + (bird.update(dt, now, hero) ? 1 : 0), 0);
  }
}
