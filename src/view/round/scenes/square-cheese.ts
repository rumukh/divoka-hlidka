import * as THREE from 'three';

import type { Land } from '../../../round/land';
import type { Round } from '../../../round/round';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../../globals';
import { circle, plate } from '../../scenes/town-kit';
import { BLOOMS, bunch, CREAM } from '../market';
import type { ChaserBody, ChaserState } from '../people';
import { tone } from '../shapes';
import { Random } from '../../../core/rng';
import { made } from './square-stalls';

/** The cheese that breaks loose: it rolls and hops down the lane, collects whatever it runs over, and ends in the bakery. */

const RIND = tones('#f4bd3a', '#e9a82c', '#ffd05a');
const PASTE = tones('#ffe28a', '#fbd870');
const HOLE = new THREE.Color('#d89a34');
export const CHEESE = { radius: 2.15, wide: 1.7 };
/** Half the angle of the wedge that somebody has already tried. */
const WEDGE = 0.32;
const TAU = Math.PI * 2;
const { clamp, damp } = THREE.MathUtils;

/** A wheel of cheese on its edge, its axle along X, with a wedge missing at the bottom (-Y). */
function wheel(): THREE.Group {
  const { radius: r, wide } = CHEESE;
  const w = wide / 2;
  return made((bench) => {
    const m = bench('skin');
    const sides = 44;
    const at = (a: number, far: number, x: number): Point => [x, -Math.cos(a) * far, Math.sin(a) * far];
    const from = WEDGE;
    const angle = (i: number): number => from + ((TAU - 2 * WEDGE) * i) / sides;
    // Rounded edges: rings of [x, radius].
    const ring = [[-w, 0], [-w, r * 0.9], [-w * 0.92, r * 0.97], [-w * 0.7, r], [w * 0.7, r], [w * 0.92, r * 0.97], [w, r * 0.9], [w, 0]] as const;
    for (let i = 0; i < sides; i++) {
      const [a0, a1] = [angle(i), angle(i + 1)];
      for (let j = 0; j < ring.length - 1; j++) {
        const [x0, r0] = ring[j] as readonly [number, number];
        const [x1, r1] = ring[j + 1] as readonly [number, number];
        const flat = j === 0 || j === ring.length - 2;
        const color = flat ? (PASTE[1] as Tone) : (RIND[(i >> 2) % 3] as Tone);
        if (flat) {
          const x = j === 0 ? x0 : x1;
          const out = Math.max(r0, r1);
          const [c, p, q] = [at(0, 0, x), at(a0, out, x), at(a1, out, x)].map(([a, b, d]) => m.vertex(a, b, d, Math.sign(x), 0, 0, b, d, color, 0.96)) as [number, number, number];
          if (x < 0) m.triangle(c, p, q);
          else m.triangle(c, q, p);
          continue;
        }
        m.quad([at(a0, r0, x0), at(a0, r1, x1), at(a1, r1, x1), at(a1, r0, x0)], color, j === 3 ? 1 : 1.08);
      }
    }
    // The two cut sides.
    for (const [a, s] of [[from, 1], [TAU - from, -1]] as const) {
      const p: [Point, Point, Point, Point] = [at(a, 0, -w), at(a, r * 0.98, -w), at(a, r * 0.98, w), at(a, 0, w)];
      m.quad(s > 0 ? [p[3], p[2], p[1], p[0]] : p, PASTE[0] as Tone, 1.05);
      for (const [far, x, size] of [[0.35, -0.3, 0.2], [0.6, 0.35, 0.28], [0.8, -0.35, 0.18]] as const) m.ball(...at(a + s * 0.004, r * far, x * wide), [size * 0.9, size, size * 0.24], HOLE, 9, 6);
    }
    // Holes on the round side and on both flat ones.
    const random = new Random('big cheese');
    for (let i = 0; i < 26; i++) {
      const a = angle(((i * 7) % 26) * (sides / 26) + 0.6);
      const size = random.range(0.13, 0.34);
      const x = random.range(-0.55, 0.55) * w;
      const [px, py, pz] = at(a, r - size * 0.12, x);
      m.ball(px, py, pz, [size, size * 0.96, size * 0.96], HOLE, 9, 7);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 15; i++) {
        const a = from + 0.3 + ((i * 2.4) % (TAU - 2 * from - 0.6));
        const size = random.range(0.14, 0.32);
        const [, py, pz] = at(a, r * random.range(0.25, 0.8), 0);
        m.ball(s * (w - size * 0.1), py, pz, [size * 0.3, size, size], HOLE, 9, 7);
      }
      // The rosette of the first prize.
      const cloth = bench('cloth');
      const turn = (g: readonly (readonly [number, number])[], x: number, color: Tone): void => {
        const points = g.map(([a, b]): Point => [s * x, b + r * 0.42, a * -s]);
        for (let i = 1; i < points.length - 1; i++) cloth.quad([points[0] as Point, points[i] as Point, points[i + 1] as Point, points[i + 1] as Point], color, 1);
      };
      turn(circle(0, 0, 0.62, 22).map(([a, b], i) => [a * (i % 2 ? 0.86 : 1), b * (i % 2 ? 0.86 : 1)] as const), w + 0.05, tone('#2f55b4'));
      turn(circle(0, 0, 0.4, 18).map(([a, b]) => [a, b] as const), w + 0.09, CREAM);
      turn([[-0.09, -0.26], [0.1, -0.26], [0.1, 0.26], [-0.02, 0.26], [-0.18, 0.1], [-0.09, 0.08]], w + 0.12, tone('#c8303a'));
      for (const k of [-1, 1]) turn([[k * 0.08, -0.4], [k * 0.44, -1.2], [k * 0.26, -1.08], [k * 0.14, -1.26]], w + 0.03, tone('#2f55b4'));
    }
  });
}

