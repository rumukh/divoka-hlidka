import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import { roundWindow } from '../houses';
import { group, type PieceKit, type PieceMaker } from '../pieces';
import { board, border, bough, cushion, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { snowCover } from '../winter-pieces';
import { WINTER } from '../winter';
import { cask, compact, cord, crate, drift, grain, hanging, pole, shirt, SNOW, sock, TAU, underpants } from './camp-gear';
import { drum, longTent } from './camp-tents';
import { bare } from './placed';

/** What she climbs and jumps on in the camp. As always the origin of a piece is the middle of its upper side, -Z runs along the way. */

const WOOD = tone('#c48f58');
const PALE = tone('#dcb27c');
const DARK = tone('#94683f');
const IRON = tone('#5a5f74');

/** Height of a piece down to the ground below it. */
const down = (solid: Solid, k: PieceKit): number => Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.05, 40));
/** Boards side by side along the way, with their upper side at `y`. */
function planks(k: PieceKit, halfX: number, halfS: number, o: { y?: number; wide?: number; color?: THREE.Color; along?: boolean } = {}): THREE.BufferGeometry[] {
  const { y = 0, wide = 0.62, color = PALE, along = false } = o;
  const [across, deep] = along ? [halfS, halfX] : [halfX, halfS];
  const count = Math.max(2, Math.round((deep * 2) / wide));
  const each = (deep * 2) / count;
  return Array.from({ length: count }, (_, i) => {
    const at = -deep + (i + 0.5) * each;
    const reach = across * 2 + k.random.range(-0.02, 0.24);
    const tint = color.clone().multiplyScalar(k.random.range(0.82, 1.12));
    return along ? board([at, y - 0.07 + k.random.range(-0.012, 0.012), 0], [each * 0.95, 0.14, reach], tint, { bevel: 0.035, shift: i * 1.9 }) : board([0, y - 0.07 + k.random.range(-0.012, 0.012), at], [reach, 0.14, each * 0.95], tint, { bevel: 0.035, shift: i * 1.9 });
  });
}

const snowy = (halfX: number, halfS: number, k: PieceKit, thick = 0.2): THREE.Mesh => part(snowCover(halfX, halfS, k.random.range(0, 60), { thick, square: 6, over: 0.08 }), 'snow');

// ----------------------------------------------------------------------------- boxes and wood

/** Boxes, one on the other. */
const crates: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const [nx, ny, nz] = [Math.max(1, Math.round((halfX * 2) / 2.5)), Math.max(1, Math.round(tall / 1.75)), Math.max(1, Math.round((halfS * 2) / 2.5))];
  const [w, h, d] = [(halfX * 2) / nx, tall / ny, (halfS * 2) / nz];
  const boxes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let l = 0; l < nz; l++) {
    // Nobody sees those in the middle.
    if (j > 0 && i > 0 && i < nx - 1 && l > 0 && l < nz - 1) continue;
    const loose = j > 0 ? 0.05 : 0;
    boxes.push(crate(random, [-halfX + (i + 0.5) * w + random.range(-loose, loose), -(j + 0.5) * h, -halfS + (l + 0.5) * d + random.range(-loose, loose)], [w * 0.97, h, d * 0.97], random.range(-loose, loose), tone(random.pick(['#c8925a', '#b8824e', '#d8a468', '#b08c62']))));
  }
  const g = group(part(join(boxes), 'wood'));
  // They also stand in cellars.
  if (k.season === WINTER) g.add(snowy(halfX * 0.94, halfS * 0.92, k, 0.16), part(drift(random, halfX + 0.3, halfS + 0.3, -tall - 0.1), 'snow'));
  return compact(g);
};

/** A sledge with a load under canvas, tied with ropes. */
const sledge: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const along = halfS > halfX;
  const [long, wide] = along ? [halfS, halfX] : [halfX, halfS];
  const g = new THREE.Group();
  const load = skin(6, 36, (i, n, out) => {
    const a = (n / 36) * TAU;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const [share, y] = ([[0.001, 0], [0.6, 0], [0.93, -0.06], [1, -0.34], [1.02, -tall * 0.5], [0.98, -tall * 0.72]] as const)[i] as readonly [number, number];
    const r = border(long, wide, cos, sin, 5) * share;
    out.set(cos * r, y + (i > 1 ? 0.04 * Math.sin(n * 1.7) : 0), sin * r);
  }, (_i, _n, p, out) => mottled(out, tone('#b8a860'), p, 0.2, 0.7, solid.id));
  const ropes: THREE.BufferGeometry[] = [];
  for (const x of [-0.62, 0, 0.62]) ropes.push(cord([[x * long, -tall * 0.72, wide * 1.02], [x * long, -0.18, wide * 1.01], [x * long, 0.04, wide * 0.7], [x * long, 0.05, 0], [x * long, 0.04, -wide * 0.7], [x * long, -0.18, -wide * 1.01], [x * long, -tall * 0.72, -wide * 1.02]], 0.07));
  ropes.push(cord([[-long * 0.98, 0.0, 0], [0, 0.06, 0.1], [long * 0.98, 0, 0]], 0.07), cord([[-0.3, 0.08, 0.3], [0.1, 0.2, 0.1], [0.3, 0.06, -0.3]], 0.09));
  g.add(part(join([load, ...ropes]), 'cloth'));
  const wood: THREE.BufferGeometry[] = [board([0, -tall * 0.74, 0], [long * 2.05, 0.16, wide * 1.9], WOOD, { bevel: 0.04 })];
  for (const side of [-1, 1]) {
    const z = side * wide * 0.72;
    wood.push(bough([[-long * 1.02, -tall + 0.12, z], [0, -tall + 0.08, z], [long * 0.8, -tall + 0.1, z], [long * 1.12, -tall + 0.5, z], [long * 1.06, -tall + 1.05, z]], () => 0.13, grain(PALE), { sides: 8, rows: 24, rough: 0.03 }));
    for (const x of [-0.7, 0, 0.7]) wood.push(pole([x * long, -tall + 0.4, z], tall * 0.24, 0.1));
  }
  g.add(part(join(wood), 'wood'), part(cushion(long * 0.7, wide * 0.55, random, SNOW, { y: 0.03, thick: 0.12, square: 4 }), 'snow'));
  if (along) g.rotation.y = Math.PI / 2;
  return compact(g);
};

