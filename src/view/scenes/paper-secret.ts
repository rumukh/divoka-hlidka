import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { FlightPath } from '../../core/path';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Section } from '../../game/types';
import type { Assets } from '../assets';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import type { Point } from '../mesher';
import { standee } from './paper-craft';
import { fold, GLSL_SEEN, LampMap, type Model, paper, pictured } from './paper-kit';
import { sheet, trace } from './paper-print';
import { circle, cut, type Dot, heart, leaf, type Line, moved, star, turned } from './paper-shapes';

/**
 * The secret passage: the valley into which all the snippets fall. The bats have folded something out of them:
 * bats of paper, that hang asleep from paper branches and open their eyes, one after another, when somebody comes.
 *
 * The scenery of the flight is hidden in a passage and gets no pictures to draw, so the valley lies beside it in
 * the scene, and whatever moves in it is moved by the shaders alone.
 */

const TAU = Math.PI * 2;
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";
const COLORS = ['#ff7a5c', '#ffd24a', '#6cc8a4', '#8aa8f0', '#f4a0c8', '#f8f0dc', '#58b0b8', '#c08af0', '#ff9a4c', '#fff6e4'] as const;
const LAMPS = ['#ffb060', '#ff80b4', '#70ccff', '#ffd070', '#a890ff'] as const;
const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;

/** Places across the valley, and how long a piece of it is. */
const COLUMNS = [0, 2.4, 4.6, 6.4, 7.6, 8.8, 10, 11.2, 12.4, 13.7, 15.2];
const PIECE = 60;
const TILE = 13;
/** Height of a branch above the way in its middle, and where bats hang from it: to the right. */
const BRANCH = 12;
const PERCHES = [8.4, 3.2, -1.9, -6.6] as const;

// ------------------------------------------------------------------------------- the models

