import * as THREE from 'three';

import type { Mesher, Point, Tone } from '../../mesher';
import { group, type PieceMaker } from '../pieces';
import { boulder, mottled, part, tone } from '../shapes';
import { surface } from '../../surface';
import { type Add, type Bench, box, BRASS, candle, CREAM, curved, DARK, each, flames, fringe, GAY, GREEN, hanging, hung, IRON, leg, made, mix, nth, OAK, patchwork, RED, ring, runner, SILVER, tartan, TAU } from './lodge-kit';

/** What she runs and climbs on in the great hall: the long table with everything that is on it, chandeliers, and trophies of papier mâché. */

const WHITE = new THREE.Color(1, 1, 1);
const VELVET = [new THREE.Color('#961a28'), new THREE.Color('#7a121f')] as const;

/** Polished silver: what it mirrors is painted on, from below to above. */
const chrome = (t: number): Tone => nth([SILVER[2], SILVER[1], SILVER[3], SILVER[0], SILVER[2], SILVER[1], SILVER[3], SILVER[3]] as Tone[], Math.min(7, Math.floor(t * 8)));

/** A turned solid with many rings, so that the painted mirror shows. */
function shiny(m: Mesher, at: Point, outline: readonly (readonly [number, number])[], sides: number, tones: (t: number) => Tone = chrome): void {
  m.lathe(at, [0, 1, 0], outline, sides, tones);
}

/** An outline between two radii along a curve, for bowls and domes. */
const dome = (r: number, tall: number, count = 12): [number, number][] => each(count + 1).map((i) => {
  const a = (i / count) * (Math.PI / 2);
  return [Math.sin(a) * tall, Math.max(0.001, Math.cos(a) ** 0.72 * r)];
});

// ----------------------------------------------------------------------------------- the table

