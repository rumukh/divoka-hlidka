import * as THREE from 'three';

import { Random } from '../../core/rng';
import { GLSL_ATMOSPHERE, GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { GLSL_SURFACE } from '../surface';

/**
 * Glowing mushrooms: caps that shine through, bright gills under them, pale stems. The light of all of
 * them can be put out, and come back as a wave that starts somewhere and runs through the forest.
 */

/** Parasol: a wide roof. Bell: high and thin. Funnel: open to the sky. Bolete: a stout one with a thick stem. */
export type Species = 'parasol' | 'bell' | 'funnel' | 'bolete';

/** Kinds of surface, in the attribute `aKind`. */
const STEM = 0;
const CAP = 1;
const GILLS = 2;

interface Shape {
  /** Radius and height of the cap, height of its rim above the ground (the model is about 10 high). */
  wide: number;
  tall: number;
  rim: number;
  /** Radius of the stem at the foot, in the middle and at the top. */
  stem: readonly [number, number, number];
  /** Height of the cap (0 = rim, 1 = top) at a distance from the middle of 0 to 1. */
  roof(t: number): number;
  /** Height of the gills in the same measure. */
  under(t: number): number;
  bend: number;
}

const SHAPES: Record<Species, Shape> = {
  parasol: { wide: 5, tall: 2, rim: 8, stem: [0.75, 0.42, 0.5], roof: (t) => (1 - t ** 2.3) * 0.92 + 0.14 * Math.exp(-t * t * 40), under: (t) => 0.42 * (1 - t) ** 0.8 - 0.05 * Math.sin(t * Math.PI), bend: 0.9 },
  bell: { wide: 2.3, tall: 4.4, rim: 5.4, stem: [0.4, 0.25, 0.3], roof: (t) => 1 - t ** 3.4 * 0.94 - 0.1 * t, under: (t) => 0.74 * (1 - t ** 2) - 0.04, bend: 1.3 },
  funnel: { wide: 3.7, tall: -3.4, rim: 9.6, stem: [0.8, 0.6, 0.9], roof: (t) => (1 - t) ** 1.7 * 0.8 + 0.03, under: (t) => (1 - t) ** 1.25 * 1.02 + 0.05, bend: 0.5 },
  bolete: { wide: 3, tall: 3, rim: 6.6, stem: [2, 2.15, 1.8], roof: (t) => Math.sqrt(Math.max(0, 1 - t ** 2.4)) * 0.96, under: (t) => 0.12 * (1 - t), bend: 0 },
};

/** Measures of a species in units, for a mushroom of about 10. */
export const measures = (species: Species): { wide: number; rim: number; stem: number } => ({ wide: SHAPES[species].wide * 1.06, rim: SHAPES[species].rim - (species === 'funnel' ? 1 : 0.4), stem: Math.max(...SHAPES[species].stem) });

/** A mushroom of about 10 units, its foot at the origin; `own` changes its measures. */
export function fungus(species: Species, seed: number, detail = 1, own: Partial<Pick<Shape, 'wide' | 'tall' | 'rim' | 'stem' | 'bend'>> & { foot?: number } = {}): THREE.BufferGeometry {
  const shape: Shape = { ...SHAPES[species], ...own };
  const deep = own.foot ?? 0;
  const rng = new Random(`${species}${seed}`);
  const around = Math.round(44 * detail);
  const position: number[] = [];
  const uv: number[] = [];
  const kind: number[] = [];
  const index: number[] = [];
  const seams: [number, number][] = [];
  const lean = rng.range(0, Math.PI * 2);
  const bend = shape.bend * rng.range(0.5, 1);
  const waves = [rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)] as const;
  const wild = species === 'funnel' ? 2.4 : species === 'bolete' ? 0.5 : 1;
  const tilt = rng.range(-0.14, 0.14) * (species === 'bolete' ? 0.3 : 1);
  /** Middle line of the stem. */
  const middle = (h: number): readonly [number, number] => {
    const t = Math.max(0, h / shape.rim) * 0.8;
    return [Math.cos(lean) * bend * (t * t - 0.35 * t), Math.sin(lean) * bend * (t * t - 0.35 * t)];
  };
  const [topX, topZ] = middle(shape.rim);
  const rows = (count: number, columns: number, place: (t: number, a: number) => readonly [number, number, number], what: number, flip: boolean, v: (t: number) => number): void => {
    const first = position.length / 3;
    for (let j = 0; j <= count; j++) {
      for (let i = 0; i <= columns; i++) {
        const a = (i / columns) * Math.PI * 2;
        position.push(...place(j / count, a));
        uv.push(i / columns, v(j / count));
        kind.push(what);
      }
      seams.push([first + j * (columns + 1), first + j * (columns + 1) + columns]);
    }
    for (let j = 0; j < count; j++) {
      for (let i = 0; i < columns; i++) {
        const q = first + j * (columns + 1) + i;
        const [b, c] = flip ? [q + columns + 1, q + 1] : [q + 1, q + columns + 1];
        index.push(q, b, c, q + 1, flip ? q + columns + 1 : q + columns + 2, flip ? q + columns + 2 : q + columns + 1);
      }
    }
  };
  // The stem.
  const [foot, waist, neck] = shape.stem;
  const long = species === 'funnel' ? shape.rim + shape.tall * 0.98 : shape.rim + shape.tall * shape.under(neck / shape.wide);
  rows(Math.round(10 * detail) + 2, Math.max(7, Math.round(16 * detail)), (t, a) => {
    const h = t * (long + deep) - deep;
    const r = t < 0.5 ? foot + (waist - foot) * Math.sin(t * Math.PI) : waist + (neck - waist) * (1 - Math.sin(t * Math.PI));
    const flare = 1 + 0.6 * Math.max(0, 0.12 - t) * 8 * (species === 'bolete' ? 0.2 : 1);
    const wide = r * flare * (1 + 0.05 * Math.sin(a * 3 + waves[0]) + 0.03 * Math.sin(a * 5 + h));
    const [x, z] = middle(Math.max(0, h));
    return [x + Math.cos(a) * wide, h - (t === 0 ? 0.4 : 0), z + Math.sin(a) * wide];
  }, STEM, true, (t) => t);
  // The cap, seen from above, and the gills below it.
  const rim = (a: number, t: number): number => 1 + t * t * wild * (0.028 * Math.sin(a * 3 + waves[0]) + 0.02 * Math.sin(a * 5 + waves[1]) + 0.012 * Math.sin(a * 9 + waves[2]));
  const droop = (a: number, t: number): number => t ** 3 * wild * 0.16 * (Math.sin(a * 2 + waves[1]) + 0.7 * Math.sin(a * 5 + waves[2]));
  const cap = (height: (t: number) => number) => (t: number, a: number): readonly [number, number, number] => {
    const r = Math.max(0.002, t) * shape.wide * rim(a, t);
    const x = Math.cos(a) * r;
    return [topX + x, shape.rim + shape.tall * height(t) + droop(a, t) + x * tilt, topZ + Math.sin(a) * r];
  };
  rows(Math.round(11 * detail) + 1, around, cap(shape.roof), CAP, false, (t) => t);
  const inner = neck / shape.wide;
  const gills = cap(shape.under);
  rows(Math.round(6 * detail) + 1, around, (t, a) => gills(inner * 0.8 + (1 - inner * 0.8) * t, a), GILLS, true, (t) => t);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  for (const [a, b] of seams) {
    one.fromBufferAttribute(normal, a).add(two.fromBufferAttribute(normal, b)).normalize();
    normal.setXYZ(a, one.x, one.y, one.z);
    normal.setXYZ(b, one.x, one.y, one.z);
  }
  geometry.computeBoundingSphere();
  return geometry;
}
const one = new THREE.Vector3();
const two = new THREE.Vector3();

