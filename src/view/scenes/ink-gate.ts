import * as THREE from 'three';

import { fbm } from '../../core/noise';
import type { Flight } from '../../game/flight';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { transform } from '../scatter';
import { dress, surface } from '../surface';
import { Copies } from './copies';
import type { Site } from './ink-banks';
import { type Drops, GLSL_LACQUER } from './ink-flow';
import { BRASS, WHITE, wrapped } from './ink-kit';
import { whole } from './ink-melt';
import { china, polish } from './ink-print';
import type { Ink } from './ink-river';
import { type Bench, build, forge } from './town-kit';

/**
 * The beginning: the courtyard behind the library, and at its end an inkwell of porcelain as large as a house. A few
 * mosquitoes pull at it until it falls, and the first ink runs down the dry bed of the river.
 */

/** Where the courtyard ends and the bed of the river begins. */
export const SOURCE = 186;
/** The library stands so far behind the start. */
const HOUSE = 62;
/** Middle of its foot, height, radius of its belly, and in which direction it falls (right, forwards). */
const POT = { s: 203, x: -52, tall: 31, radius: 14.2, foot: 10.1, fall: [0.86, 0.51] } as const;
/** Seconds it takes to fall. */
const FALL = 1.08;
/** How fast the first ink runs, and how much faster every second. */
const RACE = [34, 15] as const;
const PULLERS = 6;

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;

/** The inkwell is drawn 24 high and then made larger. */
const SIZE = POT.tall / 24;
/** Its outline from the lip down: radius and height. */
const OUTLINE = [[4.9, 23.2], [6.4, 24], [7, 23.4], [6.6, 22.4], [5.3, 21.2], [5.1, 19.8], [6.6, 18.2], [9, 15.8], [10.7, 12.2], [11, 8.4], [10.2, 4.4], [8.4, 1.4], [7.8, 0]] as const;

/** Light in the courtyard: between the wings the hall behind the hero shines out to the inkwell. */
const WINDOW = tones('#ffb45a', '#ffd48a', '#2a3568');
const LEATHER = tones('#8c2f3a', '#30487c', '#2f5a4c', '#8a5a30', '#5c3a70');
const STONE = tones('#b4a8bc', '#d8ccd8', '#8a80a0');

/** A wing of the library: 46 long, 38 high, its front to +Z. Its pilasters are the backs of books. */
const wing = (site: Site, k: number): string =>
  forge(site.assets, `ink_wing_${k}`, (bench) => {
    const [stone, window, cloth, gold, roof] = [bench('stone'), bench('window'), bench('cloth'), bench('gold'), bench('roof')];
    stone.board(-23, 23, [-3, -3], [33, 33], 0, 12, STONE[0] as Tone, 0.2);
    for (const [y, out, tall] of [[33.6, 1.8, 2], [17, 0.9, 1.1], [0.6, 1.2, 2.4]] as const) stone.beam([-23.4, y, out * 0.4], [23.4, y, out * 0.4], tall, out * 2, STONE[1] as Tone, 0.18);
    roof.quad([[-24, 34.4, 2], [24, 34.4, 2], [24, 44, -6], [-24, 44, -6]], ROOF, [0.8, 0.8, 1.1, 1.1]);
    roof.quad([[24, 34.4, -14], [-24, 34.4, -14], [-24, 44, -6], [24, 44, -6]], ROOF, 0.8);
    for (let i = 0; i < 4; i++) {
      const x = -17.2 + i * 11.5;
      for (const [y, h] of [[3.4, 9.4], [19.4, 10]] as const) {
        const lit = (i * 3 + k + (y > 10 ? 1 : 0)) % 4 !== 0;
        const line: Point[] = [[x - 2.5, y, 0.16], [x + 2.5, y, 0.16], ...Array.from({ length: 7 }, (_, j): Point => [x + Math.cos((j / 6) * Math.PI) * 2.5, y + h - 2.5 + Math.sin((j / 6) * Math.PI) * 2.5, 0.16])];
        const middle = window.vertex(x, y + h * 0.5, 0.16, 0, 0, 1, 0, 0, WINDOW[lit ? 1 : 2] as Tone);
        const rim = line.map(([px, py, pz]) => window.vertex(px, py, pz, 0, 0, 1, 0, 0, WINDOW[lit ? 0 : 2] as Tone, lit ? 1 : 0.7));
        rim.forEach((p, j) => window.triangle(middle, p, rim[(j + 1) % rim.length] as number));
        stone.tube(line, 0.42, 5, STONE[1] as Tone, { closed: true });
        stone.beam([x, y, 0.3], [x, y + h, 0.3], 0.3, 0.3, STONE[2] as Tone, 0.03);
        for (const v of [0.34, 0.66]) stone.beam([x - 2.4, y + h * v, 0.3], [x + 2.4, y + h * v, 0.3], 0.26, 0.26, STONE[2] as Tone, 0.03);
      }
    }
    for (let i = 0; i < 5; i++) {
      const [x, tone] = [-22 + i * 11, LEATHER[(i + k) % LEATHER.length] as Tone];
      cloth.lathe([x, 1.8, -0.4], [0, 1, 0], [[0, 1.9], [30.6, 1.9]], 12, tone);
      for (const y of [6, 14, 26]) {
        cloth.lathe([x, y, -0.4], [0, 1, 0], [[-0.5, 1.9], [-0.3, 2.2], [0.3, 2.2], [0.5, 1.9]], 12, tone);
        for (const d of [-0.95, 0.95]) gold.lathe([x, y + d, -0.4], [0, 1, 0], [[-0.14, 1.94], [0.14, 1.94]], 12, BRASS[1] as Tone);
      }
      gold.lathe([x, 20.4, 1.5], [0, 0, 1], [[0, 1.1], [0.12, 1.05], [0.14, 0.72], [0.1, 0.001]], 14, BRASS[1] as Tone);
    }
  });
