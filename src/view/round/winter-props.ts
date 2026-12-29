import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import { lantern } from './houses';
import { Powder } from './powder';
import { board, bough, boulder, cushion, disc, join, lerp, mottled, part, tone, turned, type Vec } from './shapes';
import { snowCover } from './winter-pieces';

/** What stands at the doors of those who live in the snow: burrows, a stall with hot tea, a patient of the doctor. Everything looks towards +Z. */

const SNOW = tone('#ffffff');

/** A soft hill of snow. `top` gives the height for a place between -1 and 1 on both axes; at the edge it goes `deep` below the ground. */
export function mound(halfX: number, halfZ: number, top: (x: number, z: number) => number, cells = 26, deep = 0.5): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(2, 2, cells, cells).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // Round in the plan: the square is pulled in at its corners.
    const [a, b] = [p.getX(i), p.getZ(i)];
    const [x, z] = [a * Math.sqrt(1 - (b * b) / 2), b * Math.sqrt(1 - (a * a) / 2)];
    p.setXYZ(i, x * halfX, Math.hypot(x, z) > 0.985 ? -deep : top(x, z), z * halfZ);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  g.computeVertexNormals();
  return g;
}

/** A round door of boards with a frame of stones, `r` = its radius. */
function roundDoor(r: number, color: string, random: Random): THREE.Group {
  const g = new THREE.Group();
  const paint = tone(color);
  const wood: THREE.BufferGeometry[] = [];
  const count = 5;
  for (let i = 0; i < count; i++) {
    const x = lerp(-r, r, (i + 0.5) / count);
    const high = Math.sqrt(Math.max(0.05, r * r - x * x));
    wood.push(board([x, r, 0], [(2 * r) / count - 0.03, high * 2, 0.14], mottled(new THREE.Color(), paint, new THREE.Vector3(i * 3, 0, 0), 0.16), { bevel: 0.03, shift: i * 1.7 }));
  }
  wood.push(board([0, r * 1.45, 0.09], [r * 1.5, 0.12, 0.06], tone('#5d3f2a')), board([0, r * 0.6, 0.09], [r * 1.5, 0.12, 0.06], tone('#5d3f2a')));
  g.add(part(join(wood), 'wood'));
  const stones: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 13; i++) {
    const a = lerp(-0.42, Math.PI + 0.42, i / 12);
    const size = random.range(0.2, 0.29);
    stones.push(turned([Math.cos(a) * (r + 0.16), r + Math.sin(a) * (r + 0.16), 0], [[-size, 0.02], [-size * 0.7, size * 0.8], [size * 0.5, size], [size, 0.02]], (_i, _a, p, out) => mottled(out, tone('#9a94a0'), p, 0.26, 2, i), { sides: 8, wobble: 0.2, seed: i }));
  }
  g.add(part(join(stones), 'rock'));
  g.add(part(turned([r * 0.55, r, 0.16], [[-0.09, 0.01], [0, 0.09], [0.09, 0.01]], (_i, _a, _p, out) => out.copy(tone('#ffc21a')), { sides: 8 }), 'gold'));
  return g;
}

/** A board with a moon: here somebody sleeps. */
function moonSign(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(join([board([0, 0, 0], [1.15, 0.86, 0.1], tone('#1f3a7a'), { bevel: 0.04 }), bough([[-0.4, 0.42, 0], [0, 0.95, 0], [0.4, 0.42, 0]], () => 0.025, (_t, _a, _p, out) => out.copy(tone('#d9c08a')), { sides: 5, rows: 8, rough: 0 })]), 'wood'));
  const moon = new THREE.Shape();
  moon.absarc(0, 0, 0.29, 0.75, 5.4, false);
  moon.absarc(0.13, 0.03, 0.225, 5.05, 1.15, true);
  const shape = new THREE.ShapeGeometry(moon, 14);
  shape.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: shape.getAttribute('position').count }, () => tone('#ffd76a').toArray()).flat(), 3));
  const mesh = part(shape, 'gold');
  mesh.position.set(-0.05, 0, 0.065);
  g.add(mesh);
  return g;
}