/**
 * The light of all mushrooms. `uNight` 1 = they are out except inside the wave (centre, radius).
 * `uPulse`: a ring of brighter light that runs through the lit forest.
 */
export interface Spell {
  uNight: { value: number };
  uWave: { value: THREE.Vector4 };
  uPulse: { value: THREE.Vector4 };
}
export const daylight = (): Spell => ({ uNight: { value: 0 }, uWave: { value: new THREE.Vector4() }, uPulse: { value: new THREE.Vector4() } });

/** How bright a glowing thing at a place is now. The same sum as in the shader. */
export function litAt(spell: Spell, p: THREE.Vector3): number {
  const night = spell.uNight.value;
  if (night <= 0) return 1;
  const w = spell.uWave.value;
  if (w.w < 0.01) return 1 - night;
  const behind = w.w - Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z);
  return 1 - night + night * THREE.MathUtils.smoothstep(behind, 0, 18);
}

export const GLSL_SPELL = /* glsl */ `
uniform float uNight; uniform vec4 uWave, uPulse;
/** x: how much of the light is on at a place, y: the bright front of a wave. */
vec2 spell(vec3 p) {
  float ring = 0.0;
  if (uPulse.w > 0.01) {
    float d = uPulse.w - distance(p, uPulse.xyz);
    ring = 0.55 * smoothstep(-3.0, 4.0, d) * exp(-max(d - 4.0, 0.0) * 0.07) * smoothstep(420.0, 200.0, uPulse.w);
  }
  if (uNight <= 0.0) return vec2(1.0, ring);
  float behind = uWave.w - distance(p, uWave.xyz);
  float front = uNight * smoothstep(-2.0, 5.0, behind) * exp(-max(behind - 5.0, 0.0) * 0.045) * step(0.01, uWave.w);
  float on = 1.0 - uNight * (1.0 - smoothstep(0.0, 18.0, behind) * step(0.01, uWave.w));
  return vec2(on, max(front, ring * on));
}
`;