/** What sticks to it on its way: a hat, flowers, a shirt, a string of sausages. */
function booty(): THREE.Group[] {
  const { radius: r } = CHEESE;
  const things = [
    made((bench) => {
      const m = bench('cloth');
      m.lathe([0, 0, 0], [0, 1, 0], [[0, 1.05], [0.05, 1.02], [0.08, 0.6], [0.55, 0.56], [0.7, 0.4], [0.71, 0.001]], 18, (_t, i) => (i === 2 ? tone('#b8303a') : tone('#e6c47c')));
    }),
    made((bench) => bunch(bench, 0, 0.1, 0, 0.75, BLOOMS[0] as readonly Tone[], new Random('booty'), 16)),
    made((bench) => {
      // A shirt with stripes that flutters.
      const m = bench('cloth');
      const shape: [number, number][] = [[-0.5, 0], [0.5, 0], [0.5, 1.1], [1.1, 0.75], [1.3, 1.1], [0.55, 1.6], [-0.55, 1.6], [-1.3, 1.1], [-1.1, 0.75], [-0.5, 1.1]];
      plate(m, shape, 0.03, 0.06, tone('#5a8ad0'));
      for (let i = 0; i < 4; i++) plate(m, [[-0.48, 0.12 + i * 0.36], [0.48, 0.12 + i * 0.36], [0.48, 0.26 + i * 0.36], [-0.48, 0.26 + i * 0.36]], 0.05, 0.02, CREAM);
    }),
    made((bench) => {
      for (let i = 0; i < 6; i++) bench('skin').tube([[-0.9 + i * 0.36, 0.1 + 0.16 * Math.abs(i - 2.5), 0], [-0.75 + i * 0.36, 0.02 + 0.16 * Math.abs(i - 2.5), 0.06], [-0.6 + i * 0.36, 0.1 + 0.16 * Math.abs(i - 2.5), 0]], 0.13, 7, tone('#b04a30'));
    }),
  ];
  things.forEach((thing, i) => {
    const holder = thing;
    const a = 1.3 + i * 1.35;
    holder.position.set((i % 2 ? 0.3 : -0.3), -Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99);
    holder.rotation.x = Math.PI - a;
    holder.visible = false;
  });
  return things;
}

