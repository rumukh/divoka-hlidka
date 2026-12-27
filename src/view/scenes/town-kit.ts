import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { materialName } from '../surface';

/** What the four flights of the town share: small models made in code, and light ones for houses far away. */

const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------ workshop

/** Collects parts of a model by the names of their materials. */
export type Bench = (material: string) => Mesher;

/** Builds a model from its parts. Its geometry belongs to it alone. */
export function build(make: (bench: Bench) => void): THREE.Group {
  const parts = new Map<string, Mesher>();
  make((material) => {
    let found = parts.get(material);
    if (!found) parts.set(material, (found = new Mesher()));
    return found;
  });
  const root = new THREE.Group();
  for (const [material, mesher] of parts) {
    if (mesher.empty) continue;
    const plain = new THREE.MeshBasicMaterial();
    plain.name = material;
    const mesh = new THREE.Mesh(mesher.geometry(), plain);
    mesh.userData.own = true;
    root.add(mesh);
  }
  return root;
}

/** Builds a model once and puts it among the loaded ones, so that it can be scattered like them. */
export function forge(assets: Assets, name: string, make: (bench: Bench) => void): string {
  if (assets.has(name)) return name;
  const root = build(make);
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.userData.own = false;
    (node.geometry as THREE.BufferGeometry).userData.shared = true;
  });
  assets.register(name, root);
  return name;
}

/** An upright box around a place, its foot at `y`. */
export function block(m: Mesher, x: number, y: number, z: number, wide: number, tall: number, deep: number, tone: Tone, bevel = 0.08, shift = 0): void {
  m.board(x - wide / 2, x + wide / 2, [y, y], [y + tall, y + tall], z + deep / 2, deep, tone, bevel, shift);
}

/** A piece of an upright wall that looks to +Z, or to -Z with `back`. Its texture goes on from piece to piece. */
export function slab(m: Mesher, corners: readonly [Point, Point, Point, Point], tone: Tone, light: readonly [number, number, number, number], back = false): void {
  const first = corners.map(([x, y, z], i) => m.vertex(x, y, z, 0, 0, back ? -1 : 1, back ? -x : x, -y, tone, light[i] as number));
  const [a, b, c, d] = first as [number, number, number, number];
  m.triangle(a, b, c);
  m.triangle(a, c, d);
}

/** A flat shape that looks at the player, from its outline (counter-clockwise), with an edge `deep` thick. */
export function plate(m: Mesher, outline: readonly (readonly [number, number])[], z: number, deep: number, tone: Tone, light = 1): void {
  const middle = outline.reduce((sum, [x, y]) => [sum[0] + x / outline.length, sum[1] + y / outline.length] as [number, number], [0, 0] as [number, number]);
  const centre = m.vertex(middle[0], middle[1], z, 0, 0, 1, middle[0], -middle[1], tone, light);
  const rim = outline.map(([x, y]) => m.vertex(x, y, z, 0, 0, 1, x, -y, tone, light));
  outline.forEach(([x, y], i) => {
    const [p, q] = outline[(i + 1) % outline.length] as readonly [number, number];
    m.triangle(centre, rim[i] as number, rim[(i + 1) % outline.length] as number);
    m.quad([[x, y, z], [x, y, z - deep], [p, q, z - deep], [p, q, z]], tone, light * 0.7);
  });
}

/** Points around a circle. */
export const circle = (x: number, y: number, r: number, count = 16, z = 0, squash = 1): Point[] => Array.from({ length: count }, (_, i): Point => [x + Math.cos((i / count) * TAU) * r, y + Math.sin((i / count) * TAU) * r * squash, z]);

/** The same for flat shapes. */
export const disc = (x: number, y: number, r: number, count = 16): [number, number][] => circle(x, y, r, count).map(([a, b]) => [a, b]);

/** A line that sags between two places. */
export function sag(p: Point, q: Point, deep: number, count = 12): Point[] {
  return Array.from({ length: count + 1 }, (_, i): Point => {
    const t = i / count;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - deep * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t];
  });
}