export const table: PieceMaker = (solid, { random, below }) => {
  const { halfX: w, halfS: l } = solid;
  const tall = solid.top - solid.bottom;
  // One of them can be passed below: its cloth is short, and one sees what it stands on.
  const short = tall < 2;
  return made((bench, add) => {
    const places: [number, number, number, number][] = [];
    const wood = bench('wood|polished35');
    const dark = bench('wood');
    // Three broad boards, and a frame around them.
    const parts = Math.round((l * 2) / 11);
    for (const i of each(parts)) for (const [j, x] of [-w * 0.66, 0, w * 0.66].entries()) {
      const z = l - (i + 0.5) * ((l * 2) / parts);
      const [hw, hl] = [w * 0.328, l / parts - 0.02];
      wood.quad([[x - hw, 0, z + hl], [x + hw, 0, z + hl], [x + hw, 0, z - hl], [x - hw, 0, z - hl]], nth(OAK, i + j * 2), 1, [i * 2.3 + j, 0]);
    }
    for (const s of [-1, 1]) {
      dark.tube([[s * w, -0.17, l], [s * w, -0.17, 0], [s * w, -0.17, -l]], 0.2, 8, DARK[3] as Tone);
      dark.tube([[-w, -0.17, s * l], [w, -0.17, s * l]], 0.2, 8, DARK[3] as Tone);
      box(dark, s * (w - 0.35), -0.9, -0.2, 0, 0.3, l * 2 - 0.5, DARK[0] as Tone, 0.05);
      box(dark, 0, -0.9, -0.2, s * (l - 0.35), w * 2 - 0.5, 0.3, DARK[0] as Tone, 0.05);
    }
    // The runner, which hangs down over both ends.
    const cloth = bench(`cloth|${runner('#a01624', 4.4)}`);
    const half = 2.2;
    for (const i of each(Math.round(l / 2.5))) {
      const [z0, z1] = [l - i * 5, Math.max(-l, l - (i + 1) * 5)];
      const at = (x: number, z: number): number => cloth.vertex(x, 0.035, z, 0, 1, 0, x + half, -z, WHITE, 1);
      const [a, b, c, d] = [at(-half, z0), at(half, z0), at(half, z1), at(-half, z1)];
      cloth.triangle(a, b, c);
      cloth.triangle(a, c, d);
    }
    for (const s of [1, -1]) {
      const front = s * (l + 0.24);
      const corner = (x: number, y: number): number => cloth.vertex(x, y, front, 0, 0, s, x + half, -y + 0.4, WHITE, 0.92);
      const [a, b, c, d] = [corner(-half * s, -1.9), corner(half * s, -1.9), corner(half * s, 0.03), corner(-half * s, 0.03)];
      cloth.triangle(a, b, c);
      cloth.triangle(a, c, d);
      fringe(bench('cloth'), [-half, -1.9, front], [half, -1.9, front]);
    }
    const red = bench('cloth');
    if (short) {
      for (const i of each(Math.round(l / 9) + 1)) {
        const z = mix(l - 3, -l + 3, i / Math.round(l / 9));
        for (const s of [-1, 1]) {
          dark.lathe([s * (w - 1.3), below, z], [0, 1, 0], curved([[0, 0.7], [0.3, 0.8], [0.7, 0.36], [1.6, 0.6], [2.4, 0.34], [-below - 0.9, 0.62]]), 12, DARK[1] as Tone);
          fringe(red, [s * w, -0.95, z + 4.4], [s * w, -0.95, z - 4.4], 0.4, 0.4);
        }
        dark.beam([-w + 1.3, below + 0.7, z], [w - 1.3, below + 0.7, z], 0.5, 0.5, DARK[0] as Tone, 0.1, i);
      }
      dark.beam([0, below + 0.75, l - 3], [0, below + 0.75, -l + 3], 0.5, 0.5, DARK[2] as Tone, 0.1);
    }
    // Red folds down to the floor, tied up with golden cords.
    for (const s of short ? [] : [-1, 1]) {
      const folds = made((own) => hanging(own('cloth'), -l + 0.3, l - 0.3, -tall + 0.25, -0.5, 0, VELVET[1], { folds: Math.round(l * 1.05), deep: 0.17 }));
      folds.rotation.y = (s * Math.PI) / 2;
      folds.position.x = s * (w - 0.25);
      add(folds);
      const count = Math.round(l / 2.2);
      for (const i of each(count)) {
        const [z0, z1] = [l - 0.3 - (i / count) * (l * 2 - 0.6), l - 0.3 - ((i + 1) / count) * (l * 2 - 0.6)];
        red.tube(each(7).map((k): Point => [s * (w + 0.02), -0.62 - 0.75 * Math.sin((k / 6) * Math.PI), mix(z0, z1, k / 6)]), 0.07, 5, BRASS[1] as Tone);
        red.lathe([s * (w + 0.03), -1.35, z1], [0, 1, 0], [[0, 0.16], [0.42, 0.1], [0.5, 0.15], [0.62, 0.02]], 7, BRASS[0] as Tone);
      }
      hanging(red, -w + 0.3, w - 0.3, -tall + 0.25, -0.5, s * (l - 0.28), VELVET[1], { folds: Math.round(w * 1.9), deep: 0.17 });
    }
    // Plates, knives and forks, and little candles along both edges.
    const silver = bench('metal');
    const china = bench('skin');
    const count = Math.round((l * 2) / 8);
    for (const i of each(count)) {
      const z = l - 4 - i * 8 + random.range(-0.4, 0.4);
      for (const s of [-1, 1]) {
        const x = s * (w - 1.25);
        shiny(silver, [x, 0, z], [[0, 0.5], [0.03, 0.98], [0.09, 1.02], [0.06, 0.8], [0.045, 0.001]], 22);
        china.lathe([x, 0.05, z], [0, 1, 0], [[0, 0.4], [0.06, 0.74], [0.09, 0.72], [0.045, 0.42], [0.04, 0.001]], 20, (t) => (t > 0.3 && t < 0.62 ? (RED[1] as Tone) : (CREAM[0] as Tone)));
        for (const [dz, blade] of [[1.25, true], [-1.25, false]] as const) {
          silver.beam([x - s * 0.55, 0.05, z + dz], [x + s * 0.1, 0.05, z + dz], blade ? 0.2 : 0.09, 0.05, SILVER[1] as Tone, 0.02);
          silver.beam([x + s * 0.05, 0.06, z + dz], [x + s * 0.7, 0.06, z + dz], 0.13, 0.08, SILVER[0] as Tone, 0.03);
          if (!blade) for (const k of [-0.12, 0, 0.12]) silver.beam([x - s * 0.85, 0.05, z + dz + k], [x - s * 0.5, 0.05, z + dz + k], 0.05, 0.05, SILVER[1] as Tone, 0.01);
        }
        if (i % 2 === (s < 0 ? 0 : 1)) {
          // A silver candlestick at the edge.
          const [cx, cz] = [s * (w - 0.55), z + 3.6];
          shiny(silver, [cx, 0, cz], [[0, 0.46], [0.08, 0.42], [0.16, 0.16], [0.42, 0.09], [0.62, 0.17], [0.82, 0.08], [1.25, 0.11], [1.36, 0.27], [1.44, 0.25]], 14);
          const [fx, fy, fz] = candle(bench('cap|matt'), cx, 1.42, cz, 0.9);
          places.push([fx, fy, fz, 0.62]);
        }
      }
    }
    add(flames(places));
  });
};

