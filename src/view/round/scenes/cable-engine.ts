import * as THREE from 'three';

import { Random } from '../../../core/rng';
import { horn, lantern } from '../houses';
import { board, bough, disc, join, lerp, mottled, part, tone, turned, type Vec } from '../shapes';
import { roof } from '../winter-houses';
import { bar, bare, METALS } from './cable-pieces';

/** The engine house of the cable car, from inside: timber, copper pipes and wheels as large as a house. It is built in bays that follow the way. */

const { IRON, DARK, YELLOW, CREAM } = METALS;
const TIMBER = tone('#7c5638');
const BRICK = tone('#a8674c');
/** Half width of the hall, height of its walls, and length of a bay. */
export const HALL = { half: 10.4, high: 13.5, bay: 7 } as const;

const flat = (color: THREE.Color) => (_t: unknown, _a: unknown, _p: unknown, out: THREE.Color): THREE.Color => out.copy(color);

/** A cog wheel with spokes. It stands upright and turns around X. */
export function cog(radius: number, teeth: number, thick: number, color: string): THREE.Mesh {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) for (const [t, r] of [[0, 0.88], [0.22, 0.88], [0.32, 1], [0.68, 1], [0.78, 0.88]] as const) {
    const a = (i + t) * step;
    const [x, y] = [Math.cos(a) * radius * r, Math.sin(a) * radius * r];
    if (i === 0 && t === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  // Openings between the spokes.
  const spokes = radius > 3 ? 6 : 5;
  for (let i = 0; i < spokes; i++) {
    const [a, b] = [((i + 0.16) / spokes) * Math.PI * 2, ((i + 0.84) / spokes) * Math.PI * 2];
    const hole = new THREE.Path();
    hole.absarc(0, 0, radius * 0.7, a, b, false);
    hole.absarc(0, 0, radius * 0.3, b - 0.12, a + 0.12, true);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, -thick / 2);
  const paint = tone(color);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => mottled(c, paint, v.fromBufferAttribute(p, i), 0.18, 0.8).toArray()).flat(), 3));
  const hub = turned([0, 0, 0], [[-thick * 0.9, 0.02], [-thick * 0.9, radius * 0.16], [thick * 0.9, radius * 0.16], [thick * 1.1, 0.02]], flat(DARK), { sides: 16 }).rotateX(Math.PI / 2).toNonIndexed();
  const mesh = bare(() => part(join([g.index ? g.toNonIndexed() : g, hub]), 'metal'));
  mesh.geometry.rotateY(Math.PI / 2);
  return mesh;
}

export interface Bay {
  root: THREE.Group;
  lamps: THREE.Vector3[];
  cogs: { mesh: THREE.Object3D; speed: number }[];
}

/**
 * One bay: from the origin along -Z. `rise`: how much the floor rises in it; `floor` false: there is a shaft below. `windows` on both sides, or
 * wheels on one of them.
 */