/** The wall around the camp: trunks beside each other, cut level so that the cats can walk there. */
const palisade: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const logs: THREE.BufferGeometry[] = [];
  const ends: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  const count = Math.round((halfX * 2) / 0.86);
  for (let i = 0; i < count; i++) {
    const x = -halfX + ((i + 0.5) * halfX * 2) / count;
    const y = random.range(-0.07, 0.02);
    const r = 0.46 * random.range(0.94, 1.1);
    logs.push(bough([[x, -tall - 0.4, random.range(-0.04, 0.04)], [x + random.range(-0.05, 0.05), -tall / 2, 0], [x, y, 0]], () => r, grain(tone('#b07c50').clone().multiplyScalar(random.range(0.85, 1.15)), 0.24), { sides: 9, rows: 8, rough: 0.09, seed: i }));
    ends.push(disc([x, y - 0.02, 0], [0, 1, 0], r * 0.98, tone('#dcb27e'), tone('#8a5f3a'), 10));
    if (random.next() < 0.7) caps.push(cushion(r * 0.9, r * 0.9, random, SNOW, { x, y: y + 0.01, thick: 0.13 }));
  }
  const bars = [0.24, 0.72].map((t) => bough([[-halfX, -tall * t, halfS - 0.1], [0, -tall * t - 0.05, halfS - 0.06], [halfX, -tall * t, halfS - 0.1]], () => 0.17, grain(DARK), { sides: 8, rows: 20, rough: 0.09, seed: t }));
  return compact(group(part(join([...logs, ...bars]), 'bark', 'still'), part(join(ends), 'wood'), part(join(caps), 'snow'), part(drift(random, halfX, 0.9, -tall - 0.1), 'snow')));
};

/** Split logs in a stack, like stairs. */
const woodpile: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const r = 0.39;
  const rows = Math.max(2, Math.round(tall / (r * 1.75)));
  const columns = Math.round((halfX * 2) / (r * 2.02));
  const faces: THREE.BufferGeometry[] = [];
  const logs: THREE.BufferGeometry[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const x = -halfX + r + ((halfX * 2 - r * 2) * i) / (columns - 1) + (j % 2 ? 0.18 : 0) * (i < columns - 1 ? 1 : 0);
    const y = -tall + r + ((tall - r * 2) * j) / Math.max(1, rows - 1);
    const reach = halfS + random.range(-0.08, 0.06);
    for (const side of [-1, 1]) faces.push(disc([x, y, side * reach], [0, 0, side], r * random.range(0.9, 1.04), tone(random.pick(['#e6c08a', '#dcae74', '#eccb9a'])), tone('#b98552'), 10));
    if (j === rows - 1 || i === 0 || i === columns - 1) logs.push(bough([[x, y, reach], [x, y + 0.02, 0], [x, y, -reach]], () => r * 1.02, grain(tone(random.pick(['#8a6446', '#7a583c', '#9a7450'])), 0.2), { sides: 9, rows: 7, rough: 0.07, seed: i + j * 7, flat: j === rows - 1 ? 0.05 : 0 }));
  }
  const g = group(part(join(logs), 'bark', 'still'), part(join(faces), 'wood'), part(board([0, -tall / 2 - 0.1, 0], [halfX * 1.9, tall - 0.5, halfS * 1.9], DARK), 'wood'));
  g.add(part(join(Array.from({ length: 4 }, () => cushion(random.range(0.9, 1.6), random.range(0.8, 1.5), random, SNOW, { x: random.range(-0.55, 0.55) * halfX, z: random.range(-0.6, 0.6) * halfS, y: 0.01, thick: 0.1 }))), 'snow'));
  for (const side of [-1, 1]) g.add(part(join([pole([side * (halfX + 0.18), -tall, halfS * 0.6], tall + 0.4, 0.13), pole([side * (halfX + 0.18), -tall, -halfS * 0.6], tall + 0.4, 0.13)]), 'bark', 'still'));
  return compact(g);
};

