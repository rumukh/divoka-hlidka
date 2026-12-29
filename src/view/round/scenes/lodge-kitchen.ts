import * as THREE from 'three';

import { Random } from '../../../core/rng';
import { GLSL_HAZE, GLSL_SHARED, shared } from '../../globals';
import type { Point, Tone } from '../../mesher';
import { blossom, canvas, printed, star } from '../../scenes/books-print';
import { surface } from '../../surface';
import { group, type PieceMaker } from '../pieces';
import { bough, join, mottled, part, tone } from '../shapes';
import type { DangerMaker } from '../things';
import { balustrade, onShelf, sideboard } from './lodge-furniture';
import { BLUE, box, BRASS, COPPER, CREAM, curved, DARK, each, flames, GREEN, hung, IRON, made, mix, nightPane, nth, OAK, PINE, RED, ring, STEEL, TAU } from './lodge-kit';
import type { LodgeSite } from './lodge-site';
import { polished, portrait, type WallLook } from './lodge-rooms';

/** The kitchen of the lodge: a stove as long as a train, copper kettles on chains, a painted dresser, and the dumb waiter. */

const WHITE = new THREE.Color(1, 1, 1);

/** White tiles with small blue pictures, as in a Dutch kitchen. */
const tiles = (): string =>
  printed(
    'kitchentiles',
    () => {
      const size = 512;
      const pen = canvas(size, size, '#8fa2b4');
      const n = 4;
      const random = new Random('tiles');
      for (const i of each(n * n)) {
        const [x, y, w] = [(i % n) * (size / n), Math.floor(i / n) * (size / n), size / n];
        pen.fillStyle = nth(['#eef0ea', '#e6eae8', '#f4f2ea'], i * 5);
        pen.fillRect(x + 3, y + 3, w - 6, w - 6);
        pen.fillStyle = pen.strokeStyle = '#2f5fa8';
        pen.globalAlpha = 0.85;
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
          pen.beginPath();
          pen.arc(x + 6 + a * (w - 12), y + 6 + b * (w - 12), 15, 0, TAU);
          pen.fill();
        }
        const [cx, cy] = [x + w / 2, y + w / 2];
        const kind = random.int(0, 4);
        pen.lineWidth = 5;
        if (kind === 0) blossom(pen, cx, cy, 34);
        else if (kind === 1) star(pen, cx, cy, 30, 6, 0.45);
        else if (kind === 2) {
          // A hare.
          pen.beginPath();
          pen.ellipse(cx, cy + 10, 26, 15, 0, 0, TAU);
          pen.ellipse(cx + 24, cy - 6, 11, 10, 0, 0, TAU);
          pen.ellipse(cx + 22, cy - 26, 4, 15, 0.2, 0, TAU);
          pen.fill();
        } else if (kind === 3) {
          // A small ship.
          pen.beginPath();
          pen.moveTo(cx - 30, cy + 12);
          pen.lineTo(cx + 30, cy + 12);
          pen.lineTo(cx + 18, cy + 28);
          pen.lineTo(cx - 18, cy + 28);
          pen.moveTo(cx, cy - 30);
          pen.lineTo(cx + 24, cy + 6);
          pen.lineTo(cx - 6, cy + 6);
          pen.fill();
        } else {
          pen.beginPath();
          pen.arc(cx, cy, 24, 0, TAU);
          pen.stroke();
          star(pen, cx, cy, 13, 4, 0.4);
        }
        pen.globalAlpha = 1;
      }
      return pen.canvas;
    },
    { name: 'skin', tile: [8, 8], fromTop: true },
  );

/** Black and cream squares of stone. */
const checks = (dark: string, light: string, size = 6.4): string =>
  printed(
    `checks${dark.replace('#', '')}${light.replace('#', '')}`,
    () => {
      const n = 256;
      const pen = canvas(n, n, light);
      const random = new Random(dark);
      pen.fillStyle = dark;
      pen.fillRect(0, 0, n / 2, n / 2);
      pen.fillRect(n / 2, n / 2, n / 2, n / 2);
      pen.strokeStyle = 'rgba(40, 26, 22, 0.55)';
      pen.lineWidth = 3;
      for (const k of [0, n / 2, n]) {
        pen.strokeRect(k, -5, 0.1, n + 10);
        pen.strokeRect(-5, k, n + 10, 0.1);
      }
      for (const i of each(260)) {
        pen.fillStyle = `rgba(${i % 2 ? '255,240,220' : '20,12,16'}, 0.07)`;
        pen.beginPath();
        pen.ellipse(random.range(0, n), random.range(0, n), random.range(3, 24), random.range(2, 10), random.range(0, 3), 0, TAU);
        pen.fill();
      }
      return pen.canvas;
    },
    { name: 'skin', tile: [size, size] },
  );

/** Doors of a folk cupboard: flowers in a vase, painted on blue. */
const folkArt = (ground: string): string =>
  printed(
    `folkart${ground.replace('#', '')}`,
    () => {
      const [w, h] = [256, 384];
      const pen = canvas(w, h, ground);
      pen.strokeStyle = '#e8c060';
      pen.lineWidth = 7;
      pen.strokeRect(16, 16, w - 32, h - 32);
      pen.fillStyle = '#e8dcc0';
      pen.beginPath();
      pen.ellipse(w / 2, 300, 38, 40, 0, 0, TAU);
      pen.fill();
      pen.fillRect(w / 2 - 22, 250, 44, 20);
      pen.strokeStyle = '#6a9a4a';
      pen.lineWidth = 6;
      for (const [x, y, r, color] of [[128, 90, 34, '#d8433c'], [72, 140, 26, '#f0b040'], [186, 140, 26, '#f0b040'], [96, 205, 22, '#e8e0d0'], [164, 205, 22, '#e8e0d0']] as const) {
        pen.beginPath();
        pen.moveTo(w / 2, 256);
        pen.quadraticCurveTo((w / 2 + x) / 2, y + 60, x, y);
        pen.stroke();
        pen.fillStyle = color;
        for (const i of each(7)) {
          const a = (i / 7) * TAU;
          pen.beginPath();
          pen.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.34, a, 0, TAU);
          pen.fill();
        }
        pen.fillStyle = '#5a3018';
        pen.beginPath();
        pen.arc(x, y, r * 0.28, 0, TAU);
        pen.fill();
      }
      pen.fillStyle = '#6a9a4a';
      for (const [x, y, a] of [[60, 190, 0.6], [196, 190, -0.6], [96, 150, 1], [160, 150, -1]] as const) {
        pen.beginPath();
        pen.ellipse(x, y, 20, 8, a, 0, TAU);
        pen.fill();
      }
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );


// -------------------------------------------------------------------------------------- steam

