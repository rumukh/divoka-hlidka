import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { type Mesher, type Point, type Tone, tones } from '../mesher';
import { GLSL_LACQUER } from './ink-flow';
import { bent, boat, BRASS, LACQUER, lantern, lying, match, pencil, piece, ruler, tome, WHITE } from './ink-kit';
import { BOOKS } from './ink-print';
import { type Bench, circle, forge, plate } from './town-kit';

/** What stands and lies on the banks of the river of ink: pencils as firs, matchboxes as crates, the raft with the page. */

const TAU = Math.PI * 2;
const WOODEN = tones('#d8a468', '#b98450', '#94643c', '#e8c08a');
const STEEL = tones('#b8c2dc', '#e4eaf8', '#8a94b4');

/** A pencil that somebody has stuck into the ground: 27 high. */
export const tree = (assets: Assets, k: number): string => forge(assets, `ink_tree_${k}`, (bench) => pencil(bench, -3, k % 3 === 1 ? 23 : 27, 1.2, LACQUER[k % LACQUER.length] as Tone, k % 3 === 1));

/** A book that lies alone. `size` 1: 22 wide, 4.4 high, its back to +Z. */
export const lone = (assets: Assets, title: number): string => forge(assets, `ink_lone_${title}`, (bench) => tome(bench, { x: 0, y: 0, z: 0, wide: 22, tall: 4.4, deep: 14, title }));

/** Books that make the wall of a quay: 48 long, 6 high, their backs to +Z, and a floor of paper on top. */
export const quay = (assets: Assets, k: number): string =>
  forge(assets, `ink_quay_${k}`, (bench) => {
    const rng = new Random(`quay ${k}`);
    for (let i = 0; i < 2; i++) {
      const low = rng.range(2.6, 3.4);
      tome(bench, { x: -12 + i * 24, y: -2.6, z: rng.range(-0.5, 0.3), wide: 24.4, tall: low + 2.6, deep: 15, title: k * 2 + i, turn: rng.range(-0.02, 0.02) });
      tome(bench, { x: -11 + i * 23 + rng.range(-1, 1), y: low, z: rng.range(-1.2, -0.3), wide: 22, tall: 6 - low, deep: 14, title: k * 2 + i + 3, turn: rng.range(-0.04, 0.04) });
    }
  });

/** A matchbox: here it is a crate. 7 wide, 3 high, 5 deep; the label is on top and in front. */
export const crate = (assets: Assets): string =>
  forge(assets, 'ink_crate', (bench) => {
    const [cloth, skin] = [bench('cloth'), bench('skin')];
    const [w, h, d] = [3.5, 3, 2.5];
    const uv = [[0, 1], [1, 1], [1, 0], [0, 0]] as const;
    piece(cloth, [[-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d]], uv, WHITE, [0.85, 0.85, 1.05, 1.05]);
    piece(cloth, [[-w, h, d], [w, h, d], [w, h, -d], [-w, h, -d]], uv, WHITE, 1.1);
    piece(cloth, [[w, 0, -d], [-w, 0, -d], [-w, h, -d], [w, h, -d]], uv, WHITE, 0.8);
    // The drawer looks out, with a few heads in it.
    const brown = STRIKE;
    for (const side of [-1, 1]) {
      const p: Point[] = [[side * w, 0, d], [side * w, 0, -d], [side * w, h, -d], [side * w, h, d]];
      skin.quad((side > 0 ? p : p.reverse()) as [Point, Point, Point, Point], brown, 0.8);
    }
    skin.board(-w + 0.3, w + 1.6, [0.25, 0.25], [h - 0.5, h - 0.5], d - 0.25, 2 * d - 0.5, WOODEN[3] as Tone, 0.08);
    for (let i = 0; i < 5; i++) skin.ball(w + 1.1, h - 0.35, -1.7 + i * 0.85, 0.36, LACQUER[0] as Tone, 8, 6);
  });
const STRIKE = new THREE.Color('#5a3a34');

