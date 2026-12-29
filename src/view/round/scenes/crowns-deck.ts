import * as THREE from 'three';

import { group } from '../pieces';
import { board, bough, cushion, join, lerp, mottled, part, skin, tone, type Vec } from '../shapes';
import type { Place } from './brook-build';
import { lashing } from './brook-kit';
import { barkAt } from './crowns-pines';

/** What the squares high up are made of: boards with a railing of rope, and a stork's nest as large as a square. */

const LONG = 24;
const STEP = 0.78;

export interface DeckOptions {
  /** Colours of the boards. */
  wood: readonly string[];
  /** Puts a lantern on a post at a real height. */
  light(s: number, x: number, y: number): void;
  /** Every how many posts there is one. */
  every: number;
}

/** Calls `make` for pieces of a deck that can be hidden one by one. A short rest belongs to the piece before it. */
function pieces(place: Place, from: number, to: number, make: (start: number, end: number, local: (s: number, x: number, y: number) => Vec) => THREE.Group): void {
  for (let start = from, end = from; to - start > 2; start = end) {
    end = to - start < LONG + 6 ? to : start + LONG;
    const origin = place.point(start, 0, place.land.ground(start));
    const local = (s: number, x: number, y: number): Vec => {
      const p = place.point(s, x, y).sub(origin);
      return [p.x, p.y, p.z];
    };
    const root = make(start, end, local);
    root.position.copy(origin);
    place.still(root, start, end, true);
  }
}

/** Boards across the way, half logs along the edges, posts with two ropes, and beams below. */
export function boards(place: Place, from: number, to: number, o: DeckOptions): void {
  const { land, random } = place;
  let post = 0;
  pieces(place, from, to, (start, end, local) => {
    const wood: THREE.BufferGeometry[] = [];
    const barks: THREE.BufferGeometry[] = [];
    const ropes: THREE.BufferGeometry[] = [];
    const pads: THREE.BufferGeometry[] = [];
    for (let s = start; s < end; s += STEP) {
      const wide = land.width(s + STEP / 2);
      const rise = Math.atan2(land.ground(s + STEP) - land.ground(s), STEP);
      if (Math.abs(rise) > 0.7) continue;
      const cuts = [-wide - random.range(0, 0.2), random.range(-0.6, -0.1) * wide, random.range(0.05, 0.6) * wide, wide + random.range(0, 0.2)];
      for (let i = 0; i < 3; i++) {
        const [a, b] = [cuts[i] as number, cuts[i + 1] as number];
        const [x, y, z] = local(s + STEP / 2, (a + b) / 2, land.ground(s + STEP / 2) - 0.1 + random.range(-0.02, 0.02));
        wood.push(board([x, y, z], [b - a - 0.05, 0.2, STEP * 0.93], mottled(new THREE.Color(), tone(random.pick(o.wood)), new THREE.Vector3(s, i * 7, 1), 0.2, 1), { turn: -land.path.heading(s) + random.range(-0.02, 0.02), tilt: rise, shift: s * 1.3 + i }));
      }
    }
    for (const side of [-1, 1]) {
      const along = (out: number, down: number, n = 7): Vec[] => Array.from({ length: n }, (_, i) => {
        const s = lerp(start, end, i / (n - 1));
        return local(s, side * (land.width(s) + out), land.ground(s) - down);
      });
      barks.push(bough(along(0.16, 0.16), () => 0.33, (_t, _a, p, out) => barkAt(0.55, p, out, side), { sides: 9, rows: 16, rough: 0.07, seed: start + side }));
      barks.push(bough(along(-3.6, 0.55), () => 0.42, (_t, _a, p, out) => barkAt(0.35, p, out, side), { sides: 8, rows: 10, seed: start + side }));
      for (let s = start + 1.2; s < end; s += 4) {
        const x = side * (land.width(s) + 0.2);
        const y = land.ground(s);
        const lit = side > 0 ? post % (o.every * 2) === 0 : post % (o.every * 2) === o.every;
        const tall = lit ? 3.1 : 1.5;
        barks.push(bough([local(s, x, y - 0.6), local(s, x, y + tall * 0.5), local(s, x, y + tall)], () => 0.17, (_t, _a, p, out) => barkAt(0.7, p, out, s), { sides: 8, rows: 6, seed: s }));
        if (lit) {
          barks.push(bough([local(s, x, y + tall - 0.35), local(s, x - side * 0.5, y + tall - 0.1), local(s, x - side * 0.9, y + tall - 0.05)], (t) => 0.11 - 0.03 * t, (_t, _a, p, out) => barkAt(0.8, p, out), { sides: 6, rows: 6 }));
          o.light(s, x - side * 0.82, y + tall - 0.05);
        }
        if (side > 0) post++;
        ropes.push(lashing(local(s, x, y + 1.18), 0.2, 3));
        const next = Math.min(end, s + 4);
        for (const high of [0.62, 1.18]) {
          const [a, b] = [local(s, x, y + high), local(next, side * (land.width(next) + 0.2), land.ground(next) + high)];
          ropes.push(bough([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.24, (a[2] + b[2]) / 2], b], () => 0.07, (t, _a, _p, out) => out.copy(tone('#d9bd8a')).multiplyScalar(0.84 + 0.16 * Math.sin(t * 74)), { sides: 5, rows: 9, rough: 0 }));
        }
      }
    }
    // Needles and moss that nobody has swept away.
    for (let i = 0; i < 4; i++) {
      const s = random.range(start + 1, end - 1);
      const x = random.pick([-1, 1]) * random.range(0.62, 0.95) * land.width(s);
      pads.push(cushion(random.range(0.5, 1.2), random.range(0.5, 1.1), random, tone(random.pick(['#8a8a3c', '#7a7c34', '#9a7a44'])), { thick: 0.05 }).translate(...local(s, x, land.ground(s) + 0.01)));
    }
    const root = group(part(join(barks), 'bark', 'still'), part(join(ropes), 'cloth'), part(join(pads), 'moss'));
    if (wood.length > 0) root.add(part(join(wood), 'wood'));
    return root;
  });
}

