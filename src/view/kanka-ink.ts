import * as THREE from 'three';

import { filmMaterial } from './film';
import { gearMaterial } from './gear';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';

/**
 * What Captain Kaňka is made of: a belly of glass with ink in it that slops about, and the letters he has
 * drunk, inside and in the air. How he moves is in kanka.ts.
 */

const { clamp, damp } = THREE.MathUtils;

/** The model (tools/blender/kanka.py), in its own units: middle and radius of the ball below the point it hangs from. */
const BALL = { down: 0.99, radius: 1.05 };
/** The end of the mosquito, seen from the middle of the ball: there he is striped. */
const TAIL = new THREE.Vector3(0, -0.62, -0.78).normalize();

// ------------------------------------------------------------------------------------ letters

/** No capital but his own and the first one: he likes the vowels best. */
const GLYPHS = 'aábčdďeěghijklmnoóřsštťuůvyýzžAK';
const COLUMNS = 8;
const ROWS = 4;
const CELL = 128;

let glyphs: THREE.CanvasTexture | null = null;
/** All letters on one picture. Red: the letter, green: the light around it. */
function glyphTexture(): THREE.CanvasTexture {
  if (glyphs) return glyphs;
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * CELL;
  canvas.height = ROWS * CELL;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#000';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = 'lighter';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `800 ${CELL * 0.72}px 'Baloo 2 Variable', 'Trebuchet MS', sans-serif`;
  [...GLYPHS].forEach((glyph, i) => {
    const x = ((i % COLUMNS) + 0.5) * CELL;
    const y = (Math.floor(i / COLUMNS) + 0.5) * CELL;
    // In the middle of its cell, whatever it wears on its head or lets hang down.
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = c.measureText(glyph);
    const base = y + (up - down) / 2;
    c.save();
    c.beginPath();
    c.rect(x - CELL / 2, y - CELL / 2, CELL, CELL);
    c.clip();
    c.fillStyle = '#f00';
    c.fillText(glyph, x, base);
    // Only the shadow of a letter outside of the picture falls into it.
    c.shadowColor = '#0f0';
    c.shadowBlur = CELL * 0.16;
    c.shadowOffsetX = canvas.width * 2;
    c.fillText(glyph, x - canvas.width * 2, base);
    c.restore();
  });
  glyphs = new THREE.CanvasTexture(canvas);
  glyphs.anisotropy = 4;
  return glyphs;
}

const GLSL_GLYPH = /* glsl */ `
uniform sampler2D tGlyphs;
/** Letter in the cell (column, row from the top) at p, -1 to 1; level = how small it is drawn. */
vec2 glyph(vec2 cell, vec2 p, float level) {
  return textureLod(tGlyphs, vec2(cell.x + 0.5 + p.x * 0.5, ${ROWS.toFixed(1)} - cell.y - 0.5 + p.y * 0.5) / vec2(${COLUMNS.toFixed(1)}, ${ROWS.toFixed(1)}), level).rg;
}`;

const cellOf = (i: number): readonly [column: number, row: number] => [i % COLUMNS, Math.floor(i / COLUMNS)];

interface Flurry {
  position: THREE.Vector3;
  count: number;
  /** Base velocity and random spread. */
  velocity?: THREE.Vector3;
  spread?: number;
  size?: number;
  life?: number;
  /** How fast they rise in the end. */
  rise?: number;
  radius?: number;
}

const FLYING = 260;
const LIGHTS = ['#ffe9b0', '#fff6da', '#ffd36b', '#c9d2ff', '#9fb0ff'].map((c) => new THREE.Color(c));

