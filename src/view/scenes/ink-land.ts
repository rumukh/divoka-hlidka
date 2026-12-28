import * as THREE from 'three';

import { fbm, noise3, smooth } from '../../core/noise';
import { emptyFrame, type FlightPath } from '../../core/path';
import { surface } from '../surface';

/**
 * The land along the river. It is made of paper and drinks the ink: along the shore a stain climbs up, darkest at
 * its upper edge, as when the corner of a blotter is dipped. Slopes are stacks of sheets.
 */

export interface Lie {
  /** How steep it rises behind the bank, how high, and how uneven it is farther away. */
  slope: number;
  high: number;
  hills: number;
  /** Two colours that take turns. */
  ground: readonly [THREE.Color, THREE.Color];
}

interface LandOptions {
  from: number;
  to: number;
  /** World height of the ink. */
  level(s: number): number;
  bank(s: number, side: -1 | 1): number;
  lie(s: number): Lie;
  /** Last changes to the height above the ink at a place, for beaches and squares. */
  shape(s: number, x: number, height: number): number;
}

export interface LandPart {
  mesh: THREE.Mesh;
  from: number;
  to: number;
}

/** The surface of paper land: `aAbove` is the height above the ink. */
function paperLand(): THREE.ShaderMaterial {
  const material = surface('plaster', 'ink-land');
  if (material.userData.paper) return material;
  material.userData.paper = true;
  material.vertexShader = material.vertexShader.replace('void main() {', 'attribute float aAbove;\nvarying float vAbove;\nvoid main() {\n  vAbove = aAbove;');
  material.fragmentShader = material.fragmentShader.replace('void main() {', 'varying float vAbove;\nvoid main() {').replace(
    '#ifdef INSECT_EYE',
    /* glsl */ `
  // The land is cut out of paper, sheet upon sheet, like the model of a mountain. Each edge is bright where the light
  // meets it and throws a soft shadow on the sheet below.
  float steep = smoothstep(0.1, 0.5, 1.0 - abs(normalize(vN).y));
  float bend = texture2D(uNoise, vW.xz * 0.009).r * 2.2 + texture2D(uNoise, vW.xz * 0.05).g * 0.35;
  float sheet = vAbove / mix(1.5, 1.9, steep) + bend * mix(0.45, 1.0, steep), edge = fract(sheet), blur = clamp(fwidth(sheet), 0.02, 0.6);
  float lip = smoothstep(0.1 + blur, 0.02, edge) * smoothstep(0.55, 0.2, blur) * mix(0.45, 1.0, steep), under = smoothstep(0.55, 1.0, edge) * smoothstep(0.6, 0.25, blur);
  color *= (0.9 + 0.22 * fract(floor(sheet) * 0.618)) * (1.0 - 0.6 * under);
  color = mix(color, color * 1.7 + 0.05, lip * 0.75);
  color *= 0.86 + 0.28 * texture2D(uNoise, vW.xz * 0.31).g;
  // What the paper has drunk.
  float soak = 0.35 + 2.3 * texture2D(uNoise, vW.xz * 0.021 + 0.2).r + 0.9 * texture2D(uNoise, vW.xz * 0.12).g;
  float wet = smoothstep(soak, soak - 0.35, vAbove), rim = smoothstep(0.42, 0.0, abs(vAbove - soak + 0.15));
  color = mix(color, mix(vec3(0.012, 0.016, 0.07), vec3(0.03, 0.045, 0.2), smoothstep(0.0, soak, vAbove)) * (0.8 + 0.5 * lip), wet * 0.96);
  color = mix(color, vec3(0.016, 0.02, 0.12), rim * 0.8);
  f.gloss = mix(f.gloss, 40.0, wet);
  f.shine = mix(f.shine, 0.7, wet * smoothstep(1.4, 0.0, vAbove));
  #ifdef INSECT_EYE`,
  );
  material.needsUpdate = true;
  return material;
}

const STEP = 5;
const CHUNK = 120;
/** Distances from the bank, from the ink outwards. */
const OUT = [-0.8, 0.5, 1.8, 3.8, 6.5, 10, 15, 23, 35, 53, 80, 118, 170, 250] as const;

/** Height of the land above the ink, `d` units away from the bank. */
export function rise(s: number, side: -1 | 1, d: number, { slope, high, hills }: Lie): number {
  if (d < 0) return -1.3;
  const rough = fbm(s * 0.021 + side * 9, d * 0.05, 3.1, 3);
  const plateau = high * smooth(0, Math.max(2.5, (1.5 * high) / Math.max(0.05, slope)), d);
  const far = hills * smooth(8, 110, d) * (0.45 + 1.1 * fbm(s * 0.006 + side * 4, d * 0.012, 7, 3));
  return Math.max(-1, 0.25 + Math.min(0.9, d * 0.35) + plateau + far + rough * Math.min(2, 0.2 + d * 0.07) * (0.4 + 0.1 * high));
}

