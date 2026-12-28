import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { GLSL_SHARED, shared } from '../globals';
import { fold, GLSL_SEEN, type Model, piece, type Sheet } from './paper-kit';
import type { Land } from './paper-land';
import { circle, cut, DRAGON, type Feature, grass, hill, leaf, type Line, moved, RABBIT, spruce, star, WOLF, WOLF_JAW } from './paper-shapes';
import { NIGHT_CARD } from './paper-things';

/** The night of black card: hills with a shining rim, villages with light in their windows, rays through pin holes, and the figures of a shadow theatre. */

const TAU = Math.PI * 2;
const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;
const LIT = { tone: '#ffc85c', own: true, glow: 1.5 } as const satisfies Partial<Sheet>;

const SCENES: readonly (readonly Feature[])[] = [['spruce', 'house', 'house', 'church', 'spruce'], ['spruce', 'spruce', 'tree', 'spruce', 'spruce', 'spruce'], ['mill', 'house', 'spruce', 'spruce'], ['tree', 'spruce', 'fence', 'house', 'spruce'], []];

/** A black hill, 150 wide, low at x = 0. What stands on it has light in its windows. */
export const nightHill = (assets: Assets, k: number, tall: number): Model =>
  fold(assets, `night_${k}_${tall}`, (c) => {
    const rng = new Random(`night ${k} ${tall}`);
    const top = (x: number): number => Math.max(0.6, tall * (0.1 + 0.9 * Math.sin(Math.min(1, x / 118) * Math.PI * 0.5) ** 1.2) * (1 + 0.36 * fbm(x * 0.024 + k * 2.9, k, 5, 2)) + 1.2 * fbm(x * 0.09, k * 5, 7, 2));
    const signs = pick(SCENES, k).map((kind, i, all) => ({ kind, x: 18 + ((i + rng.range(0.25, 0.75)) / all.length) * 108, size: rng.range(6, 9.5) * (0.75 + tall / 60) }));
    // Windows are holes; the light behind them is a sheet of its own.
    const windows = signs.flatMap(({ kind, x, size }): Line[] => {
      const y = top(x);
      if (kind === 'house') return [-0.26, 0.12].map((dx) => [[x + dx * size, y + size * 0.12], [x + (dx + 0.16) * size, y + size * 0.12], [x + (dx + 0.16) * size, y + size * 0.33], [x + dx * size, y + size * 0.33]] as const);
      if (kind === 'church') return [moved(leaf(0.5, 0.24), x + size * 0.42, y + size * 0.1, size), circle(x, y + size * 0.92, size * 0.09, 9)];
      return [];
    });
    const small: Line[] = Array.from({ length: 9 }, (_, i) => { const x = 14 + i * 13 + rng.range(-4, 4); return star(rng.range(0.35, 0.8), 4, 0.4, x, top(x) * rng.range(0.25, 0.8)); });
    c.cut(hill(0, 150, top, signs, 5), { ...NIGHT_CARD, tone: '#ffffff', edge: '#a8c4f4', glow: 0.5, margin: 0.36, thick: 0.4, holes: [...windows, ...small], shade: [0.7, 1.1] });
    for (const { kind, x, size } of signs) if (kind === 'house' || kind === 'church') c.cut([[x - size * 0.5, 0.2], [x + size * 0.8, 0.2], [x + size * 0.8, top(x) + size * 0.4], [x + size * 0.12, top(x) + size * 1.05], [x - size * 0.5, top(x) + size * 0.4]], { ...LIT, at: [0, 0, -0.5], thick: 0.06 });
    c.cut(hill(4, 146, (x) => top(x) * 0.86, [], 9), { tone: '#8ab4ff', own: true, glow: 0.55, at: [0, 0, -0.8], thick: 0.06 });
  });

/** A row of black grass whose tips shine, 46 wide. */
export const nightGrass = (assets: Assets, k: number): Model =>
  fold(assets, `nightgrass_${k}`, (c) => {
    c.cut(grass(0, 46, 1.4 + (k % 3) * 0.4, 3.4 + (k % 4) * 0.7, k % 2 ? 1.1 : 1.6, new Random(`night grass ${k}`)), { ...NIGHT_CARD, tone: '#ffffff', edge: '#8aa8e0', glow: 0.3, margin: 0.1, thick: 0.2 });
    c.tab(8, 7, '#2c3654').tab(30, 9, '#2c3654');
  });

