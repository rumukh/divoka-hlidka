import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import { lantern, roundWindow } from '../houses';
import { group, type PieceMaker } from '../pieces';
import { board, bough, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { writing } from './brook-build';
import { cord, lashing, Timber } from './brook-kit';
import { sideOf, TRUNKS } from './crowns-nature';
import { barkAt } from './crowns-pines';

/** What the animals have built up here: bird houses, tree houses, bridges of rope, landings, and a cable car with a basket. */

export const WALLS = ['#c08e5c', '#b08052', '#cc9c68', '#a4784c'] as const;
const SHINGLES = ['#8e5c52', '#9e6c5c', '#7c4f4c', '#aa7a6c'] as const;
const FLOOR = ['#c49a6c', '#b48a5e', '#d0a878', '#a88056'] as const;
const DARK = '#6a4632';

/** One slope of a roof with shingles in rows: from the ridge at (0, 0) down to (`out`, -`fall`), `long` along Z. `side` = to the left or right. */
export function slopeOf(random: Random, side: number, out: number, fall: number, long: number, top: number): THREE.BufferGeometry[] {
  const far = Math.hypot(out, fall);
  const rows = Math.max(3, Math.round(far / 0.62));
  const pitch = Math.atan2(fall, out);
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows;
    const count = Math.max(3, Math.round(long / 0.95));
    for (let j = 0; j < count; j++) {
      const z = -long / 2 + ((j + 0.5 + (i % 2) * 0.35) * long) / count;
      if (Math.abs(z) > long / 2) continue;
      all.push(board([side * t * out, top - t * fall + 0.05, z], [far / rows + 0.2, 0.12, long / count - 0.04 + random.range(-0.04, 0.03)], mottled(new THREE.Color(), tone(random.pick(SHINGLES)), new THREE.Vector3(i, j * 2, 1), 0.2, 1), { roll: -side * (pitch - 0.09), bevel: 0.03, shift: i + j }));
    }
  }
  return all;
}

/** A house for birds on a long rope. She lands on its roof. */
const birdhouse: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = 3.3;
  const timber = new Timber();
  const [w, d] = [halfX * 0.72, halfS * 0.72];
  const color = random.pick(WALLS);
  for (let i = 0; i < 5; i++) {
    const u = ((i + 0.5) / 5) * 2 - 1;
    for (const z of [-1, 1]) timber.plank([u * w, -tall / 2 - 0.45, z * d], [(w * 2) / 5 - 0.03, tall - 0.4 + (1 - Math.abs(u)) * 0.5, 0.16], color, { shift: i });
    for (const x of [-1, 1]) timber.plank([x * w, -tall / 2 - 0.5, u * d], [0.16, tall - 0.6, (d * 2) / 5 - 0.03], color, { shift: i + 5 });
  }
  timber.plank([0, -tall - 0.1, 0], [w * 2 + 0.5, 0.2, d * 2 + 0.5], DARK);
  timber.add([w * 0.1, -tall + 0.75, d], [w * 0.12, -tall + 0.72, d + 1.2], 0.12, { sides: 7, color: '#8a5c3a' });
  const g = timber.build();
  const roof: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) roof.push(...slopeOf(random, side, halfX * 1.1, 0.62, halfS * 2 + 0.5, 0));
  roof.push(board([0, 0, 0], [0.42, 0.16, halfS * 2 + 0.56], tone('#6c4644'), { bevel: 0.05 }));
  g.add(part(join(roof), 'roof'));
  const window = roundWindow(0.72, { frame: DARK });
  window.position.set(0, -tall * 0.44, d + 0.12);
  g.add(window);
  const ropes = [cord([0, -0.1, 0], [0, 15, 0], 0, 0.09), lashing([0, 0.35, 0], 0.13, 4)];
  for (const x of [-1, 1]) ropes.push(cord([x * halfX * 0.7, -0.35, 0], [0, 2, 0], 0, 0.06));
  g.add(part(join(ropes), 'cloth'));
  // A lantern hangs below some of them.
  if (random.next() < 0.6) {
    const light = lantern({ size: 1.5 });
    light.position.set(0, -tall - 0.75, 0);
    g.add(part(cord([0, -tall - 0.1, 0], [0, -tall - 0.6, 0], 0, 0.05), 'cloth'), light);
  }
  return g;
};

