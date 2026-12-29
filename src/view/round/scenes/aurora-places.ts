import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import { FLARE } from './aurora-lights';
import { flip, lantern, roundWindow } from '../houses';
import { board, bough, boulder, cushion, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { icicles, snowCover } from '../winter-pieces';
import { icy } from './aurora-ice';
import { Halo } from './aurora-things';

/** What people have left up here: lanterns, the house from which one sees the stars, a letter that hangs in the light, and an empty sack. */

const SNOW = tone('#ffffff');
const wood = (color: string, amount = 0.22) => (_t: number, _a: number, p: THREE.Vector3, out: THREE.Color): THREE.Color => mottled(out, tone(color), p, amount, 1);

/** A crooked post with a lantern on its arm; the arm reaches towards +X. The light hangs at `LAMP`. */
export const LAMP: Vec = [0.95, 2.35, 0];
export function lampPost(seed: number): THREE.Group {
  const random = new Random(`lamp${seed}`);
  const lean = random.range(-0.12, 0.12);
  const root = new THREE.Group();
  root.add(part(join([
    bough([[0, -0.5, 0], [lean * 0.4, 1.5, 0.04], [lean, 3.15, 0]], (t) => 0.17 - 0.04 * t, wood('#7c5a3e'), { sides: 8, rows: 9, rough: 0.09, seed }),
    bough([[lean, 2.85, 0], [0.45, 3.02, 0], [1.05, 2.86, 0]], (t) => 0.09 - 0.03 * t, wood('#7c5a3e'), { sides: 7, rows: 6, seed }),
    bough([[lean * 0.8, 2.3, 0], [0.3, 2.62, 0], [0.55, 2.98, 0]], () => 0.05, wood('#6a4a34'), { sides: 6, rows: 5, seed }),
  ]), 'bark', 'still'));
  root.add(part(join([cushion(0.3, 0.28, random, SNOW, { y: 3.12, x: lean, thick: 0.26 }), cushion(0.42, 0.15, random, SNOW, { y: 2.98, x: 0.62, thick: 0.13 }), cushion(0.75, 0.7, random, SNOW, { y: -0.05, thick: 0.3 })]), 'snow'));
  const lamp = lantern({ size: 1.45, light: '#ffb04a' });
  lamp.position.set(LAMP[0], 2.76, 0);
  root.add(lamp);
  return root;
}

/** The round house of the astronomer: boards, a dome of copper with an open slit, and a telescope that looks out of it. About 11 wide and 11 tall. */
export function observatory(): { root: THREE.Group; lamps: THREE.Vector3[]; tube: THREE.Group } {
  const random = new Random('observatory');
  const root = new THREE.Group();
  const r = 4.7;
  const tall = 3.9;
  const boards: THREE.BufferGeometry[] = [];
  const sides = 26;
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    boards.push(board([Math.cos(a) * r, tall / 2, Math.sin(a) * r], [(Math.PI * 2 * r) / sides - 0.03, tall + random.range(-0.05, 0.12), 0.2], mottled(new THREE.Color(), tone('#a5714a'), new THREE.Vector3(i, 2, 0), 0.24), { turn: Math.PI / 2 - a, shift: i * 2.1 }));
  }
  const hoop = (y: number, wide: number, thick: number, color: string): THREE.BufferGeometry => bough(Array.from({ length: 25 }, (_, i): Vec => [Math.cos((i / 24) * Math.PI * 2) * wide, y, Math.sin((i / 24) * Math.PI * 2) * wide]), () => thick, wood(color, 0.16), { sides: 7, rows: 72, rough: 0.05 });
  root.add(part(join(boards), 'wood'), part(join([hoop(0.5, r + 0.12, 0.13, '#5c4030'), hoop(tall - 0.4, r + 0.12, 0.13, '#5c4030')]), 'bark', 'still'));
  root.add(part(join([hoop(tall + 0.12, r + 0.28, 0.24, '#c0813e')]), 'metal'));
  // The dome: ribs and plates, with a gap through which one looks at the sky. It has been turned towards the way.
  const slit = 0.3;
  const plates: THREE.BufferGeometry[] = [];
  const count = 14;
  for (let i = 0; i < count; i++) {
    const [from, to] = [lerp(slit, Math.PI * 2 - slit, i / count) + Math.PI / 2, lerp(slit, Math.PI * 2 - slit, (i + 1) / count) + Math.PI / 2];
    const color = mottled(new THREE.Color(), tone(i % 3 ? '#4f9d92' : '#5fb0a0'), new THREE.Vector3(i, 5, 0), 0.2);
    plates.push(skin(9, 4, (row, k, out) => {
      const up = (row / 8) * (Math.PI / 2 - 0.05);
      const a = lerp(from, to, k / 4);
      const wide = (r + 0.12) * Math.sin(up + 0.05) * (1 + 0.012 * Math.cos((k / 4) * Math.PI * 2));
      out.set(Math.cos(a) * wide, tall + 0.1 + (r + 0.12) * 0.98 * Math.cos(up), Math.sin(a) * wide);
    }, (row, k, _p, out) => out.copy(color).multiplyScalar(k === 0 || k === 4 ? 0.7 : 1 - 0.02 * row), true));
  }
  root.add(part(join(plates), 'metal'));
  // Snow on the back of the dome, and a night-blue inside.
  root.add(part(skin(6, 20, (i, k, out) => {
    const a = lerp(Math.PI * 1.02, Math.PI * 1.98, k / 20);
    const up = lerp(0.12, 1.02, i / 5);
    const wide = (r + 0.34 - 0.24 * (i / 5) ** 3) * Math.sin(up);
    out.set(Math.cos(a) * wide, tall + 0.1 + (r + 0.36 - 0.24 * (i / 5) ** 3) * Math.cos(up), Math.sin(a) * wide);
  }, (_i, _k, _p, out) => out.copy(SNOW), true), 'snow'));
  root.add(part(flip(skin(7, 24, (i, k, out) => {
    const a = (k / 24) * Math.PI * 2;
    const up = (i / 6) * (Math.PI / 2);
    out.set(Math.cos(a) * (r - 0.1) * Math.sin(up + 0.001), tall + (r - 0.1) * Math.cos(up), Math.sin(a) * (r - 0.1) * Math.sin(up + 0.001));
  }, (_i, _k, _p, out) => out.copy(tone('#3c2c5c')))), 'skin'));
  // The telescope: brass rings around a tube of dark wood.
  const tube = new THREE.Group();
  const brass = tone('#ffc23a');
  const outline = (rows: readonly (readonly [number, number])[], color: THREE.Color): THREE.BufferGeometry => turned([0, 0, 0], rows, (_i, _a, p, out) => mottled(out, color, p, 0.12, 1.4), { sides: 18 });
  tube.add(part(join([outline([[-2.2, 0.02], [-2.2, 0.36], [0.6, 0.42]], tone('#3c4f8c')), outline([[0.5, 0.52], [3.4, 0.62], [3.4, 0.5]], tone('#46609c'))]), 'wood'));
  tube.add(part(join([outline([[-2.75, 0.02], [-2.75, 0.2], [-2.2, 0.2], [-2.2, 0.4], [-2.0, 0.4]], brass), outline([[0.4, 0.5], [0.4, 0.62], [0.7, 0.62], [0.7, 0.5]], brass), outline([[3.2, 0.6], [3.2, 0.74], [3.56, 0.76], [3.56, 0.56], [3.3, 0.54]], brass)]), 'gold'));
  tube.add(part(turned([0, 3.42, 0], [[0, 0.02], [0.02, 0.56]], (_i, _a, _p, out) => out.copy(tone('#9fe8ff')), { sides: 16 }), 'glow'));
  tube.position.set(0, tall + 1.7, 0.5);
  root.add(tube);
  // Door, windows, a bench, and a lamp.
  const door = [0, 1, 2, 3].map((i) => board([-0.66 + i * 0.44, 1.35, r + 0.2], [0.42, 2.7, 0.14], mottled(new THREE.Color(), tone('#8a5cd8'), new THREE.Vector3(i, 7, 0), 0.12), { shift: i * 2.3 }));
  door.push(board([0, 2.82, r + 0.24], [2.3, 0.26, 0.34], tone('#5c4030')), board([-1.02, 1.4, r + 0.22], [0.24, 2.8, 0.3], tone('#5c4030')), board([1.02, 1.4, r + 0.22], [0.24, 2.8, 0.3], tone('#5c4030')));
  root.add(part(join(door), 'wood'));
  // A star on the door.
  const star = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    return turned([Math.cos(a) * 0.17, 1.9 + Math.sin(a) * 0.17, r + 0.3], [[-0.2, 0.01], [-0.05, 0.1], [0.24, 0.01]], (_k, _b, _p, out) => out.copy(brass), { sides: 6 }).applyMatrix4(new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.17, 1.9 + Math.sin(a) * 0.17, r + 0.3).multiply(new THREE.Matrix4().makeRotationZ(a - Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(-Math.cos(a) * 0.17, -1.9 - Math.sin(a) * 0.17, -r - 0.3)));
  });
  root.add(part(join(star), 'gold'));
  for (const a of [0.42, Math.PI - 0.42]) {
    const window = roundWindow(0.78, { frame: '#5c4030', light: '#ffb850' });
    window.position.set(Math.cos(a) * (r + 0.14), 2.3, Math.sin(a) * (r + 0.14));
    window.rotation.y = Math.PI / 2 - a;
    root.add(window);
  }
  root.add(part(join([board([3.1, 0.62, r + 0.6], [2.3, 0.12, 0.6], tone('#a5764c'), { turn: 0.5 }), board([2.4, 0.3, r + 0.95], [0.14, 0.6, 0.5], tone('#7c5836')), board([3.8, 0.3, r + 0.2], [0.14, 0.6, 0.5], tone('#7c5836'))]), 'wood'));
  root.add(part(join([cushion(1.05, 0.28, random, SNOW, { y: 0.68, x: 3.1, z: 0, thick: 0.16 }).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, r + 0.6)), cushion(r + 1.4, r + 1.4, random, SNOW, { y: -0.12, thick: 0.34 })]), 'snow'));
  const drops = icicles(random, 40, 1.1, (t) => {
    const a = t * Math.PI * 2;
    return [Math.cos(a) * (r + 0.36), tall - 0.05, Math.sin(a) * (r + 0.36)];
  });
  if (drops) root.add(icy(drops));
  const lamp = lantern({ size: 1.3 });
  lamp.position.set(-1.75, 3.1, r + 0.55);
  root.add(lamp);
  return { root, tube, lamps: [new THREE.Vector3(-1.75, 2.7, r + 0.9)] };
}

