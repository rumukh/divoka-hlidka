import * as THREE from 'three';

import type { Danger } from '../../../round/dangers';
import type { Assets } from '../../assets';
import { type Point, type Tone, tones } from '../../mesher';
import { dress } from '../../surface';
import type { Steam } from '../steam';
import type { DangerLook, DangerMaker } from '../things';
import { type Bench, BRASS, forged, IRON, made, NAVY, pillow, PLANK, RED, ring, rod, WHITE } from './station-kit';
import { boiler, cabin, chimney, coach, dome, drive, engine, EXPRESS, FOREST, goodsWagon, headlamp, nose, SOOT } from './station-trains';

/** What hurts at the station: trains that cross the way, valves, a lamp that runs along its rail, and what comes towards the mail train. */

const LIGHT = new THREE.Color('#ff3524');
const TWIG = tones('#5b4538')[0] as Tone;
const at = new THREE.Vector3();
const up = new THREE.Vector3();

/** Builds something at another place of the bench. */
function shifted(b: Bench, z: number, build: (p: Bench) => void): void {
  const root = made(build);
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) b.add((node.material as THREE.Material).name, (node.geometry as THREE.BufferGeometry).translate(0, 0, z));
  });
}

function shunter(b: Bench): void {
  cabin(b, { z0: 8, z1: 2.2, half: 3.3, top: 7.9, floor: 2.2, body: FOREST });
  boiler(b, { from: 2.4, to: -7.6, y: 4.2, w: 2.3, h: 2, body: FOREST });
  chimney(b, [0, 6, -5.8], 0.7, 2.1);
  dome(b, [0, 6.1, -1.6], 0.86, 1.3);
  for (const side of [-1, 1]) pillow(b.of('metal'), [side * 2.6, 3.2, -2.4], [1.7, 2.4, 6.8], 0.3, FOREST[1] as Tone);
  drive(b, [3.6, 0.4], 1.35, [], 2.1);
  nose(b, -8.2, 3, 1.8);
  headlamp(b, [0, 6.6, -7.7], 0.5);
  pillow(b.of('metal'), [0, 1.9, 0.4], [6, 0.5, 16], 0.08, SOOT[0] as Tone, { fine: 1 });
}

function goods(b: Bench): void {
  goodsWagon(b, 12.6, 12, 'box');
  goodsWagon(b, 0, 12, 'tank');
  shifted(b, -12.6, (p) => {
    cabin(p, { z0: 5.6, z1: 1.2, half: 3.1, top: 7.8, floor: 2.2, body: NAVY });
    boiler(p, { from: 1.4, to: -5.6, y: 4.2, w: 2.2, h: 2, body: NAVY });
    chimney(p, [0, 6, -4.2], 0.66, 2);
    dome(p, [0, 6.1, -1.4], 0.8, 1.2);
    drive(p, [2.4, -0.6], 1.3, [], 2.1);
    nose(p, -6.1, 3, 1.8);
    headlamp(p, [0, 6.6, -5.7], 0.5);
    pillow(p.of('metal'), [0, 1.9, 0], [6, 0.5, 11.6], 0.08, SOOT[0] as Tone, { fine: 1 });
  });
}

function express(b: Bench): void {
  shifted(b, -21.4, (p) => engine(p, EXPRESS.body));
  shifted(b, 1.6, (p) => coach(p, { long: 20, half: 3.5, top: 8.9, livery: EXPRESS, kind: 'people' }));
  shifted(b, 23.4, (p) => coach(p, { long: 20.6, half: 3.5, top: 8.9, livery: EXPRESS, kind: 'people', last: true }));
}