export interface Burrow {
  root: THREE.Group;
  smoke: Powder;
  lamp: THREE.Vector3;
}

/** The front door of somebody who lives below the snow, with a stove-pipe that smokes. About 8 wide and 3.6 tall. */
export function burrow(o: { seed?: number; door?: string; size?: number } = {}): Burrow {
  const { seed = 1, door = '#3f7f8f', size = 1 } = o;
  const random = new Random(`burrow${seed}`);
  const root = new THREE.Group();
  const front = 1.5;
  root.add(part(mound(4.2, 3.6, (x, z) => {
    const dome = 3.5 * (1 - smooth(0.1, 1, Math.hypot(x, z))) ** 0.75 + 0.3 * fbm(x * 2 + seed, z * 2, 0, 3);
    // In front of the door the snow has been cleared away.
    return lerp(dome, -0.2, smooth(front - 0.12, front + 0.12, z * 3.6) * smooth(2, 1.5, Math.abs(x * 4.2)));
  }, 38, 3), 'snow'));
  root.add(part(join([board([0, 1.35, front - 0.32], [3.1, 2.9, 0.4], tone('#6f5a4c'), { bevel: 0.05 })]), 'bark', 'still'));
  const entry = roundDoor(1.05, door, random);
  entry.position.set(0, 0.05, front - 0.05);
  root.add(entry);
  // A roof of thick snow over it, a doormat, a path that somebody has shovelled.
  root.add(part(cushion(1.9, 0.6, random, SNOW, { y: 2.62, z: front - 0.12, thick: 0.56 }), 'snow'));
  root.add(part(cushion(0.72, 0.4, random, tone('#c8372e'), { y: 0.02, z: front + 0.75, thick: 0.07, square: 5 }), 'cloth'));
  const sign = moonSign();
  sign.position.set(1.82, 1.5, front + 0.25);
  sign.rotation.set(0, -0.25, 0.06);
  root.add(part(bough([[1.82, -0.3, front + 0.18], [1.84, 1.2, front + 0.18], [1.8, 2.6, front + 0.18]], () => 0.075, (_t, _a, p, out) => mottled(out, tone('#7c5a3e'), p), { sides: 7, rows: 5 }), 'bark', 'still'), sign);
  const pipe: Vec = [-1.5, 2.6, -0.4];
  root.add(part(join([turned(pipe, [[-0.6, 0.17], [0.7, 0.17], [0.72, 0.21], [0.82, 0.21]], (_i, _a, _p, out) => out.copy(tone('#6d7688')), { sides: 10 }), turned([pipe[0], pipe[1] + 1.02, pipe[2]], [[0, 0.34], [0.08, 0.3], [0.24, 0.02]], (_i, _a, _p, out) => out.copy(tone('#7f889c')), { sides: 10 })]), 'metal'));
  const smoke = new Powder({ count: 18, box: [0.2, 4.4, 0.2], size: 0.5, mode: 'cloud', speed: 5, color: '#d9dfee' });
  smoke.mesh.position.set(pipe[0], pipe[1] + 1.2, pipe[2]);
  smoke.power = 0.6;
  root.add(smoke.mesh);
  const lamp = new THREE.Vector3(-1.62, 1.95, front + 0.42);
  const light = lantern({ size: 1.05 });
  light.position.copy(lamp);
  root.add(light, part(bough([[-1.62, -0.3, front + 0.2], [-1.64, 1.3, front + 0.2], [-1.6, 2.35, front + 0.22], [-1.6, 2.4, front + 0.42]], () => 0.06, (_t, _a, p, out) => mottled(out, tone('#7c5a3e'), p), { sides: 7, rows: 9 }), 'bark', 'still'));
  root.scale.setScalar(size);
  return { root, smoke, lamp };
}