/** A carved chair with a high back. It looks to +Z and is brought to its place turned. */
function chair(bench: Bench, add: Add, wide: number, deep: number, tall: number): void {
  const wood = bench('wood');
  const cloth = bench('cloth');
  const gold = bench('gold');
  const [w, d] = [wide / 2, deep / 2];
  for (const x of [-1, 1]) {
    leg(wood, x * (w - 0.24), d - 0.26, -tall, -0.6, 0.24, DARK[1] as Tone);
    wood.beam([x * (w - 0.2), -tall, -d + 0.1], [x * (w - 0.2), 3.9, -d - 0.25], 0.42, 0.42, DARK[1] as Tone, 0.09);
    wood.ball(x * (w - 0.2), 4.15, -d - 0.26, 0.36, DARK[3] as Tone, 9, 7);
  }
  box(wood, 0, -0.75, -0.32, 0, wide, deep, DARK[0] as Tone, 0.1);
  // A thick cushion with golden nails.
  const [wall, cap] = boulder(w - 0.05, d - 0.05, 0.42, (_deep, place, out) => mottled(out, VELVET[0], place, 0.1, 1), (place, out) => mottled(out, VELVET[0], place, 0.08, 1).multiplyScalar(1.1), { square: 6, bulge: 0.06, rough: 0.02, edge: 0.2 });
  add(part(wall, 'cloth'), part(cap, 'cloth'));
  for (const i of each(Math.round(wide / 0.4))) gold.ball(-w + 0.25 + i * 0.4, -0.5, d + 0.02, 0.07, BRASS[1] as Tone, 6, 4);
  // The back: velvet in a frame that curves up to a crest.
  cloth.quad([[-w + 0.4, 0.5, -d + 0.02], [w - 0.4, 0.5, -d + 0.02], [w - 0.4, 3.7, -d - 0.08], [-w + 0.4, 3.7, -d - 0.08]], VELVET[0], [0.8, 0.8, 1.05, 1.05]);
  cloth.quad([[w - 0.4, 0.5, -d - 0.2], [-w + 0.4, 0.5, -d - 0.2], [-w + 0.4, 3.7, -d - 0.34], [w - 0.4, 3.7, -d - 0.34]], VELVET[1], [0.8, 0.8, 1, 1]);
  wood.beam([-w, 0.5, -d], [w, 0.5, -d], 0.4, 0.36, DARK[0] as Tone, 0.08);
  const arch = (k: number): Point => [mix(-w, w, k), 3.75 + 0.75 * Math.sin(k * Math.PI), -d - 0.18];
  wood.tube(each(11).map((i) => arch(i / 10)), 0.27, 8, DARK[1] as Tone);
  for (const s of [-1, 1]) {
    // Scrolls beside the crest.
    wood.tube(each(12).map((i): Point => {
      const a = (i / 11) * TAU * 0.95;
      const r = 0.44 * (1 - i / 15);
      return [s * (0.46 + Math.cos(a) * r), 4.72 + Math.sin(a) * r, -d - 0.16];
    }), (t) => 0.13 * (1 - 0.5 * t), 6, DARK[3] as Tone);
    for (const y of [1.1, 1.7, 2.3, 2.9, 3.4]) gold.ball(s * (w - 0.42), y, -d + 0.02 - y * 0.03, 0.06, BRASS[1] as Tone, 6, 4);
  }
  gold.lathe([0, 4.5, -d - 0.16], [0, 1, 0], [[0, 0.16], [0.2, 0.26], [0.5, 0.3], [0.8, 0.16], [1, 0.001]], 9, BRASS[1] as Tone, (t, a) => 1 + 0.12 * Math.sin(a * 5 + t * 12));
}

/** `turn`: where it looks. */
const chairAt = (turn: number): PieceMaker => (solid) => {
  const sideways = Math.abs(Math.sin(turn)) > 0.5;
  const g = made((bench, add) => chair(bench, add, (sideways ? solid.halfS : solid.halfX) * 2, (sideways ? solid.halfX : solid.halfS) * 2, solid.top - solid.bottom));
  g.rotation.y = turn;
  return group(g);
};
export const chairleft = chairAt(Math.PI / 2);
export const chairright = chairAt(-Math.PI / 2);
/** The one at the head of the table has been pushed aside. */
export const seat = chairAt(-Math.PI / 2);

