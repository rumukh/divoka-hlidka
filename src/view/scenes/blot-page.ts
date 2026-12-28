import * as THREE from 'three';

import { emptyFrame } from '../../core/path';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { type Point, type Tone, tones } from '../mesher';
import { surface } from '../surface';
import { GLSL_FLUIDS } from './blot-ink';
import type { Site, Span } from './blot-kit';
import { GLSL_GLYPH, glyphs } from './blot-print';
import { BRASS, made, PAPER, STEEL } from './blot-props';
import { type Bench, forge } from './town-kit';

/** The last page of the pop-up book with its blot, and the fountain pen through which one gets into the den. */

/** Height of the paper below the way, and where the pen stands. */
const GROUND = -16;

/** A tree folded out of white paper. */
const fir = (site: Site): string =>
  forge(site.assets, 'den_fir', (bench: Bench) => {
    const m = bench('cloth');
    const white = PAPER[2] as Tone;
    for (let k = 0; k < 3; k++) {
      const [low, high, w] = [2 + k * 5, 11 + k * 5.4, 6.4 - k * 1.7];
      for (let i = 0; i < 6; i++) {
        const [a, b] = [(i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2];
        const r = (q: number, j: number): Point => [Math.cos(q) * w * (j % 2 ? 0.62 : 1), low, Math.sin(q) * w * (j % 2 ? 0.62 : 1)];
        const first = m.size;
        const [p, q, t] = [r(a, i), r(b, i + 1), [0, high, 0] as Point];
        const n = new THREE.Vector3(q[0] - p[0], 0, q[2] - p[2]).cross(new THREE.Vector3(-p[0], high - low, -p[2])).normalize().negate();
        for (const [x, y, z] of [p, q, t]) m.vertex(x, y, z, n.x, n.y, n.z, 0, 0, white, i % 2 ? 0.95 : 0.72);
        m.triangle(first, first + 1, first + 2);
      }
    }
    m.beam([0, 0, 0], [0, 3, 0], 1.1, 1.1, white, 0.05);
  });

/** Paper, and on it the largest blot of the whole library. Its edge creeps on. */
function sheet(centre: THREE.Vector3): { mesh: THREE.Mesh; grow: THREE.IUniform<number> } {
  const grow = { value: 62 };
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uBlot: { value: centre }, uGrow: grow },
    vertexShader: 'varying vec3 vW; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW; uniform vec3 uBlot; uniform float uGrow;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_FLUIDS}
      /** How far inside of the blot a place is; negative outside. */
      float inside(vec2 p) {
        vec2 q = p - uBlot.xz; float a = atan(q.y, q.x), r = length(q);
        float lobes = 0.13 * sin(a * 3.0 + 1.0) + 0.09 * sin(a * 7.0 + 2.0) + 0.05 * sin(a * 13.0 + uTime * 0.12);
        float main_ = uGrow * (1.0 + lobes) - r;
        // Drops that have flown away.
        vec2 cell = floor(p / 23.0), f = fract(p / 23.0) - 0.5; float id = fract(sin(dot(cell, vec2(41.7, 113.1))) * 43758.5);
        float drop = (0.05 + 0.2 * id * id) * 23.0 * step(id, 0.6) * smoothstep(2.6, 1.1, r / uGrow) - length((f - (vec2(fract(id * 9.1), fract(id * 23.7)) - 0.5) * 0.5) * 23.0);
        return max(main_, drop);
      }
      void main() {
        float h = inside(vW.xz);
        vec3 N = vec3(0.0, 1.0, 0.0), c;
        if (h < 0.0) {
          float fibre = texture2D(uNoise, vW.xz * 0.07).g, soft = texture2D(uNoise, vW.xz * 0.006).r;
          vec3 paper = vec3(0.6, 0.62, 0.72) * (0.8 + 0.24 * fibre) * (0.72 + 0.5 * soft);
          // A fold across the page, and blue light around the ink.
          c = paper * (ambientLight(N) * 1.25 + uMoonColor * max(uMoonDir.y, 0.0) * 0.62 + sparkLight(vW, N) + lampLight(vW, N));
          c *= 1.0 - 0.45 * exp(h * 0.4);
          c += vec3(0.1, 0.12, 0.9) * exp(h * 0.16) * 0.34;
        } else {
          vec2 e = vec2(0.6, 0.0);
          vec2 slope = vec2(inside(vW.xz + e) - h, inside(vW.xz + e.yx) - h) / 0.6;
          float wave = texture2D(uNoise, vW.xz * 0.018 + uTime * 0.008).r;
          N = normalize(vec3(-slope.x, 1.0, -slope.y) * vec3(exp(-h * 0.5) * 1.5, 1.0, exp(-h * 0.5) * 1.5) + vec3(wave - 0.5, 0.0, 0.5 - wave) * 0.16);
          c = inky(vW, N, 0.08 + 0.5 * exp(-h * 0.5) + 0.22 * smoothstep(0.55, 0.8, wave), vec3(0.09, 0.12, 1.0));
        }
        gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1300, 1300).rotateX(-Math.PI / 2), material);
  mesh.userData.own = true;
  return { mesh, grow };
}