/** The winter bed of a hedgehog: a heap of leaves below the snow, a small door, and two slippers in front of it. About 5 wide. */
export function leafBed(seed = 1): THREE.Group {
  const random = new Random(`bed${seed}`);
  const root = new THREE.Group();
  const heap = mound(2.7, 2.3, (x, z) => 1.95 * (1 - smooth(0.05, 1, Math.hypot(x, z))) ** 0.7 + 0.16 * fbm(x * 5, z * 5, seed, 3));
  const color = heap.getAttribute('color');
  const p = heap.getAttribute('position');
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < color.count; i++) {
    v.fromBufferAttribute(p, i);
    mottled(c, tone(random.pick(['#a8662e', '#8f5a2c', '#b98237', '#7f4a26'])), v, 0.3, 2);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  root.add(part(heap, 'cloth'));
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 240; i++) {
    const a = random.range(0, Math.PI * 2);
    const far = Math.sqrt(random.next()) * 1.02;
    const y = 1.95 * (1 - smooth(0.05, 1, far)) ** 0.7;
    leaves.push(board([Math.cos(a) * far * 2.75, y + random.range(0, 0.12), Math.sin(a) * far * 2.35], [random.range(0.2, 0.34), 0.012, random.range(0.24, 0.4)], tone(random.pick(['#c77a2e', '#d9963b', '#a8542a', '#8f5a2c', '#e0ae4a'])), { turn: random.range(0, 6.28), tilt: random.range(-0.8, 0.8), roll: random.range(-0.6, 0.6), bevel: 0.004 }));
  }
  root.add(part(join(leaves), 'cloth'));
  root.add(part(join([cushion(1.7, 1.25, random, SNOW, { y: 1.62, z: -0.35, thick: 0.4 }), cushion(0.7, 0.55, random, SNOW, { x: -1.5, y: 0.9, z: 0.3, thick: 0.22 })]), 'snow'));
  const door = roundDoor(0.56, '#c8622a', random);
  door.position.set(0.15, 0.02, 1.95);
  root.add(door);
  const slippers = [-1, 1].map((side) => join([turned([0, 0, 0], [[-0.3, 0.02], [-0.24, 0.12], [0.05, 0.15], [0.26, 0.12], [0.32, 0.02]], (_i, _a, _p, out) => out.copy(tone('#e2432e')), { sides: 10, wideZ: 0.7 }).rotateX(Math.PI / 2), turned([0, 0.1, 0.24], [[-0.09, 0.02], [0, 0.1], [0.09, 0.02]], (_i, _a, _p, out) => out.copy(SNOW), { sides: 8 })]).rotateY(side * 0.14).translate(0.15 + side * 0.2, 0.12, 2.75));
  root.add(part(join(slippers), 'cloth'));
  return root;
}

/** Where a squirrel has looked for her nuts: one hole beside the other, and a shovel. */
export function digging(seed = 1): THREE.Group {
  const random = new Random(`dig${seed}`);
  const root = new THREE.Group();
  const snow: THREE.BufferGeometry[] = [];
  const holes: THREE.BufferGeometry[] = [];
  const places: [number, number][] = [];
  for (let i = 0; i < 40 && places.length < 9; i++) {
    const [x, z] = [random.range(-4, 4), random.range(-3.6, 3.6)];
    if (places.some(([a, b]) => Math.hypot(a - x, b - z) < 1.9)) continue;
    places.push([x, z]);
    const r = random.range(0.45, 0.72);
    holes.push(disc([x, 0.16, z], [0, 1, 0], r * 1.06, tone('#2c3c72'), tone('#7f98d2'), 14));
    snow.push(turned([x, 0, z], [[-0.2, r * 2.1], [0.12, r * 1.72], [0.34, r * 1.3], [0.3, r * 1.04], [0.12, r * 0.96]], (_i, _a, _p, out) => out.copy(SNOW), { sides: 16, wobble: 0.22, seed: i }));
    const a = random.range(0, 6.28);
    const high = random.range(0.5, 0.8);
    snow.push(turned([x + Math.cos(a) * r * 1.9, -0.1, z + Math.sin(a) * r * 1.9], [[-0.2, r * 1.5], [high * 0.3, r * 1.2], [high * 0.75, r * 0.7], [high, 0.02]], (_i, _a, _p, out) => out.copy(SNOW), { sides: 14, wobble: 0.3, seed: i * 3 }));
  }
  root.add(part(join(snow), 'snow'), part(join(holes), 'cloth'));
  const [x, z] = places[2] as [number, number];
  root.add(part(join([bough([[x + 1.1, 0.35, z], [x + 1.18, 1, z + 0.08], [x + 1.26, 1.75, z + 0.16]], () => 0.045, (_t, _a, p, out) => mottled(out, tone('#a98258'), p), { sides: 6, rows: 5 }), board([x + 1.27, 1.78, z + 0.17], [0.34, 0.07, 0.07], tone('#a98258'), { bevel: 0.02 })]), 'wood'), part(board([x + 1.06, 0.14, z - 0.03], [0.5, 0.6, 0.06], tone('#c8372e'), { bevel: 0.02, tilt: -0.1 }), 'cap'));
  return root;
}

