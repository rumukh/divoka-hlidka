import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { Scatter, transform } from '../../scatter';
import { type Bench, block, circle, forge, plate } from '../../scenes/town-kit';
import { dress } from '../../surface';
import { horn, lantern, roundWindow } from '../houses';
import { barrel, basket, BREADS, CREAM, crate, loaf, PLANK, pretzel, STRIPES } from '../market';
import { tone } from '../shapes';
import { DUSK, inPicture, MARKET_DAY, paintHouse } from '../town';
import { made } from './square-stalls';

/** Places of the little town that are only here once: the castle above it, the bakery, the branch of the post, and what stands around at a flea market. */

const STONE = tones('#d8c8ae', '#c8b698', '#e4d6be', '#b8a68a');
const IRON = new THREE.Color('#4a4650');
const GOLD = new THREE.Color('#e4ae44');
const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------------ the castle

const DUSKY = new THREE.Color('#2c3a4c');

/** The hill with the castle, for the distance: golden trees all over it, dark ones at night, simple ones if it is `light`. Its origin is the foot of the hill, its front looks to +Z. */
export function castleHill(assets: Assets, light: boolean, seed = 'hill', night = false): THREE.Group {
  const random = new Random(seed);
  const root = new THREE.Group();
  const [wide, deep, high] = [235, 130, 48];
  const height = (x: number, z: number): number => {
    const r = Math.hypot(x / wide, z / deep);
    if (r >= 1) return -6;
    // Level at the top, where the castle stands.
    const t = Math.min(1, Math.max(0, (1 - r) / 0.62));
    return high * t * t * (3 - 2 * t) + fbm(x * 0.02, 3, z * 0.02, 3) * 14 * Math.min(1, r * 2.2) * (1 - r);
  };
  root.add(
    made((bench) => {
      const m = bench('moss');
      const [cols, rows] = [44, 26];
      const color = new THREE.Color();
      const first = m.size;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const [x, z] = [((i / cols) * 2 - 1) * wide, ((j / rows) * 2 - 1) * deep];
        const y = height(x, z);
        const [dx, dz] = [height(x + 2, z) - height(x - 2, z), height(x, z + 2) - height(x, z - 2)];
        const n = new THREE.Vector3(-dx / 4, 1, -dz / 4).normalize();
        color.set(fbm(x * 0.03, 9, z * 0.03, 3) > 0 ? '#a08a3c' : '#6f7f3c');
        if (night) color.lerp(DUSKY, 0.72);
        m.vertex(x, y, z, n.x, n.y, n.z, x, z, color, 1);
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const q = first + j * (cols + 1) + i;
        m.triangle(q, q + cols + 1, q + 1);
        m.triangle(q + 1, q + cols + 1, q + cols + 2);
      }
    }),
  );
  const trees = new Scatter(assets, 1e6, 1e6, 1e6);
  const leaves = night ? ['#4a5a4a', '#5a5a42', '#3e5248', '#56604a'] : ['#d8a02e', '#c8842a', '#b0562a', '#a8963a', '#7f8f42', '#c89a34'];
  for (let i = 0; i < 1100; i++) {
    const a = random.range(0, TAU);
    const r = Math.sqrt(random.range(0.02, 0.97));
    const [x, z] = [Math.cos(a) * r * wide, Math.sin(a) * r * deep];
    // Behind the castle nobody sees them, and in front of it they would hide it.
    if (z < -deep * 0.3 || (Math.abs(x + 6) < 66 && z > -40 && z < 46)) continue;
    const spruce = random.next() < 0.2;
    trees.add(light ? (spruce ? 'spruce_far' : 'round_far') : spruce ? 'spruce_lod' : random.pick(['linden_lod', 'oak_lod']), 0, transform(x, height(x, z) - 0.6, z, random.range(0, TAU), random.range(0.62, 1)), { color: new THREE.Color(spruce ? (night ? '#3a5248' : '#5f7a50') : random.pick(leaves)), ...(spruce ? {} : { variant: 'dry' }) });
  }
  trees.build(undefined, false);
  trees.update(0);
  inPicture(trees.group);
  root.add(trees.group);
  const castle = dress(assets.clone(paintHouse(assets, 'castle', night ? { ...DUSK, lit: 0.9, glow: 1.2 } : { ...MARKET_DAY, lit: 0.1 }, '#f2e4c8', '#c05a3c')));
  castle.position.set(-6, high - 6, -4);
  castle.scale.setScalar(1.3);
  root.add(castle);
  return root;
}

// ------------------------------------------------------------------------------------ the bakery