/** A footstool in tartan. */
export const stool: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = made((bench) => {
    const wood = bench('wood');
    for (const x of [-1, 1]) for (const z of [-1, 1]) leg(wood, x * (w - 0.4), z * (d - 0.4), -tall, -0.6, 0.3, DARK[1] as Tone);
    box(wood, 0, -0.85, -0.5, 0, w * 2 - 0.1, d * 2 - 0.1, DARK[0] as Tone, 0.1);
    for (const s of [-1, 1]) {
      fringe(bench('cloth'), [-w, -0.52, s * (d + 0.02)], [w, -0.52, s * (d + 0.02)], 0.3);
      fringe(bench('cloth'), [s * (w + 0.02), -0.52, -d], [s * (w + 0.02), -0.52, d], 0.3);
    }
  });
  const [wall, cap] = boulder(w, d, 0.6, (_d, _p, out) => out.copy(WHITE), (_p, out) => out.copy(WHITE), { square: 6, bulge: 0.08, rough: 0.02, edge: 0.26, sides: 40 });
  const cloth = tartan('red', '#8a1a26', '#16402e', '#f0c040');
  g.add(part(wall, 'cloth', cloth), part(cap, 'cloth', cloth));
  return g;
};

// ------------------------------------------------------------------------------------- the dinner

/** A silver cover. Nobody knows what is below it. */
export const domed: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const m = bench('metal');
    shiny(m, [0, -tall, 0], [[0, r * 0.8], [0.05, r * 1.12], [0.14, r * 1.14], [0.12, r * 0.95]], 30);
    // Steep at the sides and nearly level on top, because she stands on it.
    m.lathe([0, -tall + 0.1, 0], [0, 1, 0], [[0, r * 1.02], [0.12, r * 1.03], [0.16, r * 0.98], ...dome(r * 0.98, tall - 0.12, 14).map(([h, q]): [number, number] => [0.16 + h * ((tall - 0.26) / (tall - 0.12)), q])], 34, (t) => chrome(0.12 + t * 0.86), (_t, a) => 1 + 0.012 * Math.cos(a * 17));
    const gold = bench('gold');
    gold.tube(ring(0, -tall + 0.26, 0, r * 1.0, 30), 0.055, 6, BRASS[1] as Tone, { closed: true });
    shiny(m, [0, -0.04, 0], [[0, 0.3], [0.1, 0.24], [0.2, 0.09], [0.34, 0.12], [0.48, 0.24], [0.64, 0.22], [0.74, 0.001]], 12);
  });
};

const SPONGE = ['#7a3f22', '#f4dcae', '#c23048', '#7a3f22', '#f4dcae'] as const;
/** A tier of the cake: layers of sponge, cream on top that runs down, and cherries around it. */
const tier = (top: boolean): PieceMaker => (solid, { random }) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const icing = tone(top ? '#d8909f' : '#d6c3a8');
  const [wall, cap] = boulder(w, d, tall, (deep, _p, out) => out.copy(tone(nth(SPONGE, Math.floor((deep / tall) * 4.6)))), (_p, out) => out.copy(icing), { square: 7, bulge: 0.03, rough: 0.05, edge: 0.18, sides: 56 });
  const g = group(part(wall, 'cap', 'matt'), part(cap, 'cap', 'matt'));
  g.add(made((bench) => {
    const cream = bench('cap|matt');
    const edge = (a: number, out: number): [number, number] => {
      const r = (Math.abs(Math.cos(a) / (w + out)) ** 7 + Math.abs(Math.sin(a) / (d + out)) ** 7) ** (-1 / 7);
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const count = Math.round((w + d) * 3.4);
    for (const i of each(count)) {
      const [x, z] = edge((i / count) * TAU, 0.02);
      const run = random.range(0.25, 0.85) * tall;
      cream.tube([[x, -0.06, z], [x * 1.012, -run * 0.6, z * 1.012], [x * 1.01, -run, z * 1.01]], (t) => 0.17 + 0.05 * Math.sin(t * Math.PI), 7, icing);
    }
    // Dollops of cream with cherries, only at the corners and along the sides: the middle is for her feet.
    const spots = Math.round((w + d) * 1.1);
    for (const i of each(spots)) {
      const [x, z] = edge(((i + 0.5) / spots) * TAU, -0.32);
      if (Math.abs(x) < 1.7 && Math.abs(z) > d - 0.9) continue;
      cream.lathe([x, 0, z], [0, 1, 0], [[0, 0.3], [0.12, 0.27], [0.2, 0.17], [0.27, 0.001]], 9, CREAM[3] as Tone, (_t, a) => 1 + 0.12 * Math.sin(a * 6));
      bench('skin').ball(x, 0.33, z, 0.16, RED[3] as Tone, 9, 7);
    }
    if (!top) return;
    // Nimrod himself in marzipan, one foot on a sugar mouse.
    const [x, z] = [-w + 0.75, -d + 0.9];
    const m = bench('skin');
    m.lathe([x, 0, z], [0, 1, 0], [[0, 0.24], [0.5, 0.17], [0.9, 0.27], [1.25, 0.2], [1.34, 0.08]], 9, RED[1] as Tone);
    m.ball(x, 1.56, z, [0.18, 0.25, 0.18], CREAM[2] as Tone, 9, 7);
    m.lathe([x, 1.7, z], [0, 1, 0], [[0, 0.34], [0.04, 0.34], [0.05, 0.18], [0.3, 0.14], [0.34, 0.001]], 10, GREEN[1] as Tone);
    m.tube([[x + 0.12, 1.82, z], [x + 0.3, 2.16, z - 0.05]], 0.035, 5, BRASS[1] as Tone);
    for (const s of [-1, 1]) m.tube([[x, 1.5, z + 0.16], [x + s * 0.24, 1.44, z + 0.18], [x + s * 0.3, 1.58, z + 0.16]], 0.035, 5, DARK[2] as Tone);
    m.ball(x + 0.42, 0.13, z + 0.15, [0.24, 0.13, 0.15], GAY[7] as Tone, 9, 6);
  }));
  return g;
};
export const cake = tier(false);
export const caketop = tier(true);