/** The letter from home. It hangs in the highest light, larger than all others, and turns slowly. */
export class HomeLetter {
  readonly root = new THREE.Group();
  private readonly turning = new THREE.Group();
  private readonly halo = new Halo('#ffe9a8', 8, 1);
  private readonly glow = new Halo('#58ffc0', 13);
  private taken = -1;

  constructor(assets: Assets) {
    const letter = assets.clone('mail_letter');
    letter.scale.multiplyScalar(2.1);
    this.turning.add(letter);
    this.root.add(this.glow.mesh, this.halo.mesh, this.turning);
    this.glow.mesh.position.z = this.halo.mesh.position.z = -0.5;
  }

  take(): void {
    if (this.taken < 0) this.taken = 0;
  }

  /** `far`: how far away she is. */
  update(dt: number, now: number, far: number): void {
    if (this.taken >= 0) this.taken += dt;
    const { taken, turning, halo, glow } = this;
    const gone = taken < 0 ? 0 : Math.min(1, taken / 1.6);
    turning.visible = taken < 0;
    turning.rotation.y = 0.55 * Math.sin(now * 0.7);
    turning.rotation.z = 0.1 * Math.sin(now * 0.9 + 1);
    turning.position.y = 0.35 * Math.sin(now * 1.1);
    const beat = 0.85 + 0.15 * Math.sin(now * 1.7);
    halo.power = (taken < 0 ? beat * (0.55 + 0.45 * Math.min(1, far / 60)) : 2.6 * (1 - gone)) + 0.3 * FLARE.value * (1 - gone);
    glow.power = (taken < 0 ? 0.5 * beat : 1.8 * (1 - gone)) * Math.min(1, 0.4 + far / 40);
  }
}

