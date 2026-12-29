import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Land, Solid } from '../../../round/land';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../../globals';
import { lantern } from '../houses';
import { group, type PieceMaker } from '../pieces';
import { board, bough, cushion, join, mottled, part, tone, turned, type Vec } from '../shapes';
import type { Beavers } from './brook-beavers';
import { BARK, cord, ends, lashing, MOSS, Timber, TIMBER } from './brook-kit';

/** What stands on a building site of beavers: boards, portals, cranes, banners, lanterns, lodges, piles of logs, and what they have gnawed. */

/** What a round lets its helpers do. */
export interface Place {
  land: Land;
  random: Random;
  start(zone: string): number;
  /** Place in the world at a real height, and on the ground of the country. */
  point(s: number, x: number, y: number): THREE.Vector3;
  height(s: number, x: number): number;
  /** Angle around Y for something that looks back along the way. */
  towards(s: number, turn?: number): number;
  still(root: THREE.Object3D, from: number, to: number, shade?: boolean): void;
  lamp(at: THREE.Vector3, radius: number, power?: number): void;
  put(model: string, s: number, x: number, scale: number | [number, number, number], o?: { y?: number; turn?: number; tilt?: number; lean?: number; small?: boolean; color?: string }): void;
  register(name: string, object: THREE.Object3D): void;
}

export interface Site extends Place {
  beavers: Beavers;
}

/** Puts something built there. `y`: real height, without it on the ground. */
export function stand(site: Place, what: THREE.Object3D, s: number, x: number, o: { y?: number; turn?: number; size?: number; reach?: number } = {}): THREE.Object3D {
  const y = o.y ?? site.height(s, x);
  what.position.copy(site.point(s, x, y));
  what.rotation.y = site.towards(s, o.turn ?? 0);
  if (o.size) what.scale.setScalar(o.size);
  site.still(what, s - (o.reach ?? 4), s + (o.reach ?? 4), true);
  return what;
}

// ------------------------------------------------------------------------------------- models to scatter

const LOG_TONES = ['#8a6744', '#7a5a3c', '#97734d'] as const;

/** Logs that lie about, and stumps that beavers have gnawed to a point. */
export function siteModels(site: Place): { logs: string[]; stumps: string[] } {
  const { random } = site;
  const logs = [0, 1, 2].map((i) => {
    const half = [2.3, 3.2, 1.5][i] as number;
    const r = [0.42, 0.5, 0.36][i] as number;
    const base = tone(LOG_TONES[i] as string);
    const at = (t: number, y = 0): Vec => [t * half, y, 0];
    const pads = [cushion(half * 0.34, r * 0.7, random, tone(MOSS), { x: random.range(-0.4, 0.4) * half, y: r * 0.94, thick: 0.1, lift: (_x, z) => -(z * z) / (r * 1.7) })];
    const twig = bough([at(0.4, r * 0.6), at(0.52, r * 1.6), at(0.7, r * 2.3)], (t) => 0.13 * (1 - 0.6 * t), (_t, _a, p, out) => mottled(out, base, p), { sides: 6, rows: 5 });
    const name = `brook log ${i}`;
    site.register(name, group(part(join([bough([at(-1), at(0, 0.1), at(1, 0.02)], (t) => r * (1 - 0.14 * t), (_t, _a, p, out) => mottled(out, base, p, 0.26, 0.9, i), { sides: 10, rows: 9, rough: 0.08, seed: i }), twig]), 'bark', 'still'), part(join(ends(at(-1), at(1, 0.02), r, r * 0.86)), 'wood'), part(join(pads), 'moss')));
    return name;
  });
  const stumps = [0, 1].map((i) => {
    const r = i ? 0.62 : 0.85;
    const tall = i ? 1.15 : 0.85;
    const bark = tone(BARK);
    const foot = turned([0, 0, 0], [[-0.4, r * 1.7], [0.05, r * 1.36], [0.35, r * 1.06], [tall, r]], (_k, a, p, out) => mottled(out, bark, p, 0.26, 1.1).multiplyScalar(0.92 + 0.08 * Math.sin(a * 7)), { sides: 14, wobble: 0.1, seed: i });
    // The marks of their teeth run around the point.
    const point = turned([0, 0, 0], [[tall, r * 1.0], [tall + 0.08, r * 0.96], [tall + 0.3, r * 0.7], [tall + 0.36, r * 0.72], [tall + 0.6, r * 0.42], [tall + 0.66, r * 0.44], [tall + 0.9, r * 0.12], [tall + 0.95, 0.001]], (k, a, p, out) => mottled(out, tone(k % 2 ? '#e2b878' : '#f2d49a'), p, 0.16, 2).multiplyScalar(0.9 + 0.1 * Math.sin(a * 11 + k)), { sides: 14, wobble: 0.12, seed: i + 5 });
    const chips: THREE.BufferGeometry[] = [];
    for (let n = 0; n < 9; n++) {
      const a = random.range(0, 6.28);
      const far = r * random.range(1.5, 2.6);
      chips.push(board([Math.cos(a) * far, 0.05, Math.sin(a) * far], [0.3, 0.07, 0.16], tone(random.pick(['#f0d6a0', '#e4bd80'])), { turn: random.range(0, 3), bevel: 0.02 }));
    }
    const name = `brook stump ${i}`;
    site.register(name, group(part(foot, 'bark', 'still'), part(join([point, ...chips]), 'wood')));
    return name;
  });
  return { logs, stumps };
}

