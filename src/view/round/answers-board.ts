import * as THREE from 'three';

import type { Lang, Text } from '../../learn/types';
import type { Assets } from '../assets';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import type { Label } from '../labels';
import { dress, GLSL_CLEARING, type MoonShadow } from '../surface';

/** What the actors of the tasks are made of: models, plates that can be read in every light, pictures, rubber stamps, leaves in the air. */

export const { clamp, damp, lerp, smoothstep, degToRad } = THREE.MathUtils;
/** 0 to 1 with a jump over the mark and back, for everything that pops up. */
export const spring = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.cos(t * 7.6) * (1 - t) ** 2.4);
/** Up and down again between `from` and `to`. */
export const hump = (t: number, from: number, to: number): number => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI));

export type Season = 'autumn' | 'town' | 'winter';

// -------------------------------------------------------------------------------- models

/** Makes models of the post with the shaders of the scenery. Snow lies on them in winter only. */
export class Workshop {
  constructor(
    private readonly assets: Assets,
    readonly season: Season,
    private readonly shadow?: MoonShadow,
  ) {}

  /** `variant`: with materials of its own, see `surface`. */
  model(name: string, variant = ''): THREE.Object3D {
    const model = dress(this.assets.clone(name), variant);
    model.position.set(0, 0, 0);
    model.traverse((node) => {
      if (node.name === `${name}_snow`) node.visible = this.season === 'winter';
      if (node instanceof THREE.Mesh) node.frustumCulled = false;
    });
    this.shadow?.add(model);
    return model;
  }

  /** A moving part of a model. */
  part(model: THREE.Object3D, name: string): THREE.Object3D {
    return model.getObjectByName(name) as THREE.Object3D;
  }
}

// ------------------------------------------------------------------------------- writing

/** Light that keeps a sign readable: bright enough at night, not dazzling in the sun, with a hint of the colour of the place. */
const GLSL_SIGN = /* glsl */ `
vec3 signLight(vec3 p, vec3 n) {
  vec3 light = uMoonColor * max(dot(n, uMoonDir), 0.0) * 0.8 + ambientLight(n) * 1.4 + lampLight(p, n) * 0.4;
  float power = max(dot(light, vec3(0.333)), 1e-3);
  return mix(vec3(1.0), light / power, 0.22) * mix(0.62, 1.22, smoothstep(0.1, 0.75, power));
}`;

export interface BoardStyle {
  /** Half width and half height of the face, and the radius of its corners. */
  half: readonly [number, number];
  round: number;
  paper?: string;
  /** Another ink than that of the letters themselves. */
  ink?: string;
}

/** The face of a sign: paper or enamel with writing on it. It lies in its own plane and is seen from the front only. */
export class Board {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u: Record<string, THREE.IUniform>;
  private readonly half: THREE.Vector2;