/** A sharpener: a house of steel with a round door. 9 wide, 6 high, 12 deep, its door to +Z. */
export const sharpener = (assets: Assets): string =>
  forge(assets, 'ink_sharpener', (bench) => {
    const metal = bench('metal');
    const outline = [[-4.5, 0], [-3.4, 1.5], [-3.2, 3], [-3.4, 4.5], [-4.5, 6], [4.5, 6], [3.4, 4.5], [3.2, 3], [3.4, 1.5], [4.5, 0]] as const;
    plate(metal, [...outline].reverse(), 6, 12, STEEL[0] as Tone);
    const door = bench('skin');
    door.lathe([0, 3, 6.05], [0, 0, 1], [[0, 0.001], [0.01, 1.9]], 24, INSIDE);
    metal.lathe([0, 3, 6], [0, 0, 1], [[0, 1.9], [0.25, 2.0], [0.25, 2.35], [0, 2.45]], 24, STEEL[1] as Tone);
    // The blade lies on the roof like a skylight, held by one screw.
    metal.beam([-3.4, 6.3, -4], [2.6, 6.3, 5], 3.2, 0.3, STEEL[1] as Tone, 0.05);
    bench('gold').lathe([-0.4, 6.4, 0.4], [0, 1, 0], [[0, 1], [0.35, 0.95], [0.5, 0.6], [0.5, 0.01]], 14, BRASS[1] as Tone);
  });
const INSIDE = new THREE.Color('#1a1830');

/** A protractor stands on the horizon like a rising sun: half a disc of amber plastic, radius 1, its foot at y = 0. */
export const protractor = (assets: Assets): string =>
  forge(assets, 'ink_protractor', (bench) => {
    const [body, marks] = [bench('crystal'), bench('skin')];
    const n = 36;
    const ring = (r0: number, r1: number, light: number, tone: Tone): void => {
      for (let i = 0; i < n; i++) {
        const [p, q] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI];
        body.quad([[Math.cos(p) * r0, Math.sin(p) * r0, 0], [Math.cos(p) * r1, Math.sin(p) * r1, 0], [Math.cos(q) * r1, Math.sin(q) * r1, 0], [Math.cos(q) * r0, Math.sin(q) * r0, 0]], tone, light);
      }
    };
    ring(0.52, 1, 0.8, AMBER[0] as Tone);
    ring(0.98, 1.0, 1.7, AMBER[1] as Tone);
    ring(0.5, 0.52, 1.7, AMBER[1] as Tone);
    // Not quite from the middle: a quad with two equal corners has no normal, and shows as a black hole.
    ring(0.004, 0.16, 0.8, AMBER[0] as Tone);
    for (const a of [0.02, Math.PI / 2, Math.PI - 0.02]) body.beam([Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0], [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0], 0.05, 0.01, AMBER[0] as Tone, 0.002);
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI;
      const long = i % 6 === 0 ? 0.12 : i % 2 === 0 ? 0.08 : 0.05;
      marks.beam([Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.012], [Math.cos(a) * (0.95 - long), Math.sin(a) * (0.95 - long), 0.012], 0.007, 0.004, INSIDE, 0.001);
    }
  });
const AMBER = tones('#e88a2a', '#ffd488');

/** A set square, 1 high and 1 wide, with its round hole. Blue plastic. */
export const setSquare = (assets: Assets): string =>
  forge(assets, 'ink_square', (bench) => {
    const [body, marks] = [bench('crystal'), bench('skin')];
    const blue = tones('#2a7ad8', '#8fd0ff');
    const outer = [[0, 0], [1, 0], [0, 1]] as const;
    const hole = circle(0.28, 0.28, 0.16, 24);
    // From the hole to the edges, in slices.
    const edge = (x: number, y: number): Point => {
      let best = Infinity;
      for (let i = 0; i < 3; i++) {
        const [px, py] = outer[i] as readonly [number, number];
        const [qx, qy] = outer[(i + 1) % 3] as readonly [number, number];
        const [ex, ey] = [qx - px, qy - py];
        const det = x * ey - y * ex;
        if (Math.abs(det) < 1e-9) continue;
        const t = ((px - 0.28) * ey - (py - 0.28) * ex) / det;
        if (t > 0) best = Math.min(best, t);
      }
      return [0.28 + x * best, 0.28 + y * best, 0];
    };
    const slices = 72;
    for (let i = 0; i < slices; i++) {
      const [p, q] = [(i / slices) * TAU, ((i + 1) / slices) * TAU];
      body.quad([[0.28 + Math.cos(p) * 0.16, 0.28 + Math.sin(p) * 0.16, 0], edge(Math.cos(p), Math.sin(p)), edge(Math.cos(q), Math.sin(q)), [0.28 + Math.cos(q) * 0.16, 0.28 + Math.sin(q) * 0.16, 0]], blue[0] as Tone, 0.8);
    }
    body.tube(hole, 0.008, 5, blue[1] as Tone, { closed: true });
    body.tube(outer.map(([x, y]): Point => [x, y, 0]), 0.009, 5, blue[1] as Tone, { closed: true });
    for (let i = 1; i < 20; i++) marks.beam([i / 22, 0.012, 0.012], [i / 22, i % 5 ? 0.04 : 0.07, 0.012], 0.005, 0.004, INSIDE, 0.001);
  });