export const WOOD = tones('#9a6a48', '#b4835a', '#7d5439', '#c49a6c');
export const IRON = tones('#5a5f7a', '#8a90a8', '#3c4058');
export const BRICK = tones('#b0705c', '#c48468', '#9a5f54', '#8a6474');
export const STONE = tones('#c4b8c8', '#a498b0', '#ddd2dc', '#8c829c');
export const GOLD = tones('#d9a441', '#f0c668', '#a8782f');
export const CLOTH = tones('#d8435a', '#f6ecd8', '#3f74c8', '#f0b840', '#4aa88a', '#a860c0', '#f08a4a', '#f7b6c8');

// --------------------------------------------------------------------- houses far away

export const HOUSES = ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_h'] as const;
export type House = (typeof HOUSES)[number];
/** Width of the walls without the eaves: the houses of a row stand wall to wall. */
export const WIDE: Readonly<Record<House, number>> = { house_a: 11.2, house_b: 12.2, house_c: 10.6, house_d: 9.3, house_e: 13.4, house_f: 12.4, house_g: 11.6, house_h: 12.3 };
/** Height of the walls and of the ridge, and how the roof lies: along the house, across it, or sloping to all sides. */
const SHAPE: Readonly<Record<House, readonly [eaves: number, ridge: number, roof: 'along' | 'across' | 'hip']>> = {
  house_a: [9.2, 17, 'along'],
  house_b: [9.3, 16.8, 'along'],
  house_c: [8.4, 17.2, 'along'],
  house_d: [12.2, 19, 'along'],
  house_e: [8.9, 16.6, 'across'],
  house_f: [9.3, 16.6, 'hip'],
  house_g: [8.7, 15.6, 'across'],
  house_h: [10.4, 17.2, 'hip'],
};

/** Colour of a model's part, on average. */
function average(assets: Assets, model: string, material: string, fallback: string): THREE.Color {
  const sum = new THREE.Color(0, 0, 0);
  let n = 0;
  for (const part of assets.parts(model)) {
    const color = part.geometry.getAttribute('color');
    if (materialName(part.material) !== material || !color) continue;
    for (let i = 0; i < color.count; i += 3) {
      sum.r += color.getX(i);
      sum.g += color.getY(i);
      sum.b += color.getZ(i);
      n++;
    }
  }
  return n > 0 ? sum.multiplyScalar(1 / n) : sum.set(fallback);
}

