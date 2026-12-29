import * as THREE from 'three';

import { smooth } from '../../../core/noise';
import { Random } from '../../../core/rng';
import type { FoeBody, FoePose } from '../foes-kit';
import { Nimrod } from '../nimrod';
import { Powder, type Puffs } from '../powder';
import { Pytlik } from '../pytlik';
import type { RoundContext } from '../scenery';
import { lerp, mottled, part, tone, turned } from '../shapes';
import { snowshoes } from '../winter-props';
import { SnowWave } from './cable-wave';

/**
 * The avalanche of round 8: a rolling wall of snow as wide as the slope. In the middle it comes behind her, beside the way it is ahead, so that one
 * sees it all the time. Two hunters ride on it. At the cliff it falls over the edge below her, and then it is quiet.
 */

const { damp } = THREE.MathUtils;
/** Lumps in the front. */
const LUMPS = 90;
/** So far it always stays behind her: the camera is between them. */
const NEAR = 14;

/** From the middle (0) to the end (1): behind her across the whole way, then ahead along its edge, then far to the side. */
const aside = (at: number): number => {
  const t = Math.abs(at);
  return Math.sign(at) * (t < 0.4 ? 35 * t : t < 0.8 ? 14 + 30 * (t - 0.4) : 26 + 140 * (t - 0.8));
};

interface Lump {
  /** Where in the front it is, -1 to 1. */
  at: number;
  /** How far behind the front, and its size. */
  back: number;
  size: number;
  phase: number;
  spin: number;
}

export interface Slope {
  /** Where it breaks loose, and the edge over which it falls. */
  from: number;
  edge: number;
  /** World height of the valley below the edge. */
  below: number;
  height(s: number, x: number): number;
}

export class Avalanche {
  readonly group = new THREE.Group();
  /** Trembling of the ground, 0 to 1. */
  shake = 0;
  private readonly wave = new SnowWave(110, 11);
  private readonly lumps: THREE.InstancedMesh;
  private readonly all: Lump[];
  private readonly clouds: { powder: Powder; at: number; back: number }[] = [];
  /** What falls over the edge: at the left, in the middle, at the right. */
  private readonly curtains: { powder: Powder; x: number; t: number }[] = [];
  private readonly rising: Powder;
  private readonly men: { body: FoeBody; pose: FoePose; x: number }[] = [];
  /** How far down the front has come, how fast it is, and how far its wings are ahead. */
  private front = 0;
  private speed = 0;
  private wings = 0;
  /** Seconds since it broke loose and since it has reached the edge; -1 = not yet. */
  private runs = -1;
  private falls = -1;
  private turn = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();

  constructor(
    private readonly c: RoundContext,
    private readonly puffs: Puffs,
    private readonly slope: Slope,
  ) {
    const random = new Random('avalanche');
    this.all = Array.from({ length: LUMPS }, (_, i): Lump => {
      return { at: lerp(-1, 1, (i + random.range(0.1, 0.9)) / LUMPS), back: random.range(-4, 2), size: random.range(0.35, 1.5), phase: random.range(0, 6.28), spin: random.range(0.6, 1.5) };
    });
    const white = tone('#ffffff');
    const ball = part(turned([0, 0, 0], [[-1, 0.02], [-0.8, 0.62], [-0.3, 0.98], [0.25, 0.94], [0.75, 0.62], [1, 0.02]], (_i, _a, p, out) => mottled(out, white, p, 0.07, 1.6), { sides: 9, wobble: 0.5, seed: 4 }), 'snow');
    this.lumps = new THREE.InstancedMesh(ball.geometry, ball.material, LUMPS);
    this.lumps.frustumCulled = false;
    this.lumps.userData.own = true;
    this.group.add(this.wave.mesh, this.lumps);
    // Powder: a low roll at its foot, and high clouds above it.
    for (let i = 0; i < 13; i++) {
      const x = lerp(-1, 1, i / 12);
      const r = 4.6 + 1.6 * Math.abs(Math.sin(i * 2.3));
      this.cloud(new Powder({ count: 16, box: [4.6, r * 0.5, 2.6], size: r * 0.5, mode: 'cloud', speed: 15, color: '#b9c9e8' }), x, -1);
      if (i % 2 === 0) this.cloud(new Powder({ count: 26, box: [7, r * 3, 5], size: r * 1.05, mode: 'cloud', speed: 9, color: '#c3d1ec' }), x, 8);
    }
    const { edge, below } = slope;
    const deep = this.c.land.ground(edge) - below;
    for (const x of [-21, 0, 21]) {
      const powder = new Powder({ count: x ? 90 : 120, box: [x ? 9 : 14, deep + 4, 3.4], size: 2.9, mode: 'fall', speed: 20, color: '#e6eefc' });
      powder.power = 0;
      this.curtains.push({ powder, x, t: -1 });
      this.group.add(powder.mesh);
    }
    this.rising = new Powder({ count: 60, box: [30, 11, 9], size: 6, mode: 'cloud', speed: 9, color: '#f4f8ff' });
    this.rising.power = 0;
    this.group.add(this.rising.mesh);
    for (const [body, x] of [[new Nimrod(c.assets), -24], [new Pytlik(c.assets, 12), 24]] as const) {
      this.men.push({ body, pose: { mode: 'wait', t: 0, speed: 0, look: 0 }, x });
      snowshoes(body.root);
      this.group.add(body.root);
      if (c.quality.shadows) c.shadow.add(body.root);
    }
    this.group.visible = false;
  }

