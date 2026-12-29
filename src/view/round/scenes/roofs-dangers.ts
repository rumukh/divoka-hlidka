import * as THREE from 'three';

import { lightShaft } from '../../air';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { GOLD } from '../../scenes/town-kit';
import type { DangerMaker } from '../things';
import { tone } from '../shapes';
import { goldenCock } from './roofs-things';
import { made } from './square-stalls';

/** What hurts on the roofs: weathercocks with sharp arrows, wet shirts, pendulums, a dazzling lantern, bats, the clapper of the bell. */

const IRON = new THREE.Color('#4c4a58');

/** The arrow sweeps over the ridge, the golden cock turns with it. */
const cock: DangerMaker = (d, { assets }) => {
  const half = d.size[0];
  const root = made((bench) => {
    const gold = bench('gold');
    const m = bench('metal');
    m.tube([[0, 0, -half + 0.7], [0, 0, half - 0.5]], 0.13, 8, IRON);
    // The point of the arrow, and its feathers.
    const tip: Point[] = [[0, 0, -half - 0.1], [-0.62, 0, -half + 1.1], [0, 0, -half + 0.8], [0.62, 0, -half + 1.1]];
    for (const y of [0.09, -0.09]) {
      const [a, b, c, e] = tip.map(([x, , z]): Point => [x, y, z]) as [Point, Point, Point, Point];
      if (y > 0) gold.quad([a, b, c, e], GOLD[1] as Tone, 1.1);
      else gold.quad([a, e, c, b], GOLD[1] as Tone, 0.7);
    }
    for (let i = 0; i < 4; i++) gold.tube([tip[i] as Point, tip[(i + 1) % 4] as Point], 0.1, 6, GOLD[0] as Tone);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) gold.beam([0, 0, half - 1.5 + i * 0.5], [s * 0.6, 0, half - 0.9 + i * 0.5], 0.2, 0.1, GOLD[i % 2] as Tone, 0.02);
    m.lathe([0, -0.8, 0], [0, 1, 0], [[0, 0.7], [0.2, 0.66], [0.36, 0.3], [0.7, 0.24], [1.3, 0.2]], 12, IRON);
    gold.ball(0, 0.02, 0, 0.4, GOLD[1] as Tone, 14, 9);
  });
  const bird = goldenCock(assets, 0.9);
  bird.position.y = 0.3;
  root.add(bird);
  return { root };
};

/** A wet shirt that somebody pulls in on a line: it flaps and holds out its sleeves. */
const shirt: DangerMaker = () => {
  const cloth = made((bench) => {
    const m = bench('cloth');
    const [white, red] = [tone('#f4f0ff'), tone('#d8485a')];
    const half = 0.86;
    for (let i = 0; i < 6; i++) {
      const [y0, y1] = [0.72 - (i / 6) * 1.6, 0.72 - ((i + 1) / 6) * 1.6];
      const [w0, w1] = [half * (0.74 + 0.04 * i), half * (0.78 + 0.04 * i)];
      for (const z of [0.12, -0.12]) for (let k = 0; k < 4; k++) {
        const at = (u: number, w: number, y: number): Point => [w * (u / 2 - 1), y, z + 0.07 * Math.sin(u * 2 + y * 3)];
        const color = (i + k) % 2 ? white : red;
        const face: [Point, Point, Point, Point] = [at(k, w1, y1), at(k + 1, w1, y1), at(k + 1, w0, y0), at(k, w0, y0)];
        m.quad(face, color, 0.98 - 0.05 * i);
      }
    }
    for (const s of [-1, 1]) m.tube([[s * 0.55, 0.56, 0], [s * 1.1, 0.42, 0.05], [s * 1.62, 0.2, 0.1]], (t) => 0.24 + 0.05 * t, 8, white);
    m.tube(Array.from({ length: 9 }, (_, i): Point => { const a = (i / 8) * Math.PI; return [Math.cos(a) * 0.3, 0.7 - Math.sin(a) * 0.16, 0]; }), 0.07, 6, red);
    for (const x of [-0.6, 0.6]) bench('wood').beam([x, 0.5, 0.02], [x, 1.1, 0.02], 0.1, 0.16, tone('#d8a868'), 0.02);
  });
  const root = new THREE.Group();
  root.add(cloth);
  return {
    root,
    update: (_power, turn, now) => {
      cloth.rotation.set(0.3 + 0.2 * Math.sin(now * 7 + turn), 0, 0.14 * Math.sin(now * 5));
    },
  };
};

/** The pendulum of a tower clock. It hangs from the beams `PIVOT` above the way. */
const PIVOT = 6.6;
const pendulum: DangerMaker = (d) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const arm = made((bench) => {
    bench('metal').beam([0, r * 0.7, 0], [0, PIVOT, 0], 0.22, 0.14, IRON, 0.03);
    const gold = bench('gold');
    gold.lathe([0, 0, -0.2], [0, 0, 1], [[0, 0.001], [0.001, r * 0.86], [0.06, r], [0.34, r], [0.4, r * 0.86], [0.401, r * 0.62], [0.46, r * 0.58], [0.5, 0.001]], 26, GOLD[1] as Tone);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const z of [0.24, -0.24]) gold.beam([Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, z], [Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, z], 0.1, 0.08, GOLD[2] as Tone, 0.02);
    }
    for (const s of [-0.32, 0.32]) for (const z of [0.32, -0.32]) bench('metal').ball(s * r, r * 0.16, z, 0.1, IRON, 6, 4);
  });
  root.add(arm);
  const { x = 0, period = 3, phase = 0 } = d.move ?? {};
  return {
    root,
    update: (_power, _turn, now) => {
      const off = x * Math.sin((now / period + phase) * Math.PI * 2);
      arm.rotation.z = Math.atan2(off, PIVOT);
      arm.scale.y = Math.hypot(off, PIVOT) / PIVOT;
    },
  };
};

