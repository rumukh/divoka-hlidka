import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import { GLSL_HAZE, GLSL_SHARED, shared } from '../../globals';
import type { Point, Tone } from '../../mesher';
import { Scatter, transform } from '../../scatter';
import { materialName, type MoonShadow, useClimate } from '../../surface';
import { fuse } from '../fuse';
import { group, type PieceMaker } from '../pieces';
import { tone } from '../shapes';
import { inPicture } from '../town';
import { SNOWY } from '../winter-trees';
import { bow, flame, shines } from './eve-kit';
import { type Bulb, Bulbs, GAY, WARM } from './eve-lights';
import { star } from './eve-things';
import { type Bench, box, BRASS, CREAM, curved, each, GAY as PAINT, made, mix, nth, OAK, RED, ring, TAU } from './lodge-kit';

/** The big Christmas tree on the square: floors of boughs, candles, stars of straw, and lights that come on from below to the top. */

/** A floor of the tree: how far its boughs reach, and how high above the ground one stands on them. */
export interface Floor {
  r: number;
  top: number;
}

const GREEN = ['#ffffff', '#e6f2dc', '#d8ecd8', '#f0f4d8'] as const;
const DEEP = tone('#1b4a30');
const STRAW = [tone('#f2c65a'), tone('#ffdc84'), tone('#d8a03c')] as const;