/** One half of the great nib, 78 high; its foot at y = 0, the slit at x = 0. */
function halfNib(k: number): THREE.Object3D {
  return made((bench) => {
    const gold = bench('gold');
    const steel = bench('metal');
    const rows = 26;
    const columns = 9;
    const tall = 78;
    const wide = (t: number): number => (t < 0.32 ? 15 + 5 * Math.sin((t / 0.32) * 1.57) : 20 * Math.max(0.012, 1 - ((t - 0.32) / 0.68) ** 1.35));
    const place = (i: number, j: number, back = 0): Point => {
      const t = i / rows;
      const u = j / columns;
      // A round hole where the slit ends.
      const hole = Math.sqrt(Math.max(0, 1 - ((t * tall - 45) / 3.4) ** 2)) * 3.4;
      const x = hole + (wide(t) - hole) * u;
      return [k * Math.max(0.05, x), t * tall, -((x / 20) ** 2) * 9 - back];
    };
    for (let i = 0; i < rows; i++) {
      const t = i / rows;
      // Steel around the point, gold below it, with a band engraved between them.
      const m = t > 0.62 ? steel : gold;
      const tone = (t > 0.62 ? STEEL[1] : i % 7 === 3 ? BRASS[3] : BRASS[1]) as Tone;
      for (let j = 0; j < columns; j++) {
        const q = [place(i, j), place(i, j + 1), place(i + 1, j + 1), place(i + 1, j)] as [Point, Point, Point, Point];
        const b = [place(i, j, 1.1), place(i, j + 1, 1.1), place(i + 1, j + 1, 1.1), place(i + 1, j, 1.1)] as [Point, Point, Point, Point];
        const light = 0.82 + 0.3 * (1 - j / columns);
        m.quad(k > 0 ? q : [q[1], q[0], q[3], q[2]], tone, light);
        m.quad(k > 0 ? [b[1], b[0], b[3], b[2]] : b, tone, 0.45);
        if (j === 0) m.quad(k > 0 ? [b[0], q[0], q[3], b[3]] : [q[0], b[0], b[3], q[3]], tone, 0.7);
      }
    }
    // Lines that somebody has engraved, following the edge.
    for (const u of [0.74, 0.86]) gold.tube(Array.from({ length: 19 }, (_, i): Point => { const p = place(2 + i, u * columns); return [p[0], p[1], p[2] + 0.16]; }), 0.26, 5, BRASS[3] as Tone, { caps: false });
    gold.ball(k * 0.8, tall, -0.4, [1, 1.6, 0.9], STEEL[1] as Tone, 10, 7);
  });
}

