import * as THREE from 'three';

import type { Danger } from '../../../round/dangers';
import { Random } from '../../../core/rng';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../../globals';
import { Powder } from '../powder';
import { board, bough, boulder, cushion, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import type { DangerMaker, SwitchMaker } from '../things';
import { cask, compact, cord, grain, pole, SNOW, TAU } from './camp-gear';
import { fire } from './lodge-kit';
import { bare } from './placed';

/** What flies, rolls, shines and burns in the camp. */

const IRON = tone('#5a5f74');
const DARK = tone('#94683f');
const PALE = tone('#dcb27c');

/** A dumpling as big as she is. Steam comes from it. */
const dumpling: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const seed = random.range(0, 40);
  const outline = Array.from({ length: 13 }, (_, i): [number, number] => {
    const a = lerp(-Math.PI / 2 + 0.03, Math.PI / 2 - 0.03, i / 12);
    return [Math.sin(a) * r * 0.94, Math.cos(a) * r];
  });
  const dough = tone('#f8e6b4');
  const ball = bare(() => part(turned([0, 0, 0], outline, (_i, _a, p, out) => {
    mottled(out, dough, p, 0.1, 2.4, seed);
    // Bits of bread, and a little gravy.
    if (Math.sin(p.x * 9 + seed) * Math.sin(p.y * 11) * Math.sin(p.z * 10 + seed) > 0.46) out.copy(tone('#d8a45c'));
    if (p.y > r * (0.7 + 0.16 * Math.sin(Math.atan2(p.z, p.x) * 5 + seed))) out.copy(tone('#a85a26'));
  }, { sides: 28, wobble: 0.08, seed }), 'cap'));
  const steam = new Powder({ count: 12, box: [r * 0.6, r * 2.4, r * 0.6], size: r * 0.55, mode: 'cloud', speed: 9, color: '#e8e4ee' });
  steam.power = 0.5;
  root.add(ball, steam.mesh);
  return {
    root,
    update(_power, turn, now) {
      ball.rotation.set(turn * 0.7, 0, turn * 0.22);
      const wobble = 0.07 * Math.sin(now * 17 + seed);
      ball.scale.set(1 + wobble, 1 - wobble, 1 + wobble);
    },
  };
};

