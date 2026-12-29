import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import { bough, clamp, cushion, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import type { CoverMaker, DangerMaker, DoorMaker, SwitchMaker } from '../things';
import { cord, lashing } from './brook-kit';
import { cone, tufts } from './crowns-nature';
import { barkAt, type Needle } from './crowns-pines';

/** What pecks and falls in the crowns, what hides her from the owl, the handle of the cable car, and the way into the winter store. */

const { damp } = THREE.MathUtils;

/** The head of a woodpecker: it looks out of its hole towards the one who climbs. */
function pecker(): { head: THREE.Group; crest: THREE.Object3D } {
  const head = new THREE.Group();
  const [black, white, red] = [tone('#2c2834'), tone('#fff6ea'), tone('#e8402c')];
  // Along Z: its neck, its cheeks, its forehead.
  const skull = skin(11, 18, (i, k, out) => {
    const t = i / 10;
    const a = (k / 18) * Math.PI * 2;
    const r = i === 10 ? 0.02 : lerp(0.44, 0.52, Math.min(1, t * 2)) * Math.sqrt(clamp(1 - Math.max(0, t - 0.45) ** 2 / 0.31, 0.02, 1));
    out.set(Math.cos(a) * r, Math.sin(a) * r * 1.05, lerp(-1.1, 0.62, t));
  }, (i, k, _p, out) => {
    const a = (k / 18) * Math.PI * 2;
    const up = Math.sin(a);
    const t = i / 10;
    out.copy(up > 0.62 || t < 0.3 ? black : up > 0.1 && t > 0.8 ? black : white);
    if (up < -0.55 && t < 0.62) out.copy(white);
    if (up < 0.25 && up > -0.25 && t < 0.62) out.copy(black);
  });
  const beak = [
    bough([[0, 0.05, 0.5], [0, 0.03, 1], [0, 0, 1.62]], (t) => 0.17 * (1 - 0.88 * t), (t, _a, _p, out) => out.copy(tone('#6a6470')).lerp(tone('#3a3642'), t), { sides: 9, rows: 8, rough: 0 }),
    bough([[0, -0.08, 0.48], [0, -0.09, 0.9], [0, -0.04, 1.42]], (t) => 0.13 * (1 - 0.86 * t), (_t, _a, _p, out) => out.copy(tone('#575260')), { sides: 9, rows: 8, rough: 0 }),
  ];
  const eyes: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) {
    const ball = (r: number, z: number, dx: number, color: string): THREE.BufferGeometry => turned([x * dx, 0.17, z], [[-r, 0.001], [-r * 0.7, r * 0.7], [0, r], [r * 0.7, r * 0.7], [r, 0.001]], (_i, _a, _p, out) => out.copy(tone(color)), { sides: 12 });
    eyes.push(ball(0.17, 0.3, 0.37, '#ffffff'), ball(0.105, 0.37, 0.44, '#1a1420'), ball(0.035, 0.44, 0.49, '#ffffff'));
  }
  const crest = part(join([0, 1, 2, 3].map((i) => bough([[0, 0.42, 0.24 - i * 0.24], [0, 0.72 + i * 0.05, 0.02 - i * 0.28], [0, 0.8 + i * 0.07, -0.34 - i * 0.24]], (t) => 0.15 * (1 - 0.85 * t), (_t, _a, _p, out) => out.copy(red), { sides: 6, rows: 6, rough: 0 }))), 'cloth');
  head.add(part(skull, 'cloth'), part(join(beak), 'skin'), part(join(eyes), 'skin'), crest);
  return { head, crest };
}