/** Everything that has been cut off, seen from above. */
function confetti(): THREE.CanvasTexture {
  const n = 1024;
  const pen = sheet(n, n, '#7a688f');
  const rng = new Random('confetti');
  for (let i = 0; i < 1700; i++) {
    const [x, y, r] = [rng.range(0, n), rng.range(0, n), rng.range(13, 40)];
    const turn = rng.range(0, TAU);
    const shape: Line = i % 9 === 0 ? star(r * 0.8, 5, 0.45) : i % 11 === 0 ? circle(0, 0, r * 0.5, 14) : i % 3 === 0 ? [[-r, -r * 0.26], [r, -r * 0.2], [r * 0.94, r * 0.24], [-r * 0.96, r * 0.2]] : i % 3 === 1 ? [[-r * 0.7, -r * 0.5], [r * 0.8, -r * 0.4], [r * 0.1, r * 0.8]] : [[-r * 0.6, -r * 0.5], [r * 0.6, -r * 0.55], [r * 0.5, r * 0.5], [-r * 0.65, r * 0.45]];
    const line = turned(shape, turn);
    const tone = rng.pick(COLORS);
    const printed = rng.chance(0.25);
    // It goes on without a seam.
    for (const dx of [0, n, -n]) for (const dy of [0, n, -n]) {
      if (x + dx < -50 || x + dx > n + 50 || y + dy < -50 || y + dy > n + 50) continue;
      pen.fillStyle = 'rgba(30,16,50,0.34)';
      trace(pen, line, x + dx + 4, y + dy + 6, 1);
      pen.fill();
      pen.fillStyle = tone;
      trace(pen, line, x + dx, y + dy, 1);
      pen.fill();
      if (printed) {
        pen.save();
        pen.clip();
        pen.fillStyle = 'rgba(255,255,255,0.6)';
        for (let k = -4; k < 5; k++) pen.fillRect(x + dx + k * 11, y + dy - 44, 4, 88);
        pen.restore();
      }
      pen.strokeStyle = 'rgba(255,250,236,0.7)';
      pen.lineWidth = 1.6;
      pen.stroke();
    }
  }
  const t = new THREE.CanvasTexture(pen.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Snippets that lie on top: a curl, a folded corner, a folded square, a star. About 1 in size. */
const snippet = (assets: Assets, k: number): Model =>
  fold(assets, `snippet_${k}`, (c) => {
    const o = { tone: '#ffffff', thin: 0.4 } as const;
    if (k === 0) {
      const points: Point[] = [];
      for (let j = 0; j < 8; j++) { const a = j * 0.55; for (const z of [-0.24, 0.24]) points.push([-0.9 + j * 0.16 + Math.sin(a) * 0.32, 0.36 - Math.cos(a) * 0.32, z]); }
      c.sheet(points, 2, { ...o, light: (_i, j) => 0.8 + 0.3 * Math.sin(j * 0.9) });
    } else if (k === 1) c.facet([[-0.8, 0, 0.5], [0.8, 0, 0.5], [0, 0.34, -0.1]], o).facet([[-0.8, 0, 0.5], [0, 0.34, -0.1], [-0.1, 0.02, -0.9]], { ...o, light: 0.76 });
    else if (k === 2) c.facet([[-0.6, 0, 0.6], [0.6, 0, 0.6], [0.6, 0.3, 0], [-0.6, 0.3, 0]], o).facet([[-0.6, 0.3, 0], [0.6, 0.3, 0], [0.6, 0, -0.6], [-0.6, 0, -0.6]], { ...o, light: 0.74 });
    else c.cut(star(0.86, 5, 0.46), { ...o, thick: 0.1, margin: 0.09 });
  });

/** A bat folded out of one sheet, asleep, its feet at the origin and its ears down. It looks at the player. */
const sleeper = (assets: Assets, k: number): Model =>
  fold(assets, `sleeper_${k}`, (c) => {
    const o = { tone: '#ffffff', print: pick(['folk', 'waves', 'dots', 'stars'] as const, k), ink: 0.4, size: 0.32, thin: 0.45 } as const;
    for (const s of [-1, 1]) {
      c.thread([s * 0.24, 0.12, 0], [s * 0.2, -0.55, 0.1], 0.06, '#4a3a58');
      // Its wings are wrapped around it, one over the other.
      c.facet([[s * 0.08, -0.4, 0.2], [s * 1.02, -1.15, -0.05], [s * 0.7, -2.7, 0.08], [s * -0.2, -2.35, 0.42]], { ...o, light: s > 0 ? [1.02, 0.84, 0.9, 1.1] : [0.9, 0.74, 0.8, 0.98] });
      c.facet([[s * 0.08, -0.4, 0.2], [s * 0.42, -0.9, -0.55], [s * 1.02, -1.15, -0.05]], { ...o, light: 0.66 });
      c.facet([[s * 1.02, -1.15, -0.05], [s * 0.42, -0.9, -0.55], [s * 0.7, -2.7, 0.08]], { ...o, light: 0.58 });
      c.facet([[s * 0.98, -1.2, 0.02], [s * 0.72, -2.62, 0.14], [s * 0.86, -2.5, 0.1], [s * 1.12, -1.2, -0.02]], { tone: '#fff8e8', own: true });
      // Head and ears.
      c.facet([[0, -2.42, 0.62], [s * 0.62, -2.78, 0.3], [0, -3.4, 0.5]], { ...o, print: 'plain', light: s > 0 ? 1.12 : 0.96 });
      c.facet([[s * 0.6, -2.8, 0.3], [s * 0.1, -3.32, 0.44], [s * 0.66, -4.15, 0.22]], { ...o, print: 'plain', light: s > 0 ? 1 : 0.84 });
      c.facet([[s * 0.5, -2.98, 0.4], [s * 0.2, -3.3, 0.48], [s * 0.56, -3.86, 0.32]], { tone: '#ff9ab8', own: true, thin: 0.5 });
    }
    c.facet([[-0.12, -2.92, 0.72], [0.12, -2.92, 0.72], [0, -2.76, 0.74]], { tone: '#4a2a48', own: true });
  });

/** Height of a branch at a place across the way; it grows out of the right slope. */
const lift = (x: number): number => BRANCH - 0.034 * (x - 1.5) ** 2 - (x > 9 ? 0.05 * (x - 9) ** 2 : 0);

const branch = (assets: Assets, k: number): Model =>
  fold(assets, `sleepbranch_${k}`, (c) => {
    const rng = new Random(`sleepbranch ${k}`);
    const xs = Array.from({ length: 17 }, (_, i) => 17 - i * 1.65);
    const thick = (x: number): number => 0.16 + 0.05 * (x + 9.4) ** 0.98;
    const o = { tone: pick(['#8a6a9c', '#a8745c', '#6a7aa8'] as const, k), print: 'grain', ink: 0.5 } as const;
    c.cut([...xs.map((x): readonly [number, number] => [x, lift(x) - thick(x)]), ...[...xs].reverse().map((x): readonly [number, number] => [x, lift(x) + thick(x) * 0.8])], { ...o, margin: 0.12, thick: 0.4 });
    for (const [x, long, a] of [[10.6, 4.2, 0.4], [5.6, 3.6, -0.3], [0.4, 3, 0.5], [-4, 2.4, -0.4]] as const) c.cut(moved(turned(cut([[-0.24, 0, 1], [0.24, 0, 1], [0.12, long * 0.6], [0, long, 1], [-0.12, long * 0.6]] as readonly Dot[]), a), x, lift(x)), { ...o, at: [0, 0, 0.1], margin: 0.06, thick: 0.2 });
    for (let i = 0; i < 22; i++) {
      const x = 12 - i;
      c.cut(moved(turned(leaf(rng.range(1.5, 2.4), rng.range(0.7, 1.1)), rng.range(-1.1, 1.1)), x, lift(x) + thick(x) * 0.5), { tone: pick(['#ffb05c', '#ff7a6c', '#f4d070', '#7ac8a0', '#f09ac8'], i * 3 + k), print: 'veins', ink: 0.45, at: [0, 0, 0.3 + (i % 3) * 0.12], margin: 0.07, thick: 0.1, thin: 0.6, glow: 0.05 });
    }
    // A little lantern for those who are afraid of the dark.
    const [lx, ly] = [0.6, lift(0.6)];
    c.thread([lx, ly, 0], [lx, ly - 1.5, 0], 0.04, '#f4e8d0');
    c.comb([[0.06, ly - 3.1], [0.5, ly - 2.95], [0.72, ly - 2.3], [0.5, ly - 1.65], [0.06, ly - 1.5]], c.fine ? 12 : 8, { tone: '#ffc05c', thin: 1, glow: 1.1, at: [lx, 0, 0] });
  });

/** A board on two threads. */
function board(): THREE.CanvasTexture {
  const pen = sheet(1024, 400, '#fbf0d6');
  pen.strokeStyle = '#b8486a';
  pen.lineWidth = 12;
  pen.strokeRect(26, 26, 972, 348);
  pen.textAlign = 'center';
  pen.fillStyle = '#3a2848';
  pen.font = `bold 132px ${SERIF}`;
  pen.fillText('TICHO!', 512, 176);
  pen.font = `italic 92px ${SERIF}`;
  pen.fillText('Skládáme sny.', 512, 300);
  pen.fillStyle = '#ffb84c';
  for (const x of [140, 884]) {
    trace(pen, star(3), x, 136, 14);
    pen.fill();
  }
  pen.fillStyle = '#e8607c';
  for (const x of [104, 920]) (trace(pen, heart(2), x, 286, 12), pen.fill());
  const t = new THREE.CanvasTexture(pen.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ------------------------------------------------------------------------------ what moves

/** Eyes on cards: a curved line as long as they sleep. Each pair opens at another distance, and then looks at the hero. */
function eyes(list: readonly { at: THREE.Vector3; right: THREE.Vector3; seed: number }[]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  // They hang upside down, and so do their eyes.
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ at, seed }) => [at.x, at.y, at.z, seed])), 4));
  g.setAttribute('aRight', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ right }) => right.toArray())), 3));
  g.instanceCount = list.length;
  const material = new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace; attribute vec3 aRight;
      ${GLSL_SHARED}
      ${GLSL_SEEN}
      varying vec2 vP, vLook; varying float vOpen; varying vec3 vW;
      void main() {
        vP = position.xy;
        vec3 at = (modelMatrix * vec4(aPlace.xyz, 1.0)).xyz, to = uHeroPos - at;
        // Behind him they stay awake.
        vec3 back = normalize(cross(aRight, vec3(0.0, 1.0, 0.0)));
        float off = length(to.xz) * step(0.0, dot(to, back));
        vOpen = 1.0 - smoothstep(22.0 + 26.0 * aPlace.w, 27.0 + 26.0 * aPlace.w, off);
        float blink = fract(uTime * 0.23 + aPlace.w * 7.0);
        vOpen *= 1.0 - smoothstep(0.03, 0.0, abs(blink - 0.5));
        vLook = clamp(vec2(dot(to, aRight), to.y) / 14.0, -1.0, 1.0) * 0.26;
        vW = at + aRight * position.x * 0.3 + vec3(0.0, position.y * 0.3, 0.0);
        gl_Position = seen(vW);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP, vLook; varying float vOpen; varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        float r = length(vP), soft = max(fwidth(r), 0.01);
        // Upside down: the lid comes from below.
        float lid = mix(0.95, -0.98, vOpen) - 0.3 * vP.x * vP.x * (1.0 - vOpen);
        float ball = smoothstep(0.86 + soft, 0.86 - soft, r) * smoothstep(lid - soft, lid + soft, vP.y) * step(0.02, vOpen);
        vec2 q = vP - vLook;
        vec3 c = mix(vec3(1.0, 0.94, 0.78), vec3(1.0, 0.66, 0.16), smoothstep(0.62 + soft, 0.62 - soft, length(q)));
        c = mix(c, vec3(0.05, 0.02, 0.08), smoothstep(0.4 + soft, 0.4 - soft, length(q)));
        c += smoothstep(0.17, 0.12, length(q - vec2(-0.2, -0.22)));
        // Asleep: only a lash line.
        float line = smoothstep(0.17, 0.1, abs(vP.y - 0.1 + 0.42 * vP.x * vP.x)) * smoothstep(0.86, 0.78, abs(vP.x)) * (1.0 - smoothstep(0.0, 0.25, vOpen));
        float ring = smoothstep(0.98 + soft, 0.98 - soft, r) * step(0.02, vOpen) * smoothstep(lid - 0.2, lid - 0.1, vP.y);
        float a = max(max(ball, line), ring);
        if (a < 0.02) discard;
        vec3 col = mix(vec3(0.12, 0.06, 0.16), c * 1.05, ball);
        gl_FragColor = vec4(atmosphere(col, vW, vec3(0.0, 0.0, 1.0)), a);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Snippets sink through the air around the hero, wherever he is. `asked`: 1 while there are answers in the air. */
function snow(asked: THREE.IUniform<number>): THREE.Mesh {
  const count = 460;
  const rng = new Random('snow');
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.6, 0, 0, -0.6, 0.35, 0, 0.6, 0.35, -1, 0.6, 0, 1, -0.6, 0, 1, 0.6, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]);
  const tone = new THREE.Color();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count * 4 }, () => rng.next())), 4));
  g.setAttribute('aTone', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => tone.set(pick(COLORS, i)).toArray()).flat()), 3));
  g.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uAsked: asked },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aTone;
      uniform float uAsked;
      ${GLSL_SHARED}
      ${GLSL_SEEN}
      varying vec3 vW, vN, vC;
      vec3 spin(vec3 p, vec3 axis, float a) { return p * cos(a) + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1.0 - cos(a)); }
      void main() {
        const vec3 BOX = vec3(56.0, 26.0, 56.0);
        vec3 middle = uHeroPos + normalize(uHeroPos - cameraPosition) * 17.0;
        vec3 p = aSeed.xyz * BOX;
        p.y -= uTime * (1.1 + aSeed.w * 1.2);
        p.xz += vec2(sin(uTime * 1.3 + aSeed.w * 40.0), cos(uTime * 1.1 + aSeed.x * 40.0)) * 0.8;
        p = mod(p - middle + BOX * 0.5, BOX) - BOX * 0.5 + middle;
        float a = uTime * (1.4 + 2.0 * aSeed.x) + aSeed.y * 9.0;
        vec3 axis = normalize(vec3(sin(aSeed.z * 40.0), 0.6, cos(aSeed.z * 40.0)));
        // Nothing lands in the eye of the camera, and nothing sinks through the ground.
        float size = (0.1 + 0.14 * aSeed.w) * smoothstep(2.5, 6.0, distance(p, cameraPosition)) * smoothstep(-6.4, -5.2, p.y - uHeroPos.y);
        // While a question is open, none sails between the eye and the answers: it would cover a letter.
        vec4 at = seen(p);
        float beside = smoothstep(1.0, 1.2, length((at.xy / max(at.w, 0.1) - vec2(0.0, 0.1)) / vec2(0.95, 0.5)));
        size *= mix(1.0, max(beside, smoothstep(24.0, 28.0, at.w)), uAsked);
        vW = p + spin(position * size, axis, a);
        vN = spin(vec3(sign(position.x + 1e-3) * -0.33, 0.0, 0.94), axis, a);
        vC = aTone;
        gl_Position = seen(vW);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vC;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        vec3 N = normalize(vN);
        if (dot(N, cameraPosition - vW) < 0.0) N = -N;
        vec3 lit = vC * (uMoonColor * (0.3 + 0.5 * abs(dot(N, uMoonDir))) + ambientLight(N) * 1.6 + sparkLight(vW, N) + 0.12);
        gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return mesh;
}