/** A jet of steam from -`long` to `long` along X. `power` 0 to 1 is set from outside. */
function steam(long: number, r: number, color = '#ffffff'): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const count = 26;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const random = new Random('steam');
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => random.next()), 4));
  g.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    name: 'film',
    uniforms: { ...shared(), uBox: { value: new THREE.Vector2(long, r) }, uPower: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      uniform vec2 uBox; uniform float uPower;
      varying vec2 vP; varying float vA, vTurn;
      void main() {
        vP = position.xy;
        float t = fract(aSeed.x + uTime * 1.7);
        // The jet grows out of the spout.
        float reach = min(1.0, uPower * 1.15);
        vec3 p = vec3(mix(-uBox.x, uBox.x, t * reach), (aSeed.y - 0.5 + 0.5 * t * t) * uBox.y * (0.4 + 1.3 * t), (aSeed.z - 0.5) * uBox.y * (0.4 + 1.3 * t));
        vA = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.6, t) * uPower;
        vTurn = aSeed.w * 6.28 + uTime * (aSeed.z - 0.5) * 2.0;
        vec4 m = modelViewMatrix * vec4(p, 1.0);
        m.xy += position.xy * uBox.y * (0.55 + 0.9 * t);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vA, vTurn; uniform vec3 uColor, uAmbientTop, uMoonColor; uniform sampler2D uNoise;
      void main() {
        float r = length(vP);
        vec2 q = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * vP;
        float n = texture2D(uNoise, q * 0.16 + vTurn * 0.1).r;
        float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * vA * 0.42;
        gl_FragColor = vec4(uColor * (uAmbientTop * 1.5 + uMoonColor * 0.5 + 0.35), a);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 38;
  mesh.userData.own = true;
  return mesh;
}

// -------------------------------------------------------------------------------- what she runs on

/** A crate of coal. */
export const scuttle: PieceMaker = (solid, { random }) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = made((bench) => {
    const wood = bench('wood');
    for (const s of [-1, 1]) {
      for (const j of each(3)) {
        const y = -tall + (j * tall) / 3;
        box(wood, 0, y + 0.03, y + tall / 3 - 0.02, s * (d - 0.12), w * 2, 0.24, nth(OAK, j + s + 1), 0.05, j * 3 + s);
        box(wood, s * (w - 0.12), y + 0.03, y + tall / 3 - 0.02, 0, 0.24, d * 2 - 0.3, nth(OAK, j + s + 2), 0.05, j * 2 + s);
      }
      for (const t of [-1, 1]) box(bench('metal'), s * (w - 0.1), -tall, 0.02, t * (d - 0.1), 0.42, 0.42, IRON[1] as Tone, 0.06);
    }
    const coal = bench('rock');
    for (const i of each(34)) coal.crystal([random.range(-w + 0.5, w - 0.5), -0.52, random.range(-d + 0.5, d - 0.5)], [random.range(-0.5, 0.5), 1, random.range(-0.5, 0.5)], random.range(0.45, 0.66), random.range(0.3, 0.55), 6, IRON[2] as Tone, IRON[0] as Tone, i, 0.1, 0.7);
  });
  return g;
};

/** The oven has been left open; its door lies level on its hinges. */
export const ovendoor: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  return made((bench) => {
    const iron = bench('metal');
    box(iron, 0, -0.42, 0, 0, w * 2, d * 2, IRON[1] as Tone, 0.12);
    box(bench('gold'), 0, 0, 0.03, 0, w * 1.3, d * 1.1, BRASS[2] as Tone, 0.02);
    box(iron, 0, 0.01, 0.06, 0, w * 1.16, d * 0.96, IRON[0] as Tone, 0.03);
    bench('gold').tube([[-w * 0.6, -0.16, d + 0.06], [-w * 0.6, -0.12, d + 0.5], [w * 0.6, -0.12, d + 0.5], [w * 0.6, -0.16, d + 0.06]], 0.11, 7, BRASS[1] as Tone);
    for (const s of [-1, 1]) {
      iron.tube([[s * w * 0.8, -0.3, -d - 0.1], [s * w * 0.8, -0.3, -d + 0.5]], 0.2, 8, IRON[3] as Tone);
      iron.beam([s * (w - 0.2), -0.2, d * 0.4], [s * (w - 0.2), 1.6, -d - 0.1], 0.1, 0.1, IRON[3] as Tone, 0.02);
    }
  });
};

/** The long stove: enamel, brass rails, iron plates. */
export const stove: PieceMaker = (solid) => {
  const { halfX: w, halfS: l } = solid;
  const tall = solid.top - solid.bottom;
  const paint = `skin|${tiles()}`;
  return made((bench) => {
    const iron = bench('metal');
    const gold = bench('gold');
    // The plate, in three pieces.
    for (const i of each(3)) box(iron, 0, -0.34, 0, l - (i + 0.5) * ((l * 2) / 3), w * 2, (l * 2) / 3 - 0.05, nth([IRON[1], IRON[0], IRON[1]] as Tone[], i), 0.12);
    const at = (x: number, z: number, r: number): void => {
      for (const [k, t] of [[1, 3], [0.72, 1], [0.42, 3]] as const) iron.lathe([x, 0.005, z], [0, 1, 0], [[0, r * k], [0.035, r * k * 0.97], [0.035, r * k * 0.8], [0, r * k * 0.77]], 28, IRON[t] as Tone);
    };
    // Where the hot plates are (they are looks of their own), rings only show how large they are.
    for (const z of [12, 5]) for (const x of [-2.5, 2.5]) at(x, z, 2.1);
    for (const z of [-9, -16.5]) for (const x of [-2.5, 2.5]) at(x, z, 1.7);
    // Tiled sides between iron corners, doors with brass handles.
    const m = bench(paint);
    for (const s of [-1, 1]) {
      const n = 10;
      for (const i of each(n)) {
        const [z0, z1] = [mix(l, -l, i / n), mix(l, -l, (i + 1) / n)];
        const [a, b] = s > 0 ? [z0, z1] : [z1, z0];
        const v = [[a, -tall + 0.5], [b, -tall + 0.5], [b, -0.34], [a, -0.34]].map(([z, y]) => m.vertex(s * (w - 0.12), y as number, z as number, s, 0, 0, -s * (z as number), -(y as number), WHITE, 0.95)) as [number, number, number, number];
        m.triangle(v[0], v[1], v[2]);
        m.triangle(v[0], v[2], v[3]);
        if (i % 2 === 0) continue;
        const z = (z0 + z1) / 2;
        box(iron, s * (w - 0.1), -tall + 0.9, -0.9, z, 0.3, 3, IRON[1] as Tone, 0.08, i);
        box(iron, s * w, -tall + 1.2, -1.2, z, 0.3, 2.4, IRON[0] as Tone, 0.1, i);
        gold.tube([[s * (w + 0.2), -1.5, z - 0.8], [s * (w + 0.42), -1.5, z - 0.7], [s * (w + 0.42), -1.5, z + 0.7], [s * (w + 0.2), -1.5, z + 0.8]], 0.08, 6, BRASS[1] as Tone);
      }
      gold.tube([[s * (w + 0.22), -0.42, l], [s * (w + 0.22), -0.42, -l]], 0.1, 7, BRASS[1] as Tone);
      for (const i of each(8)) gold.beam([s * (w - 0.1), -0.42, mix(l - 0.4, -l + 0.4, i / 7)], [s * (w + 0.24), -0.42, mix(l - 0.4, -l + 0.4, i / 7)], 0.12, 0.12, BRASS[0] as Tone, 0.02);
      box(iron, s * (w - 0.3), -tall, -tall + 0.55, 0, 0.7, l * 2, IRON[2] as Tone, 0.06);
    }
    for (const s of [1, -1]) {
      box(iron, 0, -tall, -0.3, s * (l - 0.2), w * 2 - 0.1, 0.4, IRON[1] as Tone, 0.1);
      if (s < 0) continue;
      // The mouth of the oven glows.
      box(iron, 0, -tall + 0.5, -0.7, l + 0.06, 6.4, 0.2, IRON[3] as Tone, 0.08);
      box(bench('glow'), 0, -tall + 0.9, -1.1, l + 0.12, 5.4, 0.14, tone('#7a2408'), 0.02);
      for (const y of [-tall + 1.5, -tall + 2.2]) iron.tube([[-2.7, y, l + 0.24], [2.7, y, l + 0.24]], 0.07, 5, IRON[0] as Tone);
      for (const x of [-4.1, 4.1]) {
        gold.lathe([x, -1.1, l + 0.04], [0, 0, 1], [[0, 0.5], [0.14, 0.46], [0.16, 0.001]], 16, BRASS[1] as Tone);
        gold.lathe([x, -2.4, l + 0.04], [0, 0, 1], [[0, 0.3], [0.3, 0.26], [0.32, 0.001]], 12, BRASS[0] as Tone);
      }
    }
  });
};