/** A lookout of the hunters: boards on a post, with branches so that nobody notices it. */
const perch: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const beams: THREE.BufferGeometry[] = [];
  for (const x of [-0.62, 0.62]) beams.push(bough([[x * halfX, -0.3, halfS + 0.2], [x * halfX, -0.32, 0], [x * halfX, -0.3, -halfS - 0.2]], () => 0.16, grain(DARK), { sides: 8, rows: 6, rough: 0.07 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) beams.push(bough([[sx * halfX * 0.66, -0.34, sz * halfS * 0.66], [sx * halfX * 0.3, -1.3, sz * halfS * 0.3], [sx * 0.4, -2.3, sz * 0.4]], () => 0.12, grain(DARK), { sides: 7, rows: 6, rough: 0.07 }));
  const g = group(part(join(planks(k, halfX, halfS)), 'wood'), part(join(beams), 'bark', 'still'));
  g.add(part(join(Array.from({ length: 3 }, () => cushion(random.range(0.6, 1.2), random.range(0.5, 1), random, SNOW, { x: random.range(-0.6, 0.6) * halfX, z: random.range(-0.6, 0.6) * halfS, y: 0, thick: 0.1 }))), 'snow'));
  // Cloth with green spots all around: now nobody notices that something stands here.
  const colors = ['#8a9a52', '#5f7a48', '#b8a468', '#7a6844'].map(tone);
  const skirt = skin(5, 72, (i, n, out) => {
    const a = (n / 72) * TAU;
    const r = border(halfX, halfS, Math.cos(a), Math.sin(a), 6) * (1.02 + 0.012 * i * Math.sin(n * 1.3 + i));
    out.set(Math.cos(a) * r, [0.05, -0.05, -0.4, -0.75, -1.02 - 0.24 * Math.abs(Math.sin((n * Math.PI) / 6))][i] as number, Math.sin(a) * r);
  }, (_i, _n, p, out) => {
    const spot = Math.sin(p.x * 2.3 + solid.id) + Math.sin(p.z * 2.1 + p.y * 3) + Math.sin(p.y * 4.7 + p.x);
    mottled(out, colors[spot > 0.9 ? 1 : spot > 0 ? 0 : spot > -1 ? 2 : 3] as THREE.Color, p, 0.12, 2);
  });
  g.add(bare(() => part(skirt, 'cloth')));
  g.add(hanging([halfX * 0.8, -0.3, halfS * 0.86], 0.35, 1.1));
  return compact(g);
};

/** The post below it, with rungs. */
const post: PieceMaker = (solid, k) => {
  const r = solid.halfS;
  const tall = solid.top - Math.min(solid.bottom, solid.top + k.below - 0.3);
  const rungs: THREE.BufferGeometry[] = [];
  for (let y = 0.6; y < tall; y += 0.72) rungs.push(bough([[-r - 0.42, -y, r * 0.86], [0, -y + 0.03, r * 0.98], [r + 0.42, -y, r * 0.86]], () => 0.075, grain(PALE), { sides: 7, rows: 5, rough: 0.06, seed: y }));
  return compact(group(part(bough([[0, -tall - 0.3, 0], [0.04, -tall / 2, 0], [0, 0, 0]], () => r, grain(tone('#7a583c'), 0.24), { sides: 14, rows: Math.round(tall) + 3, rough: 0.09, seed: solid.id }), 'bark', 'still'), part(join(rungs), 'wood'), part(join([cushion(1.4, 1.3, k.random, SNOW, { y: -tall - 0.1, thick: 0.4 })]), 'snow')));
};

// ----------------------------------------------------------------------------------------- ropes

/** Where a rope runs; `t` from -1 to 1. */
const along = ({ halfS, aside, sag, riseS }: Solid) => (t: number): Vec => [(aside / 2) * t, riseS * halfS * t - sag * (1 - t * t) - 0.12, -halfS * t];

const strand = (solid: Solid, k: PieceKit): THREE.BufferGeometry => {
  const at = along(solid);
  const n = Math.max(8, Math.round(solid.halfS * 4));
  const base = tone('#d8bd86');
  return join([0, 1, 2].map((s) => bough(Array.from({ length: n + 1 }, (_, i): Vec => {
    const t = lerp(-1.02, 1.02, i / n);
    const [x, y, z] = at(t);
    const a = (s / 3) * TAU + t * solid.halfS * 2.2;
    return [x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, z];
  }), () => 0.1, (_t, _a, p, out) => mottled(out, base, p, 0.2, 2, k.random.range(0, 1)), { sides: 6, rows: n * 2 + 1, rough: 0 })));
};

/** A rope with lanterns. */
const lamps: PieceMaker = (solid, k) => {
  const g = group(part(strand(solid, k), 'cloth'));
  const at = along(solid);
  const n = Math.max(2, Math.round((solid.halfS * 2) / 5));
  for (let i = 0; i < n; i++) g.add(hanging(at(lerp(-1, 1, (i + 0.5) / n)), 0.25, 1.2));
  return compact(g);
};

/** The washing of the hunters. */
const washing: PieceMaker = (solid, k) => {
  const { random } = k;
  const at = along(solid);
  const cloths: THREE.BufferGeometry[] = [];
  const pegs: THREE.BufferGeometry[] = [];
  const n = Math.max(3, Math.round((solid.halfS * 2) / 1.75));
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at(lerp(-0.96, 0.96, i / (n - 1)));
    const what = i % 3 === 0 ? underpants(i) : i % 3 === 1 ? join([0, 1].map((j) => sock(random).translate(j * 0.42 - 0.2, 0, 0))) : shirt(random);
    // The wind has turned them.
    cloths.push(what.rotateY(random.range(0.5, 1) * (i % 2 ? 1 : -1)).translate(x, y - 0.12, z));
    pegs.push(board([x, y - 0.04, z + 0.14], [0.07, 0.24, 0.07], PALE, { roll: 0.1, bevel: 0.01 }), board([x, y - 0.04, z - 0.14], [0.07, 0.24, 0.07], PALE, { roll: -0.1, bevel: 0.01 }));
  }
  return compact(group(part(strand(solid, k), 'cloth'), part(join(cloths), 'cloth'), part(join(pegs), 'wood')));
};