/** A spruce whose top has broken off, with a bandage: a patient of the woodpecker. About 6 tall. */
export function patient(): THREE.Group {
  const random = new Random('patient');
  const root = new THREE.Group();
  root.add(part(bough([[0, -0.5, 0], [0.06, 2.4, 0], [-0.05, 5.6, 0.05]], (t) => lerp(0.86, 0.62, t), (_t, _a, p, out) => mottled(out, tone('#7a5a46'), p, 0.24, 0.8), { sides: 14, rows: 16, rough: 0.07 }), 'bark', 'still'));
  const cloth: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const y = 2.3 + i * 0.3;
    cloth.push(turned([0.04, y, 0.02], [[-0.19, 0.74], [-0.1, 0.83], [0.1, 0.83], [0.19, 0.74]], (_i, _a, p, out) => mottled(out, tone('#fff8ea'), p, 0.05, 3), { sides: 18, wobble: 0.05, seed: i }).applyMatrix4(new THREE.Matrix4().makeRotationZ((i % 2 ? 1 : -1) * 0.07)));
  }
  // The bow at the end of it.
  for (const side of [-1, 1]) cloth.push(bough([[0, 3.9, 0.84], [side * 0.4, 4.12, 0.98], [side * 0.62, 3.88, 0.9], [side * 0.34, 3.72, 0.94], [0, 3.88, 0.86]], () => 0.075, (_t, _a, _p, out) => out.copy(tone('#fff8ea')), { sides: 7, rows: 14, rough: 0, flat: 0.5 }));
  root.add(part(join(cloth), 'cloth'));
  root.add(part(join([cushion(0.86, 0.86, random, SNOW, { y: 5.5, thick: 0.42 }), cushion(1.7, 1.5, random, SNOW, { y: -0.1, thick: 0.4 })]), 'snow'));
  // Branches that are left, and a sign with a heart.
  const twigs: THREE.BufferGeometry[] = [];
  for (const [a, y] of [[0.4, 4.9], [2.6, 5.2], [4.1, 4.6], [5.4, 1.4]] as const) twigs.push(bough([[Math.cos(a) * 0.5, y, Math.sin(a) * 0.5], [Math.cos(a) * 1.1, y + 0.16, Math.sin(a) * 1.1], [Math.cos(a) * 1.6, y + 0.5, Math.sin(a) * 1.6]], (t) => 0.11 * (1 - 0.7 * t), (_t, _a, p, out) => mottled(out, tone('#6b4d3a'), p), { sides: 7, rows: 7 }));
  root.add(part(join(twigs), 'bark', 'still'));
  root.add(part(board([0, 1.5, 0.95], [1.3, 1, 0.12], tone('#fff3dc'), { bevel: 0.05 }), 'wood'));
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.3);
  heart.bezierCurveTo(-0.5, 0.02, -0.34, 0.42, 0, 0.17);
  heart.bezierCurveTo(0.34, 0.42, 0.5, 0.02, 0, -0.3);
  const red = new THREE.ExtrudeGeometry(heart, { depth: 0.05, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 12 });
  red.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: red.getAttribute('position').count }, () => tone('#3fa45a').toArray()).flat(), 3));
  const mesh = part(red, 'cap');
  mesh.position.set(0, 1.5, 1.03);
  root.add(mesh);
  return root;
}

