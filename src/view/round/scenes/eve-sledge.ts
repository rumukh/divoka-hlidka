import * as THREE from 'three';

import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { Burt } from '../burt';
import type { FoePose } from '../foes-kit';
import { group, type PieceMaker } from '../pieces';
import { Powder } from '../powder';
import type { RideBody } from '../scenery';
import { tone } from '../shapes';
import { SNOWY } from '../winter-trees';
import { snowBlock, strung } from './eve-kit';
import { Bulbs } from './eve-lights';
import { type Bench, box, BRASS, curved, each, IRON, made, mix, nth, OAK, PINE, RED, TAU } from './lodge-kit';
import { sledgeModel } from './snow-ride';

/** The beginning: Buřt in front of a sledge, like a reindeer that is much too long, and what stands on the hill. */

const { clamp, damp } = THREE.MathUtils;

/** The sledge with her on it; he runs in front, with bells on his harness. It looks to -Z. */
export class DogSleigh implements RideBody {
  readonly root = new THREE.Group();
  readonly seat = 0.66;
  readonly leaps = true;
  private readonly dog: Burt;
  private readonly front = new THREE.Group();
  private readonly pose: FoePose = { mode: 'fetch', t: 0, speed: 0, look: 0 };
  private readonly spray: Powder[];
  private swing = 0;

  constructor(assets: Assets, shells: number) {
    this.dog = new Burt(assets, shells);
    this.dog.root.rotation.y = Math.PI;
    this.front.position.z = -4.6;
    this.front.add(
      this.dog.root,
      made((bench) => {
        // Reins from the horns of the sledge to his collar, a red blanket with golden bells on his back.
        const m = bench('cloth');
        for (const s of [-1, 1]) m.tube([[s * 0.5, 1.2, 3.2], [s * 0.46, 0.86, 1.6], [s * 0.36, 0.86, 0.2], [s * 0.24, 0.98, -0.62]], 0.045, 5, RED[0] as Tone);
        for (const i of each(7)) bench('gold').ball(Math.sin(((i - 3) / 3) * 1.3) * 0.42, 0.62 + Math.cos(((i - 3) / 3) * 1.3) * 0.36, 0.3, 0.075, BRASS[3] as Tone, 8, 6);
        m.tube(each(13).map((i): Point => [Math.sin(((i - 6) / 6) * 1.6) * 0.42, 0.6 + Math.cos(((i - 6) / 6) * 1.6) * 0.36, 0.3]), 0.07, 6, RED[1] as Tone);
      }),
    );
    // A lantern on the horn of the sledge, and presents behind her.
    const load = made((bench) => {
      const metal = bench('metal');
      metal.tube([[0.5, 1.4, -1.3], [0.52, 2.2, -1.4], [0.5, 2.4, -1.7]], 0.04, 5, IRON[3] as Tone);
      metal.lathe([0.5, 2.26, -1.72], [0, -1, 0], [[0, 0.04], [0.04, 0.2], [0.09, 0.2], [0.4, 0.19], [0.44, 0.001]], 6, IRON[3] as Tone);
      bench('glow').lathe([0.5, 2.14, -1.72], [0, -1, 0], [[0, 0.13], [0.28, 0.13]], 6, tone('#c8842c'));
      for (const [x, y, z, w, color, band] of [[-0.24, 0.7, 1.1, 0.5, '#2f62b4', '#f6f0e0'], [0.26, 0.7, 1.12, 0.42, '#c8323a', '#f4d070'], [0, 1.18, 1.1, 0.4, '#2f8a5a', '#e8443c']] as const) {
        box(bench('cloth'), x, y, y + w * 0.9, z, w, w, tone(color), 0.05);
        box(bench('cloth'), x, y, y + w * 0.92, z, 0.1, w + 0.03, tone(band), 0.01);
        box(bench('cloth'), x, y, y + w * 0.92, z, w + 0.03, 0.1, tone(band), 0.01);
      }
    });
    const light = new Bulbs([{ at: new THREE.Vector3(0.5, 2, -1.72), color: '#ffb347', size: 1.6 }]);
    this.spray = [-1, 1].map((side) => {
      const powder = new Powder({ count: 26, box: [0.35, 1.1, 1.7], size: 0.42, mode: 'cloud', speed: 26 });
      powder.mesh.position.set(side * 0.75, -0.1, 1.9);
      return powder;
    });
    this.root.add(sledgeModel(), load, light.mesh, this.front, ...this.spray.map(({ mesh }) => mesh));
  }