/** A great pot whose lid dances on the steam. */
export const pot: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const tall = solid.top - solid.bottom + 0.3;
  return made((bench) => {
    const m = bench('metal');
    m.lathe([0, -tall, 0], [0, 1, 0], curved([[0, r * 0.86], [0.2, r * 0.98], [tall * 0.5, r], [tall - 0.62, r * 0.96], [tall - 0.55, r * 1.04], [tall - 0.42, r * 1.04]]), 34, (t) => nth([COPPER[2], COPPER[0], COPPER[1], COPPER[3], COPPER[1], COPPER[0]] as Tone[], Math.floor(t * 5.9)));
    // The lid is nearly level: she stands on it.
    m.lathe([0, -0.4, 0], [0, 1, 0], curved([[0, r * 1.02], [0.14, r * 1.02], [0.3, r * 0.9], [0.38, r * 0.7], [0.4, r * 0.3], [0.4, 0.001]]), 34, (t) => nth([COPPER[0], COPPER[1], COPPER[3], COPPER[1]] as Tone[], Math.floor(t * 3.9)));
    bench('gold').lathe([0, 0, 0], [0, 1, 0], curved([[0, 0.3], [0.12, 0.16], [0.24, 0.16], [0.4, 0.34], [0.56, 0.3], [0.62, 0.001]]), 14, BRASS[1] as Tone);
    for (const s of [-1, 1]) bench('gold').tube([[s * r * 0.98, -0.9, -0.6], [s * (r + 0.55), -0.8, -0.5], [s * (r + 0.55), -0.8, 0.5], [s * r * 0.98, -0.9, 0.6]], 0.13, 7, BRASS[0] as Tone);
  });
};

/** Logs for the stove, piled up beside it. */
export const firewood: PieceMaker = (solid, { random }) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const logs: THREE.BufferGeometry[] = [];
  const ends: THREE.BufferGeometry[] = [];
  const r = 0.48;
  const rows = Math.round(tall / (r * 1.72));
  for (const j of each(rows)) {
    const count = Math.floor((d * 2) / (r * 2.02)) - (j % 2);
    for (const i of each(count)) {
      const z = -d + r + (i + (j % 2) * 0.5) * r * 2.02 + 0.06;
      const y = -tall + r + (j * (tall - 2 * r)) / Math.max(1, rows - 1);
      const long = w - random.range(0, 0.14);
      logs.push(bough([[-long, y, z], [0, y, z], [long, y, z]], () => r, (_t, _a, place, out) => mottled(out, tone('#7a5638'), place, 0.24, 1, i + j), { sides: 9, rows: 5, seed: i * 3 + j, rough: 0.06 }));
      for (const s of [-1, 1]) {
        const g = new THREE.CircleGeometry(r * 0.96, 12).rotateY((s * Math.PI) / 2).translate(s * (long + 0.01), y, z);
        const color = new Float32Array(g.getAttribute('position').count * 3);
        for (const k of each(color.length / 3)) (k === 0 ? tone('#c89a60') : tone('#e8c890')).toArray(color, k * 3);
        g.setAttribute('color', new THREE.BufferAttribute(color, 3));
        ends.push(g);
      }
    }
  }
  return group(part(join(logs), 'bark', 'still'), part(join(ends), 'wood'));
};

/** A plait of garlic from the ceiling: as good as a rope. */
export const garlic: PieceMaker = (solid, { random }) => {
  const r = solid.halfS;
  const tall = solid.top - solid.bottom;
  const bulb = [tone('#f0e6d6'), tone('#e4d2c4'), tone('#d8b8c4')] as const;
  return made((bench) => {
    const straw = bench('cloth');
    for (const s of each(3)) straw.tube(each(Math.round(tall * 2.4)).map((i, _, all): Point => {
      const y = -(i / (all.length - 1)) * tall;
      const a = y * 1.8 + (s / 3) * TAU;
      return [Math.cos(a) * r * 0.3, y + 0.1, Math.sin(a) * r * 0.3];
    }), r * 0.3, 6, nth([PINE[0], PINE[1], PINE[2]] as Tone[], s));
    const m = bench('cap|matt');
    const count = Math.round(tall * 5.4);
    for (const i of each(count)) {
      const y = -0.4 - (i / count) * (tall - 0.6);
      const a = i * 2.39;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const size = random.range(0.3, 0.42);
      m.lathe([cos * r * 0.72, y - size * 0.5, sin * r * 0.72], [cos * 0.5, 0.9, sin * 0.5], [[0, 0.001], [size * 0.1, size * 0.6], [size * 0.55, size], [size, size * 0.72], [size * 1.35, size * 0.2], [size * 1.8, size * 0.1]], 8, nth(bulb, i), (_t, b) => 1 + 0.1 * Math.cos(b * 5));
    }
    bench('cloth').tube([[0, 0, 0], [0, 3, 0], [0, 14, 0]], 0.09, 5, PINE[2] as Tone, { caps: false });
    // A bow of red ribbon.
    for (const s of [-1, 1]) straw.tube([[0, -0.2, r * 0.7], [s * 0.7, 0.2, r * 0.8], [s * 1, -0.35, r * 0.8], [0, -0.3, r * 0.75]], 0.12, 5, RED[1] as Tone);
  });
};