  private cloud(powder: Powder, at: number, back: number): void {
    this.clouds.push({ powder, at, back });
    powder.power = 0;
    this.group.add(powder.mesh);
  }

  /** It begins. */
  loosen(s: number, gap: number): void {
    this.runs = 0;
    this.falls = -1;
    this.front = s - gap;
    this.speed = 9;
    this.wings = 0;
    this.rising.power = 0;
    for (const one of this.curtains) {
      one.t = -1;
      one.powder.power = 0;
    }
  }

  /** How far the front is ahead of its middle at a distance from it. */
  private lead(x: number): number {
    return this.wings * smooth(14, 26, Math.abs(x)) + 1.6 * Math.sin(x * 0.5 + this.runs * 1.3);
  }

  /** `gap`: how far it is behind her as long as it chases her. */
  update(dt: number, s: number, gap: number | null): void {
    const { slope, runs } = this;
    this.shake = 0;
    this.group.visible = s > slope.from - 60 && s < slope.edge + 230;
    if (!this.group.visible) {
      if (s < slope.from) this.runs = this.falls = -1;
      return;
    }
    this.ride(dt, s);
    if (runs < 0) {
      this.lumps.visible = this.wave.mesh.visible = false;
      return;
    }
    this.runs += dt;
    const before = this.front;
    if (gap !== null) this.front = damp(this.front, s - Math.max(NEAR, gap), 5, dt);
    else this.front += this.speed * dt;
    if (gap !== null) {
      this.speed = Math.max(9, (this.front - before) / Math.max(dt, 1e-3));
      this.wings = damp(this.wings, s - this.front + 25, 0.9, dt);
    }
    const { edge } = slope;
    if (this.front > edge - 3 && this.falls < 0) {
      this.falls = 0;
      this.c.sound('snowball_crash');
      this.c.sound('avalanche_far');
    }
    if (this.falls >= 0) this.falls += dt;
    this.front = Math.min(this.front, edge - 2);
    this.roll(dt, s);
    this.pour(dt);
    const near = Math.exp(-Math.max(0, s - this.front - 6) * 0.05);
    this.shake = this.falls < 0 ? 0.16 + 0.42 * near : 0.7 * Math.exp(-this.falls * 0.8);
  }

  private roll(dt: number, runner: number): void {
    const { lumps, m, q, e, v, w, c: { land: { path } }, slope } = this;
    // At the edge it thins out: everything has gone over.
    const left = this.falls < 0 ? smooth(0, 1.4, this.runs) : 1 - smooth(1, 4.5, this.falls);
    this.turn += (dt * Math.max(4, this.speed)) / 1.4;
    lumps.visible = this.wave.mesh.visible = left > 0.02;
    // What reaches the edge falls down at once.
    const stays = (s: number): number => left * smooth(1, 9, slope.edge - s);
    this.wave.update(this.turn * 1.4, (at, out) => {
      const x = aside(at);
      const s = Math.min(slope.edge - 1.5, this.front + this.lead(x) - 2);
      path.point(s, x, 0, out);
      out.y = slope.height(s, x) - 0.7;
      return stays(s) * (1 - smooth(0.9, 1, Math.abs(at)));
    });
    this.all.forEach(({ at, back, size, phase, spin }, i) => {
      const x = aside(at);
      const s = Math.min(slope.edge - 0.5, this.front + this.lead(x) - back);
      path.point(s, x, 0, v);
      const hop = Math.abs(Math.sin(this.turn * 0.55 * spin + phase));
      v.y = slope.height(s, x) + size * 0.5 + hop * (1 + size * 0.8);
      e.set(-this.turn * spin, phase, 0, 'YXZ');
      e.y = -path.heading(s) + 0.4 * Math.sin(phase);
      q.setFromEuler(e);
      lumps.setMatrixAt(i, m.compose(v, q, w.setScalar(size * stays(s))));
    });
    lumps.instanceMatrix.needsUpdate = true;
    for (const { powder, at, back } of this.clouds) {
      // Beside the way the front looks inwards: there "behind" is farther away from the way.
      const wing = smooth(14, 18, Math.abs(aside(at))) * (1 - smooth(25, 32, Math.abs(aside(at))));
      const x = aside(at) + Math.sign(at) * back * wing;
      const s = Math.min(slope.edge - 1, this.front + this.lead(aside(at)) - back * (1 - wing));
      path.point(s, x, 0, v);
      powder.mesh.position.set(v.x, slope.height(s, x) - 0.5, v.z);
      powder.mesh.rotation.y = -path.heading(s) - Math.sign(x) * 0.5 * smooth(6, 20, Math.abs(x));
      // Nothing dense beside the camera.
      powder.power = (0.2 * left + 0.8 * stays(s)) * lerp(0.2, 0.95, smooth(5, 20, Math.abs(s - runner + 9)));
    }
  }

