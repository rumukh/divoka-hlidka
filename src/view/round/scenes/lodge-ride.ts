import * as THREE from 'three';

import type { Round } from '../../../round/round';
import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { Burt } from '../burt';
import type { FoePose } from '../foes-kit';
import { Nimrod } from '../nimrod';
import type { ChaserMaker } from '../people';
import type { PieceMaker } from '../pieces';
import type { RideBody } from '../scenery';
import { tone } from '../shapes';
import { box, BRASS, CREAM, curved, DARK, each, GREEN, IRON, made, nth, OAK, RED, runner, TAU } from './lodge-kit';
import type { LodgeSite } from './lodge-site';

/** Buřt changes sides: he fetches her, carries her through half of the house, and in the end he pulls the sack with the letters. */

const { clamp, damp } = THREE.MathUtils;

/** The sack of the children's letters, lying on its side, its mouth to +Z. */
export function sack(size: number): THREE.Group {
  const root = made((bench) => {
    const cloth = bench('cloth');
    const jute = [tone('#b98a54'), tone('#a67844'), tone('#c99c64')] as const;
    cloth.lathe([0, 1.5, -2.2], [0, 0.12, 1], curved([[0, 0.001], [0.12, 0.9], [0.7, 1.5], [1.8, 1.72], [3, 1.45], [3.8, 0.9], [4.2, 0.62], [4.6, 0.95], [4.9, 1.1]]), 22, (t) => nth(jute, Math.floor(t * 7)), (t, a) => 1 + 0.06 * Math.sin(a * 5 + t * 6) + 0.03 * Math.sin(a * 11));
    cloth.tube(each(15).map((i): Point => [Math.cos((i / 14) * TAU) * 0.72, 2.02 + Math.sin((i / 14) * TAU) * 0.72, 2]), 0.13, 6, RED[1] as Tone, { closed: true });
    // A star of the Christ Child on it.
    const gold = bench('gold');
    for (const i of each(5)) {
      const a = (i / 5) * TAU + Math.PI / 2;
      gold.crystal([-1.66, 1.6, -0.6], [-0.1, Math.sin(a), Math.cos(a)], 0.85, 0.2, 4, BRASS[1] as Tone, BRASS[3] as Tone);
    }
    // Letters look out of it, and some have fallen out.
    for (const i of each(9)) {
      const [x, y, z, turn] = [0.7 * Math.sin(i * 2.4), 2.05 + 0.5 * Math.cos(i * 2.4), 2.3 + 0.3 * (i % 3), i * 0.7] as const;
      const [dx, dy] = [Math.cos(turn) * 0.42, Math.sin(turn) * 0.42];
      cloth.beam([x - dx, y - dy, z], [x + dx, y + dy, z + 0.3], 0.6, 0.05, nth([CREAM[1], tone('#e8d0c0'), tone('#d8e4f0')] as Tone[], i), 0.01);
      bench('skin').ball(x, y, z + 0.19, [0.1, 0.1, 0.04], RED[1] as Tone, 7, 5);
    }
  });
  root.scale.setScalar(size);
  return root;
}

/** The dachshund with somebody on his back. It looks to -Z. */
export class Steed implements RideBody {
  readonly root = new THREE.Group();
  readonly seat = 0.74;
  readonly leaps = true;
  /** What he pulls behind him, once he has found it. */
  readonly load = sack(0.54);
  private readonly body: Burt;
  private readonly pose: FoePose = { mode: 'fetch', t: 0, speed: 0, look: 0 };
  private swing = 0;

  constructor(assets: Assets, shells: number) {
    this.body = new Burt(assets, shells);
    this.body.root.rotation.y = Math.PI;
    this.load.position.set(0, 0, 3.4);
    this.load.visible = false;
    this.root.add(this.body.root, this.load);
  }