// ------------------------------------------------------------------------------------- things that are built

/** Boards on the ground, as wide as a path. */
export function boardwalk(site: Place, from: number, to: number, half: number): void {
  const { land, random } = site;
  for (let start = from; start < to; start += 26) {
    const end = Math.min(to, start + 26);
    const origin = site.point(start, 0, land.ground(start));
    const timber = new Timber();
    for (let s = start; s < end; s += 0.86) {
      const p = site.point(s, random.range(-0.2, 0.2), land.ground(s) + 0.06).sub(origin);
      const rise = Math.atan2(land.ground(s + 0.5) - land.ground(s - 0.5), 1);
      timber.plank([p.x, p.y, p.z], [half * 2 + random.range(-0.5, 0.5), 0.2, 0.78], random.pick([TIMBER, '#a87c50', '#c09762', '#9c764e']), { turn: -land.path.heading(s) + random.range(-0.03, 0.03), tilt: rise });
    }
    const walk = timber.build();
    walk.position.copy(origin);
    site.still(walk, start, end);
  }
}

/** Two masts and a beam across the way, with a wheel for the rope. `high`: of the beam above the ground, `wide`: half of what is between the masts. */
export function gantry(site: Place, s: number, high: number, wide: number, rope = true): void {
  const ground = site.land.ground(s);
  const timber = new Timber();
  const ropes: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const foot = site.height(s, side * wide) - ground;
    timber.add([side * (wide + 0.5), foot - 0.5, 0], [side * wide, high + 0.9, 0], 0.4, { seed: side, color: '#7d5c3e' });
    for (const z of [-1, 1]) timber.add([side * (wide + 0.4), foot - 0.4, z * 2.6], [side * wide, high * 0.62, 0], 0.24, { seed: side + z * 3, color: '#80603f' });
    timber.add([side * wide, high - 2.6, 0], [side * (wide - 2.4), high - 0.1, 0], 0.22, { seed: side * 5, color: '#80603f' });
    ropes.push(lashing([side * wide, high, 0], 0.5, 4));
  }
  timber.add([-wide - 0.9, high, 0], [wide + 0.9, high, 0], 0.32, { seed: 3, color: '#8a6744', thin: 0.96, bend: 0.03 });
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'));
  if (rope) g.add(pulley(0.8, [0, high - 0.7, 0]));
  g.position.copy(site.point(s, 0, ground));
  g.rotation.y = site.towards(s);
  site.still(g, s - 3, s + 3, true);
}

/** Two portals with rails from one to the other: the crane runs along the way. */
export function railway(site: Place, from: number, to: number, high: number, wide: number): void {
  for (const s of [from, to]) gantry(site, s, high - 0.62, wide, false);
  const a = site.point(from - 1, 0, site.land.ground(from) + high);
  const rails = new Timber();
  for (const x of [-0.75, 0.75]) {
    const [p, q] = [site.point(from - 1, x, a.y).sub(a), site.point(to + 1, x, site.land.ground(to) + high).sub(a)];
    rails.add([p.x, p.y, p.z], [q.x, q.y, q.z], 0.24, { seed: x, color: '#9a7650', thin: 0.97, bend: 0.02 });
  }
  const g = rails.build();
  g.position.copy(a);
  site.still(g, from, to, true);
}