/** Where it is, and what happens on its way. */
export interface CheeseHooks {
  /** It hits the ground so hard, 0 to 1. */
  thump(at: THREE.Vector3, power: number): void;
  /** It has come to this place of the way; returns true when it has smashed something there. */
  pass(s: number, x: number, at: THREE.Vector3): boolean;
  /** It has arrived. */
  home(at: THREE.Vector3): void;
}

/** Last way: from where it is around her and through the door. Places in the coordinates of the round. */
export interface CheeseGoal {
  s: number;
  x: number;
  /** Beside her it keeps this distance from the middle of the way. */
  pass: number;
}

export class RollingCheese implements ChaserBody {
  readonly root = new THREE.Group();
  readonly climbs = false;
  hooks: CheeseHooks = { thump: () => undefined, pass: () => false, home: () => undefined };
  goal: CheeseGoal = { s: 0, x: 0, pass: -5 };
  /** It leaves the chase and rolls home; seconds since then. */
  private last = -1;
  private home = false;
  private from = { s: 0, x: 0 };
  private readonly spin = new THREE.Group();
  private readonly booty = booty();
  private taken = 0;
  private far = 7;
  private s = NaN;
  private x = 0;
  private y = 0;
  private rise = 0;
  private turn = 0;
  private readonly before = new THREE.Vector3();

  constructor(
    private readonly land: Land,
    private readonly round: () => Round,
  ) {
    this.spin.add(wheel(), ...this.booty);
    this.root.add(this.spin);
  }

  /** A new chase begins. */
  start(): void {
    this.last = -1;
    this.home = false;
    this.s = NaN;
    this.taken = 0;
    for (const each of this.booty) each.visible = false;
  }

  /** It overtakes her and rolls home. */
  finish(): void {
    this.last = 0;
    this.from = { s: this.s, x: this.x };
  }

  /** The same cheese, to stand around somewhere. */
  static model(): THREE.Group {
    return wheel();
  }

  update(dt: number, { far }: ChaserState): void {
    const { land } = this;
    const { body, clock } = this.round();
    const { radius: r } = CHEESE;
    // It is shown nearer than it is: right behind her there is room for it in the picture.
    this.far = damp(this.far, 2.8 + far * 0.27, 3.2, dt);
    let s: number;
    let x: number;
    if (this.last >= 0) {
      this.last += dt;
      const t = clamp(this.last / 2.7, 0, 1);
      const k = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
      s = this.from.s + (this.goal.s - this.from.s) * k;
      const past = clamp((k - 0.62) / 0.38, 0, 1);
      x = this.from.x + (this.goal.pass - this.from.x) * clamp(k / 0.35, 0, 1);
      x += (this.goal.x - x) * past * past * (3 - 2 * past);
    } else {
      s = body.s - this.far;
      const room = Math.max(0.5, land.width(s) - r * 0.7);
      x = clamp(body.x * 0.45 + 1.7 * Math.sin(s * 0.085), -room, room);
    }
    if (Number.isNaN(this.s) || Math.abs(s - this.s) > 12) {
      this.s = s;
      this.x = x;
      this.y = land.ground(s);
      this.rise = 0;
    }
    const ds = s - this.s;
    this.x = damp(this.x, x, this.last >= 0 ? 30 : 3, dt);
    this.s = s;
    // It falls, bounces, and limps because of the missing piece.
    const ground = land.ground(s);
    const old = this.turn;
    this.turn += ds / r;
    this.rise -= 46 * dt;
    this.y += this.rise * dt;
    if (this.y <= ground) {
      const hard = clamp(-this.rise / 16, 0, 1);
      this.y = ground;
      this.rise = -this.rise > 5 ? -this.rise * 0.3 : (ground - land.ground(s - 0.2)) * 5 * (ds / Math.max(dt, 1e-3) / 11);
      if (hard > 0.3) this.hooks.thump(this.root.position, hard);
    }
    if (Math.floor((this.turn + WEDGE) / TAU) !== Math.floor((old + WEDGE) / TAU) && this.y < ground + 0.4) {
      this.rise = Math.max(this.rise, 5.2);
      this.hooks.thump(this.root.position, 0.45);
    }
    // On its cut it sits a little lower.
    const cut = Math.max(0, Math.cos(this.turn)) ** 14;
    land.path.point(s, this.x, this.y + r - 0.12 * cut * r, this.root.position);
    const heading = land.path.heading(s);
    const steer = clamp((this.x - this.before.x) / Math.max(dt, 1e-3) / 14, -0.5, 0.5);
    this.before.x = this.x;
    this.root.rotation.set(0, Math.PI - heading, 0.12 * Math.sin(clock * 3.1) + steer * 0.5, 'YXZ');
    this.spin.rotation.x = this.turn;
    if (this.last < 0 && this.hooks.pass(s, this.x, this.root.position)) {
      const next = this.booty[this.taken++];
      if (next) next.visible = true;
      this.rise = Math.max(this.rise, 6);
    }
    if (this.last > 2.7 && !this.home) {
      this.home = true;
      this.hooks.home(this.root.position);
    }
    if (this.home) this.root.visible = false;
  }