/** A hole in the tower. First it knocks, then the beak comes out. */
const beak: DangerMaker = (_d, { random }) => {
  const root = new THREE.Group();
  // The wall of the tower is a little behind the middle of the danger.
  const wall = -0.5;
  const ring: Vec[] = Array.from({ length: 19 }, (_, j) => {
    const a = (j / 18) * Math.PI * 2;
    return [Math.cos(a) * 0.86, Math.sin(a) * 0.92, wall + 0.06];
  });
  root.add(
    part(disc([0, 0, wall + 0.05], [0, 0, 1], 0.88, tone('#2a1a18'), tone('#120a0c'), 20), 'skin'),
    part(join([bough(ring, () => 0.17, (_t, _a, p, out) => mottled(out, tone('#dcb488'), p, 0.24, 3), { sides: 7, rows: 40, rough: 0.12 }), bough([[-0.5, -1.12, wall + 0.1], [0, -1.02, wall + 0.62], [0.5, -1.12, wall + 0.1]], () => 0.09, (_t, _a, p, out) => mottled(out, tone('#a8805c'), p, 0.2, 3), { sides: 6, rows: 10 })]), 'bark', 'still'),
  );
  const { head, crest } = pecker();
  root.add(head);
  const chips = Array.from({ length: 6 }, () => part(cushion(0.07, 0.12, random, tone('#f0cf9a'), { thick: 0.04 }), 'wood'));
  root.add(...chips);
  let out = 0;
  let fall = 9;
  return {
    root,
    update: (power, _turn, now, dt) => {
      const goal = power === 2 ? 1 : power > 0 ? 0.42 + 0.06 * Math.sin(now * 40) : 0;
      out = damp(out, goal, power === 2 ? 22 : 9, dt);
      const knock = power > 0 ? Math.max(0, Math.sin(now * 21)) : 0;
      head.visible = out > 0.03;
      head.position.set(0, 0.02, wall - 1.15 + out * 1.5 + knock * 0.24);
      head.rotation.set(0.12 * knock - 0.08, 0.1 * Math.sin(now * 2.3), 0.05 * Math.sin(now * 3.1));
      crest.scale.y = 1 + 0.25 * knock;
      // Splinters fly while it works.
      if (power > 0) fall = 0;
      else fall += dt;
      chips.forEach((chip, i) => {
        const t = (now * 1.3 + i / 6) % 1;
        chip.visible = fall < 0.7;
        chip.position.set(Math.sin(i * 2.4) * (0.4 + t), 0.4 - 2.6 * t * t + 0.5 * t, wall + 0.6 + t * (0.7 + (i % 3) * 0.3));
        chip.rotation.set(now * 9 + i, now * 7, 0);
      });
    },
  };
};

/** A cone as large as she is. It falls when she comes, and then it lies there. */
const fallingCone: DangerMaker = (d, { random }) => {
  const root = new THREE.Group();
  const r = d.size[0];
  const scales: THREE.BufferGeometry[] = [];
  const [light, dark] = [tone('#c89058'), tone('#7a4a2c')];
  for (let row = 0; row < 7; row++) {
    const t = row / 6;
    const y = lerp(-r * 0.95, r * 1.05, t);
    const wide = r * (0.95 * Math.sin(Math.PI * lerp(0.24, 0.93, t)) + 0.05);
    const n = Math.max(4, Math.round(9 - Math.abs(row - 2)));
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      scales.push(bough([[c * wide * 0.35, y - 0.05, s * wide * 0.35], [c * wide * 0.82, y + r * 0.05, s * wide * 0.82], [c * wide * 1.12, y + r * 0.24, s * wide * 1.12]], (u) => r * lerp(0.1, 0.23, u) * (u > 0.93 ? 0.7 : 1), (u, _b, p, out) => mottled(out, dark, p, 0.2, 4).lerp(light, u * u), { sides: 6, rows: 5, rough: 0.04, flat: 0.55 }));
    }
  }
  const core = turned([0, 0, 0], [[-r, 0.02], [-r * 0.7, r * 0.5], [0, r * 0.62], [r * 0.8, r * 0.3], [r * 1.1, 0.02]], (_i, _a, _p, out) => out.copy(dark), { sides: 10 });
  const body = part(join([...scales, core]), 'bark', 'still');
  root.add(body);
  const turn = random.range(0, 6.28);
  body.rotation.set(0.3, turn, 1.35);
  return { root, update: (power, _t, now) => void (power > 0 && body.rotation.set(now * 6, turn, now * 4)) };
};

export const PERILS: Readonly<Record<string, DangerMaker>> = { beak, cone: fallingCone };

const SHADE: Needle = { foot: '#26361a', tip: '#8f9238' };

/** Bark of a bough that goes over her like an arch. */
const arch = (points: Vec[], thick: number, seed: number): THREE.BufferGeometry => bough(points, (t) => thick * (1 - 0.45 * Math.abs(t * 2 - 1)), (_t, _a, p, out) => barkAt(0.7, p, out, seed), { sides: 8, rows: 22, rough: 0.07, seed });