/** One bough of a spruce, with needles as green as in a wood; it lies along +Z. `snow`: with a load on it. */
function boughOf(assets: Assets, snow: boolean): string {
  const name = snow ? 'eve bough snow' : 'eve bough';
  if (assets.has(name)) return name;
  const root = new THREE.Group();
  for (const { geometry, material, matrix } of assets.parts(SNOWY.bough)) {
    const kind = materialName(material);
    if (kind === 'snowcap' && !snow) continue;
    let g = geometry;
    if (kind === 'leaf') {
      g = geometry.clone();
      const color = g.getAttribute('color').clone();
      for (let i = 0; i < color.count; i++) color.setXYZ(i, color.getX(i) * 1.5, color.getY(i) * 2.1, color.getZ(i) * 1.5);
      g.setAttribute('color', color);
      g.userData.shared = true;
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.applyMatrix4(matrix);
    root.add(mesh);
  }
  assets.register(name, root);
  return name;
}

/** A star of straw with eight points, `r` large, that looks to +Z. */
function strawStar(bench: Bench, x: number, y: number, z: number, r: number): void {
  const m = bench('gold');
  for (const i of each(8)) {
    const a = (i / 8) * TAU + 0.2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const long = i % 2 ? r * 0.72 : r;
    for (const k of [-1, 0, 1]) m.beam([x, y, z + k * 0.02], [x + c * long - s * k * r * 0.16, y + s * long + c * k * r * 0.16, z], r * 0.055, r * 0.04, nth(STRAW as readonly Tone[], i + k + 1), 0.004);
  }
  bench('cloth').lathe([x, y, z - 0.05], [0, 0, 1], [[0, 0.001], [0, r * 0.16], [0.14, r * 0.16], [0.16, 0.001]], 10, RED[1] as Tone);
}

/** Small things that hang on the boughs all around. */
const ORNAMENTS = 6;
function ornament(assets: Assets, kind: number): string {
  const name = `eve ornament ${kind}`;
  if (assets.has(name)) return name;
  const root = made((bench) => {
    if (kind === 0) strawStar(bench, 0, -1.3, 0, 1.25);
    else if (kind === 1 || kind === 2 || kind === 5) glass(bench, 0, -1.15, 0, 0.78, nth([PAINT[0], PAINT[1], PAINT[2]] as Tone[], kind));
    else if (kind === 3) {
      // A heart of gingerbread.
      const m = bench('cloth');
      const heart = each(20).map((i): Point => {
        const a = (i / 20) * TAU;
        return [0.075 * 16 * Math.sin(a) ** 3 * 0.66, -1.2 + 0.066 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.8, 0.12];
      });
      for (const s of [1, -1]) {
        const first = m.vertex(0, -1.15, 0.14 * s, 0, 0, s, 0, 0, tone('#a8622c'), 1.1);
        const rim = heart.map(([x, y]) => m.vertex(x, y, 0.12 * s, 0, 0, s, x, y, tone('#8a4a1e')));
        rim.forEach((v, i) => (s > 0 ? m.triangle(first, rim[(i + 1) % 20] as number, v) : m.triangle(first, v, rim[(i + 1) % 20] as number)));
      }
      m.tube(heart, 0.07, 5, tone('#fff4e4'), { closed: true });
    } else {
      // A little bell.
      bench('gold').lathe([0, -1.7, 0], [0, 1, 0], curved([[0, 0.62], [0.1, 0.56], [0.5, 0.4], [0.9, 0.32], [1.1, 0.18], [1.18, 0.001]]), 14, BRASS[1] as Tone);
      bench('gold').ball(0, -1.74, 0, 0.17, BRASS[2] as Tone, 8, 6);
    }
    bench('cloth').tube([[0, -0.3, 0], [0, 0.1, 0]], 0.03, 4, STRAW[1]);
  });
  assets.register(name, root);
  return name;
}

/** A ball of glass with a cap of brass and a light on its side. */
function glass(bench: Bench, x: number, y: number, z: number, r: number, color: Tone): void {
  const m = bench('skin');
  const dark = color.clone().multiplyScalar(0.55);
  m.lathe([x, y - r, z], [0, 1, 0], each(13).map((i): [number, number] => [r - r * Math.cos((i / 12) * Math.PI), Math.max(0.001, r * Math.sin((i / 12) * Math.PI))]), 20, (t) => (t < 0.3 ? dark : color));
  bench('gold').lathe([x, y + r * 0.94, z], [0, 1, 0], [[0, r * 0.26], [r * 0.2, r * 0.26], [r * 0.24, 0.001]], 10, BRASS[1] as Tone);
  for (const [a, b, size] of [[-0.42, 0.42, 0.2], [-0.28, 0.6, 0.09]] as const) bench('cloth').ball(x + a * r, y + b * r, z + r * Math.sqrt(Math.max(0, 1 - a * a - b * b)) * 0.97, [r * size, r * size, r * 0.03], CREAM[3] as Tone, 8, 6);
}

/** A thick candle in its holder; it stands at (x, y, z). */
function holder(bench: Bench, x: number, y: number, z: number, tall: number, r: number): void {
  bench('gold').lathe([x, y, z], [0, 1, 0], [[0, 0.001], [0, r * 1.5], [r * 0.4, r * 2.3], [r * 0.6, r * 2.3], [r * 0.4, r * 1.3], [r * 0.9, r * 1.2]], 12, BRASS[1] as Tone);
  bench('cloth').lathe([x, y + r * 0.5, z], [0, 1, 0], [[0, r * 1.05], [tall * 0.96, r], [tall, r * 0.8], [tall - 0.04, 0.001]], 10, CREAM[1] as Tone, (t, a) => 1 + 0.1 * Math.max(0, Math.sin(a * 3)) * t);
}

/** Light around something: with rays that turn slowly, or a soft glow in front of it that only shows from far away. */
function halo(size: number, rays = true): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    name: 'film',
    uniforms: { ...shared(), uPower: { value: 0 }, uSize: { value: size }, uRays: { value: rays ? 1 : 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uSize, uRays; varying vec2 vP; varying float vSeen;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      void main() {
        vP = position.xy * 2.0;
        vec4 w = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 ray = w.xyz - cameraPosition;
        float d = length(ray);
        // Right below it the light must not blind anybody.
        vSeen = sqrt(max(1.0 - hazeAmount(cameraPosition, ray / d, d), 0.0)) * mix(smoothstep(45.0, 170.0, d), mix(0.22, 1.0, smoothstep(9.0, 40.0, d)), uRays);
        vec4 m = viewMatrix * w;
        m.xy += vP * uSize;
        m.z += mix(20.0, 1.5, uRays);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vSeen; uniform float uPower, uTime, uRays;
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x);
        float rays = 0.5 + 0.5 * sin(a * 8.0 + uTime * 0.35) * sin(a * 5.0 - uTime * 0.22 + 1.0);
        float soft = pow(max(1.0 - r, 0.0), 2.4);
        float k = soft * (0.42 + 0.5 * rays) + exp(-r * r * 60.0) * 0.8;
        vec3 color = mix(vec3(1.0, 0.56, 0.2) * pow(max(1.0 - r, 0.0), 1.7), vec3(1.0, 0.78, 0.36) * k, uRays);
        gl_FragColor = vec4(color * uPower * vSeen, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.renderOrder = 42;
  mesh.frustumCulled = false;
  return mesh;
}

export class BigTree {
  readonly root = new THREE.Group();
  /** Everything that shines, in the order from below to the top. */
  private readonly bulbs: Bulbs;
  private readonly star = new THREE.Group();
  private readonly glow = halo(17);
  private readonly aura = halo(46, false);
  /** How much of it is lit, 0 to 3, and the star; and where they are going. */
  private lit = 0;
  private shine = 0;
  goal = 0;
  bright = 0;

  /** `floors` from below to the top; the platform under the star is at the height `top`. `light`: fewer, larger boughs. */
  constructor(assets: Assets, floors: readonly Floor[], private readonly top: number, shadow: MoonShadow | null, light = false) {
    useClimate({ clear: true });
    const random = new Random('big tree');
    const boughs = new Scatter(assets, 1e6, 1e6, 1e6);
    const lights: Bulb[] = [];
    const [bare, snowy] = [boughOf(assets, false), boughOf(assets, true)];
    const stage = (y: number): number => (y < 20 ? 1 : y < 36 ? 2 : 3);
    const colour = (i: number): string => (i % 4 ? WARM : nth(GAY, i / 4));
    let n = 0;
    /** A ring of boughs whose tips reach `r` at the height `y`, hanging down by `low`. */
    const wreath = (r: number, y: number, low: number, load: number, dense = 2.1): void => {
      const count = Math.max(7, Math.round((r * TAU) / dense / (light ? 1.6 : 1)));
      const off = random.range(0, 1);
      for (const i of each(count)) {
        const a = ((i + off) / count) * TAU + random.range(-0.04, 0.04);
        const size = Math.min(1.12, Math.max(0.42, r / 5.6)) * random.range(0.9, 1.1) * (light ? 1.3 : 1);
        const long = 5.2 * size;
        const tilt = low + random.range(-0.08, 0.08);
        const from = r - long * Math.cos(tilt);
        const [c, s] = [Math.sin(a), Math.cos(a)];
        const start = y + long * Math.sin(tilt) * 0.8;
        boughs.add(random.next() < load ? snowy : bare, 0, transform(c * from, start, s * from, a, size, tilt), { color: new THREE.Color(random.pick(GREEN)) });
        if (random.next() < 0.6) lights.push({ at: new THREE.Vector3(c * (r + 0.1), y - 0.15 - 0.25 * low, s * (r + 0.1)), color: colour(n++), size: 1.15, stage: stage(y) });
        if (random.next() < 0.34) {
          const back = random.range(1.4, 3) * size;
          lights.push({ at: new THREE.Vector3(c * (r - back), y + Math.sin(tilt) * back + 0.2, s * (r - back)), color: colour(n++), size: 0.95, stage: stage(y) });
        }
      }
    };
    const core = made((bench) => {
      const bark = bench('bark');
      bark.lathe([0, -1, 0], [0, 1, 0], [[0, 2.7], [2, 2.2], [20, 1.7], [42, 1], [top - 1, 0.5]], 14, OAK[2] as Tone, (_t, a) => 1 + 0.06 * Math.sin(a * 5));
      const dark = bench('moss');
      floors.forEach(({ r, top: y }, i) => {
        const next = floors[i + 1];
        const above = next ? next.top - 1.6 : top - 2;
        const inner = next ? next.r : r * 0.62;
        // The dark inside of the tree, and a bed of needles on which one can stand.
        dark.lathe([0, y - 0.1, 0], [0, 1, 0], [[0, Math.max(0.8, inner - 2)], [(above - y) * 0.55, Math.max(0.7, inner - 2.8)], [above - y, next ? Math.max(0.6, inner - 1.7) : 0.6]], 34, DEEP, (_t, a) => 1 + 0.03 * Math.sin(a * 17));
        dark.lathe([0, y - 1.3, 0], [0, 1, 0], [[0, r - 3.4], [0.7, r - 1.2], [1.12, r - 0.7], [1.22, r - 1.5], [1.26, Math.max(0.5, inner - 3)]], 60, (t) => (t < 0.4 ? DEEP : tone('#2f5a38')), (t, a) => 1 + (t < 0.5 ? 0.025 * Math.sin(a * 23) + 0.02 * Math.sin(a * 41) : 0));
      });
    });
    floors.forEach(({ r, top: y }, i) => {
      const below = i > 0 ? (floors[i - 1] as Floor).top : 0;
      wreath(r + 0.5, y - 0.5, 0.12, 0.34);
      wreath(r + 0.1, y - 1.7, 0.42, 0);
      wreath(r - 0.9, y - 3.2, 0.6, 0);
      // Down to the floor below, wider again, so that the whole tree is one cone.
      const deep = y - below;
      const wide = i > 0 ? (floors[i - 1] as Floor).r : r + 2;
      for (let k = 4.8; k < deep - 0.6; k += 1.7) wreath(mix(r - 1.2, Math.min(r + 0.6, wide - 3), k / deep), y - k, 0.66, 0, 2.5);
    });
    // The tip, above the last floor.
    const last = floors[floors.length - 1] as Floor;
    for (const i of each(5)) wreath(mix(last.r - 1.6, 1.3, i / 4), mix(last.top + 3, top - 1.4, i / 4), 0.5, 0.2, 1.7);
    // Candles, stars, balls and bells on the boughs. In front, where she climbs, only a few.
    const candles = made((bench) => {
      floors.forEach(({ r, top: y }, i) => {
        const count = Math.round(r * 0.75);
        for (const k of each(count)) {
          const a = ((k + (i % 2) * 0.5) / count) * TAU + 0.3;
          const [x, z] = [Math.sin(a) * (r - 0.3), Math.cos(a) * (r - 0.3)];
          holder(bench, x, y - 0.4, z, 1.7, 0.26);
          lights.push({ at: new THREE.Vector3(x, y + 1.75, z), color: '#ffb640', size: 2.9, stage: stage(y) });
        }
      });
    });
    // Great stars of gold, each with a light of its own.
    const stars = floors.slice(0, 5).flatMap(({ r, top: y }, i) =>
      each(5 - (i >> 1)).map((k, _, all) => {
        const a = ((k + 0.5 * (i % 2)) / all.length) * TAU + 0.5;
        const out = r - 1.2;
        lights.push({ at: new THREE.Vector3(Math.sin(a) * (out + 0.7), y + 4.2, Math.cos(a) * (out + 0.7)), color: '#ffc850', size: 4.6, stage: stage(y) });
        const one = made((bench) => star(bench, [0, 0, 0], 2.1 - i * 0.16));
        one.position.set(Math.sin(a) * out, y + 4.2, Math.cos(a) * out);
        one.rotation.set(-0.25, a, 0, 'YXZ');
        return one;
      }),
    );
    const hung = new Scatter(assets, 1e6, 1e6, 1e6);
    floors.forEach(({ r, top: y }, i) => {
      const count = Math.round(r * 1.1);
      for (const k of each(count)) {
        const a = ((k + 0.37 * i) / count) * TAU;
        const drop = k % 2 ? 1 : 3.4;
        const out = r + (k % 2 ? 0.7 : -0.6);
        hung.add(ornament(assets, (k * 5 + i) % ORNAMENTS), 0, transform(Math.sin(a) * out, y - drop, Math.cos(a) * out, a, random.range(1, 1.35)));
      }
    });
    for (const scatter of [boughs, hung]) {
      scatter.build(shadow ?? undefined, false, ['bark', 'snowcap', 'gold', 'cloth', 'skin']);
      scatter.update(0);
      inPicture(scatter.group);
    }
    this.root.add(core, fuse(stars, new THREE.Vector3()), candles, boughs.group, hung.group);
    this.crown();
    this.bulbs = new Bulbs(lights, { twinkle: 0.32, far: 0.2 });
    this.aura.position.y = top * 0.42;
    this.root.add(this.bulbs.mesh, this.star, this.aura);
    useClimate({ clear: true, snow: true });
    this.root.name = 'big tree';
  }

  /** The star at its top: of gold, larger than she is. */
  private crown(): void {
    const { star, top } = this;
    star.add(
      made((bench) => {
        const m = bench('gold|star');
        for (const s of [1, -1]) {
          const count = 16;
          const outline = each(count).map((i): Point => {
            const a = (i / count) * TAU + Math.PI / 2;
            const r = i % 2 ? 1.15 : i % 4 ? 2.5 : 3.6;
            return [Math.cos(a) * r, Math.sin(a) * r, 0];
          });
          const middle: Point = [0, 0, 0.75 * s];
          outline.forEach((p, i) => {
            const q = outline[(i + 1) % count] as Point;
            const [a, b] = s > 0 ? [p, q] : [q, p];
            const n = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...middle), new THREE.Vector3(...a))).normalize();
            const tones = i % 2 ? STRAW[1] : STRAW[0];
            m.triangle(...([a, b, middle].map(([x, y, z]) => m.vertex(x, y, z, n.x, n.y, n.z, x, y, tones, 1)) as [number, number, number]));
          });
        }
        bench('wood').tube([[0, -5, 0], [0, -2, 0]], 0.2, 7, OAK[2] as Tone);
      }),
      this.glow,
    );
    star.position.y = top + 5.6;
  }

  update(dt: number, camera: THREE.PerspectiveCamera, now: number): void {
    const { root, star, glow } = this;
    this.lit += Math.sign(this.goal - this.lit) * Math.min(Math.abs(this.goal - this.lit), dt * 0.55);
    this.shine += (this.bright - this.shine) * (1 - Math.exp(-dt * 1.6));
    this.bulbs.stage = this.lit;
    (glow.material.uniforms.uPower as THREE.IUniform<number>).value = this.shine * (1 + 0.1 * Math.sin(now * 2.1));
    glow.visible = this.shine > 0.01;
    (this.aura.material.uniforms.uPower as THREE.IUniform<number>).value = 0.15 * this.lit;
    this.aura.visible = this.lit > 0.01;
    star.rotation.y = 0.16 * Math.sin(now * 0.5);
    // From far away it looks a little larger than it is: everybody can see it.
    const far = Math.hypot(camera.position.x - root.position.x, camera.position.z - root.position.z);
    root.scale.setScalar(1 + 0.5 * THREE.MathUtils.smoothstep(far, 260, 900));
  }

  /** It is there at once: when she starts in the middle of the round. */
  set(lit: number, bright: number): void {
    this.goal = this.lit = lit;
    this.bright = this.shine = bright;
  }

  dispose(): void {
    this.bulbs.dispose();
    for (const { geometry, material } of [this.glow, this.aura]) {
      geometry.dispose();
      material.dispose();
    }
  }
}