/** Banks on both sides, from the ink outwards. */
export function land(path: FlightPath, options: LandOptions): LandPart[] {
  const { from, to, level, bank, lie, shape } = options;
  const material = paperLand();
  const parts: LandPart[] = [];
  const frame = emptyFrame();
  const tone = new THREE.Color();
  const n = OUT.length;
  const [a, b, c, d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const side of [-1, 1] as const) {
    const all = Math.ceil((to - from) / STEP);
    // One row more at both ends, for the normals.
    const rows = Array.from({ length: all + 3 }, (_, j) => {
      const s = from + (j - 1) * STEP;
      const { px, pz, rx, rz } = path.frame(s, frame);
      const [y0, edge, here] = [level(s), bank(s, side), lie(s)];
      return { s, here, y0, points: OUT.map((far) => { const x = side * (edge + far); return new THREE.Vector3(px + rx * x, y0 + shape(s, x, rise(s, side, far, here)), pz + rz * x); }) };
    });
    const at = (j: number, i: number): THREE.Vector3 => (rows[j + 1] as (typeof rows)[number]).points[Math.min(n - 1, Math.max(0, i))] as THREE.Vector3;
    for (let first = 0; first < all; first += CHUNK / STEP) {
      const count = Math.min(CHUNK / STEP, all - first);
      const position: number[] = [];
      const normal: number[] = [];
      const color: number[] = [];
      const uv: number[] = [];
      const above: number[] = [];
      const index: number[] = [];
      for (let j = 0; j <= count; j++) {
        const { here, y0 } = rows[first + j + 1] as (typeof rows)[number];
        for (let i = 0; i < n; i++) {
          a.copy(at(first + j, i));
          b.copy(at(first + j + 1, i)).sub(at(first + j - 1, i));
          c.copy(at(first + j, i + 1)).sub(at(first + j, i - 1));
          d.crossVectors(c, b).normalize();
          if (d.y < 0) d.negate();
          position.push(a.x, a.y, a.z);
          normal.push(d.x, d.y, d.z);
          uv.push(a.x, a.z);
          above.push(a.y - y0);
          const patch = noise3(a.x * 0.02, 0, a.z * 0.02) * 0.6 + noise3(a.x * 0.09, 3, a.z * 0.09) * 0.4;
          tone.copy(here.ground[0]).lerp(here.ground[1], smooth(0.25, 0.75, patch)).multiplyScalar(0.94 + 0.12 * d.y);
          color.push(tone.r, tone.g, tone.b);
          if (j === count || i === n - 1) continue;
          const q = j * n + i;
          // Both sides have to look upwards.
          if (side > 0) index.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
          else index.push(q, q + n, q + 1, q + 1, q + n, q + n + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('aAbove', new THREE.Float32BufferAttribute(above, 1));
      g.setIndex(index);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material);
      mesh.userData.own = true;
      parts.push({ mesh, from: from + first * STEP, to: from + (first + count) * STEP });
    }
  }
  return parts;
}

/** The dry bed of the river, before the first ink comes. */
export function bed(path: FlightPath, from: number, to: number, level: (s: number) => number, bank: (s: number, side: -1 | 1) => number): THREE.Mesh {
  const rows = Math.ceil((to - from) / STEP);
  const columns = 10;
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const uv: number[] = [];
  const above: number[] = [];
  const index: number[] = [];
  const frame = emptyFrame();
  for (let j = 0; j <= rows; j++) {
    const s = from + ((to - from) * j) / rows;
    const { px, pz, rx, rz } = path.frame(s, frame);
    for (let i = 0; i <= columns; i++) {
      const t = (i / columns) * 2 - 1;
      const x = t * bank(s, t < 0 ? -1 : 1);
      const [wx, wz] = [px + rx * x, pz + rz * x];
      const deep = -1.35 + 0.5 * noise3(wx * 0.07, 1, wz * 0.07);
      position.push(wx, level(s) + deep, wz);
      normal.push(0, 1, 0);
      uv.push(wx, wz);
      // As if it lay high above the ink: it is still dry.
      above.push(4 + deep);
      const k = 0.8 + 0.25 * noise3(wx * 0.05, 2, wz * 0.05);
      color.push(0.78 * k, 0.66 * k, 0.5 * k);
      if (i < columns && j < rows) {
        const q = j * (columns + 1) + i;
        index.push(q, q + 1, q + columns + 1, q + 1, q + columns + 2, q + columns + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aAbove', new THREE.Float32BufferAttribute(above, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, paperLand());
  mesh.userData.own = true;
  return mesh;
}