/** A boat that lies at anchor, seen from any side: 9 long. */
export const moored = (assets: Assets): string => forge(assets, 'ink_moored', (bench) => boat(bench, 'sail'));

// ------------------------------------------------------------------------------ raft and page

/** Size of the page on the raft. */
export const PAGE = { wide: 15.5, tall: 21.9, low: 2.6 } as const;

/** A raft of pencils. The page stands on it like a sail, between two rulers, and a lamp takes care of it. The ink is at y = 0. */
export function raft(bench: Bench): void {
  const { wide, tall, low } = PAGE;
  for (let i = 0; i < 7; i++) lying(bench, -11.5 + (i % 2) * 1.2, 11.5 + (i % 3), 0.35, -5.2 + i * 1.75, 0.95, LACQUER[i % LACQUER.length] as Tone);
  const skin = bench('skin');
  for (const x of [-7.4, 0, 7.4]) skin.beam([x, 1.35, -6.4], [x, 1.35, 6.6], 0.55, 0.5, THREAD, 0.08);
  // The page, a little bent like every sheet.
  bent(bench('cloth'), 8, 8, (u, v) => [(u - 0.5) * wide, low + tall * (1 - v), 0.5 * Math.sin(Math.PI * u) - 0.4 * (1 - v)], undefined, WHITE, (u) => 0.94 + 0.1 * Math.sin(Math.PI * u));
  bent(bench('petal'), 1, 1, (u, v) => [(0.5 - u) * wide, low + tall * (1 - v), -0.1 - 0.4 * (1 - v)], undefined, new THREE.Color('#e8d8b4'));
  const wood = bench('wood');
  for (const x of [-1, 1]) wood.beam([x * (wide / 2 + 0.5), 0.8, 0.1], [x * (wide / 2 + 0.5), low + tall + 1.8, -0.35], 0.8, 0.7, WOODEN[1] as Tone, 0.1, x);
  wood.beam([-wide / 2 - 1.6, low + tall + 0.7, -0.4], [wide / 2 + 1.6, low + tall + 0.7, -0.4], 0.8, 0.8, WOODEN[0] as Tone, 0.1);
  wood.beam([-wide / 2 - 1.2, low - 0.4, 0.1], [wide / 2 + 1.2, low - 0.4, 0.1], 0.8, 1.2, WOODEN[2] as Tone, 0.1);
  for (const x of [-1, 1]) match(skin, [x * 4, 1.2, -5.4], [x * 4, low + tall * 0.8, -0.6], 0.5);
  lantern(bench, wide / 2 + 3, 12.4, 1.8, 1.5);
  skin.beam([wide / 2 + 0.6, 14, 0.2], [wide / 2 + 3.4, 14, 1.9], 0.3, 0.3, WOODEN[1] as Tone, 0.04);
}
const THREAD = new THREE.Color('#e8564c');

/** A springboard: a ruler on a pile of books, its free end at the origin, the books behind it at +X. */
export const springboard = (assets: Assets): string =>
  forge(assets, 'ink_springboard', (bench) => {
    ruler(bench('cloth'), 0, 30, 0, 1.5, 3.2);
    tome(bench, { x: 21, y: 1.8, z: 0, wide: 20, tall: 4.6, deep: 13, title: 5 % BOOKS });
    bench('gold').ball(24, 7.2, 0, [1.3, 0.8, 1.3], BRASS[1] as Tone, 12, 7);
  });