/** A part of a bridge: boards on two ropes. */
const ropebridge: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS, riseS } = solid;
  const y = (z: number): number => -riseS * z;
  const tilt = Math.atan(riseS);
  const timber = new Timber();
  const count = Math.round((halfS * 2) / 0.72);
  for (let i = 0; i < count; i++) {
    const z = halfS - ((i + 0.5) * halfS * 2) / count;
    timber.plank([random.range(-0.08, 0.08), y(z) - 0.09, z], [halfX * 2 + random.range(-0.3, 0.1), 0.16, (halfS * 2) / count - 0.1], random.pick(FLOOR), { tilt, turn: random.range(-0.03, 0.03), shift: i });
  }
  const ropes = [-1, 1].map((side) => {
    const x = side * halfX * 0.85;
    return bough([[x, y(halfS + 0.3) - 0.24, halfS + 0.3], [x, y(0) - 0.26, 0], [x, y(-halfS - 0.3) - 0.24, -halfS - 0.3]], () => 0.1, (t, _a, _p, out) => out.copy(tone('#c8a874')).multiplyScalar(0.82 + 0.18 * Math.sin(t * 110)), { sides: 6, rows: 24, rough: 0 });
  });
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'));
  return g;
};

/** The ropes at the side of a bridge, one above the other, and a lantern. The origin is the middle of the upper one. */
const rail: PieceMaker = (solid) => {
  const { halfS, riseS, x } = solid;
  const y = (z: number): number => -riseS * z;
  const ropes: THREE.BufferGeometry[] = [];
  const posts = Math.max(2, Math.round((halfS * 2) / 2.8));
  for (let i = 0; i <= posts; i++) {
    const z = lerp(halfS, -halfS, i / posts);
    ropes.push(cord([0, y(z) - 1.6, z], [0, y(z), z], 0, 0.055));
    if (i === posts) break;
    const next = z - (halfS * 2) / posts;
    ropes.push(cord([0, y(z), z], [0, y(next), next], 0.16, 0.085), cord([0, y(z) - 0.72, z], [0, y(next) - 0.72, next], 0.12, 0.05));
  }
  const light = lantern({ size: 1.1 });
  light.position.set(0, y(halfS * 0.3) - 0.1, halfS * 0.3);
  const g = group(part(join(ropes), 'cloth'));
  if (x > 0) g.add(light);
  return g;
};

