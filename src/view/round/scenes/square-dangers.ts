import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Danger } from '../../../round/dangers';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import type { Mesher, Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { circle } from '../../scenes/town-kit';
import { apple, BLOOMS, bunch, crate, PLANK, pumpkin, PUMPKINS } from '../market';
import { tone } from '../shapes';
import type { DangerLook, DangerMaker } from '../things';
import { made } from './square-stalls';

/** What rolls, hops, pours and falls at the market. */

const LEAF = tones('#8fb04a', '#a8c45e', '#6f9438', '#c4d884');
const IRON = new THREE.Color('#4a4650');
const ZINC = tones('#a9b6c0', '#8d9ca8', '#c6d0d6');
const CLAY = tones('#c8683c', '#b25a34', '#dc8656');

/** Turns something round the way it rolls. */
function rolling(root: THREE.Object3D, d: Danger, radius: number): DangerLook {
  const outer = new THREE.Group();
  outer.add(root);
  const { s = 0, x = 0 } = d.run ?? {};
  const n = Math.hypot(s, x) || 1;
  const axis = new THREE.Vector3(-(s / n), 0, -(x / n));
  return { root: outer, update: (_power, turn) => void root.quaternion.setFromAxisAngle(axis, turn / radius) };
}

const pumpkinRoll: DangerMaker = (d) => {
  const r = d.size[0];
  return rolling(made((bench) => pumpkin(bench('skin'), 0, -r * 0.94, 0, r * 1.06, PUMPKINS[d.id % 4] as Tone, 0.88)), d, r);
};

/** A cabbage head whose leaves stand out a little. */
function cabbage(m: Mesher, r: number): void {
  m.ball(0, 0, 0, r * 0.86, LEAF[3] as Tone, 16, 12);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const up = 1 - (2 * (i + 0.5)) / 13;
    const w = Math.sqrt(1 - up * up);
    const n = new THREE.Vector3(Math.cos(a) * w, up, Math.sin(a) * w);
    const u = new THREE.Vector3(n.y, -n.x, 0.2).cross(n).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    // Each leaf is a shallow bowl with a pale rib.
    const color = LEAF[i % 3] as Tone;
    const at = (j: number, k: number): { p: THREE.Vector3; l: number } => {
      const [b, far] = [(k / 9) * Math.PI * 2, (j / 3) * r * 0.74];
      const wave = j === 3 ? 0.07 * r * Math.sin(b * 5 + i) : 0;
      const p = n.clone().multiplyScalar(r * (0.95 - 0.16 * (j / 3) ** 2) + wave).addScaledVector(u, Math.cos(b) * far).addScaledVector(v, Math.sin(b) * far * 1.15);
      return { p, l: 0.8 + 0.1 * j };
    };
    const rows = [1, 2, 3].map((j) => Array.from({ length: 10 }, (_, k) => {
      const { p, l } = at(j, k);
      const out = p.clone().normalize();
      return m.vertex(p.x, p.y, p.z, out.x, out.y, out.z, 0, 0, color, l);
    }));
    const top = n.clone().multiplyScalar(r * 0.98);
    const middle = m.vertex(top.x, top.y, top.z, n.x, n.y, n.z, 0, 0, LEAF[3] as Tone, 1);
    for (let k = 0; k < 9; k++) {
      m.triangle(middle, (rows[0] as number[])[k] as number, (rows[0] as number[])[k + 1] as number);
      for (const j of [0, 1]) {
        const [p, q] = [rows[j] as number[], rows[j + 1] as number[]];
        m.triangle(p[k] as number, q[k] as number, q[k + 1] as number);
        m.triangle(p[k] as number, q[k + 1] as number, p[k + 1] as number);
      }
    }
  }
}
const cabbageRoll: DangerMaker = (d) => rolling(made((bench) => cabbage(bench('petal'), d.size[0])), d, d.size[0]);