  constructor(style: BoardStyle) {
    this.half = new THREE.Vector2(...style.half);
    this.u = {
      ...shared(),
      tMap: { value: null },
      uHalf: { value: this.half },
      uRound: { value: style.round },
      uText: { value: new THREE.Vector2(1, 1) },
      uPaper: { value: new THREE.Color(style.paper ?? '#fff4d6') },
      uInk: { value: new THREE.Color(style.ink ?? '#000000') },
      uDye: { value: style.ink ? 1 : 0 },
      uGlow: { value: 0 },
      uGrey: { value: 0 },
      uAlarm: { value: 0 },
    };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        vertexShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW, vN; uniform vec2 uHalf;
          void main() {
            vP = position.xy * uHalf; vec4 w = modelMatrix * vec4(vP, 0.0, 1.0);
            vW = w.xyz; vN = mat3(modelMatrix) * vec3(0.0, 0.0, 1.0); gl_Position = projectionMatrix * (viewMatrix * w);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW, vN;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          ${GLSL_SIGN}
          ${GLSL_CLEARING}
          uniform sampler2D tMap; uniform vec2 uHalf, uText; uniform vec3 uPaper, uInk; uniform float uRound, uDye, uGlow, uGrey, uAlarm;
          void main() {
            clearing(vW);
            vec2 q = abs(vP) - uHalf + uRound;
            float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRound, soft = fwidth(d);
            float a = smoothstep(soft, -soft, d);
            if (a < 0.01) discard;
            vec2 t = vP / uText;
            vec4 ink = texture2D(tMap, clamp(t * 0.5 + 0.5, 0.0, 1.0)) * step(max(abs(t.x), abs(t.y)), 1.0);
            vec3 light = signLight(vW, normalize(vN));
            vec3 paper = mix(uPaper, vec3(1.0, 0.16, 0.1), uAlarm * 0.85) * light * (1.0 - 0.12 * smoothstep(-0.35, 0.0, d));
            // A coloured sign shines in its own colour.
            paper += mix(vec3(1.0, 0.74, 0.3), uPaper * 1.3, uDye) * uGlow * (0.12 + 0.4 * smoothstep(-0.3, 0.0, d));
            vec3 c = mix(paper, mix(ink.rgb, uInk, uDye) * mix(1.0, dot(light, vec3(0.333)), uDye), ink.a);
            c = mix(c, vec3(dot(c, vec3(0.333))) * 0.62, uGrey);
            gl_FragColor = vec4(c, a);
          }`,
      }),
    );
    this.mesh.renderOrder = 28;
    this.mesh.frustumCulled = false;
  }

  /** Writes as large as the face allows. */
  write(made: Label): void {
    (this.u.tMap as THREE.IUniform).value = made.texture;
    const high = Math.min(this.half.y * 1.02, (this.half.x * 0.94) / made.aspect);
    (this.u.uText as THREE.IUniform<THREE.Vector2>).value.set(high * made.aspect, high);
    this.grey = 0;
    this.glow = 0;
    this.alarm = 0;
  }

  resize(halfWidth: number, halfHeight: number): void {
    this.half.set(halfWidth, halfHeight);
  }

  color(paper: string, ink?: string): void {
    (this.u.uPaper as THREE.IUniform<THREE.Color>).value.set(paper);
    (this.u.uDye as THREE.IUniform).value = ink ? 1 : 0;
    if (ink) (this.u.uInk as THREE.IUniform<THREE.Color>).value.set(ink);
  }

  /** 0 to 1: she aims at it, or it is the right one. */
  set glow(value: number) {
    (this.u.uGlow as THREE.IUniform).value = value;
  }
  get glow(): number {
    return (this.u.uGlow as THREE.IUniform).value as number;
  }

  set grey(value: number) {
    (this.u.uGrey as THREE.IUniform).value = value;
  }

  /** The face turns red: that was not the number. */
  set alarm(value: number) {
    (this.u.uAlarm as THREE.IUniform).value = value;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** A round picture of dark blue enamel: figures are drawn with light lines. A shine wanders over it. */
export class Picture {
  readonly mesh: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private readonly u: Record<string, THREE.IUniform>;

  constructor(radius: number) {
    this.u = { ...shared(), tMap: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uOpen: { value: 0 }, uGlow: { value: 0 }, uGrey: { value: 0 } };
    this.mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 56),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        vertexShader: `varying vec2 vP; varying vec3 vW; void main() { vP = position.xy / ${radius.toFixed(3)}; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0)); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          ${GLSL_CLEARING}
          uniform sampler2D tMap; uniform vec2 uSize; uniform float uOpen, uGlow, uGrey;
          void main() {
            clearing(vW);
            float r = length(vP), a = r < 0.5 ? 0.0 : atan(vP.y, vP.x);
            float drift = texture2D(uNoise, vP * 0.22 + vec2(uTime * 0.012, -uTime * 0.018)).r;
            vec3 c = mix(vec3(0.026, 0.044, 0.17), vec3(0.05, 0.13, 0.42), smoothstep(0.25, 1.0, r) * (0.5 + 0.7 * drift));
            // Rings of light near the rim, and a bright band that passes now and then.
            c += vec3(0.16, 0.34, 0.8) * smoothstep(0.7, 1.0, r) * (0.35 + 0.3 * sin(r * 40.0 - uTime * 2.4 + drift * 7.0)) * (0.6 + uGlow);
            float band = fract(uTime * 0.16) * 5.0 - 2.5;
            c += vec3(0.3, 0.42, 0.75) * smoothstep(0.32, 0.0, abs(vP.x + vP.y * 0.6 - band)) * 0.32;
            c += vec3(1.0, 0.72, 0.28) * smoothstep(0.82, 1.0, r) * uGlow * 0.9;
            vec2 star = fract(vec2(a * 2.6, r * 9.0)) - 0.5;
            float seed = hash12(floor(vec2(a * 2.6, r * 9.0)));
            c += vec3(0.8, 0.9, 1.2) * step(0.72, seed) * smoothstep(0.75, 0.9, r) * smoothstep(0.22, 0.0, length(star)) * pow(max(0.5 + 0.5 * sin(uTime * 2.0 + seed * 60.0), 0.0), 6.0);
            vec2 t = vP / uSize;
            vec4 s = texture2D(tMap, clamp(t * 0.5 + 0.5, 0.0, 1.0)) * step(max(abs(t.x), abs(t.y)), 1.0);
            c = mix(c, s.rgb * 0.95, s.a);
            c = mix(c, vec3(dot(c, vec3(0.333))) * 0.8, uGrey);
            float hole = smoothstep(uOpen * 1.3 - 0.14, uOpen * 1.3, r + (drift - 0.5) * 0.3 * step(0.001, uOpen));
            float edge = smoothstep(0.16, 0.0, abs(r - uOpen * 1.22)) * step(0.001, uOpen) * (1.0 - uOpen);
            gl_FragColor = vec4(c + vec3(1.0, 0.8, 0.42) * edge * 1.6, max(hole, edge));
          }`,
      }),
    );
    this.mesh.renderOrder = 27;
  }

  /** `fill`: share of the disc for a picture, or as much as a word needs. */
  show(made: Label, picture: boolean): void {
    (this.u.tMap as THREE.IUniform).value = made.texture;
    const wide = picture ? 0.8 : Math.min(0.95 / Math.hypot(1, 0.62 / made.aspect), 0.42 * made.aspect);
    (this.u.uSize as THREE.IUniform<THREE.Vector2>).value.set(wide, wide / made.aspect);
    this.open = 0;
    this.grey = 0;
    this.glow = 0;
  }

  /** 0 to 1: the picture burns away from its middle. */
  set open(value: number) {
    (this.u.uOpen as THREE.IUniform).value = value;
    this.mesh.visible = value < 0.99;
  }
  set glow(value: number) {
    (this.u.uGlow as THREE.IUniform).value = value;
  }
  get glow(): number {
    return (this.u.uGlow as THREE.IUniform).value as number;
  }
  set grey(value: number) {
    (this.u.uGrey as THREE.IUniform).value = value;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// ------------------------------------------------------------------------------ rubber stamps

const RETURNED: Text = { cs: 'ZPĚT|ODESÍLATELI', en: 'RETURN|TO SENDER' };
const CLOSED: Text = { cs: 'ZAVŘENO', en: 'CLOSED' };
const marks = new Map<string, { texture: THREE.CanvasTexture; aspect: number }>();

/** The mark of a rubber stamp: a frame and words in red on a pale label, worn here and there. */
function rubber(lines: readonly string[]): { texture: THREE.CanvasTexture; aspect: number } {
  const key = lines.join('|');
  const found = marks.get(key);
  if (found) return found;
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  const font = (size: number): string => `800 ${size}px 'Baloo 2 Variable', 'Baloo 2', 'Trebuchet MS', sans-serif`;
  c.font = font(100);
  const widest = Math.max(...lines.map((line) => c.measureText(line).width));
  canvas.width = Math.ceil(widest + 90);
  canvas.height = lines.length * 100 + 80;
  c.fillStyle = 'rgba(255, 243, 218, 0.93)';
  c.beginPath();
  c.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 30);
  c.fill();
  c.strokeStyle = c.fillStyle = '#c4202c';
  c.lineJoin = 'round';
  for (const [inset, line] of [[12, 12], [32, 4]] as const) {
    c.lineWidth = line;
    c.beginPath();
    c.roundRect(inset, inset, canvas.width - inset * 2, canvas.height - inset * 2, 26 - inset * 0.4);
    c.stroke();
  }
  c.textAlign = 'center';
  lines.forEach((line, i) => {
    c.font = font(Math.min(118, (100 * widest) / c.measureText(line).width));
    c.fillText(line, canvas.width / 2, 122 + i * 100);
    c.font = font(100);
  });
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) {
    const a = i * 2.399963;
    c.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(i * 7.1));
    c.beginPath();
    c.arc(canvas.width * (0.5 + 0.5 * Math.cos(a) * Math.sqrt(i / 260)), canvas.height * (0.5 + 0.5 * Math.sin(a) * Math.sqrt(i / 260)), 1 + 2.4 * Math.abs(Math.sin(i * 3.7)), 0, 7);
    c.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const made = { texture, aspect: canvas.width / canvas.height };
  marks.set(key, made);
  return made;
}

/** A mark that is pressed onto something. */
export class Mark {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor(
    private readonly width: number,
    private readonly text: 'returned' | 'closed' = 'returned',
  ) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.mesh.renderOrder = 31;
    this.mesh.frustumCulled = false;
  }

  /** Must be called before it is seen: the language may have changed. */
  speak(lang: Lang): void {
    const made = rubber((this.text === 'returned' ? RETURNED : CLOSED)[lang].split('|'));
    this.mesh.material.map = made.texture;
    this.mesh.material.needsUpdate = true;
    this.mesh.userData.high = this.width / made.aspect;
    this.press(0);
  }

  /** 0 = not there yet, 1 = on the paper. */
  press(t: number): void {
    this.mesh.visible = t > 0;
    const k = 1 + 1.3 * (1 - clamp(t, 0, 1)) ** 2;
    this.mesh.scale.set(this.width * k, (this.mesh.userData.high as number) * k, 1);
    this.mesh.material.opacity = clamp(t * 1.6, 0, 1);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// ------------------------------------------------------------------------------- in the air

/** What flies about: 0 a soft puff of dust or snow, 1 a leaf, 2 a scrap of paper, 3 a blade of straw, 4 a petal, 5 a small letter. */
export type Bit = 0 | 1 | 2 | 3 | 4 | 5;

export interface Gust {
  position: THREE.Vector3;
  count: number;
  bit: Bit;
  colors: readonly string[];
  size: number;
  /** Start places scattered in this radius, flat on the ground. */
  radius?: number;
  /** Speed outwards and upwards. */
  spread?: number;
  up?: number;
  life?: number;
}

const BITS = 220;

/** Dust, leaves, straw and paper that really cover what is behind them: by day light alone would not be seen. */
export class Bits {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = attribute();
  private readonly fly = attribute();
  private readonly tone = attribute();
  private readonly kind = attribute();
  private next = 0;
  private until = 0;
  private readonly color = new THREE.Color();

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < BITS; i++) this.from.setW(i, -100);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aFly', this.fly);
    g.setAttribute('aTone', this.tone);
    g.setAttribute('aKind', this.kind);
    g.instanceCount = BITS;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aFly, aTone, aKind;
          varying vec2 vP; varying vec4 vC; varying float vKind, vSeed; varying vec3 vW, vN;
          uniform float uTime;
          vec3 turned(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
          void main() {
            float age = uTime - aFrom.w, t = age / aFly.w;
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vP = position.xy; vKind = aKind.x; vSeed = aKind.y;
            vec3 p = aFrom.xyz + aFly.xyz * (1.0 - exp(-2.2 * age)) / 2.2;
            bool soft = vKind < 0.5;
            // Light things sink slowly and swing to and fro.
            float fall = soft ? 0.0 : max(age - 0.25, 0.0) * (1.1 + vSeed);
            p.y = max(p.y - fall, min(p.y, aKind.z + 0.03));
            if (!soft) p.xz += vec2(sin(age * 4.0 + vSeed * 40.0), cos(age * 3.3 + vSeed * 70.0)) * 0.22 * min(age, 1.0);
            // What flies right in front of the camera would fill the picture.
            float near = smoothstep(2.6, 4.2, -(viewMatrix * vec4(p, 1.0)).z);
            if (near <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vC = vec4(aTone.rgb, near * (1.0 - smoothstep(soft ? 0.25 : 0.75, 1.0, t)));
            float size = aTone.w * (soft ? 0.45 + 0.9 * sqrt(t) : smoothstep(0.0, 0.12, t));
            if (soft) {
              vec4 m = viewMatrix * vec4(p, 1.0);
              float a = vSeed * 6.28 + age * (vSeed - 0.5);
              m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
              vW = p; vN = vec3(0.0, 1.0, 0.0);
              gl_Position = projectionMatrix * m;
            } else {
              vec3 k = normalize(vec3(vSeed - 0.5, 0.35, fract(vSeed * 7.0) - 0.5));
              float a = vSeed * 40.0 + min(age, 1.6) * (3.0 + 5.0 * vSeed);
              vec3 q = vec3(position.x, 0.18 * position.x * position.x, position.y) * size * (vKind > 2.5 && vKind < 3.5 ? vec3(0.09, 1.0, 1.0) : vKind > 1.5 && vKind < 2.5 ? vec3(1.0, 1.0, 0.7) : vec3(1.0));
              vN = turned(vec3(0.0, 1.0, 0.0), k, a);
              vW = p + turned(q, k, a);
              gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
            }
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec4 vC; varying float vKind, vSeed; varying vec3 vW, vN;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          void main() {
            float r = length(vP), a = 1.0;
            vec3 c = vC.rgb;
            if (vKind < 0.5) {
              float n = texture2D(uNoise, vP * 0.21 + vSeed * 3.0).r;
              a = smoothstep(0.1, 0.75, 1.0 - r + (n - 0.5) * 0.9) * smoothstep(1.0, 0.7, r) * 0.62;
              c *= 0.85 + 0.35 * vP.y * 0.5 + 0.25 * n;
            } else if (vKind < 1.5) {
              // A leaf with lobes and a vein.
              float half_ = 0.62 * sqrt(max(1.0 - vP.y * vP.y, 0.0)) * (0.72 + 0.28 * cos(vP.y * 13.0 + vSeed)) * (0.75 - 0.25 * vP.y);
              a = smoothstep(0.03, -0.03, abs(vP.x) - half_);
              c *= 1.0 - 0.3 * smoothstep(0.05, 0.0, abs(vP.x)) + 0.12 * vP.y;
            } else if (vKind > 3.5 && vKind < 4.5) {
              a = smoothstep(0.05, -0.05, length(vP * vec2(1.5, 1.0) + vec2(0.0, 0.1 * vP.x * vP.x)) - 0.9);
            } else if (vKind > 4.5) {
              a = step(abs(vP.y), 0.66);
              c = mix(c, c * 0.66, smoothstep(0.07, 0.0, abs(vP.y - 0.62 + abs(vP.x) * 0.7)) * a);
              c = mix(c, vec3(0.7, 0.03, 0.04), smoothstep(0.2, 0.15, length(vP - vec2(0.0, 0.0))));
            }
            if (a < 0.02) discard;
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
            if (dot(N, V) < 0.0) N = -N;
            vec3 light = uMoonColor * (0.35 + 0.65 * abs(dot(N, uMoonDir))) * 1.1 + ambientLight(N) * 1.5 + lampLight(vW, N) * 0.6;
            gl_FragColor = vec4(atmosphere(c * light, vW, N), a * vC.a);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 36;
    this.mesh.visible = false;
  }

  blow({ position, count, bit, colors, size, radius = 0.4, spread = 2.5, up = 2, life = 1.2 }: Gust): void {
    const now = G.uTime.value;
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % BITS;
      const a = Math.random() * Math.PI * 2;
      const far = Math.sqrt(Math.random());
      const quick = spread * (0.4 + 0.6 * Math.random());
      this.from.setXYZW(k, position.x + Math.cos(a) * radius * far, position.y + Math.random() * 0.2, position.z + Math.sin(a) * radius * far, now - Math.random() * 0.03);
      this.fly.setXYZW(k, Math.cos(a) * quick, up * (0.4 + 0.8 * Math.random()), Math.sin(a) * quick, life * (0.7 + 0.5 * Math.random()));
      this.color.set(colors[Math.floor(Math.random() * colors.length)] as string);
      this.tone.setXYZW(k, this.color.r, this.color.g, this.color.b, size * (0.7 + 0.6 * Math.random()));
      this.kind.setXYZW(k, bit, Math.random(), position.y, 0);
    }
    for (const each of [this.from, this.fly, this.tone, this.kind]) each.needsUpdate = true;
    this.until = Math.max(this.until, now + life * 1.25);
    this.mesh.visible = true;
  }

  /** What comes out of the ground here when something pops up. */
  puff(season: Season, position: THREE.Vector3, size = 1): void {
    const dust = { autumn: ['#cdb48a', '#b99a70'], town: ['#cfc8c4', '#b4aeb4'], winter: ['#ffffff', '#e4f0ff'] }[season];
    this.blow({ position, count: Math.round(9 * size), bit: 0, colors: dust, size: 0.85 * size, radius: 0.9 * size, spread: 3.4 * size, up: 0.9, life: 0.75 });
    if (season === 'autumn') this.blow({ position, count: Math.round(9 * size), bit: 1, colors: LEAVES, size: 0.2, radius: 1.0 * size, spread: 3.4, up: 4.4, life: 1.7 });
  }

  update(): void {
    if (this.mesh.visible && G.uTime.value > this.until) this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
export const LEAVES = ['#f2c14e', '#e8a33a', '#d9622b', '#b8402a', '#e07f2a'] as const;
const attribute = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(BITS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;

/** A soft dark spot on the ground under something, where no other shadow falls. */
export function shade(wide: number, deep: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 1 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; uniform float uPower; void main() { gl_FragColor = vec4(0.03, 0.03, 0.09, pow(max(1.0 - length(vP), 0.0), 1.4) * 0.6 * uPower); }',
    }),
  );
  mesh.scale.set(wide, 1, deep);
  mesh.position.y = 0.03;
  mesh.renderOrder = -1;
  return mesh;
}