/** Letters in the air: they fly apart, find out that they are free, and float away upwards. */
export class Letters {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = attribute(FLYING);
  private readonly fly = attribute(FLYING);
  private readonly kind = attribute(FLYING);
  private readonly tone = attribute(FLYING);
  private next = 0;
  private until = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < FLYING; i++) this.from.setW(i, -100);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aFly', this.fly);
    g.setAttribute('aKind', this.kind);
    g.setAttribute('aTone', this.tone);
    g.instanceCount = FLYING;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), tGlyphs: { value: glyphTexture() } },
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aFly, aKind, aTone;
          uniform float uTime;
          varying vec2 vP, vCell; varying vec3 vTone; varying float vA;
          void main() {
            float age = uTime - aFrom.w, t = age / aKind.x, seed = aFly.w;
            vP = position.xy; vTone = aTone.rgb; vA = 0.0;
            vCell = vec2(mod(aKind.z, ${COLUMNS.toFixed(1)}), floor(aKind.z / ${COLUMNS.toFixed(1)}));
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec3 p = aFrom.xyz + aFly.xyz * (1.0 - exp(-2.1 * age)) / 2.1;
            // At first they are flung away, then they swing upwards like something very light.
            p.y += aKind.w * age * age / (0.6 + age);
            p.xz += vec2(sin(age * 2.6 + seed * 40.0), cos(age * 2.1 + seed * 70.0)) * 0.7 * smoothstep(0.3, 1.4, age);
            vec4 m = viewMatrix * vec4(p, 1.0);
            float near = smoothstep(2.0, 8.0, -m.z);
            vA = near * smoothstep(1.0, 0.62, t);
            float size = aKind.y * smoothstep(0.0, 0.1, t) * (1.0 + 0.5 * smoothstep(0.22, 0.08, t)) * (1.0 - 0.45 * t);
            // They lean to and fro, but nobody has to stand on his head to read them.
            float a = (seed - 0.5) * 0.7 + 0.45 * sin(age * (2.2 + seed) + seed * 30.0);
            m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP, vCell; varying vec3 vTone; varying float vA;
          ${GLSL_GLYPH}
          void main() {
            vec2 g = glyph(vCell, vP, log2(max(length(fwidth(vP)) * ${(CELL / 2.83).toFixed(1)}, 1.0)));
            float ink = smoothstep(0.3, 0.6, g.r);
            gl_FragColor = vec4(vTone * (ink * 1.25 + g.g * 0.55), ink * 0.9) * vA;
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 51;
  }

  burst(options: Flurry, now: number): void {
    const { position, count, velocity, spread = 12, size = 1, life = 2.2, rise = 7, radius = 1 } = options;
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % FLYING;
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const m = spread * (0.35 + 0.65 * Math.random());
      const [dx, dy, dz] = [Math.cos(a) * r, u, Math.sin(a) * r];
      this.from.setXYZW(k, position.x + dx * radius, position.y + dy * radius, position.z + dz * radius, now - Math.random() * 0.05);
      this.fly.setXYZW(k, (velocity?.x ?? 0) + dx * m, (velocity?.y ?? 0) + dy * m, (velocity?.z ?? 0) + dz * m, Math.random());
      this.kind.setXYZW(k, life * (0.7 + 0.5 * Math.random()), size * (0.75 + 0.5 * Math.random()), Math.floor(Math.random() * GLYPHS.length), rise * (0.7 + 0.6 * Math.random()));
      const tone = LIGHTS[Math.floor(Math.random() * LIGHTS.length)] as THREE.Color;
      this.tone.setXYZW(k, tone.r, tone.g, tone.b, 1);
    }
    for (const a of [this.from, this.fly, this.kind, this.tone]) a.needsUpdate = true;
    this.until = Math.max(this.until, now + life * 1.3);
  }

  update(now: number): void {
    this.mesh.visible = now < this.until;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

function attribute(count: number): THREE.InstancedBufferAttribute {
  return new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
}

// ----------------------------------------------------------------------------------- the ink

/** The letters in the ink, where they like to be and how large they are. The last ones are lost first. */
const SWIM = [
  ['A', 0.05, -0.6, 0.42, 0.3], ['e', -0.36, -0.4, 0.46, 0.27], ['ř', 0.42, -0.34, 0.42, 0.29], ['K', 0.02, -0.16, 0.6, 0.34],
  ['a', -0.48, 0.02, 0.34, 0.28], ['ý', 0.46, 0.1, 0.24, 0.29], ['i', -0.14, 0.24, 0.12, 0.25], ['o', 0.16, 0.3, -0.3, 0.25],
] as const;
const SWIMMERS = SWIM.length;
const BUBBLES = 7;

/**
 * The ball of glass and everything in it. Every ray is followed through the glass into the ink: that shows
 * how deep a letter swims, and the ink stays level in a ball that rolls. All places in it are counted in
 * radii of the ball from its middle, along the axes of the world.
 */
function inkMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared(),
      tGlyphs: { value: glyphTexture() },
      uMiddle: { value: new THREE.Vector3(0, -BALL.down, 0) },
      uRadius: { value: BALL.radius },
      uTail: { value: TAIL },
      /** Which way is up for the ink, how high it stands, how rough it is, and how the glass trembles. */
      uUp: { value: new THREE.Vector3(0, 1, 0) },
      uFill: { value: 0 },
      uWave: { value: 0 },
      uJelly: { value: 0 },
      uLetters: { value: Array.from({ length: SWIMMERS }, () => new THREE.Vector4()) },
      uCells: { value: Array.from({ length: SWIMMERS }, () => new THREE.Vector4()) },
      uBubbles: { value: Array.from({ length: BUBBLES }, () => new THREE.Vector4()) },
      uFlash: { value: 0 },
    },
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      uniform vec3 uMiddle, uTail; uniform float uRadius, uTime, uJelly;
      varying vec3 vP, vEye, vW, vN, vBehind; varying float vTail;
      void main() {
        mat3 m = mat3(modelMatrix);
        vec3 size = vec3(length(m[0]), length(m[1]), length(m[2]));
        mat3 turn = mat3(m[0] / size.x, m[1] / size.y, m[2] / size.z);
        vec3 p = (position - uMiddle) / uRadius;
        vP = turn * p;
        vN = turn * (p / size);
        vTail = dot(p, uTail);
        vBehind = turn * uTail;
        vEye = turn * (((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - uMiddle) / uRadius);
        float tremble = uJelly * (sin(p.y * 4.0 - uTime * 19.0) + 0.6 * sin(p.x * 5.0 + uTime * 15.0) + 0.5 * sin(p.z * 6.0 - uTime * 17.0));
        vec4 w = modelMatrix * vec4(position + p * uRadius * tremble, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vEye, vW, vN, vBehind; varying float vTail;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_NOISE}
      ${GLSL_GLYPH}
      uniform vec3 uUp; uniform float uFill, uWave, uFlash;
      uniform vec4 uLetters[${SWIMMERS}], uCells[${SWIMMERS}], uBubbles[${BUBBLES}];
      const float WALL = 0.955;
      const vec3 BLUE = vec3(0.022, 0.045, 0.6), GRAPE = vec3(0.115, 0.026, 0.4), PALE = vec3(0.36, 0.45, 1.0);

      float waves(vec3 p) { return uWave * (0.5 * sin(p.x * 6.0 + uTime * 9.0) + 0.32 * sin(p.z * 7.0 - uTime * 7.4 + 1.3) + 0.18 * sin((p.x - p.z) * 12.0 + uTime * 13.0)); }
      float above(vec3 p) { return dot(p, uUp) - uFill - waves(p); }
      float between(float a, float b, float soft, float x) { return smoothstep(a - soft, a + soft, x) * smoothstep(b + soft, b - soft, x); }

      void main() {
        vec3 P = normalize(vP), d = normalize(P - vEye), N = normalize(vN);
        mat3 look = mat3(viewMatrix);
        vec3 right = vec3(look[0][0], look[1][0], look[2][0]), up = vec3(look[0][1], look[1][1], look[2][1]), back = vec3(look[0][2], look[1][2], look[2][2]);
        float facing = max(-dot(d, P), 0.0);
        // A light from the upper left that is always there: glass without a light in it looks like a hole.
        vec3 key = normalize(back * 0.5 + up * 0.72 - right * 0.5);
        vec3 light = ambientLight(N) * 1.5 + uMoonColor * max(dot(N, uMoonDir) * 0.6 + 0.4, 0.0) * 0.6 + lampLight(vW, N) * 0.5 + sparkLight(vW, N) + vec3(0.5, 0.5, 0.62) * (0.65 + 0.5 * max(dot(P, key), 0.0));

        vec3 c = vec3(0.0);
        float cover = 0.0;
        vec3 r = refract(d, P, 0.88);
        float b = dot(P, r), q = b * b - 1.0 + WALL * WALL;
        if (q > 0.0) {
          float t0 = -b - sqrt(q), t1 = -b + sqrt(q);
          float s0 = above(P + r * t0), s1 = above(P + r * t1);
          // Where the view goes through the surface of the ink.
          float fall = dot(r, uUp);
          float ts = abs(fall) > 1e-4 ? (uFill - dot(P, uUp)) / fall : t1;
          ts = abs(fall) > 1e-4 ? (uFill + waves(P + r * clamp(ts, t0, t1)) - dot(P, uUp)) / fall : t1;
          ts = clamp(ts, t0, t1);
          float from = s0 < 0.0 ? t0 : s1 < 0.0 ? ts : t1;
          float to = s1 < 0.0 ? t1 : s0 < 0.0 ? ts : t1;
          float thick = max(to - from, 0.0);
          float edge = max(fwidth(s0) * 1.4, 0.016);

          // The ink itself: blue where it is thin and high, violet where it is deep.
          vec3 inside = P + r * mix(from, to, 0.45);
          vec3 tone = mix(GRAPE, BLUE, smoothstep(-0.95, 0.35, dot(inside, uUp) - 0.25 * thick));
          cover = 1.0 - exp(-thick * 7.0);
          c = tone * light * mix(1.5, 0.62, smoothstep(0.1, 1.75, thick));
          // The ball is a lens: what comes in at the top left gathers at the bottom right.
          float gather = max(dot(P + r * t1, -key) / WALL, 0.0);
          c += mix(tone, PALE * 0.5, 0.35) * (0.5 * pow(gather, 5.0) + 0.25 * gather * gather) * light;
          c += tone * uMoonColor * pow(max(dot(r, uMoonDir), 0.0), 7.0) * 1.6;
          // It shines a little by itself, most of all in the middle: in a dark room it would be a black hole.
          c += mix(tone, BLUE * vec3(3.0, 2.4, 1.0), 0.45) * (0.34 + 0.5 * smoothstep(0.95, 0.1, length(inside - vec3(0.0, -0.1, 0.0))));
          c *= cover;

          // Letters and bubbles, each as far inside as it swims.
          float level = log2(max(length(fwidth(vP)) * ${(CELL / 2.83).toFixed(1)}, 0.02) / 0.3);
          float words = 0.0, glow = 0.0, foam = 0.0;
          vec3 written = vec3(0.0);
          for (int i = 0; i < ${SWIMMERS}; i++) {
            vec4 at = uLetters[i], cell = uCells[i];
            if (at.w < 0.01) continue;
            vec3 rel = at.xyz - P;
            float far = dot(rel, r);
            vec3 off = r * far - rel;
            vec2 p = vec2(dot(off, right), dot(off, up)) / at.w;
            p = vec2(p.x * cell.z + p.y * cell.w, p.y * cell.z - p.x * cell.w);
            if (max(abs(p.x), abs(p.y)) > 1.0) continue;
            vec2 g = glyph(cell.xy, p, max(level - log2(at.w / 0.3), 0.0));
            // The deeper it swims, the more it has the colour of the ink.
            float dim = exp(-max(min(far, to) - from, 0.0) * 0.7), here = smoothstep(0.28, 0.6, g.r);
            written = mix(written, mix(vec3(0.32, 0.34, 1.0), vec3(1.5, 1.12, 0.52), dim * dim), here * step(words, dim));
            words = max(words, here * mix(0.55, 1.0, dim));
            glow = max(glow, g.g * dim);
          }
          for (int i = 0; i < ${BUBBLES}; i++) {
            vec4 at = uBubbles[i];
            vec3 rel = at.xyz - P;
            float far = dot(rel, r);
            vec3 off = r * far - rel;
            float o = length(off) / max(at.w, 1e-3);
            if (o > 1.0) continue;
            float gleam = smoothstep(0.55, 0.9, o) * smoothstep(1.0, 0.9, o) + smoothstep(0.3, 0.1, length(vec2(dot(off, right), dot(off, up)) / max(at.w, 1e-3) - vec2(-0.35, 0.35)));
            foam = max(foam, gleam * exp(-max(far - from, 0.0) * 1.3));
          }
          c += vec3(0.75, 0.5, 0.42) * 0.42 * glow * cover;
          c = mix(c, written, words);
          c += PALE * foam * 0.85;
          cover = max(cover, max(words, foam * 0.8));

          // Looked at from above, the ink has a skin that mirrors, and climbs a little up the glass.
          if (s0 > 0.0 && s1 < 0.0) {
            vec3 on = P + r * ts;
            float flat_ = pow(1.0 - abs(fall), 2.0);
            vec3 skin = mix(BLUE * 0.75, PALE * 0.8, 0.18 + 0.5 * flat_) * light * 0.8 + PALE * smoothstep(0.86, WALL, length(on)) * 0.55;
            skin += PALE * smoothstep(0.55, 0.95, sin(on.x * 5.0 + on.z * 3.0 + waves(on) * 60.0 + uTime * 1.5)) * 0.12;
            float shows = smoothstep(0.0, edge, s0) * 0.9;
            c = mix(c, skin, shows);
            cover = mix(cover, 1.0, shows);
          }
          // Through the empty part one sees the dark inside of the mosquito, not where his end is fastened.
          float root = smoothstep(0.3, 0.5, dot(P + r * t1, vBehind)) * (1.0 - cover);
          c = mix(c, vec3(0.05, 0.022, 0.13) * (0.6 + light), root);
          cover = max(cover, root);
          // Above it the glass is still wet, and the ink runs back down.
          float a = atan(P.x, P.z) * 5.0, high = max(s0, 0.0);
          float runs = smoothstep(0.42, 0.7, noise3(vec3(a, P.y * 1.1 + uTime * 0.12, 3.0))) * smoothstep(0.75, 0.0, high);
          float wet = (0.16 + 0.5 * runs) * smoothstep(0.0, edge, s0);
          c = mix(c, mix(BLUE, GRAPE, 0.35) * light * 1.1, wet * (1.0 - cover * 0.6));
          cover = max(cover, wet);
          // The line at which it touches the glass: how full he is can be seen from far away.
          float line = smoothstep(edge * 1.6, 0.0, abs(s0 - edge * 0.4));
          c = mix(c, vec3(0.62, 0.72, 1.3), line * 0.85);
          cover = max(cover, line * 0.9);
        }

        // Behind he has the stripes of a mosquito.
        float ring = smoothstep(0.42, 0.66, vTail), stripe = smoothstep(-0.25, 0.25, sin(acos(clamp(vTail, -1.0, 1.0)) * 17.0 + 0.6));
        c = mix(c, mix(vec3(0.72, 0.55, 0.38), vec3(0.1, 0.035, 0.19), stripe) * light * 0.75, ring * 0.92);
        cover = max(cover, ring * 0.92);

        // The glass: a bright rim against dark rooms, the window of a room, a soft light below.
        float fresnel = pow(1.0 - facing, 3.0);
        vec3 rim = mix(PALE, vec3(0.75, 0.84, 1.25), fresnel) * (0.55 + 0.3 * dot(light, vec3(0.33)));
        c = mix(c, rim, fresnel * 0.8);
        cover = max(cover, fresnel * 0.9);
        vec2 on = vec2(dot(P, right), dot(P, up)) / (1.0 + max(dot(P, back), 0.0));
        float far = length(on), turn = atan(on.y, on.x);
        // Low enough to be seen under the coat. The angle is counted from the left, where atan jumps.
        turn = mod(turn, 6.2831853) - 3.1415927;
        float pane = between(0.5, 0.74, 0.015, far) * between(-0.18, 0.46, 0.025, turn) * (1.0 - 0.8 * between(0.12, 0.155, 0.012, turn)) * (1.0 - 0.8 * between(0.612, 0.632, 0.006, far));
        float below = between(0.8, 0.88, 0.05, far) * between(2.1, 2.7, 0.25, turn);
        float shine = pane * 0.5 + below * 0.3 + pow(max(dot(reflect(d, P), uMoonDir), 0.0), 90.0) * 1.2;
        c += vec3(0.86, 0.92, 1.1) * shine;
        cover = min(1.0, max(cover, shine));

        c = mix(c, vec3(1.6) * cover, uFlash);
        gl_FragColor = vec4(mix(atmosphere(c, vW, N), c, 0.8), cover);
      }`,
  });
}

/** Wings of a mosquito, splashed with ink from one end to the other. */
let film: THREE.ShaderMaterial | null = null;
function stainedFilm(): THREE.ShaderMaterial {
  if (film) return film;
  const { vertexShader, fragmentShader } = filmMaterial();
  film = new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader,
    // Light as before; only where a splash lies, nothing shines through.
    fragmentShader: fragmentShader.replace('varying vec3 vW, vN;', `${GLSL_NOISE} varying vec3 vW, vN;`).replace(/gl_FragColor = vec4\((.+), 1\.0\);/, (_, lit: string) => `
        vec2 s = vT * vec2(7.0, 3.0);
        float splash = 0.0;
        for (int i = 0; i < 4; i++) {
          vec2 cell = floor(s - 0.5) + vec2(float(i % 2), float(i / 2));
          vec2 at = cell + 0.25 + 0.5 * vec2(hash12(cell + 3.1), hash12(cell + 7.7));
          float size = 0.42 * hash12(cell + 1.3) - 0.06;
          splash = max(splash, smoothstep(size + 0.05, size - 0.05, length((s - at) * vec2(1.0, 0.8)) + 0.025 * sin(atan(s.y - at.y, s.x - at.x) * 3.0 + cell.x)));
        }
        gl_FragColor = vec4(mix(${lit}, vec3(0.03, 0.045, 0.42), splash * 0.92), splash * 0.92);`),
  });
  return film;
}

const pale = new Map<string, THREE.ShaderMaterial>();
/**
 * Paper and china. Large white things would outshine his face in the light that the captains get, and the
 * blue of the night would take the cream out of the paper.
 */
function paleMaterial(name: 'paper' | 'china'): THREE.ShaderMaterial {
  const found = pale.get(name);
  if (found) return found;
  const like = gearMaterial(name === 'paper' ? 'cloth' : 'tooth', 'boss');
  const material = new THREE.ShaderMaterial({
    name,
    side: like.side,
    uniforms: { ...like.uniforms, uLift: { value: 1 }, uFill: { value: 1.9 }, uFlash: { value: 0 }, uTint: { value: name === 'paper' ? new THREE.Color(1.12, 0.95, 0.56) : new THREE.Color(1, 0.95, 0.78) } },
    vertexShader: like.vertexShader,
    fragmentShader: like.fragmentShader,
  });
  pale.set(name, material);
  return material;
}

/** His own material for a part of the model, or null when it is like everybody's. */
export function kankaMaterial(name: string): THREE.ShaderMaterial | null {
  if (name === 'ink') return inkMaterial();
  if (name === 'film') return stainedFilm();
  return name === 'paper' || name === 'china' ? paleMaterial(name) : null;
}

interface Swimmer {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  home: THREE.Vector3;
  size: number;
  phase: number;
  /** 0 = gone, 1 = there. */
  there: number;
}

/** The ink in the ball: it slops about when he moves, and carries the letters along. */
export class Ink {
  private readonly u: Record<string, THREE.IUniform>;
  private readonly letters: Swimmer[] = [];
  private readonly bubbles = Array.from({ length: BUBBLES }, () => ({ at: new THREE.Vector3(0, 2, 0), size: 0, speed: 0, wait: Math.random() * 2 }));
  /** Where he is in the flight: to the right, up, towards the player. The same place in the world, and how the flight lies there. */
  readonly flown = new THREE.Vector3();
  readonly from = new THREE.Vector3();
  readonly frame = new THREE.Quaternion();
  /** Slope of the surface along the axes of the flight, how fast it changes, and the movement of the ball that causes it. */
  private readonly slope = new THREE.Vector2();
  private readonly swing = new THREE.Vector2();
  private readonly place = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private readonly push = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private known = false;
  private rough = 0;
  private jelly = 0;

  constructor(private readonly ball: THREE.Mesh) {
    this.u = (ball.material as THREE.ShaderMaterial).uniforms;
    ball.renderOrder = 1;
    SWIM.forEach(([glyph, x, y, z, size], i) => {
      const home = new THREE.Vector3(x, y, z);
      this.letters.push({ at: home.clone(), speed: new THREE.Vector3(), home, size, phase: i * 1.7, there: 1 });
      const [column, row] = cellOf(GLYPHS.indexOf(glyph));
      ((this.u.uCells as THREE.IUniform).value[i] as THREE.Vector4).set(column, row, 1, 0);
    });
  }

  /** Only this part of the letters is in it from the start. */
  settle(left: number): void {
    this.letters.forEach((letter, i) => (letter.there = i < Math.round(left * SWIMMERS) ? 1 : 0));
    this.known = false;
  }

  dispose(): void {
    (this.ball.material as THREE.Material).dispose();
  }

  /** Something has struck him, or he has jumped. */
  shake(power: number): void {
    this.rough = Math.min(1, this.rough + power);
    this.jelly = Math.min(1, this.jelly + power * 0.8);
    this.swing.x += (Math.random() - 0.5) * 9 * power;
    this.swing.y += (Math.random() - 0.5) * 9 * power;
    for (const { speed } of this.letters) speed.add(this.v.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(3 * power));
  }

  /**
   * `fill`: how high it stands, -1 to 1. `left`: the part of the letters that is still in it. `fizz`: 0 to 1,
   * bubbles. `yaw`: where he looks. The letters stay before him, but they need a moment to follow.
   */
  update(dt: number, fill: number, left: number, fizz: number, yaw: number): void {
    const { slope, swing, push, v, u } = this;
    if (dt <= 0) return;
    // How the middle of the ball is being pushed, as the player sees it: that the whole company flies on, brakes or
    // dashes is not his movement. Smoothed, because single pictures come unevenly.
    this.ball.localToWorld(v.set(0, -BALL.down, 0)).sub(this.from).applyQuaternion(this.q.copy(this.frame).invert()).add(this.flown);
    push.set(0, 0, 0);
    if (this.known && v.distanceTo(this.place) < 12) {
      push.copy(this.speed).negate();
      this.speed.lerp(this.place.subVectors(v, this.place).divideScalar(dt), 1 - Math.exp(-dt * 14));
      push.add(this.speed).divideScalar(dt);
      // The slope it wants to have. A gentle swing is seen from far away, and in a wild one it does not stand on its head.
      push.multiplyScalar(0.55 / (14 + push.length()));
    } else this.speed.set(0, 0, 0);
    this.known = true;
    this.place.copy(v);
    for (let rest = dt; rest > 0; rest -= 1 / 60) {
      const h = Math.min(rest, 1 / 60);
      swing.x += ((push.x - slope.x) * 46 - swing.x * 2.4) * h;
      swing.y += ((push.z - slope.y) * 46 - swing.y * 2.4) * h;
      slope.addScaledVector(swing, h).clampLength(0, 0.75);
    }
    this.rough = damp(this.rough, 0, 1.5, dt);
    this.jelly = damp(this.jelly, 0, 3.4, dt);
    const lies = this.push.set(slope.x, 0, slope.y).applyQuaternion(this.frame);
    ((u.uUp as THREE.IUniform).value as THREE.Vector3).set(lies.x, 1 + lies.y, lies.z).normalize();
    (u.uFill as THREE.IUniform).value = fill;
    (u.uWave as THREE.IUniform).value = 0.006 + 0.075 * this.rough + Math.min(0.05, swing.length() * 0.012);
    (u.uJelly as THREE.IUniform).value = this.jelly * 0.022;

    const t = G.uTime.value;
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const places = (u.uLetters as THREE.IUniform).value as THREE.Vector4[];
    const cells = (u.uCells as THREE.IUniform).value as THREE.Vector4[];
    this.letters.forEach((letter, i) => {
      const { at, speed, home, phase } = letter;
      letter.there = damp(letter.there, i < Math.round(left * SWIMMERS) ? 1 : 0, 7, dt);
      // They swim where they like, but never look out of the ink.
      const x = home.x + 0.06 * Math.sin(t * 0.7 + phase);
      const z = home.z + 0.07 * Math.cos(t * 0.6 + phase);
      v.set(x * cos + z * sin + lies.x * 0.35, home.y + 0.05 * Math.sin(t * 0.9 + phase * 2), z * cos - x * sin + lies.z * 0.35);
      v.y = Math.min(v.y, fill - letter.size * 0.62 + (at.x * -lies.x + at.z * -lies.z) * 0.8);
      speed.add(v.sub(at).multiplyScalar(dt * 7)).multiplyScalar(Math.exp(-dt * 2.1));
      at.addScaledVector(speed, dt).clampLength(0, 0.76 - letter.size * 0.35);
      (places[i] as THREE.Vector4).set(at.x, at.y, at.z, letter.size * letter.there);
      const a = 0.28 * Math.sin(t * 0.8 + phase * 3) + clamp((speed.x * cos - speed.z * sin) * 0.5, -0.6, 0.6);
      const cell = cells[i] as THREE.Vector4;
      cell.z = Math.cos(a);
      cell.w = Math.sin(a);
    });
    const drops = (u.uBubbles as THREE.IUniform).value as THREE.Vector4[];
    this.bubbles.forEach((bubble, i) => {
      const { at } = bubble;
      bubble.wait -= dt * (1 + 5 * fizz);
      if (at.y < fill - bubble.size && bubble.size > 0) {
        at.y += bubble.speed * (1 + 1.6 * fizz) * dt;
        at.x += Math.sin(t * 5 + i * 2) * 0.05 * dt;
      } else if (bubble.wait < 0) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.55 * Math.sqrt(Math.random());
        at.set(Math.cos(a) * r, -0.72 + 0.1 * Math.random(), Math.sin(a) * r);
        Object.assign(bubble, { size: 0.025 + 0.04 * Math.random(), speed: 0.35 + 0.35 * Math.random(), wait: 0.4 + Math.random() * 2 });
      } else bubble.size = 0;
      (drops[i] as THREE.Vector4).set(at.x, at.y, at.z, bubble.size);
    });
  }
}