/** Straps snowshoes to the feet of a hunter: hoops of willow with a net between them. */
export function snowshoes(root: THREE.Object3D): void {
  const feet: THREE.Object3D[] = [];
  root.traverse((node) => {
    if (/_foot_[lr]$/.test(node.name)) feet.push(node);
  });
  root.updateMatrixWorld(true);
  const floor = root.getWorldPosition(new THREE.Vector3()).y;
  const willow = tone('#c08a4e');
  const string = tone('#f0dcae');
  for (const foot of feet) {
    const hoop = Array.from({ length: 15 }, (_, i): Vec => {
      const a = (i / 14) * Math.PI * 2 - Math.PI / 2;
      // Round in front, pointed at the back.
      return [0.36 * Math.cos(a) * (0.72 + 0.28 * Math.sin(a)), 0.05 + 0.1 * Math.max(0, Math.sin(a)) ** 3, 0.18 + 0.82 * Math.sin(a)];
    });
    const parts = [bough(hoop, () => 0.045, (_t, _a, p, out) => mottled(out, willow, p, 0.14, 2), { sides: 6, rows: 34, rough: 0 })];
    for (let i = 0; i < 6; i++) {
      const z = -0.42 + i * 0.24;
      const wide = 0.33 * Math.sqrt(Math.max(0.1, 1 - ((z - 0.24) / 0.86) ** 2));
      parts.push(board([0, 0.06, z], [wide * 2, 0.018, 0.03], string, { turn: i % 2 ? 0.24 : -0.24, bevel: 0.004 }));
    }
    for (const x of [-0.12, 0.12]) parts.push(board([x, 0.06, 0.2], [0.03, 0.018, 1.3], string, { bevel: 0.004 }));
    const shoe = part(join(parts), 'wood');
    shoe.position.y = floor - foot.getWorldPosition(new THREE.Vector3()).y - 0.02;
    foot.add(shoe);
  }
}

/** A few rocks under the snow, about `size` wide. */
export function rocks(seed: number, size = 4): THREE.Group {
  const random = new Random(`rocks${seed}`);
  const root = new THREE.Group();
  const stone: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const grey = tone('#8b90a4');
  for (let i = 0; i < 4; i++) {
    const r = size * (i === 0 ? 0.5 : random.range(0.18, 0.3));
    const a = i * 2.2 + random.range(-0.3, 0.3);
    const far = i === 0 ? 0 : size * 0.52;
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
    const tall = r * (i === 0 ? 1.25 : random.range(0.7, 1));
    const [wall, cap] = boulder(r, r * 0.86, tall, (_deep, p, out) => mottled(out, grey, p, 0.26, 0.9, i), (p, out) => mottled(out, grey, p, 0.2), { square: 3, seed: seed * 7 + i, bulge: 0.12, rough: 0.2, edge: 0.3, sides: 20 });
    stone.push(join([wall, cap]).translate(x, tall, z));
    snow.push(snowCover(r * 0.96, r * 0.82, seed + i, { thick: 0.36, square: 3 }).translate(x, tall + 0.02, z));
  }
  root.add(part(join(stone), 'rock'), part(join(snow), 'snow'));
  return root;
}

