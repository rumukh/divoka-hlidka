import * as THREE from 'three';

import { emptyFrame } from '../../core/path';
import { Random } from '../../core/rng';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { type Point, type Tone, tones } from '../mesher';
import { candle, jarOnWall, litter } from './blot-dress';
import type { Site, Span } from './blot-kit';
import { GLYPH_COUNT, goldenLetters } from './blot-letters';
import { BRASS, JARS, made } from './blot-props';
import type { Bench } from './town-kit';

/**
 * The end of the story: all jars open, and thousands of letters fly with the bat, up through the library, whose books
 * begin to glow as soon as their letters are back, and out over its roof. There they show what comes first.
 */

const STEP = 2;

/** The way as a picture, so that thousands of letters can follow it on their own: position, right and up in three rows. */
function ribbonOf(site: Site, from: number, to: number): THREE.DataTexture {
  const count = Math.ceil((to - from) / STEP) + 1;
  const data = new Float32Array(count * 3 * 4);
  const f = emptyFrame();
  for (let i = 0; i < count; i++) {
    site.path.frame(from + i * STEP, f);
    data.set([f.px, f.py, f.pz, 0], i * 4);
    data.set([f.rx, f.ry, f.rz, 0], (count + i) * 4);
    data.set([f.ux, f.uy, f.uz, 0], (count * 2 + i) * 4);
  }
  const texture = new THREE.DataTexture(data, count, 3, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** Places on a slightly crooked A, 2 high and as wide, as somebody writes it who does it well for the first time. */
function onTheA(rng: Random): [number, number] {
  const u = rng.next();
  const line = (a: readonly [number, number], b: readonly [number, number], bend: number, thick: number): [number, number] => {
    const t = rng.next();
    const k = 4 * t * (1 - t) * bend;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy);
    const off = (rng.next() + rng.next() - 1) * thick;
    return [a[0] + dx * t - (dy / l) * (off + k), a[1] + dy * t + (dx / l) * (off + k)];
  };
  if (u < 0.42) return line([0.03, 1], [-0.74, -1], 0.03, 0.1);
  if (u < 0.84) return line([0.03, 1], [0.8, -0.94], -0.04, 0.11);
  return line([-0.52, -0.3], [0.62, -0.24], 0.025, 0.085);
}

/** All the letters. `homes`: the jars they come from. */
class Swarm {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private since = -1;
  private sky = -1;

  constructor(site: Site, private readonly from: number, private readonly end: number, homes: readonly THREE.Vector3[], count: number) {
    const rng = new Random('swarm');
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const [home, kind, goal] = [new Float32Array(count * 4), new Float32Array(count * 4), new Float32Array(count * 4)];
    for (let i = 0; i < count; i++) {
      const p = rng.pick(homes);
      home.set([p.x, p.y, p.z, rng.next()], i * 4);
      // Capital letters for the A, so that one can read what it is made of.
      const chosen = i % 5 < 3;
      kind.set([chosen ? rng.int(0, 37) : rng.int(0, GLYPH_COUNT - 1), rng.range(0.42, 1.15), rng.range(0, 6.283), rng.next()], i * 4);
      const [x, y] = onTheA(rng);
      goal.set([x, y, chosen ? 1 : 0, rng.next()], i * 4);
    }
    g.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 4));
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 4));
    g.setAttribute('aGoal', new THREE.InstancedBufferAttribute(goal, 4));
    g.instanceCount = count;
    const way = ribbonOf(site, from, end + 160);
    g.addEventListener('dispose', () => way.dispose());
    const f = site.path.frame(end, emptyFrame());
    // Far ahead of the end of the way, over the roofs.
    const middle = site.spot(end + 105, 0, 34);
    this.uniforms = {
      tWay: { value: way },
      uWay: { value: new THREE.Vector3(from, STEP, way.image.width) },
      uHero: { value: from },
      uAge: { value: -1 },
      uSky: { value: -1 },
      uMiddle: { value: middle },
      uSide: { value: new THREE.Vector3(f.rx, f.ry, f.rz).normalize() },
      uSize: { value: 36 },
    };
    const material = goldenLetters(
      /* glsl */ `
      attribute vec4 aHome, aKind, aGoal;
      uniform sampler2D tWay; uniform vec3 uWay, uMiddle, uSide; uniform float uHero, uAge, uSky, uSize;
      varying vec2 vP; varying float vGlyph; varying vec4 vLight; varying vec3 vW;
      ${GLSL_SHARED}
      vec3 row(float s, int k) {
        float q = clamp((s - uWay.x) / uWay.y, 0.0, uWay.z - 1.001); int i = int(floor(q));
        return mix(texelFetch(tWay, ivec2(i, k), 0).xyz, texelFetch(tWay, ivec2(i + 1, k), 0).xyz, fract(q));
      }
      void main() {
        float seed = aKind.w, wait = aHome.w * 3.2, age = uAge - wait;
        vP = position.xy; vGlyph = aKind.x;
        // First they circle over their jar, then they follow her.
        float t = uTime * (0.7 + 0.5 * seed) + aKind.z;
        float run = mod(uTime * (7.0 + 13.0 * seed) + seed * 190.0, 190.0);
        float s = uHero - 24.0 + run;
        float r = 5.4 + 12.0 * fract(seed * 7.7) * (0.65 + 0.35 * sin(t * 0.6)), a = aKind.z + run * 0.05 * (seed > 0.5 ? 1.0 : 0.72) + uTime * 0.35;
        vec3 mid = row(s, 0), side = row(s, 1), up = row(s, 2);
        vec3 swarm = mid + side * cos(a) * r * 1.25 + up * sin(a) * r;
        float leave = smoothstep(0.0, 1.0, clamp(age / 2.6, 0.0, 1.0));
        vec3 rise = aHome.xyz + vec3(sin(t * 2.0) * 1.6, max(age, 0.0) * 5.0, cos(t * 2.0) * 1.6);
        vec3 c = mix(rise, swarm, leave);
        float size = aKind.y * (0.85 + 0.3 * leave), face = 0.0;
        if (uSky >= 0.0) {
          float k = clamp((uSky - aGoal.w * 1.7) / 2.0, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
          vec3 there = uMiddle + uSide * aGoal.x * uSize + vec3(0.0, aGoal.y * uSize, 0.0);
          there += vec3(sin(t), cos(t * 1.2), sin(t * 0.7)) * 0.5;
          if (aGoal.z > 0.5) { c = mix(c, there, k); size = mix(size, 2.3 + 1.1 * seed, k); face = k; }
          else { c += vec3(0.0, 46.0 * k * k, 0.0) + side * 40.0 * k * (seed - 0.5); }
        }
        float turn = (sin(t * 1.3) * 0.7 + (seed - 0.5) * 2.0) * (1.0 - face * 0.75);
        vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size;
        vec4 m = viewMatrix * vec4(c, 1.0);
        // What comes too near the camera or the bat gives way.
        float near = smoothstep(4.0, 13.0, -m.z);
        m.xy += q;
        vW = c;
        vLight = vec4(mix(vec3(1.0, 0.6, 0.16), vec3(1.0, 0.76, 0.34), face), step(0.0, age) * smoothstep(0.0, 0.5, age) * near * (0.72 + 0.28 * sin(uTime * 2.3 + aKind.z * 5.0)));
        gl_Position = projectionMatrix * m;
      }`,
      this.uniforms,
    );
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 32;
    this.mesh.visible = false;
    this.mesh.userData.own = true;
  }

  open(now: number): void {
    if (this.since < 0) this.since = now;
  }

  update(t: number, s: number): void {
    // Somebody may begin in the middle of it (pictures, tests).
    if (this.since < 0 && s > this.from + 250) this.since = t - 5;
    if (this.sky < 0 && s > this.end - 172) this.sky = t;
    this.mesh.visible = this.since >= 0;
    (this.uniforms.uHero as THREE.IUniform<number>).value = s;
    (this.uniforms.uAge as THREE.IUniform<number>).value = this.since < 0 ? -1 : t - this.since;
    (this.uniforms.uSky as THREE.IUniform<number>).value = this.sky < 0 ? -1 : t - this.sky;
  }
}