/** The front of the bakery for a house wall at z = 0: an arch into the warm bakehouse, trays, and a golden pretzel as large as a cart wheel. */
export function bakeryFront(): THREE.Group {
  return made((bench) => {
    const stone = bench('plaster');
    const [half, spring] = [3, 3.4];
    // The bakehouse behind the arch: dark walls, a shelf with loaves, and the fire in the oven.
    const wall = tone('#6a3c22');
    stone.quad([[-half, 0, 0.12], [half, 0, 0.12], [half, spring + half, 0.12], [-half, spring + half, 0.12]], wall, [0.7, 0.7, 0.32, 0.32]);
    const glow = bench('window');
    const fire = circle(0, 1.5, 1.25, 20).map(([x, y]) => [x, Math.max(0.8, y)] as const);
    plate(stone, circle(0, 1.5, 1.75, 22).map(([x, y]) => [x, Math.max(0.3, y)] as const), 0.2, 0.06, tone('#b0603a'));
    plate(glow, fire, 0.26, 0.04, tone('#ff9a2e'), 0.95);
    for (const [y, n] of [[3.9, 5], [5, 3]] as const) {
      bench('wood').beam([-n * 0.42, y - 0.06, 0.4], [n * 0.42, y - 0.06, 0.4], 0.12, 0.6, PLANK[1] as Tone, 0.02);
      for (let i = 0; i < n; i++) loaf(bench('skin'), (i - (n - 1) / 2) * 0.8, y, 0.42, 0.72, BREADS[i % 4] as Tone);
    }
    // Posts and arch of light stone.
    for (const s of [-1, 1]) {
      block(stone, s * (half + 0.4), 0, 0.5, 0.9, spring, 1.1, STONE[0] as Tone, 0.12);
      block(stone, s * (half + 0.4), 0, 0.55, 1.2, 0.6, 1.4, STONE[1] as Tone, 0.12);
      block(stone, s * (half + 0.4), spring - 0.2, 0.55, 1.2, 0.4, 1.3, STONE[2] as Tone, 0.1);
    }
    const n = 11;
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(Math.PI * i) / n + 0.02, (Math.PI * (i + 1)) / n - 0.02];
      const at = (a: number, r: number, z: number): Point => [Math.cos(a) * r, spring + Math.sin(a) * r, z];
      const color = STONE[i % 3] as Tone;
      stone.quad([at(a1, half - 0.02, 1.02), at(a0, half - 0.02, 1.02), at(a0, half + 0.86, 1.02), at(a1, half + 0.86, 1.02)], color, i === 5 ? 1.15 : 1);
      stone.quad([at(a0, half - 0.02, 0.1), at(a0, half - 0.02, 1.02), at(a1, half - 0.02, 1.02), at(a1, half - 0.02, 0.1)], color, 0.7);
      stone.quad([at(a0, half + 0.86, 1.02), at(a0, half + 0.86, 0), at(a1, half + 0.86, 0), at(a1, half + 0.86, 1.02)], color, 1.05);
    }
    // The sign: a pretzel on an iron arm.
    pretzel(bench('gold'), 0, 9.1, 2.6, 1.7, GOLD);
    bench('metal').tube([[0, 10.9, 0], [0, 11.1, 1.6], [0, 10.7, 2.7]], 0.12, 7, IRON);
    bench('metal').tube([[0, 9.4, 0], [0, 10.3, 0.9], [0, 11, 1.5]], 0.09, 6, IRON);
    // A striped awning over a table with bread on each side.
    for (const s of [-1, 1]) {
      const x = s * 6.1;
      awningAt(bench, x);
      block(bench('wood'), x, 0, 1.4, 3.4, 1.9, 1.3, PLANK[0] as Tone, 0.06);
      block(bench('wood'), x, 1.9, 1.4, 3.7, 0.14, 1.6, PLANK[3] as Tone, 0.04);
      for (let i = 0; i < 4; i++) loaf(bench('skin'), x - 1.2 + i * 0.8, 2.05, 1.2 + (i % 2) * 0.4, 0.8, BREADS[(i + 1) % 4] as Tone, 0.4 * (i % 3));
      for (let i = 0; i < 3; i++) pretzel(bench('skin'), x - 0.9 + i * 0.9, 2.95, 0.7, 0.34, BREADS[i % 2] as Tone);
    }
    // Flour sacks at the door.
    for (const [x, z, k] of [[4.4, 2.2, 1], [-4.5, 2.3, 0.86]] as const) bench('cloth').lathe([x, 0, z], [0, 1, 0], [[0, 0.7 * k], [0.12, 0.86 * k], [0.9 * k, 0.9 * k], [1.5 * k, 0.6 * k], [1.66 * k, 0.32 * k], [1.9 * k, 0.5 * k], [1.92 * k, 0.001]], 14, tone('#efe6d6'), (t, a) => 1 + 0.04 * Math.sin(a * 6 + t * 5));
  });
}

/** A small striped roof whose middle is at `x`. */
function awningAt(bench: Bench, x: number): void {
  const m = bench('cloth');
  const [a, b] = STRIPES.red as readonly [string, string];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const [x0, x1] = [x - 2 + (i * 4) / n, x - 2 + ((i + 1) * 4) / n];
    const color = tone(i % 2 ? b : a);
    m.quad([[x0, 4.1, 2.9], [x1, 4.1, 2.9], [x1, 5.2, 0.05], [x0, 5.2, 0.05]], color, [0.95, 0.95, 1.05, 1.05]);
    m.quad([[x0, 3.6, 2.94], [x1, 3.6, 2.94], [x1, 4.1, 2.9], [x0, 4.1, 2.9]], color, 0.88);
  }
}

// ------------------------------------------------------------------------------ branch of the post

