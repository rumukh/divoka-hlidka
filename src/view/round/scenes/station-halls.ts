import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import { GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import { type Point, type Tone, tones } from '../../mesher';
import { archedWall, archedWindow, clockFace, SAND, SLATE } from './station-house';
import { type Bench, BRASS, CREAM, forged, IRON, lattice, NAVY, pillow, PLANK, rod, WHITE } from './station-kit';
import { type Corner, every, lines, type Site, spot } from './station-site';
import { hornOn } from './station-trains';

/** The three great roofs: over the luggage, over the trains, and over the engines. */

const BRICK = tones('#a8604c', '#8f4c3c', '#b87458');
const TIMBER = tones('#7a4c30', '#8f5d3a', '#643c26');
const RUST = tones('#6a4a44', '#573a38');

/** An arch of the great hall: half width, height where it begins, height of its top. */
export const ARCH = { half: 27.5, foot: 7, top: 37 };
/** Height of the arch above a place. */
export const archAt = (x: number, inner = 0): number => {
  const t = Math.min(1, Math.abs(x) / (ARCH.half - inner));
  return ARCH.foot + (ARCH.top - inner - ARCH.foot) * Math.sqrt(1 - t * t);
};

/** One rib of the great hall with its columns. It stands across the way. */
function rib(assets: Assets): string {
  return forged(assets, 'st_rib', (b) => {
    const m = b.of('metal');
    const n = 22;
    const at = (i: number, inner: number): Point => {
      const a = Math.PI * (1 - i / n);
      return [Math.cos(a) * (ARCH.half - inner), ARCH.foot + Math.sin(a) * (ARCH.top - inner - ARCH.foot), 0];
    };
    for (let i = 0; i < n; i++) {
      m.beam(at(i, 0), at(i + 1, 0), 0.34, 0.9, NAVY[0] as Tone, 0.06);
      m.beam(at(i, 1.7), at(i + 1, 1.7), 0.3, 0.8, NAVY[2] as Tone, 0.06);
      m.beam(at(i, 0), at(i + 1, 1.7), 0.16, 0.16, NAVY[1] as Tone, 0.02);
      m.beam(at(i, 1.7), at(i + 1, 0), 0.16, 0.16, NAVY[1] as Tone, 0.02);
      if (i % 2) b.of('gold').lathe([(at(i, 0.85) as Point)[0], (at(i, 0.85) as Point)[1], 0], [0, 0, 1], [[-0.5, 0.01], [-0.5, 0.3], [0.5, 0.3], [0.5, 0.01]], 10, BRASS[2] as Tone);
    }
    for (const side of [-1, 1]) {
      const x = side * (ARCH.half - 0.8);
      pillow(b.of('stone'), [x, 0.4, 0], [2.6, 1.8, 2.6], 0.16, SAND[1] as Tone, { fine: 1 });
      m.lathe([x, 1.2, 0], [0, 1, 0], [[0, 1.05], [0.5, 1], [0.7, 0.66], [ARCH.foot - 2.6, 0.56], [ARCH.foot - 2.5, 0.82], [ARCH.foot - 2.2, 0.82], [ARCH.foot - 2.1, 0.62], [ARCH.foot - 1.2, 1.1], [ARCH.foot - 0.9, 1.2]], 16, NAVY[0] as Tone);
      // A bow from the column into the hall.
      m.tube([[x, ARCH.foot - 1, 0], [x - side * 1.4, ARCH.foot + 3, 0], [x - side * 3.6, ARCH.foot + 8.4, 0]], 0.16, 7, BRASS[2] as Tone);
    }
  });
}

/** Panes in the roof: hardly to be seen, but the lamps and the evening mirror in them, and the rain runs down. */
function panes(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec3 vW, vN; varying vec2 vT; void main() { vT = uv; vW = position; vN = normal; gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.0)); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      ${GLSL_NOISE}
      void main() {
        vec3 v = vW - cameraPosition;
        float d = length(v);
        v /= d;
        float edge = pow(1.0 - abs(dot(v, normalize(vN))), 2.0);
        // Every pane lies a little differently.
        vec2 one = floor(vT / vec2(2.2, 2.4));
        float own = hash12(one);
        // Thin threads of rain, and only near enough to be seen as such.
        float run = texture2D(uNoise, vec2(vT.y * 0.62, vT.x * 0.035 - uTime * 0.09 + own * 0.6)).g;
        float wet = smoothstep(0.62, 0.8, run) * smoothstep(70.0, 18.0, d);
        vec3 warm = vec3(1.0, 0.66, 0.34) * smoothstep(0.72, 1.0, own) * 0.3;
        vec3 c = hazeColor(v) * (0.75 + 0.4 * own) + warm + vec3(0.45, 0.58, 0.95) * wet * 0.4;
        gl_FragColor = vec4(mix(c, hazeColor(v), hazeAmount(cameraPosition, v, d)), 0.07 + 0.34 * edge + 0.1 * wet + 0.06 * own);
      }`,
  });
}

/** The great hall of iron and glass from one place to another. */
export function greatHall(site: Site, from: number, to: number): void {
  const { assets, land } = site;
  const model = rib(assets);
  every(from, to, 14.4, (s, i, wide) => {
    const at = s - wide / 2;
    site.put(model, at, 0, land.ground(at));
    if (i % 2 === 0) banner(site, at, i);
  });
  site.put(model, to, 0, land.ground(to));
  // Bars along the roof, panes between them.
  const bars = Array.from({ length: 15 }, (_, i) => {
    const a = Math.PI * (1 - (i + 1) / 16);
    return [Math.cos(a) * ARCH.half, ARCH.foot + Math.sin(a) * (ARCH.top - ARCH.foot)] as const;
  });
  const bar = (x: number, y: number, w: number, h: number): Corner[] => [[x - w, y - h], [x - w, y + h], [x + w, y + h], [x + w, y - h], [x - w, y - h]];
  lines(site, from, to, bars.map(([x, y], i) => ({ stuff: 'metal', tone: (i % 4 === 3 ? NAVY[2] : NAVY[1]) as Tone, corners: bar(x, y, i % 4 === 3 ? 0.22 : 0.11, i % 4 === 3 ? 0.3 : 0.12) })), { step: 7.2 });
  const [position, normal, uv, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  const n = 24;
  const rows = Math.round((to - from) / 7.2);
  const [p, middle] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let j = 0; j <= rows; j++) {
    const s = from + ((to - from) * j) / rows;
    spot(land, s, 0, land.ground(s) + ARCH.foot, middle);
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (1 - i / n);
      spot(land, s, Math.cos(a) * (ARCH.half + 0.05), land.ground(s) + ARCH.foot + Math.sin(a) * (ARCH.top - ARCH.foot + 0.1), p);
      position.push(p.x, p.y, p.z);
      p.sub(middle).normalize();
      normal.push(p.x, p.y, p.z);
      uv.push(i * 1.95, s);
      if (j < rows && i < n) {
        const q = j * (n + 1) + i;
        index.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const glass = new THREE.Mesh(g, panes());
  glass.renderOrder = 36;
  glass.userData.own = true;
  site.still(glass, from, to);
  for (const s of [from, to]) site.put(rose(assets), s, 0, land.ground(s), -land.path.heading(s));
}

/** The front of the great hall: a fan of glass with a clock, open below. */
function rose(assets: Assets): string {
  return forged(assets, 'st_rose', (b) => {
    const m = b.of('metal');
    const low = 17;
    const half = Math.sqrt(1 - ((low - ARCH.foot) / (ARCH.top - ARCH.foot)) ** 2) * ARCH.half;
    m.beam([-half, low, 0], [half, low, 0], 1, 1.2, NAVY[0] as Tone, 0.1);
    b.of('gold').beam([-half, low + 0.7, 0], [half, low + 0.7, 0], 0.16, 1.3, BRASS[0] as Tone, 0.02);
    const center: Point = [0, low + 7.4, 0];
    // Rays from the clock to the arch.
    for (let i = 0; i <= 18; i++) {
      const a = Math.PI * (1 - i / 18);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      let far = 4;
      while (far < 34 && center[1] + s * far < archAt(c * far) && center[1] + s * far > low - 0.1 && Math.abs(c * far) < ARCH.half) far += 0.5;
      m.beam([c * 4, center[1] + s * 4, 0], [c * far, center[1] + s * far, 0], 0.24, 0.3, i % 3 === 0 ? (NAVY[2] as Tone) : (NAVY[1] as Tone), 0.03);
    }
    for (const x of [-20, -14, -8, -3, 3, 8, 14, 20]) if (Math.abs(x) < half) m.beam([x, low, 0], [x, center[1] + (Math.abs(x) < 4 ? -3 : 0.3), 0], 0.2, 0.26, NAVY[1] as Tone, 0.03);
    m.beam([-half * 0.98, center[1], 0], [-4, center[1], 0], 0.26, 0.34, NAVY[2] as Tone, 0.03);
    m.beam([4, center[1], 0], [half * 0.98, center[1], 0], 0.26, 0.34, NAVY[2] as Tone, 0.03);
    for (const r of [8, 12.4]) m.tube(Array.from({ length: 25 }, (_, i): Point => [Math.cos(Math.PI * (1 - i / 24)) * r, center[1] + Math.sin(Math.PI * (1 - i / 24)) * r * 0.94, 0]), 0.13, 6, NAVY[1] as Tone);
    clockFace(b, [center[0], center[1], 0.4], 3.6, 7.62);
    clockFaceBack(b, center, 3.6);
    // Scrolls of brass at the edge.
    for (let x = -half + 1; x < half; x += 1.5) b.of('gold').lathe([x, low - 0.6, 0], [0, -1, 0], [[0, 0.4], [0.3, 0.5], [0.8, 0.16], [1, 0.22], [1.2, 0.01]], 8, BRASS[Math.round(x) % 2 ? 0 : 2] as Tone);
  });
}

/** The same clock for those inside. */
function clockFaceBack(b: Bench, [x, y]: Point, r: number): void {
  b.of('metal').lathe([x, y, -0.3], [0, 0, -1], [[0, r * 1.14], [0.4, r * 1.14], [0.4, r]], 34, NAVY[3] as Tone);
  b.of('window').lathe([x, y, -0.6], [0, 0, -1], [[0, r], [0.02, 0.01]], 34, new THREE.Color('#ffe9bd').multiplyScalar(0.8));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.of('claw').beam([x + Math.sin(a) * r * 0.76, y + Math.cos(a) * r * 0.76, -0.66], [x + Math.sin(a) * r * 0.92, y + Math.cos(a) * r * 0.92, -0.66], r * 0.06, 0.05, new THREE.Color('#1c1a24'), 0.01);
  }
}

/** Long cloths with the signs of the post and of the railway hang from the ribs. */
function banner(site: Site, s: number, i: number): void {
  const name = forged(site.assets, `st_banner${i % 3}`, (b) => {
    const m = b.of('cloth');
    const tone = tones('#a8303a', '#24387a', '#d99a2e')[i % 3] as Tone;
    const [w, h] = [1.5, 6.4];
    for (let k = 0; k < 8; k++) {
      const [y0, y1] = [-(k * h) / 8, -((k + 1) * h) / 8];
      const wave = (y: number): number => 0.16 * Math.sin(y * 1.3);
      m.quad([[-w, y1, wave(y1)], [w, y1, wave(y1)], [w, y0, wave(y0)], [-w, y0, wave(y0)]], tone, 1);
    }
    m.quad([[-w, -h - 1.2, 0.1], [0, -h, 0.1], [0, -h + 0.02, 0.1], [-w, -h + 0.02, 0.1]], tone);
    m.quad([[0, -h, 0.1], [w, -h - 1.2, 0.1], [w, -h + 0.02, 0.1], [0, -h + 0.02, 0.1]], tone);
    b.of('gold').tube([[-w - 0.3, 0.06, 0], [w + 0.3, 0.06, 0]], 0.1, 7, BRASS[0] as Tone);
    // The horn of the post, or a wheel with wings.
    if (i % 3 !== 2) {
      hornOn(b, (u, v) => [u, -2.8 + v, 0.25], [1, 0, 0], 1);
    } else {
      b.of('metal').lathe([0, -2.8, 0.2], [0, 0, 1], [[0, 0.5], [0.1, 0.72], [0.16, 0.6], [0.05, 0.4]], 18, NAVY[0] as Tone);
      for (const e of [-1, 1]) for (let k = 0; k < 3; k++) b.of('metal').beam([e * 0.6, -2.7 + k * 0.14, 0.24], [e * (1.4 - k * 0.12), -2.3 + k * 0.32, 0.24], 0.16, 0.06, NAVY[0] as Tone, 0.02);
    }
  });
  for (const x of [-17.5, 17.5]) site.put(name, s, x, site.land.ground(s) + archAt(x) - 3.2, -site.land.path.heading(s), 1.1);
}

/** A bay of a hall with walls of brick: an arched window in the upper part, shelves or panels below. It looks to +Z. */
function brickBay(assets: Assets, kind: 'shelf' | 'panel' | 'forge', seed: number, long: number, high: number): string {
  return forged(assets, `st_brick_${kind}${seed}${long}`, (b) => {
    const random = new Random(`brick${kind}${seed}`);
    const half = long / 2;
    const sill = kind === 'forge' ? 6.6 : 7.4;
    const o = { x: 0, half: half * 0.56, sill, spring: high - 4.6 - half * 0.2 };
    archedWall(b, 'brick', [-half, half], [-1, high], o, 0, 0.6, BRICK[0] as Tone, null);
    archedWindow(b, o, -0.5, RUST[0] as Tone, random, { bars: [6, 5], light: kind === 'forge' ? 0.34 : 0.4, life: false, tone: new THREE.Color(kind === 'forge' ? '#4f68b8' : '#5f7ed0') });
    // Pillars between two bays.
    for (const side of [-1, 1]) {
      pillow(b.of('brick'), [side * half, high / 2 - 0.5, 0.42], [1.5, high + 1, 1.1], 0.1, BRICK[1] as Tone, { fine: 1 });
      pillow(b.of('stone'), [side * half, 0.6, 0.5], [1.9, 2.2, 1.5], 0.12, SAND[1] as Tone, { fine: 1 });
      pillow(b.of('stone'), [side * half, high - 0.6, 0.56], [2, 1, 1.6], 0.14, SAND[2] as Tone, { fine: 1 });
    }
    pillow(b.of('stone'), [0, 6.4, 0.16], [long, 0.5, 0.6], 0.1, SAND[2] as Tone, { fine: 1 });
    if (kind === 'shelf') {
      // A rack full of what people have sent.
      const wood = b.of('wood');
      for (const y of [0.4, 2.3, 4.2]) pillow(wood, [0, y, 1.2], [long - 1.9, 0.24, 2], 0.05, TIMBER[1] as Tone, { fine: 1 });
      for (const x of [-half + 1.1, 0, half - 1.1]) pillow(wood, [x, 3, 1.2], [0.24, 6, 1.9], 0.05, TIMBER[0] as Tone, { fine: 1 });
      const colors = tones('#c9a06a', '#d8b27c', '#b88c56', '#8a4a26', '#4f5f7a', '#8f3a3a', '#5e6b45', '#cdbfa4');
      for (const y of [0.52, 2.42, 4.32]) {
        for (let x = -half + 1.7; x < half - 1.4; ) {
          const w = random.range(0.7, 1.5);
          if (Math.abs(x + w / 2) > 0.6 + w / 2 - 0.3 || w > 9) pillow(b.of(random.next() < 0.6 ? 'cloth' : 'claw'), [x + w / 2, y + random.range(0.4, 0.75), 1.1], [w, random.range(0.8, 1.45), random.range(1, 1.7)], 0.09, colors[random.int(0, colors.length - 1)] as Tone, { fine: 1, turn: random.range(-0.08, 0.08) });
          x += w + 0.16;
        }
      }
    } else if (kind === 'forge') {
      const wood = b.of('wood');
      for (let i = 0; i < 6; i++) pillow(wood, [-half + 1.4 + i * ((long - 2.8) / 5), 3, 0.1], [(long - 2.8) / 5 - 0.1, 5.6, 0.2], 0.05, TIMBER[i % 3] as Tone, { fine: 1 });
      // Tools on the wall.
      const m = b.of('metal');
      for (let i = 0; i < 4; i++) {
        const x = -half + 2.6 + i * 1.9;
        if (i % 2) {
          rod(m, [x, 2.2, 0.36], [x, 4.6, 0.36], 0.09, IRON[2] as Tone);
          m.lathe([x, 4.8, 0.28], [0, 0, 1], [[0, 0.2], [0, 0.46], [0.18, 0.46], [0.18, 0.2]], 12, IRON[2] as Tone);
        } else {
          rod(wood, [x, 2, 0.36], [x, 4.4, 0.36], 0.08, PLANK[1] as Tone);
          pillow(m, [x, 4.5, 0.4], [1, 0.5, 0.44], 0.08, IRON[1] as Tone, { fine: 1 });
        }
      }
    } else {
      for (let i = 0; i < 6; i++) pillow(b.of('wood'), [-half + 1.4 + i * ((long - 2.8) / 5), 3, 0.1], [(long - 2.8) / 5 - 0.1, 5.8, 0.2], 0.06, TIMBER[i % 3] as Tone, { fine: 1 });
    }
  });
}

/** A roof of boards on trusses. `half`, `eaves`, `ridge`: its measures; `gap`: a slit for the light along its ridge. */
function truss(assets: Assets, name: string, half: number, eaves: number, ridge: number, tone: readonly Tone[]): string {
  return forged(assets, name, (b) => {
    const m = b.of('metal');
    const wood = b.of('wood');
    for (const side of [-1, 1]) {
      lattice(m, [side * half, eaves, 0], [0, ridge, 0], 1.3, tone[0] as Tone, 0.26);
      for (const t of [0.3, 0.62]) rod(m, [side * half * (1 - t), eaves + (ridge - eaves) * t - 1.2, 0], [side * half * (1 - t), eaves + 0.2, 0], 0.09, tone[1] as Tone, 6);
      m.tube([[side * half, eaves - 5, 0], [side * (half - 1.4), eaves - 2.2, 0], [side * (half - 4), eaves - 0.2, 0]], 0.2, 7, tone[0] as Tone);
      wood.beam([side * half, eaves - 5.4, 0], [side * half, eaves, 0], 0.7, 0.8, TIMBER[0] as Tone, 0.08);
    }
    rod(m, [-half, eaves + 0.2, 0], [half, eaves + 0.2, 0], 0.13, tone[1] as Tone, 7);
    b.of('gold').lathe([0, eaves + 0.2, 0], [0, 1, 0], [[-0.5, 0.05], [-0.2, 0.42], [0.2, 0.42], [0.5, 0.05]], 12, BRASS[0] as Tone);
  });
}

export interface Shed {
  from: number;
  to: number;
  /** Beyond the edge of the way. */
  out: number;
  eaves: number;
  ridge: number;
  bay: number;
  kinds: readonly ('shelf' | 'panel' | 'forge')[];
  name: string;
}

/** A long house with walls of brick and a roof of boards; its ends are open gates. */
export function shed(site: Site, o: Shed): void {
  const { assets, land } = site;
  const { from, to, out, eaves, ridge, bay, kinds, name } = o;
  const middle = (from + to) / 2;
  const half = land.width(middle) + out;
  const tone = name === 'depot' ? RUST : NAVY;
  const frame = truss(assets, `st_truss_${name}`, half, eaves, ridge, tone);
  let k = 0;
  every(from, to, bay, (s, i, wide) => {
    site.put(frame, s - wide / 2, 0, land.ground(s));
    for (const side of [-1, 1] as const) {
      const model = brickBay(assets, kinds[k++ % kinds.length] as (typeof kinds)[number], i % 3, bay, eaves);
      // As wide as the wall is long at its own distance from the middle.
      const [a, b] = [spot(land, s - wide / 2, side * half, 0), spot(land, s + wide / 2, side * half, 0, new THREE.Vector3())];
      site.put(model, s, side * half, land.ground(s), -land.path.heading(s) - (side * Math.PI) / 2, [a.distanceTo(b) / bay, 1, 1]);
    }
  });
  site.put(frame, to, 0, land.ground(to));
  // The roof: boards below, slate above, and a strip of glass on both sides through which the evening looks in.
  const line = (x: number): number => eaves + ((half - Math.abs(x)) / half) * (ridge - eaves) + 0.35;
  const glass = new THREE.Color(name === 'depot' ? '#4f62a8' : '#6f8fe0').multiplyScalar(0.42);
  const under = (a: number, b: number, stuff: string, color: Tone, light = 1): { stuff: string; tone: Tone; corners: Corner[]; light: number } => ({ stuff, tone: color, light, corners: [[b, line(b)], [a, line(a)]] });
  const [g0, g1] = [half * 0.36, half * 0.7];
  lines(site, from, to, [
    under(-half - 1.4, -g1, 'wood', PLANK[2] as Tone, 0.8),
    under(-g1, -g0, 'window', glass),
    under(-g0, 0, 'wood', PLANK[2] as Tone, 0.8),
    under(0, g0, 'wood', PLANK[2] as Tone, 0.8),
    under(g0, g1, 'window', glass),
    under(g1, half + 1.4, 'wood', PLANK[2] as Tone, 0.8),
    { stuff: 'roof', tone: SLATE[0] as Tone, corners: [[-half - 1.6, line(half + 1.6) + 0.3], [0, line(0) + 0.3], [half + 1.6, line(half + 1.6) + 0.3]] },
    ...[-g1, -(g0 + g1) / 2, -g0, g0, (g0 + g1) / 2, g1].map((x) => ({ stuff: 'metal', tone: tone[1] as Tone, corners: [[x + 0.16, line(x) - 0.05], [x + 0.16, line(x) - 0.3], [x - 0.16, line(x) - 0.3], [x - 0.16, line(x) - 0.05]] as Corner[] })),
  ], { step: 8 });
  for (let x = from + 2.4; x < to; x += 2.4) if (x < to - 1) site.put(ribs(assets, name, g0, g1, line, tone[1] as Tone), x, 0, land.ground(x));
}

/** Thin bars across the strips of glass. */
function ribs(assets: Assets, name: string, g0: number, g1: number, line: (x: number) => number, tone: Tone): string {
  return forged(assets, `st_ribs_${name}`, (b) => {
    for (const side of [-1, 1]) b.of('metal').beam([side * g0, line(g0) - 0.12, 0], [side * g1, line(g1) - 0.12, 0], 0.14, 0.12, tone, 0.02);
  });
}

/** The front of a long house: a gable with a wide gate. It looks to +Z. `half`: half width of the house. */
export function gate(assets: Assets, name: string, o: { half: number; eaves: number; ridge: number; open: number; spring: number; stuff: 'brick' | 'stone'; emblem: 'horn' | 'clock' | 'none' }): string {
  return forged(assets, `st_gate_${name}`, (b) => {
    const { half, eaves, ridge, open, spring, stuff, emblem } = o;
    const wall = stuff === 'brick' ? BRICK : SAND;
    const w = half + 1.6;
    archedWall(b, stuff, [-w, w], [-2, eaves], { x: 0, half: open, sill: -2, spring }, 0, 1.6, wall[0] as Tone);
    // Above the arch, up to the slopes of the roof.
    const m = b.of(stuff);
    const first = m.size;
    for (const [x, y] of [[-w, eaves], [w, eaves], [0, ridge + 1.2]] as const) m.vertex(x, y, 0, 0, 0, 1, x, -y, wall[0] as Tone, 1);
    m.triangle(first, first + 1, first + 2);
    const back = m.size;
    for (const [x, y] of [[-w, eaves], [w, eaves], [0, ridge + 1.2]] as const) m.vertex(x, y, -1.6, 0, 0, -1, x, -y, wall[0] as Tone, 0.8);
    m.triangle(back, back + 2, back + 1);
    // Copings of stone, a base, and pillars at the corners.
    const cope = b.of('stone');
    for (const side of [-1, 1]) {
      cope.beam([side * (w + 0.6), eaves - 0.3, -0.7], [0, ridge + 1.7, -0.7], 0.9, 2.4, SAND[2] as Tone, 0.12);
      pillow(cope, [side * w, eaves / 2 - 1, -0.4], [2.4, eaves + 2.4, 2.4], 0.16, SAND[1] as Tone, { fine: 1 });
      pillow(cope, [side * w, eaves + 0.6, -0.4], [3, 1.2, 3], 0.24, SAND[2] as Tone, { fine: 1 });
      cope.ball(side * w, eaves + 2, -0.4, 0.95, SAND[2] as Tone, 14, 10);
    }
    cope.ball(0, ridge + 2.6, -0.7, 0.9, SAND[2] as Tone, 14, 10);
    const y = (spring + open + ridge) / 2 + 0.7;
    if (emblem === 'clock') clockFace(b, [0, y, 0.1], Math.min(2.6, (ridge - spring - open) * 0.3 + 1));
    if (emblem === 'horn') {
      b.of('metal').lathe([0, y, 0], [0, 0, 1], [[0, 2.5], [0.3, 2.5], [0.36, 2.3]], 30, NAVY[0] as Tone);
      b.of('metal').lathe([0, y, 0.3], [0, 0, 1], [[0, 2.3], [0.02, 0.01]], 30, NAVY[2] as Tone);
      b.of('gold').tube(Array.from({ length: 31 }, (_, i): Point => [Math.cos((i / 30) * 6.2832) * 2.4, y + Math.sin((i / 30) * 6.2832) * 2.4, 0.36]), 0.12, 6, BRASS[1] as Tone);
      hornOn(b, (u, v) => [u * 1.6, y + v * 1.6, 0.5], [1, 0, 0], 1.6);
    }
  });
}

/** A lamp with a wide shade that hangs from a roof; its origin is at the light. */
export const hanging = (assets: Assets, cord: number): string =>
  forged(assets, `st_hanging${cord}`, (b) => {
    const m = b.of('metal');
    m.lathe([0, 0, 0], [0, 1, 0], [[0, 1.55], [0.1, 1.5], [0.5, 1], [0.9, 0.46], [1.15, 0.3], [1.3, 0.12]], 20, NAVY[0] as Tone);
    b.of('window').lathe([0, 0, 0], [0, 1, 0], [[0.02, 1.5], [0.4, 0.9], [0.5, 0.01]], 20, CREAM[0] as Tone);
    b.of('glow').ball(0, 0.08, 0, 0.42, new THREE.Color('#ffd68c'), 12, 9);
    b.of('gold').tube(Array.from({ length: 21 }, (_, i): Point => [Math.cos((i / 20) * 6.2832) * 1.56, 0, Math.sin((i / 20) * 6.2832) * 1.56]), 0.07, 5, BRASS[1] as Tone);
    rod(m, [0, 1.2, 0], [0, cord, 0], 0.06, IRON[1] as Tone, 5);
  });

/** A stand of glass and wood in the hall: flowers, papers, sweets. It looks to +Z. */
export const kiosk = (assets: Assets, kind: number): string =>
  forged(assets, `st_kiosk${kind}`, (b) => {
    const wood = b.of('wood');
    const tone = tones('#2f6a58', '#7d2436', '#24387a')[kind % 3] as Tone;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const c = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const at = (r: number, angle: number, y: number): Point => [Math.sin(angle) * r, y, Math.cos(angle) * r];
      wood.quad([at(3, a, 0), at(3, c, 0), at(3, c, 1.9), at(3, a, 1.9)], tone, [0.7, 0.7, 1, 1]);
      b.of('window').quad([at(2.9, a, 1.9), at(2.9, c, 1.9), at(2.9, c, 4.4), at(2.9, a, 4.4)], new THREE.Color('#ffc873'), [0.7, 0.7, 1, 1]);
      wood.beam(at(3, a, 0), at(3, a, 4.6), 0.3, 0.3, tone, 0.04);
      wood.beam(at(3.05, a, 1.9), at(3.05, c, 1.9), 0.3, 0.34, WHITE, 0.04);
      b.of('roof').quad([at(3.8, a, 4.5), at(3.8, c, 4.5), at(0.5, c, 6.6), at(0.5, a, 6.6)], SLATE[0] as Tone);
      b.of('gold').tube([at(3.8, a, 4.5), at(3.8, c, 4.5)], 0.1, 6, BRASS[0] as Tone);
      for (let k = 0; k < 3; k++) b.of('skin').ball(...at(2.95, a + (c - a) * (0.25 + k * 0.25), 2.3), [0.3, 0.34, 0.2], tones('#e0408c', '#ffc628', '#f0532e', '#9d7cf0', '#f4efe4')[(i + k * 2 + kind) % 5] as Tone, 8, 6);
    }
    b.of('gold').lathe([0, 6.5, 0], [0, 1, 0], [[0, 0.6], [0.3, 0.4], [0.7, 0.5], [1, 0.2], [1.6, 0.02]], 12, BRASS[1] as Tone);
  });