  update(dt: number, { speed, steer, air }: { speed: number; steer: number; air: boolean }): void {
    const { pose, front } = this;
    pose.t += dt;
    pose.speed = air ? 9.5 : speed * 11.5;
    this.dog.update(dt, pose);
    // He turns first, and the sledge follows him.
    this.swing = damp(this.swing, steer * 0.34, 7, dt);
    front.rotation.y = -this.swing;
    front.position.set(this.swing * 2.4, 0, -4.6);
    this.spray.forEach((powder, i) => {
      const outer = (i ? 1 : -1) * steer;
      powder.power = damp(powder.power, air ? 0 : clamp(speed * 0.5 + 0.7 * Math.max(0, -outer), 0, 1), air ? 14 : 7, dt);
    });
  }
}

// ----------------------------------------------------------------------------------------- the hill

const SCARVES = ['#d8323a', '#2f7ac0', '#3f9a5a', '#e8a02e'] as const;

/** A snowman; each has another hat. `tall` with the hat. */
export function snowmanAt(bench: Bench, tall: number, kind: number): void {
  const k = tall / 4;
  const m = bench('snowcap');
  const white = tone('#f2f6ff');
  for (const [y, r] of [[1, 1.24], [2.35, 0.88], [3.35, 0.6]] as const) m.ball(0, y * k, 0, [r * k, r * k * 0.94, r * k], white, 20, 14);
  const skin = bench('skin');
  for (const s of [-1, 1]) skin.ball(s * 0.2 * k, 3.48 * k, 0.53 * k, 0.075 * k, tone('#1c1a22'), 8, 6);
  skin.lathe([0, 3.32 * k, 0.55 * k], [0.1, -0.06, 1], [[0, 0.12 * k], [0.5 * k, 0.06 * k], [0.66 * k, 0.001]], 8, tone('#f07a22'));
  for (const i of each(5)) skin.ball((i - 2) * 0.13 * k, (3.12 + 0.05 * Math.abs(i - 2)) * k, 0.55 * k, 0.045 * k, tone('#1c1a22'), 6, 4);
  for (const i of each(3)) skin.ball(0, (2.62 - i * 0.36) * k, (0.86 - 0.05 * Math.abs(i - 1)) * k, 0.085 * k, tone('#26222c'), 8, 6);
  const scarf = tone(nth(SCARVES, kind));
  bench('cloth').tube(each(17).map((i): Point => [Math.cos((i / 16) * TAU) * 0.6 * k, 2.98 * k, Math.sin((i / 16) * TAU) * 0.6 * k]), 0.14 * k, 7, scarf, { closed: true });
  bench('cloth').beam([0.3 * k, 2.95 * k, 0.62 * k], [0.46 * k, 2 * k, 0.86 * k], 0.3 * k, 0.1 * k, scarf, 0.03);
  for (const s of [-1, 1]) {
    const [hand, elbow]: [Point, Point] = [[s * 1.9 * k, (kind % 2 ? 3.3 : 2.3) * k, 0.3 * k], [s * 1.3 * k, 2.5 * k, 0.1 * k]];
    bench('bark').tube([[s * 0.7 * k, 2.4 * k, 0], elbow, hand], (t) => (0.08 - 0.03 * t) * k, 6, OAK[2] as Tone);
    for (const t of [-1, 0, 1]) bench('bark').tube([hand, [hand[0] + s * 0.3 * k, hand[1] + (0.12 + t * 0.2) * k, hand[2] + t * 0.12 * k]], 0.03 * k, 4, OAK[2] as Tone);
  }
  const hat = bench(kind % 4 === 1 ? 'metal' : 'cloth');
  if (kind % 4 === 0) {
    hat.lathe([0, 3.78 * k, 0], [0.06, 1, 0], [[0, 0.72 * k], [0.06 * k, 0.72 * k], [0.08 * k, 0.44 * k], [0.7 * k, 0.4 * k], [0.72 * k, 0.001]], 16, tone('#2c2834'));
    hat.lathe([0, 3.86 * k, 0], [0.06, 1, 0], [[0, 0.46 * k], [0.14 * k, 0.45 * k]], 16, RED[1] as Tone);
  } else if (kind % 4 === 1) hat.lathe([0, 3.74 * k, 0], [-0.1, 1, 0], [[0, 0.52 * k], [0.5 * k, 0.46 * k], [0.56 * k, 0.4 * k], [0.57 * k, 0.001]], 16, tone('#4a72b8'));
  else hat.lathe([0, 3.7 * k, 0], [0.08, 1, 0], curved([[0, 0.56 * k], [0.2 * k, 0.58 * k], [0.5 * k, 0.4 * k], [0.72 * k, 0.12 * k], [0.8 * k, 0.001]]), 16, (t) => (t < 0.35 ? tone('#fff4e4') : scarf));
}