/** The surface of jelly: light goes through it, and it glistens. */
function quivering(): string {
  const { uFinishA, uFinishB } = surface('cap', 'jelly').uniforms as Record<string, THREE.IUniform>;
  uFinishA?.value.set(70, 1.6, 0.35, 0.1);
  uFinishB?.value.set(0.9, 0.7, 0);
  return 'jelly';
}

/** Raspberry jelly out of a fluted mould, on a silver plate. */
export const jelly: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const tall = 1.1;
  const deep = new THREE.Color('#b0122e');
  const bright = new THREE.Color('#f04a62');
  const g = made((bench) => {
    const m = bench(`cap|${quivering()}`);
    const flute = (_t: number, a: number): number => 1 + 0.07 * Math.abs(Math.cos(a * 7)) - 0.03;
    m.lathe([0, -tall, 0], [0, 1, 0], [[0, r * 1.16], [0.25, r * 1.14], [0.5, r * 1.02], [0.56, r * 0.97], [0.9, r * 0.95], [1.04, r * 0.88], [1.1, r * 0.72]], 56, (t) => (t < 0.4 ? deep : bright), flute);
    m.lathe([0, 0, 0], [0, 1, 0], [[-0.001, r * 0.73], [0, r * 0.4], [0.001, 0.001]], 56, bright);
    shiny(bench('metal'), [0, -tall - 0.1, 0], [[0, r * 1.1], [0.04, r * 1.42], [0.12, r * 1.44], [0.1, r * 1.2]], 32);
    for (const i of each(7)) {
      const a = (i / 7) * TAU + 0.3;
      bench('cap|matt').lathe([Math.cos(a) * r * 1.27, -tall + 0.02, Math.sin(a) * r * 1.27], [0, 1, 0], [[0, 0.26], [0.12, 0.23], [0.2, 0.13], [0.26, 0.001]], 9, CREAM[3] as Tone, (_t, b) => 1 + 0.12 * Math.sin(b * 6));
    }
  });
  return g;
};

/** A loaf like a wall, baked for a whole hunting party. */
export const loaf: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const [wall, cap] = boulder(w, d, tall, (deep, place, out) => mottled(out, tone(deep < 0.5 ? '#b8702c' : '#d89a50'), place, 0.16, 0.8), (place, out) => mottled(out, tone('#a85c22'), place, 0.16, 0.8), { square: 5, bulge: 0.2, rough: 0.05, edge: 0.45, sides: 60 });
  const g = group(part(wall, 'cap', 'matt'), part(cap, 'cap', 'matt'));
  g.add(made((bench) => {
    const m = bench('cap|matt');
    for (const i of each(Math.round(w * 1.1))) {
      const x = -w + 1 + i * 1.8;
      m.tube([[x - 0.35, 0.02, d * 0.7], [x, 0.07, 0], [x + 0.35, 0.02, -d * 0.7]], (t) => 0.2 * Math.sin(t * Math.PI) + 0.04, 7, tone('#f0cc90'));
    }
    shiny(bench('metal'), [0, -tall - 0.02, 0], [[0, 0.1], [0.02, 0.2]], 8);
  }));
  return g;
};

// -------------------------------------------------------------------------------------- lights

