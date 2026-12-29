import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import { surface } from '../../surface';
import { lantern, roundWindow } from '../houses';
import { group, type PieceMaker } from '../pieces';
import { board, boulder, cushion, join, mottled, part, tone, turned, type Vec } from '../shapes';
import { MOSS, pole, Timber, TIMBER } from './brook-kit';

/** What beavers build for themselves: dams, lodges and cabins of logs, branches, mud and moss. */

const LOGS = ['#8a6744', '#7a5a3c', '#9a7650', '#6e5038', '#a5825a'] as const;

/** A wall of logs and branches that looks towards +Z at `z`, from y = 0 down to -tall. `reach`: how far logs may stick out. */
export function heap(timber: Timber, from: number, to: number, tall: number, z: number, random: Random, o: { reach?: number; posts?: number; branches?: number } = {}): void {
  const { reach = 0.3, posts = 4.4, branches = 0.09 } = o;
  let y = -0.45;
  while (y > -tall) {
    let x = from - random.range(0, 2);
    const r0 = random.range(0.36, 0.62);
    while (x < to) {
      const long = random.range(4.5, 10);
      const r = r0 * random.range(0.8, 1.15);
      const tip = random.range(-0.5, 0.5);
      const out = z - r + random.range(-0.25, 1) * reach;
      timber.add([Math.max(from - 0.6, x), y - tip * 0.5, out], [Math.min(to + 0.6, x + long), y + tip * 0.5, out + random.range(-0.2, 0.2)], r, { seed: x + y, sides: 7, rows: 4, color: random.pick(LOGS), thin: random.range(0.7, 0.95), bend: 0.2 });
      x += long * random.range(0.72, 0.94);
    }
    y -= r0 * 1.72;
  }
  // Thin branches crosswise, gnawed at their ends.
  for (let i = 0; i < (to - from) * tall * branches; i++) {
    const [x, h] = [random.range(from, to), -random.range(0.5, tall)];
    const a = random.range(0.5, 2.6);
    const long = random.range(1.4, 3.4);
    timber.add([x, h, z - 0.12 + reach * 0.5], [x + Math.cos(a) * long, Math.min(0.5, h + Math.sin(a) * long), z - 0.05 + reach * random.range(0.4, 1)], random.range(0.1, 0.2), { seed: x * 3 + h, sides: 6, rows: 4, color: random.pick(LOGS), thin: 0.6 });
  }
  for (let x = from + 1; x < to; x += random.range(0.8, 1.2) * posts) timber.add([x, -tall - 0.5, z + reach * 0.6], [x + random.range(-0.4, 0.4), random.range(0.2, 0.9), z + reach * 0.4], 0.3, { seed: x, sides: 9, color: random.pick(LOGS), thin: 0.8 });
}

/** Pads of moss in the cracks of such a wall. */
function chinks(from: number, to: number, tall: number, z: number, count: number, random: Random): THREE.BufferGeometry {
  return join(Array.from({ length: count }, () => {
    const pad = cushion(random.range(0.5, 1.5), random.range(0.2, 0.5), random, tone(MOSS), { thick: 0.14 });
    return pad.applyMatrix4(new THREE.Matrix4().makeRotationX(1.1).setPosition(random.range(from + 1, to - 1), -random.range(0.3, tall), z + 0.12));
  }));
}