export interface FungusOptions {
  /** One mushroom with its own colour instead of many. */
  single?: { tone: THREE.ColorRepresentation; seed: number };
  /** Colour of a bright edge, for those one must not touch. */
  edge?: THREE.ColorRepresentation;
  glow?: number;
}

export function fungusMaterial(spell: Spell, options: FungusOptions = {}): THREE.ShaderMaterial {
  const { single, edge, glow = 1 } = options;
  const tone = new THREE.Color(single?.tone ?? '#ffffff');
  return new THREE.ShaderMaterial({
    name: 'fungus',
    uniforms: {
      ...shared(),
      ...spell,
      uTone: { value: new THREE.Vector4(tone.r, tone.g, tone.b, single?.seed ?? 0) },
      uEdge: { value: new THREE.Color(edge ?? '#000000') },
      uGlow: { value: glow },
      /** For one that sways: how far it is pushed aside (its foot stays), the height of the foot, and how far above that it is all shifted. */
      uLean: { value: new THREE.Vector3(0, 0, 1) },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aKind;
      #ifdef USE_INSTANCING
      attribute vec4 aTone;
      #endif
      uniform vec4 uTone; uniform vec3 uLean; uniform float uTime;
      varying vec3 vW, vN; varying vec4 vTone; varying vec2 vT, vLit; varying float vKind;
      ${GLSL_SPELL}
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          vTone = aTone;
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
          vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float size = length(instanceMatrix[1].xyz);
        #else
          vTone = uTone;
          vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float size = 1.0;
          float up = clamp((position.y - uLean.y) / uLean.z, 0.0, 1.0);
          p.x += uLean.x * (up * up * (3.0 - 2.0 * up) - 1.0);
        #endif
        vec4 w = modelMatrix * p;
        // All of them breathe a little.
        float h = position.y * 0.1;
        float t = uTime * 0.6 + vTone.w * 40.0;
        w.xz += vec2(sin(t), cos(t * 0.8)) * h * h * 0.16 * size;
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vT = uv; vKind = aKind;
        vLit = spell(root + vec3(0.0, size * 7.0, 0.0));
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec4 vTone; varying vec2 vT, vLit; varying float vKind;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${GLSL_SURFACE}
      uniform vec3 uEdge; uniform float uGlow;
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN + vec3(0.0, 1e-4, 0.0));
        if (!gl_FrontFacing) N = -N;
        vec3 tone = vTone.rgb;
        // At the edges of the picture of a cap the values may run a little out of their range.
        float seed = vTone.w, angle = vT.x * 6.2831853, v = clamp(vT.y, 0.0, 1.0);
        vec3 base, shine;
        float ao = 1.0;
        float pulse = 0.82 + 0.18 * sin(uTime * (0.7 + seed * 0.5) + seed * 60.0);
        vec3 pale = mix(tone, vec3(dot(tone, vec3(0.3, 0.5, 0.2)) + 0.45), 0.45);
        if (vKind < 0.5) {
          // Stem: fibres, dark at the foot, lit from above by the gills.
          float fibre = texture2D(uNoise, vec2(vT.x * 3.0 + seed, v * 0.35)).g;
          base = mix(vec3(0.12, 0.09, 0.22), pale * 0.72, smoothstep(0.0, 0.9, v)) * (0.62 + 0.76 * fibre);
          ao = 0.45 + 0.55 * smoothstep(0.0, 0.3, v);
          shine = tone * (0.75 * pow(v, 5.0) + 0.05) * (0.5 + fibre);
        } else if (vKind < 1.5) {
          // Cap: light from inside comes through where the flesh is thin.
          float rays = 0.8 + 0.2 * sin(angle * 40.0 + texture2D(uNoise, vec2(vT.x * 4.0, v)).r * 5.0);
          float skin = texture2D(uNoise, vec2(cos(angle), sin(angle)) * v * 0.45 + seed).g;
          base = mix(tone * 0.28 + vec3(0.02, 0.0, 0.05), tone * 0.95, smoothstep(0.15, 1.0, v)) * (0.7 + 0.6 * skin);
          vec2 q = vec2(cos(angle), sin(angle)) * v * 4.6 + seed * 9.0;
          vec2 cell = floor(q), f = fract(q) - 0.5;
          vec3 r = hash33(vec3(cell, seed * 7.0));
          float dot1 = smoothstep(0.32 * r.z + 0.02, 0.2 * r.z, length(f - (r.xy - 0.5) * 0.45)) * step(0.42, r.z);
          shine = tone * (0.1 + 0.95 * pow(v, 3.2)) * rays * (0.65 + 0.7 * skin);
          shine += (tone * 0.7 + 0.42) * dot1 * 0.75;
          base = mix(base, pale, dot1 * 0.8);
        } else {
          // Gills: bright lines, brightest near the stem, with light that wanders outwards.
          float count = 30.0;
          float line = abs(fract(vT.x * count) - 0.5) * 2.0;
          float fine = abs(fract(vT.x * count * 2.0) - 0.5) * 2.0;
          float gill = smoothstep(0.1, 0.75, line) * mix(1.0, 0.75 + 0.25 * fine, smoothstep(0.4, 0.8, v));
          float wander = 0.78 + 0.3 * sin(v * 9.0 - uTime * 1.7 + seed * 40.0);
          base = pale * (0.35 + 0.5 * gill);
          shine = mix(tone, pale, 0.35) * (0.2 + 1.15 * gill) * (1.12 - 0.5 * v) * wander;
        }
        float on = vLit.x * uGlow;
        shine *= pulse * on;
        shine += (tone + 0.35) * vLit.y * (vKind < 0.5 ? 0.35 : 1.4) * uGlow;
        float facing = max(dot(N, V), 0.0);
        shine += tone * pow(1.0 - facing, 2.4) * 0.34 * on * step(0.5, vKind);
        shine += uEdge * (pow(1.0 - facing, 2.0) * 0.85 + 0.06);
        Look f = Look(24.0, 0.3, 0.0, 0.0, 0.5, 0.5, 0.0);
        vec3 lit = lightSurface(base, vW, N, ao, f);
        float d = distance(vW, cameraPosition);
        // The light of a cap reaches farther through the haze than its colour.
        vec3 c = atmosphere(lit, vW, N) + shine * (0.25 + 0.75 * exp(-d * 0.011));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

export interface Member {
  s: number;
  matrix: THREE.Matrix4;
  tone: THREE.Color;
  seed: number;
}

/**
 * Many copies of one shape with its own material, sorted along the way. Only those around the hero are
 * drawn, with one call; the window moves on when he reaches the next stretch.
 */
export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private readonly places: Float32Array;
  private readonly tones: Float32Array;
  private readonly before: number[] = [0];
  private readonly tone: THREE.InstancedBufferAttribute;
  private shown = -1;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    members: readonly Member[],
    private readonly ahead = 330,
    private readonly behind = 45,
    private readonly size = 40,
  ) {
    const list = [...members].sort((a, b) => a.s - b.s);
    this.places = new Float32Array(list.length * 16);
    this.tones = new Float32Array(list.length * 4);
    list.forEach((m, i) => {
      m.matrix.toArray(this.places, i * 16);
      this.tones.set([m.tone.r, m.tone.g, m.tone.b, m.seed], i * 4);
    });
    const last = Math.max(0, Math.floor((list.at(-1)?.s ?? 0) / size));
    for (let c = 0, i = 0; c <= last; c++) {
      while (i < list.length && Math.floor(Math.max(0, (list[i] as Member).s) / size) <= c) i++;
      this.before.push(i);
    }
    const reach = Math.ceil((ahead + behind) / size) + 1;
    let most = 1;
    for (let c = 0; c < this.before.length; c++) most = Math.max(most, this.at(c + reach) - this.at(c));
    const own = new THREE.BufferGeometry();
    own.index = geometry.index;
    for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, attribute);
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    own.setAttribute('aTone', this.tone);
    this.mesh = new THREE.InstancedMesh(own, material, most);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.userData.own = true;
  }

  private at(stretch: number): number {
    return this.before[Math.min(this.before.length - 1, Math.max(0, stretch))] as number;
  }

  update(s: number): void {
    const first = Math.max(0, Math.floor((s - this.behind) / this.size));
    if (first === this.shown) return;
    this.shown = first;
    const from = this.at(first);
    const to = Math.min(this.at(first + Math.ceil((this.ahead + this.behind) / this.size) + 1), from + this.tone.count);
    const { mesh, tone } = this;
    mesh.count = to - from;
    mesh.visible = to > from;
    if (to <= from) return;
    (mesh.instanceMatrix.array as Float32Array).set(this.places.subarray(from * 16, to * 16));
    mesh.instanceMatrix.needsUpdate = true;
    (tone.array as Float32Array).set(this.tones.subarray(from * 4, to * 4));
    tone.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
  }
}

