import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import { lightShaft } from '../../air';
import { flip } from '../houses';
import { group } from '../pieces';
import { bough, cushion, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import type { Place } from './brook-build';
import { barkAt } from './crowns-pines';

/** A giant hollow trunk that has fallen into the crowns. She slides down in it; through knotholes the last light comes in, and fungi glow. */

/** Height of its middle above the ground of the way, and how wide it is inside. */
const MIDDLE = 4.3;
const INSIDE = 8.7;
const WALL = 1.1;
const AROUND = 48;
const STEP = 1.5;
const LONG = 26;

interface Knot {
  s: number;
  /** Direction from the middle: 0 = to the right, a quarter turn = up. */
  a: number;
  /** Half sizes along the trunk and around it, in units. */
  long: number;
  wide: number;
}

export interface TubePlace extends Place {
  /** Glowing things that are not from this world, and lamps in their colour. */
  shine(at: THREE.Vector3, color: string, radius: number, power: number, halo: number): void;
  show(mesh: THREE.Object3D, from: number, to: number): void;
}

/** Mushrooms that shine in the dark, on a wall or on the ground. */
export function glowcaps(random: Random, count: number, size: number, color = '#5affc8'): THREE.Group {
  const stems: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const [x, z] = [random.range(-0.9, 0.9) * size, random.range(-0.5, 0.5) * size];
    const tall = size * random.range(0.5, 1.25);
    const lean = random.range(-0.25, 0.25) * tall;
    const r = tall * random.range(0.34, 0.52);
    stems.push(bough([[x, -0.1, z], [x + lean * 0.4, tall * 0.55, z], [x + lean, tall, z]], (t) => r * lerp(0.3, 0.2, t), (t, _a, _p, out) => out.copy(tone('#2c7a78')).lerp(tone('#c8fff0'), t), { sides: 6, rows: 6, rough: 0.05, seed: i }));
    const paint = (j: number, a: number, _p: THREE.Vector3, out: THREE.Color): THREE.Color => out.copy(tone(['#eafff6', color, '#2f9a96', '#24787e', '#1f6a74'][j] as string)).multiplyScalar(0.92 + 0.08 * Math.sin(a * 9));
    caps.push(turned([x + lean, tall, z], [[-r * 0.16, r * 0.7], [-r * 0.1, r], [r * 0.24, r * 0.86], [r * 0.52, r * 0.42], [r * 0.6, 0.001]], paint, { sides: 13, wobble: 0.05, seed: i }));
  }
  return group(part(join(stems), 'cap', 'matt'), part(join(caps), 'crystal'));
}