/** The sack for which everybody has been looking: flat, open and empty, with the horn of the post on it. */
export function emptySack(): THREE.Group {
  const cloth = tone('#b98a54');
  const root = new THREE.Group();
  // It lies on its side: a flat bag with folds, its mouth towards +Z.
  const bag = skin(15, 30, (i, k, out) => {
    const t = i / 14;
    const a = (k / 30) * Math.PI * 2;
    const wide = 1.75 * (0.3 + 0.7 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.5)) * (1 - 0.26 * Math.max(0, t - 0.72) * 3.4);
    const fold = 0.13 * Math.sin(t * 13 + 2 * Math.cos(a)) + 0.09 * Math.sin(a * 5 + t * 7);
    const high = (0.3 + 0.3 * Math.max(0, t - 0.62) + fold * 0.7) * (0.35 + 0.65 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5));
    out.set(Math.cos(a) * wide * (1 + 0.05 * Math.sin(a * 3 + t * 9)), 0.32 + Math.sin(a) * high, lerp(-2.4, 2, t) + 0.16 * Math.sin(a * 2 + 1));
  }, (i, k, p, out) => mottled(out, cloth, p, 0.2, 1.6).multiplyScalar(0.8 + 0.22 * Math.sin((k / 30) * Math.PI * 2) + (i > 12 ? 0.12 : 0)));
  const inside = flip(skin(6, 24, (i, k, out) => {
    const t = i / 5;
    const a = (k / 24) * Math.PI * 2;
    out.set(Math.cos(a) * lerp(1.24, 0.7, t), 0.32 + Math.sin(a) * lerp(0.36, 0.12, t), lerp(2, 0.2, t));
  }, (i, _k, _p, out) => out.copy(tone('#4a3020')).multiplyScalar(1 - i * 0.13)));
  root.add(part(join([bag, flip(inside)]), 'cloth'));
  // The rope with which it was tied, and a patch with the horn.
  root.add(part(join([bough([[-1.5, 0.12, 1.5], [-2.1, 0.08, 2.2], [-1.3, 0.06, 2.9], [-0.3, 0.08, 2.6], [0.4, 0.06, 3.2]], () => 0.07, (t, _a, _p, out) => out.copy(tone('#e6cf9c')).multiplyScalar(0.85 + 0.15 * Math.sin(t * 90)), { sides: 6, rows: 40, rough: 0 })]), 'cloth'));
  root.add(part(join([cushion(2.4, 1.4, new Random('sack'), SNOW, { y: -0.06, thick: 0.18 })]), 'snow'));
  return root;
}

/** A cairn: stones that show the way when there is snow on everything. */
export function cairn(seed: number): THREE.Group {
  const random = new Random(`cairn${seed}`);
  const stones: THREE.BufferGeometry[] = [];
  let y = -0.2;
  for (let i = 0; i < 6; i++) {
    const r = 0.95 - i * 0.13 + random.range(-0.05, 0.05);
    const high = 0.52 - i * 0.03;
    const [wall, cap] = boulder(r, r * random.range(0.8, 0.95), high, (_deep, p, out) => mottled(out, tone('#7f8498'), p, 0.24, 1.4, i), (p, out) => mottled(out, tone('#7f8498'), p, 0.2, 1, i), { square: 2.4, seed: seed + i * 3, bulge: 0.12, rough: 0.12, edge: 0.18, sides: 16 });
    y += high * 0.92;
    stones.push(join([wall, cap]).rotateY(i * 1.3).translate(random.range(-0.08, 0.08), y, random.range(-0.08, 0.08)));
  }
  const root = new THREE.Group();
  root.add(part(join(stones), 'rock'), part(snowCover(0.36, 0.33, seed, { thick: 0.24, square: 2 }).translate(0, y + 0.02, 0), 'snow'));
  return root;
}