/** A part of the great dam: its face looks back at whoever comes, its top is a path of earth, moss and boards. */
const sticks: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom;
  const mud = tone('#5a4632');
  const core = boulder(halfX - 0.2, halfS - 0.45, tall, (_deep, p, out) => mottled(out, mud, p, 0.3, 0.6), (p, out) => mottled(out, mud, p, 0.3, 0.6), { square: 12, bulge: 0, rough: 0.1, edge: 0.3, sides: 60 });
  const timber = new Timber();
  heap(timber, -halfX, halfX, tall, halfS, random, { reach: 0.34 });
  // Logs along the edges of its top.
  for (const z of [halfS - 0.35, halfS - 1.2]) for (let x = -halfX; x < halfX - 1; x += 7.4) timber.add([x - 0.3, -0.36, z], [Math.min(halfX + 0.3, x + 7.8), -0.3, z + random.range(-0.2, 0.2)], 0.36, { seed: x + z, sides: 9, color: random.pick(LOGS) });
  const deep = Math.min(halfS * 2 - 1.4, 26);
  for (let z = halfS - 1.8; z > halfS - deep; z -= 0.86) timber.plank([random.range(-0.2, 0.2) - 3.2 * Math.max(0, z / halfS), -0.08, z], [5.4 + random.range(-0.4, 0.4), 0.2, 0.78], random.pick([TIMBER, '#a87c50', '#c09762']), { turn: random.range(-0.03, 0.03) });
  const g = timber.build();
  g.add(part(join(core), 'rock'));
  const pads: THREE.BufferGeometry[] = [chinks(-halfX, halfX, tall, halfS, Math.round(halfX * tall * 0.09), random)];
  for (let i = 0; i < Math.round(halfX * halfS * 0.16); i++) {
    const x = random.range(-halfX + 1.2, halfX - 1.2);
    const z = random.range(-halfS + 1, halfS - 1.5);
    pads.push(cushion(random.range(0.9, 2.2), random.range(0.7, 1.7), random, tone(MOSS), { x, z, y: -0.06, thick: 0.1 }));
    if (Math.abs(x + 1.5) > 4 && random.next() < 0.6) k.grow(random.pick(['fern_a', 'grass_a', 'grass_b', 'bush_a']), [x, -0.05, z], random.range(0.3, 0.6));
  }
  g.add(part(join(pads), 'moss'));
  return g;
};

/** The lodge of a beaver family in the lake: a hill of branches with a chimney. */
const lodge: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom;
  const g = group(part(join(boulder(halfX - 0.3, halfS - 0.3, tall, (_d, p, out) => mottled(out, tone('#5a4632'), p, 0.3, 0.6), (p, out) => mottled(out, tone('#6d5a3c'), p, 0.3, 0.6), { square: 3.4, bulge: 1.6, rough: 0.3, edge: 0.6, sides: 44 })), 'rock'));
  const timber = new Timber();
  // Branches lean on it from all sides.
  for (let i = 0; i < 74; i++) {
    const a = (i / 74) * Math.PI * 2 * 3 + random.range(-0.2, 0.2);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const r = (Math.abs(cos / halfX) ** 3.4 + Math.abs(sin / halfS) ** 3.4) ** (-1 / 3.4);
    const high = random.range(0.1, tall * 0.55);
    const turn = a + random.range(-0.35, 0.35);
    timber.add([Math.cos(turn) * (r + 2.1), -high - random.range(2, 3.6), Math.sin(turn) * (r + 2.1)], [cos * (r + 0.02), -high + 0.35, sin * (r + 0.02)], random.range(0.16, 0.34), { seed: i, sides: 7, rows: 5, color: random.pick(LOGS), thin: 0.75 });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const at = (t: number): Vec => [Math.cos(t) * halfX * 0.93, -0.18, Math.sin(t) * halfS * 0.93];
    timber.add(at(a), at(a + 0.52), 0.2, { seed: i * 3, sides: 7, rows: 4, color: random.pick(LOGS), bend: 0.05 });
  }
  g.add(...timber.build().children.slice());
  const pads = Array.from({ length: 9 }, () => cushion(random.range(1.1, 2.4), random.range(0.9, 1.8), random, tone(MOSS), { x: random.range(-0.62, 0.62) * halfX, z: random.range(-0.62, 0.62) * halfS, y: -0.03, thick: 0.1 }));
  g.add(part(join(pads), 'moss'));
  const window = roundWindow(0.85, { frame: '#6e5038' });
  window.position.set(-halfX * 0.45, -2.4, halfS + 0.9);
  window.rotation.x = -0.25;
  g.add(window);
  const chimney = turned([halfX * 0.6, -0.4, -halfS * 0.55], [[0, 0.7], [1, 0.62], [1.7, 0.56], [1.76, 0.7], [2, 0.7], [1.9, 0.4]], (i, a, p, out) => mottled(out, tone(i > 2 ? '#8a7a68' : '#7d6d5c'), p, 0.24, 2).multiplyScalar(0.9 + 0.1 * Math.sin(a * 9)), { sides: 12, wobble: 0.12 });
  g.add(part(chimney, 'rock'));
  k.grow('fern_a', [-halfX * 0.7, 0, -halfS * 0.5], 0.5);
  k.grow('grass_a', [halfX * 0.35, 0, -halfS * 0.7], 0.8);
  return g;
};