/** The page, and the pen that rises out of the blot. */
export function lastPage(site: Site, { from, to }: Span): void {
  const { rng } = site;
  const gate = to;
  const { mesh, grow } = sheet(site.spot(from + 214, 0, 0));
  site.spot(from + 160, 0, GROUND, mesh.position);
  site.stand(mesh, from, 1e6, 330);
  site.each(from - 10, to + 40, (_t, s, dt) => {
    grow.value += (62 + 46 * THREE.MathUtils.smoothstep(s, from + 20, from + 150) - grow.value) * (1 - Math.exp(-dt * 1.4));
    mesh.visible = s < to + 14;
  });
  // A small wood out of paper; behind her there is more of it.
  for (let i = 0; i < 90; i++) {
    const s = from + rng.range(-230, 330);
    const x = (i % 2 ? 1 : -1) * (30 + 150 * rng.next() ** 1.4);
    if (Math.hypot(s - (from + 214), x) < 100) continue;
    const size = rng.range(0.9, 2.1);
    site.put(fir(site), Math.max(0, s), site.place(s, x, GROUND, rng.range(0, 6), size));
  }
  const crowd = made((bench) => {
    // Hills that fold up, one behind the other, and the edge of the book.
    const m = bench('cloth');
    for (let k = 0; k < 3; k++) {
      const s = from - 120 - k * 46;
      for (let i = -7; i < 7; i++) {
        const h = (j: number): number => 10 + k * 9 + 12 * Math.abs(Math.sin(j * 1.3 + k * 2));
        const p = (j: number, y: number, fold: number): Point => { const q = site.spot(s + fold * 6, j * 34, GROUND + y); return [q.x, q.y, q.z]; };
        m.quad([p(i + 1, 0, i % 2 ? 0 : 1), p(i, 0, i % 2 ? 1 : 0), p(i, h(i), i % 2 ? 1 : 0), p(i + 1, h(i + 1), i % 2 ? 0 : 1)], PAPER[2] as Tone, i % 2 ? 0.8 : 0.6);
      }
    }
  });
  site.stand(crowd, from, 260, 60);

  // The nib. It comes out of the ink like a rocket, and opens like a gate.
  const root = new THREE.Group();
  site.spot(gate, 0, GROUND, root.position);
  root.rotation.y = -site.path.heading(gate);
  const halves = [-1, 1].map((k) => {
    const half = new THREE.Group();
    half.add(halfNib(k));
    half.position.x = 0;
    root.add(half);
    return { half, k };
  });
  site.stand(root, gate, 30, 330);
  const housing = pen(site, gate);
  let rise = 0;
  let open = 0;
  let up = false;
  let wide = false;
  site.on('nib', () => { up = true; site.sound('gate_open', { gain: 1, rate: 0.6 }); });
  site.on('gush', () => {
    for (let i = 0; i < 7 && !wide; i++) site.splash({ position: site.spot(gate, (i - 3) * 6, GROUND + 1), count: 14, velocity: new THREE.Vector3(0, 20, 0), spread: 13, radius: 3, size: 0.9, life: 2.4, gravity: 18 });
  });
  site.on('slit', () => { wide = true; site.sound('unfold', { gain: 1, rate: 0.7 }); site.sound('gate_open', { gain: 0.7, rate: 1.1, delay: 0.2 }); });
  site.each(from - 10, to + 60, (t, s, dt) => {
    if (up || s > from + 80) rise += (1 - rise) * (1 - Math.exp(-dt * 1.7));
    if (wide || s > from + 172) open += (1 - open) * (1 - Math.exp(-dt * 1.5));
    const y = GROUND - 86 * (1 - rise);
    root.position.y = site.spot(gate, 0, 0).y + y;
    housing.position.y = root.position.y;
    for (const { half, k } of halves) {
      half.position.x = k * 9 * open;
      half.rotation.z = -k * 0.42 * open + k * 0.004 * Math.sin(t * 7) * (1 - open) * rise;
    }
  });
  site.lamp(site.spot(gate + 12, 0, 4), '#ffc468', 70, 1.6, 0.05, 16);
  site.lamp(site.spot(gate - 30, 0, 26), '#8fa0ff', 80, 0.7, 0);
}

/** What the nib sits in: a drum of black lacquer with rings of gold, and a dark opening in its front. */
function pen(site: Site, gate: number): THREE.Object3D {
  const material = surface('skin', 'den-drum');
  if (!material.userData.open) {
    material.userData.open = true;
    material.fragmentShader = material.fragmentShader.replace('vec3 N = normalize(vN);', 'if (vLocal.z > 0.0 && length(vec2(vLocal.x, vLocal.y - 16.0) / vec2(15.0, 12.5)) < 1.0) discard;\n  vec3 N = normalize(vN);');
    material.needsUpdate = true;
  }
  const root = made((bench) => {
    const at: Point = [0, 0, 0];
    bench('skin|den-drum').lathe(at, [0, 1, 0], [[0, 27], [4, 27], [30, 24], [34, 24.6], [36, 23], [37, 18]], 56, tones('#1c2260')[0] as Tone);
    const gold = bench('gold');
    for (const [y, r] of [[34.6, 24.8], [37, 18.4]] as const) gold.lathe([0, y, 0], [0, 1, 0], [[-0.9, r - 0.4], [-0.6, r + 0.8], [0.6, r + 0.8], [0.9, r - 0.4]], 56, BRASS[1] as Tone);
    // The rim of the opening.
    gold.tube(Array.from({ length: 40 }, (_, i): Point => { const a = (i / 40) * Math.PI * 2; const x = Math.cos(a) * 15; const y = 16 + Math.sin(a) * 12.5; const r = 27 - (y / 30) * 3; return [x, y, Math.sqrt(r * r - x * x) + 0.1]; }), 0.9, 8, BRASS[1] as Tone, { closed: true });
  });
  site.spot(gate + 25, 0, GROUND, root.position);
  root.rotation.y = -site.path.heading(gate);
  site.stand(root, gate + 25, 30, 330);
  return root;
}

