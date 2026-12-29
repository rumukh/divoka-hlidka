import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Point, Tone } from '../../mesher';
import { fuse } from '../fuse';
import { group } from '../pieces';
import { part, tone } from '../shapes';
import { sign, sock, shirt, underpants } from './camp-gear';
import { bare, flame, icicles, type Shine, snowBlock, snowSheet, strung, TIMBER, timbered } from './eve-kit';
import { type Bench, box, BRASS, COPPER, each, GAY, IRON, made, mix, nth, OAK, PINE, RED, TAU } from './lodge-kit';

/** The yard of a man who sells Christmas trees. In its darkest corner Nimrod builds his machine, below a tarpaulin. */

/** Something that stands somewhere for good, with its lights. */
export interface Built {
  root: THREE.Object3D;
  lights: Shine[];
}
const built = (parts: readonly THREE.Object3D[], lights: Shine[] = []): Built => ({ root: fuse(parts, new THREE.Vector3()), lights });

/** A fence of old boards along the way, `long` units of it, with snow on top. It looks to +Z. */
export function fence(long: number, seed: number): Built {
  const lights: Shine[] = [];
  const count = Math.round(long / 0.62);
  const boards = made((bench) => {
    const wood = bench('wood');
    for (const i of each(count)) {
      const x = mix(-long / 2 + 0.3, long / 2 - 0.3, i / (count - 1));
      const tall = 4.4 + 0.5 * Math.sin(i * 2.3 + seed) + ((i * 7 + seed) % 9 === 0 ? -1.4 : 0);
      box(wood, x, -0.3, tall, 0.03 * Math.sin(i * 5), 0.52, 0.12, nth([PINE[2], OAK[0], OAK[2], TIMBER[3]] as Tone[], i + seed), 0.03, i);
      box(bench('snowcap'), x, tall - 0.02, tall + 0.14, 0, 0.56, 0.24, tone('#eef3ff'), 0.06, i);
    }
    for (const y of [1.1, 3.4]) box(wood, 0, y, y + 0.3, -0.16, long, 0.16, OAK[2] as Tone, 0.04, y);
    for (const i of each(Math.max(2, Math.round(long / 5) + 1))) box(wood, mix(-long / 2, long / 2, i / Math.max(1, Math.round(long / 5))), -0.4, 5.1, -0.34, 0.4, 0.4, TIMBER[1], 0.06, i);
  });
  const foot = group(...snowBlock(long / 2, 0.8, 0.9, { square: 6, flare: 0.5, rough: 0.2, seed }));
  foot.position.set(0, 0.5, -0.1);
  return built([boards, foot], lights);
}