export const snowman: PieceMaker = (solid, { random }) => {
  const tall = solid.top - solid.bottom;
  const root = made((bench) => snowmanAt(bench, tall, random.int(0, 7)));
  root.position.y = -tall;
  root.rotation.y = random.range(-0.4, 0.4);
  return group(root);
};

/** Something of snow with a top that leans, for the sledge to fly from. */
export const snowramp: PieceMaker = (solid) => group(...snowBlock(solid.halfX, solid.halfS, 3, { riseS: solid.riseS, flare: 0.3, seed: 3 }));

/** Somebody brings home a Christmas tree on his sledge. */
export const treesledge: PieceMaker = (solid, k) => {
  const tall = solid.top - solid.bottom;
  const g = group(
    made((bench) => {
      for (const s of [-1, 1]) {
        bench('wood').tube([[s * 2.6, -tall + 0.1, 1], [s * 2.6, -tall + 0.08, -0.8], [s * 2.6, -tall + 0.5, -1.3], [s * 2.6, -tall + 0.9, -1.1]], 0.1, 7, OAK[1] as Tone);
        for (const z of [-0.5, 0.6]) box(bench('wood'), s * 2.6, -tall + 0.1, -tall + 0.5, z, 0.12, 0.12, OAK[2] as Tone, 0.02);
      }
      for (const i of each(4)) box(bench('wood'), 0, -tall + 0.5, -tall + 0.62, mix(-0.8, 0.8, i / 3), 5.6, 0.3, nth(PINE, i), 0.04, i);
      for (const x of [-2, 0.4, 2.4]) bench('cloth').tube(each(13).map((i): Point => [x, -0.5 + Math.sin((i / 12) * TAU) * 0.86, Math.cos((i / 12) * TAU) * 0.95]), 0.05, 5, RED[1] as Tone, { closed: true });
    }),
  );
  k.grow(SNOWY.firA, [4.4, -0.35, 0], [0.5, 1.5, 0.5], { turn: -Math.PI / 2, tilt: -Math.PI / 2 });
  return g;
};

/** Flags with lights beside the track of the sledge: a rope between two posts. */
export function gateOfLights(half: number): { root: THREE.Group; lights: ReturnType<typeof strung> } {
  let lights: ReturnType<typeof strung> = [];
  const root = made((bench) => {
    for (const s of [-1, 1]) {
      bench('wood').tube([[s * half, -0.4, 0], [s * half, 5.8, 0]], 0.16, 8, PINE[2] as Tone);
      for (const i of each(5)) bench('cloth').tube([[s * half + 0.17, 0.4 + i, 0], [s * half, 0.7 + i, 0.18], [s * half - 0.17, 0.95 + i, 0]], 0.06, 5, RED[1] as Tone);
    }
    lights = strung(bench, [-half, 5.6, 0], [half, 5.6, 0], 1.1, 1.3);
  });
  return { root, lights };
}