export function bay(index: number, rise: number, floor: boolean, top = true): Bay {
  const { half, high, bay: long } = HALL;
  const random = new Random(`bay${index}`);
  const root = new THREE.Group();
  const lamps: THREE.Vector3[] = [];
  const cogs: Bay['cogs'] = [];
  const lift = (z: number): number => (rise * -z) / long;
  bare(() => {
    const timber: THREE.BufferGeometry[] = [];
    const bricks: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    const copper: THREE.BufferGeometry[] = [];
    if (floor) {
      const planks = Array.from({ length: 10 }, (_, i) => {
        const z = -((i + 0.5) * long) / 10;
        return board([0, lift(z) - 0.04, z], [half * 2, 0.1, long / 10 - 0.03], mottled(new THREE.Color(), tone('#9a7250'), new THREE.Vector3(index * 3, i, 0), 0.2), { shift: index + i * 1.9, tilt: Math.atan2(rise, long) });
      });
      root.add(part(join(planks), 'wood'));
    }
    const beam = (from: Vec, to: Vec, r: number): void => void timber.push(bough([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], () => r, (_t, _a, p, out) => mottled(out, TIMBER, p, 0.2, 0.8), { sides: 7, rows: 6, rough: 0.05 }));
    for (const side of [-1, 1]) {
      const x = side * half;
      beam([x * 0.97, -1, 0], [x * 0.97, high, 0], 0.42);
      beam([x * 0.97, high - 3.4, 0], [x * 0.62, high, 0], 0.24);
      // Brick below and above, and between them tall windows.
      const row = (y: number, tall: number, z: number, wide: number): void => {
        const count = Math.round(tall / 0.55);
        for (let i = 0; i < count; i++) for (let k = 0; k < Math.round(wide / 1.2); k++) bricks.push(board([x + side * 0.3, y + (i + 0.5) * 0.55 + lift(z), z - wide / 2 + (k + 0.5 + (i % 2 ? 0.25 : -0.25)) * 1.2], [0.5, 0.51, 1.16], mottled(new THREE.Color(), BRICK, new THREE.Vector3(i * 2.1, k * 3.3 + index, side), 0.36, 1), { bevel: 0.03 }));
      };
      row(-1.1, 3.3, -long / 2, long);
      row(9.4, 4.4, -long / 2, long);
      bricks.push(board([x + side * 0.7, 4.5, -long / 2], [0.3, high * 2, long + 0.1], tone('#7a4a38')));
      if ((index + (side > 0 ? 1 : 0)) % 2) {
        glass.push(board([x + side * 0.42, 5.8 + lift(-long / 2), -long / 2], [0.12, 7.2, long - 2], tone('#bfe0ff'), { bevel: 0.01 }));
        for (let i = 0; i <= 4; i++) timber.push(board([x + side * 0.3, 5.8 + lift(-long / 2), -1 - ((long - 2) * i) / 4], [0.2, 7.3, 0.14], TIMBER, { bevel: 0.02 }));
        for (const y of [2.3, 4.6, 7, 9.3]) timber.push(board([x + side * 0.3, y + lift(-long / 2), -long / 2], [0.2, 0.14, long - 2], TIMBER, { bevel: 0.02 }));
      } else {
        row(2.2, 7.2, -long / 2, long);
        const r = random.range(3, 4.2);
        const y = random.range(4.2, 6.2) + lift(-long / 2);
        const [big, small] = [cog(r, Math.round(r * 6), 0.5, random.pick(['#8c98a6', '#b08a4a', '#a8543a'])), cog(r * 0.46, Math.round(r * 2.8), 0.6, random.pick(['#e2a81a', '#c9281f', '#5f7a74']))];
        big.position.set(x - side * 0.5, y, -long / 2 + 0.6);
        small.position.set(x - side * 0.55, y + r * 0.98, -long / 2 + 0.6 - r * 0.98);
        root.add(big, small);
        cogs.push({ mesh: big, speed: side * 0.5 }, { mesh: small, speed: (-side * 0.5) / 0.46 });
      }
      // Pipes along the wall, with joints.
      for (const [y, r] of [[1.4, 0.24], [11.4, 0.32]] as const) {
        copper.push(bough([[x - side * 0.3, y, 0], [x - side * 0.3, y + rise / 2, -long / 2], [x - side * 0.3, y + rise, -long]], () => r, (_t, _a, p, out) => mottled(out, tone('#c47a4a'), p, 0.18, 1), { sides: 10, rows: 5, rough: 0 }));
        copper.push(turned([0, 0, 0], [[-0.2, r], [-0.16, r + 0.1], [0.16, r + 0.1], [0.2, r]], flat(IRON), { sides: 12 }).rotateX(Math.PI / 2).translate(x - side * 0.3, y + rise * 0.3, -long * 0.3));
      }
    }
    beam([-half, high - 0.2, 0], [half, high - 0.2, 0], 0.4);
    beam([-half * 0.62, high - 0.2, 0], [0, high + 1.7, 0], 0.22);
    beam([half * 0.62, high - 0.2, 0], [0, high + 1.7, 0], 0.22);
    if (top) {
      const boards = Array.from({ length: 14 }, (_, i) => board([lerp(-half, half, (i + 0.5) / 14), high + 0.35 + rise / 2, -long / 2], [(half * 2) / 14 - 0.03, 0.16, long + 0.1], mottled(new THREE.Color(), tone('#6b4a34'), new THREE.Vector3(i, index, 4), 0.2), { shift: i * 1.3 + index, tilt: Math.atan2(rise, long) }));
      root.add(part(join(boards), 'wood'));
    }
    // A shaft along the ridge with a belt wheel, and lamps that hang from the beams.
    copper.push(bar([0, high - 1.5, 0], [0, high - 1.5 + rise, -long], 0.2, tone('#aeb9c6')));
    copper.push(turned([0, 0, 0], [[-0.34, 0.2], [-0.32, 1.1], [0.32, 1.1], [0.34, 0.2]], flat(tone('#a8543a')), { sides: 22 }).rotateX(Math.PI / 2).translate(0, high - 1.5 + rise / 2, -long / 2));
    root.add(part(join(timber), 'bark', 'still'), part(join(bricks), 'plaster'), part(join(copper), 'metal'));
    if (glass.length > 0) root.add(part(join(glass), 'window'));
    for (const side of [-1, 1]) {
      const at = new THREE.Vector3(side * 5.2, high - 3, -0.2);
      const lamp = lantern({ size: 1.7 });
      lamp.position.copy(at);
      root.add(lamp, part(bar([at.x, at.y + 0.4, at.z], [at.x, high, at.z], 0.03, DARK), 'metal'));
      if (index % 2 === 0) lamps.push(at);
    }
  });
  return { root, lamps, cogs };
}