/** An advertising column in which the post has a branch: a round door, windows, a letter box, and the golden horn on its roof. Looks to +Z. */
export function postColumn(): { root: THREE.Group; lamps: THREE.Vector3[] } {
  const r = 3.3;
  const root = made((bench) => {
    const m = bench('plaster');
    m.lathe([0, 0, 0], [0, 1, 0], [[0, r + 0.7], [0.5, r + 0.72], [0.62, r + 0.35], [1, r + 0.2]], 40, (_t, i) => STONE[i % 3] as Tone);
    m.lathe([0, 1, 0], [0, 1, 0], [[0, r], [8.4, r]], 40, tone('#f2e2bd'));
    for (const y of [1, 9.2]) bench('wood').lathe([0, y, 0], [0, 1, 0], [[0, r + 0.1], [0.06, r + 0.26], [0.36, r + 0.26], [0.42, r + 0.1]], 40, tone('#24407e'));
    // A roof like a bell, with scales, and a brim.
    bench('roof').lathe([0, 9.6, 0], [0, 1, 0], [[-0.1, r + 1.15], [0.1, r + 1.2], [0.5, r + 0.7], [1.5, r * 0.86], [2.6, r * 0.62], [3.6, r * 0.3], [4.1, r * 0.2], [4.6, 0.001]], 40, (_t, i) => (i < 2 ? tone('#f4b52c') : tone(i % 2 ? '#2f55a4' : '#3a64b8')), (t, a) => 1 + 0.018 * Math.cos(a * 20) * (t < 0.7 ? 1 : 0));
    bench('gold').ball(0, 14.3, 0, 0.4, GOLD, 12, 9);
    // Posters all around: a tuba, a cheese, a fish, a wheel of the fair.
    const cloth = bench('cloth');
    const curved = (a: number, y: number, w: number, h: number, color: Tone, out = 0.05): void => {
      const n = 6;
      for (let i = 0; i < n; i++) {
        const [a0, a1] = [a - w / 2 + (w * i) / n, a - w / 2 + (w * (i + 1)) / n];
        const at = (b: number, up: number): Point => [Math.sin(b) * (r + out), up, Math.cos(b) * (r + out)];
        cloth.quad([at(a0, y), at(a1, y), at(a1, y + h), at(a0, y + h)], color, 1);
      }
    };
    const papers: readonly (readonly [a: number, y: number, w: number, h: number, paper: string, ink: string, kind: number])[] = [[0.98, 2.2, 0.52, 3.2, '#c8303a', '#f8d878', 0], [1.62, 2.8, 0.58, 3.8, '#f4d264', '#c8502a', 1], [-0.98, 2.4, 0.5, 3, '#2f6fae', '#fdf0d0', 2], [-1.6, 2.2, 0.56, 4.2, '#f7ead0', '#2f55a4', 3], [2.4, 2.4, 0.6, 3.4, '#3f8f6a', '#f8e4a8', 1], [-2.4, 2.8, 0.6, 3.4, '#e88a2e', '#7a2f3a', 0], [3.1, 2.2, 0.55, 4, '#8f4a8a', '#f8d878', 2], [0.86, 6, 0.46, 2.2, '#f7ead0', '#c8303a', 1], [-0.84, 6, 0.46, 2.4, '#f4b52c', '#24407e', 3]];
    for (const [a, y, w, h, paper, ink, kind] of papers) {
      curved(a, y, w, h, tone(paper));
      curved(a, y + h * 0.82, w * 0.78, h * 0.1, tone(ink), 0.07);
      curved(a, y + h * 0.08, w * 0.78, h * 0.05, tone(ink), 0.07);
      curved(a, y + h * 0.17, w * 0.5, h * 0.04, tone(ink), 0.07);
      const middle = y + h * 0.5;
      const size = Math.min(w * r, h) * 0.3;
      const at = (dx: number, dy: number, out: number): Point => { const b = a + dx / r; return [Math.sin(b) * (r + out), middle + dy, Math.cos(b) * (r + out)]; };
      const draw = (points: readonly (readonly [number, number])[], thick: number): void => cloth.tube(points.map(([x, up]) => at(x * size, up * size, 0.08)), thick * size, 5, tone(ink));
      if (kind === 0) {
        draw(circle(0, -0.2, 0.55, 14).map(([x, up]) => [x, up] as const), 0.13);
        draw([[0.5, -0.4], [0.62, 0.5], [0.5, 1.1]], 0.2);
        draw([[0.05, 1.15], [0.95, 1.15]], 0.12);
      } else if (kind === 1) {
        draw([[-0.9, -0.5], [0.9, -0.5], [0.9, 0.1], [-0.9, 0.1], [-0.9, -0.5]], 0.12);
        draw([[-0.9, 0.1], [0.5, 0.7], [0.9, 0.1]], 0.12);
        for (const [x, up] of [[-0.4, -0.2], [0.2, -0.25], [0.6, -0.12]] as const) cloth.ball(...at(x * size, up * size, 0.08), 0.13 * size, tone(ink), 7, 5);
      } else if (kind === 2) {
        draw([[-0.9, 0], [-0.2, 0.5], [0.6, 0], [1, 0.4], [1, -0.4], [0.6, 0], [-0.2, -0.5], [-0.9, 0]], 0.1);
        cloth.ball(...at(-0.5 * size, 0.1 * size, 0.08), 0.1 * size, tone(ink), 7, 5);
      } else {
        draw([...circle(0, 0, 0.85, 18).map(([x, up]) => [x, up] as const), [0.85, 0]], 0.09);
        for (let i = 0; i < 4; i++) draw([[-0.85 * Math.cos(i * 0.785), -0.85 * Math.sin(i * 0.785)], [0.85 * Math.cos(i * 0.785), 0.85 * Math.sin(i * 0.785)]], 0.06);
      }
    }
    // A round door over two steps, and the letter box beside it.
    const wood = bench('wood');
    for (let i = 0; i < 3; i++) block(bench('plaster'), 0, i * 0.34, r + 1.7 - i * 0.42, 3.4 - i * 0.3, 0.34, 1.2, STONE[(i + 1) % 3] as Tone, 0.08);
    for (let i = 0; i < 6; i++) {
      const x = -1.05 + i * 0.42;
      const high = 1.7 + Math.sqrt(Math.max(0, 1.3 ** 2 - x * x));
      block(wood, x, 1.05, r + 0.12, 0.4, high, 0.2, tone(i % 2 ? '#e2701e' : '#ea8030'), 0.04, i);
    }
    wood.tube([[-1.35, 1, r + 0.2], [-1.35, 2.7, r + 0.2], [-0.96, 3.66, r + 0.2], [0, 4.1, r + 0.24], [0.96, 3.66, r + 0.2], [1.35, 2.7, r + 0.2], [1.35, 1, r + 0.2]], 0.17, 8, tone('#24407e'));
    bench('gold').ball(0.8, 2.3, r + 0.34, 0.11, GOLD, 8, 6);
    block(bench('metal'), 2.5, 1.9, r - 0.72, 1.1, 1.5, 0.7, tone('#f4b52c'), 0.14);
    block(bench('metal'), 2.5, 2.96, r - 0.35, 0.74, 0.12, 0.08, tone('#2a2420'), 0.02);
    // A sign of boards over the door.
    block(wood, 0, 6.5, r + 0.3, 3.7, 1.5, 0.2, tone('#24407e'), 0.08);
    block(wood, 0, 6.62, r + 0.42, 3.42, 1.26, 0.06, tone('#f4b52c'), 0.05);
  });
  const sign = horn(0.72);
  sign.position.set(0, 7.2, r + 0.62);
  root.add(sign);
  const top = horn(1.3);
  top.position.set(0, 15.6, 0);
  root.add(top);
  for (const s of [-1, 1]) {
    const window = roundWindow(0.62, { frame: '#24407e', box: true });
    window.position.set(s * Math.sin(0.42) * (r + 0.1), 5.2, Math.cos(0.42) * (r + 0.1));
    window.rotation.y = s * 0.42;
    root.add(window);
  }
  const lamps: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    const light = lantern({ size: 1.5 });
    light.position.set(s * 1.95, 5, r + 0.5);
    root.add(light);
    lamps.push(new THREE.Vector3(s * 1.95, 4.5, r + 0.7));
  }
  return { root, lamps };
}