/** A black spruce beside the way, 30 high, with stars cut out of it. */
export const nightTree = (assets: Assets, k: number): Model =>
  fold(assets, `nighttree_${k}`, (c) => {
    const rng = new Random(`night tree ${k}`);
    const o = { ...NIGHT_CARD, tone: '#ffffff', edge: '#a8c4f4', glow: 0.45, knee: 15 } as const;
    for (const [i, a] of [0, TAU / 4].entries()) c.cut(spruce(13, 30, 5 + (k % 2), 0.08, rng), { ...o, margin: i ? 0.14 : 0.26, leaf: a, late: i * 0.3, ...(i ? {} : { holes: [0.24, 0.4, 0.56, 0.7].map((t, n) => star(0.95 - n * 0.14, 5, 0.42, (n % 2 ? 0.8 : -0.9) * (1 - t), 30 * t)) }) });
    c.cut(circle(0, 14, 5.4, 14), { ...LIT, tone: '#8ab4ff', glow: 0.7, at: [0, 0, -0.35], thick: 0.06, late: 0.3 });
    c.tab(0, 4, '#2c3654');
  });

/** A lamp for moths that stands on the page, and the moths around it on wires. */
export const mothLamp = (assets: Assets): Model =>
  fold(assets, 'mothlamp', (c) => {
    const o = { ...NIGHT_CARD, tone: '#0b0e1a', own: true, margin: 0.09 } as const;
    c.cut(cut([[-1.1, 0, 1], [1.1, 0, 1], [0.3, 0.7], [0.22, 8.6, 1], [-0.22, 8.6, 1], [-0.3, 0.7]]), o);
    c.comb([[0.4, 8.6], [1.15, 9], [1.35, 10], [1.1, 11], [0.3, 11.4]], c.fine ? 14 : 8, { tone: '#ffc45c', thin: 1, glow: 1.5 });
    c.cut([[-1.7, 11.2], [1.7, 11.2], [0.5, 12.3], [-0.5, 12.3]], o);
    for (const [x, y, s] of [[-3, 11, 1], [2.6, 12.8, 0.8], [3.4, 9.2, 0.9]] as const) {
      c.thread([x * 0.3, 9, 0.6], [x, y, 0.8], 0.025, '#8a94b8');
      for (const side of [-1, 1]) c.cut(moved(cut([[0, -0.1, 1], [0.95, -0.5], [1.05, 0.4], [0, 0.3, 1]]), x, y, side * s, s), { tone: '#fff0c8', own: true, thin: 1, glow: 0.6, at: [0, 0, 0.8], thick: 0.05 });
    }
  });

// ------------------------------------------------------------------------------- the rays