// ------------------------------------------------------------------------------------ nets, crane

/** The knots of a net that hangs `tall` down from y = 0, `wide` to each side. */
export function netting(wide: number, tall: number, seed: number, o: { size?: number; belly?: number; color?: string } = {}): THREE.BufferGeometry {
  const { size = 0.95, belly = 0.34, color = '#cdb486' } = o;
  const base = tone(color);
  const wave = (x: number, y: number): number => belly * Math.sin(x * 0.6 + seed) * Math.sin((-y / tall) * Math.PI) + 0.12 * Math.sin(x * 1.7 + y + seed);
  const threads: THREE.BufferGeometry[] = [];
  for (const lean of [-1, 1]) for (let from = -wide - tall; from < wide + tall; from += size) {
    const points: Vec[] = [];
    for (let j = 0; j <= 7; j++) {
      const y = (-tall * j) / 7;
      const x = from + lean * -y;
      if (Math.abs(x) <= wide + 0.01) points.push([x, y - 0.12 * Math.cos(x * 1.1) * (-y / tall), wave(x, y)]);
    }
    if (points.length > 1) threads.push(bough(points, () => 0.045, (_t, _a, p, out) => mottled(out, base, p, 0.16, 2), { sides: 4, rows: points.length * 2, rough: 0 }));
  }
  return join(threads);
}

const netrack: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const wood: THREE.BufferGeometry[] = planks(k, halfX, halfS, { wide: 0.55, color: WOOD });
  const count = Math.max(3, Math.round(halfX / 3) + 1);
  for (let i = 0; i < count; i++) {
    const x = lerp(-halfX + 0.3, halfX - 0.3, i / (count - 1));
    wood.push(pole([x, -tall, 0], tall - 0.1, 0.2, random.range(-0.08, 0.08)), bough([[x, -tall - 0.1, 1.5], [x, -tall * 0.55, 0.7], [x, -tall * 0.22, 0.1]], () => 0.11, grain(DARK), { sides: 7, rows: 6, rough: 0.07, seed: i }));
  }
  const net = join([netting(halfX - 0.2, tall - 0.5, solid.id, { size: 0.86 }).translate(0, -0.2, 0.28), netting(halfX * 0.4, tall * 0.7, solid.id + 5, { size: 0.7, color: '#b89a6a' }).translate(halfX * 0.35, -0.16, 0.62)]);
  const floats = Array.from({ length: 10 }, (_, i) => turned([lerp(-halfX, halfX, (i + 0.5) / 10), -tall + 0.42, 0.42], [[-0.15, 0.02], [0, 0.19], [0.15, 0.02]], (_i, _a, _p, out) => out.copy(tone(i % 2 ? '#c8372e' : '#f0e6cc')), { sides: 9 }));
  return compact(group(part(join(wood), 'wood'), part(net, 'cloth'), part(join(floats), 'skin'), part(drift(random, halfX, 1.2, -tall - 0.1), 'snow')));
};

/** A pallet in the net of the crane. Its ropes go up to a hook, and from there to the arm above. */
const cranenet: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const ropes: THREE.BufferGeometry[] = [cord([[0, 6.4, 0], [0, 14, 0], [0, 22, 0]], 0.09)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ropes.push(cord([[sx * halfX * 0.96, 0, sz * halfS * 0.96], [sx * halfX * 0.6, 2.6, sz * halfS * 0.6], [0, 6.4, 0]], 0.07));
  for (const side of [-1, 1]) {
    ropes.push(netting(halfX, 1.5, side * 3, { size: 0.8, belly: 0.1 }).translate(0, 0, side * (halfS + 0.04)));
    ropes.push(netting(halfS, 1.5, side * 5, { size: 0.8, belly: 0.1 }).rotateY(Math.PI / 2).translate(side * (halfX + 0.04), 0, 0));
  }
  const hook = join([turned([0, 6.4, 0], [[-0.24, 0.02], [-0.12, 0.26], [0.2, 0.22], [0.34, 0.04]], (_i, _a, _p, out) => out.copy(IRON), { sides: 10 })]);
  return compact(group(part(join([...planks(k, halfX, halfS), ...planks(k, halfX, halfS, { y: -0.26, along: true, wide: 1.3, color: DARK })]), 'wood'), part(join(ropes), 'cloth'), part(hook, 'metal'), part(cushion(halfX * 0.5, halfS * 0.4, k.random, SNOW, { y: 0, thick: 0.08 }), 'snow')));
};

