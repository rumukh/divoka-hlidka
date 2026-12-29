import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { block, circle, plate } from '../../scenes/town-kit';
import { CREAM, lampion, PLANK, STRIPES } from '../market';
import type { PieceMaker } from '../pieces';
import { tone } from '../shapes';
import type { DangerMaker } from '../things';
import { made } from './square-stalls';

/** The brass band and the fair: drums to bounce on, the bandstand with its giant tuba, towers of beams, and the big wheel. */

const GOLD = new THREE.Color('#e4ae44');
const RED = new THREE.Color('#cf2f38');
const NAVY = new THREE.Color('#2b4aa0');
const IRON = new THREE.Color('#4a4650');
const STONE = tones('#d8c8ae', '#c8b698', '#e4d6be', '#b8a68a');

// ----------------------------------------------------------------------------------------- drums

/** A drum of the band. Its skin gives way under her. */
const drum: PieceMaker = (solid) => {
  const r = solid.halfX * 1.1;
  const tall = solid.top - solid.bottom;
  const color = solid.id % 2 ? RED : NAVY;
  const body = made((bench) => {
    const m = bench('cloth');
    m.lathe([0, -tall, 0], [0, 1, 0], [[0, r * 0.96], [tall - 0.12, r * 0.96]], 34, color);
    // Golden diamonds, and cords from hoop to hoop.
    const n = Math.max(8, Math.round(r * 5));
    for (let i = 0; i < n; i++) {
      const [a0, a1, a2] = [i, i + 0.5, i + 1].map((k) => (k / n) * Math.PI * 2) as [number, number, number];
      const at = (a: number, y: number, out = 1.0): Point => [Math.cos(a) * r * out, y, Math.sin(a) * r * out];
      m.tube([at(a0, -0.4), at(a1, -tall + 0.3), at(a2, -0.4)], 0.055, 5, CREAM);
      bench('gold').quad([at(a1, -tall * 0.5 - tall * 0.16, 0.985), at(a1 - 0.8 / n, -tall * 0.5, 0.985), at(a1, -tall * 0.5 + tall * 0.16, 0.985), at(a1 + 0.8 / n, -tall * 0.5, 0.985)], GOLD);
    }
    for (const y of [-tall, -0.44]) bench('wood').lathe([0, y, 0], [0, 1, 0], [[0, r * 0.98], [0.02, r * 1.06], [0.34, r * 1.06], [0.36, r * 0.98]], 34, tone('#f3dfb4'));
  });
  const skin = made((bench) => {
    const m = bench('cloth');
    m.lathe([0, 0, 0], [0, 1, 0], [[-0.1, r * 1.0], [0, r * 0.95], [0.001, r * 0.6], [0.002, 0.001]], 34, (_t, i) => (i > 1 ? tone('#fbf1dc') : CREAM));
    // The sign of the band: a post horn in a ring.
    m.lathe([0, 0.012, 0], [0, 1, 0], [[0, r * 0.7], [0.002, r * 0.62]], 34, color);
    m.tube(circle(0, 0, r * 0.26, 20).map(([a, b]): Point => [a - r * 0.05, 0.03, b]), r * 0.05, 5, GOLD, { closed: true });
    m.tube([[-r * 0.05, 0.03, -r * 0.26], [r * 0.2, 0.03, -r * 0.24], [r * 0.46, 0.03, -r * 0.1]], (t) => r * (0.045 + 0.1 * t * t), 6, GOLD);
    m.tube([[-r * 0.05, 0.03, r * 0.26], [-r * 0.34, 0.03, r * 0.22], [-r * 0.46, 0.03, r * 0.1]], r * 0.04, 5, GOLD);
  });
  const root = new THREE.Group();
  root.add(body, skin);
  root.userData.springs = skin;
  return root;
};

// ------------------------------------------------------------------------------------- bandstand

/** Where the bell of the tuba opens in the floor of the stage, from its middle; the draft stands above it. */
export const TUBA = { s: 12.5, x: 4.4, r: 4.3 };
/** The roof covers this part of the stage. */
const ROOF = { from: 16.8, to: 2, half: 12.4, high: 7.6 };