// ------------------------------------------------------------------------------- what she climbs on

/** A present under the tree, with a ribbon. */
const present: PieceMaker = (solid, { random }) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const [paper, ribbon] = random.pick([['#c8323a', '#f4d070'], ['#2f62b4', '#f6f0e0'], ['#2f8a5a', '#e8443c'], ['#e8a83a', '#a82a36']] as const);
  return made((bench) => {
    const m = bench('cloth');
    box(m, 0, -tall, 0, 0, w * 2, d * 2, tone(paper), 0.12);
    box(m, 0, -tall + 0.05, 0.05, 0, 0.7, d * 2 + 0.12, tone(ribbon), 0.04);
    box(m, 0, -tall + 0.05, 0.05, 0, w * 2 + 0.12, 0.7, tone(ribbon), 0.04);
    bow(bench, [0, 0.24, 0], 1.5, tone(ribbon), 1.1);
    // Dots like snowballs.
    for (const i of each(12)) bench('cloth').ball(mix(-w + 0.5, w - 0.5, (i * 0.618) % 1), mix(-tall + 0.4, -0.4, (i * 0.37) % 1), d + 0.01, [0.16, 0.16, 0.02], tone(ribbon), 8, 4);
  });
};

/** A gingerbread that lies flat on a bough: a heart, a star or a moon with icing. */
const gingerpad: PieceMaker = (solid, { random }) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const kind = random.int(0, 1);
  return made((bench) => {
    const m = bench('skin');
    const count = kind ? 28 : 40;
    const edge = each(count).map((i): readonly [number, number] => {
      const a = (i / count) * TAU;
      if (kind) return [Math.cos(a) * r * (1.06 + 0.12 * Math.cos(a * 7)), Math.sin(a) * r * (1.06 + 0.12 * Math.cos(a * 7))];
      return [r * 1.12 * Math.sin(a) ** 3, -r * 0.078 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) - r * 0.1];
    });
    const [dough, crust] = [tone('#b06a30'), tone('#7e4419')];
    const middle = m.vertex(0, 0, 0, 0, 1, 0, 0, 0, dough, 1.12);
    const top = edge.map(([x, z]) => m.vertex(x, -0.02, z, 0, 1, 0, x, z, dough, 1));
    const under = edge.map(([x, z]) => m.vertex(x * 0.97, -0.56, z * 0.97, 0, -0.6, 0, x, z, crust, 0.7));
    const side = edge.map(([x, z]) => m.vertex(x * 1.02, -0.26, z * 1.02, x / r, 0, z / r, x, z, crust, 0.95));
    edge.forEach((_, i) => {
      const j = (i + 1) % count;
      const at = (list: readonly number[], k: number): number => list[k] as number;
      m.triangle(middle, at(top, j), at(top, i));
      for (const [a, b] of [[top, side], [side, under]] as const) {
        m.triangle(at(a, i), at(a, j), at(b, i));
        m.triangle(at(a, j), at(b, j), at(b, i));
      }
    });
    // Icing: a wavy line along the edge, dots, and a small star in the middle.
    const ice = bench('cloth');
    const white = tone('#fff6ea');
    ice.tube(edge.map(([x, z], i): Point => [x * (0.86 + 0.03 * (i % 2)), 0.02, z * (0.86 + 0.03 * (i % 2))]), 0.075, 5, white, { closed: true });
    for (const i of each(9)) ice.ball(Math.cos((i / 9) * TAU) * r * 0.58, 0.01, Math.sin((i / 9) * TAU) * r * 0.58, [0.12, 0.05, 0.12], nth(PAINT, i), 8, 4);
    for (const i of each(5)) ice.tube([[0, 0.02, 0], [Math.cos((i / 5) * TAU) * r * 0.34, 0.02, Math.sin((i / 5) * TAU) * r * 0.34]], 0.06, 5, white);
    ribbon(bench, r);
  });
};