// --------------------------------------------------------------------------------- spilt dye

/**
 * Coloured ink that has run out of a bottle and into the river: a thick shining strip along `line` (world space), wide
 * as `wide` tells for each of its points. It pulses a little, because it is still running.
 */
export function spill(line: readonly THREE.Vector3[], wide: readonly number[], tone: THREE.ColorRepresentation): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3([...line]);
  const rows = 40;
  const columns = 12;
  const position: number[] = [];
  const side: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) {
    const k = j / rows;
    curve.getPoint(k, p);
    curve.getTangent(k, t);
    const l = Math.hypot(t.x, t.z) || 1;
    const [rx, rz] = [-t.z / l, t.x / l];
    const at = k * (wide.length - 1);
    const i0 = Math.min(wide.length - 2, Math.floor(at));
    const half = THREE.MathUtils.lerp(wide[i0] as number, wide[i0 + 1] as number, at - i0);
    for (let i = 0; i <= columns; i++) {
      const u = (i / columns) * 2 - 1;
      // Thick in the middle, round at the edges.
      position.push(p.x + rx * u * half, p.y + 0.9 * Math.sqrt(Math.max(0, 1 - u ** 4)) - 0.35, p.z + rz * u * half);
      side.push(u, k * curve.getLength(), rx, rz);
      if (i < columns && j < rows) {
        const q = j * (columns + 1) + i;
        index.push(q, q + 1, q + columns + 1, q + 1, q + columns + 2, q + columns + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uTone: { value: new THREE.Color(tone) } },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSide; uniform float uTime; varying vec4 vS; varying vec3 vW;
        void main() { vS = aSide; vec4 w = modelMatrix * vec4(position, 1.0); w.y += 0.13 * sin(aSide.y * 0.7 - uTime * 2.6) * (1.0 - aSide.x * aSide.x); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
      fragmentShader: /* glsl */ `
        varying vec4 vS; varying vec3 vW; uniform vec3 uTone;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        ${GLSL_LACQUER}
        void main() {
          float u = vS.x, wave = cos(vS.y * 0.7 - uTime * 2.6) * 0.1, n = texture2D(uNoise, vec2(u * 0.3, vS.y * 0.02 - uTime * 0.05)).r - 0.5;
          vec3 across = vec3(vS.z, 0.0, vS.w), along = vec3(vS.w, 0.0, -vS.z);
          vec3 N = normalize(vec3(0.0, 1.0, 0.0) + across * (u * u * u * 1.5 + n * 0.5) + along * wave);
          gl_FragColor = vec4(atmosphere(lacquer(vW, N, 0.2, vec4(uTone, 0.9)), vW, N), 1.0);
        }`,
    }),
  );
  mesh.userData.own = true;
  return mesh;
}

/** Clouds of matches, clips and drawing pins that somebody has dropped: small things near the shore. Radius 5. */
export const litter = (assets: Assets, k: number): string =>
  forge(assets, `ink_litter_${k}`, (bench) => {
    const rng = new Random(`litter ${k}`);
    const [skin, metal, gold] = [bench('skin'), bench('metal'), bench('gold')];
    for (let i = 0; i < 4; i++) {
      const [x, z, a] = [rng.range(-4, 4), rng.range(-4, 4), rng.range(0, TAU)];
      match(skin, [x, 0.25, z], [x + Math.cos(a) * 4.6, 0.3, z + Math.sin(a) * 4.6], 0.42);
    }
    for (let i = 0; i < 3; i++) pinned(gold, rng.range(-4.5, 4.5), rng.range(-4.5, 4.5), rng);
    loop(metal, rng.range(-3, 3), rng.range(-3, 3), rng.range(0, TAU));
  });