/** A rack below the ceiling, with pans on hooks. */
export const potrack: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  return made((bench) => {
    const wood = bench('wood');
    const n = 5;
    for (const i of each(n)) box(wood, 0, -0.34, 0, mix(d - 0.7, -d + 0.7, i / (n - 1)), w * 2, (d * 2) / n - 0.08, nth(OAK, i * 3), 0.09, i * 2.1);
    for (const s of [-1, 1]) {
      box(wood, s * (w - 0.35), -0.8, -0.3, 0, 0.5, d * 2 + 0.6, DARK[1] as Tone, 0.1, s);
      for (const t of [-1, 1]) bench('metal').tube([[s * (w - 0.35), -0.4, t * (d - 0.4)], [s * (w - 0.35), 13, t * (d - 0.4)]], 0.07, 5, IRON[3] as Tone);
      const m = bench('metal');
      for (const i of each(3)) {
        const z = mix(d - 1, -d + 1, i / 2);
        const x = s * (w - 0.35);
        m.tube([[x, -0.8, z], [x, -1.4, z], [x, -2.6, z]], 0.08, 5, IRON[1] as Tone);
        const r = 0.8 + 0.3 * ((i + (s > 0 ? 1 : 0)) % 2);
        m.lathe([x - s * 0.2, -2.6 - r, z], [s, 0, 0], [[0, 0.001], [0.02, r * 0.9], [0.4, r], [0.46, r * 0.96], [0.1, r * 0.82], [0.08, 0.001]], 22, nth(COPPER, i + 1));
      }
    }
  });
};

/** A copper kettle on a long chain. She stands on its lid, and it swings. */
export const kettle: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const g = made((bench) => {
    const m = bench('metal');
    m.lathe([0, -r * 1.15, 0], [0, 1, 0], curved([[0, 0.001], [0.05, r * 0.5], [0.35, r * 0.86], [r * 0.6, r * 1.02], [r * 0.95, r * 0.9], [r * 1.05, r * 0.98], [r * 1.12, r * 0.98]]), 34, (t) => nth([COPPER[2], COPPER[0], COPPER[1], COPPER[3], COPPER[1], COPPER[2], COPPER[0]] as Tone[], Math.floor(t * 6.9)));
    m.lathe([0, -0.16, 0], [0, 1, 0], curved([[0, r * 1.04], [0.08, r * 1.05], [0.15, r * 0.9], [0.16, r * 0.4], [0.16, 0.001]]), 34, (t) => nth([COPPER[1], COPPER[3], COPPER[1], COPPER[0]] as Tone[], Math.floor(t * 3.9)));
    for (const i of each(22)) m.ball(Math.cos((i / 22) * TAU) * r * 0.93, 0.02, Math.sin((i / 22) * TAU) * r * 0.93, 0.07, BRASS[1] as Tone, 6, 4);
    // The handle is high enough to run through below it.
    const hoop = r * 1.25 + 1.6;
    m.tube(each(13).map((i): Point => { const a = (i / 12) * Math.PI; return [Math.cos(a) * r * 1.02, Math.sin(a) * hoop - 0.3, 0]; }), 0.13, 8, IRON[3] as Tone);
    for (const s of [-1, 1]) m.ball(s * r * 1.03, -0.3, 0, 0.28, IRON[1] as Tone, 9, 7);
  });
  const rope = made((bench) => {
    const m = bench('metal');
    for (const i of each(17)) m.tube(ring(0, 0, 0, 0.26, 8).map(([x, , z]): Point => (i % 2 ? [x * 0.7, 0.3 + i * 0.78 + z * 1.7, 0] : [0, 0.3 + i * 0.78 + z * 1.7, x * 0.7])), 0.065, 5, IRON[3] as Tone, { closed: true });
  });
  rope.position.y = r * 1.25 + 1.2;
  return hung(g, rope, 14);
};

/** The painted dresser, on whose top the mice roll their cheese. */
export const dresser: PieceMaker = (solid) => {
  const { halfX: w, halfS: l } = solid;
  const tall = solid.top - solid.bottom;
  const teal = [tone('#2f6f74'), tone('#3f868a'), tone('#22545a'), tone('#5aa0a0')] as const;
  const doors = `skin|${folkArt('#2a6268')}`;
  return made((bench) => {
    const wood = bench('wood');
    const skinny = bench('skin');
    box(wood, 0, -0.4, 0, 0, w * 2 + 0.3, l * 2 + 0.3, PINE[0] as Tone, 0.14, 1);
    for (const i of each(6)) box(wood, 0, -0.02, 0.01, mix(l, -l, (i + 0.5) / 6), w * 2 - 0.2, (l * 2) / 6 - 0.12, nth(PINE, i), 0.02, i * 3);
    box(skinny, 0, -0.95, -0.38, 0, w * 2 - 0.1, l * 2 - 0.1, teal[1], 0.16);
    box(skinny, 0, -tall, -tall + 5.2, 0, w * 2 - 0.2, l * 2 - 0.2, teal[0], 0.1);
    box(wood, 0, -tall + 5.1, -tall + 5.5, 0, w * 2 + 0.3, l * 2 + 0.3, PINE[2] as Tone, 0.12, 5);
    box(skinny, 0, -tall + 5.4, -0.9, 0, w * 2 - 2.6, l * 2 - 2.6, teal[2], 0.05);
    // Four sides with shelves; the ones along the way are the long ones.
    const sides: [number, number, number][] = [[0, w - 0.1, l - 0.1], [Math.PI, w - 0.1, l - 0.1], [Math.PI / 2, l - 0.1, w - 0.1], [-Math.PI / 2, l - 0.1, w - 0.1]];
    for (const [turn, half, front] of sides) {
      const [cos, sin] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
      const p = (x: number, y: number, z: number): Point => [x * cos + z * sin, y, -x * sin + z * cos];
      const bar = (a: Point, b: Point, t: Tone, thick = 0.3): void => skinny.beam(p(...a), p(...b), thick, thick, t, 0.05);
      const n = Math.max(1, Math.round(half / 1.5));
      for (const i of each(n + 1)) bar([mix(-half + 0.2, half - 0.2, i / n), -tall + 5.4, front - 0.2], [mix(-half + 0.2, half - 0.2, i / n), -0.9, front - 0.2], teal[1], 0.34);
      for (const y of [-tall + 7.7, -tall + 9.9]) {
        wood.beam(p(-half + 0.1, y, front - 0.6), p(half - 0.1, y, front - 0.6), 0.26, 1.2, PINE[1] as Tone, 0.05);
        bar([-half + 0.1, y + 0.75, front - 0.12], [half - 0.1, y + 0.75, front - 0.12], teal[3], 0.14);
      }
      for (const i of each(n)) {
        const x = mix(-half, half, (i + 0.5) / n);
        const dw = (half * 2) / n / 2 - 0.3;
        const m = bench(doors);
        const corner = (a: number, b: number, u: number, v: number): number => {
          const [px, py, pz] = p(x + a, b, front + 0.02);
          return m.vertex(px, py, pz, sin, 0, cos, u, v, WHITE, 1);
        };
        const q = [corner(-dw, -tall + 0.6, 0, 1), corner(dw, -tall + 0.6, 1, 1), corner(dw, -tall + 4.8, 1, 0), corner(-dw, -tall + 4.8, 0, 0)] as const;
        m.triangle(q[0], q[1], q[2]);
        m.triangle(q[0], q[2], q[3]);
        bench('gold').ball(...p(x + dw * 0.8, -tall + 2.8, front + 0.12), 0.14, BRASS[1] as Tone, 7, 5);
        // Plates and jugs.
        for (const [j, y] of [-tall + 5.5, -tall + 7.85, -tall + 10.05].entries()) {
          const [cx, cy, cz] = p(x, y + 0.95, front - 0.6);
          if ((i + j) % 3 < 2) bench('cap|matt').lathe([cx, cy, cz], [sin, 0.16, cos], [[0, 0.3], [0.05, 0.72], [0.12, 0.84], [0.08, 0.56], [0.06, 0.001]], 18, (t) => (t > 0.4 && t < 0.75 ? nth([BLUE[1], RED[1], GREEN[3]] as Tone[], i + j) : (CREAM[0] as Tone)));
          else bench('skin').lathe([cx, y + 0.05, cz], [0, 1, 0], curved([[0, 0.42], [0.3, 0.62], [0.8, 0.56], [1.15, 0.3], [1.4, 0.36]]), 14, nth([COPPER[0], BLUE[1], CREAM[2]] as Tone[], i));
        }
      }
    }
  });
};