/** The light model of a house: walls, roof, and windows of which some are lit. */
export function farHouse(assets: Assets, house: House): string {
  return forge(assets, `${house}_far`, (bench) => {
    const wall = average(assets, house, 'plaster', '#c8b8a8');
    const tile = average(assets, house, 'roof', '#a87060').multiplyScalar(0.94);
    const [eaves, ridge, roof] = SHAPE[house];
    const w = WIDE[house] / 2;
    const d = 6.3;
    const body = bench('plaster');
    const top = bench('roof');
    const glass = bench('window');
    const rng = new Random(house);
    const side = (p: Point, q: Point, light: number): void => body.quad([[p[0], 0, p[2]], [q[0], 0, q[2]], [q[0], eaves, q[2]], [p[0], eaves, p[2]]], wall, [light * 0.62, light * 0.62, light, light]);
    side([-w, 0, d], [w, 0, d], 1);
    side([w, 0, -d], [-w, 0, -d], 0.9);
    side([w, 0, d], [w, 0, -d], 0.9);
    side([-w, 0, -d], [-w, 0, d], 0.9);
    const [ew, ed, low] = [w + 0.7, d + 0.8, eaves - 0.6];
    const gable = (p: Point, q: Point, r: Point): void => {
      const first = body.size;
      const n: Point = [0, 0, Math.sign(p[2]) || 1];
      for (const [x, y, z] of [p, q, r]) body.vertex(x, y, z, roof === 'across' ? Math.sign(p[0]) : n[0], 0, roof === 'across' ? 0 : n[2], x + z, -y, wall, 0.95);
      body.triangle(first, first + 1, first + 2);
    };
    if (roof === 'along') {
      top.quad([[ew, low, ed], [ew, low, -ed], [0, ridge, -ed], [0, ridge, ed]], tile, [0.8, 0.8, 1.05, 1.05]);
      top.quad([[-ew, low, -ed], [-ew, low, ed], [0, ridge, ed], [0, ridge, -ed]], tile, [0.8, 0.8, 1.05, 1.05]);
      gable([-w, eaves, d], [w, eaves, d], [0, ridge - 0.5, d]);
      gable([w, eaves, -d], [-w, eaves, -d], [0, ridge - 0.5, -d]);
    } else if (roof === 'across') {
      top.quad([[-ew, low, ed], [ew, low, ed], [ew, ridge, 0], [-ew, ridge, 0]], tile, [0.8, 0.8, 1.05, 1.05]);
      top.quad([[ew, low, -ed], [-ew, low, -ed], [-ew, ridge, 0], [ew, ridge, 0]], tile, [0.8, 0.8, 1.05, 1.05]);
      gable([w, eaves, d], [w, eaves, -d], [w, ridge - 0.5, 0]);
      gable([-w, eaves, -d], [-w, eaves, d], [-w, ridge - 0.5, 0]);
    } else {
      const r = 1.6;
      top.quad([[-ew, low, ed], [ew, low, ed], [r, ridge, 0], [-r, ridge, 0]], tile, [0.8, 0.8, 1.05, 1.05]);
      top.quad([[ew, low, -ed], [-ew, low, -ed], [-r, ridge, 0], [r, ridge, 0]], tile, [0.8, 0.8, 1.05, 1.05]);
      top.quad([[ew, low, ed], [ew, low, -ed], [r, ridge, -0.01], [r, ridge, 0]], tile, [0.75, 0.75, 1, 1]);
      top.quad([[-ew, low, -ed], [-ew, low, ed], [-r, ridge, 0], [-r, ridge, -0.01]], tile, [0.75, 0.75, 1, 1]);
    }
    // A chimney gives the roof its outline.
    const cx = w * 0.42;
    body.beam([cx, ridge - 5, -2.5], [cx, ridge + 1.6, -2.5], 1.3, 1.3, wall, 0.05);
    const lit = tones('#ffb04c', '#ff9838', '#ffc870');
    const dark = new THREE.Color('#141c3c');
    for (const z of [d + 0.05, -d - 0.05]) {
      const turn = Math.sign(z);
      for (const y of [1.6, 5.6, ...(eaves > 11 ? [9.2] : []), ...(roof === 'along' ? [eaves + 1.4] : [])]) {
        const attic = y > eaves;
        for (const x of attic ? [-1.4, 1.4] : [-w * 0.62, 0, w * 0.62]) {
          const on = rng.chance(z > 0 ? 0.66 : 0.4);
          const [a, b] = [(x - 0.62) * turn, (x + 0.62) * turn];
          glass.quad([[a, y, z], [b, y, z], [b, y + 1.7, z], [a, y + 1.7, z]], on ? (rng.pick(lit) as Tone) : dark, 1);
        }
      }
    }
    for (const x of [w + 0.05, -w - 0.05]) {
      const turn = -Math.sign(x);
      for (const y of [1.8, 5.8]) {
        for (const z of [-2.8, 2.8]) {
          if (!rng.chance(0.55)) continue;
          const [a, b] = [(z - 0.55) * turn, (z + 0.55) * turn];
          glass.quad([[x, y, a], [x, y, b], [x, y + 1.5, b], [x, y + 1.5, a]], rng.chance(0.6) ? (rng.pick(lit) as Tone) : dark, 1);
        }
      }
    }
  });
}

// ------------------------------------------------------------------------------- smoke