  /** Over the edge, down like a waterfall, and up again as a cloud. */
  private pour(dt: number): void {
    const { curtains, rising, falls, slope, v, c: { land: { path } } } = this;
    const heading = path.heading(slope.edge);
    for (const one of curtains) {
      const { powder, x } = one;
      if (one.t < 0 && this.front + this.lead(x) < slope.edge - 4) continue;
      one.t = Math.max(0, one.t) + dt;
      powder.power = smooth(0, 0.5, one.t) * (1 - smooth(2.6, 6, falls));
      path.point(slope.edge + 2.6, x, 0, v);
      powder.mesh.position.set(v.x, slope.below - 2, v.z);
      powder.mesh.rotation.y = -heading;
    }
    rising.power = falls < 0 ? 0 : 0.9 * smooth(0.7, 2, falls) * (1 - smooth(4, 10, falls));
    if (falls < 0) return;
    path.point(slope.edge + 2.6, 0, 0, v);
    rising.mesh.position.set(v.x, slope.below - 3, v.z);
    rising.mesh.rotation.y = -heading;
    rising.resize(30, 9 + 9 * smooth(0, 5, falls), 8 + 6 * smooth(0, 5, falls), 6 + 2.5 * smooth(0, 4, falls));
    if (falls < 1.6 && Math.floor(falls * 5) !== Math.floor((falls - dt) * 5)) {
      path.point(slope.edge + 5, (Math.floor(falls * 5) % 5) * 7 - 14, 0, v);
      this.puffs.burst({ position: v.setY(slope.below + 1), count: 16, size: 4.4, radius: 4, spread: 9, up: 9, life: 2.6, gravity: 5 });
    }
  }

  /** The hunters: first they sit in the snow and rest, then the snow goes for a ride with them. In the end only their upper halves look out. */
  private ride(dt: number, s: number): void {
    const { c: { land: { path } }, slope, runs, falls } = this;
    this.men.forEach(({ body, pose, x }, i) => {
      pose.t += dt;
      const { root } = body;
      let mode: FoePose['mode'] = 'wait';
      if (runs < 0) {
        const at = slope.from + 3 + i * 3;
        const beside = 9.6 + i * 1.2;
        path.point(at, beside, 0, root.position);
        root.position.y = slope.height(at, beside);
        root.rotation.set(0, -path.heading(at) + (i ? 0.9 : -0.5) - Math.PI / 2, 0);
      } else if (falls < 1.2) {
        mode = runs < 0.5 ? 'notice' : i ? 'dizzy' : 'chase';
        // From where they sat the snow takes them to its wings.
        const k = smooth(0.3, 2.6, runs);
        const across = lerp(9.6 + i * 1.2, x, k);
        const at = Math.min(slope.edge - 1, lerp(slope.from + 3 + i * 3, this.front + this.lead(x) + 1.5, k));
        path.point(at, across, 0, root.position);
        root.position.y = slope.height(at, across) + 4.4 * k ** 3 + 0.9 * k * Math.sin(runs * 6 + i * 2) + (falls > 0 ? 7 * falls - 16 * falls * falls : 0);
        root.rotation.set(-0.3 + 0.3 * Math.sin(runs * 5 + i), -path.heading(at) + Math.PI + 0.7 * Math.sin(runs * 2.1 + i * 3), 0.25 * Math.sin(runs * 4 + i), 'YXZ');
      } else {
        // Down in the valley, up to their belts in snow.
        mode = 'dizzy';
        const at = slope.edge + 96 + i * 4;
        const beside = -9.5 - i * 2.4;
        path.point(at, beside, 0, root.position);
        root.position.y = slope.height(at, beside) - 1.5;
        root.rotation.set(0, -path.heading(at) + 0.5 - i * 0.5, i ? 0.16 : -0.12);
      }
      root.visible = Math.abs(s - slope.edge) < 420;
      if (pose.mode !== mode) Object.assign(pose, { mode, t: 0 });
      pose.speed = mode === 'chase' ? 8 : 0;
      pose.look = 0.5 * Math.sin(pose.t * 1.4 + i);
      body.update(dt, pose);
    });
  }

  dispose(): void {
    this.wave.dispose();
    this.lumps.geometry.dispose();
    this.lumps.dispose();
    for (const { powder } of this.clouds) powder.dispose();
    for (const { powder } of this.curtains) powder.dispose();
    this.rising.dispose();
    for (const { body } of this.men) body.dispose();
  }
}