/** A candelabrum on the table: she climbs its stem. The candle in the middle has burnt down, so that there is room for her. */
export const candelabra: PieceMaker = (solid) => {
  const r = solid.halfS;
  const tall = solid.top - solid.bottom;
  const places: [number, number, number, number][] = [];
  const g = made((bench) => {
    const m = bench('gold');
    const line = curved([[0, r * 2.4], [0.14, r * 2.35], [0.34, r * 1.5], [0.7, r * 0.8], [1.3, r * 0.6], [1.7, r * 1.15], [1.95, r * 1.2], [2.3, r * 0.65], [tall * 0.46, r * 0.72], [tall * 0.52, r * 1.05], [tall * 0.56, r * 1.25], [tall * 0.6, r * 1.05], [tall * 0.66, r * 0.7], [tall - 0.9, r * 0.6], [tall - 0.35, r * 1], [tall - 0.08, r * 1.66], [tall, r * 1.7], [tall, 0.001]]);
    m.lathe([0, -tall, 0], [0, 1, 0], line, 24, (t) => nth(BRASS, [1, 0, 1, 2, 0, 1, 3, 1, 0][Math.floor(t * 8.9)] as number));
    // Arms to the sides and to the back.
    for (const a of [-0.5, 0.55, Math.PI - 0.55, Math.PI + 0.5]) {
      const [cos, sin] = [Math.cos(a), -Math.abs(Math.sin(a)) * 0.8];
      const y = -tall * 0.42;
      const end: Point = [cos * 1.75, y + 0.9, sin * 1.75];
      m.tube([[cos * r * 0.8, y, sin * r * 0.8], [cos * 1, y - 0.42, sin * 1], [cos * 1.6, y - 0.1, sin * 1.6], end], 0.1, 7, BRASS[0] as Tone);
      m.lathe([end[0], end[1] - 0.05, end[2]], [0, 1, 0], [[0, 0.1], [0.08, 0.34], [0.14, 0.32], [0.16, 0.12]], 12, BRASS[1] as Tone);
      const [x, top, z] = candle(bench('cap|matt'), end[0], end[1] + 0.08, end[2], 0.85, 0.14);
      places.push([x, top, z, 0.75]);
    }
  });
  g.add(flames(places));
  return g;
};


/** A great chandelier: a dish of brass, candles around it, and chains that meet above. */
export const lustre: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const count = Math.round(r * 3.4);
  const places: [number, number, number, number][] = [];
  const hook = r * 1.35 + 2.4;
  const g = made((bench) => {
    const m = bench('gold');
    const rings = [0.001, 0.2, 0.34, 0.36, 0.6, 0.62, 0.86, 0.95, 1.05];
    m.lathe([0, 0, 0], [0, -1, 0], rings.map((k): [number, number] => [k > 1 ? 0.1 : 0, r * k]), 40, (_t, i) => nth([1, 0, 2, 1, 0, 2, 1, 3, 0].map((n) => nth(BRASS, n)), i));
    m.lathe([0, -0.1, 0], [0, -1, 0], [[0, r * 1.05], [0.35, r * 1.07], [0.5, r * 0.98], [0.62, r * 0.7], [0.95, r * 0.5], [1.25, r * 0.22], [1.5, r * 0.2], [1.8, r * 0.09], [2.1, r * 0.12], [2.4, 0.001]], 40, (t, i) => nth(BRASS, i % 3 === 0 ? 2 : t > 0.5 ? 1 : 0));
    for (const i of each(count)) {
      const a = ((i + 0.5) / count) * TAU;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const out = r * 1.05;
      const cup: Point = [cos * (out + 0.72), 0.12, sin * (out + 0.72)];
      m.tube([[cos * out, -0.3, sin * out], [cos * (out + 0.4), -0.62, sin * (out + 0.4)], [cos * (out + 0.75), -0.4, sin * (out + 0.75)], cup], 0.075, 6, BRASS[0] as Tone);
      m.lathe([cup[0], cup[1] - 0.02, cup[2]], [0, 1, 0], [[0, 0.07], [0.07, 0.28], [0.13, 0.26], [0.14, 0.1]], 10, BRASS[1] as Tone);
      const [x, y, z] = candle(bench('cap|matt'), cup[0], cup[1] + 0.06, cup[2], 0.72 + 0.14 * ((i * 7) % 3), 0.12);
      places.push([x, y, z, 0.7]);
      // Drops of glass below.
      bench('glass').lathe([cos * out, -0.62, sin * out], [0, -1, 0], [[0, 0.02], [0.2, 0.09], [0.36, 0.1], [0.5, 0.001]], 6, CREAM[1] as Tone);
    }
    // Four chains go up to a crown.
    const iron = bench('metal');
    for (const i of each(4)) {
      const a = ((i + 0.5) / 4) * TAU;
      iron.tube([[Math.cos(a) * r * 0.94, 0, Math.sin(a) * r * 0.94], [Math.cos(a) * r * 0.5, hook * 0.42, Math.sin(a) * r * 0.5], [Math.cos(a) * 0.3, hook, Math.sin(a) * 0.3]], 0.07, 5, BRASS[2] as Tone);
    }
    m.lathe([0, hook - 0.3, 0], [0, 1, 0], [[0, 0.3], [0.2, 0.62], [0.5, 0.5], [0.62, 0.7], [0.7, 0.4], [1.1, 0.16], [1.2, 0.001]], 14, BRASS[1] as Tone);
  });
  g.add(flames(places));
  const rope = made((bench) => bench('cloth').tube([[0, 0, 0], [0, 6, 0], [0, 26, 0]], 0.1, 6, RED[1] as Tone, { caps: false }));
  rope.position.y = hook + 0.8;
  return hung(g, rope, 13);
};