/** The bandstand: a floor of boards, cloth all around, columns with ribbons, a striped roof over its front, and the bell of the tuba. */
const stage: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const tall = -k.below;
  return made((bench) => {
    const wood = bench('wood');
    const n = Math.round(l * 2 / 0.95);
    const [tz, tx, tr] = [-TUBA.s, TUBA.x, TUBA.r * 0.98];
    for (let i = 0; i < n; i++) {
      const z = l - ((i + 0.5) * l * 2) / n;
      const wide = (l * 2) / n - 0.04;
      const color = PLANK[(i * 5 + 1) % 4] as Tone;
      const cut = Math.abs(z - tz) < tr ? Math.sqrt(tr * tr - (z - tz) ** 2) : 0;
      const spans: [number, number][] = cut > 0.3 ? [[-w, tx - cut], [tx + cut, w]] : [[-w, w * 0.1 * ((i % 3) - 1)], [w * 0.1 * ((i % 3) - 1) + 0.04, w]];
      for (const [a, b] of spans) if (b - a > 0.2) wood.beam([a, -0.12, z], [b, -0.12, z], 0.24, wide, color, 0.03, i);
    }
    // The front and the sides: a skirt with swags, and a golden edge.
    const cloth = bench('cloth');
    const swag = (p: Point, q: Point, parts: number): void => {
      for (let i = 0; i < parts; i++) {
        const at = (t: number, y: number, out = 0): Point => {
          const f = (i + t) / parts;
          const [dx, dz] = [q[0] - p[0], q[2] - p[2]];
          const long = Math.hypot(dx, dz);
          return [p[0] + dx * f - (dz / long) * out, y, p[2] + dz * f + (dx / long) * out];
        };
        cloth.quad([at(0, -tall + 0.05), at(1, -tall + 0.05), at(1, -0.3), at(0, -0.3)], i % 2 ? CREAM : RED, [0.7, 0.7, 1, 1]);
        const curve = Array.from({ length: 9 }, (_, j): Point => at(j / 8, -0.4 - Math.sin((j / 8) * Math.PI) * 0.7, 0.12));
        cloth.tube(curve, (t) => 0.1 + 0.2 * Math.sin(t * Math.PI), 6, tone('#e8a02e'));
        bench('gold').ball(...at(0, -0.42, 0.14), 0.22, GOLD, 8, 6);
      }
    };
    swag([-w, 0, l + 0.02], [w, 0, l + 0.02], 11);
    swag([w + 0.02, 0, l], [w + 0.02, 0, -l], 15);
    swag([-w - 0.02, 0, -l], [-w - 0.02, 0, l], 15);
    bench('gold').beam([-w, -0.16, l + 0.06], [w, -0.16, l + 0.06], 0.16, 0.24, GOLD, 0.05);
    for (const s of [-1, 1]) bench('gold').beam([s * (w + 0.06), -0.16, l], [s * (w + 0.06), -0.16, -l], 0.16, 0.24, GOLD, 0.05);
    // Columns with a ribbon around them.
    const { from, to, half, high } = ROOF;
    for (const z of [from, to]) for (const s of [-1, 1]) {
      const x = s * (half - 0.7);
      bench('plaster').lathe([x, 0, z], [0, 1, 0], [[0, 0.62], [0.3, 0.64], [0.5, 0.4], [high - 0.7, 0.32], [high - 0.4, 0.56], [high, 0.6]], 14, CREAM);
      cloth.tube(Array.from({ length: 40 }, (_, i): Point => [x + Math.cos(i * 0.62) * 0.4, 0.6 + (i / 39) * (high - 1.5), z + Math.sin(i * 0.62) * 0.4]), 0.1, 5, RED);
    }
    // The roof: two slopes to the front and the back, two to the sides, with a scalloped edge.
    const [z0, z1] = [from + 1.4, to - 1.4];
    const mid = (z0 + z1) / 2;
    const top = high + 4.4;
    const panel = (a: Point, b: Point, c: Point, d: Point, parts: number): void => {
      const mix = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      for (let i = 0; i < parts; i++) {
        const [t0, t1] = [i / parts, (i + 1) / parts];
        const color = i % 2 ? CREAM : RED;
        for (let j = 0; j < 3; j++) {
          const at = (t: number, v: number): Point => {
            const p = mix(mix(a, b, t), mix(d, c, t), v);
            return [p[0], p[1] - 0.7 * Math.sin(v * Math.PI) * 0.8, p[2]];
          };
          cloth.quad([at(t0, j / 3), at(t1, j / 3), at(t1, (j + 1) / 3), at(t0, (j + 1) / 3)], color, 1);
        }
        const [p, q] = [mix(a, b, t0), mix(a, b, t1)];
        const low = (t: number): Point => { const e = mix(p, q, t); return [e[0], e[1] - 0.5 - 0.45 * Math.sin(t * Math.PI), e[2]]; };
        for (let j = 0; j < 4; j++) cloth.quad([low(j / 4), low((j + 1) / 4), mix(p, q, (j + 1) / 4), mix(p, q, j / 4)], color, 0.92);
      }
    };
    const edge = half + 0.7;
    panel([-edge, high, z0], [edge, high, z0], [2.6, top, mid], [-2.6, top, mid], 15);
    panel([edge, high, z1], [-edge, high, z1], [-2.6, top, mid], [2.6, top, mid], 15);
    panel([edge, high, z0], [edge, high, z1], [2.6, top, mid], [2.6, top, mid], 9);
    panel([-edge, high, z1], [-edge, high, z0], [-2.6, top, mid], [-2.6, top, mid], 9);
    bench('gold').tube([[-2.7, top, mid], [2.7, top, mid]], 0.22, 8, GOLD);
    for (const x of [-2.6, 2.6]) {
      bench('gold').ball(x, top + 0.3, mid, 0.42, GOLD, 10, 8);
      bench('metal').tube([[x, top, mid], [x, top + 3, mid]], 0.06, 5, IRON);
      plate(cloth, [[x + 0.06, top + 3], [x + 0.06, top + 1.9], [x + 1.9, top + 2.3], [x + 1.5, top + 2.6], [x + 1.9, top + 2.9]].reverse() as [number, number][], mid, 0.04, x < 0 ? RED : NAVY);
    }
    // Beams below the roof, with lampions.
    for (const z of [from, to]) wood.beam([-half + 0.4, high - 0.1, z], [half - 0.4, high - 0.1, z], 0.34, 0.34, PLANK[1] as Tone, 0.06);
    for (const s of [-1, 1]) wood.beam([s * (half - 0.7), high - 0.1, from], [s * (half - 0.7), high - 0.1, to], 0.34, 0.34, PLANK[1] as Tone, 0.06);
    for (let i = 0; i < 7; i++) lampion(bench, -9 + i * 3, high - 1.1 - (i % 2) * 0.4, from - 0.2, 0.44, tones('#ff6a3a', '#ffc83a', '#5aa8f0', '#f07aa8')[i % 4] as Tone);
    tuba(bench);
  });
};