const ROOF = new THREE.Color('#7c4a5c');

/** A balustrade of the courtyard, 24 long. */
const rail = (site: Site): string =>
  forge(site.assets, 'ink_rail', (bench) => {
    const stone = bench('stone');
    stone.beam([-12, 0.5, 0], [12, 0.5, 0], 1, 1.8, STONE[2] as Tone, 0.12);
    stone.beam([-12, 4.7, 0], [12, 4.7, 0], 0.9, 2, STONE[1] as Tone, 0.15);
    for (let i = 0; i < 10; i++) stone.lathe([-10.8 + i * 2.4, 1, 0], [0, 1, 0], [[0, 0.5], [0.4, 0.5], [0.9, 0.34], [1.5, 0.62], [2.3, 0.4], [3, 0.36], [3.3, 0.55]], 8, STONE[0] as Tone);
    stone.board(-13.2, -10.9, [0, 0], [6.2, 6.2], 1.3, 2.6, STONE[0] as Tone, 0.15);
  });

/** The floor of the courtyard: broad steps that go down with the way, each lower than the way needs. */
function floor(level: (s: number) => number): THREE.Mesh {
  const m = new Mesher();
  const [wide, deep] = [54, 31];
  const tone = new THREE.Color();
  for (let s = -HOUSE + 4; s < SOURCE - 1; s += deep) {
    const end = Math.min(SOURCE, s + deep);
    const y = level(Math.max(0, end)) + 0.35;
    const before = level(Math.max(0, s)) + 0.35;
    const columns = 12;
    for (let i = 0; i < columns; i++) {
      const [x0, x1] = [-wide + (i / columns) * wide * 2, -wide + ((i + 1) / columns) * wide * 2];
      const light = 0.82 + 0.3 * Math.exp(-(((x0 + x1) / 26) ** 2));
      tone.copy(STONE[0] as Tone).multiplyScalar(0.95 + 0.1 * fbm(x0 * 0.07, s * 0.05, 2, 2));
      m.quad([[x0, y, -s], [x1, y, -s], [x1, y, -end], [x0, y, -end]], tone, [light, light, light * 0.94, light * 0.94], [x0, -s]);
      m.quad([[x0, y, -end + 0.01], [x1, y, -end + 0.01], [x1, y, -end], [x0, y, -end]], tone, 1.2);
      if (before > y + 0.02) m.quad([[x1, y, -s], [x0, y, -s], [x0, before, -s], [x1, before, -s]], STONE[1] as Tone, 0.75);
    }
  }
  // The edge towards the river bed.
  const y = level(SOURCE) + 0.35;
  m.quad([[wide, y - 3, -SOURCE], [-wide, y - 3, -SOURCE], [-wide, y, -SOURCE], [wide, y, -SOURCE]], STONE[1] as Tone, [0.4, 0.4, 0.9, 0.9]);
  const mesh = new THREE.Mesh(m.geometry(), surface('cobble'));
  mesh.userData.own = true;
  return mesh;
}