// ------------------------------------------------------------------------------------ the barrel

const TUBE = 17;

/**
 * The barrel: glass, behind it ink with bubbles and stolen letters that rise, and rings of brass. Where the whole way
 * begins or ends in it, it goes on for `back` or `on` units.
 */
export function barrel(site: Site, span: Span, back = 0, on = 0): void {
  const { path } = site;
  const from = span.from - back;
  const to = span.to + on;
  const start = from + 5;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), tGlyphs: { value: glyphs() } },
    vertexShader: 'attribute vec2 aTube; varying vec3 vW, vN; varying vec2 vT; void main() { vT = aTube; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${GLSL_FLUIDS}
      ${GLSL_GLYPH}
      /** Bubbles that rise: a place on the glass, and how large a cell is. Gives their light. */
      float bubbles(vec2 p, float size, float speed) {
        p.y -= uTime * speed; p.x += 0.5 * sin(p.y * 0.4 + uTime);
        vec2 cell = floor(p / size), f = fract(p / size) - 0.5; vec3 h = hash33(vec3(cell, size));
        float r = (0.1 + 0.26 * h.z) * step(h.x, 0.5), d = length(f - (h.xy - 0.5) * 0.4);
        return smoothstep(0.05, 0.0, abs(d - r)) * step(0.02, r) * 0.75 + smoothstep(r, 0.0, length(f - (h.xy - 0.5) * 0.4 - vec2(-0.3, 0.35) * r)) * step(0.02, r) * 0.55;
      }
      void main() {
        vec3 N = normalize(vN);
        float around = vT.y * ${(TUBE * Math.PI * 2).toFixed(2)};
        vec2 wall = vec2(vT.x, vW.y);
        // On the floor and on the ceiling the glass lies flat.
        vec2 p = abs(N.y) > 0.8 ? vec2(around, vT.x) : wall;
        float deep = texture2D(uNoise, p * 0.012 + vec2(0.0, -uTime * 0.012)).r, veil = texture2D(uNoise, p * vec2(0.035, 0.011) + vec2(uTime * 0.01, -uTime * 0.05)).g;
        vec3 ink = mix(vec3(0.004, 0.008, 0.075), vec3(0.018, 0.05, 0.44), smoothstep(0.35, 0.75, deep * 0.6 + veil * 0.45));
        // Light comes from above, and from the lamps between the rings.
        ink *= 0.5 + 0.7 * smoothstep(-0.6, 0.9, -N.y);
        vec3 c = ink * (0.75 + 1.5 * lampLight(vW, N));
        c += vec3(0.24, 0.42, 1.0) * (bubbles(p, 2.6, 2.4) * 0.5 + bubbles(p + 31.0, 5.2, 3.6) * 0.34);
        // Letters on their way to him.
        vec2 q = p / 6.4 + vec2(0.0, -uTime * 0.16); vec2 id = floor(q); vec3 h = hash33(vec3(id, 3.0));
        if (h.x < 0.3) {
          vec2 f = (fract(q) - 0.5) * 2.0; float turn = (h.y - 0.5) * 3.0 + 0.4 * sin(uTime * 0.8 + h.z * 20.0);
          f = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * f * 1.5;
          if (max(abs(f.x), abs(f.y)) < 1.0) { vec2 g = glyph(floor(h.z * 37.0), f); c += vec3(1.0, 0.62, 0.18) * (g.r * 0.5 + g.g * 0.18); }
        }
        // The glass itself.
        vec3 V = normalize(cameraPosition - vW), R = reflect(-V, N);
        c += candles(vW, R, 0.6) * 0.5 + (uMoonColor * 0.1 + uAmbientTop * 0.22) * pow(1.0 - abs(dot(N, V)), 2.5);
        gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
      }`,
  });
  const f = emptyFrame();
  const around = 48;
  for (let s0 = start; s0 < to - 1; s0 += 60) {
    const s1 = Math.min(to, s0 + 60);
    const n = Math.ceil((s1 - s0) / 5);
    const [position, normal, uv, index]: [number[], number[], number[], number[]] = [[], [], [], []];
    for (let j = 0; j <= n; j++) {
      const s = s0 + ((s1 - s0) * j) / n;
      path.frame(s, f);
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * Math.PI * 2;
        const [c, q] = [Math.cos(a), Math.sin(a)];
        const [x, y, z] = [f.rx * c + f.ux * q, f.ry * c + f.uy * q, f.rz * c + f.uz * q];
        position.push(f.px + x * TUBE, f.py + y * TUBE, f.pz + z * TUBE);
        normal.push(-x, -y, -z);
        uv.push(s, i / around);
      }
    }
    // The faces look inwards.
    for (let j = 0; j < n; j++) for (let i = 0; i < around; i++) { const k = j * (around + 1) + i; index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('aTube', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.userData.own = true;
    site.stand(mesh, (s0 + s1) / 2, (s1 - s0) / 2);
  }
  // Rings of brass, and lamps in every other one.
  const ring = forge(site.assets, 'den_barrel_ring', (bench: Bench) => {
    const gold = bench('gold');
    gold.lathe([0, 0, 0], [0, 0, 1], [[1.5, TUBE + 0.2], [1.5, TUBE - 0.5], [1, TUBE - 1.1], [0.4, TUBE - 0.8], [-0.4, TUBE - 0.8], [-1, TUBE - 1.1], [-1.5, TUBE - 0.5], [-1.5, TUBE + 0.2]], 48, BRASS[1] as Tone);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; gold.ball(Math.cos(a) * (TUBE - 1.2), Math.sin(a) * (TUBE - 1.2), 0, 0.42, BRASS[3] as Tone, 7, 5); }
  });
  const place = new THREE.Matrix4();
  const at = (s: number, turn = 0): THREE.Matrix4 => {
    path.frame(s, f);
    return place.makeBasis(new THREE.Vector3(f.rx, f.ry, f.rz), new THREE.Vector3(f.ux, f.uy, f.uz), new THREE.Vector3(-f.tx, -f.ty, -f.tz)).setPosition(f.px, f.py, f.pz).multiply(new THREE.Matrix4().makeRotationZ(turn));
  };
  for (let s = start + 1.5, k = 0; s < to; s += 26, k++) {
    site.put(ring, s, at(s, k * 0.4));
    if (k % 2) for (const side of [-1, 1]) site.lamp(point(site, s, side * 13.6, 6.5), '#ffbe60', 34, 0.8, 0.05, 4.6);
  }
  // The thread by which the nib is screwed in.
  const thread = made((bench) => {
    const wire = Array.from({ length: 190 }, (_, i): Point => {
      const s = start + 4 + i * 0.32;
      const a = i * 0.23;
      const p = point(site, s, Math.cos(a) * (TUBE - 0.4), Math.sin(a) * (TUBE - 0.4));
      return [p.x, p.y, p.z];
    });
    bench('gold').tube(wire, 0.7, 7, BRASS[0] as Tone, { caps: false });
  });
  site.stand(thread, start + 34, 36);
  // Where the barrel ends one looks back at its rim.
  const rim = made((bench) => {
    bench('gold').lathe([0, 0, 0], [0, 0, 1], [[2, TUBE - 0.6], [-0.6, TUBE - 1.6], [-2.4, TUBE + 0.6], [-2.6, TUBE + 4], [-1, TUBE + 5], [-1, 60]], 56, BRASS[0] as Tone);
  });
  rim.applyMatrix4(at(to));
  if (on === 0) site.stand(rim, to, 6);
  // A collar on both ends: between a round barrel and a crooked cave nothing may shine through.
  for (const s of [...(back === 0 && site.path.section(span.from) > 0 ? [start - 0.4] : []), ...(on === 0 ? [to + 1.4] : [])]) {
    const collar = made((bench) => {
      const cloth = bench('cloth');
      const n = 44;
      const p = (i: number, r: number): Point => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, 0]; };
      for (let i = 0; i < n; i++) cloth.quad([p(i, TUBE - 0.4), p(i, TUBE + 26), p(i + 1, TUBE + 26), p(i + 1, TUBE - 0.4)], tones('#241c3c')[0] as Tone, 0.8);
    });
    collar.applyMatrix4(at(s));
    site.stand(collar, s, 6);
  }
}

function point(site: Site, s: number, x: number, y: number): THREE.Vector3 {
  const p = new THREE.Vector3();
  site.path.point(s, x, y, p);
  return p;
}