/** A carp that leaps out of the basin and dives in again. `dive`: where it goes in. */
export const carp = (dive: (at: THREE.Vector3) => void): DangerMaker => (d) => {
  const r = d.size[0];
  const long = r * 1.75;
  const fish = made((bench) => {
    const m = bench('skin');
    // It swims towards +X. Its back is dark, its belly golden.
    const outline: (readonly [number, number])[] = [[-1, 0.12], [-0.72, 0.17], [-0.4, 0.34], [0, 0.46], [0.4, 0.42], [0.72, 0.3], [0.92, 0.14], [1, 0.02]];
    const [rows, sides] = [outline.length, 14];
    const first = m.size;
    outline.forEach(([t, w]) => {
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const [cy, cz] = [Math.cos(a), Math.sin(a)];
        const color = cy > 0.35 ? tone('#6f7a3a') : cy > -0.4 ? tone('#d8a23c') : tone('#f6dc98');
        m.vertex(t * long, cy * w * long * 0.92, cz * w * long * 0.62, t * 0.3, cy, cz, 0, 0, color, 0.9 + 0.1 * cy);
      }
    });
    for (let i = 0; i < rows - 1; i++) for (let k = 0; k < sides; k++) {
      const q = first + i * (sides + 1) + k;
      m.triangle(q, q + sides + 1, q + 1);
      m.triangle(q + 1, q + sides + 1, q + sides + 2);
    }
    const fin = (p: Point, q: Point, s: Point): void => bench('petal').quad([p, q, s, s], tone('#c8702c'), 1);
    fin([-0.2 * long, 0.36 * long, 0], [0.42 * long, 0.36 * long, 0], [-0.1 * long, 0.66 * long, 0]);
    fin([-0.92 * long, 0, 0], [-1.42 * long, 0.38 * long, 0], [-1.2 * long, 0, 0]);
    fin([-0.92 * long, 0, 0], [-1.2 * long, 0, 0], [-1.42 * long, -0.38 * long, 0]);
    for (const s of [-1, 1]) {
      fin([0.4 * long, -0.2 * long, s * 0.24 * long], [0.1 * long, -0.44 * long, s * 0.46 * long], [0.18 * long, -0.2 * long, s * 0.26 * long]);
      m.ball(0.72 * long, 0.1 * long, s * 0.17 * long, 0.075 * long, tone('#fff6e0'), 8, 6);
      m.ball(0.74 * long, 0.11 * long, s * 0.22 * long, 0.045 * long, tone('#231c1e'), 7, 5);
      // Whiskers, and a mouth as if it would say something.
      m.tube([[0.96 * long, -0.06 * long, s * 0.05 * long], [1.02 * long, -0.18 * long, s * 0.12 * long], [0.98 * long, -0.26 * long, s * 0.13 * long]], 0.02 * long, 4, tone('#c8702c'));
    }
    m.lathe([0.95 * long, -0.02 * long, 0], [1, -0.1, 0], [[0, 0.09 * long], [0.07 * long, 0.1 * long], [0.08 * long, 0.05 * long]], 9, tone('#f0b8a0'));
  });
  const outer = new THREE.Group();
  outer.add(fish);
  const { s = 0, x = 0 } = d.run ?? {};
  const base = Math.atan2(s, x);
  let phase = 0;
  return {
    root: outer,
    update: (_power, turn, now) => {
      // Nose up on its way out, nose down on its way in.
      const a = (turn / 4) % Math.PI;
      fish.rotation.set(0.5 * Math.sin(now * 7), base, Math.cos(a) * 1.05, 'YXZ');
      if (a < phase - 1) dive(outer.position);
      phase = a;
    },
  };
};

// ------------------------------------------------------------------------------------ watering can