/** Thin smoke over chimneys: a few soft puffs for each, all drawn together. */
export function plumes(places: readonly THREE.Vector3[], puffs = 7): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const data = new Float32Array(places.length * puffs * 4);
  const box = new THREE.Box3();
  places.forEach((p, i) => {
    box.expandByPoint(p);
    for (let k = 0; k < puffs; k++) data.set([p.x, p.y, p.z, i * 1.37 + k / puffs], (i * puffs + k) * 4);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(data, 4));
  g.instanceCount = places.length * puffs;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  g.boundingSphere.radius += 20;
  const material = new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace; varying vec2 vP; varying float vT, vS, vA; varying vec3 vW; uniform float uTime; uniform vec4 uWind;
      void main() {
        float seed = floor(aPlace.w), k = fract(aPlace.w);
        float t = fract(uTime * 0.085 + k + fract(seed * 0.618));
        vT = t; vS = fract(seed * 0.37 + k * 3.0); vP = position.xy;
        vec3 c = aPlace.xyz + vec3(uWind.x, 0.0, uWind.z) * (t * t * 7.0) + vec3(sin(t * 5.0 + seed), 0.0, cos(t * 4.0 + seed)) * t * 0.8;
        c.y += t * 9.0;
        vec4 m = viewMatrix * vec4(c, 1.0);
        vA = smoothstep(0.0, 0.12, t) * (1.0 - t) * smoothstep(3.0, 14.0, -m.z);
        m.xy += position.xy * (0.5 + t * 2.9);
        vW = c;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vT, vS, vA; varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        float r = length(vP);
        float n = texture2D(uNoise, vP * 0.21 + vec2(vS, vS * 3.0 - uTime * 0.02)).r;
        float a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9) * vA * 0.42;
        if (a < 0.004) discard;
        vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
        vec3 c = uAmbientTop * 1.5 + uMoonColor * (0.35 + 0.3 * vP.y) + vec3(0.42, 0.2, 0.08) * (1.0 - vT) * (1.0 - vT) * 0.6;
        c = mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d));
        gl_FragColor = vec4(c, a);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 34;
  mesh.userData.own = true;
  return mesh;
}

// ------------------------------------------------------------------------------- signs

/** What a shop sells, in gold on its sign: pretzel, fish, key, boot, mug or star. */
export function emblem(m: Mesher, kind: number, x: number, y: number, r: number, z: number): void {
  const tone = GOLD[1] as Tone;
  const ring = (cx: number, cy: number, w: number, thick: number): void => m.tube(circle(x + cx * r, y + cy * r, w * r, 16, z), thick * r, 6, tone, { closed: true });
  switch (kind) {
    case 0:
      ring(-0.42, 0.1, 0.52, 0.15);
      ring(0.42, 0.1, 0.52, 0.15);
      ring(0, -0.42, 0.42, 0.15);
      break;
    case 1:
      m.ball(x - r * 0.12, y, z, [r * 0.8, r * 0.42, r * 0.16], tone, 12, 8);
      plate(m, [[x + r * 0.55, y], [x + r * 1.08, y - r * 0.45], [x + r * 0.95, y], [x + r * 1.08, y + r * 0.45]], z + 0.05, 0.1, tone);
      break;
    case 2:
      ring(-0.62, 0, 0.36, 0.14);
      m.beam([x - r * 0.26, y, z], [x + r, y, z], r * 0.2, r * 0.2, tone, 0.02);
      for (const dx of [0.62, 0.9]) m.beam([x + dx * r, y, z], [x + dx * r, y - r * 0.4, z], r * 0.16, r * 0.18, tone, 0.02);
      break;
    case 3:
      plate(m, [[x + r * 0.2, y + r * 0.95], [x - r * 0.5, y + r * 0.95], [x - r * 0.42, y - r * 0.72], [x + r * 0.95, y - r * 0.72], [x + r * 0.9, y - r * 0.3], [x + r * 0.22, y - r * 0.05]], z + 0.06, 0.12, tone);
      break;
    case 4:
      m.lathe([x - r * 0.12, y - r * 0.75, z], [0, 1, 0], [[0, 0.001], [0.001, r * 0.55], [r * 1.35, r * 0.5], [r * 1.36, 0.001]], 12, tone);
      m.tube(Array.from({ length: 8 }, (_, i): Point => {
        const a = (i / 7 - 0.5) * Math.PI;
        return [x + r * 0.36 + Math.cos(a) * r * 0.42, y - r * 0.1 + Math.sin(a) * r * 0.42, z];
      }), r * 0.1, 5, tone);
      break;
    default:
      plate(m, Array.from({ length: 10 }, (_, i): [number, number] => {
        const a = Math.PI / 2 + (i / 10) * TAU;
        const w = i % 2 ? 0.44 : 1;
        return [x + Math.cos(a) * r * w, y + Math.sin(a) * r * w];
      }), z + 0.05, 0.1, tone);
  }
}
