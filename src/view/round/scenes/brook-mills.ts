import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Land, Solid } from '../../../round/land';
import { place } from '../../place';
import { NO_MIRROR } from '../../scatter';
import { group, type PieceMaker } from '../pieces';
import { board, bough, cushion, join, mottled, part, tone, type Vec } from '../shapes';
import { ends, MOSS, OLD, Timber, TIMBER } from './brook-kit';

/**
 * Water wheels. The engine moves the paddles; they hang level between two rims, which turn here with the same clock. Their near side comes up,
 * because the water runs towards whoever comes.
 */

const TAU = Math.PI * 2;
const WET = '#8a6440';

/** What she stands on: a few wet boards with a low edge in front. */
const paddle: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const boards: THREE.BufferGeometry[] = [];
  const count = 4;
  for (let i = 0; i < count; i++) {
    const z = -halfS + ((i + 0.5) * halfS * 2) / count;
    boards.push(board([random.range(-0.05, 0.05), -0.09, z], [halfX * 2 + random.range(-0.08, 0.06), 0.18, (halfS * 2) / count - 0.05], mottled(new THREE.Color(), tone(TIMBER), new THREE.Vector3(i * 3.3, solid.id, z), 0.22, 1), { shift: i * 1.9 + solid.id }));
  }
  boards.push(board([0, 0.1, -halfS + 0.06], [halfX * 2, 0.3, 0.14], tone(WET), { tilt: 0.25 }));
  for (const x of [-1, 1]) boards.push(board([x * halfX * 0.72, -0.28, 0], [0.24, 0.24, halfS * 2 + 0.1], tone(WET)));
  // The rims throw the shadow of the wheel: that saves drawing every paddle twice.
  const wood = part(join(boards), 'wood');
  wood.layers.set(NO_MIRROR);
  return group(wood);
};

/** The box around the axle of a large wheel. */
const axle: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const boards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) boards.push(board([0, -0.1, -halfS + ((i + 0.5) * halfS) / 2], [halfX * 2, 0.2, halfS / 2 - 0.05], mottled(new THREE.Color(), tone(OLD), new THREE.Vector3(i * 2.1, 1, 3), 0.2, 1), { shift: i }));
  for (const z of [-1, 1]) boards.push(board([0, -0.7, z * (halfS - 0.14)], [halfX * 2 - 0.1, 1.1, 0.2], tone('#6d4f35')));
  return group(part(join(boards), 'wood'), part(cushion(halfX * 0.6, halfS * 0.6, k.random, tone(MOSS), { y: 0.01, thick: 0.08 }), 'moss'));
};

export const WHEELS: Readonly<Record<string, PieceMaker>> = { paddle, axle };

interface Mill {
  s: number;
  radius: number;
  period: number;
  root: THREE.Group;
  turning: THREE.Object3D;
}

export class Mills {
  readonly group = new THREE.Group();
  /** Where each wheel stands: its middle, how large it is, and half its width. */
  readonly places: { s: number; x: number; hub: number; radius: number; wide: number }[] = [];
  private readonly all: Mill[] = [];
  private readonly idle: (Mill & { angle: number; speed: number; on: boolean })[] = [];

  constructor(land: Land, floor: (s: number, x: number) => number, shadow: { add(root: THREE.Object3D): void } | null) {
    const wheels = new Map<string, Solid>();
    for (const solid of land.solids) if (solid.look === 'paddle' && solid.wheel) wheels.set(`${solid.s.toFixed(1)}|${solid.x}|${solid.top}`, solid);
    for (const solid of wheels.values()) {
      const { radius, period } = solid.wheel as NonNullable<Solid['wheel']>;
      const wide = solid.halfX + 0.32;
      const root = new THREE.Group();
      const turning = this.rims(radius, wide, new Random(`wheel${solid.id}`));
      root.add(turning, this.stand(radius, wide, solid.top - floor(solid.s, solid.x - wide), new Random(`stand${solid.id}`)));
      place(root, land.path, solid.s, solid.x, solid.top);
      root.traverse((node) => {
        node.updateMatrix();
        node.matrixAutoUpdate = node === turning;
      });
      root.updateMatrixWorld(true);
      shadow?.add(root);
      this.group.add(root);
      this.all.push({ s: solid.s, radius, period, root, turning });
      this.places.push({ s: solid.s, x: solid.x, hub: solid.top, radius, wide });
    }
  }