/** More places along a line, so that it bends softly. */
function smoothLine(points: readonly Point[], count: number): Point[] {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return curve.getPoints(count).map((p): Point => [p.x, p.y, p.z]);
}

/** The giant tuba: its bell opens in the floor, its coils rise beside the stage. */
function tuba(bench: Parameters<Parameters<typeof made>[0]>[0]): void {
  const m = bench('gold');
  const [x, z, r] = [TUBA.x, -TUBA.s, TUBA.r];
  // A flat golden flower to stand on, with a star over its dark mouth.
  m.lathe([x, 0, z], [0, 1, 0], [[-1.4, r * 0.8], [-0.3, r * 0.99], [0.2, r * 1.06], [0.34, r * 1.02], [0.26, r * 0.95], [0.04, r * 0.84], [0, r * 0.55], [-0.02, r * 0.34]], 44, (_t, i) => (i === 3 ? tone('#ffdc86') : GOLD), (t, a) => 1 + 0.012 * Math.cos(a * 12) * t);
  bench('metal').lathe([x, -0.08, z], [0, 1, 0], [[0, r * 0.36], [0.001, 0.001]], 26, tone('#5a3a14'));
  for (let i = 0; i < 6; i++) m.beam([x, -0.02, z], [x + Math.cos((i * Math.PI) / 3) * r * 0.36, -0.02, z + Math.sin((i * Math.PI) / 3) * r * 0.36], 0.16, 0.08, GOLD, 0.02);
  m.ball(x, 0, z, [0.34, 0.1, 0.34], GOLD, 10, 6);
  // From under the floor to the side, up in two great coils, and to the mouthpiece.
  const [cx, cy, cz] = [15.4, 3.6, z - 0.4];
  m.tube(smoothLine([[x + r * 0.9, -1.8, z], [11, -2.2, z], [14, -1.6, z], [17.6, 0.4, z], [19, 3.6, z - 0.1], [17.8, 6.6, z - 0.2], [15.4, 7.6, z - 0.3], [12.8, 6.4, z - 0.4], [12, 3.8, z - 0.5], [13, 1.4, z - 0.6], [15.4, 0.6, z - 0.7], [17.2, 2.2, z - 0.8], [17.4, 4.6, z - 0.9], [15.6, 6.2, z - 1], [13.8, 5.4, z - 1.1], [13.4, 4, z - 0.6]], 72), (t) => 1.15 - 0.98 * t ** 0.7, 16, GOLD);
  for (let i = 0; i < 3; i++) {
    m.lathe([cx - 1.1 + i * 1.1, cy - 1.2, cz + 0.5], [0, 1, 0], [[0, 0.4], [0.05, 0.44], [2.1, 0.44], [2.15, 0.36], [2.6, 0.12], [3 - i * 0.2, 0.12], [3.02 - i * 0.2, 0.42], [3.12 - i * 0.2, 0.42], [3.13 - i * 0.2, 0.001]], 14, i === 1 ? tone('#ffd980') : GOLD);
  }
}