/** The front of the house with a wide gate, a dial and the horn of the post. Its origin is on the ground in the gate. */
export function front(): THREE.Group {
  const { half, high } = HALL;
  const root = new THREE.Group();
  const boards: THREE.BufferGeometry[] = [];
  const wide = half + 1;
  const gate = 6.2;
  for (let i = 0; i < 26; i++) {
    const x = lerp(-wide, wide, (i + 0.5) / 26);
    const up = high + 5.4 * (1 - Math.abs(x) / wide);
    const low = Math.abs(x) < gate ? 7.6 + 2.6 * Math.sqrt(Math.max(0, 1 - (x / gate) ** 2)) : -1;
    boards.push(board([x, (low + up) / 2, 0], [(wide * 2) / 26 - 0.03, up - low, 0.4], mottled(new THREE.Color(), tone('#a5764c'), new THREE.Vector3(i * 2.3, 1, 0), 0.2), { shift: i * 1.7 }));
  }
  root.add(part(join(boards), 'wood'));
  const arch: Vec[] = Array.from({ length: 15 }, (_, i) => {
    const a = (i / 14) * Math.PI;
    return [Math.cos(a) * gate, 7.6 + Math.sin(a) * 2.6, 0.3];
  });
  const frame = [bough(arch, () => 0.3, (_t, _a, p, out) => mottled(out, TIMBER, p, 0.2), { sides: 8, rows: 30, rough: 0.04 }), ...[-1, 1].map((side) => bough([[side * gate, -0.6, 0.3], [side * gate, 4, 0.3], [side * gate, 7.7, 0.3]], () => 0.3, (_t, _a, p, out) => mottled(out, TIMBER, p, 0.2), { sides: 8, rows: 8, rough: 0.04 }))];
  root.add(part(join(frame), 'bark', 'still'));
  const dial = [disc([0, 13.4, 0.26], [0, 0, 1], 1.7, CREAM, CREAM, 28), disc([0, 13.4, 0.24], [0, 0, 1], 1.95, DARK, DARK, 28)];
  root.add(part(join(dial), 'skin'), part(board([0.5, 13.9, 0.36], [0.16, 1.5, 0.08], tone('#d3352a'), { roll: 0.7 }), 'claw'));
  const sign = horn(0.8);
  sign.position.set(0, 16.2, 0.4);
  root.add(sign);
  const top = roof(new Random('engine'), 5, half + 2.2, 5.6, high + 0.6, 0.9);
  top.rotation.y = Math.PI / 2;
  top.position.z = -4;
  root.add(top);
  // Yellow bollards beside the gate.
  root.add(part(join([-1, 1].map((side) => turned([side * (gate + 0.6), 0, 1], [[-0.3, 0.4], [1.2, 0.34], [1.5, 0.2], [1.56, 0.02]], (i, _a, _p, out) => out.copy(i % 2 ? DARK : YELLOW), { sides: 12 }))), 'claw'));
  return root;
}