// --------------------------------------------------------------------------- things that stand around

/** Old things of the flea market: a gramophone, a clock, a mirror, chairs, a rocking horse, a globe, carpets. `kind`: 0 to 6. */
export const JUNK = 7;
export function junk(assets: Assets, kind: number): string {
  return forge(assets, `market_junk_${kind}`, (bench) => {
    const wood = bench('wood');
    const [brown, red, light] = tones('#8a5a3a', '#a8482e', '#c99a5a') as [Tone, Tone, Tone];
    switch (kind) {
      case 0:
        // A gramophone on a little table.
        block(wood, 0, 0, 0, 1.8, 0.16, 1.8, brown, 0.05);
        for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]] as const) wood.beam([x, 0, z], [x * 0.8, 1.6, z * 0.8], 0.16, 0.16, brown, 0.03);
        block(wood, 0, 1.6, 0, 1.7, 0.16, 1.7, light, 0.05);
        block(wood, 0, 1.76, 0, 1.4, 0.7, 1.4, red, 0.08);
        bench('cloth').lathe([0, 2.46, 0.1], [0, 1, 0], [[0, 0.6], [0.05, 0.6], [0.06, 0.001]], 20, tone('#2a2428'));
        bench('gold').lathe([-0.3, 2.7, -0.4], [0.25, 0.75, 0.6], [[0, 0.07], [0.7, 0.12], [1.2, 0.28], [1.6, 0.62], [1.86, 1.1], [1.9, 1.16], [1.8, 1.05], [1.1, 0.22]], 18, GOLD, (t, a) => 1 + 0.05 * t * Math.cos(a * 9));
        break;
      case 1:
        // A grandfather clock.
        block(wood, 0, 0, 0, 1.7, 0.9, 1.1, brown, 0.08);
        block(wood, 0, 0.9, 0, 1.2, 3, 0.9, red, 0.08);
        block(wood, 0, 3.9, 0, 1.7, 1.6, 1.1, brown, 0.1);
        plate(wood, [[-0.95, 5.5], [0.95, 5.5], [0.5, 6], [0, 6.3], [-0.5, 6]], 0.5, 1, light);
        plate(bench('cloth'), circle(0, 4.7, 0.62, 22).map(([x, y]) => [x, y] as const), 0.6, 0.06, CREAM);
        bench('cloth').tube([[0, 4.7, 0.66], [0.26, 5, 0.66]], 0.04, 5, IRON);
        bench('cloth').tube([[0, 4.7, 0.66], [-0.08, 4.28, 0.66]], 0.05, 5, IRON);
        plate(bench('cloth'), [[-0.4, 1.3], [0.4, 1.3], [0.4, 3.5], [-0.4, 3.5]], 0.47, 0.04, tone('#2c4260'), 1);
        bench('gold').lathe([0, 1.9, 0.5], [0, 0, 1], [[0, 0.3], [0.05, 0.28], [0.06, 0.001]], 14, GOLD);
        bench('gold').tube([[0, 2, 0.52], [0, 3.4, 0.52]], 0.03, 4, GOLD);
        break;
      case 2: {
        // A tall mirror in a golden frame.
        const oval = (k: number): [number, number][] => circle(0, 2.7, k, 26).map(([x, y]) => [x * 0.7, 2.7 + (y - 2.7) * 1.15]);
        plate(bench('gold'), oval(1.9), 0.02, 0.2, GOLD);
        plate(bench('cloth'), oval(1.62), 0.08, 0.04, tone('#b4d4ee'), 1);
        for (const s of [-1, 1]) wood.beam([s * 1.3, 0, 0.5], [s * 1.3, 3, -0.1], 0.2, 0.2, brown, 0.04);
        wood.beam([-1.4, 0.3, 0.44], [1.4, 0.3, 0.44], 0.18, 0.18, brown, 0.04);
        for (let i = 0; i < 5; i++) bench('gold').ball((i - 2) * 0.34, 5 - Math.abs(i - 2) * 0.16, 0, 0.24, GOLD, 8, 6);
        break;
      }
      case 3:
        // Chairs upon each other.
        for (const [y, turn, color] of [[0, 0, red], [1.35, 0.5, light]] as const) {
          const [c, s] = [Math.cos(turn), Math.sin(turn)];
          const at = (x: number, up: number, z: number): Point => [x * c + z * s, y + up, -x * s + z * c];
          for (const [x, z] of [[-0.55, -0.5], [0.55, -0.5], [0.6, 0.55], [-0.6, 0.55]] as const) wood.beam(at(x, 0, z), at(x * 0.9, 1.3, z * 0.9), 0.14, 0.14, color, 0.03);
          wood.beam(at(-0.62, 1.34, 0), at(0.62, 1.34, 0), 0.14, 1.2, color, 0.04);
          for (const x of [-0.5, 0, 0.5]) wood.beam(at(x, 1.3, -0.55), at(x * 1.1, 2.7, -0.75), 0.13, 0.1, color, 0.03);
          wood.beam(at(-0.62, 2.7, -0.76), at(0.62, 2.7, -0.76), 0.3, 0.12, color, 0.04);
        }
        break;
      case 4:
        // A rocking horse.
        for (const s of [-1, 1]) {
          wood.tube(Array.from({ length: 9 }, (_, i): Point => { const a = -0.75 + (i / 8) * 1.5; return [s * 0.5, 2.6 - Math.cos(a) * 2.5, Math.sin(a) * 2.5]; }), 0.1, 6, red);
          for (const z of [-0.7, 0.7]) wood.beam([s * 0.5, 0.3, z * 1.2], [s * 0.34, 1.5, z], 0.18, 0.18, CREAM, 0.04);
        }
        bench('cloth').ball(0, 1.8, 0, [0.5, 0.5, 1.05], CREAM, 14, 10);
        bench('cloth').tube([[0, 2, 0.75], [0, 2.7, 1.15], [0, 3.1, 1.3]], (t) => 0.42 - 0.14 * t, 10, CREAM);
        bench('cloth').ball(0, 3.1, 1.55, [0.26, 0.28, 0.5], CREAM, 10, 8);
        bench('cloth').tube([[0, 3.4, 1.15], [0, 2.9, 0.8], [0, 2.2, 0.5]], 0.17, 7, red);
        bench('cloth').tube([[0, 2.1, -1], [0, 2, -1.4], [0, 1.2, -1.6]], (t) => 0.2 - 0.1 * t, 7, red);
        block(bench('cloth'), 0, 2.2, 0, 0.9, 0.16, 0.8, tone('#2f55a4'), 0.05);
        break;
      case 5:
        // A globe, and books below it.
        for (let i = 0; i < 5; i++) block(bench('cloth'), 0.1 * Math.sin(i * 2), i * 0.3, 0.1 * Math.cos(i * 3), 1.5 - i * 0.06, 0.28, 1.1, tones('#8f3a34', '#2f5a86', '#c9953c', '#4a7a52', '#6a4a7e')[i] as Tone, 0.04, i);
        bench('cloth').ball(0, 2.7, 0, 0.86, tone('#4f9ac8'), 20, 14);
        for (const [x, y, z, a, b] of [[0.3, 3, 0.62, 0.36, 0.3], [-0.45, 2.7, 0.6, 0.3, 0.42], [0.1, 2.2, 0.7, 0.3, 0.2]] as const) bench('cloth').ball(x, y, z, [a, b, 0.2], tone('#c9a24a'), 10, 7);
        bench('gold').tube(Array.from({ length: 13 }, (_, i): Point => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [Math.cos(a) * 1, 2.7 + Math.sin(a) * 1, 0]; }), 0.07, 6, GOLD);
        bench('wood').lathe([0, 1.5, 0], [0, 1, 0], [[0, 0.5], [0.1, 0.5], [0.14, 0.12], [0.24, 0.1]], 14, brown);
        break;
      default:
        // A carpet over a pole.
        for (const s of [-1, 1]) wood.beam([s * 2.2, 0, 0], [s * 2.2, 4.4, 0], 0.2, 0.2, brown, 0.04);
        wood.beam([-2.4, 4.4, 0], [2.4, 4.4, 0], 0.2, 0.2, brown, 0.04);
        for (const side of [1, -1]) {
          for (let i = 0; i < 9; i++) {
            const [y0, y1] = [0.7 + (i * 3.75) / 9, 0.7 + ((i + 1) * 3.75) / 9];
            for (let j = 0; j < 7; j++) {
              const [x0, x1] = [-1.8 + (j * 3.6) / 7, -1.8 + ((j + 1) * 3.6) / 7];
              const edge = i === 0 || i === 8 || j === 0 || j === 6;
              const star = (i + j) % 2 === 0 && i > 1 && i < 7 && j > 1 && j < 5;
              const color = edge ? tone('#d8a848') : star ? tone('#2f4f8a') : tone('#a83238');
              const z = side * (0.14 + 0.02 * Math.sin(j * 2 + i));
              bench('cloth').quad(side > 0 ? [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]] : [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]], color, 1);
            }
          }
          for (let j = 0; j < 14; j++) bench('cloth').tube([[-1.74 + j * 0.267, 0.72, side * 0.14], [-1.74 + j * 0.267, 0.45, side * 0.16]], 0.03, 3, CREAM);
        }
    }
  });
}