// ------------------------------------------------------------------------------------- trophies

/** A button for an eye, sewn on with thread. */
function button(m: Mesher, at: Point, out: Point, r: number, color: Tone): void {
  m.lathe(at, out, [[-0.05, r], [0.08, r], [0.12, r * 0.86], [0.07, r * 0.66], [0.07, 0.001]], 14, color);
}

/** An elk of papier mâché: its antlers are as wide as a dance floor. It nods when one stands on them. Its neck comes from the wall on the left. */
export const elk: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const paper = patchwork(0);
  const g = made((bench) => {
    const m = bench(`skin|${paper}`);
    const plain = bench('skin');
    // Two shovels side by side, level on top, with fingers around their outer edge.
    for (const s of [-1, 1]) {
      const outline: [number, number][] = [[-w, 0.12], [-w * 0.4, 0.05], [w * 0.5, 0.05], [w, 0.4], [w + 0.1, d * 0.55], [w * 0.7, d], [0, d + 0.15], [-w * 0.6, d * 0.92], [-w - 0.1, d * 0.5]];
      const middle: Point = [0, 0, s * d * 0.5];
      const face = (y: number, up: number, light: number): void => {
        const c = m.vertex(middle[0], y, middle[2], 0, up, 0, middle[0], middle[2], WHITE, light);
        const rim = outline.map(([x, z]) => m.vertex(x, y, s * z, 0, up, 0, x, s * z, WHITE, light * 0.92));
        outline.forEach((_p, i) => {
          const [a, b] = [rim[i] as number, rim[(i + 1) % rim.length] as number];
          if (s * up > 0) m.triangle(c, b, a);
          else m.triangle(c, a, b);
        });
      };
      face(0, 1, 1.05);
      face(-0.5, -1, 0.7);
      m.tube(outline.map(([x, z]): Point => [x, -0.25, s * z]), 0.27, 8, WHITE, { closed: true });
      for (const [i, [x, z]] of outline.entries()) {
        if (i < 3) continue;
        const len = Math.hypot(x, z - d * 0.5) || 1;
        const [ox, oz] = [x / len, (z - d * 0.5) / len];
        m.tube([[x, -0.2, s * z], [x + ox * 0.8, 0.15, s * (z + oz * 0.8)], [x + ox * 1.35, 0.95, s * (z + oz * 1.35)]], (t) => 0.32 * (1 - 0.72 * t), 8, WHITE);
      }
      // The stem that grows out of the head.
      m.tube([[-w + 0.6, -3.1, s * 0.75], [-w - 0.5, -1.7, s * 1.7], [-w * 0.55, -0.4, s * 2]], (t) => 0.42 + 0.16 * t, 9, WHITE);
      // Ears.
      m.tube([[-w - 0.4, -3, s * 0.95], [-w - 0.7, -2.8, s * 1.9], [-w - 0.4, -3.1, s * 2.7]], (t) => 0.36 * Math.sin(0.4 + t * 2.5) + 0.05, 8, WHITE);
      button(plain, [-w + 1.15, -3.55, s * 0.98], [0.25, 0.1, s], 0.3, CREAM[1] as Tone);
      button(plain, [-w + 1.25, -3.55, s * 1.08], [0.25, 0.1, s], 0.17, IRON[2] as Tone);
      plain.ball(-w + 4.35, -4.35, s * 0.5, [0.16, 0.2, 0.12], DARK[2] as Tone, 7, 5);
    }
    // Head and muzzle look into the hall, and the neck comes out of its shield.
    m.tube([[-w - 0.8, -3.6, 0], [-w + 0.6, -3.5, 0], [-w + 2, -3.9, 0], [-w + 3.4, -4.5, 0], [-w + 4.5, -4.8, 0]], (t) => nth([1.05, 1.18, 0.98, 1.02, 0.72], Math.round(t * 4)), 14, WHITE);
    plain.ball(-w + 3.9, -4.75, 0, [1.1, 0.9, 1.05], CREAM[0] as Tone, 14, 10);
    plain.tube(each(7).map((i): Point => [-w + 4.3 + 0.62 * Math.cos((i / 6 - 0.5) * 1.6), -5.05 - 0.12 * Math.sin((i / 6) * Math.PI), (i / 6 - 0.5) * 1.3]), 0.05, 5, DARK[1] as Tone);
    m.tube([[-w - 0.3, -3.9, 0], [-w - 2.6, -4.7, 0], [-w - 5.4, -5, 0], [-w - 7.6, -5, 0]], (t) => 1.25 + 0.75 * t, 14, WHITE);
    // His beard.
    plain.tube([[-w + 1.9, -4.7, 0], [-w + 1.8, -5.7, 0], [-w + 2.1, -6.6, 0]], (t) => 0.42 * (1 - 0.8 * t), 7, RED[3] as Tone);
  });
  return g;
};