/** The hall at its end: jars on all walls, and nobody in the way of the one who has to say something. */
export function farewell(site: Site, span: Span, end: number): void {
  const { from, to, side } = span;
  const { burrow, rng, quality } = site;
  const homes: THREE.Vector3[] = [];
  for (let i = 0; i < 74; i++) {
    const s = from + 150 + (i / 74) * (to - from - 170);
    const way = i % 2 ? 1 : -1;
    const lid = jarOnWall(site, s, rng.range(-8, 24), way, i % JARS, rng.range(1.5, 2.4));
    if (i % 3 === 0) site.halo(lid, 8, '#c8842c', 0.45);
    homes.push(lid);
  }
  const swarm = new Swarm(site, from, end, homes, quality.density < 0.8 ? 1500 : 3200);
  site.stand(swarm.mesh, (from + end) / 2, 1e6, 1e6);
  site.each(from - 40, 1e9, (t, s) => swarm.update(t, s));
  site.on('letters', () => swarm.open(site.now()));
  for (const [k, d] of [24, 84, 150, 206].entries()) {
    const x = side * (k % 2 ? 1 : -1) * 25;
    const s = from + d;
    candle(site, s, x, burrow.floor(s, x), 1.35);
  }
  for (const d of [170, 236, 288]) site.lamp(site.spot(from + d, 0, 24), '#ffc468', 90, 1.5, 0.05);
  litter(site, { ...span, from: from + 6, to: to - 40 }, { balls: 12, sheets: 6, letters: 6, books: 4, jars: 5 }, 'free');
}