// -------------------------------------------------------------------------------- the valley

export class Valley {
  readonly group = new THREE.Group();
  private readonly path: FlightPath;
  private readonly map: LampMap;
  private readonly ground = confetti();
  private readonly notice = board();
  private readonly asked = { value: 0 };
  private flight: Flight | null = null;

  /** Built where the way begins at the origin; the passage itself lies somewhere else (see `enter`). */
  constructor(
    private readonly assets: Assets,
    sections: readonly Section[],
  ) {
    this.path = new FlightPath(sections);
    this.group.visible = false;
    const { path } = this;
    const box = new THREE.Box2();
    for (let s = -40; s <= path.length + 60; s += 10) box.expandByPoint(new THREE.Vector2(path.frame(s).px, path.frame(s).pz));
    this.map = new LampMap(box.min.x - 40, box.min.y - 40, box.max.x + 40, box.max.y + 40, 1.4);
    this.slopes();
    this.litter();
    this.sleepers();
    const snippets = snow(this.asked);
    let before = 0;
    snippets.onBeforeRender = () => {
      const now = G.uTime.value;
      this.asked.value = THREE.MathUtils.damp(this.asked.value, this.flight?.challenge ? 1 : 0, 4, now - before);
      before = now;
    };
    this.group.add(snippets);
    this.map.build();
  }