/** A stag of papier mâché on the right wall. Somebody has thrown a blanket over his antlers. */
export const stag: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const paper = patchwork(1);
  const g = made((bench) => {
    const m = bench(`skin|${paper}`);
    const plain = bench('skin');
    const horn = bench('skin');
    const bone = CREAM[2] as Tone;
    for (const s of [-1, 1]) {
      horn.tube([[w - 0.5, -3.4, s * 0.6], [w + 0.2, -1.9, s * 2.1], [w * 0.5, -0.75, s * (d - 0.6)], [-w * 0.6, -0.55, s * (d - 0.3)], [-w - 0.8, 0.9, s * (d - 0.2)]], (t) => 0.36 - 0.24 * t, 9, bone);
      for (const [x, y, z, up] of [[w * 0.9, -1.3, d - 1, 2.4], [w * 0.3, -0.7, d - 0.5, 2.2], [-w * 0.35, -0.6, d - 0.35, 2]] as const) horn.tube([[x, y, s * z], [x - 0.1, y + up * 0.55, s * (z + 0.5)], [x - 0.5, y + up, s * (z + 0.62)]], (t) => 0.25 * (1 - 0.75 * t), 8, bone);
      m.tube([[w - 0.1, -3.4, s * 0.8], [w + 0.2, -3.2, s * 1.7], [w - 0.1, -3.4, s * 2.4]], (t) => 0.32 * Math.sin(0.4 + t * 2.5) + 0.05, 8, WHITE);
      button(plain, [w - 1.35, -3.75, s * 0.78], [-0.3, 0.12, s], 0.27, CREAM[1] as Tone);
      button(plain, [w - 1.42, -3.75, s * 0.88], [-0.3, 0.12, s], 0.16, IRON[2] as Tone);
    }
    // Long face, and a neck that swings down to its shield.
    m.tube([[w + 0.4, -3.6, 0], [w - 0.8, -3.7, 0], [w - 2.2, -4.4, 0], [w - 3.5, -5.2, 0]], (t) => nth([1, 1.02, 0.78, 0.5], Math.round(t * 3)), 13, WHITE);
    plain.ball(w - 3.7, -5.3, 0, [0.58, 0.5, 0.56], CREAM[1] as Tone, 12, 9);
    plain.ball(w - 4.15, -5.05, 0, [0.2, 0.18, 0.26], IRON[2] as Tone, 9, 7);
    m.tube([[w + 0.1, -4, 0], [w + 2.4, -5.3, 0], [w + 5.2, -5.8, 0], [w + 7.6, -5.8, 0]], (t) => 1 + 0.85 * t, 13, WHITE);
  });
  // The blanket.
  const cloth = tartan('green', '#1f5a40', '#a02030', '#f0c840', 4);
  const [wall, cap] = boulder(w, d, 0.5, (_d, _p, out) => out.copy(WHITE), (_p, out) => out.copy(WHITE), { square: 8, bulge: 0.02, rough: 0.03, edge: 0.2, sides: 44 });
  g.add(part(wall, 'cloth', cloth), part(cap, 'cloth', cloth));
  g.add(made((bench) => {
    const folds = bench(`cloth|${cloth}`);
    hanging(folds, -w + 0.2, w - 0.2, -2.3, -0.2, d, WHITE, { folds: 5, deep: 0.12 });
    fringe(bench('cloth'), [-w + 0.2, -2.3, d], [w - 0.2, -2.3, d], 0.3, 0.26);
  }));
  return g;
};

/** A roast on its dish and jugs, for the sideboards. Its foot is at the origin. */
export function jug(m: Mesher, x: number, y: number, z: number, size: number, color: Tone): void {
  m.lathe([x, y, z], [0, 1, 0], [[0, 0.5], [0.1, 0.62], [0.6, 0.72], [1, 0.5], [1.3, 0.36], [1.5, 0.44], [1.46, 0.36], [1.2, 0.3]].map(([h, r]) => [(h as number) * size, (r as number) * size]), 14, color);
  m.tube([[x + 0.34 * size, y + 1.3 * size, z], [x + 0.95 * size, y + 1.2 * size, z], [x + 0.62 * size, y + 0.5 * size, z]], 0.07 * size, 6, color);
}