// ----------------------------------------------------------------------------------- towers, wheel

/** A platform on a tower of beams, with a banner on each side. */
const crowsnest: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const tall = -k.below;
  return made((bench) => {
    const wood = bench('wood');
    const n = Math.round((w * 2) / 0.66);
    for (let i = 0; i < n; i++) wood.beam([-w + ((i + 0.5) * w * 2) / n, -0.11, l], [-w + ((i + 0.5) * w * 2) / n, -0.11, -l], (w * 2) / n - 0.05, 0.22, PLANK[i % 4] as Tone, 0.03, i);
    const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    const foot = (sx: number, sz: number, y: number): Point => {
      const out = 1 + 0.32 * (-y / tall);
      return [sx * (w - 0.35) * out, y, sz * (l - 0.35) * out];
    };
    legs.forEach(([sx, sz], i) => {
      wood.beam(foot(sx, sz, -tall), foot(sx, sz, -0.2), 0.36, 0.36, PLANK[2] as Tone, 0.06, i);
      const [tx, tz] = legs[(i + 1) % 4] as readonly [number, number];
      const levels = Math.max(2, Math.round(tall / 5));
      for (let j = 0; j < levels; j++) {
        const [y0, y1] = [(-tall * (j + 1)) / levels, (-tall * j) / levels - 0.3];
        wood.beam(foot(sx, sz, y1), foot(tx, tz, y1), 0.2, 0.24, PLANK[1] as Tone, 0.04, j);
        wood.beam(foot(sx, sz, y0), foot(tx, tz, y1), 0.13, 0.2, PLANK[(i + j) % 4] as Tone, 0.03, j);
        wood.beam(foot(tx, tz, y0), foot(sx, sz, y1), 0.13, 0.2, PLANK[(i + j + 1) % 4] as Tone, 0.03, j);
      }
    });
    for (const s of [-1, 1]) {
      block(wood, s * (w - 0.1), 0, l - 0.12, 0.16, 1.05, 0.16, PLANK[2] as Tone, 0.03);
      block(wood, s * (w - 0.1), 0, -l + 0.12, 0.16, 1.05, 0.16, PLANK[2] as Tone, 0.03);
      bench('cloth').tube([[s * (w - 0.1), 1, l - 0.1], [s * (w - 0.1), 0.76, 0], [s * (w - 0.1), 1, -l + 0.1]], 0.06, 5, tone('#d8bd86'));
      // Banners with a note on them.
      const m = bench('cloth');
      for (const [z, face] of [[l + 0.12, 1], [-l - 0.12, -1]] as const) {
        const rows = 7;
        const x0 = s * 1.45 - 0.95;
        const wave = (t: number): number => z + face * 0.2 * Math.sin(t * 5 + s);
        const at = (u: number, t: number, out = 0): Point => [x0 + u * 1.9, -0.5 - t * 4.8, wave(t) + face * out];
        const strip = (u0: number, u1: number, t0: number, t1: number, color: Tone, out: number): void => {
          const p: [Point, Point, Point, Point] = [at(u0, t1, out), at(u1, t1, out), at(u1, t0, out), at(u0, t0, out)];
          m.quad(face > 0 ? p : [p[1], p[0], p[3], p[2]], color, 1 - t0 * 0.2);
        };
        for (let i = 0; i < rows; i++) {
          strip(0, 1, i / rows, (i + 1) / rows, s > 0 ? RED : NAVY, 0);
          for (const [u0, u1] of [[0, 0.09], [0.91, 1]] as const) strip(u0, u1, i / rows, (i + 1) / rows, GOLD, 0.02);
        }
        strip(0, 1, 0.94, 1, GOLD, 0.03);
        for (const [u, t] of [[0.3, 0.62], [0.7, 0.56]] as const) m.ball(...at(u, t, 0.04), [0.24, 0.18, 0.05], CREAM, 9, 5);
        for (const [u, t0, t1] of [[0.4, 0.3, 0.62], [0.8, 0.24, 0.56]] as const) m.tube([at(u, t0, 0.05), at(u, (t0 + t1) / 2, 0.05), at(u, t1, 0.05)], 0.05, 5, CREAM);
        m.tube([at(0.4, 0.3, 0.05), at(0.6, 0.27, 0.05), at(0.8, 0.24, 0.05)], 0.1, 5, CREAM);
      }
    }
  });
};