/** A thick stream of ink along points in world space. `uReach`: how far it has come (0 to 1). */
function stream(points: readonly THREE.Vector3[], radii: readonly number[]): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const m = new Mesher();
  const line = new THREE.CatmullRomCurve3([...points]).getPoints(28);
  m.tube(line.map((p): Point => [p.x, p.y, p.z]), (t) => {
    const at = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(at));
    return lerp(radii[i] as number, radii[i + 1] as number, at - i);
  }, 22, WHITE, { caps: true });
  const g = m.geometry();
  const long = new THREE.CatmullRomCurve3([...points]).getLength();
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uReach: { value: 0 }, uLong: { value: long } },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime; uniform sampler2D uNoise; varying vec3 vW, vN; varying vec2 vT;
        void main() {
          float along = -uv.y, w = texture2D(uNoise, vec2(uv.x * 0.02, along * 0.03 - uTime * 0.9)).r - 0.5;
          vec4 p = modelMatrix * vec4(position + normal * (w * 1.5 + 0.25 * sin(along * 0.8 - uTime * 13.0)), 1.0);
          vW = p.xyz; vN = normalize(mat3(modelMatrix) * normal); vT = vec2(uv.x, along); gl_Position = projectionMatrix * (viewMatrix * p);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN; varying vec2 vT; uniform float uReach, uLong;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        ${GLSL_LACQUER}
        float strands(vec2 p) { return texture2D(uNoise, vec2(p.x * 0.05, p.y * 0.012 - uTime * 0.55)).r * 1.4 + texture2D(uNoise, vec2(p.x * 0.14, p.y * 0.03 - uTime * 0.9)).g * 0.5; }
        void main() {
          if (vT.y > uReach * (uLong + 6.0)) discard;
          float h = strands(vT), d = strands(vT + vec2(0.4, 0.0)) - h;
          vec3 N = normalize(vN), across = normalize(cross(N, vec3(0.0, 1.0, 0.001)));
          N = normalize(N - across * d * 1.6);
          if (!gl_FrontFacing) N = -N;
          vec3 c = lacquer(vW, N, 0.25 + 0.6 * smoothstep(1.15, 0.6, h), vec4(0.0));
          c += vec3(0.2, 0.3, 1.0) * pow(1.0 - abs(dot(N, normalize(cameraPosition - vW))), 2.0) * 0.5;
          gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
        }`,
    }),
  );
  mesh.userData.own = true;
  mesh.visible = false;
  return mesh;
}

const LINE = new THREE.Color('#e05a50');

export class Gate {
  private readonly group = new THREE.Group();
  /** Turns around the edge on which it falls. */
  private readonly hinge = new THREE.Group();
  private readonly pour: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bugs: Copies;
  private readonly ropes: THREE.Mesh[] = [];
  private readonly axis = new THREE.Vector3();
  private readonly mouth = new THREE.Vector3();
  private readonly fall = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  private readonly o = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  /** Seconds since it began to fall, and since the ink came out; -1 = not yet. */
  private tipped = -1;
  private gushed = -1;
  private wobble = 0;

  constructor(
    private readonly site: Site,
    private readonly ink: Ink,
    private readonly drops: Drops,
  ) {
    const { assets } = site;
    const y = site.ink(0) + 0.35;
    const house = transform(0, y + 8.1, HOUSE, Math.PI, 1);
    site.add('library_back', 1, house, { variant: '' });
    for (const x of [-21.5, 21.5]) site.lamp(new THREE.Vector3(x, y + 19, HOUSE - 6), '#ffb866', 46, 1.7, 0.05, 9);
    site.lamp(new THREE.Vector3(0, y + 18, HOUSE - 12), '#ffc070', 74, 1.9, 0, 0);
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        const s = -14 + i * 47;
        site.add(wing(site, i + (side > 0 ? 2 : 0)), Math.max(1, s), transform(side * 47, site.ink(Math.max(0, s)) + 0.2, -s, (-side * Math.PI) / 2, 1), { variant: polish() });
        site.lamp(new THREE.Vector3(side * 38, site.ink(Math.max(0, s)) + 12, -s), '#ffb45a', 34, 1.1, 0, 0);
      }
      for (let i = 0; i < 3; i++) site.add(rail(site), 118 + i * 24, transform(side * 46, site.ink(118 + i * 24) + 0.3, -(118 + i * 24), Math.PI / 2, 1), { variant: '' });
    }
    for (const x of [22, 46]) site.add(rail(site), SOURCE - 2, transform(x, site.ink(SOURCE) + 0.3, -SOURCE + 2, 0, 1), { variant: '' });
    this.group.add(floor((s) => site.ink(s)));

    // It falls over the edge of its foot that lies in the direction of the fall.
    const [fx, fz] = POT.fall;
    this.fall.set(fx, 0, -fz);
    this.axis.set(-fz, 0, -fx).normalize();
    const base = site.ink(SOURCE) + 0.4;
    this.hinge.position.set(POT.x + fx * POT.foot, base, -POT.s - fz * POT.foot);
    const pot = whole(build((bench: Bench) => {
      wrapped(bench('cloth'), OUTLINE, 48);
      bench('skin').lathe([0, 23.2, 0], [0, 1, 0], [[0, 4.9], [-0.9, 4.7], [-1.6, 0.01]], 28, DEEP);
      bench('gold').lathe([0, 21.5, 0], [0, 1, 0], [[-0.5, 5.2], [-0.4, 5.6], [0.4, 5.6], [0.5, 5.3]], 32, BRASS[1] as Tone);
      // The lid hangs on its hinge: somebody has left it open.
      bench('gold').lathe([-9.6, 28.6, 0], [0.72, 0.7, 0], [[0, 0.01], [0.1, 6.4], [0.7, 6.6], [1.4, 5.8], [2.6, 3.2], [3, 1.2], [3.4, 1.5], [4.4, 1.2], [4.8, 0.01]], 28, BRASS[1] as Tone);
      bench('gold').beam([-6.9, 23.2, 0], [-7.6, 25.4, 0], 1.6, 1, BRASS[0] as Tone, 0.1);
    }), china());
    pot.position.set(-fx * POT.foot, 0, fz * POT.foot);
    pot.scale.setScalar(SIZE);
    this.hinge.add(pot);
    // Three steps, on which it has stood for two hundred years.
    const steps = dress(build((bench) => {
      for (const [r, h] of [[18, 0], [15.6, 0.9], [13.2, 1.8]] as const) bench('stone').lathe([0, -3, 0], [0, 1, 0], [[0, r], [h + 1.6, r], [h + 1.9, r - 0.3], [h + 1.9, 0.01]], 40, STONE[1] as Tone);
    }));
    steps.position.set(POT.x, base - 1.9, -POT.s);
    this.group.add(this.hinge, steps);

    // Where the mouth lies in the end, and from there down into the bed.
    this.mouth.copy(this.hinge.position).addScaledVector(this.fall, POT.tall).setY(base + POT.foot);
    const down = site.ink(SOURCE + 20);
    const at = (d: number, up: number): THREE.Vector3 => this.mouth.clone().addScaledVector(this.fall, d).setY(up);
    this.pour = stream([at(-6, base + POT.foot), at(0, base + POT.foot), at(4.6, base + POT.foot - 1.7), at(8.2, base + 3.4), at(9.8, down - 0.4), at(10.6, down - 2)], [4.8, 5.8, 5.4, 4.7, 5.8, 9]);
    this.group.add(this.pour);
    this.bugs = Copies.actors(assets, 'mosquito', PULLERS);
    this.group.add(this.bugs.group);
    for (let i = 0; i < PULLERS; i++) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 5, 1, true).translate(0, 0.5, 0), gearRope());
      rope.userData.own = true;
      rope.frustumCulled = false;
      this.ropes.push(rope);
      this.group.add(rope);
    }
    site.stand(this.group, 0, SOURCE + 60, 600);
    site.lamp(new THREE.Vector3(POT.x + 24, base + 26, -POT.s + 30), '#cfdcff', 60, 1.6, 0, 0);
    ink.uniforms.uFront.value = SOURCE - 40;
  }

  /** Is there any ink yet? Before, nothing has to be mirrored. */
  get flows(): boolean {
    return this.gushed >= 0;
  }

  cue(name: string): void {
    if (name === 'tip' && this.tipped < 0) this.tipped = 0;
    else if (name === 'gush' && this.gushed < 0) this.gush();
  }

  private gush(): void {
    this.gushed = 0;
    this.tipped = Math.max(this.tipped, FALL);
    const now = G.uTime.value;
    const { drops, mouth, fall } = this;
    drops.burst({ position: mouth, count: 90, velocity: this.p.copy(fall).multiplyScalar(17).setY(5), spread: 13, radius: 3.4, size: 0.85, life: 1.9, gravity: 24 }, now);
  }

  update(dt: number, flight: Flight): void {
    const { s } = flight;
    if (s > SOURCE + 330) {
      // Whoever comes later finds a river that has always been there.
      if (this.ink.uniforms.uFront.value < 1e5 && s > 700) this.ink.uniforms.uFront.value = 1e6;
      if (this.gushed < 0) this.gushed = 60;
    }
    if (this.gushed < 0 && s > SOURCE) this.gush();
    if (this.tipped >= 0) this.tipped += dt;
    if (this.gushed >= 0) {
      this.gushed += dt;
      const t = this.gushed;
      this.ink.uniforms.uFront.value = Math.max(this.ink.uniforms.uFront.value, t > 9 ? 1e6 : SOURCE + 4 + RACE[0] * t + RACE[1] * t * t);
    }
    if (s > SOURCE + 330) return;
    const time = G.uTime.value;
    const { tipped, gushed } = this;
    // It trembles, stands on its edge for a moment, and then nobody can hold it.
    this.wobble = damp(this.wobble, tipped < 0 ? smoothstep(s, 14, 70) : 0, 4, dt);
    const lean = this.wobble * (0.055 + 0.045 * Math.sin(time * 5.1));
    const k = clamp(tipped / FALL, 0, 1);
    const after = tipped - FALL;
    const angle = tipped < 0 ? lean : lean + (Math.PI / 2 - lean) * k ** 2.7 - (after > 0 ? 0.07 * Math.exp(-after * 3.4) * Math.abs(Math.sin(after * 9)) : 0);
    this.hinge.quaternion.setFromAxisAngle(this.axis, angle);
    if (after > 0 && after - dt <= 0) this.thud(time);
    this.pour.visible = gushed >= 0;
    if (gushed >= 0) {
      (this.pour.material.uniforms.uReach as THREE.IUniform<number>).value = Math.min(1, gushed / 0.45);
      if (Math.random() < dt * 9) {
        this.p.copy(this.mouth).addScaledVector(this.fall, 10).setY(this.site.ink(SOURCE + 20));
        this.ink.drop(this.p.x + (Math.random() - 0.5) * 8, this.p.z + (Math.random() - 0.5) * 8, 1.5, time);
        this.drops.burst({ position: this.p, count: 8, spread: 11, radius: 5, size: 0.6, life: 1.3 }, time);
      }
    }
    this.pull(time);
  }

  /** It has hit the ground: dust, and everybody jumps. */
  private thud(now: number): void {
    this.p.copy(this.hinge.position).addScaledVector(this.fall, 10).setY(this.site.ink(SOURCE) + 1);
    this.drops.burst({ position: this.p, count: 24, spread: 12, radius: 6, size: 0.5, life: 1.4 }, now);
  }

  /** The mosquitoes, each on its rope. When it falls they are gone, very pleased with themselves. */
  private pull(time: number): void {
    const { bugs, hinge, fall, p, q, o } = this;
    bugs.begin();
    this.ropes.forEach((rope, i) => {
      const gone = this.tipped < 0 ? 0 : Math.max(0, this.tipped - 0.2 - i * 0.05);
      const heave = 1.6 * Math.max(0, Math.sin(time * 3.4 + i * 0.5));
      // From the neck of the inkwell outwards, in a fan.
      const spread = (i - (PULLERS - 1) / 2) * 0.2;
      q.set(-hinge.position.x + POT.x, 20.6 * SIZE, -hinge.position.z - POT.s).applyQuaternion(hinge.quaternion).add(hinge.position);
      p.copy(fall).applyAxisAngle(o.set(0, 1, 0), spread).multiplyScalar(29 + heave + (i % 2) * 5).add(hinge.position);
      p.y += 24 + (i % 3) * 3.6 + 0.7 * Math.sin(time * 6 + i * 2);
      p.x += gone * gone * 16 * (i % 2 ? 1 : 0.4) + gone * 6;
      p.y += gone * 11 + 3 * Math.sin(gone * 7 + i);
      p.z -= gone * gone * 20;
      const free = gone > 0;
      rope.visible = !free;
      if (!free) {
        o.subVectors(p, q);
        const long = o.length();
        rope.position.copy(q);
        rope.quaternion.setFromUnitVectors(UP, o.divideScalar(long));
        rope.scale.set(1, long, 1);
      }
      if (gone > 3) return;
      // They look back at what they pull: heads towards it, or towards where they flee.
      const yaw = free ? Math.atan2(1, -2) : Math.atan2(-fall.x, -fall.z) + spread;
      this.m.compose(p, quaternion.setFromEuler(euler.set(free ? -0.4 : -0.55 + 0.25 * Math.sin(time * 3.4 + i * 0.5), yaw, 0.2 * Math.sin(time * 5 + i), 'YXZ')), scale.setScalar(4));
      bugs.add(this.m);
    });
    bugs.end();
  }

  dispose(): void {
    this.bugs.dispose();
    this.pour.material.dispose();
  }
}

const DEEP = new THREE.Color('#05061c');
const UP = new THREE.Vector3(0, 1, 0);
const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const scale = new THREE.Vector3();

/** Red string. */
function gearRope(): THREE.ShaderMaterial {
  const material = surface('skin', 'ink-rope');
  (material.uniforms.uTint as THREE.IUniform<THREE.Color>).value.copy(LINE);
  return material;
}
