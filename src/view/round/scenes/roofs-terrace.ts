import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { GOLD } from '../../scenes/town-kit';
import { flowerPot, POTS } from '../market';
import { tone } from '../shapes';
import { SANDSTONE, Wall } from './roofs-kit';
import { made } from './square-stalls';

/** The terraces on which the letters are delivered: tiled floors between balustrades, on top of whole houses. */

/** Fired tiles of the floors. */
export const TILES = tones('#b48058', '#ac7650', '#be8e66', '#a06c4a');
const WALLS = tones('#e6c48c', '#d49a84', '#a8bcae', '#bcb4d0', '#ecd8b0');
const SHUTTERS = tones('#4f7a62', '#5a6a92', '#8a4a3a');
const PALE = tones('#ecdcc0', '#e2d0b2');
const IRON = new THREE.Color('#4c4a58');

export interface TerraceSite {
  land: Land;
  assets: Assets;
  random: Random;
  /** `still` and `put` of the scenery; heights of `put` count from the country. */
  add(root: THREE.Object3D, from: number, to: number): void;
  put(model: string, s: number, x: number, scale: number, o: { y: number; turn: number }): void;
  shadow(root: THREE.Object3D): void;
}

/** A terrace along the way from `from` to `to`. Returns where its lanterns are. */
export function terrace(site: TerraceSite, from: number, to: number, church: boolean): THREE.Vector3[] {
  const { land, assets, random } = site;
  const { path } = land;
  const lamps: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  const chunk = 12;
  const count = Math.max(1, Math.ceil((to - from) / chunk));
  const each = (to - from) / count;
  const seed = Math.round(from);
  const wallTone = (church ? PALE[0] : WALLS[seed % 5]) as Tone;
  const [ends0, ends1] = [from > 3, to < path.length - 3];
  for (let c = 0; c < count; c++) {
    const [s0, s1] = [from + c * each, from + (c + 1) * each];
    const mid = (s0 + s1) / 2;
    const ground = land.ground(Math.min(to - 0.6, Math.max(from + 0.6, mid)));
    const below = land.country(mid) - ground;
    const origin = new THREE.Vector3();
    path.point(s0, 0, 0, origin);
    origin.y = ground;
    const at = (s: number, x: number, y: number): Point => {
      path.point(s, x, 0, v);
      return [v.x - origin.x, y, v.z - origin.z];
    };
    const root = made((bench) => {
      const m = bench('plaster');
      const wide = (s: number): number => land.width(s) + 0.5;
      const rows = Math.max(1, Math.round((s1 - s0) / 1.25));
      for (let r = 0; r < rows; r++) {
        const [a, b] = [s0 + (r / rows) * (s1 - s0), s0 + ((r + 1) / rows) * (s1 - s0)];
        const cols = Math.round(wide(mid) * 1.6);
        for (let k = 0; k < cols; k++) {
          const [u0, u1] = [(k / cols) * 2 - 1, ((k + 1) / cols) * 2 - 1];
          const border = k < 2 || k > cols - 3;
          const color = church || border ? (SANDSTONE[random.int(0, 3)] as Tone) : random.pick(TILES);
          const y = random.range(-0.03, 0.015);
          m.quad([at(a + 0.03, u0 * wide(a) + 0.03, y), at(a + 0.03, u1 * wide(a) - 0.03, y), at(b - 0.03, u1 * wide(b) - 0.03, y), at(b - 0.03, u0 * wide(b) + 0.03, y)], color, random.range(0.84, 1.06), [k * 1.3, r * 1.3]);
        }
        m.quad([at(a, -wide(a), -0.08), at(a, wide(a), -0.08), at(b, wide(b), -0.08), at(b, -wide(b), -0.08)], SANDSTONE[3] as Tone, 0.5);
      }
      const f = path.frame(mid);
      const right: Point = [f.rx, 0, f.rz];
      for (const side of [-1, 1]) {
        // The balustrade.
        const x = (s: number): number => side * (wide(s) - 0.1);
        const n = Math.max(2, Math.round((s1 - s0) / 0.95));
        for (let i = 0; i < n; i++) {
          const s = s0 + ((i + 0.5) / n) * (s1 - s0);
          const p = at(s, x(s), 0.16);
          m.lathe(p, [0, 1, 0], [[0, 0.16], [0.08, 0.16], [0.12, 0.09], [0.34, 0.19], [0.5, 0.12], [0.74, 0.08], [0.78, 0.15], [0.84, 0.15]], 7, SANDSTONE[2] as Tone);
        }
        for (const [y, a, b] of [[0.08, 0.5, 0.2], [1.1, 0.56, 0.24]] as const) {
          const [p, q] = [at(s0, x(s0), y), at(s1, x(s1), y)];
          m.beam(p, q, a, b, SANDSTONE[y > 1 ? 2 : 0] as Tone, 0.05, c);
        }
        const p = at(s0, x(s0), 0);
        m.beam([p[0], -0.1, p[2]], [p[0], 1.34, p[2]], 0.74, 0.74, SANDSTONE[1] as Tone, 0.08);
        m.beam([p[0], 1.3, p[2]], [p[0], 1.46, p[2]], 0.94, 0.94, SANDSTONE[2] as Tone, 0.06);
        if ((c + (side > 0 ? 1 : 0)) % 2 === 0) {
          // A lantern on every second post.
          const iron = bench('metal');
          iron.tube([[p[0], 1.4, p[2]], [p[0], 3.1, p[2]]], 0.09, 6, IRON);
          bench('glow').lathe([p[0], 3.1, p[2]], [0, 1, 0], [[0, 0.18], [0.08, 0.26], [0.66, 0.36], [0.68, 0.001]], 6, tone('#ffb456'));
          iron.lathe([p[0], 3.74, p[2]], [0, 1, 0], [[0, 0.5], [0.3, 0.2], [0.42, 0.06], [0.62, 0.05]], 6, IRON);
          lamps.push(new THREE.Vector3(origin.x + p[0], ground + 3.4, origin.z + p[2]));
        } else if (church) bench('gold').ball(p[0], 1.86, p[2], 0.42, GOLD[1] as Tone, 14, 9);
        else {
          path.point(s0, x(s0), 0, v);
          site.put(flowerPot(assets, random.int(0, POTS - 1)), s0, x(s0), 0.86, { y: ground + 1.44 - land.country(s0), turn: random.range(0, 6) });
        }
        // The walls of the house below.
        const [a, b] = [at(s0, side * (wide(s0) - 0.35), 0), at(s1, side * (wide(s1) - 0.35), 0)];
        const half = Math.hypot(b[0] - a[0], b[2] - a[2]) / 2 + 0.02;
        const wall = new Wall([(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2], [right[0] * side, 0, right[2] * side]);
        front(wall, half, c);
      }
      // Its two ends above the street.
      for (const [open, s, dir] of [[ends0 && c === 0, from, -1], [ends1 && c === count - 1, to, 1]] as const) {
        if (!open) continue;
        const e = path.frame(s);
        const p = at(s - dir * 0.05, 0, 0);
        const wall = new Wall([p[0], 0, p[2]], [e.tx * dir, 0, e.tz * dir]);
        const half = wide(s) - 0.35;
        front(wall, half, 7);
        wall.slab(m, -half - 0.5, half + 0.5, -0.46, 0, 0.3, SANDSTONE[2] as Tone);
      }

      function front(wall: Wall, half: number, i: number): void {
        wall.rise(m, -half, half, below, -0.1, wallTone);
        wall.slab(m, -half, half, -1.1, -0.5, 0.26, SANDSTONE[1] as Tone);
        const places = Math.max(1, Math.round((half * 2) / 6));
        for (let v0 = -4.6, row = 0; v0 > below + 1.4 && row < 4; v0 -= 5, row++) {
          for (let k = 0; k < places; k++) {
            const u = ((k + 0.5) / places - 0.5) * half * 2;
            wall.window(bench, u, v0, church ? 1.9 : 1.6, church ? 3 : 2.3, { lit: random.next() < 0.7, seed: seed + i * 3 + k + row, round: church || row === 0, ...(!church && row === 1 ? { shutters: SHUTTERS[seed % 3] as Tone } : {}) });
          }
        }
      }
    });
    root.position.copy(origin);
    root.updateMatrixWorld(true);
    site.shadow(root);
    site.add(root, s0, s1);
  }
  return lamps;
}