  /** `speed` is a share of her own. */
  update(dt: number, { speed, steer, air }: { speed: number; steer: number; air: boolean }): void {
    const { pose, load } = this;
    pose.mode = 'fetch';
    pose.t += dt;
    pose.speed = air ? 9.5 : speed * 11.5;
    this.body.update(dt, pose);
    // The sack swings out in the bends, and hops over every board.
    this.swing = damp(this.swing, -steer * 0.5, 4, dt);
    load.rotation.set(-0.04 + 0.05 * Math.sin(pose.t * 17), this.swing, 0.06 * Math.sin(pose.t * 9));
    load.position.set(Math.sin(this.swing) * 3.4, 0.12 * Math.abs(Math.sin(pose.t * 11)), Math.cos(this.swing) * 3.4);
  }

  /** He stands or sits somewhere, for a picture without her. */
  rest(dt: number, mode: FoePose['mode'], speed = 0, gaze?: THREE.Vector3): void {
    const { pose } = this;
    if (pose.mode !== mode) pose.t = 0;
    pose.mode = mode;
    pose.t += dt;
    pose.speed = speed;
    if (gaze) pose.gaze = gaze;
    else delete pose.gaze;
    this.body.update(dt, pose);
  }
}

/** Between the letter and the ride he comes running to her: `from` is where he sits, `to` where she gets on. */
export function fetches(site: LodgeSite, steed: Steed, stop: number, [s0, x0]: readonly [number, number], leave: number, to: number, end: number): void {
  site.loose(steed.root, [s0, x0, 0], leave - 60, end);
  const at = { s: s0, x: x0, face: 0 };
  let runs = false;
  site.tick(leave - 60, to + 4, (_now, dt, round: Round) => {
    const { body } = round;
    const people = site.people();
    if (!runs) {
      steed.root.visible = false;
      people?.move(stop, s0, x0);
      if (body.s < leave) return;
      // From here on this is him, and nobody sits there any more.
      runs = true;
      Object.assign(at, { s: s0, x: x0, face: 0 });
    }
    people?.move(stop, body.s - 200, 0);
    if (round.riding) return;
    // Beside her first, then below her.
    const near = clamp((body.s - (to - 7)) / 6, 0, 1);
    const [goalS, goalX] = [body.s - 1.6 * (1 - near) + 0.4 * near, body.x + 2.1 * (1 - near)];
    const [ds, dx] = [goalS - at.s, goalX - at.x];
    const far = Math.hypot(ds, dx);
    const step = Math.min(far, Math.max(far * 6, 6) * dt, (17 + 14 * near) * dt);
    if (far > 1e-3) {
      at.s += (ds / far) * step;
      at.x += (dx / far) * step;
    }
    const speed = step / Math.max(dt, 1e-3);
    if (speed > 1) at.face += Math.atan2(Math.sin(Math.atan2(dx, ds) - at.face), Math.cos(Math.atan2(dx, ds) - at.face)) * (1 - Math.exp(-dt * 10));
    site.set(steed.root, at.s, at.x, round.land.ground(at.s));
    steed.root.rotateY(-at.face);
    steed.root.visible = true;
    steed.rest(dt, speed > 1.5 ? 'fetch' : 'throw', speed);
  });
}

/** Nimrod in his socks, far behind. */
export const pursuer: ChaserMaker = (assets) => {
  const body = new Nimrod(assets);
  const pose: FoePose = { mode: 'chase', t: 0, speed: 0, look: 0 };
  const gaze = new THREE.Vector3();
  return {
    root: body.root,
    climbs: false,
    update(dt, { speed, hero }) {
      pose.t += dt;
      pose.speed = speed;
      body.root.updateMatrixWorld(true);
      pose.gaze = body.root.worldToLocal(gaze.copy(hero).setY(hero.y + 0.6));
      body.update(dt, pose);
    },
    dispose: () => body.dispose(),
  };
};

// --------------------------------------------------------------------------------- what he jumps over