/** A barrel that stands. */
export const barrel: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS) * 1.02;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const wood = bench('wood');
    wood.lathe([0, -tall, 0], [0, 1, 0], curved([[0, r * 0.84], [tall * 0.25, r * 0.98], [tall * 0.5, r * 1.04], [tall * 0.75, r * 0.98], [tall - 0.02, r * 0.88], [tall, r * 0.84]]), 32, (t) => nth(OAK, Math.floor(t * 3)), (_t, a) => 1 - 0.022 * (Math.abs(Math.sin(a * 10)) < 0.16 ? 1 : 0));
    wood.lathe([0, -0.1, 0], [0, 1, 0], [[0, r * 0.84], [0.1, r * 0.84], [0.1, 0.001]], 24, OAK[1] as Tone);
    for (const k of [0.1, 0.3, 0.7, 0.9]) bench('metal').lathe([0, -tall + tall * k - 0.12, 0], [0, 1, 0], [[0, r * (0.9 + 0.17 * Math.sin(k * Math.PI))], [0.02, r * (0.92 + 0.17 * Math.sin(k * Math.PI))], [0.24, r * (0.92 + 0.17 * Math.sin(k * Math.PI))], [0.26, r * (0.9 + 0.17 * Math.sin(k * Math.PI))]], 30, IRON[1] as Tone);
    bench('wood').lathe([0, -tall * 0.62, r * 1.02], [0, 0, 1], [[0, 0.2], [0.26, 0.15], [0.27, 0.001]], 9, DARK[1] as Tone);
  });
};

/** A rack with drawers for spices, as high as a tower. */
export const spicerack: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = made((bench) => {
    const wood = bench('wood');
    // It turns its front to the way. In its own space X runs along the way.
    box(wood, 0, -tall + 0.6, -0.5, -0.1, d * 2 - 0.1, w * 2 - 0.2, OAK[2] as Tone, 0.1);
    box(wood, 0, -tall, -tall + 0.7, 0, d * 2 + 0.2, w * 2, OAK[0] as Tone, 0.12, 2);
    box(wood, 0, -0.55, 0, 0, d * 2 + 0.3, w * 2 + 0.1, OAK[3] as Tone, 0.14, 4);
    const [columns, rows] = [2, 6];
    for (const j of each(rows)) for (const i of each(columns)) {
      const x = mix(-d, d, (i + 0.5) / columns);
      const [low, high] = [mix(-tall + 0.8, -0.65, j / rows), mix(-tall + 0.8, -0.65, (j + 1) / rows)];
      box(wood, x, low + 0.07, high - 0.07, w - 0.12, (d * 2) / columns - 0.24, 0.3, nth([PINE[0], PINE[1], OAK[1]] as Tone[], i + j * 2), 0.08, i * 3 + j);
      box(bench('cloth'), x, high - 0.62, high - 0.24, w + 0.05, 0.9, 0.03, CREAM[1] as Tone, 0.01);
      for (const k of [-0.26, 0, 0.24]) box(bench('skin'), x + k, high - 0.48, high - 0.38, w + 0.07, 0.17, 0.02, IRON[0] as Tone, 0);
      bench('gold').ball(x, low + 0.42, w + 0.12, 0.13, BRASS[1] as Tone, 9, 7);
    }
    // Jars on top, and a mortar.
    for (const [i, [x, z]] of ([[-1.4, -1.3], [-0.2, -1.6], [1.2, -1.2]] as const).entries()) bench('glass').lathe([x, 0, z], [0, 1, 0], curved([[0, 0.42], [0.1, 0.5], [0.8, 0.5], [1, 0.36], [1.1, 0.42], [1.2, 0.001]]), 14, tone(nth(['#b8602a', '#6a8a3a', '#c89a3a'], i)));
  });
  g.rotation.y = solid.x > 0 ? -Math.PI / 2 : Math.PI / 2;
  return group(g);
};

/** The cabin of the dumb waiter, on two ropes. */
export const lift: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  return made((bench) => {
    const wood = bench('wood');
    for (const i of each(4)) box(wood, mix(-w + 0.7, w - 0.7, i / 3), -0.3, 0, 0, (w * 2) / 4 - 0.05, d * 2, nth(OAK, i), 0.06, i * 2);
    for (const x of [-1, 1]) {
      box(wood, x * (w - 0.12), -0.1, 1.5, 0, 0.26, d * 2, DARK[1] as Tone, 0.08, x);
      box(bench('gold'), x * (w - 0.12), 1.46, 1.66, 0, 0.4, d * 2 + 0.1, BRASS[1] as Tone, 0.06);
      for (const z of [-1, 1]) box(wood, x * (w - 0.16), -0.3, 5.6, z * (d - 0.16), 0.32, 0.32, DARK[0] as Tone, 0.06, z);
    }
    box(wood, 0, 5.5, 5.9, 0, w * 2 + 0.2, d * 2 + 0.2, DARK[1] as Tone, 0.12, 3);
    const iron = bench('metal');
    iron.lathe([-0.2, 6.5, 0], [1, 0, 0], [[0, 0.001], [0.01, 0.6], [0.12, 0.5], [0.28, 0.5], [0.39, 0.6], [0.4, 0.001]], 18, IRON[3] as Tone);
    for (const z of [-0.5, 0.5]) bench('cloth').tube([[0, 6.5, z], [0, 30, z]], 0.09, 6, PINE[1] as Tone, { caps: false });
    // A bell, because every lift of the house has one.
    bench('gold').lathe([w - 0.7, 5.4, d - 0.6], [0, -1, 0], curved([[0, 0.05], [0.1, 0.2], [0.35, 0.28], [0.55, 0.42], [0.62, 0.44]]), 14, BRASS[1] as Tone);
  });
};