/** The bright spot of a searchlight on the snow. */
const searchlight: DangerMaker = (d) => {
  const [deep, wide] = d.size;
  const root = new THREE.Group();
  const g = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(wide * 1.16, 1, deep * 1.16);
  const material = new THREE.ShaderMaterial({
    name: 'film',
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW; void main() { vP = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        float r = length(vP);
        float lamp = smoothstep(1.0, 0.74, r), ring = smoothstep(0.16, 0.0, abs(r - 0.8));
        float grain = 0.86 + 0.28 * texture2D(uNoise, vW.xz * 0.11).r;
        vec3 c = mix(vec3(1.55, 1.16, 0.5), vec3(1.75, 1.4, 0.76), r * r) * grain + vec3(0.8, 0.45, 0.1) * ring;
        float a = lamp * (0.56 + 0.16 * ring) * (0.95 + 0.05 * sin(uTime * 23.0));
        gl_FragColor = vec4(atmosphere(c, vW, vec3(0.0, 1.0, 0.0)) * a, a);
      }`,
  });
  const spot = new THREE.Mesh(g, material);
  spot.position.y = -0.6;
  spot.renderOrder = 7;
  spot.userData.own = true;
  root.add(spot);
  return { root };
};

/** A barrel: it stands in the way, or it rolls. */
const barrel: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const [wood, iron] = cask([0, -r, 0], r * 0.92, r * 2, random.range(0, 30));
  const inner = new THREE.Group();
  inner.add(part(wood, 'wood'), part(iron, 'metal'));
  const root = new THREE.Group();
  if (!d.run) {
    inner.add(part(cushion(r * 0.7, r * 0.7, random, SNOW, { y: r - 0.1, thick: 0.16 }), 'snow'));
    root.add(compact(inner), part(cushion(r * 1.2, r * 1.1, random, SNOW, { y: -r - 0.04, thick: 0.18 }), 'snow'));
    return { root };
  }
  // It lies on its side.
  inner.rotation.z = Math.PI / 2;
  const rolling = new THREE.Group();
  rolling.add(compact(inner));
  root.add(rolling);
  const spray = new Powder({ count: 12, box: [r * 0.8, 0.6, r * 0.6], size: 0.42, mode: 'cloud', speed: 12 });
  spray.mesh.position.set(0, -r, -r * 0.6);
  spray.power = 0.6;
  root.add(spray.mesh);
  return { root, update: (_power, turn) => void (rolling.rotation.x = turn / r) };
};

/** A low fence of rough poles. */
const lowfence: DangerMaker = (d: Danger, { random }) => {
  const [, wide, high] = d.size;
  const wood: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  const count = Math.round(wide / 1.25);
  for (let i = 0; i <= count; i++) {
    const x = lerp(-wide, wide, i / count);
    wood.push(pole([x, -high, 0], high * 2 + 0.16, 0.14, random.range(-0.1, 0.1), DARK));
    caps.push(cushion(0.2, 0.2, random, SNOW, { x, y: high + 0.14, thick: 0.14 }));
  }
  for (const y of [-high * 0.1, high * 0.72]) wood.push(bough(Array.from({ length: 9 }, (_, i): Vec => [lerp(-wide - 0.4, wide + 0.4, i / 8), y + random.range(-0.07, 0.07), 0.14]), () => 0.1, grain(PALE), { sides: 7, rows: 30, rough: 0.09 }));
  const root = new THREE.Group();
  root.add(part(join(wood), 'wood'), part(join(caps), 'snow'));
  return { root: compact(root) };
};

export const CAMP_DANGERS: Readonly<Record<string, DangerMaker>> = { dumpling, searchlight, barrel, lowfence };

// ------------------------------------------------------------------------------------------ the pen

/** The gate of the pen in which a cow is waiting. Its lock is as big as the fear that the hunters have of her. */
const pen: SwitchMaker = (each, { random }) => {
  const root = new THREE.Group();
  const y = -each.y;
  const half = 3.1;
  const fixed: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    fixed.push(pole([side * (half + 0.3), y, 0], 3, 0.26));
    for (let i = 0; i < 4; i++) fixed.push(pole([side * (half + 2.4 + i * 2.2), y, -0.1], 2, 0.17, random.range(-0.1, 0.1)));
    for (const high of [0.6, 1.25, 1.85]) fixed.push(bough([[side * (half + 0.3), y + high, 0.12], [side * (half + 4.6), y + high + 0.06, 0.12], [side * (half + 9.2), y + high - 0.04, 0.12]], () => 0.12, grain(PALE), { sides: 7, rows: 16, rough: 0.08, seed: high }));
  }
  const fence = new THREE.Group();
  fence.add(part(join(fixed), 'wood'));
  root.add(compact(fence));
  const wings = [-1, 1].map((side) => {
    const hinge = new THREE.Group();
    hinge.position.set(side * half, y, 0);
    const parts: THREE.BufferGeometry[] = [];
    for (const high of [0.45, 1.1, 1.75, 2.35]) parts.push(board([(-side * half) / 2, high, 0], [half - 0.1, 0.34, 0.12], tone('#b48450').multiplyScalar(random.range(0.86, 1.1)), { bevel: 0.03, shift: high * 3 }));
    for (const x of [0.2, half - 0.2]) parts.push(board([-side * x, 1.4, -0.08], [0.24, 2.5, 0.12], DARK, { bevel: 0.03 }));
    parts.push(board([(-side * half) / 2, 1.4, -0.1], [Math.hypot(half, 1.8) - 0.3, 0.22, 0.1], DARK, { roll: side * 0.55, bevel: 0.03 }));
    hinge.add(part(join(parts), 'wood'));
    root.add(hinge);
    return hinge;
  });
  const lock = new THREE.Group();
  lock.add(part(join([board([0, -0.16, 0], [0.86, 0.8, 0.34], tone('#e0a83c'), { bevel: 0.1 }), bough(Array.from({ length: 9 }, (_, i): Vec => [Math.cos((i / 8) * Math.PI) * 0.28, 0.2 + Math.sin((i / 8) * Math.PI) * 0.42, 0]), () => 0.075, (_t, _a, _p, out) => out.copy(IRON), { sides: 8, rows: 18, rough: 0 })]), 'gold'));
  lock.add(part(join([turned([0, -0.1, 0.19], [[-0.03, 0.02], [0, 0.11], [0.03, 0.02]], (_i, _a, _p, out) => out.copy(tone('#3a2a20')), { sides: 10 }), board([0, -0.26, 0.18], [0.08, 0.24, 0.05], tone('#3a2a20'), { bevel: 0.01 })]), 'skin'));
  lock.position.set(0, 0, 0.26);
  root.add(lock);
  return {
    root,
    update(since, now) {
      const rung = since >= 0;
      const swing = rung ? 1.9 * (1 - Math.exp(-since * 4) * Math.cos(since * 6)) : 0.03 * Math.max(0, Math.sin(now * 1.1)) ** 8 * Math.sin(now * 24);
      wings.forEach((hinge, i) => (hinge.rotation.y = (i ? 1 : -1) * swing));
      const fallen = rung ? Math.min(1.5, 6 * since * since) : 0;
      lock.position.y = -fallen;
      lock.rotation.z = rung ? since * 3 * Math.max(0, 1 - since) : 0.1 * Math.sin(now * 2);
      lock.visible = since < 3;
    },
  };
};

export const CAMP_SWITCHES: Readonly<Record<string, SwitchMaker>> = { pen };

// ------------------------------------------------------------------------------------- light and fire

/** A fire between stones; with a kettle if the hunters are going to eat. About 2 wide. */
export function campfire(seed: number, o: { kettle?: boolean; size?: number } = {}): { root: THREE.Group; flame: THREE.Mesh } {
  const { kettle = false, size = 1 } = o;
  const random = new Random(`fire${seed}`);
  const root = new THREE.Group();
  const stones = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * TAU;
    const r = random.range(0.3, 0.46) * size;
    const [wall, cap] = boulder(r, r * 0.85, r * 1.1, (_deep, p, out) => mottled(out, tone('#7d7888'), p, 0.24, 2, i), (p, out) => mottled(out, tone('#8a8494'), p, 0.2, 2, i), { square: 2.6, seed: seed + i, bulge: 0.05, rough: 0.08, edge: 0.1, sides: 11 });
    return join([wall, cap]).translate(Math.cos(a) * 1.35 * size, r * 0.9, Math.sin(a) * 1.35 * size);
  });
  const logs = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU + 0.3;
    return bough([[Math.cos(a) * 1.05 * size, 0.12, Math.sin(a) * 1.05 * size], [Math.cos(a) * 0.5 * size, 0.42 * size, Math.sin(a) * 0.5 * size], [0, 0.8 * size, 0]], () => 0.15 * size, (t, _a, p, out) => mottled(out, tone(t > 0.55 ? '#2a1c1c' : '#7a5236'), p, 0.24), { sides: 7, rows: 6, rough: 0.09, seed: i });
  });
  const still = new THREE.Group();
  still.add(part(join(stones), 'rock'), part(join(logs), 'bark', 'still'));
  if (kettle) {
    const high = 4.2 * size;
    const legs = [0, 1, 2].map((i) => {
      const a = (i / 3) * TAU + Math.PI / 2 + 0.5;
      return bough([[Math.cos(a) * 2.1 * size, -0.2, Math.sin(a) * 2.1 * size], [Math.cos(a) * 0.95 * size, high * 0.55, Math.sin(a) * 0.95 * size], [Math.cos(a) * -0.16, high + 0.35, Math.sin(a) * -0.16]], () => 0.13, grain(DARK), { sides: 8, rows: 9, rough: 0.07, seed: i });
    });
    still.add(part(join(legs), 'bark', 'still'), part(cord([[0, high, 0], [0, high * 0.62, 0]], 0.05, '#8a8aa0'), 'metal'));
    still.add(part(join([turned([0, 1.55 * size, 0], [[0, 0.24], [0.16, 0.72], [0.55, 0.95], [0.95, 0.86], [1.02, 0.96], [1.08, 0.94], [1.04, 0.8], [0.86, 0.78], [0.84, 0.02]].map(([y, r]) => [(y as number) * size, (r as number) * size] as const), (i, _a, p, out) => mottled(out, i > 6 ? tone('#a8481e') : IRON, p, 0.12, 2), { sides: 24 })]), 'metal'));
  }
  root.add(compact(still));
  const flame = fire(2.3 * size, 2.5 * size);
  flame.position.y = 0.2;
  root.add(flame);
  return { root, flame };
}

/** The crane that lifts everything out of the pit again. Its arm reaches `reach` along -Z, `high` above the ground. */
export function crane(high: number, reach: number): THREE.Group {
  const g = new THREE.Group();
  const wood: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]] as const) wood.push(bough([[x * 1.5, -0.4, z * 1.5], [x, high * 0.5, z], [x * 0.5, high, z * 0.5]], () => 0.24, grain(DARK), { sides: 8, rows: 16, rough: 0.07, seed: x + z }));
  for (let i = 0; i < 5; i++) {
    const [a, b] = [high * (i / 5) + 0.5, high * ((i + 1) / 5)];
    const [wa, wb] = [lerp(1.6, 0.55, a / high), lerp(1.6, 0.55, b / high)];
    wood.push(bough([[-wa, a, -wa], [wb, b, -wb]], () => 0.12, grain(PALE), { sides: 6, rows: 3 }), bough([[wa, a, wa], [-wb, b, wb]], () => 0.12, grain(PALE), { sides: 6, rows: 3 }), bough([[-wa, a, wa], [-wb, b, -wb]], () => 0.12, grain(PALE), { sides: 6, rows: 3 }), bough([[wa, a, -wa], [wb, b, wb]], () => 0.12, grain(PALE), { sides: 6, rows: 3 }));
  }
  wood.push(bough([[0, high - 0.4, 6], [0, high + 0.3, 0], [0, high + 0.5, -reach]], () => 0.34, grain(DARK), { sides: 9, rows: 20, rough: 0.06 }), bough([[0, high + 3.4, 0], [0, high, 0]], () => 0.2, grain(DARK), { sides: 8, rows: 4 }));
  g.add(part(join(wood), 'wood'));
  g.add(part(join([cord([[0, high + 3.4, 0], [0, high + 2, -reach * 0.5], [0, high + 0.6, -reach]], 0.07), cord([[0, high + 3.4, 0], [0, high - 0.2, 6]], 0.07)]), 'cloth'));
  // A sack full of stones holds the balance.
  g.add(part(turned([0, high - 3.4, 6], [[-1.4, 0.3], [-1.1, 1.2], [0, 1.4], [1, 0.9], [1.6, 0.2], [2.8, 0.07]], (_i, _a, p, out) => mottled(out, tone('#a88a58'), p, 0.2, 1), { sides: 16, wobble: 0.2 }), 'cloth'));
  return compact(g);
}

/** The lodge of Nimrod as one sees it from far away: gables, a tower, two chimneys, and light in all windows. It looks along +Z. */
export function distantLodge(): THREE.Group {
  const plaster = tone('#b89a86');
  const beam = tone('#4a3230');
  const walls: THREE.BufferGeometry[] = [];
  const wood: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const windows: THREE.BufferGeometry[] = [];
  /** A house whose gable looks at us, with its roof. */
  const house = (x: number, z: number, w: number, deep: number, tall: number, rise: number): void => {
    walls.push(board([x, tall / 2, z], [w, tall, deep], plaster));
    walls.push(skin(2, 2, (i, k, out) => out.set(x + (i ? (k - 1) * w * 0.5 : 0), i ? tall - 0.1 : tall + rise, z + deep / 2 + 0.05), (_i, _k, _p, out) => out.copy(plaster), true));
    const lean = Math.atan2(rise, w / 2);
    const long = Math.hypot(rise, w / 2) + 1.6;
    for (const side of [-1, 1]) {
      const at: Vec = [x + side * (w / 4 + 0.5), tall + rise / 2 - 0.4, z];
      wood.push(board(at, [long, 0.5, deep + 2], beam, { roll: -side * lean, bevel: 0.05 }));
      snow.push(board([at[0] + side * 0.2, at[1] + 0.6, at[2]], [long, 0.8, deep + 2.2], SNOW, { roll: -side * lean, bevel: 0.3 }));
      wood.push(board([x + side * (w / 2 - 0.3), tall / 2, z + deep / 2 + 0.1], [0.6, tall, 0.3], beam));
    }
    for (const y of [0.3, tall * 0.52, tall]) wood.push(board([x, y, z + deep / 2 + 0.1], [w, 0.5, 0.3], beam));
    const n = Math.max(2, Math.round(w / 4.4));
    for (let i = 0; i < n; i++) for (const y of [tall * 0.27, tall * 0.76]) windows.push(board([x + ((i + 0.5) / n - 0.5) * w * 0.9, y, z + deep / 2 + 0.2], [1.5, 2.3, 0.2], tone('#ffb850'), { bevel: 0.02 }));
    windows.push(board([x, tall + rise * 0.36, z + deep / 2 + 0.2], [1.4, 1.9, 0.2], tone('#ffb850'), { bevel: 0.02 }));
  };
  house(-3, 0, 13, 20, 11, 8.4);
  house(11, -3, 15, 14, 8.6, 7);
  house(-14.5, -4, 9, 12, 7.4, 5.6);
  // The tower with its pointed hat, from which one can see the whole valley.
  walls.push(turned([5.4, 0, 6], [[0, 3.6], [20, 3.4]], (_i, _a, _p, out) => out.copy(plaster), { sides: 12 }));
  wood.push(turned([5.4, 20, 6], [[-0.4, 3.5], [0, 4.4], [0.4, 4.3]], (_i, _a, _p, out) => out.copy(beam), { sides: 12 }));
  snow.push(turned([5.4, 20.2, 6], [[0, 4.5], [0.7, 4.2], [4.6, 2], [9.4, 0.05]], (_i, _a, _p, out) => out.copy(SNOW), { sides: 12 }));
  for (const [x, y] of [[4.4, 6], [6.6, 11], [4.2, 16], [6.8, 16.4]] as const) windows.push(board([x, y, 9.6], [1.1, 2, 0.4], tone('#ffb850'), { turn: (x - 5.4) * 0.28, bevel: 0.02 }));
  for (const [x, z, y] of [[-6.6, -4, 21], [14.4, -4, 17.6]] as const) {
    walls.push(board([x, y / 2 + 2, z], [2.2, y, 2.2], tone('#8a5a4c')));
    snow.push(board([x, y + 4 - 1.7, z], [2.8, 0.7, 2.8], SNOW, { bevel: 0.2 }));
  }
  const g = new THREE.Group();
  g.add(part(join(walls), 'plaster'), part(join(wood), 'wood'), part(join(snow), 'snow'), part(join(windows), 'window'));
  return g;
}