const walk: PieceMaker = (solid, k) => compact(group(part(join([...planks(k, solid.halfX, solid.halfS, { color: WOOD }), ...[-0.7, 0.7].map((x) => bough([[x * solid.halfX, -0.32, solid.halfS], [x * solid.halfX, -0.5, 0], [x * solid.halfX, -0.32, -solid.halfS]], () => 0.18, grain(DARK), { sides: 8, rows: 16 }))]), 'wood'), part(join(Array.from({ length: 6 }, () => cushion(0.8, 1.1, k.random, SNOW, { x: k.random.range(-0.5, 0.5) * solid.halfX, z: k.random.range(-0.9, 0.9) * solid.halfS, y: 0, thick: 0.07 }))), 'snow')));

// -------------------------------------------------------------------------------- odds and ends

/** One seat of the merry-go-round for socks. */
const sockrack: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const socks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const r = border(halfX, halfS, Math.cos(a), Math.sin(a), 7) * 0.98;
    socks.push(sock(random).rotateY(random.range(0, 6)).translate(Math.cos(a) * r, -0.24, Math.sin(a) * r));
  }
  const rim = bough(Array.from({ length: 25 }, (_, i): Vec => {
    const a = (i / 24) * TAU;
    const r = border(halfX, halfS, Math.cos(a), Math.sin(a), 7);
    return [Math.cos(a) * r, -0.16, Math.sin(a) * r];
  }), () => 0.1, grain(DARK), { sides: 7, rows: 60, rough: 0.05 });
  return compact(group(part(join([...planks(k, halfX, halfS), rim]), 'wood'), part(join(socks), 'cloth')));
};

const sockhub: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const beams = [0, 1].map((i) => board([0, -0.34, 0], [halfX * 2.3, 0.22, 0.3], DARK, { turn: (i * Math.PI) / 2 + Math.PI / 4 }));
  return compact(group(part(join([...planks(k, halfX, halfS, { color: WOOD }), ...beams]), 'wood'), part(cushion(halfX * 0.4, halfS * 0.5, k.random, SNOW, { y: 0, thick: 0.08, x: -0.5 }), 'snow')));
};

const keg: PieceMaker = (solid, k) => {
  const tall = down(solid, k);
  const [wood, iron] = cask([0, -tall, 0], Math.min(solid.halfX, solid.halfS) * 1.02, tall, solid.id);
  return compact(group(part(wood, 'wood'), part(iron, 'metal'), part(snowCover(solid.halfX * 0.86, solid.halfS * 0.86, solid.id, { thick: 0.14, square: 2, over: 0.02 }), 'snow')));
};

/** The outline of a heart as a flat shape that looks along +Z. */
export function heart(size: number, color: THREE.Color): THREE.BufferGeometry {
  return skin(3, 28, (i, k, out) => {
    const a = -(k / 28) * TAU;
    const share = [0.001, 0.6, 1][i] as number;
    out.set(size * share * 0.062 * 16 * Math.sin(a) ** 3, size * share * 0.062 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)), 0);
  }, (_i, _k, _p, out) => out.copy(color));
}

/** The little house with a heart in its door. */
const outhouse: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const [w, d] = [halfX * 0.86, halfS * 0.86];
  const boards: THREE.BufferGeometry[] = [];
  for (const [side, reach, away] of [[0, w, d], [1, d, w], [2, w, d], [3, d, w]] as const) {
    const turn = (side * Math.PI) / 2;
    for (let i = 0; i < 6; i++) {
      const x = lerp(-reach, reach, (i + 0.5) / 6);
      boards.push(board([Math.sin(turn) * away + Math.cos(turn) * x, -tall / 2 - 0.1, Math.cos(turn) * away - Math.sin(turn) * x], [(reach * 2) / 6 - 0.03, tall - 0.2, 0.14], tone(side === 0 && i > 0 && i < 5 ? '#8fb0a0' : '#9a7048').multiplyScalar(random.range(0.86, 1.1)), { turn, bevel: 0.03, shift: i * 2.3 }));
    }
  }
  boards.push(...planks(k, halfX, halfS, { y: 0.02, color: DARK }), board([0, -0.24, 0], [halfX * 1.9, 0.2, halfS * 1.9], DARK, { tilt: 0.05 }));
  const g = group(part(join(boards), 'wood'), snowy(halfX * 0.98, halfS * 0.98, k, 0.36));
  const front = d + 0.09;
  const light = part(heart(0.46, tone('#ffc05a')), 'window');
  light.position.set(0, -tall * 0.3, front);
  g.add(light, part(turned([w * 0.5, -tall * 0.55, front + 0.04], [[-0.08, 0.01], [0, 0.09], [0.08, 0.01]], (_i, _a, _p, out) => out.copy(IRON), { sides: 8 }), 'metal'));
  g.add(part(drift(random, halfX, halfS, -tall - 0.1), 'snow'));
  // It leans a little, like everything that the two have built.
  g.rotation.z = 0.02;
  return compact(g);
};

// ------------------------------------------------------------------------------------ the tower