/** The ribbon on which an ornament hangs, up into the boughs. */
function ribbon(bench: Bench, r: number): void {
  for (const s of [-1, 1]) bench('cloth').tube([[s * r * 0.8, -0.1, -r * 0.7], [s * r * 0.4, 3.2, -r * 0.95], [0, 6, -r * 1.1]], 0.05, 4, RED[1] as Tone);
}

/** A saucer of brass for a giant candle. The candle has burnt down at the side where she stands. */
const candlepad: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS) * 1.08;
  const s = solid.x < 0 ? -1 : 1;
  return shines(made((bench) => {
    const m = bench('gold');
    m.lathe([0, -0.62, 0], [0, 1, 0], [[0, 0.001], [0, r * 0.4], [0.2, r * 0.86], [0.56, r * 1.02], [0.66, r * 1.02], [0.6, r * 0.9], [0.61, 0.001]], 30, (t) => (t > 0.72 ? BRASS[1] as Tone : BRASS[0] as Tone));
    // The clip that holds it on its bough.
    m.tube([[0, -0.6, -r * 0.2], [0, -1.3, -r * 0.4], [0, -1.1, -r * 0.9]], 0.2, 7, BRASS[2] as Tone);
    holder(bench, s * r * 0.56, 0, -r * 0.5, 3.2, 0.52);
    for (const i of each(5)) bench('cloth').ball(s * r * 0.5 + 0.8 * Math.cos(i * 1.7), 0.02, -r * 0.4 + 0.7 * Math.sin(i * 1.7), [0.3, 0.06, 0.26], CREAM[0] as Tone, 9, 5);
  }), [flame(s * r * 0.56, 3.9, -r * 0.5, 5)]);
};