/** A landing of boards on struts, with a trunk of its own beside the way. */
const landing: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const timber = new Timber();
  const count = Math.round((halfS * 2) / 0.84);
  for (let i = 0; i < count; i++) {
    const z = halfS - ((i + 0.5) * halfS * 2) / count;
    const cut = random.range(-0.4, 0.4) * halfX;
    const color = random.pick(FLOOR);
    timber.plank([(-halfX + cut) / 2, -0.09, z], [cut + halfX - 0.05, 0.18, (halfS * 2) / count - 0.05], color, { shift: i });
    timber.plank([(halfX + cut) / 2, -0.09, z], [halfX - cut - 0.05, 0.18, (halfS * 2) / count - 0.05], random.pick(FLOOR), { shift: i + 9 });
  }
  const side = sideOf(solid);
  for (const x of [-0.7, 0.7]) timber.add([x * halfX, -0.36, halfS + 0.3], [x * halfX, -0.36, -halfS - 0.3], 0.24, { seed: x, color: '#8a5a3c' });
  const far = TRUNKS - side * solid.x;
  const barks = [-0.6, 0.6].map((z, i) => bough([[-side * halfX * 0.7, -0.6, z * halfS], [side * halfX * 0.8, -1.3, z * halfS], [side * far * 0.72, -2.8, z * halfS * 0.7], [side * far, -5, 0]], (t) => lerp(0.34, 0.95, t), (t, _a, p, out) => barkAt(0.6 - 0.3 * t, p, out, i), { sides: 9, rows: 16, rough: 0.06, seed: i }));
  // Railings where nobody walks, with a lantern.
  const ropes: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) {
    const z = (i - 1) * halfS * 0.86;
    timber.add([x * halfX, -0.5, z], [x * halfX, 1.3, z], 0.14, { seed: i + x, sides: 7, color: '#8a5a3c' });
    if (i > 0) for (const y of [0.65, 1.12]) ropes.push(cord([x * halfX, y, z - halfS * 0.86], [x * halfX, y, z], 0.16, 0.06));
  }
  const g = timber.build();
  const light = lantern({ size: 1.4 });
  light.position.set(-side * halfX, 1.95, halfS * 0.86);
  g.add(part(join(ropes), 'cloth'), part(join(barks), 'bark', 'still'), light);
  return g;
};

/** A house in a tree, with a roof one can walk on. In front something for climbing if the script says so. */
const treehouse: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = Math.min(solid.top - solid.bottom, 11);
  const [w, d] = [halfX - 0.9, halfS - 0.7];
  const timber = new Timber();
  const wall = (count: number, make: (u: number) => { at: Vec; size: Vec }): void => {
    for (let i = 0; i < count; i++) {
      const { at, size } = make(((i + 0.5) / count) * 2 - 1);
      timber.plank(at, size, random.pick(WALLS), { shift: i * 1.7 });
    }
  };
  const high = tall - 1;
  wall(13, (u) => ({ at: [u * w, -0.7 - high / 2, d], size: [(w * 2) / 13 - 0.03, high + (1 - Math.abs(u)) * 0.6, 0.2] }));
  wall(13, (u) => ({ at: [u * w, -0.7 - high / 2, -d], size: [(w * 2) / 13 - 0.03, high, 0.2] }));
  for (const x of [-1, 1]) wall(14, (u) => ({ at: [x * w, -0.7 - high / 2, u * d], size: [0.2, high, (d * 2) / 14 - 0.03] }));
  for (const x of [-1, 1]) timber.add([x * w, -tall - 0.4, d + 0.1], [x * w, -0.5, d + 0.1], 0.26, { seed: x, color: DARK });
  // A balcony all around at its foot.
  const [bx, bz] = [w + 1.3, d + 1.5];
  for (let i = 0; i < 16; i++) timber.plank([0, -tall - 0.1, bz - ((i + 0.5) * bz * 2) / 16], [bx * 2, 0.18, (bz * 2) / 16 - 0.05], random.pick(FLOOR), { shift: i });
  const rails: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (let i = 0; i < 5; i++) {
    const z = lerp(bz, -bz, i / 4);
    timber.add([x * bx, -tall - 0.3, z], [x * bx, -tall + 1.3, z], 0.12, { seed: i, sides: 6, color: DARK });
    if (i > 0) for (const y of [0.6, 1.1]) rails.push(cord([x * bx, -tall + y, z + bz / 2], [x * bx, -tall + y, z], 0.12, 0.05));
  }
  for (const x of [-0.6, 0.6]) timber.add([x * w, -tall - 0.3, bz], [x * w * 0.6, -tall - 5.5, -bz * 0.2], 0.3, { seed: x * 3, color: '#8a5a3c' });
  const g = timber.build();
  const roof: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) roof.push(...slopeOf(random, side, halfX + 0.5, 0.9, halfS * 2 + 0.7, 0.02));
  roof.push(board([0, 0.03, 0], [0.5, 0.16, halfS * 2 + 0.8], tone('#6c4644'), { bevel: 0.05 }));
  g.add(part(join(roof), 'roof'), part(join(rails), 'cloth'));
  const windows: [number, number, number][] = solid.rough ? [[-w * 0.72, -2.6, 0.7], [w * 0.72, -2.6, 0.7], [-w * 0.72, -6.4, 0.9], [w * 0.72, -6.4, 0.9]] : [[0, -2, 0.95], [-w * 0.62, -4.4, 0.8], [w * 0.62, -4.4, 0.8]];
  for (const [x, y, r] of windows) {
    if (y < -tall + 1.4) continue;
    const window = roundWindow(r, { frame: DARK, box: true });
    window.position.set(x, y, d + 0.18);
    g.add(window);
  }
  for (const side of [-1, 1]) {
    const window = roundWindow(0.85, { frame: DARK });
    window.position.set(side * (w + 0.16), -3, 0.4);
    window.rotation.y = (side * Math.PI) / 2;
    g.add(window);
  }
  if (solid.rough) {
    // A trellis up to the roof.
    const laths: THREE.BufferGeometry[] = [];
    for (const x of [-1.7, -0.85, 0, 0.85, 1.7]) laths.push(board([x, -tall / 2 + 0.1, d + 0.36], [0.16, tall + 0.4, 0.12], tone('#d8a870'), { bevel: 0.03 }));
    for (let y = -tall + 0.4; y < 0; y += 0.72) laths.push(board([0, y, d + 0.42], [3.7, 0.14, 0.1], tone('#c8965e'), { bevel: 0.03 }));
    g.add(part(join(laths), 'wood'));
  } else {
    g.add(part(join([board([0, -tall + 1.3, d + 0.14], [1.5, 2.5, 0.14], tone('#3f7a74'), { bevel: 0.06 }), disc([0.45, -tall + 1.3, d + 0.24], [0, 0, 1], 0.09, tone('#ffd27a'), tone('#c8963c'), 10)]), 'wood'));
  }
  // The chimney smokes; its warm air carries far.
  const chimney = turned([halfX * 0.55, -0.9, halfS * 0.02], [[0, 0.9], [2.3, 0.78], [2.36, 1], [2.7, 1], [2.6, 0.6]], (i, a, p, out) => mottled(out, tone(i > 1 ? '#8a6a70' : '#a07a72'), p, 0.24, 2).multiplyScalar(0.9 + 0.1 * Math.sin(a * 8)), { sides: 12, wobble: 0.1 });
  g.add(part(chimney, 'rock'));
  return g;
};