/** The tones of a glowing forest. */
export const TONES = ['#ff3fc8', '#23d9ff', '#39ff8e', '#8f5bff'] as const;

/** Keeps the clock of the spell going: a wave runs with this speed until everything is lit again. */
export function spread(spell: Spell, dt: number, speed = 95, reach = 620): boolean {
  const w = spell.uWave.value;
  if (w.w <= 0) return false;
  w.w += speed * dt;
  if (w.w > reach) {
    spell.uNight.value = 0;
    w.w = 0;
    return false;
  }
  return true;
}

/** Starts a wave at a place. */
export function kindle(spell: Spell, from: THREE.Vector3): void {
  spell.uWave.value.set(from.x, from.y, from.z, 0.5);
}

export interface Mote {
  position: THREE.Vector3;
  size: number;
  color: THREE.Color;
  /** Wandering radius, 0 = fixed. */
  roam?: number;
}

/** Halos of the caps, and spores that drift like stars. `own`: they keep their light in the dark. */
export function motes(list: readonly Mote[], spell: Spell, sharp: number, own: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new Float32Array(list.length * 4);
  const tone = new Float32Array(list.length * 4);
  const box = new THREE.Box3();
  list.forEach((m, i) => {
    place.set([m.position.x, m.position.y, m.position.z, m.size], i * 4);
    tone.set([m.color.r, m.color.g, m.color.b, m.roam ?? 0], i * 4);
    box.expandByPoint(m.position);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 4));
  g.instanceCount = list.length;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  g.boundingSphere.radius += 24;
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), ...spell, uSharp: { value: sharp }, uOwn: { value: own } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aTone; uniform float uOwn;
        ${GLSL_SHARED}
        ${GLSL_HAZE}
        ${GLSL_SPELL}
        varying vec2 vP; varying vec3 vC;
        void main() {
          vP = position.xy;
          vec3 p = aPlace.xyz;
          float seed = fract(aPlace.x * 0.317 + aPlace.z * 0.713) * 6.28, t = uTime * 0.4 + seed * 9.0;
          p += aTone.w * vec3(sin(t) + sin(t * 2.3 + seed), 0.7 * sin(t * 1.4 + seed * 3.0) + 0.5 * sin(t * 0.6), cos(t * 0.8 + seed) + cos(t * 1.9));
          vec2 lit = spell(p);
          float blink = aTone.w > 0.0 ? 0.55 + 0.45 * sin(uTime * (1.1 + fract(seed)) + seed * 20.0) : 0.9 + 0.1 * sin(uTime * 0.8 + seed);
          float d = distance(p, cameraPosition);
          vec3 dir = (p - cameraPosition) / max(d, 1e-3);
          vC = aTone.rgb * blink * (max(lit.x, uOwn) + lit.y * 1.6) * (1.0 - 0.8 * hazeAmount(cameraPosition, dir, d)) * smoothstep(1.5, 6.0, d);
          vec4 m = viewMatrix * vec4(p, 1.0);
          m.xy += position.xy * aPlace.w * (1.0 + 0.4 * lit.y);
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC; uniform float uSharp;
        void main() {
          float r = length(vP), soft = pow(max(1.0 - r, 0.0), 2.6) * 0.55, core = exp(-r * r * 90.0) * 5.0;
          gl_FragColor = vec4(vC * mix(soft, core + soft * 0.6, uSharp), 1.0);
        }`,
    }),
  );
  mesh.renderOrder = 40;
  mesh.userData.own = true;
  return mesh;
}

/** A round puffball with a little mouth on top, radius 1. */
export function puffball(seed: number): THREE.BufferGeometry {
  const rows = 14;
  const columns = 24;
  const rng = new Random(`puffball${seed}`);
  const lumps = Array.from({ length: 5 }, () => [rng.range(0, 6.28), rng.int(2, 5), rng.range(0.012, 0.035)] as const);
  const position: number[] = [];
  const uv: number[] = [];
  const kind: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const lat = (j / rows) * Math.PI;
    for (let i = 0; i <= columns; i++) {
      const a = (i / columns) * Math.PI * 2;
      let r = 1;
      for (const [shift, n, size] of lumps) r += size * Math.sin(a * n + shift) * Math.sin(lat) * Math.sin(lat * n + shift);
      if (j === 0) r = 0.86;
      else if (j === 1) r *= 1.04;
      position.push(Math.sin(lat) * Math.cos(a) * r, Math.cos(lat) * r, Math.sin(lat) * Math.sin(a) * r);
      uv.push(i / columns, 0.25 + 0.75 * (j / rows));
      kind.push(CAP);
      if (i < columns && j < rows) {
        const q = j * (columns + 1) + i;
        index.push(q, q + 1, q + columns + 1, q + 1, q + columns + 2, q + columns + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