/** A thick dome of needles: nobody sees her there from above. */
const needles: CoverMaker = (room, { random }) => {
  const [w, l] = [room.halfX, room.halfS];
  const root = new THREE.Group();
  const high = 3.9;
  const barks: THREE.BufferGeometry[] = [];
  const places: { at: Vec; way: Vec; size: number }[] = [];
  const over = (a: number, z: number, k = 1): Vec => [Math.cos(a) * w * 1.18 * k, Math.sin(a) ** 0.8 * high * k, z];
  const rows = Math.max(3, Math.round(l / 1.1));
  for (let i = 0; i < rows; i++) {
    const z = lerp(-l * 0.92, l * 0.92, i / (rows - 1));
    barks.push(arch(Array.from({ length: 7 }, (_, j) => over(Math.PI * lerp(0.02, 0.98, j / 6), z + 0.25 * Math.sin(j * 2 + i))), 0.2, i));
    const n = 7;
    for (let j = 0; j < n; j++) {
      const a = Math.PI * lerp(0.12, 0.88, (j + (i % 2) * 0.5) / (n - 0.5)) + random.range(-0.08, 0.08);
      places.push({ at: over(a, z, 0.96), way: [Math.cos(a) * 0.9, 0.25 + 0.5 * Math.sin(a), random.range(-0.75, 0.75)], size: random.range(0.95, 1.3) });
    }
  }
  root.add(part(join(barks), 'bark', 'still'), tufts(random, places, SHADE));
  hung(root, random, over, l);
  return root;
};

/** Cones and a few beards of lichen below the roof. */
function hung(root: THREE.Group, random: Random, over: (a: number, z: number, k?: number) => Vec, l: number): void {
  const cones: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(l * 1.3); i++) cones.push(cone(over(Math.PI * random.pick([0.12, 0.2, 0.8, 0.88]), random.range(-0.9, 0.9) * l, 0.98), random.range(0.4, 0.6), random));
  root.add(part(join(cones), 'bark', 'still'));
}

/** A whole roof of needles, twenty steps long. */
const needleroof: CoverMaker = (room, { random }) => {
  const [w, l] = [room.halfX, room.halfS];
  const root = new THREE.Group();
  const high = 4.6;
  const over = (a: number, z: number, k = 1): Vec => [Math.cos(a) * (w + 0.7) * k, -0.4 + Math.max(0, Math.sin(a)) ** 0.72 * high * k, z];
  const barks: THREE.BufferGeometry[] = [];
  const places: { at: Vec; way: Vec; size: number }[] = [];
  const count = Math.round((l * 2) / 1.75);
  for (let i = 0; i <= count; i++) {
    const z = lerp(-l, l, i / count);
    if (i % 2 === 0) barks.push(arch(Array.from({ length: 9 }, (_, j) => over(Math.PI * lerp(-0.02, 1.02, j / 8), z + 0.5 * Math.sin(j * 1.4 + i))), 0.3, i));
    for (let j = 0; j < 8; j++) {
      const a = Math.PI * lerp(0.07, 0.93, (j + (i % 2) * 0.5) / 7.5) + random.range(-0.06, 0.06);
      places.push({ at: over(a, z), way: [Math.cos(a), 0.3 + 0.4 * Math.sin(a), random.range(-0.8, 0.8)], size: random.range(1.15, 1.6) });
    }
  }
  barks.push(bough([[0.3, high - 0.35, l], [-0.4, high - 0.15, 0], [0.4, high - 0.4, -l]], () => 0.32, (_t, _a, p, out) => barkAt(0.7, p, out, 3), { sides: 8, rows: 30, rough: 0.07 }));
  root.add(part(join(barks), 'bark', 'still'), tufts(random, places, SHADE));
  hung(root, random, over, l);
  return root;
};

export const HIDEOUTS: Readonly<Record<string, CoverMaker>> = { needles, needleroof };

/** A handle on a cord above the basket: whoever pulls it starts the cable car. */
const handle: SwitchMaker = () => {
  const root = new THREE.Group();
  const swing = new THREE.Group();
  swing.position.y = 4.2;
  const grip = turned([0, 0, 0], [[-0.62, 0.05], [-0.56, 0.15], [-0.3, 0.12], [0, 0.17], [0.3, 0.12], [0.56, 0.15], [0.62, 0.05]], (i, _a, _p, out) => out.copy(tone(i % 2 ? '#ffd24a' : '#e2542c')), { sides: 14 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, -4.2, 0));
  swing.add(part(grip, 'skin'), part(join([cord([-0.42, -4.15, 0], [0, -3.4, 0], 0, 0.045), cord([0.42, -4.15, 0], [0, -3.4, 0], 0, 0.045), cord([0, -3.4, 0], [0, 0, 0], 0, 0.05), lashing([0, -3.4, 0], 0.07, 2)]), 'cloth'));
  root.add(swing);
  return {
    root,
    update: (since, now) => {
      swing.rotation.z = since < 0 ? 0.05 * Math.sin(now * 1.6) : 0.12 * Math.exp(-since * 1.6) * Math.sin(since * 9);
      swing.position.y = 4.2 - (since >= 0 && since < 0.4 ? 0.45 * Math.sin((since / 0.4) * Math.PI) : 0);
      // While she rides she would have it right before her eyes.
      root.visible = since < 0.8;
    },
  };
};