/** Half width of the big wheel, how high above the gondolas their axles are, and where it stands. */
export const WHEEL = { half: 3.3, hang: 3.3 };

/** A gondola: an open boat that hangs from the rim of the wheel. */
const gondola: PieceMaker = (solid) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const colors = [RED, tone('#f0a42a'), tone('#3f8f6a'), NAVY, tone('#d8609a'), tone('#7a4fb0')];
  const color = colors[solid.id % 6] as Tone;
  return made((bench) => {
    const wood = bench('wood');
    const n = 7;
    for (let i = 0; i < n; i++) wood.beam([-w + ((i + 0.5) * w * 2) / n, -0.1, l], [-w + ((i + 0.5) * w * 2) / n, -0.1, -l], (w * 2) / n - 0.04, 0.2, PLANK[i % 4] as Tone, 0.03, i);
    // Its sides curve like those of a boat, highest at both ends.
    const m = bench('cloth');
    for (const s of [-1, 1]) {
      const rows = 10;
      const at = (t: number, y: number): Point => {
        const z = l - t * l * 2;
        const lift = 0.5 + 0.55 * Math.abs(t * 2 - 1) ** 2;
        return [s * (w + 0.1 + 0.24 * y), -0.9 + y * (0.9 + lift), z * (1 + 0.1 * y)];
      };
      for (let i = 0; i < rows; i++) {
        const [t0, t1] = [i / rows, (i + 1) / rows];
        for (let j = 0; j < 3; j++) {
          const p: [Point, Point, Point, Point] = [at(t0, j / 3), at(t1, j / 3), at(t1, (j + 1) / 3), at(t0, (j + 1) / 3)];
          m.quad(s > 0 ? p : [p[1], p[0], p[3], p[2]], j === 1 ? CREAM : color, 0.8 + j * 0.12);
        }
      }
      bench('gold').tube(Array.from({ length: 11 }, (_, i): Point => at(i / 10, 1)), 0.1, 6, GOLD);
      // Arms up to the axle.
      for (const z of [-l * 0.7, l * 0.7]) bench('metal').tube([[s * (w + 0.2), 0, z], [s * (w + 0.34), 1.8, z * 0.6], [s * (w + 0.42), WHEEL.hang, 0]], 0.085, 6, IRON);
      bench('gold').ball(s * (w + 0.45), WHEEL.hang, 0, 0.26, GOLD, 9, 7);
    }
    m.quad([[-w, -0.9, l], [w, -0.9, l], [w, -0.22, l * 1.02], [-w, -0.22, l * 1.02]], color, 0.8);
    m.quad([[w, -0.9, -l], [-w, -0.9, -l], [-w, -0.22, -l * 1.02], [w, -0.22, -l * 1.02]], color, 0.8);
    m.quad([[-w, -0.9, -l], [w, -0.9, -l], [w, -0.9, l], [-w, -0.9, l]], color, 0.6);
  });
};