  /** Height of the snippets at a place, relative to the way. They leave the way free. */
  private height(s: number, x: number): number {
    const { width, height } = this.path.frame(s);
    const out = Math.max(0, Math.abs(x) - (width - 0.6));
    const waves = fbm(x * 0.11, s * 0.045, x < 0 ? 5 : 0, 3);
    return -(height + 2.3) + 1.15 * out ** 1.42 * (1 + 0.24 * waves) + 0.7 * waves;
  }

  private spot(s: number, x: number, y: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.path.point(s, x, y, p);
    return p;
  }

  private add(mesh: THREE.Object3D): void {
    this.group.add(mesh);
  }

  private slopes(): void {
    const across = [...COLUMNS.slice(1).reverse().map((x) => -x), ...COLUMNS];
    const n = across.length;
    const material = pictured('book', this.ground, TILE, TILE);
    for (let start = -30; start < this.path.length + 40; start += PIECE) {
      const rows = PIECE / 3;
      const [position, uv, index]: [number[], number[], number[]] = [[], [], []];
      for (let j = 0; j <= rows; j++) {
        const s = start + j * 3;
        let run = -17;
        across.forEach((x, i) => {
          const y = this.height(s, x);
          if (i > 0) run += Math.hypot(x - (across[i - 1] as number), y - this.height(s, across[i - 1] as number));
          position.push(...this.spot(s, x, y).toArray());
          uv.push(run / TILE, s / TILE);
          if (i < n - 1 && j < rows) {
            const q = j * n + i;
            index.push(q, q + 1, q + n + 1, q, q + n + 1, q + n);
          }
        });
      }
      const count = position.length / 3;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(count * 3).fill(0.46), 3));
      g.setAttribute('aSheet', new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
      g.setAttribute('aFold', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0, 0, 0, 1]).flat(), 4));
      g.setIndex(index);
      g.computeVertexNormals();
      this.add(new THREE.Mesh(g, material));
    }
    const rng = new Random('valley lamps');
    let k = 0;
    for (let s = 0; s < this.path.length + 20; s += 13, k++) {
      const p = this.spot(s, (k % 2 ? 1 : -1) * rng.range(5, 12), 0);
      this.map.add(p.x, p.z, rng.range(12, 20), new THREE.Color(pick(LAMPS, k * 2)).multiplyScalar(0.6));
    }
  }

  /** Many copies of a model, in pieces along the way. `light`: the snippets are darker than the bats, who have to be seen. */
  private copies(model: Model, list: readonly { s: number; matrix: THREE.Matrix4; tint: string }[], light = 1): void {
    const { geometry } = this.assets.parts(model.near)[0] as { geometry: THREE.BufferGeometry };
    const pieces = new Map<number, { matrix: THREE.Matrix4; tint: string }[]>();
    for (const { s, matrix, tint } of list) {
      const key = Math.floor(s / PIECE);
      const found = pieces.get(key) ?? [];
      found.push({ matrix, tint });
      pieces.set(key, found);
    }
    const tone = new THREE.Color();
    for (const found of pieces.values()) {
      const mesh = new THREE.InstancedMesh(geometry, paper('still'), found.length);
      found.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, tone.set(tint).multiplyScalar(light));
      });
      mesh.computeBoundingSphere();
      this.add(mesh);
    }
  }

  private litter(): void {
    const { path, assets } = this;
    const rng = new Random('litter');
    const lists: { s: number; matrix: THREE.Matrix4; tint: string }[][] = [[], [], [], []];
    const [side, up, normal] = [new THREE.Vector3(), new THREE.Vector3(0, 1, 0), new THREE.Vector3()];
    const [a, b] = [new THREE.Quaternion(), new THREE.Quaternion()];
    for (let i = 0; i < 3400; i++) {
      const s = rng.range(-20, path.length + 20);
      const x = (rng.next() + rng.next() * 0.5 - 0.75) * 19;
      const p = this.spot(s, x, this.height(s, x) + 0.06);
      // It lies on the slope, more or less.
      side.copy(this.spot(s, x + 0.4, this.height(s, x + 0.4))).sub(this.spot(s, x - 0.4, this.height(s, x - 0.4))).normalize();
      normal.crossVectors(side, this.spot(s, x, 0).sub(this.spot(s + 1, x, 0))).normalize();
      if (normal.y < 0) normal.negate();
      a.setFromUnitVectors(up, normal);
      b.setFromEuler(new THREE.Euler(rng.range(-0.5, 0.5), rng.range(0, TAU), rng.range(-0.5, 0.5)));
      const k = i % 7 === 0 ? 3 : i % 3;
      (lists[k] as (typeof lists)[number]).push({ s, matrix: new THREE.Matrix4().compose(p, a.multiply(b), new THREE.Vector3().setScalar(rng.range(0.4, 1.15))), tint: rng.pick(COLORS) });
    }
    lists.forEach((list, k) => this.copies(snippet(assets, k), list, 0.55));
    // Sheets from which something has been cut out stick in the slopes, with a light behind them.
    for (let k = 0; k < 11; k++) {
      const s = 34 + k * 60;
      const x = (k % 2 ? 1 : -1) * 13.4;
      const matrix = new THREE.Matrix4().compose(this.spot(s, x, this.height(s, x) - 1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -path.heading(s) - Math.sign(x) * 0.35, Math.sign(x) * -0.12)), new THREE.Vector3().setScalar(0.36));
      this.copies(standee(assets, k % 5), [{ s, matrix, tint: pick(COLORS, k * 3) }]);
      const p = this.spot(s + 5, x, 0);
      this.map.add(p.x, p.z, 13, new THREE.Color('#ffd090').multiplyScalar(1.1));
    }
  }

  private sleepers(): void {
    const { path, assets } = this;
    const rng = new Random('sleepers');
    const branches: { s: number; matrix: THREE.Matrix4; tint: string }[][] = [[], [], []];
    const bats: { s: number; matrix: THREE.Matrix4; tint: string }[][] = [[], [], [], []];
    const looks: { at: THREE.Vector3; right: THREE.Vector3; seed: number }[] = [];
    let n = 0;
    for (let s = 46, k = 0; s < path.length + 10; s += 37, k++) {
      const mirror = k % 2 ? -1 : 1;
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -path.heading(s));
      (branches[k % 3] as (typeof branches)[number]).push({ s, matrix: new THREE.Matrix4().compose(this.spot(s, 0, 0), turn, new THREE.Vector3(mirror, 1, 1)), tint: '#ffffff' });
      const f = path.frame(s);
      const right = new THREE.Vector3(f.rx, 0, f.rz).normalize();
      const back = new THREE.Vector3(-f.tx, 0, -f.tz).normalize();
      PERCHES.forEach((x, i) => {
        if ((k + i) % 5 === 3) return;
        const size = rng.range(0.92, 1.12);
        const p = this.spot(s, x * mirror, lift(x) - 0.3).addScaledVector(back, 0.5);
        (bats[n % 4] as (typeof bats)[number]).push({ s, matrix: new THREE.Matrix4().compose(p, turn, new THREE.Vector3().setScalar(size)), tint: pick(COLORS, n * 3) });
        const seed = rng.next();
        for (const e of [-1, 1]) looks.push({ at: p.clone().addScaledVector(right, e * 0.27 * size).setY(p.y - 2.84 * size).addScaledVector(back, 0.66 * size), right, seed });
        n++;
      });
      const p = this.spot(s, 0, 0);
      this.map.add(p.x, p.z, 15, new THREE.Color('#ffc070').multiplyScalar(0.8));
    }
    branches.forEach((list, k) => this.copies(branch(assets, k), list));
    bats.forEach((list, k) => this.copies(sleeper(assets, k), list));
    this.add(eyes(looks));

    // The notice hangs from the first branch.
    const g = new THREE.PlaneGeometry(9.2, 3.6);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    g.setAttribute('aSheet', new THREE.Float32BufferAttribute([0, 0, 0, 0].flatMap(() => [0, 0.5, 0, 0.16]), 4));
    g.setAttribute('aFold', new THREE.Float32BufferAttribute(new Float32Array(16), 4));
    const notice = new THREE.Mesh(g, pictured('book', this.notice, 9.2, 3.6));
    notice.position.copy(this.spot(43, 0, 8.4));
    notice.rotation.y = -path.heading(43);
    this.add(notice);
  }

  /** Somebody has come through the door: the valley is where his way is now. */
  enter(scene: THREE.Object3D, flight: Flight): void {
    this.flight = flight;
    const [there, here] = [flight.path.frame(0), this.path.frame(0)];
    const { position } = this.group;
    position.set(there.px - here.px, there.py - here.py, there.pz - here.pz);
    scene.add(this.group);
    this.group.visible = true;
    this.map.use(position.x, position.z);
  }

  leave(home: THREE.Object3D): void {
    this.group.visible = false;
    home.add(this.group);
  }

  dispose(): void {
    this.map.dispose();
    this.ground.dispose();
    this.notice.dispose();
    this.group.removeFromParent();
    this.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const geometry = node.geometry as THREE.BufferGeometry;
      if (node instanceof THREE.InstancedMesh) node.dispose();
      else if (!geometry.userData.shared) geometry.dispose();
    });
  }
}