export const DAMS: Readonly<Record<string, PieceMaker>> = { sticks, lodge };

/** A small house of round logs with a roof of moss, and light in its window. It looks towards +Z; the origin is on the ground. */
export function cabin(random: Random, o: { wide?: number; deep?: number; high?: number; moss?: string } = {}): THREE.Group {
  const { wide = 4.6, deep = 3.8, high = 2.7 } = o;
  const g = new THREE.Group();
  const timber = new Timber();
  const [w, d] = [wide / 2, deep / 2];
  const r = 0.27;
  for (let y = r; y < high; y += r * 1.82) {
    timber.add([-w - 0.35, y, d], [w + 0.35, y, d], r, { seed: y, sides: 8, rows: 4, color: random.pick(LOGS), thin: 0.96, bend: 0.03 });
    timber.add([-w, y + r, d + 0.35], [-w, y + r, -d - 0.35], r, { seed: y + 9, sides: 8, rows: 4, color: random.pick(LOGS), thin: 0.96, bend: 0.03 });
    timber.add([w, y + r, d + 0.35], [w, y + r, -d - 0.35], r, { seed: y + 5, sides: 8, rows: 4, color: random.pick(LOGS), thin: 0.96, bend: 0.03 });
  }
  // The gables of boards, and a roof that sags in the middle.
  const top = high + wide * 0.44;
  for (let i = 0; i < 9; i++) {
    const x = -w + ((i + 0.5) * wide) / 9;
    const long = (top - high) * (1 - Math.abs(x) / (w + 0.1));
    timber.plank([x, high + long / 2, d - 0.05], [wide / 9 - 0.03, long + 0.2, 0.16], '#9a7248', { shift: i });
  }
  const g2 = timber.build();
  g.add(g2);
  const boards: THREE.BufferGeometry[] = [];
  const pads: THREE.BufferGeometry[] = [];
  const slant = Math.hypot(w + 0.7, (top - high) * ((w + 0.7) / w));
  const pitch = Math.atan2(top - high, w);
  for (const side of [-1, 1]) {
    const rows = 5;
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      const x = side * t * (w + 0.7);
      const y = top + 0.12 - t * slant * Math.sin(pitch);
      boards.push(board([x, y, 0], [slant / rows + 0.14, 0.16, deep + 1.3], mottled(new THREE.Color(), tone('#7d5c3e'), new THREE.Vector3(x, y, 0), 0.24), { roll: -side * pitch, bevel: 0.05, shift: i }));
      for (let n = 0; n < 2; n++) {
        const pad = cushion(slant / rows / 1.5, random.range(0.7, 1.5), random, tone(o.moss ?? MOSS), { y: 0.07, thick: 0.16, z: random.range(-0.45, 0.45) * deep });
        pads.push(pad.applyMatrix4(new THREE.Matrix4().makeRotationZ(-side * pitch).setPosition(x, y, 0)));
      }
    }
  }
  g.add(part(join(boards), 'wood'), part(join(pads), 'moss'));
  const window = roundWindow(0.62, { frame: '#5f4630', box: true });
  window.position.set(w * 0.42, high * 0.56, d + r + 0.06);
  const door = board([-w * 0.42, 0.95, d + r + 0.02], [1.15, 1.9, 0.14], tone('#c8742c'), { bevel: 0.06 });
  g.add(window, part(door, 'wood'));
  g.add(part(turned([w * 0.5, top - 0.9, -d * 0.4], [[0, 0.34], [1.5, 0.3], [1.55, 0.42], [1.75, 0.42], [1.66, 0.2]], (_i, _a, p, out) => mottled(out, tone('#8a7a68'), p, 0.25, 2), { sides: 9, wobble: 0.14 }), 'rock'));
  const light = lantern({ size: 1.05 });
  light.position.set(-w * 0.42 - 0.9, high * 0.75, d + r + 0.34);
  g.add(light);
  return g;
}