/** A merry-go-round. She stands on its roof; below it the horses go up and down. What turns is in `userData.turns`. */
const carousel: PieceMaker = (solid, k) => {
  const r = solid.halfX * 1.12;
  const tall = -k.below;
  const root = new THREE.Group();
  const roof = made((bench) => {
    const m = bench('cloth');
    const n = 24;
    const at = (i: number, far: number, y: number): Point => [Math.cos((i / n) * Math.PI * 2) * far, y, Math.sin((i / n) * Math.PI * 2) * far];
    for (let i = 0; i < n; i++) {
      const color = i % 2 ? CREAM : RED;
      const rows = [[r, -0.34], [r * 0.7, -0.06], [r * 0.3, 0.02], [0.02, 0.06]] as const;
      for (let j = 0; j < 3; j++) {
        const [r0, y0] = rows[j] as readonly [number, number];
        const [r1, y1] = rows[j + 1] as readonly [number, number];
        m.quad([at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1)], color, [0.92, 0.92, 1.04, 1.04]);
      }
      // A painted board around its edge, with a mirror and a lamp in each field.
      bench('wood').quad([at(i + 1, r * 1.01, -1.9), at(i, r * 1.01, -1.9), at(i, r * 1.04, -0.3), at(i + 1, r * 1.04, -0.3)], i % 2 ? NAVY : tone('#f0b840'), 1);
      m.quad([at(i + 1, r * 1.0, -2.5), at(i, r * 1.0, -2.5), at(i, r * 1.01, -1.9), at(i + 1, r * 1.01, -1.9)], color, 0.95);
      bench('glow').ball(...at(i + 0.5, r * 1.06, -0.36), 0.15, tone('#ffd27a'), 6, 5);
      bench('gold').ball(...at(i + 0.5, r * 1.03, -1.1), 0.26, GOLD, 8, 6);
    }
    bench('gold').ball(0, 0.4, 0, 0.5, GOLD, 12, 9);
  });
  const turns = made((bench) => {
    const wood = bench('wood');
    bench('plaster').lathe([0, -tall + 0.5, 0], [0, 1, 0], [[0, 1.7], [tall - 1.4, 1.7]], 12, (_t, i) => (i ? CREAM : RED), (_t, a) => 1 + 0.04 * Math.cos(a * 6));
    for (let i = 0; i < 12; i++) plate(bench('window'), [[-0.4, 1], [0.4, 1], [0.4, 3.4], [-0.4, 3.4]].map(([a, b]) => [a as number, (b as number) - tall + 1] as const), 1.72, 0.02, tone('#9fc4e4'), 0.4);
    wood.lathe([0, -tall + 0.08, 0], [0, 1, 0], [[0, r * 0.98], [0.42, r * 0.98], [0.43, 0.001]], 40, (_t, i) => (i ? (PLANK[1] as Tone) : RED));
    const coats = tones('#fbf3e2', '#c98a4a', '#3a3436', '#d8a8b8', '#a8c0d8', '#e8c07a');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72];
      bench('gold').tube([[x, -tall + 0.4, z], [x, -0.6, z]], 0.09, 7, GOLD);
      horse(bench, x, -tall + 1.6 + 0.5 * Math.sin(i * 2.4), z, a, coats[i % 6] as Tone, i % 2 ? RED : NAVY);
    }
  });
  root.add(roof, turns);
  root.userData.turns = turns;
  return root;
};

/** A wooden horse that gallops around the middle. */
function horse(bench: Parameters<Parameters<typeof made>[0]>[0], x: number, y: number, z: number, a: number, coat: Tone, saddle: Tone): void {
  const [fx, fz] = [-Math.sin(a), Math.cos(a)];
  const at = (ahead: number, up: number, out = 0): Point => [x + fx * ahead + Math.cos(a) * out, y + up, z + fz * ahead + Math.sin(a) * out];
  const m = bench('skin');
  m.tube([at(-0.95, 0.9), at(-0.5, 1.02), at(0, 0.95), at(0.6, 1.05), at(0.9, 1.15)], (t) => 0.44 + 0.08 * Math.cos(t * 6.3), 10, coat);
  m.tube([at(0.75, 1.15), at(1.1, 1.75), at(1.2, 2.25)], (t) => 0.36 - 0.12 * t, 9, coat);
  m.tube([at(1.12, 2.3), at(1.5, 2.2), at(1.85, 1.95)], (t) => 0.24 - 0.09 * t, 9, coat);
  for (const s of [-1, 1]) {
    m.tube([at(0.7, 0.9, s * 0.26), at(1.35, 0.7, s * 0.28), at(1.25, 0.1, s * 0.28)], (t) => 0.17 - 0.06 * t, 7, coat);
    m.tube([at(-0.75, 0.9, s * 0.26), at(-1.15, 0.4, s * 0.28), at(-1.6, 0.15, s * 0.28)], (t) => 0.2 - 0.09 * t, 7, coat);
    m.ball(...at(1.4, 2.32, s * 0.19), 0.05, tone('#2a2428'), 6, 4);
    m.tube([at(1.1, 2.42, s * 0.12), at(1.12, 2.72, s * 0.15)], (t) => 0.09 * (1 - 0.7 * t), 5, coat);
  }
  const cloth = bench('cloth');
  cloth.tube([at(1.05, 2.5), at(0.85, 2.1), at(0.6, 1.55)], 0.13, 6, saddle);
  cloth.tube([at(-0.95, 1.1), at(-1.4, 1.1), at(-1.7, 0.6)], (t) => 0.16 - 0.08 * t, 6, saddle);
  cloth.tube([at(-0.3, 1.32), at(0, 1.4), at(0.3, 1.34)], 0.3, 8, saddle);
}
/** The turning part of the big wheel: two rims, spokes and lamps. Its origin is the axle, which lies along X. */
export function bigWheel(radius: number): THREE.Group {
  return made((bench) => {
    const { half } = WHEEL;
    const m = bench('metal');
    for (const s of [-1, 1]) {
      const x = s * (half - 0.35);
      const ring = (r: number, thick: number, color: Tone): void => m.tube(circle(0, 0, r, 48).map(([a, b]): Point => [x, a, b]), thick, 7, color, { closed: true });
      ring(radius, 0.16, RED);
      ring(radius * 0.72, 0.1, CREAM);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        bench('wood').beam([x, 0, 0], [x, Math.cos(a) * radius, Math.sin(a) * radius], 0.14, 0.18, (i % 2 ? CREAM : RED) as Tone, 0.03, i);
      }
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        bench('glow').ball(x + s * 0.2, Math.cos(a) * radius, Math.sin(a) * radius, 0.13, tone(i % 3 ? '#ffd27a' : '#ff9a5a'), 6, 5);
      }
      bench('gold').lathe([x, 0, 0], [s, 0, 0], [[0, 1.4], [0.12, 1.5], [0.3, 1.1], [0.5, 0.5], [0.52, 0.001]], 22, GOLD, (_t, a) => 1 + 0.05 * Math.cos(a * 12));
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      m.tube([[-half + 0.35, Math.cos(a) * radius, Math.sin(a) * radius], [half - 0.35, Math.cos(a) * radius, Math.sin(a) * radius]], 0.07, 6, IRON);
    }
    m.tube([[-half - 1, 0, 0], [half + 1, 0, 0]], 0.3, 10, IRON);
  });
}