/** The nest of the storks: straw in the middle, and a wall of twigs on both sides. */
export function nestfloor(place: Place, from: number, to: number): void {
  const { land, random } = place;
  const browns = ['#8a6644', '#6e5036', '#a98658', '#9a7a5c'] as const;
  pieces(place, from, to, (start, end, local) => {
    const rows = Math.round((end - start) / 1.6) + 1;
    const straw = skin(rows, 16, (i, k, out) => {
      const s = lerp(start, end, i / (rows - 1));
      const u = (k / 16) * 2 - 1;
      const w = land.width(s);
      // Soft and a little uneven; towards the edges it rises.
      out.set(...local(s, u * (w + 1), land.ground(s) - 0.03 + 0.05 * Math.sin(s * 1.7 + u * 9) * Math.abs(u) + 0.7 * Math.max(0, Math.abs(u) - 0.86) * 7));
    }, (_i, k, p, out) => mottled(out, tone('#d0ab62'), p, 0.24, 0.7).multiplyScalar(0.9 + 0.12 * Math.sin(k * 2.1)), true);
    const twigs: THREE.BufferGeometry[] = [];
    const twig = (points: Vec[], r: number): void => {
      const base = tone(random.pick(browns));
      twigs.push(bough(points, (t) => r * (1 - 0.5 * Math.abs(t - 0.5)), (_t, _a, p, out) => mottled(out, base, p, 0.2, 2), { sides: 5, rows: 6, rough: 0.03 }));
    };
    for (const side of [-1, 1]) {
      const count = Math.round((end - start) * 4.6);
      for (let i = 0; i < count; i++) {
        const s = lerp(start, end, (i + random.next()) / count);
        const w = land.width(s);
        const y = land.ground(s);
        const [out, up] = [random.range(0.1, 1.9), random.range(-1.1, 1)];
        const reach = random.range(1.4, 3.4);
        const x = (more: number): number => side * (w + out + more);
        twig([local(s - reach, x(random.range(-0.5, 0.5)), y + up * (1 - out * 0.2) + random.range(-0.3, 0.3)), local(s, x(random.range(-0.2, 0.2)), y + up * (1 - out * 0.2) + 0.14), local(s + reach, x(random.range(-0.5, 0.5)), y + up * (1 - out * 0.2) + random.range(-0.3, 0.3))], random.range(0.09, 0.2));
      }
      for (let s = start; s < end; s += 1.1) {
        const w = land.width(s);
        const y = land.ground(s);
        const lean = random.range(-1, 1);
        twig([local(s, side * (w - 0.4), y - 1.2), local(s + lean * 0.4, side * (w + 1), y + 0.2), local(s + lean, side * (w + random.range(1.6, 2.8)), y + random.range(1.1, 1.9))], random.range(0.08, 0.15));
      }
    }
    // Twigs also lie in the straw.
    for (let i = 0; i < (end - start) * 1.6; i++) {
      const [s, x] = [random.range(start, end), random.range(-0.96, 0.96) * land.width(start)];
      const a = random.range(0, 3.1);
      const y = land.ground(s) + 0.03;
      twig([local(s - Math.cos(a), x - Math.sin(a), y), local(s, x, y + 0.05), local(s + Math.cos(a), x + Math.sin(a), y)], 0.06);
    }
    return group(part(straw, 'litter'), part(join(twigs), 'bark', 'still'));
  });
}