export function tube(place: TubePlace, from: number, to: number): void {
  const { land, random } = place;
  const ground = (s: number): number => land.ground(Math.min(to - 0.5, Math.max(from, s)));
  const knots: Knot[] = [];
  for (let s = from + 13; s < to - 8; s += random.range(10, 15)) {
    const n = knots.length;
    knots.push({ s, a: Math.PI * ([0.2, 0.62, 0.86, 0.36] as const)[n % 4]! + random.range(-0.1, 0.1), long: random.range(1.5, 2.6), wide: random.range(1.3, 2) });
  }
  /** Point of the wall. Inside of a knothole it moves out to its edge: `false`. */
  const at = (s: number, a: number, r: number, out: THREE.Vector3): boolean => {
    let [ss, aa] = [s, a];
    let solid = true;
    for (const { s: ks, a: ka, long, wide } of knots) {
      const [ds, da] = [(s - ks) / long, ((a - ka) * INSIDE) / wide];
      const d = Math.hypot(ds, da);
      if (d >= 1) continue;
      solid = false;
      const k = 1 / Math.max(d, 0.05);
      ss = ks + ds * k * long;
      aa = ka + (da * k * wide) / INSIDE;
    }
    const wave = 0.42 * fbm(ss * 0.09, Math.cos(aa) * 1.6 + 4, Math.sin(aa) * 1.6, 3) + 0.05 * Math.sin(aa * 26 + 3 * fbm(ss * 0.05, aa, 2, 2));
    // Its ends are torn.
    const edge = Math.min(ss - from, to - ss);
    const flare = edge < 5 ? (1 - edge / 5) ** 2 * 1.1 : 0;
    const x = Math.cos(aa) * (r + wave + flare);
    let y = MIDDLE + Math.sin(aa) * (r * 0.97 + wave + flare);
    // Where she runs it is worn flat.
    if (r < INSIDE + 0.5 && y < 0) y = -0.03 - 0.02 * Math.abs(Math.sin(aa * 13));
    place.point(ss, x, ground(ss) + y).toArray(tmp);
    out.fromArray(tmp);
    return solid;
  };
  const inner = tone('#b98a62');
  const dark = tone('#5c4038');
  for (let start = from; start < to - 1; start += LONG) {
    const end = Math.min(to, start + LONG);
    const origin = place.point(start, 0, ground(start));
    const rows = Math.max(2, Math.round((end - start) / STEP)) + 1;
    const wall = (r: number, sides: number, count: number, paint: (s: number, a: number, p: THREE.Vector3, out: THREE.Color) => THREE.Color): THREE.BufferGeometry => {
      const open: boolean[] = [];
      const g = skin(count, sides, (i, k, out) => {
        const s = lerp(start, end, i / (count - 1));
        // The torn edge at both ends.
        const a = (k / sides) * Math.PI * 2 - Math.PI / 2;
        const rag = 1.6 * fbm(Math.cos(a) * 2.2 + 7, Math.sin(a) * 2.2, start < from + 1 ? 1 : 9, 3) + 0.5 * Math.sin(a * 11);
        const torn = Math.abs(s - from) < 0.01 ? s + (Math.sin(a) > -0.55 ? rag : 0) : Math.abs(s - to) < 0.01 ? s - (Math.sin(a) > -0.55 ? rag : 0) : s;
        open[i * (sides + 1) + k] = !at(torn, a, r, out);
        if (k === 0) open[i * (sides + 1) + sides] = open[i * (sides + 1)] as boolean;
        out.sub(origin);
      }, (i, k, p, out) => paint(lerp(start, end, i / (count - 1)), (k / sides) * Math.PI * 2 - Math.PI / 2, p, out));
      const index = g.getIndex() as THREE.BufferAttribute;
      const kept: number[] = [];
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        if (!(open[a] && open[b] && open[c])) kept.push(a, b, c);
      }
      g.setIndex(kept);
      return g;
    };
    const inside = wall(INSIDE, AROUND, rows, (s, a, p, out) => {
      const up = Math.sin(a);
      mottled(out, inner, p, 0.2, 0.7, 3).multiplyScalar(0.84 + 0.12 * Math.sin(a * 26 + s * 0.12));
      // Worn and bright where one slides, dark above.
      return up < -0.45 ? out.multiplyScalar(1.12) : out.lerp(dark, 0.2 + 0.5 * Math.max(0, up));
    });
    const outside = flip(wall(INSIDE + WALL, 26, Math.max(2, Math.round((end - start) / 3)) + 1, (_s, _a, p, out) => barkAt(0.3, p, out, 4)));
    const barks: THREE.BufferGeometry[] = [outside];
    const pads: THREE.BufferGeometry[] = [];
    const p = new THREE.Vector3();
    for (const knot of knots.filter((each) => each.s >= start && each.s < end)) {
      const ring: Vec[] = Array.from({ length: 21 }, (_, i) => {
        const b = (i / 20) * Math.PI * 2;
        at(knot.s + Math.cos(b) * knot.long * 1.02, knot.a + (Math.sin(b) * knot.wide * 1.02) / INSIDE, INSIDE + WALL * 0.45, p);
        p.sub(origin);
        return [p.x, p.y, p.z];
      });
      barks.push(bough(ring, (t) => 0.62 + 0.1 * Math.sin(t * 25), (_t, _a, q, out) => mottled(out, tone('#a87048'), q, 0.26, 1.2), { sides: 9, rows: 54, rough: 0.12, seed: knot.s }));
      // The light of the evening falls through it.
      const out = place.point(knot.s, Math.cos(knot.a) * INSIDE, ground(knot.s) + MIDDLE + Math.sin(knot.a) * INSIDE);
      const way = place.point(knot.s + 1.5, -Math.cos(knot.a) * 3, ground(knot.s)).sub(out).normalize();
      const shaft = lightShaft('#a8a0ff', knot.wide * 0.8, knot.wide * 1.7, 13.5, 0.3);
      shaft.position.copy(out).addScaledVector(way, -0.6);
      shaft.quaternion.setFromUnitVectors(DOWN, way);
      place.show(shaft, knot.s - 20, knot.s + 20);
    }
    for (let i = 0; i < 9; i++) {
      const s = random.range(start, end);
      const a = random.pick([random.range(-0.25, 0.5), Math.PI - random.range(-0.25, 0.5)]);
      at(s, a, INSIDE - 0.05, p);
      const pad = cushion(random.range(0.5, 1.3), random.range(0.5, 1.4), random, tone(random.pick(['#5c7a3a', '#6f7c34', '#4c6a3c'])), { thick: 0.1 });
      const inward = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0).applyAxisAngle(UP, -land.path.heading(s));
      pad.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, inward)).translate(p.x - origin.x, p.y - origin.y, p.z - origin.z);
      pads.push(pad);
    }
    const root = group(part(inside, 'wood'), part(join(barks), 'bark', 'still'), part(join(pads), 'moss'));
    root.position.copy(origin);
    place.still(root, start, end, true);
  }
  // Splinters at both ends.
  for (const [s, ahead] of [[from, 1], [to, -1]] as const) {
    const origin = place.point(s, 0, ground(s));
    const teeth: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 34; i++) {
      const a = random.range(-0.5, Math.PI + 0.5);
      // Here a long one that was torn out, there hardly any.
      const long = 0.5 + 3.6 * Math.max(0, fbm(Math.cos(a) * 1.7, Math.sin(a) * 1.7, s, 2) + 0.25) * random.range(0.4, 1.3);
      const r = INSIDE + 0.7 + random.range(-0.3, 0.6);
      const spot = (out: number, more: number): Vec => {
        const q = place.point(s - ahead * out, Math.cos(a) * (r + more), ground(s) + MIDDLE + Math.sin(a) * (r + more)).sub(origin);
        return [q.x, q.y, q.z];
      };
      teeth.push(bough([spot(-2.2, -0.2), spot(0, 0), spot(long, random.range(-0.5, 0.5))], (t) => 0.75 * (1 - 0.9 * t) + 0.02, (t, _b, q, out) => mottled(out, tone('#d8a070'), q, 0.22, 1).lerp(tone('#7a5644'), 0.5 - 0.5 * t), { sides: 6, rows: 7, rough: 0.12, seed: i, flat: 0.5 }));
    }
    const root = group(part(join(teeth), 'bark', 'still'));
    root.position.copy(origin);
    place.still(root, s - 3, s + 3, true);
  }
  // Fungi in many places; the brightest where something stands in her way.
  for (let s = from + 6, n = 0; s < to - 4; s += random.range(5.5, 9), n++) {
    const side = n % 2 ? 1 : -1;
    const big = random.range(0.7, 1.5);
    const color = n % 3 === 1 ? '#8ab4ff' : '#5affc8';
    const caps = glowcaps(random, 6, big, color);
    const x = side * random.range(6.9, 7.3);
    caps.position.copy(place.point(s, x, ground(s) + 0.1));
    caps.rotation.set(0, place.towards(s, -side * 0.5), 0);
    place.still(caps, s - 2, s + 2);
    if (n % 2 === 0) place.shine(place.point(s, x - side * 0.8, ground(s) + 1.4), color, 8, 0.9, 1.6);
  }
}

const tmp: number[] = [0, 0, 0];
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