/** What farmers bring: churns, eggs, a crate with straw. `kind`: 0 to 2. */
export function farm(assets: Assets, kind: number): string {
  return forge(assets, `market_farm_${kind}`, (bench) => {
    const metal = bench('metal');
    if (kind === 0) {
      for (const [x, z, k] of [[0, 0, 1], [1.15, 0.3, 0.86], [0.4, 1.05, 0.72]] as const) {
        metal.lathe([x, 0, z], [0, 1, 0], [[0, 0.44 * k], [0.06, 0.5 * k], [1.25 * k, 0.5 * k], [1.6 * k, 0.28 * k], [1.8 * k, 0.28 * k], [1.82 * k, 0.4 * k], [2 * k, 0.4 * k], [2.02 * k, 0.001]], 16, tone('#b9c4cc'));
        for (const s of [-1, 1]) metal.tube([[x + s * 0.44 * k, 1.1 * k, z], [x + s * 0.66 * k, 1.35 * k, z], [x + s * 0.36 * k, 1.5 * k, z]], 0.05, 5, tone('#8d9ca8'));
      }
    } else if (kind === 1) {
      basket(bench, 0, 0, 0, 0.8, 0.6, true);
      for (let i = 0; i < 11; i++) bench('skin').ball(Math.cos(i * 2.4) * 0.52 * Math.sqrt(i / 11), 0.62 + (i < 4 ? 0.14 : 0), Math.sin(i * 2.4) * 0.52 * Math.sqrt(i / 11), [0.16, 0.21, 0.16], i % 3 ? tone('#f3dcc0') : tone('#fff6ea'), 8, 6);
      barrel(bench, 1.5, 0, -0.2, 0.62, 1.4);
    } else {
      crate(bench, 0, 0, 0, 2.2, 1, 1.6, 1);
      crate(bench, 0.1, 1, 0, 2, 0.9, 1.5, 2);
      for (let i = 0; i < 26; i++) bench('cloth').beam([-0.9 + (i % 13) * 0.15, 1.75, (i % 5) * 0.26 - 0.5], [-1 + ((i * 7) % 13) * 0.17, 2.05, ((i * 3) % 5) * 0.28 - 0.5], 0.05, 0.05, tone('#e0b858'), 0.01);
    }
  });
}