/** Logs that fly apart when the new dam breaks: one mesh, thrown by hand. */
export class Burst {
  readonly mesh: THREE.Group;
  private readonly logs: { at: THREE.Vector3; way: THREE.Vector3; turn: THREE.Quaternion; spin: THREE.Vector3; size: number; late: number }[] = [];
  private readonly bark: THREE.InstancedMesh;
  private readonly wood: THREE.InstancedMesh;
  private t = -1;

  /** `at(x, y, z)`: a place of the dam in the world, from its middle on top; `ahead`: the level direction in which the water breaks out. */
  constructor(random: Random, count: number, wide: number, tall: number, at: (x: number, y: number, z: number) => THREE.Vector3, ahead: THREE.Vector3, turn: number) {
    const { bark, ends } = pole([-2.6, 0, 0], [2.6, 0, 0], 0.4, { sides: 9, rows: 6, seed: 4 });
    this.bark = new THREE.InstancedMesh(bark, surface('bark', 'still'), count);
    this.wood = new THREE.InstancedMesh(join(ends), surface('wood'), count);
    const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
    for (let i = 0; i < count; i++) {
      const x = random.range(-wide, wide);
      const y = -random.range(0.3, tall);
      const spread = (x / wide) * 9 + random.range(-4, 4);
      this.logs.push({
        at: at(x, y, random.range(-1.2, 0.4)),
        way: ahead.clone().multiplyScalar(random.range(15, 30)).addScaledVector(right, spread).setY(random.range(5, 19)),
        turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(random.range(-0.25, 0.25), turn + random.range(-0.3, 0.3), random.range(-0.2, 0.2))),
        spin: new THREE.Vector3(random.range(-5, 5), random.range(-3, 3), random.range(-5, 5)),
        size: random.range(0.7, 1.35),
        late: random.range(0, 0.35) + Math.abs(x / wide) * 0.2,
      });
    }
    this.mesh = new THREE.Group();
    this.mesh.add(this.bark, this.wood);
    for (const mesh of [this.bark, this.wood]) {
      mesh.frustumCulled = false;
      mesh.userData.own = true;
    }
    this.pose(0);
  }

  fire(): void {
    if (this.t < 0) this.t = 0;
  }

  get broken(): boolean {
    return this.t >= 0;
  }

  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();

  private pose(t: number): void {
    this.logs.forEach(({ at, way, turn, spin, size, late }, i) => {
      const k = Math.max(0, t - late);
      this.p.copy(at).addScaledVector(way, k).setY(at.y + way.y * k - 13 * k * k);
      this.q.setFromEuler(this.e.set(spin.x * k, spin.y * k, spin.z * k)).multiply(turn);
      this.m.compose(this.p, this.q, this.s.set(size, size * 0.9, size * 0.9));
      this.bark.setMatrixAt(i, this.m);
      this.wood.setMatrixAt(i, this.m);
    });
    this.bark.instanceMatrix.needsUpdate = this.wood.instanceMatrix.needsUpdate = true;
  }

  /** `tremble` 0 to 1: before it breaks the logs shake. */
  update(dt: number, visible: boolean, tremble: number, now: number): void {
    this.mesh.visible = visible && this.t < 3.4;
    if (!this.mesh.visible) return;
    if (this.t < 0) {
      this.mesh.position.set(Math.sin(now * 43) * 0.05 * tremble, Math.sin(now * 57) * 0.05 * tremble, 0);
      return;
    }
    this.mesh.position.set(0, 0, 0);
    this.t += dt;
    this.pose(this.t);
  }
}