  dispose(): void {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}

// ----------------------------------------------------------------------------------------- puffs

export interface Puff {
  position: THREE.Vector3;
  count: number;
  colors: readonly string[];
  size?: number;
  spread?: number;
  radius?: number;
  life?: number;
  /** How fast it rises. */
  lift?: number;
}

/** Little round clouds, as in a cartoon: dust below something heavy, flour, feathers of a bed. */
export class Puffs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly fly: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly color = new THREE.Color();
  private next = 0;
  private until = 0;

  constructor(private readonly capacity = 220) {
    const solid = new THREE.IcosahedronGeometry(1, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', solid.getAttribute('position'));
    const attribute = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.from = attribute();
    this.fly = attribute();
    this.tone = attribute();
    for (let i = 0; i < capacity; i++) this.from.setW(i, -100);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aFly', this.fly);
    g.setAttribute('aTone', this.tone);
    g.instanceCount = capacity;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aFly, aTone;
          varying vec3 vW, vN, vC;
          ${GLSL_SHARED}
          void main() {
            float age = uTime - aFrom.w, t = age / aFly.w;
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            float size = aTone.w * smoothstep(-0.12, 0.2, t) * (1.0 - smoothstep(0.35, 1.0, t));
            vec3 q = position * (1.0 + 0.12 * sin(position.yzx * 5.0 + aFrom.xyz * 3.0 + age * 3.0));
            vec3 p = aFrom.xyz + aFly.xyz * (1.0 - exp(-3.2 * age)) / 3.2 + vec3(0.0, 0.7 * age, 0.0) + q * size;
            vN = position; vW = p; vC = aTone.rgb;
            vec4 m = viewMatrix * vec4(p, 1.0);
            if (-m.z < 3.2 + size) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vC;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
            vec3 light = uMoonColor * (0.35 + 0.65 * dot(N, uMoonDir)) * 0.85 + ambientLight(N) * 1.5;
            vec3 c = vC * (light + 0.18 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0));
            gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  burst({ position, count, colors, size = 0.5, spread = 5, radius = 0.6, life = 1, lift = 0.5 }: Puff): void {
    const now = G.uTime.value;
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * TAU;
      const up = Math.random();
      const m = spread * (0.35 + 0.65 * Math.random());
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      this.from.setXYZW(k, position.x + dx * radius * Math.random(), position.y + radius * 0.6 * Math.random(), position.z + dz * radius * Math.random(), now - Math.random() * 0.05);
      this.fly.setXYZW(k, dx * m, (0.25 + up) * lift * spread, dz * m, life * (0.6 + 0.7 * Math.random()));
      this.color.set(colors[Math.floor(Math.random() * colors.length)] as string);
      this.tone.setXYZW(k, this.color.r, this.color.g, this.color.b, size * (0.5 + 0.8 * Math.random()));
    }
    for (const each of [this.from, this.fly, this.tone]) each.needsUpdate = true;
    this.until = Math.max(this.until, now + life * 1.4);
    this.mesh.visible = true;
  }

  update(): void {
    if (this.mesh.visible && G.uTime.value > this.until) this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