/** A banner with the arms of the town, 2 wide and 6 long; it hangs from y = 0. */
export function banner(assets: Assets, kind: number): string {
  return forge(assets, `market_banner_${kind}`, (bench) => {
    const m = bench('cloth');
    const [cloth, arms] = [tone(['#2b4f9e', '#b52f38', '#2f7a58'][kind % 3] as string), tone('#f0b840')];
    const shape: [number, number][] = [[-1, 0], [-1, -5.2], [-0.5, -4.7], [0, -5.6], [0.5, -4.7], [1, -5.2], [1, 0]];
    plate(m, shape, 0.05, 0.05, cloth);
    m.tube([[-1.02, -0.02, 0.04], [-1.02, -5.24, 0.04], [-0.5, -4.74, 0.04], [0, -5.66, 0.04], [0.5, -4.74, 0.04], [1.02, -5.24, 0.04], [1.02, -0.02, 0.04]], 0.07, 5, arms);
    m.tube([[-1.25, 0.04, 0.04], [1.25, 0.04, 0.04]], 0.07, 6, IRON);
    // A squirrel as the arms of the town: body, tail, ear.
    plate(m, circle(0.1, -2.6, 0.42, 14).map(([x, y]) => [x, y] as const), 0.09, 0.03, arms);
    plate(m, circle(0.32, -1.95, 0.27, 12).map(([x, y]) => [x, y] as const), 0.09, 0.03, arms);
    plate(m, [[0.24, -1.8], [0.44, -1.8], [0.4, -1.45]], 0.09, 0.03, arms);
    m.tube([[-0.1, -2.95, 0.09], [-0.55, -2.7, 0.09], [-0.6, -2.05, 0.09], [-0.25, -1.75, 0.09], [-0.2, -2.05, 0.09]], (t) => 0.13 + 0.12 * Math.sin(t * Math.PI), 7, arms);
  });
}

/** A cord with flower pots across the lane, `half` to each side. The pots in the middle are missing: those are the ones that fall. */
export function potCord(assets: Assets, half: number, kind: number): string {
  return forge(assets, `market_pots_${Math.round(half * 2)}_${kind}`, (bench) => {
    const m = bench('cloth');
    const at = (x: number): number => -0.09 * half * (1 - (x / half) ** 2);
    m.tube(Array.from({ length: 13 }, (_, i): Point => { const x = -half + (i * half) / 6; return [x, at(x), 0]; }), 0.05, 5, tone('#c8a870'));
    for (let x = -half + 1.6; x < half - 1; x += 2.1) {
      if (Math.abs(x) < 2.6) continue;
      const y = at(x) - 1.35;
      for (const s of [-1, 1]) m.tube([[x + s * 0.44, y + 0.62, 0], [x, at(x), 0]], 0.025, 4, tone('#c8a870'));
      bench('plaster').lathe([x, y, 0], [0, 1, 0], [[0, 0.3], [0.5, 0.46], [0.52, 0.54], [0.66, 0.54], [0.67, 0.001]], 12, tone('#c8683c'));
      for (let i = 0; i < 9; i++) bench('petal').ball(x + Math.cos(i * 2.4) * 0.34, y + 0.8 + (i % 3) * 0.14, Math.sin(i * 2.4) * 0.34, 0.2, i % 3 ? tone(kind % 2 ? '#e0408c' : '#f0532e') : tone('#5f8038'), 6, 5);
    }
  });
}

/** Ten units of the wall around the town, with tiles on it; it lies across the way. */
export function townWall(assets: Assets): string {
  return forge(assets, 'market_townwall', (bench) => {
    const stone = bench('stone');
    block(stone, 0, 0, 0, 10.1, 8.4, 1.7, STONE[1] as Tone, 0.1);
    block(stone, 0, 0, 0.1, 10.1, 1.1, 2.1, STONE[3] as Tone, 0.14);
    for (let i = 0; i < 4; i++) {
      const x = -3.75 + i * 2.5;
      block(stone, x, 8.4, 0.5, 1.5, 1.3, 0.6, STONE[i % 3] as Tone, 0.08, i);
      plate(bench('window'), [[x + 1.08, 5.6], [x + 1.4, 5.6], [x + 1.4, 7], [x + 1.08, 7]], 0.87, 0.04, tone('#2a2a34'), 1);
    }
    const roof = bench('roof');
    for (const [z0, z1] of [[1.6, 0], [-1.6, 0]] as const) {
      const p: [Point, Point, Point, Point] = [[-5.05, 9.7, z0], [5.05, 9.7, z0], [5.05, 11.4, z1], [-5.05, 11.4, z1]];
      roof.quad(z0 > 0 ? p : [p[1], p[0], p[3], p[2]], tone('#b05234'), [0.85, 0.85, 1.05, 1.05]);
    }
    roof.beam([-5.05, 11.45, 0], [5.05, 11.45, 0], 0.36, 0.36, tone('#c26444'), 0.08);
    for (let i = 0; i < 3; i++) bench('wood').beam([-5 + i * 5, 8.2, 0.9], [-5 + i * 5, 9.8, 1.2], 0.22, 0.22, PLANK[2] as Tone, 0.04);
  });
}