/** The edge of the floor above, where one gets off. */
export const sill: PieceMaker = (solid) => made((bench) => {
  box(bench('wood'), 0, -0.4, 0, 0, solid.halfX * 2, solid.halfS * 2 + 0.6, DARK[3] as Tone, 0.1);
  box(bench('gold'), 0, -0.34, -0.1, solid.halfS + 0.34, solid.halfX * 2, 0.1, BRASS[1] as Tone, 0.03);
});

// ------------------------------------------------------------------------------------- dangers

/** A plate of the stove that begins to glow, and is dark again. */
export const hotplate: DangerMaker = (d) => {
  const [, wide] = d.size;
  const r = wide * 1.02;
  const own = `plate${d.id}`;
  const glow = surface('glow', own).uniforms.uTint as THREE.IUniform<THREE.Color>;
  const root = made((bench) => {
    const m = bench(`glow|${own}`);
    for (const [k, w] of [[0.96, 0.16], [0.68, 0.16], [0.4, 0.16], [0.14, 0.13]] as const) m.lathe([0, -0.2, 0], [0, 1, 0], [[0, r * (k + 0.02)], [0.05, r * k], [0.05, r * (k - w)], [0, r * (k - w - 0.02)]], 30, WHITE);
  });
  const flick = flames(each(9).map((i) => [Math.cos(i * 2.4) * r * (0.3 + 0.07 * i), 0, Math.sin(i * 2.4) * r * (0.3 + 0.07 * i), 0.62] as const), '#ff6a20');
  root.add(flick);
  let heat = 0;
  return {
    root,
    update: (power, _turn, now, dt) => {
      const goal = power === 2 ? 1 : power > 0 ? 0.16 + 0.24 * power * (0.6 + 0.4 * Math.sin(now * 16)) : 0;
      heat += (goal - heat) * (1 - Math.exp(-dt * (goal > heat ? 9 : 2.6)));
      glow.value.setRGB(0.012 + 0.95 * heat, 0.008 + 0.2 * heat * heat, 0.01 + 0.03 * heat ** 3);
      flick.visible = heat > 0.72;
    },
  };
};

/** Steam that hisses out of a kettle, right across the stove. */
export const steamjet: DangerMaker = (d) => {
  const [, wide] = d.size;
  const jet = steam(wide, 1);
  const root = made((bench) => {
    const m = bench('metal');
    const [x, y] = [-wide - 0.5, -1.1];
    m.lathe([x, y, 0], [0, 1, 0], curved([[0, 1.05], [0.15, 1.2], [0.8, 1.16], [1.5, 0.7], [1.7, 0.62]]), 26, (t) => nth([BLUE[1], BLUE[0], BLUE[1], BLUE[3]] as Tone[], Math.floor(t * 3.9)));
    m.lathe([x, y + 1.68, 0], [0, 1, 0], [[0, 0.66], [0.1, 0.6], [0.2, 0.2], [0.34, 0.12], [0.44, 0.2], [0.5, 0.001]], 18, BLUE[0] as Tone);
    m.tube([[x + 0.9, y + 0.55, 0], [x + 1.4, y + 0.8, 0], [x + 1.7, y + 1.15, 0]], (t) => 0.3 - 0.14 * t, 10, BLUE[1] as Tone);
    m.tube([[x - 0.7, y + 1.5, 0], [x - 0.5, y + 2.6, 0], [x + 0.5, y + 2.6, 0], [x + 0.7, y + 1.5, 0]], 0.09, 7, IRON[3] as Tone);
  });
  jet.position.x = 0.9;
  root.add(jet);
  let k = 0;
  return {
    root,
    update: (power, _turn, now, dt) => {
      k += ((power === 2 ? 1 : power > 0 ? 0.16 : 0) - k) * (1 - Math.exp(-dt * (power === 2 ? 14 : 5)));
      (jet.material.uniforms.uPower as THREE.IUniform<number>).value = k;
      jet.visible = k > 0.01;
      root.position.y += power > 0 && power < 2 ? 0.03 * Math.sin(now * 46) : 0;
    },
  };
};

/** A wheel of cheese that the mice roll home. Where the dresser ends it falls down. */
export const cheese: DangerMaker = (d) => {
  const r = d.size[0];
  const wheel = made((bench) => {
    const m = bench('skin');
    m.lathe([-0.5, 0, 0], [1, 0, 0], [[0, 0.001], [0.001, r * 0.86], [0.12, r * 0.98], [0.5, r], [0.88, r * 0.98], [0.999, r * 0.86], [1, 0.001]], 26, (t) => (t > 0.1 && t < 0.9 ? tone('#c8372c') : tone('#f2c04c')));
    for (const [y, z, q] of [[0.3, 0.2, 0.15], [-0.35, 0.3, 0.12], [0.05, -0.45, 0.17], [-0.3, -0.2, 0.1], [0.5, -0.2, 0.09]] as const) for (const s of [-1, 1]) m.lathe([s * 0.501, y * r, z * r], [s, 0, 0], [[0, q], [0.005, 0.001]], 10, tone('#c88a24'));
  });
  const root = new THREE.Group();
  root.add(wheel);
  const top = 34;
  return {
    root,
    update: (_power, turn) => {
      wheel.rotation.x = turn / r;
      const over = Math.max(0, turn - top + 1);
      wheel.position.y = -over * over * 0.32;
    },
  };
};

// ---------------------------------------------------------------------------------- the room