/** The chimney: from its mouth on the snow above, out of which she comes with the steam, `deep` down to a grate. `wide` to each side, `long` along the way. */
export function mouth(wide: number, long: number, deep: number): THREE.Group {
  const root = new THREE.Group();
  const bricks: THREE.BufferGeometry[] = [];
  // Below, on the side from which she comes, it is open like a fireplace.
  const door = { half: 4.2, high: 6.4 };
  const open = (x: number, up: number): boolean => Math.abs(x) < door.half && up < door.high - 1.9 * (x / door.half) ** 2;
  const row = (from: Vec, along: 'x' | 'z', length: number, door = false): void => {
    for (let y = 0; y < deep; y += 0.6) for (let k = 0; k < Math.round(length / 1.3); k++) {
      const t = (k + 0.5 + (Math.round(y / 0.6) % 2 ? 0.2 : -0.2)) * 1.3;
      if (door && open(from[0] + t, deep - y)) continue;
      bricks.push(board([from[0] + (along === 'x' ? t : 0), from[1] - y, from[2] + (along === 'z' ? t : 0)], along === 'x' ? [1.26, 0.56, 0.6] : [0.6, 0.56, 1.26], mottled(new THREE.Color(), BRICK, new THREE.Vector3(k * 3, y, from[0]), 0.36, 1), { bevel: 0.03 }));
    }
  };
  row([-wide, 0, long / 2], 'x', wide * 2, true);
  row([-wide, -0.7, -long / 2], 'x', wide * 2);
  row([-wide, 0, -long / 2], 'z', long);
  row([wide, 0, -long / 2], 'z', long);
  const arch = bough(Array.from({ length: 13 }, (_, i): Vec => {
    const x = lerp(-door.half, door.half, i / 12);
    return [x, door.high - 1.9 * (x / door.half) ** 2 - deep, long / 2 + 0.3];
  }), () => 0.3, (_t, _a, p, out) => mottled(out, IRON, p, 0.16), { sides: 8, rows: 30, rough: 0 });
  const posts = [-1, 1].map((side) => bar([side * door.half, -deep, long / 2 + 0.3], [side * door.half, door.high - 1.9 - deep, long / 2 + 0.3], 0.3, IRON));
  root.add(bare(() => part(join([arch, ...posts]), 'metal')));
  // A grate at the bottom, and a glow below it.
  const bars = Array.from({ length: Math.round(wide * 3) }, (_, i) => board([lerp(-wide, wide, (i + 0.5) / Math.round(wide * 3)), 0.06 - deep, 0], [0.2, 0.2, long], IRON, { bevel: 0.03 }));
  for (const t of [-0.6, 0, 0.6]) bars.push(board([0, 0.05 - deep, (t * long) / 2], [wide * 2, 0.24, 0.24], DARK, { bevel: 0.03 }));
  root.add(bare(() => part(join(bricks), 'plaster')), bare(() => part(join(bars), 'metal')), bare(() => part(board([0, 0.02 - deep, 0], [wide * 2, 0.06, long], tone('#c8481a')), 'glow')));
  return root;
}