/** The way down into the cellar of the cheesemonger: a little stone porch with a tiled roof, barrels, and a cheese as its sign. */
export function cellarDoor(): THREE.Group {
  return made((bench) => {
    const stone = bench('plaster');
    const [half, spring] = [1.7, 1.5];
    stone.quad([[-half, -0.2, 0.06], [half, -0.2, 0.06], [half, spring + half, 0.06], [-half, spring + half, 0.06]], tone('#3a2418'), [1, 1, 0.3, 0.3]);
    // Light from below: warmer and brighter towards its middle.
    for (const [r, z, color, k] of [[1.5, 0.08, '#a8481c', 0.4], [1.12, 0.1, '#e07a26', 0.5], [0.72, 0.12, '#ffb84e', 0.6]] as const) plate(bench('window'), circle(0, 0.5, r, 18).map(([x, y]) => [x, Math.max(0, y)] as const), z, 0.01, tone(color), k);
    // Wall around the arch, as deep as a small house.
    for (const s of [-1, 1]) {
      block(stone, s * (half + 0.75), 0, -1.4, 1.5, 3.4, 3.2, STONE[s > 0 ? 0 : 2] as Tone, 0.12);
      block(stone, s * (half + 0.75), 0, -1.36, 1.7, 0.5, 3.5, STONE[3] as Tone, 0.1);
    }
    const n = 9;
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(Math.PI * i) / n + 0.03, (Math.PI * (i + 1)) / n - 0.03];
      const at = (a: number, r: number, z: number): Point => [Math.cos(a) * r, spring + Math.sin(a) * r, z];
      stone.quad([at(a1, half, 0.34), at(a0, half, 0.34), at(a0, half + 0.6, 0.34), at(a1, half + 0.6, 0.34)], STONE[i % 3] as Tone, 1.06);
      stone.quad([at(a0, half, 0), at(a0, half, 0.34), at(a1, half, 0.34), at(a1, half, 0)], STONE[1] as Tone, 0.7);
    }
    block(stone, 0, spring + half + 0.1, -1.4, half * 2 + 3, 0.9, 3.2, STONE[1] as Tone, 0.12);
    const roof = bench('roof');
    const [w, low, top] = [half + 2, spring + half + 0.9, spring + half + 3];
    roof.quad([[w, low, 0.7], [w, low, -3.4], [0, top, -3.4], [0, top, 0.7]], tone('#b9573a'), [0.85, 0.85, 1.05, 1.05]);
    roof.quad([[-w, low, -3.4], [-w, low, 0.7], [0, top, 0.7], [0, top, -3.4]], tone('#b9573a'), [0.85, 0.85, 1.05, 1.05]);
    plate(stone, [[-w + 0.4, low], [w - 0.4, low], [0, top - 0.24]], 0.4, 0.3, STONE[0] as Tone);
    // The sign, two barrels and a crate.
    plate(bench('cloth'), circle(0, low + 0.62, 0.66, 20).map(([x, y]) => [x, y] as const), 0.52, 0.12, tone('#f4bd3a'));
    for (const [x, y, r] of [[-0.24, 0.8, 0.12], [0.2, 0.5, 0.15], [0.1, 0.92, 0.09], [-0.18, 0.36, 0.1]] as const) plate(bench('cloth'), circle(x, low + y, r, 10).map(([a, b]) => [a, b] as const), 0.54, 0.02, tone('#c98a2c'));
    barrel(bench, half + 1.2, 0, 1.2, 0.72, 1.6);
    barrel(bench, -half - 1.3, 0, 1, 0.6, 1.3);
    for (let i = 0; i < 3; i++) cheeseWheel(bench, -half - 1.3, 1.3 + i * 0.34, 1, 0.5, i);
  });
}

const WHEELS = tones('#f2c040', '#c8432e', '#eaa52e');
function cheeseWheel(bench: Bench, x: number, y: number, z: number, r: number, i: number): void {
  bench('skin').lathe([x, y, z], [0, 1, 0], [[0, 0.001], [0.001, r - 0.06], [0.06, r], [0.27, r], [0.33, r - 0.06], [0.331, 0.001]], 20, WHEELS[i % 3] as Tone);
}

/** A tower of cheeses for the upper market, with a flag. `kind`: 0 or 1. */
export function cheeseTower(assets: Assets, kind: number): string {
  return forge(assets, `market_cheeses_${kind}`, (bench) => {
    const rows = kind ? [4, 3, 2, 1] : [3, 2, 1];
    rows.forEach((n, row) => {
      for (let i = 0; i < n; i++) for (let j = 0; j < (row ? 1 : 2); j++) {
        const x = (i - (n - 1) / 2) * 1.36;
        bench('skin').lathe([x, row * 0.72, row ? 0 : j * 1.3 - 0.65], [0, 1, 0], [[0, 0.001], [0.001, 0.6], [0.08, 0.68], [0.6, 0.68], [0.7, 0.58], [0.701, 0.001]], 20, WHEELS[(i + row + j + kind) % 3] as Tone);
        for (let k = 0; k < 5; k++) bench('skin').ball(x + Math.cos(k * 1.3 + 0.6) * 0.67, row * 0.72 + 0.2 + 0.08 * ((k * 3) % 4), (row ? 0 : j * 1.3 - 0.65) + Math.sin(k * 1.3 + 0.6) * 0.67, 0.08, tone('#c98a2c'), 6, 4);
      }
    });
    const top = rows.length * 0.72;
    bench('skin').tube([[0, top - 0.1, 0], [0, top + 1.7, 0]], 0.04, 5, PLANK[1] as Tone);
    plate(bench('cloth'), [[0.05, top + 1.7], [0.05, top + 0.9], [1.3, top + 1.3]], 0, 0.03, tone('#2f55a4'));
  });
}