/** How far the feet of the tower stand apart from its middle, at a height below its top. */
export const TOWER = { halfX: 4.3, halfS: 4.5, spread: 0.075 } as const;

const ladder: PieceMaker = (solid, k) => {
  const { halfX } = solid;
  const tall = down(solid, k);
  const wood: THREE.BufferGeometry[] = [-1, 1].map((side) => bough([[side * halfX * 0.92, -tall - 0.3, 0.1], [side * halfX * 0.9, -tall / 2, 0], [side * halfX * 0.9, 0.05, 0]], () => 0.17, grain(DARK), { sides: 8, rows: 26, rough: 0.07, seed: side }));
  for (let y = 0.3; y < tall; y += 0.62) wood.push(bough([[-halfX, -y, 0.12], [0, -y + 0.04, 0.16], [halfX, -y, 0.12]], () => 0.1, grain(PALE), { sides: 7, rows: 6, rough: 0.07, seed: y }));
  return compact(group(part(join(wood), 'wood')));
};

const balcony: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const wood = planks(k, halfX, halfS, { along: true, color: WOOD });
  for (const side of [-1, 1]) {
    for (const z of [-halfS, 0, halfS]) wood.push(pole([side * halfX, 0.2, z], 0.95, 0.1));
    for (const y of [0.55, 1.05]) wood.push(bough([[side * halfX, y, -halfS - 0.2], [side * halfX, y - 0.04, 0], [side * halfX, y, halfS + 0.2]], () => 0.08, grain(PALE), { sides: 7, rows: 8, rough: 0.06 }));
  }
  const g = group(part(join(wood), 'wood'), part(cushion(1.6, 1.2, k.random, SNOW, { x: halfX * 0.5, y: 0, thick: 0.09 }), 'snow'));
  g.add(hanging([halfX * 0.86, -0.2, halfS * 0.9], 0.3, 1.2));
  return compact(g);
};

const towertop: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const tall = -k.below;
  const wood = [...planks(k, halfX, halfS, { along: true, color: WOOD }), ...planks(k, halfX * 0.98, halfS * 0.98, { y: -0.22, wide: 2.1, color: DARK })];
  const legs: THREE.BufferGeometry[] = [];
  const foot = (sx: number, sz: number, y: number): Vec => [sx * (halfX - 0.2) * (1 - (y / tall) * 0.36), y, sz * (halfS - 0.2) * (1 - (y / tall) * 0.3)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(bough([foot(sx, sz, -tall - 0.4), foot(sx, sz, -tall / 2), foot(sx, sz, 1.1)], () => 0.4, grain(tone('#b07c50'), 0.22), { sides: 11, rows: 24, rough: 0.07, seed: sx + sz * 2 }));
  const levels = [-0.3, -7.2, -14.6, -tall + 0.8];
  for (let i = 0; i < levels.length; i++) {
    const y = levels[i] as number;
    const next = levels[i + 1];
    for (const side of [-1, 1]) {
      legs.push(bough([foot(side, -1, y), foot(side, 1, y)], () => 0.24, grain(WOOD), { sides: 8, rows: 4 }), bough([foot(-1, side, y), foot(1, side, y)], () => 0.24, grain(WOOD), { sides: 8, rows: 4 }));
      if (next === undefined) continue;
      // Crosses between the levels; the front stays open for the ladder.
      legs.push(bough([foot(side, -1, y), foot(side, 1, next)], () => 0.17, grain(WOOD), { sides: 7, rows: 4 }), bough([foot(side, 1, y), foot(side, -1, next)], () => 0.17, grain(WOOD), { sides: 7, rows: 4 }));
      if (side < 0) legs.push(bough([foot(-1, -1, y), foot(1, -1, next)], () => 0.17, grain(WOOD), { sides: 7, rows: 4 }), bough([foot(1, -1, y), foot(-1, -1, next)], () => 0.17, grain(WOOD), { sides: 7, rows: 4 }));
    }
  }
  for (const side of [-1, 1]) for (const y of [0.55, 1.05]) wood.push(bough([[side * (halfX - 0.1), y, -halfS], [side * (halfX - 0.1), y, halfS]], () => 0.09, grain(PALE), { sides: 7, rows: 5 }));
  const g = group(part(join(wood), 'wood'), part(join(legs), 'bark', 'still'), part(cushion(1.4, 1.8, k.random, SNOW, { x: -halfX * 0.5, z: halfS * 0.4, y: 0, thick: 0.1 }), 'snow'));
  g.add(part(join([drift(k.random, halfX * 1.4, halfS * 1.3, -tall - 0.1)]), 'snow'));
  return compact(g);
};

const chest: PieceMaker = (solid, k) => {
  const tall = down({ ...solid }, { ...k, below: -(solid.top - solid.bottom) } as PieceKit);
  return compact(group(part(crate(k.random, [0, -tall / 2, 0], [solid.halfX * 2, tall, solid.halfS * 2], 0, tone('#8f6a44')), 'wood'), part(join([-0.5, 0.5].map((x) => board([x * solid.halfX, 0.0, 0], [0.16, 0.06, solid.halfS * 2.06], IRON, { bevel: 0.01 }))), 'metal')));
};