/** Everything that hurts on the tracks and in the pipes. It breathes steam. */
export function stationDangers(steam: Steam): Readonly<Record<string, DangerMaker>> {
  /** A train that crosses the way: built along -Z, turned to where it goes. `stack`: where the smoke comes out. */
  const crossing = (build: (b: Bench) => void, stack: Point, name: string) => (d: Danger, { assets }: { assets: Assets }): DangerLook => {
    const root = new THREE.Group();
    const train = dress(assets.clone(forged(assets, `st_${name}`, build)));
    train.position.y = -d.size[2] + 0.06;
    train.rotation.y = (d.run?.x ?? 1) > 0 ? -Math.PI / 2 : Math.PI / 2;
    root.add(train);
    let wait = 0;
    return {
      root,
      update: (_power, _turn, _now, dt) => {
        wait += dt * 13;
        if (wait < 1) return;
        wait = Math.min(wait - 1, 1);
        root.updateWorldMatrix(true, true);
        steam.puff({ at: train.localToWorld(at.set(...stack)), speed: up.set(0, 7, 0), size: 0.9, grow: 4.6, life: 2.2, dense: 0.5, tone: '#cfd2e2', glow: 0.25 });
      },
    };
  };

  /** A pipe with a wheel; steam shoots out of it to the side. Before that it hisses. */
  const valve: DangerMaker = (d) => {
    const [, halfX, halfY] = d.size;
    const side = d.x < 0 ? -1 : 1;
    const pipe = side * (halfX + 1.4);
    const root = made((b) => {
      const m = b.of('gold');
      m.tube([[pipe, -halfY - 1.2, 0], [pipe, -0.3, 0], [side * (halfX + 1.1), 0.1, 0], [side * (halfX + 0.5), 0.1, 0]], 0.26, 10, BRASS[0] as Tone);
      m.lathe([side * (halfX + 0.6), 0.1, 0], [-side, 0, 0], [[0, 0.3], [0.1, 0.46], [0.3, 0.5], [0.34, 0.3]], 14, BRASS[1] as Tone);
      for (const y of [-halfY - 0.6, -0.7]) m.lathe([pipe, y, 0], [0, 1, 0], [[-0.12, 0.3], [-0.1, 0.42], [0.1, 0.42], [0.12, 0.3]], 12, BRASS[2] as Tone);
      const wheel = b.of('metal');
      wheel.tube(ring(14, (a) => [pipe + Math.cos(a) * 0.5, 0.62, Math.sin(a) * 0.5]), 0.08, 6, RED, { closed: true });
      rod(wheel, [pipe - 0.5, 0.62, 0], [pipe + 0.5, 0.62, 0], 0.06, RED, 5);
      rod(wheel, [pipe, 0.62, -0.5], [pipe, 0.62, 0.5], 0.06, RED, 5);
      rod(wheel, [pipe, 0, 0], [pipe, 0.7, 0], 0.09, IRON[1] as Tone);
    });
    let wait = 0;
    return {
      root,
      update: (power, _turn, _now, dt) => {
        if (power <= 0) return;
        const full = power === 2;
        wait += dt * (full ? 44 : 9 * power);
        if (wait < 1) return;
        root.updateWorldMatrix(true, false);
        root.localToWorld(at.set(side * (halfX + 0.3), 0.1, 0));
        up.set(-side * (full ? 11 : 2.4), full ? 0.8 : 1.6, 0).applyQuaternion(root.quaternion);
        for (; wait > 1; wait--) steam.puff({ at, speed: up, size: 0.25, grow: full ? 1.7 : 0.7, life: full ? 0.75 : 0.6, dense: full ? 0.75 : 0.35, spread: 0.22 });
      },
    };
  };

  /** A lamp of glass that runs along a rail under the roof. */
  const globe: DangerMaker = (d) => {
    const r = d.size[0];
    return {
      root: made((b) => {
        const m = b.of('gold');
        b.of('glow').ball(0, 0, 0, r * 0.94, new THREE.Color('#ffd27c'), 22, 16);
        m.lathe([0, 0, 0], [0, 1, 0], [[-r * 1.05, 0.02], [-r * 0.98, r * 0.36], [-r * 0.86, r * 0.52]], 16, BRASS[1] as Tone);
        m.lathe([0, 0, 0], [0, 1, 0], [[r * 0.7, r * 0.72], [r * 0.86, r * 0.6], [r * 1.05, r * 0.3], [r * 1.3, 0.1]], 16, BRASS[1] as Tone);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          m.tube(Array.from({ length: 9 }, (_, k): Point => [Math.cos(a) * r * Math.cos(-1.1 + k * 0.27), r * Math.sin(-1.1 + k * 0.27), Math.sin(a) * r * Math.cos(-1.1 + k * 0.27)]), 0.05, 5, BRASS[0] as Tone);
        }
        rod(b.of('metal'), [0, r * 1.2, 0], [0, 6.2, 0], 0.09, IRON[2] as Tone);
        for (const x of [-0.4, 0.4]) b.of('metal').lathe([x, 6.4, 0], [0, 0, 1], [[-0.3, 0.4], [0.3, 0.4]], 12, BRASS[2] as Tone);
      }),
    };
  };

  /** A bough that reaches over the train, with a red lantern on it. */
  const branch: DangerMaker = (d, { assets, random }) => {
    const side = Math.sign(d.x) || 1;
    const root = made((b) => {
      const wood = b.of('bark|still');
      wood.tube([[side * 12, -9, 0.6], [side * 9, -2.4, 0.3], [side * 5, 0.2, 0], [side * 1.4, 0.3, -0.2], [-side * d.size[1] * 0.8, -0.2, 0]], (t) => 0.75 * (1 - t) ** 0.8 + 0.12, 9, TWIG, { bump: (_t, a) => 1 + 0.08 * Math.sin(a * 5) });
      for (const [t, l, y] of [[2, 1.7, 1.2], [0, 1.5, 1.4], [3.6, 1.8, 1.7]] as const) wood.tube([[side * t, 0.25, 0], [side * (t - 0.7), y * 0.7, l * 0.3], [side * (t - 1.3), y, l * 0.5]], (u) => 0.2 * (1 - u) + 0.05, 7, TWIG);
      rod(b.of('metal'), [side * 0.6, 0.1, 0.4], [side * 0.6, -0.7, 0.5], 0.04, IRON[1] as Tone, 5);
      b.of('glow').lathe([side * 0.6, -1.4, 0.5], [0, 1, 0], [[0, 0.22], [0.2, 0.32], [0.6, 0.3], [0.7, 0.16]], 12, LIGHT);
      b.of('metal').lathe([side * 0.6, -0.78, 0.5], [0, 1, 0], [[0, 0.3], [0.14, 0.12]], 12, IRON[1] as Tone);
    });
    for (const [x, y, z, s] of [[0.2, 0.2, 0, 0.72], [-1.4, -0.3, 0.1, 0.62], [2.6, 0.5, -0.3, 0.86], [5.4, 0.4, 0.2, 1.1], [8.4, -1.6, 0, 1.3], [1.4, 1.1, 0.6, 0.6]] as const) {
      const leaves = dress(assets.clone(random.pick(['bush_a', 'bush_b'])), `dry${random.pick(['#e8902a', '#d9552b', '#c23a2a', '#f0b840'])}`);
      leaves.position.set(side * x, y - 0.9 * s, z);
      leaves.scale.setScalar(s);
      leaves.rotation.y = random.range(0, 6.28);
      root.add(leaves);
    }
    return { root };
  };

  /** A footbridge that is much too low: over the whole track, with red lamps on it. */
  const signalbar: DangerMaker = (d) => {
    const [deep, wide, high] = d.size;
    return {
      root: made((b) => {
        const m = b.of('metal');
        for (let i = 0; i < 9; i++) pillow(b.of('wood'), [-wide - 0.8 + ((i + 0.5) * (wide * 2 + 1.6)) / 9, high - 0.12, 0], [(wide * 2 + 1.6) / 9 - 0.04, 0.24, deep * 2], 0.05, PLANK[(i * 3) % 4] as Tone, { fine: 1 });
        for (const z of [deep - 0.12, -deep + 0.12]) {
          pillow(m, [0, 0, z], [wide * 2 + 2, high * 1.9, 0.24], 0.08, WHITE, { fine: 1 });
          for (let x = -wide; x <= wide; x += 1.9) pillow(m, [x, 0, z], [0.92, high * 1.94, 0.3], 0.08, RED, { fine: 1 });
        }
        for (const side of [-1, 1]) {
          const x = side * (wide + 0.8);
          m.beam([x, -10, 0], [x, 3.4, 0], 0.6, 0.6, NAVY[0] as Tone, 0.06);
          m.lathe([x, 2.2, 0.35], [0, 0, 1], [[0, 0.5], [0.4, 0.56], [0.42, 0.44]], 14, IRON[1] as Tone);
          b.of('glow').lathe([x, 2.2, 0.72], [0, 0, 1], [[0, 0.44], [0.14, 0.3], [0.18, 0.01]], 14, LIGHT);
        }
        for (const x of [-2.4, 0, 2.4]) {
          b.of('glow').lathe([x, -0.05, deep + 0.02], [0, 0, 1], [[0, 0.34], [0.12, 0.24], [0.16, 0.01]], 14, LIGHT);
          b.of('gold').tube(ring(14, (a) => [x + Math.cos(a) * 0.37, -0.05 + Math.sin(a) * 0.37, deep + 0.02]), 0.05, 5, BRASS[1] as Tone, { closed: true });
        }
      }),
    };
  };

  return { valve, globe, branch, signalbar, shunter: crossing(shunter, [0, 8.2, -5.8], 'shunter'), goods: crossing(goods, [0, 8.1, -16.8], 'goods'), express: crossing(express, [0, 9.4, -30.3], 'express') };
}