/** What the big wheel turns in: two frames from the ground to the axle, `high` above it. */
export function wheelStand(high: number): THREE.Group {
  return made((bench) => {
    const wood = bench('wood');
    for (const s of [-1, 1]) {
      const x = s * (WHEEL.half + 0.75);
      for (const z of [-7, 7]) wood.beam([x + s * 1.4, 0, z], [x, high + 0.3, z * 0.03], 0.5, 0.5, RED, 0.08);
      for (const [y, reach] of [[high * 0.34, 4.7], [high * 0.66, 2.5]] as const) wood.beam([x + s * 1.4 * (1 - y / high), y, -reach], [x + s * 1.4 * (1 - y / high), y, reach], 0.3, 0.34, CREAM, 0.05);
      block(bench('plaster'), x + s * 1.4, 0, -7, 1.5, 0.8, 1.5, STONE[1] as Tone, 0.12);
      block(bench('plaster'), x + s * 1.4, 0, 7, 1.5, 0.8, 1.5, STONE[1] as Tone, 0.12);
      bench('gold').ball(x + s * 0.4, high, 0, 0.6, GOLD, 12, 9);
    }
  });
}

/** A big striped tent of the fair, for the background: `r` wide. */
export function fairTent(r: number, colors: keyof typeof STRIPES): THREE.Group {
  return made((bench) => {
    const m = bench('cloth');
    const [a, b] = (STRIPES[colors] as readonly [string, string]).map((each) => tone(each)) as [Tone, Tone];
    const n = 18;
    const at = (i: number, far: number, y: number): Point => [Math.cos((i / n) * Math.PI * 2) * far, y, Math.sin((i / n) * Math.PI * 2) * far];
    const high = r * 0.75;
    for (let i = 0; i < n; i++) {
      const color = i % 2 ? a : b;
      m.quad([at(i + 1, r, 0), at(i, r, 0), at(i, r, high), at(i + 1, r, high)], color, [0.75, 0.75, 1, 1]);
      const rows = [[r * 1.08, high], [r * 0.6, high * 1.5], [r * 0.24, high * 2.2], [0.05, high * 2.9]] as const;
      for (let j = 0; j < 3; j++) {
        const [r0, y0] = rows[j] as readonly [number, number];
        const [r1, y1] = rows[j + 1] as readonly [number, number];
        m.quad([at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1)], color, 1);
      }
      m.quad([at(i + 1, r * 1.09, high - 0.7), at(i, r * 1.09, high - 0.7), at(i, r * 1.08, high), at(i + 1, r * 1.08, high)], i % 2 ? b : a, 0.95);
    }
    bench('metal').tube([[0, high * 2.8, 0], [0, high * 2.9 + 2.4, 0]], 0.08, 5, IRON);
    plate(m, [[0.08, high * 2.9 + 1.2], [2, high * 2.9 + 1.8], [0.08, high * 2.9 + 2.4]], 0, 0.04, a);
  });
}

// ----------------------------------------------------------------------------------------- dangers

