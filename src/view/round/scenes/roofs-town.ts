import { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import { type Mesher, type Point, type Tone, tones } from '../../mesher';
import { forge } from '../../scenes/town-kit';
import { Wall } from './roofs-kit';

/** The town around: whole quarters for the distance, each with its lights. */

const WALLS = tones('#c49a6c', '#a86a5c', '#7c9a92', '#8c88ac', '#c8b48c', '#7890b4');
const ROOFS = tones('#84503e', '#744640', '#925c46', '#604654', '#504a62');
const LIGHTS = tones('#ffb44a', '#ffc86a', '#ff9e38', '#ffdc9a');

/** One small house: walls that shine at their feet, a roof, a chimney, and lit windows. */
function cottage(m: Mesher, glass: Mesher, x: number, z: number, turn: number, wide: number, deep: number, eaves: number, rise: number, random: Random): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const at = (px: number, y: number, pz: number): Point => [x + px * cos + pz * sin, y, z - px * sin + pz * cos];
  const wall = random.pick(WALLS);
  const roof = random.pick(ROOFS);
  const [w, d] = [wide / 2, deep / 2];
  for (const [px, pz, half, off] of [[0, 1, w, d], [0, -1, w, d], [1, 0, d, w], [-1, 0, d, w]] as const) {
    const out: Point = [px * cos + pz * sin, 0, -px * sin + pz * cos];
    const face = new Wall([x + out[0] * off, 0, z + out[2] * off], out);
    face.rise(m, -half, half, 0, eaves, wall);
    if (px !== 0) face.face(m, [[-half, eaves], [half, eaves], [0, eaves + rise]], wall);
    for (let v = 1.7; v < eaves - 1.6; v += 3.7) for (const u of [-half * 0.55, half * 0.55]) if (random.next() < 0.6) face.face(glass, [[u - 0.62, v], [u + 0.62, v], [u + 0.62, v + 1.7], [u - 0.62, v + 1.7]], random.pick(LIGHTS), () => 1, 0.06);
  }
  const [a, b, low] = [w + 0.6, d + 0.7, eaves - 0.5];
  m.quad([at(-a, low, b), at(a, low, b), at(a, eaves + rise, 0), at(-a, eaves + rise, 0)], roof, [0.85, 0.85, 1.1, 1.1]);
  m.quad([at(a, low, -b), at(-a, low, -b), at(-a, eaves + rise, 0), at(a, eaves + rise, 0)], roof, [0.85, 0.85, 1.1, 1.1]);
  // Windows in the roof, so that one sees lights from above.
  for (const s of [-1, 1]) {
    if (random.next() < 0.3) continue;
    const u = random.range(-0.45, 0.45) * w;
    const k = 0.42;
    const y = low + (rise + 0.5) * k;
    const z = s * b * (1 - k);
    const [p, q] = [at(u - 0.8, y - 0.1, z + s * 0.5), at(u + 0.8, y - 0.1, z + s * 0.5)];
    const [t0, t1] = [at(u - 0.8, y + 1.35, z + s * 0.5), at(u + 0.8, y + 1.35, z + s * 0.5)];
    const [e0, e1] = [at(u - 1, y + 1.5, z + s * 0.8), at(u + 1, y + 1.5, z + s * 0.8)];
    const [g0, g1] = [at(u - 1, y + 2.1, z - s * 1.9), at(u + 1, y + 2.1, z - s * 1.9)];
    const lit = random.next() < 0.8;
    (lit ? glass : m).quad(s > 0 ? [p, q, t1, t0] : [q, p, t0, t1], lit ? random.pick(LIGHTS) : roof, 1);
    m.quad(s > 0 ? [e0, e1, g1, g0] : [e1, e0, g0, g1], roof, 0.9);
    for (const [f, n, h] of [[p, t0, g0], [q, t1, g1]] as const) {
      m.quad([f, n, h, h], wall, 0.8);
      m.quad([n, f, h, h], wall, 0.8);
    }
  }
  const c = at(random.range(-0.5, 0.5) * w, 0, -d * 0.3);
  m.beam([c[0], eaves + rise * 0.4, c[2]], [c[0], eaves + rise + 1.4, c[2]], 1.3, 1.3, wall as Tone, 0.05);
}

/** A block of nine houses, 46 x 42 units, for places far from the way. */
export const quarter = (assets: Assets, kind: number): string =>
  forge(assets, `roofs quarter ${kind}`, (bench) => {
    const random = new Random(`quarter ${kind}`);
    for (const gx of [-1, 0, 1]) for (const gz of [-1, 0, 1]) {
      if (random.next() < 0.1) continue;
      cottage(bench('plaster'), bench('window'), gx * 15 + random.range(-2, 2), gz * 13.6 + random.range(-1.4, 1.4), random.pick([0, Math.PI / 2]) + random.range(-0.16, 0.16), random.range(8.4, 11.4), random.range(7.6, 10), random.range(7, 12), random.range(3.6, 5.6), random);
    }
  });