/** Threads of water that fall from a rose. */
function shower(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), uPower: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vT; varying vec3 vW, vN; void main() { vT = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vT; varying vec3 vW, vN; uniform float uPower;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      void main() {
        float line = texture2D(uNoise, vec2(vT.x * 2.2, 0.3)).r;
        float drops = texture2D(uNoise, vec2(vT.x * 6.0, vT.y * 0.22 + uTime * 1.9)).g;
        float a = smoothstep(0.42, 0.7, line * 0.45 + drops * 0.7) * uPower;
        vec3 c = mix(vec3(0.6, 0.82, 0.95), vec3(1.0), drops) * (uAmbientTop * 1.4 + uMoonColor * 0.7);
        gl_FragColor = vec4(atmosphere(c, vW, normalize(vN)), a * 0.85);
      }`,
  });
}

/** A large watering can on a frame, which tips over and waters whatever is below it. */
const can: DangerMaker = (d) => {
  const side = Math.sign(d.x) || 1;
  const root = new THREE.Group();
  const [px, py] = [side * 2.9, 2.7];
  const stand = made((bench) => {
    const wood = bench('wood');
    for (const z of [-0.7, 0.7]) {
      wood.beam([px + side * 0.7, -1.3, z * 1.7], [px, py + 0.1, z], 0.18, 0.18, PLANK[1] as Tone, 0.03);
      wood.beam([px - side * 0.7, -1.3, z * 1.7], [px, py + 0.1, z], 0.18, 0.18, PLANK[2] as Tone, 0.03);
    }
    bench('metal').tube([[px, py, -0.85], [px, py, 0.85]], 0.08, 7, IRON);
  });
  const pot = new THREE.Group();
  pot.position.set(px, py, 0);
  const body = made((bench) => {
    const m = bench('metal');
    m.lathe([0, -0.62, 0], [0, 1, 0], [[0, 0.001], [0.001, 0.66], [0.1, 0.72], [0.9, 0.64], [1.2, 0.5], [1.24, 0.56], [1.3, 0.5]], 18, (_t, i) => ZINC[i % 3] as Tone);
    // Spout with a rose, and a handle.
    m.tube([[-side * 0.55, -0.35, 0], [-side * 1.2, 0.1, 0], [-side * 1.75, 0.62, 0]], (t) => 0.17 - 0.07 * t, 9, ZINC[0] as Tone);
    m.lathe([-side * 1.72, 0.6, 0], [-side * 0.72, 0.7, 0], [[0, 0.12], [0.2, 0.4], [0.28, 0.42], [0.3, 0.001]], 14, ZINC[2] as Tone);
    m.tube([[side * 0.5, -0.4, 0], [side * 1.05, -0.1, 0], [side * 1.0, 0.6, 0], [side * 0.3, 0.86, 0], [-side * 0.3, 0.7, 0]], 0.075, 7, ZINC[1] as Tone);
    bunch(bench, 0, -0.1, 0.66, 0.22, BLOOMS[0] as readonly Tone[], new Random(`can${d.id}`), 5);
  });
  pot.add(body);
  root.add(stand, pot);
  const material = shower();
  const fall = new THREE.CylinderGeometry(0.42, 1.15, 4.1, 20, 1, true);
  const uv = fall.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 4.1);
  const rain = new THREE.Mesh(fall, material);
  rain.position.set(0, 0.85, 0);
  rain.renderOrder = 8;
  rain.userData.own = true;
  root.add(rain);
  let tip = 0;
  let power = 0;
  return {
    root,
    update: (state, _turn, now, dt) => {
      const goal = state === 2 ? 1 : state * 0.45;
      tip += (goal - tip) * (1 - Math.exp(-dt * (state === 2 ? 14 : 5)));
      power += ((state === 2 ? 1 : 0) - power) * (1 - Math.exp(-dt * 12));
      pot.rotation.z = side * (tip * 1.05 + (state > 0 && state < 2 ? 0.05 * Math.sin(now * 34) : 0));
      (material.uniforms.uPower as THREE.IUniform).value = power;
      rain.visible = power > 0.02;
    },
  };
};

// -------------------------------------------------------------------------------------- in the lane

/** A flower pot that falls from a cord. */
const pot: DangerMaker = (d) => {
  const r = d.size[0];
  const root = made((bench) => {
    bench('plaster').lathe([0, -r * 0.95, 0], [0, 1, 0], [[0, 0.001], [0.001, r * 0.56], [r * 0.95, r * 0.8], [r * 0.97, r * 0.94], [r * 1.24, r * 0.96], [r * 1.25, r * 0.7], [r * 1.05, 0.001]], 18, (_t, i) => CLAY[i % 3] as Tone);
    bunch(bench, 0, r * 0.32, 0, r * 0.95, BLOOMS[[4, 0, 1][d.id % 3] as number] as readonly Tone[], new Random(`pot${d.id}`), 14);
  });
  let t = 0;
  return {
    root,
    update: (power, _turn, now, dt) => {
      // It rocks before it falls, and turns over a little on its way.
      t = power === 2 ? t + dt : 0;
      root.rotation.set(0.5 * Math.min(t, 0.7), 0, 0.12 * Math.sin(now * 2.6 + d.id) + 0.4 * Math.min(t, 0.7));
    },
  };
};

/** A little cart that rolls to and fro across the lane, full of apples. */
const runaway: DangerMaker = (d) => {
  const [l, w, h] = d.size;
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  root.add(
    made((bench) => {
      const wood = bench('wood');
      for (let i = 0; i < 5; i++) wood.beam([-w, -h * 0.2, -l + ((i + 0.5) * l * 2) / 5], [w, -h * 0.2, -l + ((i + 0.5) * l * 2) / 5], (l * 2) / 5 - 0.05, 0.18, PLANK[i % 4] as Tone, 0.03, i);
      crate(bench, 0, -h * 0.1, 0, w * 1.9, h * 0.75, l * 1.7, d.id);
      const colors = tones('#d8322a', '#e85a34', '#e8b83c');
      for (let i = 0; i < 26; i++) apple(bench('skin'), -w * 0.75 + (i % 6) * w * 0.3, h * 0.5 + (i > 17 ? 0.26 : 0), -l * 0.6 + Math.floor((i % 18) / 6) * l * 0.6 + (i > 17 ? l * 0.2 : 0), 0.24, colors[i % 3] as Tone);
      wood.beam([w, -h * 0.1, l * 0.5], [w + 1.7, h * 0.4, l * 0.34], 0.13, 0.13, PLANK[2] as Tone, 0.03);
      wood.beam([w, -h * 0.1, -l * 0.5], [w + 1.7, h * 0.4, -l * 0.34], 0.13, 0.13, PLANK[2] as Tone, 0.03);
      wood.beam([w + 1.66, h * 0.4, -l * 0.45], [w + 1.66, h * 0.4, l * 0.45], 0.12, 0.12, PLANK[1] as Tone, 0.03);
    }),
  );
  const r = h * 0.78;
  for (const z of [-l - 0.05, l + 0.05]) {
    const wheel = made((bench) => {
      bench('wood').tube(circle(0, 0, r * 0.88, 18).map(([a, b]): Point => [a, b, 0]), r * 0.13, 6, PLANK[2] as Tone, { closed: true });
      bench('metal').tube(circle(0, 0, r * 0.98, 18).map(([a, b]): Point => [a, b, 0]), r * 0.06, 5, IRON, { closed: true });
      for (let i = 0; i < 6; i++) bench('wood').beam([0, 0, 0], [Math.cos(i * 1.047) * r * 0.86, Math.sin(i * 1.047) * r * 0.86, 0], 0.11, 0.1, PLANK[0] as Tone, 0.02);
    });
    wheel.position.set(0, -h + r, z);
    root.add(wheel);
    wheels.push(wheel);
  }
  const { x = 0, period, phase = 0 } = d.move ?? { period: 1 };
  return {
    root,
    update: (_power, _turn, now) => {
      const a = (now / period + phase) * Math.PI * 2;
      for (const wheel of wheels) wheel.rotation.z = (-Math.sin(a) * x) / r;
      root.rotation.z = -0.05 * Math.cos(a);
    },
  };
};

export const MARKET_DANGERS: Readonly<Record<string, DangerMaker>> = { pumpkin: pumpkinRoll, cabbage: cabbageRoll, can, pot, handcart: runaway };