/** A grooved wheel that carries a rope. It stands along the way, or with `across` across it. */
function pulley(r: number, at: Vec, across = false): THREE.Mesh {
  const rim = turned([0, 0, 0], [[-0.2, 0.12], [-0.2, r], [-0.08, r * 0.86], [0.08, r * 0.86], [0.2, r], [0.2, 0.12]], (i, a, p, out) => mottled(out, tone(i % 5 ? '#a9764a' : '#7d5638'), p, 0.2, 2).multiplyScalar(0.9 + 0.1 * Math.sin(a * 8)), { sides: 20 });
  return part(rim.applyMatrix4((across ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) : new THREE.Matrix4().makeRotationX(Math.PI / 2)).setPosition(...at)), 'wood');
}

/** How high above its load the trolley of the crane runs. */
export const RAIL = 8.6;

/** The load of the crane: a bundle of boards on four ropes, and the trolley far above it. */
export const crane: PieceMaker = (solid: Solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const timber = new Timber();
  const count = 6;
  for (let j = 0; j < 2; j++) for (let i = 0; i < count; i++) timber.plank([-halfX + ((i + 0.5) * halfX * 2) / count, -0.14 - j * 0.32, random.range(-0.1, 0.1)], [(halfX * 2) / count - 0.05, 0.26, halfS * 2 + random.range(-0.1, 0.25)], random.pick(['#d9b272', '#cfa25e', '#e0bd80']), { shift: i + j });
  for (const z of [-1, 1]) timber.plank([0, -0.62, z * halfS * 0.6], [halfX * 2 + 0.3, 0.26, 0.32], '#6d4f35');
  const ropes: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    ropes.push(cord([x * (halfX + 0.05), -0.6, z * halfS * 0.6], [0, 4, 0], 0, 0.06));
    ropes.push(cord([x * (halfX + 0.05), 0.04, z * halfS * 0.6], [x * (halfX + 0.05), -0.7, z * halfS * 0.6], 0, 0.07));
  }
  ropes.push(cord([0, 4, 0], [0, RAIL - 0.3, 0], 0, 0.08), lashing([0, 4, 0], 0.13, 3));
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'));
  for (const x of [-0.75, 0.75]) for (const z of [-0.6, 0.6]) g.add(pulley(0.34, [x, RAIL + 0.55, z], true));
  g.add(part(join([board([0, RAIL + 0.55, 0], [1.7, 0.26, 1.7], tone('#7d5638')), board([0, RAIL, 0], [0.4, 1.1, 0.4], tone('#6d4f35'))]), 'wood'));
  return g;
};

// ------------------------------------------------------------------------------------------- writing