/** A ball of glass as large as a room, with a level top of frost. It goes up and down on its ribbon. */
const ballpad: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  return made((bench) => {
    const size = r * 1.16;
    glass(bench, 0, -size * 0.98, 0, size, tone('#c4262e'));
    const m = bench('cloth');
    m.lathe([0, -0.42, 0], [0, 1, 0], [[0, size * 0.72], [0.12, size * 0.86], [0.3, size * 0.8], [0.4, size * 0.62], [0.42, 0.001]], 26, tone('#eaf2ff'), (_t, a) => 1 + 0.05 * Math.sin(a * 7));
    // A frieze of snowflakes around its belly.
    for (const i of each(12)) {
      const a = (i / 12) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      for (const k of each(3)) {
        const b = (k / 3) * Math.PI;
        const [u, v] = [Math.cos(b) * 0.34, Math.sin(b) * 0.34];
        const at = (q: number, w: number): Point => [c * size * 1.005 - s * q, -size * 0.98 + w, s * size * 1.005 + c * q];
        bench('cloth').tube([at(-u, -v), at(u, v)], 0.045, 4, tone('#fff4e0'));
      }
    }
    for (const s of [-1, 1]) bench('cloth').tube([[s * r * 0.7, 0, 0], [s * r * 0.6, 5, -0.4], [0, 15, -1.6]], 0.06, 5, tone('#f0c04a'));
  });
};