/** The hut on top of the tower: a stove, a chair, and a light so that nobody has to be afraid. */
const cabin: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom;
  const [w, d] = [halfX * 0.86, halfS * 0.86];
  const boards: THREE.BufferGeometry[] = [];
  for (let side = 0; side < 4; side++) {
    const turn = (side * Math.PI) / 2;
    const [reach, away] = side % 2 ? [d, w] : [w, d];
    for (let i = 0; i < 6; i++) boards.push(board([Math.sin(turn) * away, -tall + 0.2 + ((i + 0.5) * (tall - 0.3)) / 6, Math.cos(turn) * away], [reach * 2 + 0.16, (tall - 0.3) / 6 - 0.03, 0.14], tone('#9a7048').multiplyScalar(random.range(0.86, 1.12)), { turn, bevel: 0.03, shift: i * 2.1 }));
  }
  boards.push(...planks(k, halfX, halfS, { y: 0.02, color: DARK }));
  const g = group(part(join(boards), 'wood'), snowy(halfX, halfS, k, 0.34));
  for (let side = 0; side < 4; side++) {
    const window = roundWindow(0.74, { frame: '#5c4030', light: '#ffb850' });
    const turn = (side * Math.PI) / 2;
    const away = (side % 2 ? w : d) + 0.1;
    window.position.set(Math.sin(turn) * away, -tall * 0.44, Math.cos(turn) * away);
    window.rotation.y = turn;
    g.add(window);
  }
  // A flag that has been sewn from an old shirt.
  g.add(part(pole([halfX * 0.8, 0, -halfS * 0.7], 2.6, 0.07), 'wood'));
  return compact(g);
};

// ----------------------------------------------------------------------------------- the kitchen

/** A pot on two wheels that shoots backwards along the way. Its mouth is at about 1.6 above the ground. */
export function mortar(random: Random): THREE.Group {
  const pot = join([turned([0, 0, 0], [[0, 0.3], [0.1, 0.72], [0.6, 0.96], [1.2, 0.84], [1.62, 0.7], [1.72, 0.84], [1.82, 0.84], [1.82, 0.66], [1.5, 0.58], [0.9, 0.5]], (i, _a, p, out) => mottled(out, i > 6 ? tone('#1c1c26') : IRON, p, 0.14, 2), { sides: 20 })]);
  pot.applyMatrix4(new THREE.Matrix4().makeRotationX(0.62)).translate(0, 0.5, -0.5);
  const wood = [-1, 1].flatMap((side) => wheel([side * 1.12, 0.62, 0], 0.62, side));
  wood.push(board([0, 0.42, -0.9], [1.9, 0.2, 2.2], WOOD, { tilt: -0.2 }));
  return compact(group(part(pot, 'metal'), part(join(wood), 'wood'), part(cushion(1.5, 1.4, random, SNOW, { y: -0.05, thick: 0.18 }), 'snow')));
}

/** A wooden wheel that stands upright beside something; `side` = the way it looks along X. */
export function wheel([x, y, z]: Vec, r: number, side = 1): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [bough(Array.from({ length: 21 }, (_, i): Vec => [x, y + Math.sin((i / 20) * TAU) * r * 0.9, z + Math.cos((i / 20) * TAU) * r * 0.9]), () => r * 0.13, grain(WOOD), { sides: 7, rows: 44, rough: 0.05 })];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    parts.push(bough([[x, y, z], [x, y + Math.sin(a) * r * 0.84, z + Math.cos(a) * r * 0.84]], () => r * 0.07, grain(PALE), { sides: 6, rows: 3, rough: 0.04 }));
  }
  parts.push(disc([x + side * r * 0.14, y, z], [side, 0, 0], r * 0.24, tone('#c98f58'), DARK, 10));
  return parts;
}