export function kitchen(site: LodgeSite): void {
  const zone = site.span('kitchen');
  const from = zone.from;
  const cliff = from + 14 + 200;
  const at = (s: number): number => from + 14 + s;
  const look: WallLook = { wood: [PINE[2], PINE[0], OAK[2], PINE[1]] as Tone[], panel: 2.4, paper: `skin|${tiles()}`, bay: 16, pilasters: false };
  const upper: WallLook = { wood: DARK, panel: 0, paper: 'plaster', tint: tone('#e8cfa4'), bay: 16 };
  const room = site.room(from, cliff, 17, 30, { seen: [from - 40, cliff + 60] });
  room.floorboards(polished('skin', 0.24, checks('#4a3a36', '#e6d8bc')), WHITE);
  room.wall('left', look, [], { top: 9 });
  room.wall('right', look, [{ at: at(94), wide: 9, low: 4.4, high: 9 }, { at: at(150), wide: 9, low: 4.4, high: 9 }], { top: 9 });
  room.wall('left', upper, [], { low: 9 });
  room.wall('right', upper, [{ at: at(94), wide: 9, low: 9, high: 17 }, { at: at(150), wide: 9, low: 9, high: 17 }], { low: 9 });
  room.wall('back', { ...look, panel: 0, paper: 'plaster', tint: tone('#e8cfa4') }, [{ at: 0, wide: 12.6, low: 0, high: 11.4 }]);
  room.doorway('back', 0, 12.6, 11.4, OAK);
  room.ceiling(DARK, 16);
  const night = nightPane(-2, site.point(at(150), 90, 40), 6);
  for (const s of [94, 150]) room.window('right', { at: at(s), wide: 9, low: 4.4, high: 17, panes: [4, 5] }, OAK, night);
  // A line of wood where the tiles end.
  for (const side of ['left', 'right'] as const) {
    const { bench } = room.place(side);
    const long = room.long;
    for (const i of each(Math.round(long / 12))) {
      const x = (side === 'left' ? 1 : -1) * (i + 0.5) * (long / Math.round(long / 12));
      const s = Math.abs(x) + from;
      if (side === 'right' && (Math.abs(s - at(94)) < 11 || Math.abs(s - at(150)) < 11)) continue;
      box(bench('wood'), x, 8.8, 9.3, 0.3, 12, 0.6, OAK[1] as Tone, 0.1, i);
      const kinds = nth([['plate', 'jar', 'plate', 'mug'], ['jar', 'jar', 'plate', 'candle'], ['mug', 'plate', 'jar', 'plate']] as const, i);
      box(bench('wood'), x, 11.6, 11.9, 0.9, 9, 1.8, OAK[2] as Tone, 0.08, i + 3);
      for (const k of [-3.6, 3.6]) bench('wood').beam([x + k, 9.9, 0.2], [x + k, 11.6, 1.5], 0.3, 0.3, OAK[0] as Tone, 0.05);
      const spot = room.place(side);
      spot.burn(onShelf(spot.bench, x - 4, x + 4, 11.9, 1, kinds));
      // Copper pans below the shelf.
      for (const k of each(4)) {
        const [px, r] = [x - 3.3 + k * 2.2, 0.62 + 0.16 * (k % 3)];
        bench('metal').tube([[px, 11.5, 0.7], [px, 10.6, 0.6], [px, 9.9, 0.5]], 0.07, 5, IRON[1] as Tone);
        bench('metal').lathe([px, 9.8 - r, 0.35], [0, 0, 1], [[0, r * 0.9], [0.3, r], [0.34, r * 0.94], [0.08, r * 0.84], [0.06, 0.001]], 20, nth(COPPER, i + k));
      }
    }
  }
  // Onions and herbs from the beams, sacks of flour, a table with dough.
  const air = room.place();
  for (const i of each(16)) {
    const s = 26 + i * 11.6;
    const x = (i % 2 ? 1 : -1) * (7.5 + 5 * ((i * 0.618) % 1));
    const low = 20.5 + 3 * ((i * 0.37) % 1);
    const p: Point = [x, low, -(at(s) - from)];
    air.bench('cloth').tube([[x, 30, p[2]], [x, low + 1.6, p[2]]], 0.05, 4, PINE[2] as Tone);
    if (i % 3 === 0) for (const k of each(11)) air.bench('skin').ball(x + Math.cos(k * 2.4) * 0.45, low + 1.5 - k * 0.26, p[2] + Math.sin(k * 2.4) * 0.45, 0.36, nth([tone('#c8762c'), tone('#a83a4a'), tone('#d89a48')], k), 8, 6);
    else if (i % 3 === 1) air.bench('cloth').lathe([x, low - 1.4, p[2]], [0, 1, 0], [[0, 0.7], [0.6, 0.95], [1.6, 0.6], [2.6, 0.16], [3, 0.24]], 11, nth([GREEN[3], GREEN[1], tone('#8a7ab0')] as Tone[], i), (t, a) => 1 + 0.22 * Math.sin(a * 6 + t * 8));
    else air.bench('skin').lathe([x, low - 1.6, p[2]], [0, 1, 0], curved([[0, 0.001], [0.2, 0.7], [1.1, 1], [2.2, 0.72], [3, 0.24], [3.4, 0.16]]), 13, tone('#a8482e'));
  }
  const bags = room.place();
  for (const [i, [s, x, size]] of ([[170, 14.4, 1.2], [173.4, 13.6, 1], [177, 14.6, 1.1], [172, -14.6, 1.1], [188, 14.6, 1.2], [191, -14.4, 1.2], [70, -14.6, 1.1], [74, -14.2, 0.9]] as const).entries()) {
    const z = -(at(s) - from);
    bags.bench('cloth').lathe([x, 0, z], [0, 1, 0], curved([[0, 1.3 * size], [0.4, 1.7 * size], [1.7 * size, 1.6 * size], [2.7 * size, 1 * size], [3 * size, 0.42 * size], [3.3 * size, 0.7 * size], [3.5 * size, 0.6 * size]]), 16, nth([CREAM[2], PINE[1], CREAM[0]] as Tone[], i), (t, a) => 1 + 0.06 * Math.sin(a * 5 + t * 4 + i));
    bags.bench('cloth').tube(ring(x, 3 * size, z, 0.46 * size, 12), 0.09, 5, RED[1] as Tone, { closed: true });
  }
  const table = room.place('left', [room.along('left', at(124)), 0, 0]);
  sideboard(table.bench, 0, 2, 16, 4.4, 3.4, [PINE[2], PINE[0], OAK[2], PINE[1]] as Tone[]);
  for (const [x, r] of [[-5, 0.9], [-2.6, 0.7], [4.8, 1]] as const) table.bench('cap|matt').lathe([x, 4.4, 2.2], [0, 1, 0], curved([[0, r], [r * 0.5, r * 1.06], [r * 0.9, r * 0.7], [r * 1.05, 0.001]]), 16, tone('#e0b070'));
  table.bench('wood').tube([[0.6, 4.8, 2], [3.2, 4.8, 2.6]], 0.36, 10, PINE[1] as Tone);
  table.bench('wood').tube([[0, 4.8, 1.86], [3.8, 4.8, 2.74]], 0.12, 7, OAK[1] as Tone);
  // Lamps above the way.
  for (const s of [34, 92, 150, 192]) {
    const spot = room.place(undefined, [0, 0, -(at(s) - from)]);
    const y = s < 80 ? 24 : 25;
    spot.bench('metal').tube([[0, 30, 0], [0, y + 1.4, 0]], 0.07, 5, IRON[1] as Tone);
    spot.bench('metal').lathe([0, y, 0], [0, 1, 0], curved([[0, 1.9], [0.12, 1.86], [0.7, 1.2], [1.1, 0.4], [1.5, 0.2]]), 20, GREEN[1] as Tone);
    spot.bench('glow').ball(0, y + 0.1, 0, [0.5, 0.5, 0.5], tone('#a86a24'), 10, 8);
    site.lamp(spot.at(0, y - 3, 0), '#ffc07a', 58, 1.25, 0.04, 5);
  }
  site.lamp(room.place(undefined, [0, 2.6, -(at(12) - from)]).at(0, 0, 0), '#ff7a30', 26, 1.1, 0.3, 3);
  for (const s of [36, 58]) site.lamp(room.place(undefined, [0, 8, -(at(s) - from)]).at(0, 0, 0), '#ffa860', 26, 0.55, 0.1);

  // The end: cupboards below, the shaft of the dumb waiter in the middle, and a gallery above.
  const { bench } = room.place('end');
  const wood = bench('wood');
  const [shaft, floor] = [3.6, 16];
  const back = room.place('end', [0, 0, 0]);
  back.bench('plaster').quad([[-shaft, 0, -0.9], [shaft, 0, -0.9], [shaft, floor, -0.9], [-shaft, floor, -0.9]], tone('#3a2a24'), 1);
  for (const s of [-1, 1]) {
    box(wood, s * (shaft + 0.5), 0, floor, 0.1, 1.1, 1.8, DARK[1] as Tone, 0.14, s);
    bench('metal').tube([[s * (shaft - 0.3), 0, -0.4], [s * (shaft - 0.3), floor + 13, -0.4]], 0.12, 6, STEEL[2] as Tone);
    const [x0, x1] = [s * (shaft + 1), s * room.half];
    const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)];
    bench(`skin|${tiles()}`).quad([[a, 0, 0], [b, 0, 0], [b, floor - 1, 0], [a, floor - 1, 0]], WHITE, 0.9, [a, 0]);
    sideboard(bench, (a + b) / 2, 1.6, b - a - 1.2, 5, 3, [PINE[2], PINE[0], OAK[2], PINE[1]] as Tone[]);
    for (const y of [8, 11]) {
      box(wood, (a + b) / 2, y - 0.3, y, 0.9, b - a - 1.6, 1.8, OAK[1] as Tone, 0.08, y);
      const spot = room.place('end');
      spot.burn(onShelf(spot.bench, a + 1.2, b - 1.2, y, 1, y > 9 ? ['jar', 'plate', 'jar', 'mug'] : ['plate', 'candle', 'plate', 'jar']));
    }
    box(wood, (a + b) / 2, floor - 1, floor, 0.6, b - a, 1.6, DARK[3] as Tone, 0.14, 2);
    balustrade(bench, Math.min(s * (shaft + 0.8), s * (room.half - 0.4)), Math.max(s * (shaft + 0.8), s * (room.half - 0.4)), floor, floor, 0.8);
  }

  guest(site, cliff);
}