  /** A wheel that nobody can ride. It stands still until there is water. `y`: real height of its axle, `turn`: around Y. */
  add(land: Land, s: number, x: number, y: number, radius: number, turn: number, high: number, shadow: { add(root: THREE.Object3D): void } | null): { on: boolean } {
    const root = new THREE.Group();
    const wide = radius * 0.42;
    const turning = this.rims(radius, wide, new Random(`idle${s}`));
    const boards: THREE.BufferGeometry[] = [];
    const count = Math.round(radius * 3.4);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      boards.push(board([0, Math.cos(a) * (radius - 0.3), -Math.sin(a) * (radius - 0.3)], [wide * 2, 0.9, 0.16], mottled(new THREE.Color(), tone(TIMBER), new THREE.Vector3(i, 2, 1), 0.2, 1), { tilt: -a + 0.35, shift: i }));
    }
    turning.add(part(join(boards), 'wood'));
    root.add(turning, this.stand(radius, wide, high, new Random(`stand${s}`)));
    place(root, land.path, s, x, y);
    root.rotateY(turn);
    root.traverse((node) => {
      node.updateMatrix();
      node.matrixAutoUpdate = node === turning;
    });
    root.updateMatrixWorld(true);
    shadow?.add(root);
    this.group.add(root);
    const mill = { s, radius, period: 6, root, turning, angle: 0, speed: 0, on: false };
    this.idle.push(mill);
    return mill;
  }

  /** Two rims with spokes, and the axle between them. Everything in this group turns. */
  private rims(radius: number, wide: number, random: Random): THREE.Group {
    const boards: THREE.BufferGeometry[] = [];
    const moss: THREE.BufferGeometry[] = [];
    const out = radius + 0.12;
    const cut = Math.max(12, Math.round(radius * 3.4));
    const spokes = radius > 5 ? 10 : 8;
    for (const side of [-1, 1]) {
      const x = side * wide;
      for (let i = 0; i < cut; i++) {
        const a = (i / cut) * TAU;
        const at = (r: number): Vec => [x + (i % 2 ? 0.03 : -0.03), Math.cos(a) * r, -Math.sin(a) * r];
        boards.push(board(at(out), [0.34, 0.62, (out * TAU) / cut + 0.12], mottled(new THREE.Color(), tone(i % 3 ? OLD : '#8d6a48'), new THREE.Vector3(i * 1.7, side * 4, radius), 0.24, 1), { tilt: -a, shift: i * 2.3, bevel: 0.08 }));
        if (radius > 3.5) boards.push(board(at(radius * 0.55), [0.22, 0.34, (radius * 0.55 * TAU) / cut + 0.06], tone('#76583c'), { tilt: -a, shift: i }));
        if (random.next() < 0.45) {
          const pad = cushion(0.24, random.range(0.4, 0.9), random, tone(MOSS), { y: 0.3, thick: 0.1 });
          moss.push(pad.applyMatrix4(new THREE.Matrix4().makeRotationX(-a).setPosition(...at(out))));
        }
      }
      for (let i = 0; i < spokes; i++) {
        const a = ((i + 0.5) / spokes) * TAU;
        boards.push(board([x, (Math.cos(a) * out) / 2, (-Math.sin(a) * out) / 2], [0.2, out - 0.1, 0.32], mottled(new THREE.Color(), tone('#97724c'), new THREE.Vector3(i, side, 2), 0.2, 1), { tilt: -a, shift: i * 1.3 }));
      }
      // An iron star around the axle.
      boards.push(...ends([x + side * 0.24, 0, 0], [x - side * 0.24, 0, 0], 0.62 + radius * 0.05));
    }
    const thick = 0.3 + radius * 0.035;
    const long = wide + 1.1;
    const log = bough([[-long, 0, 0], [0, 0, 0], [long, 0, 0]], () => thick, (_t, _a, p, c) => mottled(c, tone('#6e5038'), p, 0.24, 0.9), { sides: 10, rows: 8, rough: 0.03 });
    boards.push(...ends([-long, 0, 0], [long, 0, 0], thick));
    return group(part(join(boards), 'wood'), part(log, 'bark', 'still'), moss.length > 0 ? part(join(moss), 'moss') : null);
  }

  /** Two trestles that carry the axle. `high`: how far it is above the ground. */
  private stand(radius: number, wide: number, high: number, random: Random): THREE.Group {
    const timber = new Timber();
    const foot = Math.min(high * 0.5, radius * 0.72);
    for (const side of [-1, 1]) {
      const x = side * (wide + 0.72);
      for (const z of [-1, 1]) timber.add([x + side * 0.5, -high - 0.4, z * foot], [x, 0.7, -z * 0.35], 0.26 + radius * 0.012, { seed: random.range(0, 30), color: '#80603f' });
      timber.add([x + side * 0.3, -high * 0.6, foot * 0.72], [x + side * 0.3, -high * 0.6, -foot * 0.72], 0.17, { seed: 3, color: '#80603f' });
      timber.plank([x, -0.42, 0], [0.5, 0.3, 1.5], '#6d4f35');
    }
    return timber.build();
  }

  update(s: number, now: number, dt: number): void {
    for (const mill of this.idle) {
      mill.root.visible = mill.s > s - 60 && mill.s < s + 230;
      mill.speed += ((mill.on ? TAU / mill.period : 0) - mill.speed) * Math.min(1, dt * 1.6);
      mill.angle -= mill.speed * dt;
      mill.turning.rotation.x = mill.angle;
    }
    for (const { s: at, period, root, turning } of this.all) {
      root.visible = at > s - 60 && at < s + 230;
      if (root.visible) turning.rotation.x = -(now / period) * TAU;
    }
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}