/** A carpet, rolled up and left across the way. */
export const rolledrug: PieceMaker = (solid) => {
  const { halfX: w } = solid;
  const r = (solid.top - solid.bottom) / 2;
  return made((bench) => {
    const m = bench(`cloth|${runner('#1f5a44', 9)}`);
    const count = 26;
    const at = (x: number, i: number): number => {
      const a = (i / count) * TAU;
      return m.vertex(x, -r + Math.sin(a) * r, Math.cos(a) * r * 1.1, 0, Math.sin(a), Math.cos(a), x + w, (i / count) * TAU * r, new THREE.Color(1, 1, 1));
    };
    for (const i of each(count)) {
      const [a, b, c, d] = [at(-w, i), at(w, i), at(w, i + 1), at(-w, i + 1)];
      m.triangle(a, b, c);
      m.triangle(a, c, d);
    }
    const cloth = bench('cloth');
    for (const s of [-1, 1]) {
      cloth.lathe([s * w, -r, 0], [s, 0, 0], [[0, r], [0.01, 0.001]], count, GREEN[2] as Tone);
      cloth.tube(each(40).map((i): Point => {
        const a = (i / 39) * TAU * 3;
        const q = r * (0.12 + 0.84 * (i / 39));
        return [s * (w + 0.04), -r + Math.sin(a) * q, Math.cos(a) * q * 1.08];
      }), 0.05, 4, BRASS[1] as Tone);
    }
    for (const x of [-w * 0.55, w * 0.55]) cloth.tube(each(17).map((i): Point => [x, -r + Math.sin((i / 16) * TAU) * (r + 0.04), Math.cos((i / 16) * TAU) * (r * 1.1 + 0.04)]), 0.1, 6, BRASS[1] as Tone, { closed: true });
  });
};

/** A small table with a vase on it that has been trembling for years. */
export const vasetable: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const out = Math.sign(solid.x);
  return made((bench) => {
    const wood = bench('wood');
    box(wood, 0, -0.34, 0, 0, w * 2, d * 2, DARK[3] as Tone, 0.14);
    box(wood, 0, -1, -0.32, 0, w * 2 - 0.5, d * 2 - 0.4, DARK[1] as Tone, 0.08, 2);
    box(bench('gold'), 0, -0.52, -0.4, d - 0.17, w * 2 - 0.7, 0.06, BRASS[1] as Tone, 0.02);
    for (const x of [-1, 1]) for (const z of [-1, 1]) wood.tube([[x * (w - 0.4), -0.8, z * (d - 0.4)], [x * (w - 0.1), -tall * 0.45, z * (d - 0.25)], [x * (w - 0.5), -tall * 0.8, z * (d - 0.5)], [x * (w - 0.2), -tall, z * (d - 0.25)]], (t) => 0.24 - 0.1 * t, 8, DARK[1] as Tone);
    const x = out * (w - 1.1);
    bench('skin').lathe([x, 0, 0], [0, 1, 0], curved([[0, 0.45], [0.12, 0.5], [0.9, 0.95], [1.7, 0.8], [2.2, 0.36], [2.6, 0.4], [2.8, 0.56], [2.74, 0.4]]), 20, (t) => (t > 0.3 && t < 0.62 ? tone('#3f6fb0') : (CREAM[1] as Tone)));
    // Dry flowers and a feather.
    for (const i of each(7)) {
      const a = i * 2.4;
      const top: Point = [x + Math.cos(a) * 0.8, 4.4 + 0.4 * (i % 3), Math.sin(a) * 0.7];
      bench('cloth').tube([[x, 2.6, 0], [x + Math.cos(a) * 0.3, 3.6, Math.sin(a) * 0.3], top], 0.04, 4, OAK[0] as Tone);
      bench('cloth').ball(...top, [0.28, 0.22, 0.28], nth([RED[3], BRASS[3], CREAM[1]] as Tone[], i), 8, 6);
    }
    bench('metal').lathe([-x * 0.5, 0, 0.3], [0, 1, 0], [[0, 0.5], [0.06, 0.48], [0.14, 0.12], [0.5, 0.1]], 12, IRON[3] as Tone);
  });
};