/** A drawing pin that lies on its back. */
function pinned(m: Mesher, x: number, z: number, rng: Random): void {
  m.lathe([x, 0.1, z], [rng.range(-0.2, 0.2), 1, rng.range(-0.2, 0.2)], [[0, 0.01], [0.02, 0.8], [0.2, 0.86], [0.3, 0.7], [0.34, 0.14], [1.5, 0.02]], 12, BRASS[1] as Tone);
}

/** A paper clip that lies flat. */
function loop(m: Mesher, x: number, z: number, turn: number): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const line = [[-1, -0.34], [-1, -0.86], [-0.55, -1], [0.55, -1], [1, -0.86], [1, -0.13], [0.6, 0], [-0.3, 0], [-0.62, -0.13], [-0.62, -0.7], [0, -0.82], [0.6, -0.7], [0.6, -0.3]] as const;
  m.tube(line.map(([u, v]): Point => [x + u * 0.9 * c - v * 4.4 * s, 0.25, z + u * 0.9 * s + v * 4.4 * c]), 0.16, 5, STEEL[1] as Tone);
}

// ------------------------------------------------------------------------------- light models

/** Models for things that are far away: a few triangles in the same colours. */
export const farQuill = (assets: Assets, k: number): string =>
  forge(assets, `ink_quill_far_${k}`, (bench) => {
    const m = bench('petal');
    const [dark, light] = FEATHERS[k % FEATHERS.length] as [Tone, Tone];
    const rows = 7;
    for (const side of [-1, 1]) {
      for (let i = 0; i < rows; i++) {
        const [p, q] = [i / rows, (i + 1) / rows];
        const at = (t: number, w: number): Point => [side * w * 2.2 * Math.sin(Math.PI * Math.min(1, 0.07 + 0.86 * t)) ** 0.6 + t * t * 1.4, 6 + t * 19, w];
        const corners: [Point, Point, Point, Point] = [at(p, 0), at(p, 1), at(q, 1), at(q, 0)];
        m.quad(side > 0 ? corners : ([...corners].reverse() as [Point, Point, Point, Point]), i % 2 ? light : dark, 1);
      }
    }
    bench('skin').beam([0, -2, 0], [0.4, 14, 0], 0.5, 0.4, light, 0.05);
  });
const FEATHERS = [tones('#c9cbe0', '#fffaf0'), tones('#2a2742', '#5b5f96'), tones('#8a5a36', '#f4dcae'), tones('#5a2c1c', '#e8a45c')] as const;

export const farBottle = (assets: Assets, kind: number): string =>
  forge(assets, `ink_bottle_far_${kind}`, (bench) => {
    const outlines = [
      [[0, 1.5], [0.4, 2], [2, 1.95], [3.4, 0.95], [4.4, 1]],
      [[0, 1.9], [2.6, 2], [3.4, 0.95], [3.7, 0.92]],
      [[0, 2], [2, 2], [3.7, 0.9], [4.5, 1]],
      [[0, 1.5], [3.2, 1.5], [4.5, 0.62], [5.4, 0.6]],
    ] as const;
    const line = outlines[kind] as readonly (readonly [number, number])[];
    const top = (line[line.length - 1] as readonly [number, number])[0];
    bench('crystal').lathe([0, 0, 0], [0, 1, 0], line, 8, (t) => (t < 0.5 ? DIM : PALE));
    bench('skin').lathe([0, top, 0], [0, 1, 0], [[0, 0.9], [0.9, 0.9], [0.92, 0.01]], 6, WOODEN[1] as Tone);
  });
const DIM = new THREE.Color('#808080');
const PALE = new THREE.Color('#f0f0f0');

export const farTree = (assets: Assets, k: number): string =>
  forge(assets, `ink_tree_far_${k}`, (bench) => {
    const m = bench('skin');
    const blunt = k % 3 === 1;
    const top = blunt ? 20 : 22.7;
    m.lathe([0, -3, 0], [0, 1, 0], [[0, 1.15], [top + 3, 1.15]], 6, LACQUER[k % LACQUER.length] as Tone);
    m.lathe([0, top, 0], [0, 1, 0], blunt ? [[0, 1.2], [2.6, 1], [3, 0.01]] : [[0, 1.15], [4.3, 0.02]], 6, blunt ? (LACQUER[0] as Tone) : (WOODEN[3] as Tone));
  });