/** The slide of a trombone that goes in and out across the stage. The player stands on the left. */
const slide: DangerMaker = (d) => {
  const half = d.size[1];
  const root = made((bench) => {
    const m = bench('gold');
    const r = 0.16;
    // Two tubes that end in a bow; they reach back into the part that the player holds.
    for (const y of [-0.3, 0.3]) m.tube([[-half - 7.4, y, 0], [half - 0.3, y, 0]], r, 9, GOLD);
    m.tube(Array.from({ length: 9 }, (_, i): Point => [half - 0.3 + Math.sin((i / 8) * Math.PI) * 0.34, -0.3 * Math.cos((i / 8) * Math.PI), 0]), r * 1.2, 9, tone('#ffd980'));
    bench('metal').tube([[-half + 0.6, -0.3, 0], [-half + 0.6, 0.3, 0]], 0.1, 7, tone('#dfe6ea'));
    m.ball(half + 0.1, 0, 0, [0.12, 0.2, 0.24], GOLD, 8, 6);
  });
  return { root };
};

/** Two cymbals that clash together. */
const cymbals: DangerMaker = (d) => {
  const r = d.size[2] * 1.05;
  const root = new THREE.Group();
  const plates = [-1, 1].map((s) => {
    const g = made((bench) => {
      bench('gold').lathe([0, 0, 0], [-s, 0, 0], [[0, r], [-0.05, r * 0.98], [-0.16, r * 0.4], [-0.36, r * 0.24], [-0.42, 0.001]], 30, (_t, i) => (i % 2 ? GOLD : tone('#f7cc6a')));
      bench('gold').lathe([0, 0, 0], [s, 0, 0], [[0, r], [0.01, r * 0.98], [0.12, r * 0.4], [0.3, r * 0.22], [0.31, 0.001]], 30, tone('#d89a34'));
      bench('cloth').tube([[s * 0.4, -0.2, 0], [s * 0.75, 0, 0], [s * 0.4, 0.2, 0]], 0.1, 6, RED);
      bench('metal').tube([[s * 0.5, 0, 0], [s * 0.9, -d.size[2], 0], [s * 0.6, -d.size[2] - 0.6, 0]], 0.09, 6, IRON);
    });
    root.add(g);
    return g;
  });
  root.add(
    made((bench) => {
      bench('metal').lathe([0, -d.y + 3.4 - 0.02, 0], [0, 1, 0], [[0, 0.9], [0.12, 0.9], [0.16, 0.2]], 14, IRON);
      bench('metal').tube([[0, -1.4, 0], [0, -d.size[2] - 0.5, 0]], 0.12, 7, IRON);
      bench('metal').tube([[-1.6, -d.size[2] - 0.5, 0], [1.6, -d.size[2] - 0.5, 0]], 0.09, 6, IRON);
    }),
  );
  let open = 1;
  return {
    root,
    update: (power, _turn, now, dt) => {
      const goal = power === 2 ? 0.05 + 0.05 * Math.sin(now * 60) : 1.35 + (power > 0 ? 0.3 * power + 0.04 * Math.sin(now * 50) : 0);
      open += (goal - open) * (1 - Math.exp(-dt * (power === 2 ? 26 : 7)));
      plates.forEach((each, i) => {
        each.position.x = (i ? 1 : -1) * open;
        each.rotation.z = (i ? -1 : 1) * 0.16 * (open - 0.1);
      });
    },
  };
};

/** The rest of the trombone, which the player holds: for the scenery, at the place of the slide. */
export function trombone(): THREE.Group {
  return made((bench) => {
    const m = bench('gold');
    // Its bell looks along the slide; the bow goes over the shoulder of the player, at x = 0.
    m.tube([[3.6, -0.3, 0], [0.4, -0.3, 0], [0.2, -0.3, 0]], 0.2, 8, tone('#f7cc6a'));
    m.tube([[3.6, 0.3, 0], [-1.4, 0.3, 0], [-2, 0.7, 0], [-1.6, 1.2, 0], [0.6, 1.25, 0]], 0.17, 8, GOLD);
    m.lathe([0.4, 1.25, 0], [1, 0.04, 0], [[0, 0.18], [1.4, 0.26], [2.2, 0.5], [2.7, 1.0], [2.8, 1.24], [2.72, 1.02], [2.1, 0.44], [1.2, 0.12]], 24, GOLD);
    bench('metal').tube([[3.2, -0.3, 0], [3.2, 0.3, 0]], 0.09, 6, tone('#dfe6ea'));
  });
}

export const BAND_PIECES: Readonly<Record<string, PieceMaker>> = { drum, stage, crowsnest, gondola, carousel };
export const BAND_DANGERS: Readonly<Record<string, DangerMaker>> = { slide, cymbals };