// ------------------------------------------------------------------------------- the library

const RADIUS = 23;

/** A well of bookshelves around the way. Behind the front of the letters every spine begins to glow. */
export function libraryWell(site: Site, { from, to }: Span): void {
  const { path } = site;
  const start = from - 14;
  const around = 40;
  const front = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uFront: front },
    vertexShader: 'attribute vec3 aWell; varying vec3 vW, vN, vQ; void main() { vQ = aWell; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * (viewMatrix * w); }',
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vQ; uniform float uFront;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      void main() {
        // Along the way there are boards, around it eight cases, and in them the books.
        float s = vQ.x, a = vQ.y, shelf = floor(s / 7.2), high = fract(s / 7.2) * 7.2;
        float sector = floor(a * 8.0), across = fract(a * 8.0) * ${((RADIUS * Math.PI * 2) / 8).toFixed(3)}, wide = ${((RADIUS * Math.PI * 2) / 8).toFixed(3)};
        vec3 N = normalize(-vN), c, glow = vec3(0.0);
        float grain = texture2D(uNoise, vec2(across * 0.3, s * 0.03)).g;
        vec3 wood = mix(vec3(0.075, 0.032, 0.02), vec3(0.2, 0.09, 0.045), grain);
        float post = min(across, wide - across);
        if (post < 0.62 || high < 0.62) {
          c = wood * (post < 0.62 ? 1.15 : 0.95);
          if (abs(post - 0.62) < 0.09 || abs(high - 0.62) < 0.09) c = vec3(0.5, 0.29, 0.08);
        } else {
          float q = across + 31.0 * sector + 17.0 * shelf, n = floor(q / 1.15), id = hash12(vec2(n, shelf + sector * 57.0)), u = fract(q / 1.15) - 0.5;
          float tall = 0.62 + (5.0 + 1.3 * id - 0.62);
          float seen = clamp(0.5 - abs(u), 0.0, 0.5);
          if (high > tall) { c = wood * 0.22; }
          else {
            float hue = fract(id * 7.31);
            vec3 cover = hue < 0.2 ? vec3(0.3, 0.035, 0.05) : hue < 0.4 ? vec3(0.03, 0.1, 0.27) : hue < 0.58 ? vec3(0.03, 0.19, 0.12) : hue < 0.74 ? vec3(0.17, 0.05, 0.25) : hue < 0.88 ? vec3(0.3, 0.15, 0.04) : vec3(0.05, 0.17, 0.2);
            c = cover * 0.62 * (0.4 + 0.75 * smoothstep(0.0, 0.32, seen));
            N = normalize(N + 0.7 * u * normalize(cross(N, vec3(0.13, 0.9, 0.2))));
            float band = smoothstep(0.09, 0.05, abs(high - 1.5)) + smoothstep(0.09, 0.05, abs(high - tall + 0.8));
            // The title: golden, as soon as its letters have come home.
            float title = step(2.1, high) * step(high, tall - 1.5) * smoothstep(0.24, 0.2, abs(u)) * step(0.34, fract(high * 2.1 + id * 5.0)) * step(0.2, hash12(vec2(floor(high * 2.1 + id * 5.0), n)));
            float back = smoothstep(0.0, 16.0, uFront - s - 22.0 * hash12(vec2(n * 3.0, shelf)));
            float flash = back * exp(-max(uFront - s - 14.0, 0.0) * 0.035);
            c = mix(c, vec3(0.62, 0.38, 0.1), clamp(band + title * 0.7, 0.0, 1.0) * 0.8);
            glow = vec3(1.0, 0.56, 0.15) * (title * back * 1.25 + band * back * 0.22) + (cover * 0.3 + vec3(0.05, 0.026, 0.008)) * back + vec3(1.0, 0.6, 0.2) * flash * 0.13 * smoothstep(0.0, 0.3, seen);
          }
        }
        vec3 light = ambientLight(N) * 1.5 + uMoonColor * max(dot(N, uMoonDir), 0.0) * 0.8 + lampLight(vW, N) + sparkLight(vW, N);
        float lit = smoothstep(-30.0, 40.0, uFront - s);
        light += vec3(1.0, 0.62, 0.24) * lit * 0.2;
        gl_FragColor = vec4(atmosphere(c * light + glow, vW, N), 1.0);
      }`,
  });
  const f = emptyFrame();
  for (let s0 = start; s0 < to - 1; s0 += 66) {
    const s1 = Math.min(to, s0 + 66);
    const n = Math.ceil((s1 - s0) / 6);
    const [position, normal, well, index]: [number[], number[], number[], number[]] = [[], [], [], []];
    for (let j = 0; j <= n; j++) {
      const s = s0 + ((s1 - s0) * j) / n;
      path.frame(s, f);
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * Math.PI * 2;
        const [c, q] = [Math.cos(a), Math.sin(a)];
        // Eight flat cases that lean against one another.
        const w = RADIUS / Math.cos((((i / around) * 8) % 1 - 0.5) * (Math.PI / 4));
        const [nx, ny, nz] = [f.rx * c + f.ux * q, f.ry * c + f.uy * q, f.rz * c + f.uz * q];
        position.push(f.px + nx * w, f.py + ny * w, f.pz + nz * w);
        normal.push(nx, ny, nz);
        well.push(s, i / around, 0);
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < around; i++) { const k = j * (around + 1) + i; index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('aWell', new THREE.Float32BufferAttribute(well, 3));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.userData.own = true;
    site.stand(mesh, (s0 + s1) / 2, (s1 - s0) / 2, 520);
  }
  // Galleries of brass, ring after ring.
  for (let s = start + 28; s < to - 6; s += 43) {
    path.frame(s, f);
    const ring = made((bench) => {
      const gold = bench('gold');
      for (const [r, d] of [[RADIUS - 0.4, 0], [RADIUS - 3, 0], [RADIUS - 3, 2.6]] as const) gold.tube(Array.from({ length: 40 }, (_, i): Point => { const a = (i / 40) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, -d]; }), d ? 0.24 : 0.4, 6, BRASS[1] as Tone, { closed: true });
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; const r = RADIUS - 3; gold.beam([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(a) * r, Math.sin(a) * r, -2.6], 0.2, 0.2, BRASS[0] as Tone, 0.02); }
      for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; bench('glow').ball(Math.cos(a) * (RADIUS - 3), Math.sin(a) * (RADIUS - 3), -3, 0.62, new THREE.Color('#ffbe58'), 8, 6); }
    });
    ring.position.set(f.px, f.py, f.pz);
    ring.matrixAutoUpdate = true;
    ring.up.set(f.ux, f.uy, f.uz);
    ring.lookAt(f.px - f.tx, f.py - f.ty, f.pz - f.tz);
    site.stand(ring, s, 6, 420);
  }
  site.each(from - 300, to + 260, (_t, s) => { front.value = s < from - 90 ? -1e4 : s + 58; });
}

/** The roof of the library, its green dome, and beyond it the town that is asleep. */
export function overTheRoof(site: Site, { from }: Span): void {
  const { path, rng } = site;
  const root = new THREE.Group();
  const heading = path.heading(from);
  site.spot(from, 0, 0, root.position);
  root.rotation.y = -heading;
  root.add(made((bench: Bench) => {
    const tile = bench('roof');
    const gold = bench('gold');
    const stone = bench('stone');
    const glass = bench('window');
    const [green, pale, dark] = tones('#3f8c78', '#7cc4a8', '#28584e') as [Tone, Tone, Tone];
    const slate = tones('#4a5284', '#3c4470')[0] as Tone;
    // The skylight she comes out of, with its wings of glass thrown open.
    const y = -24;
    for (const k of [-1, 1]) {
      tile.quad(k > 0 ? [[25, y - 2, 30], [150, y - 46, 30], [150, y - 46, -290], [25, y - 2, -290]] : [[-150, y - 46, 30], [-25, y - 2, 30], [-25, y - 2, -290], [-150, y - 46, -290]], slate, [0.9, 0.6, 0.6, 0.9]);
      stone.beam([k * 25, y - 2, 34], [k * 25, y - 2, -290], 3.4, 4, tones('#8a86b0')[0] as Tone, 0.3);
      for (let i = 0; i < 4; i++) {
        const z = 18 - i * 9;
        glass.quad(k > 0 ? [[26, y, z], [44, y + 12, z], [44, y + 12, z - 8], [26, y, z - 8]] : [[-44, y + 12, z], [-26, y, z], [-26, y, z - 8], [-44, y + 12, z - 8]], tones('#e0a040')[0] as Tone, 0.42);
        gold.beam([k * 26, y, z], [k * 44, y + 12, z], 0.5, 0.5, BRASS[1] as Tone, 0.05);
      }
    }
    // Between the ridges there is a flat roof of lead.
    tile.quad([[-25, y - 2, -34], [25, y - 2, -34], [25, y - 2, -290], [-25, y - 2, -290]], tones('#39406c')[0] as Tone, 0.9);
    // The dome.
    const [dx, dz] = [-66, -150];
    stone.lathe([dx, y - 40, dz], [0, 1, 0], [[0, 36], [34, 36], [36, 39], [39, 39], [41, 35], [54, 35], [56, 38], [59, 38]], 40, tones('#a89cc4')[0] as Tone);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; glass.lathe([dx + Math.cos(a) * 34.9, y + 3, dz + Math.sin(a) * 34.9], [0, 1, 0], [[0, 2.6], [8, 2.6], [10.4, 0.001]], 8, tones('#ffb44a')[0] as Tone); }
    tile.lathe([dx, y + 19, dz], [0, 1, 0], Array.from({ length: 12 }, (_, i): [number, number] => { const a = (i / 11) * (Math.PI / 2) * 0.93; return [Math.sin(a) * 37, Math.cos(a) * 36.4]; }), 48, (t) => mixed.copy(green).lerp(pale, t * 0.6), (_t, a) => 1 + 0.012 * Math.cos(a * 16));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      gold.tube(Array.from({ length: 9 }, (_, k): Point => { const q = (k / 8) * (Math.PI / 2) * 0.92; return [dx + Math.cos(a) * Math.cos(q) * 36.9, y + 19 + Math.sin(q) * 37.4, dz + Math.sin(a) * Math.cos(q) * 36.9]; }), 0.5, 5, BRASS[1] as Tone, { caps: false });
    }
    stone.lathe([dx, y + 55, dz], [0, 1, 0], [[0, 6], [1, 5], [9, 5], [10, 6.2], [11, 6.2]], 16, tones('#b8accc')[0] as Tone);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; glass.lathe([dx + Math.cos(a) * 4.9, y + 57, dz + Math.sin(a) * 4.9], [0, 1, 0], [[0, 1], [5, 1], [6, 0.001]], 6, tones('#ffc860')[0] as Tone); }
    tile.lathe([dx, y + 66, dz], [0, 1, 0], [[0, 6.6], [3, 4.6], [7, 1.2], [9, 0.8]], 16, dark);
    gold.lathe([dx, y + 74, dz], [0, 1, 0], [[0, 0.7], [2, 1.8], [3.4, 0.6], [12, 0.001]], 10, BRASS[3] as Tone);
    // Chimneys, and urns along the ridges.
    for (let i = 0; i < 9; i++) {
      const k = i % 2 ? 1 : -1;
      gold.lathe([k * 25, y, -20 - i * 30], [0, 1, 0], [[0, 1.6], [1, 1], [3, 2.6], [5, 2.8], [5.6, 1.6], [6.6, 0.8], [8, 0.001]], 12, BRASS[1] as Tone);
    }
    for (const [x, z] of [[62, -84], [88, -150], [58, -214]] as const) {
      stone.beam([x, y - 30, z], [x, y + 12, z], 9, 7, tones('#7a6a94')[0] as Tone, 0.4);
      stone.beam([x, y + 12, z], [x, y + 14, z], 11, 9, tones('#9a8ab0')[0] as Tone, 0.3);
    }
  }));
  site.stand(root, from + 150, 150, 420);
  // Lights of the town, far below on both sides.
  for (let i = 0; i < 90; i++) {
    const s = from + rng.range(60, 520);
    const x = (i % 2 ? 1 : -1) * rng.range(130, 420);
    site.halo(site.spot(s, x, -74 - rng.range(0, 30)), rng.range(3, 7), i % 5 ? '#ffb050' : '#8fb0ff', 0.9);
  }
  site.lamp(site.spot(from + 6, 0, -14), '#ffc060', 90, 1.5, 0.03);
  site.lamp(site.spot(from + 96, -34, 0), '#ffc468', 90, 1.1, 0.03);
}
const mixed = new THREE.Color();