/** Edge of the basin in which the carps wait: stones in front and behind, boards at both sides. `long` along the way, `half` its half width. */
export function basinRim(long: number, half: number, level: number): THREE.Group {
  return made((bench) => {
    const stone = bench('plaster');
    const wood = bench('wood');
    for (const end of [-1, 1]) {
      const n = Math.round(half);
      for (let i = 0; i < n; i++) {
        const x = -half + ((i + 0.5) * half * 2) / n;
        block(stone, x, level - 1, end * (long / 2 + 0.42), (half * 2) / n - 0.06, 1 - level + 0.07 + 0.03 * (i % 3), 0.95, STONE[(i * 3) % 4] as Tone, 0.09, i);
      }
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) wood.beam([s * (half + 0.22), level + 0.1 + i * 0.62, -long / 2 - 0.6], [s * (half + 0.22), level + 0.1 + i * 0.62, long / 2 + 0.6], 0.3, 0.56, PLANK[(i + (s > 0 ? 1 : 0)) % 4] as Tone, 0.05, i);
      for (const z of [-long / 2 - 0.4, 0, long / 2 + 0.4]) block(wood, s * (half + 0.42), level - 0.6, z, 0.36, 3.2, 0.36, PLANK[2] as Tone, 0.06);
      // A fish on a pole tells what is in it.
      const z = s * (long / 2 - 2);
      wood.tube([[s * (half + 0.6), 0, z], [s * (half + 0.6), 5.4, z]], 0.12, 7, PLANK[2] as Tone);
      const outline: [number, number][] = [[-1.5, 0], [-0.6, 0.62], [0.5, 0.5], [1, 0.1], [1.7, 0.6], [1.5, 0], [1.7, -0.6], [1, -0.1], [0.5, -0.5], [-0.6, -0.62]];
      plate(bench('cloth'), outline.map(([x, y]) => [s * (half + 0.6) + x, 5.9 + y] as const), z + 0.1, 0.2, tone('#4a8ec8'));
      plate(bench('cloth'), circle(s * (half + 0.6) - 0.86, 6.06, 0.13, 10).map(([x, y]) => [x, y] as const), z + 0.12, 0.02, CREAM);
      for (let i = 0; i < 3; i++) plate(bench('cloth'), circle(s * (half + 0.6) - 0.2 + i * 0.4, 5.9, 0.2, 10).map(([x, y]) => [x, y] as const), z + 0.12, 0.01, tone('#8ec4ec'));
    }
  });
}

/** A sundial on the bare side of a house, 5 wide: a golden sun with a face, rays and hours. Its back is at z = 0. */
export function sundial(): THREE.Group {
  return made((bench) => {
    const m = bench('cloth');
    plate(m, circle(0, 0, 2.6, 34).map(([x, y]) => [x, y] as const), 0.05, 0.05, tone('#f4e2b4'));
    m.tube(circle(0, 0, 2.6, 34, 0.05), 0.12, 6, tone('#a8482e'), { closed: true });
    m.tube(circle(0, 0, 1.9, 30, 0.06), 0.05, 5, tone('#2f55a4'), { closed: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      plate(m, [[c * 1 - s * 0.16, s * 1 + c * 0.16], [c * 1 + s * 0.16, s * 1 - c * 0.16], [c * (i % 2 ? 1.5 : 1.78), s * (i % 2 ? 1.5 : 1.78)]], 0.08, 0.02, tone(i % 2 ? '#f0a02c' : '#e07a26'));
      m.beam([c * 2.05, s * 2.05, 0.08], [c * 2.42, s * 2.42, 0.08], 0.12, 0.04, tone('#2f55a4'), 0.01);
    }
    plate(m, circle(0, 0, 1.06, 26).map(([x, y]) => [x, y] as const), 0.1, 0.02, tone('#f8c03a'));
    for (const s of [-1, 1]) {
      m.ball(s * 0.36, 0.24, 0.11, [0.11, 0.14, 0.03], tone('#7a3a1c'), 9, 6);
      m.ball(s * 0.62, -0.12, 0.11, [0.17, 0.12, 0.02], tone('#f08a5a'), 9, 6);
    }
    m.tube([[-0.42, -0.3, 0.12], [-0.2, -0.5, 0.12], [0.2, -0.5, 0.12], [0.42, -0.3, 0.12]], 0.05, 5, tone('#7a3a1c'));
    bench('metal').tube([[0, 0.1, 0.1], [0.1, -0.5, 1.5]], 0.06, 6, IRON);
  });
}

/** A painted cheese with an arrow for the side of a house. */
export function cheeseSign(): THREE.Group {
  return made((bench) => {
    const m = bench('cloth');
    plate(m, [[-3, -1.9], [2.2, -1.9], [3.6, 0], [2.2, 1.9], [-3, 1.9]], 0.05, 0.05, tone('#2b4f9e'));
    m.tube([[-3, -1.9, 0.05], [2.2, -1.9, 0.05], [3.6, 0, 0.05], [2.2, 1.9, 0.05], [-3, 1.9, 0.05]], 0.12, 6, tone('#f0b840'), { closed: true });
    plate(m, circle(-0.6, 0, 1.4, 26).filter((_, i) => i > 1 && i < 25).map(([x, y]) => [x, y] as const).concat([[-0.5, 0]]), 0.09, 0.03, tone('#f4bd3a'));
    for (const [x, y, r] of [[-1.2, 0.5, 0.26], [-0.7, -0.6, 0.3], [-1.4, -0.4, 0.16], [-0.3, 0.8, 0.2]] as const) plate(m, circle(x, y, r, 12).map(([a, b]) => [a, b] as const), 0.11, 0.02, tone('#c98a2c'));
  });
}