/** The roof over the stop of the cable car, on four posts beside the branch. */
const station: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const timber = new Timber();
  for (const x of [-1, 1]) for (const z of [-1, 1]) timber.add([x * (halfX - 0.35), -5.4, z * (halfS - 0.5)], [x * (halfX - 0.35), -0.5, z * (halfS - 0.5)], 0.2, { seed: x + z * 3, color: '#8a5a3c' });
  for (const z of [-1, 1]) timber.add([-halfX, -0.75, z * (halfS - 0.5)], [halfX, -0.75, z * (halfS - 0.5)], 0.17, { seed: z, color: '#7a4e34' });
  timber.plank([0, -1.42, halfS + 0.06], [4.2, 0.95, 0.12], '#f6d88a');
  const g = timber.build();
  const roof: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) roof.push(...slopeOf(random, side, halfX + 0.4, 0.85, halfS * 2 + 0.6, 0));
  roof.push(board([0, 0.02, 0], [0.4, 0.16, halfS * 2 + 0.7], tone('#6c4644'), { bevel: 0.05 }));
  const word = writing('LANOVKA', 0.78);
  word.position.set(0, -1.42, halfS + 0.14);
  g.add(part(join(roof), 'roof'), word);
  for (const x of [-1, 1]) {
    const light = lantern({ size: 1.6 });
    light.position.set(x * (halfX - 0.9), -1.1, halfS - 0.3);
    g.add(light);
  }
  return g;
};