/** A bell of gold with a leather bow: it rings and throws her up. */
const treebell: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  return made((bench) => {
    const m = bench('gold');
    m.lathe([0, -r * 1.75, 0], [0, 1, 0], curved([[0, r * 1.12], [0.16, r * 1.06], [r * 0.5, r * 0.84], [r * 1.1, r * 0.76], [r * 1.5, r * 0.7], [r * 1.68, r * 0.5], [r * 1.72, 0.001]], 3), 28, (t) => (t < 0.14 || (t > 0.42 && t < 0.52) ? BRASS[3] as Tone : BRASS[1] as Tone));
    m.ball(0, -r * 1.8, 0, r * 0.26, BRASS[2] as Tone, 10, 8);
    // A cushion of red velvet on its top.
    bench('cloth').lathe([0, -0.26, 0], [0, 1, 0], [[0, r * 0.72], [0.1, r * 0.9], [0.22, r * 0.84], [0.27, 0.001]], 26, RED[1] as Tone);
    bow(bench, [0, -r * 0.42, r * 1.02], r * 0.9, tone('#f0c04a'));
  });
};

/** A chain of glass beads to climb. */
const beads: PieceMaker = (solid) => {
  const long = solid.top - solid.bottom;
  const r = solid.halfS;
  return made((bench) => {
    const count = Math.round(long / (r * 1.8));
    for (const i of each(count)) bench('skin').ball(0.08 * Math.sin(i * 1.3), -((i + 0.5) / count) * long, 0, r * 0.98, nth([PAINT[0], PAINT[1], PAINT[2], PAINT[6]] as Tone[], i), 14, 10);
    bench('cloth').tube([[0, 0.3, 0], [0, -long, 0]], 0.05, 4, STRAW[1]);
  });
};

/** The platform below the star: boards on the last boughs, with a rail of golden rope behind. */
const starfloor: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  return made((bench) => {
    const wood = bench('wood');
    for (const i of each(6)) {
      const x = mix(-r * 0.86, r * 0.86, i / 5);
      const half = Math.sqrt(Math.max(0.2, 1.08 - (x / r) ** 2)) * r;
      box(wood, x, -0.34, 0, 0, (r * 2 * 0.86) / 5 - 0.04, half * 2, nth(OAK, i * 3), 0.08, i);
    }
    bench('gold').tube(ring(0, -0.1, 0, r * 1.05, 26), 0.14, 7, BRASS[1] as Tone, { closed: true });
    for (const i of each(6)) wood.beam([Math.cos((i / 6) * TAU) * r * 0.9, -0.3, Math.sin((i / 6) * TAU) * r * 0.9], [0, -3.4, r * 0.9], 0.3, 0.3, OAK[2] as Tone, 0.06);
  });
};

/** Drawn by the tree itself. */
const nothing: PieceMaker = () => group();

export const TREE_PIECES: Readonly<Record<string, PieceMaker>> = { gift: present, parcel: present, treefloor: nothing, treetop: nothing, gingerpad, candlepad, ballpad, treebell, beads, starfloor };