/** A knot that holds the footbridge up, with a painted target in front of it. */
const knot: SwitchMaker = () => {
  const root = new THREE.Group();
  const swing = new THREE.Group();
  swing.position.y = 7;
  const rings = [['#f8f0e0', 1.02], ['#d8402c', 0.82], ['#f8f0e0', 0.58], ['#d8402c', 0.34]] as const;
  const face = rings.map(([color, r], i) => disc([0, -7, 0.1 + i * 0.012], [0, 0, 1], r, tone(color), tone(color), 26));
  const back = turned([0, 0, 0], [[-0.09, 0.001], [-0.09, 1.02], [0.08, 1.06], [0.09, 0.001]], (_i, _a, p, out) => mottled(out, tone('#a8764a'), p, 0.2, 2), { sides: 26 }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, -7, 0));
  swing.add(part(join(face), 'skin', 'matt'), part(back, 'wood'), part(join([cord([0, -6, 0], [0, 0, 0], 0, 0.07), lashing([0, -5.7, 0], 0.2, 5), lashing([0.12, -5.5, 0.05], 0.16, 3), cord([0.1, -5.6, 0], [-3.4, 2.6, 0], 0.1, 0.07)]), 'cloth'));
  root.add(swing);
  return {
    root,
    update: (since, now) => {
      swing.rotation.z = since < 0 ? 0.05 * Math.sin(now * 1.3) : 0.5 * Math.exp(-since * 0.9) * Math.sin(since * 7);
      swing.rotation.x = since < 0 ? 0 : -0.7 * Math.exp(-since * 1.4) * Math.cos(since * 6);
      // The rope runs up as the bridge comes down.
      swing.position.y = 7 + (since < 0 ? 0 : 9 * Math.min(1, since / 1.5) ** 2);
      root.visible = since < 2.4;
    },
  };
};

export const GRIPS: Readonly<Record<string, SwitchMaker>> = { handle, knot };

/** A round hole in the trunk with light inside, and nutshells in front of it that somebody has not swept away. */
export const storeDoor: DoorMaker = (_hollow, { random }) => {
  const root = new THREE.Group();
  const rim: Vec[] = Array.from({ length: 25 }, (_, j) => {
    const a = (j / 24) * Math.PI * 2;
    return [Math.cos(a) * 1.5, 1.72 + Math.sin(a) * 1.75, 0];
  });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vT; void main() { vT = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vT; void main() { float r = length(vT); vec3 c = mix(vec3(1.15, 0.66, 0.24), vec3(0.2, 0.07, 0.025), smoothstep(0.05, 0.8, r)); gl_FragColor = vec4(mix(c, vec3(0.05, 0.02, 0.015), smoothstep(0.82, 1.0, r)), 1.0); }',
  }));
  hole.position.set(0, 1.72, 0.02);
  hole.scale.y = 1.16;
  root.add(hole, part(bough(rim, (t) => 0.34 + 0.08 * Math.sin(t * 19), (_t, _a, p, out) => mottled(out, tone('#a8683e'), p, 0.28, 1.6), { sides: 10, rows: 64, rough: 0.12 }), 'bark', 'still'));
  const shells: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const [x, z] = [random.range(-1.7, 1.7), random.range(0.7, 2.2)];
    shells.push(turned([0, 0, 0], [[-0.17, 0.02], [-0.13, 0.13], [0, 0.19], [0.05, 0.17], [-0.02, 0.1], [-0.05, 0.001]], (k, _a, p, out) => mottled(out, tone(k > 3 ? '#e8c490' : '#a8683a'), p, 0.2, 5), { sides: 10 }).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(random.range(-1.2, 1.2), 0, random.range(-1.2, 1.2))).setPosition(x, 0.15, z)));
  }
  root.add(part(join(shells), 'wood'));
  return root;
};