/** The guest room above: Captain Kaňka writes letters here, and ink is everywhere. */
function guest(site: LodgeSite, from: number): void {
  const { to } = site.span('guest');
  const room = site.room(from, to, 17, 14, { seen: [from - 214, to + 6], floor: site.span('guest').floor });
  const look: WallLook = { wood: DARK, panel: 4.6, paper: 'plaster', tint: tone('#5a86a0'), bay: 13 };
  room.floorboards(polished('parquet', 0.3), tone('#a87a50'));
  room.carpet(`skin|${checks('#2c4a78', '#a89a78', 5)}`, 13, 12, 58, 0, true);
  room.wall('left', look);
  room.wall('right', look, [{ at: from + 34, wide: 8, low: 4.6, high: 11.6 }]);
  room.window('right', { at: from + 34, wide: 8, low: 4.6, high: 11.6, curtain: [BLUE[0], BLUE[1]] as Tone[] }, DARK, nightPane(-18, site.point(from + 60, 70, room.floor + 24), 5));
  room.wall('end', look, [{ at: 0, wide: 15, low: 0, high: 11.4 }]);
  room.doorway('end', 0, 15, 11.4, DARK, { crown: false });
  room.ceiling(DARK, 13);
  // His desk with a sail as a canopy, ink bottles, and letters that have not been sent.
  const desk = room.place('left', [room.along('left', from + 30), 0, 0]);
  sideboard(desk.bench, 0, 2, 9, 4, 3.4);
  desk.bench('glass').lathe([1.6, 4, 2.2], [0, 1, 0], curved([[0, 0.8], [0.7, 0.86], [1, 0.4], [1.2, 0.3], [1.3, 0.4]]), 14, tone('#28306a'));
  desk.bench('cloth').tube([[1.6, 5, 2.2], [2.3, 7, 2], [3.6, 8.4, 1.8]], (t) => 0.06 + 0.4 * Math.sin(t * 2.7) * t, 6, CREAM[1] as Tone);
  for (const i of each(7)) box(desk.bench('cloth'), -3 + i * 0.7, 4.02 + i * 0.012, 4.05 + i * 0.012, 2 + 0.2 * Math.sin(i * 3), 1.2, 1.6, nth(CREAM, i), 0.01);
  portrait(room.place('left', [room.along('left', from + 46), 0, 0]).bench, 0, 8.4, 3.2, 3, 0.04);
  const wheel = room.place('left', [room.along('left', from + 14), 7.6, 0.4]);
  wheel.bench('wood').tube(each(20).map((i): Point => [Math.cos((i / 20) * TAU) * 2.4, Math.sin((i / 20) * TAU) * 2.4, 0.3]), 0.22, 8, OAK[1] as Tone, { closed: true });
  for (const i of each(8)) wheel.bench('wood').tube([[0, 0, 0.3], [Math.cos((i / 8) * TAU) * 3.4, Math.sin((i / 8) * TAU) * 3.4, 0.3]], 0.14, 6, OAK[3] as Tone);
  wheel.bench('gold').ball(0, 0, 0.45, 0.5, BRASS[1] as Tone, 10, 8);
  // A blot like a butterfly on the wall: folded paper, and both sides are the same.
  const blot = room.place('end', [11.6, 6, 0.1]);
  box(blot.bench('cloth'), 0, 0, 4.6, 0, 5.4, 0.1, CREAM[1] as Tone, 0.02);
  for (const s of [-1, 1]) for (const [x, y, rx, ry] of [[1.1, 2.9, 0.9, 0.7], [0.8, 1.7, 0.65, 0.5], [1.8, 3.6, 0.3, 0.26], [1.5, 1.2, 0.2, 0.22], [2.2, 2.6, 0.16, 0.14], [0.2, 2.4, 0.3, 0.9]] as const) blot.bench('skin').ball(s * x, y, 0.08, [rx, ry, 0.04], tone('#1f2a6a'), 14, 8);
  for (const [s, side] of [[20, 'left'], [50, 'left'], [50, 'right'], [18, 'right']] as const) {
    const spot = room.place(side, [room.along(side, from + s), 8.2, 0]);
    spot.bench('gold').lathe([0, 0, 0.1], [0, 0, 1], [[0, 0.5], [0.12, 0.44], [0.3, 0.001]], 10, BRASS[0] as Tone);
    spot.bench('gold').tube([[0, 0, 0.3], [0, -0.3, 0.9], [0, 0.2, 1.1]], 0.08, 6, BRASS[1] as Tone);
    spot.bench('glow').lathe([0, 0.2, 1.1], [0, 1, 0], [[0, 0.7], [0.9, 0.4]], 14, tone('#a8682c'));
    site.lamp(spot.at(0, 0.6, 2), '#ffc07a', 32, 0.9, 0.05, 4);
  }
}