/** Somebody down in the street lets the light of a lantern wander over the ridge. It comes from the right side below. */
const lanternBeam: DangerMaker = (d) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const source = new THREE.Vector3(12 - d.x, -21, -7);
  const long = source.length() + 26;
  const shaft = lightShaft('#fff0b8', 0.35, r * 1.75, long, 1.5);
  root.add(shaft);
  const glare = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.05, 20, 14),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `varying vec3 vN, vV; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }`,
      fragmentShader: /* glsl */ `varying vec3 vN, vV; void main() { float k = max(dot(normalize(vN), normalize(vV)), 0.0); gl_FragColor = vec4(vec3(1.0, 0.86, 0.5) * (0.62 * k * k + 0.1 * k), 1.0); }`,
    }),
  );
  glare.renderOrder = 41;
  root.add(glare);
  const { s = 0, x = 0, period = 3, phase = 0 } = d.move ?? {};
  const from = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const dir = new THREE.Vector3();
  return {
    root,
    update: (_power, _turn, now) => {
      const k = Math.sin((now / period + phase) * Math.PI * 2);
      // The lantern itself stays where it is.
      from.set(source.x - x * k, source.y, source.z + s * k);
      shaft.position.copy(from);
      shaft.quaternion.setFromUnitVectors(down, dir.copy(from).negate().normalize());
    },
  };
};

/** Five bats that come out of the tower. */
const bats: DangerMaker = (d, { random }) => {
  const root = new THREE.Group();
  const wings: { left: THREE.Object3D; right: THREE.Object3D; shift: number }[] = [];
  const fur = tones('#5a4a5e', '#6a5668', '#4a3e52');
  for (let i = 0; i < 5; i++) {
    const bat = new THREE.Group();
    const size = random.range(0.7, 1);
    const color = fur[i % 3] as Tone;
    bat.add(
      made((bench) => {
        const m = bench('cloth');
        m.ball(0, 0, 0, [0.2, 0.22, 0.32], color, 9, 6);
        m.ball(0, 0.1, -0.32, 0.17, color, 8, 6);
        for (const s of [-1, 1]) {
          m.crystal([s * 0.09, 0.2, -0.32], [s * 0.3, 1, 0], 0.26, 0.08, 4, color, color);
          bench('eye').ball(s * 0.07, 0.13, -0.47, 0.035, tone('#ffd46a'), 6, 4);
        }
      }),
    );
    const wing = (s: number): THREE.Object3D => {
      const w = made((bench) => {
        const m = bench('cloth');
        const p: Point[] = [[0, 0, -0.18], [s * 0.6, 0.08, -0.34], [s * 1.25, 0, -0.1], [s * 1, 0, 0.2], [s * 0.72, 0, 0.08], [s * 0.44, 0, 0.26], [0, 0, 0.16]];
        for (let q = 1; q < p.length - 1; q++) m.quad([p[0] as Point, p[q] as Point, p[q + 1] as Point, p[q + 1] as Point], color, 0.9 + 0.1 * (q % 2));
      });
      w.position.x = s * 0.14;
      bat.add(w);
      return w;
    };
    wings.push({ left: wing(-1), right: wing(1), shift: random.range(0, 6) });
    bat.scale.setScalar(size);
    bat.position.set(random.range(-1, 1) * d.size[0], random.range(-0.7, 0.7) * d.size[0], random.range(-1, 1) * d.size[0]);
    bat.rotation.y = (d.run?.x ?? 1) < 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(bat);
  }
  return {
    root,
    update: (_power, _turn, now) => {
      for (const { left, right, shift } of wings) {
        const a = 0.75 * Math.sin(now * 17 + shift);
        left.rotation.z = -a;
        right.rotation.z = a;
      }
    },
  };
};

/** The clapper of the great bell. The bell itself belongs to the belfry. */
const HANG = 7;
const clapper: DangerMaker = (d) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const arm = made((bench) => {
    const m = bench('metal');
    m.ball(0, 0, 0, r, IRON, 22, 14);
    m.lathe([0, 0, 0], [0, 1, 0], [[r * 0.9, 0.5], [r * 1.3, 0.3], [HANG, 0.24]], 12, IRON);
    m.lathe([0, -r * 1.05, 0], [0, -1, 0], [[-0.2, 0.7], [0, 0.6], [0.3, 0.34], [0.5, 0.001]], 12, IRON);
    bench('gold').lathe([0, -0.16, 0], [0, 1, 0], [[0, r * 1.02], [0.02, r * 1.05], [0.3, r * 1.05], [0.32, r * 1.02]], 24, GOLD[0] as Tone);
  });
  root.add(arm);
  const { x = 0, period = 3, phase = 0 } = d.move ?? {};
  return {
    root,
    update: (_power, _turn, now) => {
      const off = x * Math.sin((now / period + phase) * Math.PI * 2);
      arm.rotation.z = Math.atan2(off, HANG);
    },
  };
};

export const ROOF_DANGERS: Readonly<Record<string, DangerMaker>> = { cock, shirt, pendulum, beam: lanternBeam, bats, clapper };