/** Paint on wood or cloth: letters that take the light of the place. */
export function writing(text: string, high: number, color = '#4a2a18'): THREE.Mesh {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  const font = "800 110px 'Baloo 2 Variable', 'Baloo 2', 'Trebuchet MS', sans-serif";
  c.font = font;
  canvas.width = Math.ceil(c.measureText(text).width) + 24;
  canvas.height = 144;
  c.font = font;
  c.textBaseline = 'middle';
  c.fillStyle = '#ffffff';
  c.fillText(text, 12, 76);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  const wide = (high * canvas.width) / canvas.height;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(wide, high, Math.max(1, Math.round(wide)), 1),
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), tMap: { value: texture }, uColor: { value: new THREE.Color(color) } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        varying vec2 vT; varying vec3 vW, vN;
        void main() { vT = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec2 vT; varying vec3 vW, vN; uniform sampler2D tMap; uniform vec3 uColor;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        void main() {
          // Right in front of the camera it would hide the way.
          float a = texture2D(tMap, vT).a * smoothstep(3.5, 7.0, distance(vW, cameraPosition));
          if (a < 0.02) discard;
          vec3 N = normalize(vN);
          gl_FragColor = vec4(atmosphere(uColor * (ambientLight(N) + uMoonColor * 0.4), vW, N), a);
        }`,
    }),
  );
  mesh.renderOrder = 5;
  mesh.userData.own = true;
  return mesh;
}

/** Two sticks with a board between them, and a word on it. */
export function sign(text: string, wide: number, high: number, color: string, ink = '#4a2a18'): THREE.Group {
  const timber = new Timber();
  for (const side of [-1, 1]) timber.add([side * wide, -0.3, 0], [side * wide * 1.02, high + 0.5, 0], 0.09, { seed: side, sides: 7 });
  const g = timber.build();
  g.add(part(board([0, high, 0], [wide * 2 - 0.1, 0.72, 0.08], tone(color), { bevel: 0.03 }), 'wood'));
  const words = writing(text, 0.56, ink);
  words.position.set(0, high, 0.06);
  g.add(words);
  return g;
}

/** A long piece of cloth between two posts, across the way. */
export function banner(site: Place, text: string, s: number, high: number, wide: number, color = '#d9c294'): void {
  const ground = site.land.ground(s);
  const timber = new Timber();
  const ropes: THREE.BufferGeometry[] = [];
  const tall = 1.7;
  const half = wide - 1.6;
  for (const side of [-1, 1]) {
    timber.add([side * wide, site.height(s, side * wide) - ground - 0.4, 0], [side * wide, high + tall + 0.5, 0], 0.26, { seed: side, color: '#7d5c3e' });
    for (const y of [high, high + tall]) ropes.push(cord([side * wide, y, 0], [side * half, y - 0.12, 0], 0.05, 0.05));
    ropes.push(lashing([side * wide, high, 0], 0.32, 3), lashing([side * wide, high + tall, 0], 0.32, 3));
  }
  const sag = (x: number): number => -0.34 * (1 - (x / half) ** 2);
  const cloth = new THREE.PlaneGeometry(half * 2, tall, 24, 3);
  const at = cloth.getAttribute('position');
  const paint = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    at.setXYZ(i, x, at.getY(i) + sag(x) + high + tall / 2, 0.12 * Math.sin(x * 1.1) + 0.05 * Math.sin(x * 2.7));
    tone(Math.abs(at.getY(i) - sag(x) - high - tall / 2) > tall * 0.4 ? '#c8402c' : color).toArray(paint, i * 3);
  }
  cloth.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  cloth.computeVertexNormals();
  const back = cloth.clone().scale(1, 1, 1);
  back.setIndex([...(cloth.getIndex() as THREE.BufferAttribute).array].reverse());
  const g = timber.build();
  g.add(part(join([...ropes]), 'cloth'), part(join([cloth, back]), 'skin', 'matt'));
  const words = writing(text, 1.25);
  const wp = words.geometry.getAttribute('position');
  for (let i = 0; i < wp.count; i++) wp.setXYZ(i, wp.getX(i), wp.getY(i) + sag(wp.getX(i)) + high + tall / 2, 0.12 * Math.sin(wp.getX(i) * 1.1) + 0.05 * Math.sin(wp.getX(i) * 2.7) + 0.04);
  g.add(words);
  g.position.copy(site.point(s, 0, ground));
  g.rotation.y = site.towards(s);
  site.still(g, s - 2, s + 2);
}

/** A post with a lantern. */
export function lamppost(site: Place, s: number, x: number, o: { y?: number; tall?: number } = {}): void {
  const { tall = 2.6 } = o;
  const y = o.y ?? site.height(s, x);
  const timber = new Timber();
  timber.add([0, -0.4, 0], [0, tall, 0], 0.16, { seed: s, color: '#75563b' });
  timber.add([0, tall - 0.3, 0], [-Math.sign(x || 1) * 0.7, tall, 0], 0.1, { seed: s + 1, color: '#75563b' });
  const g = timber.build();
  const light = lantern({ size: 1.25 });
  light.position.set(-Math.sign(x || 1) * 0.66, tall - 0.55, 0);
  g.add(light);
  stand(site, g, s, x, { y, reach: 2 });
  site.lamp(site.point(s, x - Math.sign(x || 1) * 0.66, y + tall - 0.6), 7);
}

/** Small flags on a line from one place to another. */
export function flags(site: Place, from: readonly [s: number, x: number, y: number], to: readonly [s: number, x: number, y: number], sag = 1): void {
  const a = site.point(...from);
  const b = site.point(...to).sub(a);
  const line: THREE.BufferGeometry[] = [cord([0, 0, 0], [b.x, b.y, b.z], sag, 0.045)];
  const count = Math.max(4, Math.round(b.length() / 1.15));
  const along = new THREE.Vector3(b.x, 0, b.z).normalize();
  const cloth: THREE.BufferGeometry[] = [];
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = new THREE.Vector3(b.x * t, b.y * t - 4 * sag * t * (1 - t) * 0.5 - 0.03, b.z * t);
    const color = tone(['#e85a4a', '#ffc21a', '#3f8fe0', '#6fbf5a', '#fff4d8'][i % 5] as string);
    const flag = new THREE.BufferGeometry();
    const corner = (u: number, v: number): number[] => [p.x + along.x * u, p.y + v, p.z + along.z * u];
    flag.setAttribute('position', new THREE.Float32BufferAttribute([...corner(-0.34, 0), ...corner(0.34, 0), ...corner(0.02 * Math.sin(i), -0.74)], 3));
    flag.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0].flatMap(() => [-along.z, 0.2, along.x]), 3));
    flag.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    flag.setAttribute('color', new THREE.Float32BufferAttribute([0, 1, 2].flatMap(() => color.toArray()), 3));
    flag.setIndex([0, 2, 1, 0, 1, 2]);
    cloth.push(flag);
  }
  const g = group(part(join(line), 'cloth', 'still'), part(join(cloth), 'cloth'));
  g.position.copy(a);
  site.still(g, Math.min(from[0], to[0]), Math.max(from[0], to[0]));
}

/** A small lodge of branches with a round door. The origin is on the ground, and it looks towards +Z. */
export function den(random: Random): THREE.Group {
  const timber = new Timber();
  const [r, high] = [2.5, 2.7];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + random.range(-0.05, 0.05);
    // The door stays free.
    const front = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)));
    if (front < 0.42) continue;
    const lean = random.range(-0.3, 0.3);
    timber.add([Math.cos(a) * r, -0.3, Math.sin(a) * r], [Math.cos(a + lean) * 0.35, high + random.range(-0.2, 0.5), Math.sin(a + lean) * 0.35], random.range(0.17, 0.27), { seed: i, sides: 6, rows: 5, color: random.pick(LOG_TONES), thin: 0.6, bend: 0.3 });
  }
  const ring: Vec[] = Array.from({ length: 13 }, (_, i) => {
    const a = -0.25 + (i / 12) * (Math.PI + 0.5);
    return [Math.cos(a) * 1.06, 0.62 + Math.sin(a) * 1.02, r * 0.93];
  });
  timber.wood();
  const g = timber.build();
  const core = turned([0, 0, 0], [[-0.3, r * 0.92], [0.7, r * 0.8], [1.6, r * 0.5], [2.4, r * 0.16], [2.5, 0.001]], (_i, _a, p, out) => mottled(out, tone('#4a3828'), p, 0.3, 1), { sides: 18, wobble: 0.1 });
  g.add(part(core, 'rock'), part(bough(ring, () => 0.17, (_t, _a, p, out) => mottled(out, tone('#94704a'), p, 0.24, 2), { sides: 7, rows: 26, rough: 0.1 }), 'bark', 'still'));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.98, 24), new THREE.MeshBasicMaterial({ color: '#150d08' }));
  hole.position.set(0, 0.62, r * 0.9);
  g.add(hole);
  const pads = [0.5, 1.9, 3.2, 4.4].map((a) => cushion(0.95, 0.6, random, tone(MOSS), { thick: 0.12 }).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.75 * Math.sin(a), 0, -0.75 * Math.cos(a))).setPosition(Math.cos(a) * 1.15, 1.72, Math.sin(a) * 1.15)));
  g.add(part(join(pads), 'moss'));
  return g;
}

/** Logs on top of each other between posts, along X. */
export function pile(random: Random, rows: number): THREE.Group {
  const timber = new Timber();
  const r = 0.48;
  for (let j = 0; j < rows; j++) for (let i = 0; i < rows + 2 - j; i++) {
    const z = (i - (rows + 1 - j) / 2) * r * 2.02;
    timber.add([-3.4 + random.range(-0.3, 0.3), r + j * r * 1.76, z], [3.4 + random.range(-0.3, 0.3), r + j * r * 1.76, z], r * random.range(0.9, 1.04), { seed: i * 3 + j, sides: 9, rows: 5, color: random.pick(LOG_TONES), bend: 0.04 });
  }
  for (const x of [-2, 2]) for (const z of [-1, 1]) timber.add([x, -0.4, z * (rows + 2) * r * 1.02], [x, 1.7, z * (rows + 2) * r * 1.06], 0.17, { seed: x + z, sides: 7, color: '#6f5038' });
  return timber.build();
}