/** The basket of the cable car. Its rope runs on two wheels far above. */
export const CABLE = 9;
const basket: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const wicker: THREE.BufferGeometry[] = [];
  const square = (a: number, r: number): Vec => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const m = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5);
    return [c * m * r * halfX, 0, s * m * r * halfS];
  };
  for (let j = 0; j < 5; j++) {
    const y = -0.15 - j * 0.24;
    const line: Vec[] = Array.from({ length: 49 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2;
      const [x, , z] = square(a, 0.98 - j * 0.03 + 0.012 * (i % 2 ? 1 : -1) * (j % 2 ? 1 : -1));
      return [x, y, z];
    });
    wicker.push(bough(line, () => 0.14, (t, _a, _p, out) => out.copy(tone(j % 2 ? '#c89a5c' : '#b07f48')).multiplyScalar(0.84 + 0.16 * Math.sin(t * 150)), { sides: 6, rows: 96, rough: 0 }));
  }
  const floor = disc([0, -0.06, 0], [0, 1, 0], 1, tone('#c69468'), tone('#a8744c'), 28).applyMatrix4(new THREE.Matrix4().makeScale(halfX * 1.06, 1, halfS * 1.06));
  const ropes: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) ropes.push(cord([x * halfX * 0.88, -0.2, z * halfS * 0.88], [0, CABLE - 1.4, 0], 0, 0.07));
  ropes.push(cord([0, CABLE - 1.4, 0], [0, CABLE - 0.2, 0], 0, 0.11), lashing([0, CABLE - 1.4, 0], 0.16, 4));
  const wheel = (z: number): THREE.BufferGeometry => turned([0, 0, 0], [[-0.12, 0.1], [-0.12, 0.42], [0, 0.32], [0.12, 0.42], [0.12, 0.1]], (_i, a, p, out) => mottled(out, tone('#a9764a'), p, 0.2, 2).multiplyScalar(0.9 + 0.1 * Math.sin(a * 6)), { sides: 16 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, CABLE + 0.3, z));
  const g = group(part(join(wicker), 'cloth'), part(floor, 'wood'), part(join(ropes), 'cloth'), part(join([wheel(-0.7), wheel(0.7), board([0, CABLE - 0.1, 0], [0.24, 0.3, 1.9], tone(DARK))]), 'wood'));
  // Flags along its edge, and a lantern above.
  const flags = Array.from({ length: 14 }, (_, i) => {
    const [x, , z] = square((i / 14) * Math.PI * 2 + 0.2, 1.05);
    const turn = Math.atan2(x / halfX, z / halfS);
    return skin(2, 2, (row, j, out) => out.set((row ? 0.02 : 1) * (j - 1) * 0.28, -row * 0.5, 0).applyAxisAngle(UP, turn).add(new THREE.Vector3(x, -0.05, z)), (_r, _j, _p, out) => out.copy(tone(['#e85a4a', '#ffc21a', '#3f8fe0', '#fff4d8'][i % 4] as string)), true);
  });
  g.add(part(join(flags), 'cloth'));
  const light = lantern({ size: 1.6 });
  light.position.set(0.9, 4.6, 0);
  g.add(light, part(cord([0, 5.6, 0], [0.9, 4.9, 0], 0, 0.04), 'cloth'));
  return g;
};