/** A stall with hot tea at the edge of the ice. About 5 wide and 3.6 tall. */
export function teaStall(): { root: THREE.Group; steam: Powder } {
  const random = new Random('tea');
  const root = new THREE.Group();
  const wood: THREE.BufferGeometry[] = [];
  for (const x of [-2.1, 2.1]) for (const z of [-0.8, 0.75]) wood.push(bough([[x, -0.3, z], [x, 1.6, z], [x, z > 0 ? 2.95 : 3.6, z]], () => 0.1, (_t, _a, p, out) => mottled(out, tone('#8a6446'), p, 0.2), { sides: 7, rows: 5 }));
  for (let i = 0; i < 4; i++) wood.push(board([0, 1.42, -0.36 + i * 0.32], [4.5, 0.12, 0.3], mottled(new THREE.Color(), tone('#b98a5c'), new THREE.Vector3(i, 0, 2), 0.14), { shift: i * 2.1 }));
  for (let i = 0; i < 9; i++) wood.push(board([-2 + i * 0.5, 0.72, 0.78], [0.46, 1.36, 0.08], mottled(new THREE.Color(), tone('#9a6d46'), new THREE.Vector3(i, 5, 0), 0.16), { shift: i * 1.3 }));
  root.add(part(join(wood), 'wood'));
  // The awning: stripes that sag a little.
  const roof: THREE.BufferGeometry[] = [];
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    const g = new THREE.PlaneGeometry(4.9 / stripes, 2.3, 2, 8).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const t = (p.getZ(k) + 1.15) / 2.3;
      p.setY(k, lerp(3.78, 3.02, t) - 0.12 * Math.sin(t * Math.PI) - (t > 0.98 ? 0.34 : 0));
      if (t > 0.98) p.setZ(k, p.getZ(k) - 0.2);
    }
    g.translate(-2.45 + (4.9 / stripes) * (i + 0.5), 0, 0.1);
    const color = tone(i % 2 ? '#fff3dc' : '#c8372e');
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, () => color.toArray()).flat(), 3));
    g.computeVertexNormals();
    roof.push(g);
  }
  root.add(part(join(roof), 'cloth'));
  root.add(part(join([cushion(2.42, 0.62, random, SNOW, { y: 3.4, z: -0.5, thick: 0.34, square: 4, lift: (_x, z) => -0.33 * z }), cushion(0.5, 0.3, random, SNOW, { x: -1.7, y: 1.46, z: 0.4, thick: 0.1 })]), 'snow'));
  // A fat kettle, mugs, a string of cookies.
  const kettle = [
    turned([0.7, 1.5, 0.1], [[0, 0.3], [0.05, 0.42], [0.3, 0.5], [0.6, 0.42], [0.76, 0.2], [0.8, 0.22], [0.84, 0.05], [0.94, 0.07], [0.98, 0.01]], (_i, _a, p, out) => mottled(out, tone('#d98a3a'), p, 0.08, 2), { sides: 18 }),
    bough([[1.12, 1.76, 0.1], [1.4, 1.92, 0.1], [1.52, 2.2, 0.1]], (t) => lerp(0.11, 0.06, t), (_t, _a, _p, out) => out.copy(tone('#d98a3a')), { sides: 8, rows: 7, rough: 0 }),
    bough([[0.36, 2.2, 0.1], [0.5, 2.66, 0.1], [0.9, 2.66, 0.1], [1.04, 2.2, 0.1]], () => 0.04, (_t, _a, _p, out) => out.copy(tone('#6a4a34')), { sides: 6, rows: 10, rough: 0 }),
  ];
  root.add(part(join(kettle), 'gold'));
  const mugs = [[-0.2, '#2f6fc4'], [-0.62, '#ffc21a'], [-1.05, '#e2432e']] as const;
  root.add(part(join(mugs.map(([x, color], i) => turned([x, 1.48, 0.32 - (i % 2) * 0.16], [[0, 0.02], [0.01, 0.13], [0.28, 0.15], [0.28, 0.12], [0.2, 0.11], [0.2, 0.01]], (k, _a, _p, out) => out.copy(tone(k > 3 ? '#7a3a1c' : color)), { sides: 12 }))), 'cap'));
  const steam = new Powder({ count: 16, box: [0.9, 1.5, 0.2], size: 0.34, mode: 'cloud', speed: 2.4, color: '#ffffff' });
  steam.mesh.position.set(0.5, 2.2, 0.2);
  steam.power = 0.55;
  root.add(steam.mesh);
  return { root, steam };
}