/** The machine below its tarpaulin: one sees a horn, a chimney and the rims of its wheels, and something glimmers. It looks to +Z. */
export function tarpaulin(): Built {
  const lights: Shine[] = [];
  const heights = (x: number, z: number): number => {
    const bump = (cx: number, cz: number, rx: number, rz: number, h: number): number => h * Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
    return Math.max(bump(0, -0.4, 2.5, 2.7, 4.4), bump(-0.9, -1.9, 0.8, 0.8, 6.4), bump(0.3, 0.4, 1.5, 1.4, 5.6), bump(0, 2.6, 1.1, 1.2, 3.6));
  };
  const [nx, nz] = [26, 30];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const tint = new THREE.Color();
  for (const j of each(nz + 1)) for (const i of each(nx + 1)) {
    const [u, v] = [(i / nx) * 2 - 1, (j / nz) * 2 - 1];
    // Round corners.
    const [x, z] = [u * 3.7 * Math.sqrt(1 - 0.18 * v * v), v * 4.3 * Math.sqrt(1 - 0.18 * u * u)];
    const rim = Math.max(Math.abs(u), Math.abs(v));
    const fold = 0.16 * Math.sin((Math.abs(u) > Math.abs(v) ? z : x) * 3.1) * THREE.MathUtils.smoothstep(rim, 0.55, 1);
    position.push(x * (1 + fold * 0.3), Math.max(0.5 + 0.35 * Math.sin(u * 9 + v * 7), heights(x, z) + 0.5) - (rim > 0.99 ? 0.3 : 0), z * (1 + fold * 0.3));
    tint.set((i + Math.floor(j / 3)) % 8 === 0 ? '#4d6a52' : '#5f7f60').multiplyScalar(0.72 + 0.28 * Math.min(1, heights(x, z) / 3));
    color.push(tint.r, tint.g, tint.b);
    if (i < nx && j < nz) {
      const k = j * (nx + 1) + i;
      index.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  cloth.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  cloth.setIndex(index);
  cloth.computeVertexNormals();
  const machine = bare(() =>
    made((bench) => {
      const metal = bench('metal');
      // Wheels, the mouth of the horn, and the end of the chimney.
      for (const s of [-1, 1]) for (const z of [-1.5, 1.4]) {
        metal.tube(each(18).map((i): Point => [s * 2.9, 1.1 + Math.cos((i / 18) * TAU), z + Math.sin((i / 18) * TAU)]), 0.17, 7, IRON[3] as Tone, { closed: true });
        for (const i of each(5)) metal.tube([[s * 2.9, 1.1, z], [s * 2.9, 1.1 + Math.cos((i / 5) * TAU), z + Math.sin((i / 5) * TAU)]], 0.08, 5, RED[1] as Tone);
      }
      bench('gold').lathe([0, 2.5, 3.3], [0, 0.22, 1], [[0, 0.3], [0.7, 0.42], [1.2, 0.8], [1.5, 1.35], [1.56, 1.42], [1.5, 1.3]], 18, BRASS[1] as Tone);
      metal.lathe([-0.9, 6.2, -1.9], [0, 1, 0], [[0, 0.4], [0.9, 0.42], [1, 0.62], [1.5, 0.6], [1.5, 0.3]], 12, COPPER[1] as Tone);
      // A rope around everything.
      bench('cloth').tube(each(30).map((i): Point => {
        const a = (i / 30) * TAU;
        return [Math.cos(a) * 3.3, 2.1 + 0.2 * Math.sin(a * 3), Math.sin(a) * 3.9 - 0.1];
      }), 0.09, 5, PINE[1] as Tone, { closed: true });
    }),
  );
  lights.push(flame(0.7, 5.2, 1.7, 3.4, '#ff8a3a'), flame(0, 2.6, 4.4, 2.4, '#ffb347'));
  const cap = group(...snowBlock(1.7, 1.9, 0.3, { flare: 0.5, rough: 0.2, seed: 3 }));
  cap.position.set(0.2, 6.1, -0.2);
  const back = group(...snowBlock(1.3, 0.8, 0.3, { flare: 0.5, rough: 0.2, seed: 5 }));
  back.position.set(0.8, 4.3, -2.6);
  return built([part(cloth, 'cloth'), machine, cap, back], lights);
}

/** A heap of what he had left over: wheels, pipes, a bath, half a piano. */
export function scrap(seed: number): Built {
  const lights: Shine[] = [];
  const heap = made((bench) => {
    const metal = bench('metal');
    const at = (i: number): Point => [2.4 * Math.sin(i * 2.4 + seed), 0.5 + 0.22 * i, 1.5 * Math.cos(i * 1.9 + seed)];
    for (const i of each(7)) {
      const [x, y, z] = at(i);
      const r = 0.7 + 0.5 * ((i * 0.618 + seed * 0.3) % 1);
      const lean = 0.5 + 0.6 * Math.sin(i * 1.7 + seed);
      metal.tube(each(14).map((k): Point => {
        const a = (k / 14) * TAU;
        return [x + Math.cos(a) * r, y + Math.sin(a) * r * Math.sin(lean) + 0.4, z + Math.sin(a) * r * Math.cos(lean)];
      }), 0.12, 6, nth([IRON[3], RED[1], COPPER[1]] as Tone[], i), { closed: true });
      const b = i * 1.3 + seed;
      metal.tube([[x - 1.4 * Math.cos(b), y, z - 1.4 * Math.sin(b)], [x + 1.4 * Math.cos(b), y + 0.9, z + 1.4 * Math.sin(b)]], 0.2, 8, nth([COPPER[1], IRON[1], BRASS[0]] as Tone[], i));
    }
    // A boiler with rivets, and a spring that has jumped out.
    metal.lathe([-0.8, 0.9, 0.4], [1, 0.12, 0.2], [[0, 0.001], [0.1, 0.7], [0.3, 0.86], [2.2, 0.86], [2.4, 0.7], [2.5, 0.001]], 16, (t) => ((t * 9) % 2 < 1 ? COPPER[1] as Tone : COPPER[2] as Tone));
    bench('gold').tube(each(40).map((i): Point => [1.3 + 0.35 * Math.cos(i * 0.9), 1.4 + i * 0.05, 0.6 + 0.35 * Math.sin(i * 0.9)]), 0.06, 5, BRASS[1] as Tone);
  });
  const snow = group(...snowBlock(3, 2.2, 1, { flare: 0.4, rough: 0.3, square: 2.4, seed }));
  snow.position.y = 0.55;
  const top = group(...snowBlock(1.1, 0.8, 0.3, { flare: 0.5, rough: 0.2, seed: seed + 1 }));
  top.position.set(-0.2, 2.2, -0.4);
  return built([heap, snow, top], lights);
}

/** His bench: an anvil, a plan of the machine, a thermos, a lamp on a bent pole. It looks to +Z. */
export function workbench(): Built {
  const lights: Shine[] = [];
  const top = made((bench) => {
    const wood = bench('wood');
    box(wood, 0, 1.9, 2.15, 0, 5, 1.7, OAK[1] as Tone, 0.06);
    for (const x of [-2.2, 2.2]) for (const z of [-0.6, 0.6]) box(wood, x, -0.2, 1.9, z, 0.3, 0.3, OAK[2] as Tone, 0.05, x);
    // The plan, held by a screw, with a squirrel in the middle of it.
    wood.quad([[-1.9, 2.18, 0.7], [0.5, 2.18, 0.6], [0.4, 2.18, -0.6], [-1.8, 2.18, -0.6]], tone('#5c8fd0'), 1.1);
    for (const i of each(4)) wood.beam([-1.6, 2.2, 0.4 - i * 0.26], [0.1 - i * 0.2, 2.2, 0.4 - i * 0.26], 0.05, 0.02, tone('#ffffff'), 0.005);
    const metal = bench('metal');
    for (const i of each(6)) metal.lathe([0.9 + 0.32 * (i % 3), 2.16, -0.4 + 0.5 * Math.floor(i / 3)], [0, 1, 0], [[0, 0.12], [0.1, 0.12], [0.1, 0.05], [0.4, 0.05], [0.44, 0.001]], 8, nth([BRASS[1], IRON[3]] as Tone[], i));
    // A wrench as long as she is.
    metal.beam([1.2, 2.3, 0.6], [2.4, 2.3, -0.1], 0.2, 0.1, IRON[3] as Tone, 0.03);
    metal.tube(each(9).map((i): Point => [2.55 + 0.26 * Math.cos(i * 0.6 + 0.6), 2.3, -0.2 + 0.26 * Math.sin(i * 0.6 + 0.6)]), 0.09, 6, IRON[3] as Tone);
    metal.lathe([-2.1, 2.15, -0.5], [0, 1, 0], [[0, 0.24], [0.8, 0.24], [0.86, 0.16], [1.1, 0.16], [1.12, 0.001]], 12, (t) => (t < 0.7 ? RED[1] as Tone : BRASS[1] as Tone));
    metal.tube([[2.3, -0.2, -1.1], [2.3, 5.2, -1.1], [1.9, 6, -0.9], [1, 6.1, -0.3]], 0.1, 7, IRON[1] as Tone);
    metal.lathe([1, 6.2, -0.3], [0, -1, 0], [[0, 0.1], [0.15, 0.24], [0.6, 0.7], [0.62, 0.66]], 14, RED[2] as Tone);
    lights.push(flame(1, 5.5, -0.3, 4.4, '#ffd27a'));
  });
  return built([top], lights);
}

/** Christmas trees for sale: they lean against a rail in a row. It looks to +Z. */
export function treestand(tree: (color: number) => THREE.Object3D, long: number): Built {
  const lights: Shine[] = [];
  const parts: THREE.Object3D[] = [
    made((bench) => {
      const wood = bench('wood');
      box(wood, 0, 2.5, 2.75, -0.7, long, 0.24, PINE[2] as Tone, 0.05);
      for (const i of each(3)) box(wood, mix(-long / 2 + 0.3, long / 2 - 0.3, i / 2), -0.3, i === 1 ? 5.6 : 2.6, -0.8, 0.3, 0.3, OAK[2] as Tone, 0.05, i);
      lights.push(...strung(bench, [-long / 2, 2.6, -0.5], [0, 5.5, -0.7], 0.5, 0.8), ...strung(bench, [0, 5.5, -0.7], [long / 2, 2.6, -0.5], 0.5, 0.8));
    }),
  ];
  const count = Math.round(long / 1.9);
  for (const i of each(count)) {
    const one = tree(i);
    const size = 1 + 0.45 * ((i * 0.618) % 1);
    one.scale.multiplyScalar(size);
    one.position.set(mix(-long / 2 + 1, long / 2 - 1, i / (count - 1)), -0.05, 0.4 + 0.3 * Math.sin(i * 3));
    one.rotation.set(-0.2, i * 1.9, 0.06 * Math.sin(i * 5), 'XYZ');
    parts.push(one);
  }
  return built(parts, lights);
}

// ------------------------------------------------------------------------------------------ the gate that does not hold

export interface BoardGate extends Built {
  /** `t` seconds after it has burst, or -1; `shake` 0 to 1 while something knocks against it. */
  update(t: number, shake: number): void;
}

/** A gate of boards in a wall between two houses. Light comes through its cracks. It looks to +Z. */
export function boardGate(half = 5): BoardGate {
  const lights: Shine[] = [];
  const tall = 7;
  const wing = (side: number): THREE.Group => {
    const g = made((bench) => {
      const wood = bench('wood');
      const count = 7;
      for (const i of each(count)) box(wood, -side * ((i + 0.5) / count) * half, 0.1, tall - 0.2 + 0.25 * Math.sin(i * 2.7 + side), 0, half / count - 0.1, 0.2, nth([OAK[0], PINE[2], OAK[2]] as Tone[], i + side), 0.04, i);
      for (const y of [1.1, 5.4]) box(wood, (-side * half) / 2, y, y + 0.44, 0.18, half - 0.2, 0.18, TIMBER[1], 0.05, y);
      wood.beam([-side * 0.3, 1.4, 0.16], [-side * (half - 0.3), 5.5, 0.16], 0.4, 0.16, TIMBER[0], 0.05);
      for (const y of [1.3, 5.6]) bench('metal').beam([0, y, 0.3], [-side * half * 0.6, y, 0.3], 0.26, 0.06, IRON[1] as Tone, 0.03);
    });
    g.position.x = side * half;
    return g;
  };
  const wings = [wing(-1), wing(1)] as const;
  const glow = bare(() =>
    made((bench) => {
      bench('window').quad([[-half, 0, -0.3], [half, 0, -0.3], [half, tall - 0.4, -0.3], [-half, tall - 0.4, -0.3]], tone('#ff9a3c'), [1, 1, 0.35, 0.35]);
    }),
  );
  const board = sign('forbidden', 3);
  board.scale.setScalar(1.25);
  board.position.set(-half - 2.1, 0, 1.2);
  const frame = fuse(
    [
      made((bench) => {
        for (const s of [-1, 1]) {
          box(bench('plaster'), s * (half + 2.2), -0.3, tall + 1, -0.3, 3.6, 0.9, tone('#c09a78'), 0.1, s);
          box(bench('wood'), s * (half + 0.3), -0.3, tall + 0.6, 0, 0.7, 0.8, TIMBER[1], 0.08, s);
        }
        lights.push(...strung(bench, [-half - 3.6, tall + 0.9, 0.3], [half + 3.6, tall + 0.9, 0.3], 0.9, 1.1));
        icicles(bench, [-half - 3.8, tall + 1, 0.3], [-half - 0.5, tall + 1, 0.3], 0.6, 1);
        icicles(bench, [half + 0.5, tall + 1, 0.3], [half + 3.8, tall + 1, 0.3], 0.6, 1, 2);
      }),
      ...[-1, 1].map((s) => {
        const cap = group(...snowBlock(2, 0.75, 0.4, { square: 7, flare: 0, seed: s + 2 }));
        cap.position.set(s * (half + 2.2), tall + 1.4, -0.3);
        return cap;
      }),
      board,
    ],
    new THREE.Vector3(),
  );
  const lintel = made((bench, add) => {
    box(bench('wood'), 0, -0.4, 0.4, 0, half * 2 + 1.6, 0.8, TIMBER[0], 0.1);
    const snow = group(...snowBlock(half + 0.7, 0.55, 0.3, { square: 8, flare: 0, seed: 9 }));
    snow.position.y = 0.7;
    add(snow);
  });
  const root = new THREE.Group().add(frame, glow, lintel, ...wings);
  return {
    root,
    lights,
    update(t, shake) {
      const now = performance.now() * 0.001;
      const burst = t < 0 ? 0 : 1;
      wings.forEach((g, i) => {
        const s = i ? 1 : -1;
        const open = burst * (1.9 * (1 - Math.exp(-t * 14)) + 0.16 * Math.sin(t * 13) * Math.exp(-t * 3));
        g.rotation.set(burst * 0.3 * (1 - Math.exp(-t * 6)), s * (open + 0.035 * shake * Math.abs(Math.sin(now * 23 + i))), 0);
      });
      // The beam above jumps up and falls down in front of it.
      const up = burst ? Math.max(-tall + 0.2, 9 * t - 13 * t * t) : 0;
      lintel.position.set(0, tall + up, burst ? 5 * (1 - Math.exp(-t * 1.6)) : 0.05 * shake * Math.sin(now * 31));
      lintel.rotation.set(0, burst * 0.35 * Math.min(1, t), burst * 0.5 * Math.min(1, t) * Math.max(0, 1 - Math.max(0, t - 0.8) * 4));
      glow.visible = !burst;
    },
  };
}

// -------------------------------------------------------------------------------------------- across the way

/** Washing across the street, frozen as stiff as boards; Nimrod's long underpants in the middle. From x = -half to half, `high` above the ground. */
export function frozenWashing(half: number, high: number, random: Random): THREE.Group {
  const sag = (x: number): number => high - 1.1 * (1 - (x / half) ** 2);
  const cloths: THREE.Object3D[] = [];
  const things = [sock(random), shirt(random), sock(random), underpants(1), sock(random), shirt(random), sock(random)];
  things.forEach((geometry, i) => {
    const mesh = part(geometry, 'cloth');
    const x = (i - 3) * 1.95;
    mesh.position.set(x, sag(x) - 0.05, 0);
    mesh.scale.setScalar(i === 3 ? 1.75 : 1.5);
    mesh.rotation.set(0.1 * Math.sin(i * 3), 0.25 * Math.sin(i * 2 + 1), 0.05 * Math.sin(i * 5));
    cloths.push(mesh);
  });
  return fuse(
    [
      ...cloths,
      made((bench) => {
        bench('cloth').tube(each(21).map((i): Point => [mix(-half, half, i / 20), sag(mix(-half, half, i / 20)), 0]), 0.055, 5, tone('#e8dcc0'));
        for (const i of each(6)) icicles(bench, [(i - 2.5) * 1.95 - 0.5, sag((i - 2.5) * 1.95) - 0.05, 0], [(i - 2.5) * 1.95 + 0.5, sag((i - 2.5) * 1.95) - 0.05, 0], 0.4, 0.5, i);
      }),
    ],
    new THREE.Vector3(),
  );
}

/** A long house with a steep roof full of snow, from which it will slide. Its front looks to +Z, its eaves are `eaves` high. */
export function snowyhouse(long: number, eaves: number, seed: number): Built {
  const lights: Shine[] = [];
  const [h, deep, rise] = [long / 2, 9, 8.6];
  const parts: THREE.Object3D[] = [
    made((bench) => {
      timbered(bench, -h, h, -0.3, eaves, 0, { tint: tone(seed % 2 ? '#c4685a' : '#e2c694'), storey: 3.8, seed });
      for (const s of [-1, 1]) {
        const x = s * h;
        const wall: Point[] = [[x, -0.3, 0], [x, -0.3, -deep], [x, eaves, -deep], [x, eaves, 0]];
        const q = (s > 0 ? wall : [wall[1], wall[0], wall[3], wall[2]]) as [Point, Point, Point, Point];
        bench('plaster').quad(q, tone(seed % 2 ? '#a8584c' : '#c4a878'), [0.85, 0.85, 1, 1]);
        const gable: Point[] = [[x, eaves, 0], [x, eaves, -deep], [x, eaves + rise, -deep / 2 - 0.02], [x, eaves + rise, -deep / 2 + 0.02]];
        bench('plaster').quad((s > 0 ? gable : [gable[1], gable[0], gable[3], gable[2]]) as [Point, Point, Point, Point], tone(seed % 2 ? '#a8584c' : '#c4a878'));
      }
      box(bench('wood'), 0, eaves - 0.2, eaves + 0.3, 0.5, long + 0.8, 0.9, TIMBER[1], 0.1);
      icicles(bench, [-h, eaves - 0.2, 0.9], [h, eaves - 0.2, 0.9], 0.7, 1.4, seed);
      lights.push(...strung(bench, [-h, eaves - 0.5, 0.95], [0, eaves - 0.5, 0.95], 1, 1.2), ...strung(bench, [0, eaves - 0.5, 0.95], [h, eaves - 0.5, 0.95], 1, 1.2));
    }),
    snowSheet([[-h - 0.5, eaves + 0.1, 1], [h + 0.5, eaves + 0.1, 1], [h + 0.5, eaves + rise + 0.5, -deep / 2], [-h - 0.5, eaves + rise + 0.5, -deep / 2]], 0.5, seed),
    snowSheet([[h + 0.5, eaves + 0.1, -deep - 1], [-h - 0.5, eaves + 0.1, -deep - 1], [-h - 0.5, eaves + rise + 0.5, -deep / 2], [h + 0.5, eaves + rise + 0.5, -deep / 2]], 0.5, seed + 1),
  ];
  return built(parts, lights);
}

/** A slab of snow, as it breaks off a roof. */
export function slab(seed: number): THREE.Group {
  const lumps = each(5).map((i) => {
    const lump = group(...snowBlock(1.5 + 0.7 * ((i * 0.618 + seed * 0.37) % 1), 1.5 + 0.5 * ((i * 0.383 + seed * 0.2) % 1), 1.3, { square: 2.6, flare: 0.1, rough: 0.3, seed: seed * 7 + i }));
    lump.position.set((i - 2) * 1.9, 0.6 + 0.3 * Math.sin(i * 2 + seed), 0.7 * Math.sin(i * 3 + seed));
    lump.rotation.set(0.2 * Math.sin(i), i * 1.7, 0.2 * Math.cos(i * 2));
    return lump;
  });
  return fuse(lumps, new THREE.Vector3());
}

/** The bell across the lane from which the rope hangs, on a beam from house to house. Its middle is at y = 0. */
export function lanebell(half: number, swinging: THREE.Object3D): THREE.Group {
  const root = made((bench: Bench) => {
    const wood = bench('wood');
    box(wood, 0, 2, 2.7, 0, half * 2, 0.6, TIMBER[1], 0.1);
    for (const s of [-1, 1]) wood.beam([s * 1.6, 2.2, 0], [s * 5.4, 4.6, 0], 0.4, 0.4, TIMBER[0], 0.08);
    box(wood, 0, 4.4, 4.9, 0, 12, 0.5, TIMBER[2], 0.08);
    for (const i of each(4)) bench('gold').ball((i - 1.5) * 3, 5.3, 0, 0.36, nth(GAY, i), 10, 8);
  });
  root.add(swinging);
  return root;
}