/** Light that falls through the pin holes of the sky, in slanting shafts. */
export function rays(land: Land, from: number, to: number, color: string): THREE.Mesh {
  const rng = new Random(`rays ${Math.round(from)}`);
  const list: number[] = [];
  for (let s = from; s < to; s += 9) {
    // Beside the way: in the middle they would cut through what is flying there.
    const p = land.spot(s, (rng.chance(0.5) ? 1 : -1) * rng.range(34, 86));
    list.push(p.x, p.y, p.z, rng.range(1.2, 4.6));
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(list), 4));
  g.instanceCount = list.length / 4;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uColor: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aFoot;
      ${GLSL_SHARED}
      varying vec2 vP; varying float vK;
      ${GLSL_SEEN}
      void main() {
        vP = position.xy;
        vec3 p = aFoot.xyz + uMoonDir * position.y * 120.0;
        vec3 aside = normalize(cross(uMoonDir, cameraPosition - p));
        p += aside * position.x * aFoot.w * (0.5 + 0.5 * position.y);
        float d = distance(p, cameraPosition), seed = fract(aFoot.x * 0.13 + aFoot.z * 0.07);
        vK = (0.65 + 0.35 * sin(uTime * (0.5 + seed) + seed * 40.0)) * smoothstep(6.0, 40.0, d) * exp(-d * 0.0042);
        gl_Position = seen(p);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vP; varying float vK;
      void main() {
        float edge = 1.0 - abs(vP.x);
        gl_FragColor = vec4(uColor * edge * edge * vK * smoothstep(0.0, 0.12, vP.y) * (1.0 - vP.y) * 0.5, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  mesh.userData.own = true;
  return mesh;
}

// ----------------------------------------------------------------------------- the giants

const RIM = { ...NIGHT_CARD, thick: 0.12, margin: 0.09 } as const;

/** Figures as large as houses, on sticks, that come up from behind the hills. All of them look to the right. */
const GIANTS: Readonly<Record<'wolf' | 'dragon' | 'rabbit', (assets: Assets) => { figure: THREE.Object3D; jaw?: THREE.Object3D }>> = {
  wolf: (assets) => {
    const figure = piece(assets, 'giant_wolf', 'still', (c) => {
      c.cut(WOLF, { ...RIM, margin: 0.22, holes: [cut([[-14.4, 3.7, 1], [-12.6, 3.5], [-11.9, 4.1, 1], [-13.2, 4.8]])] });
      c.cut(circle(-13.1, 4, 1.5, 12), { ...LIT, at: [0, 0, -0.2], thick: 0.04 });
      for (const x of [-30, -23]) c.cut([[x - 0.12, -40], [x + 0.12, -40], [x + 0.12, -6], [x - 0.12, -6]], { ...RIM, margin: 0.05, at: [0, 0, -0.3] });
    });
    const jaw = piece(assets, 'giant_jaw', 'still', (c) => c.cut(WOLF_JAW, { ...RIM, margin: 0.2, at: [0, 0, 0.1] }));
    figure.add(jaw);
    return { figure, jaw };
  },
  dragon: (assets) => ({
    figure: piece(assets, 'giant_dragon', 'still', (c) => {
      c.cut(moved(DRAGON, 0, 0, 1.7), { ...RIM, edge: '#a8ffd8', holes: [moved(circle(1.05, 0.55, 0.3, 9), 0, 0, 1.7)] });
      c.cut(circle(1.8, 0.95, 0.8, 9), { ...LIT, at: [0, 0, -0.16], thick: 0.04 });
      // Its body winds in and out of the hills behind it.
      for (const [i, [x, r]] of ([[-7.4, 3.9], [-15, 3.2], [-21, 2.3]] as const).entries()) {
        const arc = (radius: number): [number, number][] => Array.from({ length: 13 }, (_, j) => { const a = (j / 12) * Math.PI; return [x + Math.cos(a) * radius, -9 + Math.sin(a) * radius * 1.7 + i * -0.4]; });
        c.cut([...arc(r), ...arc(r * 0.58).reverse()], { ...RIM, edge: '#a8ffd8' });
        for (let j = 1; j < 6; j++) { const a = (j / 6) * Math.PI; c.cut(moved([[-0.5, -0.3], [0.5, -0.3], [0, 0.9]], x + Math.cos(a) * r, -9 + Math.sin(a) * r * 1.7 + i * -0.4), { ...RIM, edge: '#a8ffd8' }); }
      }
      c.cut(cut([[-3.8, -1.4, 1], [-2.2, 1.2, 1], [-1.6, -4], [-3, -12, 1], [-5.6, -12, 1], [-5, -5]]), { ...RIM, edge: '#a8ffd8', at: [0, 0, -0.1] });
      c.cut([[-3.6, -34], [-3.36, -34], [-3.36, -9], [-3.6, -9]], { ...RIM, margin: 0.05, at: [0, 0, -0.3] });
    }),
  }),
  rabbit: (assets) => ({
    figure: piece(assets, 'giant_rabbit', 'still', (c) => {
      c.cut(RABBIT, { ...RIM, edge: '#ffe0f0', holes: [circle(2.9, 0.95, 0.24, 9), moved(leaf(2.3, 0.6), 1.65, 2.8)] });
      c.cut(circle(2.9, 0.95, 0.5, 9), { ...LIT, at: [0, 0, -0.14], thick: 0.04 });
      c.cut([[1, 2.6], [2.4, 2.6], [2.4, 5.4], [1, 5.4]], { ...LIT, tone: '#ff9ac0', glow: 0.7, at: [0, 0, -0.14], thick: 0.04 });
      c.cut(circle(-3.65, 0.15, 0.72, 10), { ...LIT, tone: '#fff4e8', glow: 0.7, at: [0, 0, 0.14], thick: 0.05 });
      for (const x of [-1.6, 1.4]) c.cut([[x - 0.06, -20], [x + 0.06, -20], [x + 0.06, -1.6], [x - 0.06, -1.6]], { ...RIM, margin: 0.03, at: [0, 0, -0.2] });
    }),
  }),
};

/** Puts a giant behind the hills. It comes up when the hero is at `rises`, and nods from then on. */
export function giant(land: Land, kind: keyof typeof GIANTS, s: number, x: number, o: { high: number; size: number; rises: number }): void {
  const { figure, jaw } = GIANTS[kind](land.assets);
  const { high, size, rises } = o;
  const look = x < 0 ? 1 : -1;
  figure.scale.set(size * look, size, size);
  const holder = new THREE.Group().add(figure);
  holder.position.copy(land.spot(s, x));
  holder.rotation.y = -land.path.heading(s) + look * 0.12;
  land.keep(holder, rises, s + 20, (t, _dt, hero) => {
    const up = THREE.MathUtils.clamp((hero - rises) / 34, 0, 1);
    const bounce = up >= 1 ? 1 : 1 - Math.cos(up * Math.PI * 2.4) * (1 - up) ** 1.5;
    figure.position.y = high - (1 - bounce) * (high + size * 9) + Math.sin(t * 1.4 + s) * 1.1;
    figure.rotation.z = look * (0.05 * Math.sin(t * 0.9 + s) - 0.05);
    if (jaw) jaw.position.y = -5.4 - 1.9 * (0.5 + 0.5 * Math.sin(t * 2.3));
  });
  // A lamp behind it throws its outline onto the haze.
  land.halo(s + 26, x * 0.92, high + 4, size * 15, '#4a6cc4', 0.5);
}