/** The kitchen on wheels: a boiler, pots, a chimney, and a roof on which one can run. */
const fieldkitchen: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const wood = [...planks(k, halfX, halfS, { color: tone('#b4583a') }), board([0, -tall + 1.45, 0], [halfX * 1.84, 0.26, halfS * 1.9], WOOD)];
  for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) wood.push(pole([sx * halfX * 0.9, -tall + 1.5, sz * halfS * 0.9], tall - 1.6, 0.13));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood.push(...wheel([sx * (halfX * 0.96 + 0.16), -tall + 1.15, sz * halfS * 0.58], 1.15, sx));
  // A counter all around, with everything that a kitchen needs.
  for (const sz of [-1, 1]) for (let i = 0; i < 7; i++) wood.push(board([lerp(-halfX * 0.84, halfX * 0.84, (i + 0.5) / 7), -tall + 2, sz * halfS * 0.92], [(halfX * 1.68) / 7 - 0.03, 0.95, 0.12], tone(i % 2 ? '#e6d2a0' : '#b4583a'), { bevel: 0.02 }));
  const iron: THREE.BufferGeometry[] = [];
  for (const x of [-halfX * 0.5, halfX * 0.42]) iron.push(turned([x, -tall + 1.6, 0], [[0, 0.7], [0.3, 1.28], [1.2, 1.36], [1.5, 1.2], [1.52, 1.0], [1.4, 0.9]], (i, _a, p, out) => mottled(out, i > 4 ? tone('#8a3c1a') : IRON, p, 0.14, 2), { sides: 22 }));
  iron.push(bough([[halfX * 0.42, -tall + 2.8, -halfS * 0.72], [halfX * 0.42, -0.4, -halfS * 0.78], [halfX * 0.42, 1.9, -halfS * 0.78]], () => 0.36, grain(IRON, 0.12), { sides: 12, rows: 12, rough: 0.04 }), turned([halfX * 0.42, 2.2, -halfS * 0.78], [[-0.14, 0.62], [0, 0.6], [0.3, 0.02]], (_i, _a, _p, out) => out.copy(IRON), { sides: 14 }));
  const pans = [-1, 1].flatMap((sz) => [0, 1, 2, 3].map((i) => turned([0, 0, 0], [[0, 0.02], [0.02, 0.3 + 0.06 * (i % 3)], [0.1, 0.34 + 0.06 * (i % 3)], [0.09, 0.28]], (_i, _a, p, out) => mottled(out, tone(i % 2 ? '#b8683c' : '#8a92a6'), p, 0.1), { sides: 16 }).applyMatrix4(new THREE.Matrix4().makeRotationX((sz * Math.PI) / 2)).translate(lerp(-halfX * 0.7, halfX * 0.7, i / 3), -0.95, sz * (halfS * 0.92 + 0.1))));
  const g = group(part(join(wood), 'wood'), part(join([...iron, ...pans]), 'metal'));
  const glow = part(board([-halfX * 0.5, -tall + 2.0, halfS * 0.4], [0.9, 0.5, 0.06], tone('#ff8a3c'), { bevel: 0.02 }), 'window');
  g.add(glow, snowy(halfX * 0.96, halfS * 0.5, k, 0.1));
  for (const sx of [-1, 1]) g.add(hanging([sx * halfX * 0.72, -0.2, halfS * 0.98], 0.3, 1.25));
  g.add(part(join([drift(random, halfX * 1.05, halfS * 1.05, -tall - 0.1)]), 'snow'));
  return compact(g);
};

/** The cannon for goulash. Whoever jumps in flies out again. */
const cannon: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const r = Math.min(halfX, halfS) * 1.04;
  const pot = turned([0, 0, 0], [[-tall + 0.35, r * 0.5], [-tall + 0.6, r * 0.92], [-tall * 0.45, r * 1.1], [-0.1, r * 1.02], [0.26, r * 1.0], [0.34, r * 1.12], [0.5, r * 1.12], [0.52, r * 0.98], [0.1, r * 0.95], [-0.06, r * 0.93]], (i, _a, p, out) => mottled(out, i > 6 ? tone('#8a3c1a') : IRON, p, 0.14, 1.4), { sides: 34 });
  const lid = turned([0, -0.02, 0], [[-0.1, r * 0.94], [0, r * 0.93], [0.03, r * 0.6], [0.04, 0.01]], (i, a, p, out) => mottled(out, tone(i > 1 && Math.sin(a * 6) > 0 ? '#d8432e' : '#f0dcb0'), p, 0.08), { sides: 30 });
  const wood = [-1, 1].flatMap((side) => wheel([side * r * 1.2, -tall + 0.95, 0], 0.95, side));
  wood.push(board([0, -tall + 0.5, 0], [r * 2.2, 0.3, 0.7], DARK));
  const g = group(part(pot, 'metal'), part(lid, 'cloth'), part(join(wood), 'wood'));
  const mark = part(heart(0.5, tone('#d8432e')), 'skin');
  mark.position.set(0, -tall * 0.4, r * 1.12);
  g.add(mark);
  return g;
};

/** A cheese for the whole winter. It gives way like a cushion. */
const cheese: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = down(solid, k);
  const rind = tone('#e8a83c');
  const soft = tone('#ffd86a');
  const sides = 40;
  const rows = [[0.001, 0.02], [0.5, 0.02], [0.86, 0], [0.97, -0.1], [1.02, -0.3], [1.02, -tall + 0.25], [0.95, -tall]] as const;
  const wheel_ = skin(rows.length, sides, (i, n, out) => {
    const a = (n / sides) * TAU;
    const [share, y] = rows[i] as readonly [number, number];
    const r = border(halfX, halfS, Math.cos(a), Math.sin(a), 2.4) * share;
    out.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }, (i, n, p, out) => mottled(out, i > 3 && n % 10 < 5 ? tone('#d8452e') : i > 2 ? rind : soft, p, 0.08, 1.2));
  const holes = Array.from({ length: 16 }, () => {
    const a = random.range(0, TAU);
    const r = random.range(0.15, 0.82);
    const size = random.range(0.12, 0.34);
    return cushion(size, size * 0.8, random, tone('#c8821e'), { x: Math.cos(a) * r * halfX, z: Math.sin(a) * r * halfS, y: 0.015, thick: 0.025, square: 2 });
  });
  return compact(group(part(join([wheel_, ...holes]), 'cap')));
};

export const CAMP_PIECES: Readonly<Record<string, PieceMaker>> = {
  tent: drum, bigtent: longTent, cheese, crates, sledge, palisade, woodpile, perch, post, lamps, washing, netrack, cranenet, planks: walk,
  sockrack, sockhub, keg, outhouse, ladder, balcony, towertop, chest, cabin, fieldkitchen, cannon,
};