/** A board of the old bridge. It has seen better days. */
const plank: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const timber = new Timber();
  const count = 6;
  for (let i = 0; i < count; i++) {
    const z = halfS - ((i + 0.5) * halfS * 2) / count;
    if (random.next() < 0.12) continue;
    timber.plank([random.range(-0.2, 0.2), -0.08, z], [halfX * 2 + random.range(-0.7, 0.2), 0.15, (halfS * 2) / count - 0.09], random.pick(['#8a7464', '#7c6656', '#9a8270']), { turn: random.range(-0.1, 0.1), roll: random.range(-0.03, 0.03), shift: i });
  }
  const g = timber.build();
  const ropes: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) ropes.push(cord([x * halfX * 0.86, -0.2, halfS + 0.4], [x * halfX * 0.86, -0.2, -halfS - 0.4], 0.1, 0.09), cord([x * halfX, -0.2, 0], [x * halfX * 1.1, 1.4, 0.3], 0, 0.05), cord([x * halfX * 1.1, 1.4, halfS], [x * halfX * 1.1, 1.3, -halfS], 0.3, 0.06));
  // A frayed end hangs down.
  ropes.push(cord([halfX * 0.86, -0.2, -halfS], [halfX * 0.95, -2.2, -halfS - 0.3], -0.2, 0.06));
  g.add(part(join(ropes), 'cloth'));
  return g;
};

/** A rope with small lanterns. */
const lanternrope: PieceMaker = (solid) => {
  const { halfS, aside, sag, riseS } = solid;
  const at = (t: number): Vec => [(aside / 2) * t, riseS * halfS * t - sag * (1 - t * t) - 0.2, -halfS * t];
  const n = Math.max(8, Math.round(halfS * 1.4));
  const line = Array.from({ length: n + 1 }, (_, i) => at(lerp(-1.03, 1.03, i / n)));
  const strands = [0, 1, 2].map((s) => {
    const wound: Vec[] = Array.from({ length: n * 5 + 1 }, (_, i) => {
      const t = i / (n * 5);
      const [x, y, z] = at(lerp(-1.03, 1.03, t));
      const a = (s / 3) * Math.PI * 2 + t * halfS * 2.8;
      return [x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12, z];
    });
    return bough(wound, () => 0.12, (_t, _a, p, out) => mottled(out, tone('#c8a874'), p, 0.18, 2), { sides: 6, rows: n * 5 + 1, rough: 0 });
  });
  const g = group(part(join(strands), 'cloth'));
  for (let i = 2; i < n - 1; i += 3) {
    const [x, y, z] = line[i] as Vec;
    const light = lantern({ size: 0.95 });
    light.position.set(x, y - 0.45, z);
    g.add(light);
  }
  return g;
};

/** A bridge that hangs on four long ropes and can be let down. */
const footbridge: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const timber = new Timber();
  const count = Math.round((halfS * 2) / 0.8);
  for (let i = 0; i < count; i++) timber.plank([random.range(-0.06, 0.06), -0.09, halfS - ((i + 0.5) * halfS * 2) / count], [halfX * 2 + random.range(-0.2, 0.1), 0.18, (halfS * 2) / count - 0.06], random.pick(FLOOR), { shift: i });
  for (const x of [-0.62, 0.62]) timber.add([x * halfX, -0.42, halfS + 0.2], [x * halfX, -0.42, -halfS - 0.2], 0.27, { seed: x, color: '#8a5a3c' });
  for (const z of [-1, 1]) timber.add([-halfX - 0.5, -0.46, z * halfS * 0.86], [halfX + 0.5, -0.46, z * halfS * 0.86], 0.2, { seed: z, color: '#7a4e34' });
  const g = timber.build();
  const ropes: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) ropes.push(cord([x * (halfX + 0.3), -0.4, z * halfS * 0.86], [x * (halfX + 0.5), 26, z * halfS * 0.5], 0, 0.09), lashing([x * (halfX + 0.3), -0.44, z * halfS * 0.86], 0.24, 3));
    ropes.push(cord([x * (halfX + 0.32), 1.3, halfS * 0.84], [x * (halfX + 0.32), 1.3, -halfS * 0.84], 0.3, 0.07));
  }
  g.add(part(join(ropes), 'cloth'));
  return g;
};

export const BUILT: Readonly<Record<string, PieceMaker>> = { birdhouse, ropebridge, rail, landing, treehouse, basket, plank, lanternrope, footbridge, station };

const UP = new THREE.Vector3(0, 1, 0);
