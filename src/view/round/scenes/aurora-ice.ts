import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import { GLSL_CLEARING } from '../../surface';
import { fuse } from '../fuse';
import { pieceOfIce } from '../ice';
import { group, type PieceKit, type PieceMaker } from '../pieces';
import { board, border, boulder, clamp, cushion, join, lerp, mottled, part, skin, tone, type Vec } from '../shapes';
import { icicles, snowCover, WINTER_PIECES } from '../winter-pieces';
import { FLARE, GLSL_NORTHERN } from './aurora-lights';

/**
 * Ice with light in it. It mirrors the northern lights, cracks and bubbles lie at different depths, and it begins to shine where she comes near.
 * Vertex colours as in `ice.ts`: red = how white it is, green = shade, blue = light from inside.
 */

export const TURQUOISE = '#2fe6cf';

interface GlowLook {
  deep?: THREE.ColorRepresentation;
  bright?: THREE.ColorRepresentation;
  /** Colour of the light inside, and how strong it is without anybody near. */
  light?: THREE.ColorRepresentation;
  glow?: number;
  /** Below 1 one can look through it. */
  alpha?: number;
  /** The ground hides nobody: it does not dissolve in front of her. */
  floor?: boolean;
  /** Can be seen from both sides. */
  double?: boolean;
}

/** A ring of light that runs through all the ice: where it began, and how far it has come; below 0 there is none. */
export const WAVE = { value: new THREE.Vector4(0, 0, 0, -1) };

export type GlowMaterial = THREE.ShaderMaterial & { uniforms: { uWake: THREE.IUniform<number>; uLight: THREE.IUniform<THREE.Color> } };

export function glowIce(o: GlowLook = {}): GlowMaterial {
  const { deep = '#0b3f86', bright = '#4fc6ea', light = TURQUOISE, glow = 1.05, alpha = 1, floor = false, double = alpha < 1 } = o;
  return new THREE.ShaderMaterial({
    name: 'glowice',
    defines: { ...(floor ? {} : { CLEARING: 1 }), ...(alpha < 1 ? { THROUGH: 1 } : {}) },
    transparent: alpha < 1,
    depthWrite: alpha >= 1,
    side: double ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      ...shared(),
      uFlare: FLARE,
      uWave: WAVE,
      tLines: pieceOfIce().uniforms.tLines as THREE.IUniform,
      uDeep: { value: new THREE.Color(deep) },
      uBright: { value: new THREE.Color(bright) },
      uLight: { value: new THREE.Color(light) },
      uGlow: { value: glow },
      uAlpha: { value: alpha },
      uWake: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 color; varying vec3 vW, vN, vC;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = mat3(modelMatrix) * normal; vC = color;
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vC;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${GLSL_NORTHERN}
      ${floor ? '' : GLSL_CLEARING}
      uniform sampler2D tLines; uniform vec3 uDeep, uBright, uLight; uniform float uGlow, uAlpha, uWake; uniform vec4 uWave;
      void main() {
        #ifdef CLEARING
          clearing(vW);
        #endif
        vec3 ray = vW - cameraPosition;
        float dist = length(ray);
        vec3 V = -ray / dist, N = normalize(vN + vec3(0.0, 1e-5, 0.0));
        if (dot(N, V) < 0.0) N = -N;
        float up = step(0.62, N.y), calm = exp(-dist * 0.012);
        // Along a side the lines stand upright.
        bool east = abs(N.x) > abs(N.z);
        vec2 at = up > 0.5 ? vW.xz : east ? vW.zy : vW.xy;
        vec3 inside = refract(-V, N, 0.76);
        vec2 slide = (up > 0.5 ? inside.xz : east ? inside.zy : inside.xy) / max(-dot(inside, N), 0.35);
        vec3 top = texture2D(tLines, at * 0.05).rgb;
        vec3 mid = texture2D(tLines, (at + slide * 0.9) * 0.036 + 0.31).rgb;
        vec3 low = texture2D(tLines, (at + slide * 2.8) * 0.024 + 0.67).rgb;
        float cloudy = texture2D(uNoise, (at + slide * 1.6) * 0.027).r;
        vec3 wave = vec3(texture2D(uNoise, at * 0.05).g - 0.5, 0.0, texture2D(uNoise, at * 0.05 + 0.4).g - 0.5);
        vec3 M = normalize(N + wave * (0.1 + 0.1 * (1.0 - up)));
        float facing = max(dot(M, uMoonDir), 0.0), shadow = moonShadow(vW, N);
        vec3 light = ambientLight(N) * 1.5 + uMoonColor * (0.2 + 0.9 * facing) * shadow + lampLight(vW, N) * 0.8 + sparkLight(vW, N) * 0.8;
        // It wakes where she is.
        float away = distance(vW, uHeroPos + vec3(0.0, 0.6, 0.0));
        float near = exp(-away * away * 0.028);
        float pulse = 0.78 + 0.22 * sin(uTime * 1.1 + vW.x * 0.11 + vW.z * 0.13);
        float ring = (distance(vW, uWave.xyz) - uWave.w) * 0.4;
        near += uWave.w < 0.0 ? 0.0 : 1.5 * exp(-ring * ring) * smoothstep(70.0, 20.0, uWave.w);
        // Every face has a light of its own.
        float face = 0.62 + 0.55 * max(dot(N, vec3(-0.46, 0.55, 0.7)), 0.0) + 0.25 * max(dot(N, vec3(0.7, 0.3, -0.64)), 0.0);
        float inner = vC.b * uGlow * face * pulse + (0.35 + 0.65 * vC.b) * (near * 0.75 + uWake) + 0.5 * uFlare * vC.b;
        vec3 body = mix(uDeep, uBright, clamp(0.12 + 0.55 * cloudy + 0.35 * vC.b, 0.0, 1.0)) * light * 0.8;
        body += uLight * inner * (0.34 + 0.18 * low.r + 0.2 * mid.r + 0.22 * mid.g + 0.62 * smoothstep(0.3, 0.8, cloudy));
        body += (uAmbientTop * 0.4 + uLight * 0.08) * (mid.r * 0.35 + low.r * 0.25) * calm;
        float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(M, V), 0.0, 1.0), 3.6);
        vec3 R = reflect(-V, M);
        R.y = abs(R.y);
        vec3 c = mix(body, hazeColor(R) * 1.1 + northern(R) * 0.8, fresnel * (0.62 + 0.3 * up));
        // Fine cracks and frost on the surface.
        vec3 white = vec3(0.86, 0.91, 1.0) * light;
        float dust = texture2D(uNoise, vW.xz * 0.02).r * 0.6 + texture2D(uNoise, vW.xz * 0.13).g * 0.4;
        float snow = max(vC.r * smoothstep(0.25, 0.6, vC.r + (dust - 0.5) * 0.7), smoothstep(0.62, 0.86, dust) * 0.35 * up);
        c = mix(c, white * 0.85 + uLight * inner * 0.3, clamp(top.r * 0.34, 0.0, 0.5) * (0.2 + 0.8 * calm));
        c = mix(c, white, snow * 0.9);
        vec3 H = normalize(uMoonDir + V);
        c += uMoonColor * (pow(max(dot(M, H), 0.0), 220.0) * 3.0 + pow(max(dot(M, H), 0.0), 24.0) * 0.22) * shadow;
        vec3 cell = floor(vW * 5.0);
        float star = step(0.94, hash13(cell)) * pow(max(sin(hash13(cell + 3.0) * 80.0 + dot(V, hash33(cell) * 40.0)), 0.0), 40.0);
        c += (uMoonColor + uLight * 0.6) * star * smoothstep(0.4, 0.1, length(fract(vW * 5.0) - 0.5)) * smoothstep(34.0, 6.0, dist) * 1.7;
        c *= mix(0.5, 1.0, vC.g);
        #ifdef THROUGH
          gl_FragColor = vec4(atmosphere(c, vW, N), clamp(uAlpha + 0.5 * fresnel + 0.45 * snow + 0.22 * mid.r + 0.18 * top.r + 0.12 * vC.b, 0.0, 1.0));
        #else
          gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
        #endif
      }`,
  }) as GlowMaterial;
}

const kinds = new Map<string, GlowMaterial>();
const kind = (name: string, look: GlowLook): GlowMaterial => {
  let found = kinds.get(name);
  if (!found) kinds.set(name, (found = glowIce(look)));
  return found;
};
/** Most of the ice; what lies on the ground; walls one can look through. */
export const solidIce = (): GlowMaterial => kind('solid', {});
export const floorIce = (): GlowMaterial => kind('floor', { floor: true, glow: 0.6 });
export const clearIce = (): GlowMaterial => kind('clear', { alpha: 0.34, glow: 0.75, bright: '#5fd0ee' });

export function icy(geometry: THREE.BufferGeometry, material: THREE.ShaderMaterial = solidIce()): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.own = true;
  return mesh;
}

const SNOW = tone('#ffffff');
const frost = (out: THREE.Color, white: number, bright: number, light: number): THREE.Color => out.setRGB(clamp(white, 0, 1), bright, clamp(light, 0, 1));

/** Flat faces that meet in sharp edges, as in a crystal. */
export function facets(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat !== g) g.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** The same piece as a single mesh: its snow becomes white ice. For everything of which there are many. */
export const whole = (maker: PieceMaker, material: () => GlowMaterial = solidIce): PieceMaker => (solid, k) => {
  const root = maker(solid, k);
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || (node.material as THREE.Material).name !== 'snow') return;
    const color = (node.geometry as THREE.BufferGeometry).getAttribute('color');
    for (let i = 0; i < color.count; i++) color.setXYZ(i, 1, Math.min(1, 0.4 + color.getX(i) * 0.6), 0.1);
    node.material = material();
  });
  return fuse([root], new THREE.Vector3());
};

/** Joins smooth shapes and such with sharp edges. */
export const together = (shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry =>
  join(shapes.map((g) => {
    if (!g.index) return g;
    const loose = g.toNonIndexed();
    g.dispose();
    return loose;
  }));

/** The pieces of winter with light in their ice. */
export const relit = (maker: PieceMaker | undefined, material: () => GlowMaterial = solidIce): PieceMaker => (solid, k) => {
  const root = (maker as PieceMaker)(solid, k);
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && (node.material as THREE.Material).name === 'ice') node.material = material();
  });
  return root;
};

// ----------------------------------------------------------------------------------------- shapes

/** A block with a level top and a few large faces. `flare` > 0: it gets wider towards its foot, < 0: narrower. */
export function hewn(halfX: number, halfS: number, tall: number, seed: number, o: { sides?: number; square?: number; flare?: number; rough?: number; white?: number; light?: number } = {}): THREE.BufferGeometry {
  const { sides = clamp(Math.round((halfX + halfS) * 1.7), 9, 22), square = 3.4, flare = 0.3, rough = 0.5, white = 0.7, light = 0.75 } = o;
  const rows = clamp(Math.round(tall / 2.6) + 2, 3, 12);
  const big = Math.min(halfX, halfS);
  const wall = skin(rows, sides, (i, k, out) => {
    const a = ((k + (i % 2) * 0.5) / sides) * Math.PI * 2 + seed;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const t = i / (rows - 1);
    const n = fbm(cos * 2.1 + seed, t * tall * 0.24, sin * 2.1, 3);
    const r = border(halfX, halfS, cos, sin, square) * (i === 0 ? 1 : 1.02) + (i === 0 ? 0 : flare * t ** 0.8 * big + rough * big * 0.5 * (n + 0.25));
    out.set(cos * r, i === 0 ? -0.05 : -0.05 - tall * (t + (i < rows - 1 ? 0.12 * n : 0)), sin * r);
  }, (i, k, p, out) => {
    const t = i / (rows - 1);
    const shine = 0.5 + 0.5 * Math.sin(k * 2.4 + seed * 5 + i * 1.3);
    frost(out, (i === 0 ? white : 0) + 0.35 * Math.max(0, fbm(p.x * 0.4, p.y * 0.3, p.z * 0.4 + seed, 2)), 1 - 0.35 * t, light * (0.35 + 0.65 * shine) * (1 - 0.45 * t));
  });
  const top = skin(3, sides * 2, (i, k, out) => {
    const a = (k / (sides * 2)) * Math.PI * 2 + seed;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const r = border(halfX, halfS, cos, sin, square) * ([0.001, 0.8, 1.012][i] as number);
    out.set(cos * r, i < 2 ? 0 : -0.06, sin * r);
  }, (i, _k, _p, out) => frost(out, i === 0 ? white * 0.4 : i === 1 ? white * 0.7 : 1, 1, 0.35));
  return join([facets(wall), facets(top)]);
}

/** An upright crystal with a level top: what she steps on. */
export function prism(r: number, tall: number, seed: number, o: { sides?: number; flare?: number; light?: number } = {}): THREE.BufferGeometry {
  const { sides = 6, flare = 0.12, light = 1 } = o;
  const at = (i: number, k: number, out: THREE.Vector3): void => {
    const a = ((k + 0.5) / sides) * Math.PI * 2 + 0.2 * Math.sin(seed);
    const [share, deep] = ([[0.001, 0], [0.82, 0], [1, -0.16], [1.02 + flare * 0.4, -tall * 0.45], [1 + flare, -tall]] as const)[i] as readonly [number, number];
    const wide = r * share * (1 + 0.07 * Math.sin(k * 2.7 + seed * 3) * (i > 1 ? 1 : 0.5));
    out.set(Math.cos(a) * wide, deep, Math.sin(a) * wide);
  };
  return facets(skin(5, sides, at, (i, k, _p, out) => frost(out, i === 2 ? 0.75 : i === 1 ? 0.2 : 0, i === 4 ? 0.7 : 1, light * (i < 3 ? 0.6 : 0.55 + 0.45 * Math.abs(Math.sin(k * 1.9 + seed))))));
}

/** A crystal that ends in a point, standing on `at`. */
export function spike(at: Vec, tall: number, r: number, seed: number, lean: Vec = [0, 0, 0]): THREE.BufferGeometry {
  const sides = 5 + (Math.floor(seed * 7) % 2);
  const g = skin(4, sides, (i, k, out) => {
    const a = (k / sides) * Math.PI * 2 + seed * 2.3;
    const [h, w] = ([[1, 0.02], [0.72, 0.62], [0.3, 1], [0, 1.08]] as const)[i] as readonly [number, number];
    const wide = r * w * (1 + 0.16 * Math.sin(k * 2.4 + seed));
    out.set(at[0] + lean[0] * h + Math.cos(a) * wide, at[1] + (tall + lean[1]) * h - (i === 1 ? 0.06 * tall * Math.sin(k * 3 + seed) : 0), at[2] + lean[2] * h + Math.sin(a) * wide);
  }, (i, k, _p, out) => frost(out, i === 0 ? 0.5 : 0, i === 3 ? 0.65 : 1, (0.55 + 0.45 * Math.sin(k * 2.1 + seed * 4)) * ([1, 0.9, 0.7, 0.4][i] as number)));
  return facets(g);
}

/** A cluster of crystals of different size around a place. */
export function cluster(random: Random, count: number, tall: number, wide: number, at: Vec = [0, 0, 0]): THREE.BufferGeometry {
  return join(Array.from({ length: count }, (_, i) => {
    const a = i * 2.4 + random.range(-0.4, 0.4);
    const far = i === 0 ? 0 : wide * random.range(0.35, 1);
    const h = tall * (i === 0 ? 1 : random.range(0.3, 0.8));
    return spike([at[0] + Math.cos(a) * far, at[1] - 0.3, at[2] + Math.sin(a) * far], h, h * random.range(0.13, 0.2), random.range(0, 9), [Math.cos(a) * h * 0.24 * Math.min(1, far), 0, Math.sin(a) * h * 0.24 * Math.min(1, far)]);
  }));
}

/** Snow on something, as thick as it is wide enough for. */
const snowy = (halfX: number, halfS: number, k: PieceKit, o: { thick?: number; square?: number } = {}): THREE.Mesh => part(snowCover(halfX + 0.06, halfS + 0.06, k.random.range(0, 60), { thick: clamp(Math.min(halfX, halfS) * 0.2, 0.24, 0.6), square: 3.4, over: 0.12, ...o }), 'snow');

/** Icicles below the front edge of something. */
function hang(k: PieceKit, halfX: number, halfS: number, y: number, long: number, dense = 1.5, back = false): THREE.Mesh | null {
  const g = icicles(k.random, Math.round(halfX * 2 * dense * (back ? 2 : 1)), long, (t) => {
    const x = lerp(-halfX, halfX, back ? (t * 2) % 1 : t) * 0.95;
    const n = Math.hypot(x, halfS);
    return [x, y, (back && t > 0.5 ? -1 : 1) * border(halfX, halfS, x / n, halfS / n, 3.4) * (halfS / n)];
  });
  return g && icy(g);
}

// ----------------------------------------------------------------------------------------- pieces

/** A low, crooked bank of snow around level ice, so that its edge is nowhere a straight line. */
function shore(halfX: number, halfS: number, seed: number): THREE.BufferGeometry {
  const corner = Math.min(halfX, halfS) * 0.42;
  const [x, z] = [halfX - corner, halfS - corner];
  const arc = (corner * Math.PI) / 2;
  // Once around in equal steps: straight pieces, and a quarter of a circle at each corner.
  const legs = [z, arc, x * 2, arc, z * 2, arc, x * 2, arc, z];
  const long = legs.reduce((sum, leg) => sum + leg, 0);
  const middles = [[x, z], [-x, z], [-x, -z], [x, -z]] as const;
  const place = (at: number, off: number, out: THREE.Vector3): void => {
    let [rest, leg] = [at, 0];
    while (leg < 8 && rest > (legs[leg] as number)) rest -= legs[leg++] as number;
    const quarter = Math.floor(leg / 2);
    const a = (quarter * Math.PI) / 2 + (leg % 2 ? rest / corner : 0);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    // On a straight piece one goes on along the edge, from the corner behind to the one ahead.
    const [mx, mz] = leg === 0 ? [x, 0] : middles[(leg % 2 ? quarter : quarter - 1) % 4] as readonly [number, number];
    const run = leg % 2 ? 0 : rest;
    out.set(mx + cos * (corner + off) - sin * run, 0, mz + sin * (corner + off) + cos * run);
  };
  const steps = Math.round(long / 1.1);
  return skin(5, steps, (i, n, out) => {
    const at = (n / steps) * long;
    const turn = (n / steps) * Math.PI * 2;
    const wave = fbm(Math.cos(turn) * long * 0.05 + seed, 0, Math.sin(turn) * long * 0.05, 3);
    place(at, ([-1.5, -0.95, -0.1, 1, 2.2][i] as number) + (i < 2 ? 1.7 : 0.5) * wave, out);
    out.y = ([-0.03, 0.1, 0.17, 0.1, -0.4][i] as number) * (i > 0 && i < 4 ? 1 + 0.8 * wave : 1);
  }, (_i, _n, _p, out) => out.copy(SNOW));
}

/** Level ice on the ground. */
const icefloor: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const seed = k.random.range(0, 50);
  const sides = clamp(Math.round((halfX + halfS) * 2.2), 24, 90);
  const g = skin(4, sides, (i, n, out) => {
    const a = (n / sides) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const r = border(halfX, halfS, cos, sin, halfS > 20 ? 14 : 5) * ([0.001, 0.86, 0.985, 1.03][i] as number) * (1 + (i > 1 ? 0.03 * fbm(cos * 3 + seed, i, sin * 3, 2) : 0));
    out.set(cos * r, [0, 0, 0, -0.3][i] as number, sin * r);
  }, (i, _n, _p, out) => frost(out, i < 2 ? 0 : 0.95, 1, i < 2 ? 0.25 : 0.1));
  return group(icy(g, floorIce()), part(shore(halfX, halfS, seed), 'snow'));
};

/** A field of ice on the lake: thick, with snow on it and light in its sides. */
const icefield: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const seed = random.range(0, 50);
  const tall = solid.top - solid.bottom;
  const sides = clamp(Math.round((halfX + halfS) * 2.4), 20, 60);
  const rings = [[0.001, 0], [0.8, 0], [0.97, -0.01], [1.01, -0.16], [0.99, -tall * 0.6], [0.88, -tall]] as const;
  const g = skin(rings.length, sides, (i, n, out) => {
    const a = (n / sides) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const [share, y] = rings[i] as readonly [number, number];
    const r = border(halfX, halfS, cos, sin, 4.5) * share * (1 + 0.05 * fbm(cos * 3 + seed, i > 3 ? i : 0, sin * 3, 3));
    out.set(cos * r, y, sin * r);
  }, (i, _n, _p, out) => frost(out, i === 2 || i === 3 ? 0.85 : 0.04, i === 5 ? 0.6 : 1, i > 3 ? 1 : 0.3));
  const root = group(icy(g, floorIce()));
  const pads = Array.from({ length: Math.round((halfX * halfS) / 14) + 1 }, () => cushion(random.range(0.8, 2.4), random.range(0.6, 1.6), random, SNOW, { y: 0.01, thick: 0.1, x: random.range(-0.8, 0.8) * halfX, z: random.range(-0.8, 0.8) * halfS }));
  root.add(part(join(pads), 'snow'));
  return root;
};

const berg: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 1, 44));
  const seed = random.range(0, 50);
  const g = group(icy(hewn(halfX - 0.05, halfS - 0.05, tall, seed, { flare: 0.4 })), snowy(halfX, halfS, k));
  const drops = hang(k, halfX, halfS, -0.3, Math.min(2.4, tall * 0.3));
  if (drops) g.add(drops);
  // Smaller ones lean against it.
  const more = [-1, 1].map((side) => cluster(random, 4, tall * random.range(0.3, 0.6), 1.2, [side * (halfX + 0.9), -tall, random.range(-0.4, 0.8) * halfS]));
  g.add(icy(join(more)));
  return g;
};

/** A tower of ice and rock that stands in the depth. */
const pinnacle: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 1, 60));
  const seed = random.range(0, 50);
  const g = group(icy(hewn(halfX - 0.05, halfS - 0.05, tall, seed, { flare: 0.55, rough: 0.6, light: 0.9 })), snowy(halfX, halfS, k));
  const [wall, cap] = boulder(halfX * 1.05, halfS * 1.05, tall * 0.72, (deep, p, out) => mottled(out, tone(k.season.rock), p, 0.26, 0.24, seed).multiplyScalar(0.75 - 0.2 * (deep / tall)), (p, out) => mottled(out, tone(k.season.rock), p, 0.1, 0.4), { square: 2.6, seed, bulge: halfX * 0.6, rough: halfX * 0.3, edge: 1.4, sides: 26 });
  const rock = part(join([wall, cap]), 'rock');
  rock.position.y = -tall * 0.3;
  g.add(rock);
  const drops = hang(k, halfX, halfS, -0.3, 3.2, 1.4);
  if (drops) g.add(drops);
  const crystals = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + seed;
    const deep = -random.range(0.12, 0.5) * tall;
    return cluster(random, 3, random.range(2, 4.4), 0.7, [Math.cos(a) * (halfX + 0.6), deep, Math.sin(a) * (halfS + 0.6)]);
  });
  g.add(icy(join(crystals)));
  return g;
};

/** A block of clear ice with a little snow. */
const iceblock: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.4, 14));
  const g = group(icy(hewn(halfX, halfS, tall, k.random.range(0, 50), { flare: 0.1, rough: 0.3, square: 5, white: 0.9 })));
  g.add(part(cushion(halfX * 0.8, halfS * 0.75, k.random, SNOW, { y: 0, thick: 0.1, square: 4 }), 'snow'));
  return g;
};

/** Letters that are frozen into the walls. One sees them only as blue shadows. */
function frozen(random: Random, long: number, tall: number): THREE.BufferGeometry[] {
  const [paper, line, seal] = [tone('#1b4c94'), tone('#58b4e6'), tone('#6a3aa8')];
  const shapes: THREE.BufferGeometry[] = [];
  for (let z = -long / 2 + 1.4; z < long / 2 - 1; z += random.range(1.9, 3.4)) {
    const turn = Math.PI / 2 + random.range(-0.25, 0.25);
    const place = new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationZ(random.range(-0.5, 0.5))).setPosition(0, -random.range(0.9, tall - 1.6), z);
    const parts = [board([0, 0, 0], [1.3, 0.86, 0.04], paper, { bevel: 0.02 })];
    for (const side of [-1, 1]) {
      parts.push(board([side * 0.32, 0.18, 0], [0.76, 0.045, 0.07], line, { roll: side * 0.62, bevel: 0.01 }));
      parts.push(board([0, side * 0.42, 0], [1.3, 0.035, 0.07], line, { bevel: 0.01 }), board([side * 0.64, 0, 0], [0.035, 0.86, 0.07], line, { bevel: 0.01 }));
    }
    parts.push(board([0, -0.02, 0], [0.2, 0.2, 0.1], seal, { roll: 0.78, bevel: 0.03 }));
    shapes.push(join(parts).applyMatrix4(place));
  }
  return shapes;
}

/** A wall that one can look through; on its top one can walk. */
const icewall: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom;
  const seed = random.range(0, 50);
  const long = Math.max(halfX, halfS) * 2;
  const alongS = halfS >= halfX;
  const columns = Math.max(3, Math.round(long / 1.5));
  const rows = 5;
  const side = (sign: 1 | -1): THREE.BufferGeometry => {
    const g = skin(rows, columns, (i, n, out) => {
      const along = lerp(-long / 2, long / 2, n / columns);
      const y = -tall * (i / (rows - 1));
      const wide = Math.min(halfX, halfS) + 0.05 + 0.2 * fbm(along * 0.7 + seed, y * 0.6, sign * 3, 2) * (i > 0 ? 1 : 0.2) + 0.12 * (i / rows);
      if (alongS) out.set(sign * wide, y, along * sign);
      else out.set(-along * sign, y, sign * wide);
    }, (i, n, _p, out) => frost(out, i === 0 ? 0.9 : i === rows - 1 ? 0.7 : 0.06, 1 - 0.18 * (i / rows), 0.35 + 0.65 * Math.abs(Math.sin(n * 1.7 + seed))), true);
    return facets(g);
  };
  const sides = [side(1), side(-1)];
  const ends = [-1, 1].map((sign) => {
    const wide = Math.min(halfX, halfS) + 0.08;
    const at: Vec[] = [[-wide, 0, 0], [wide, 0, 0], [wide, -tall, 0], [-wide, -tall, 0]];
    const g = new THREE.BufferGeometry();
    const corners = at.map(([x, y]): Vec => (alongS ? [x * sign, y, (sign * long) / 2] : [(sign * long) / 2, y, -x * sign]));
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => [...(corners[i] as Vec)]), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, (_, i) => [i < 2 ? 0.8 : 0.1, 0.95, 0.8]).flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
    g.computeVertexNormals();
    return g;
  });
  const glass = icy(join([...sides, ...ends]), clearIce());
  glass.renderOrder = 8;
  const g = group(glass, part(snowCover(halfX + 0.02, halfS + 0.02, seed, { thick: 0.3, square: 10, over: 0.1 }), 'snow'));
  if (tall > 3 && long > 4) {
    const shapes = part(join(frozen(random, long - 1.2, tall)), 'glow');
    if (!alongS) shapes.rotation.y = Math.PI / 2;
    g.add(shapes);
  }
  const drops = hang(k, halfX, halfS, -0.24, tall > 3 ? 0.9 : 0.7, 1.2, !alongS);
  if (drops) g.add(drops);
  return g;
};

/** Crystals that bar the way until they are called down. */
const icegate: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX } = solid;
  const tall = solid.top - solid.bottom;
  const bars: THREE.BufferGeometry[] = [];
  for (let x = -halfX + 0.4; x < halfX; x += 0.86) bars.push(spike([x, -tall, random.range(-0.25, 0.25)], tall + 0.9 - 1.6 * Math.abs(x / halfX) ** 2 + random.range(-0.3, 0.3), 0.52, random.range(0, 9)));
  return group(icy(join(bars), kind('gate', { light: '#8a5cff', bright: '#9f8cff', deep: '#2a2a8c', glow: 0.8 })));
};

const pillar: PieceMaker = (solid, k) => group(icy(prism(Math.min(solid.halfX, solid.halfS) * 1.1, solid.top - solid.bottom + 1.4, k.random.range(0, 9), { flare: 0.16 })), part(cushion(solid.halfX * 0.6, solid.halfS * 0.55, k.random, SNOW, { y: 0, thick: 0.07 }), 'snow'));

/** Plates of the bridge that grows. */
const span: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const g = group(icy(hewn(halfX, halfS, 0.8, k.random.range(0, 50), { sides: 12, square: 7, flare: -0.24, rough: 0.1, white: 0.4, light: 1 })));
  const drops = hang(k, halfX, halfS, -0.6, 1.6, 1.8, true);
  if (drops) g.add(drops);
  return g;
};

const iceshelf: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const g = group(icy(hewn(halfX, halfS, 1.6, k.random.range(0, 50), { square: 4, flare: -0.3, rough: 0.2, light: 0.9 })), snowy(halfX, halfS, k, { thick: 0.34 }));
  const drops = hang(k, halfX * 0.94, halfS * 0.94, -0.7, 3.4, 1.7, true);
  if (drops) g.add(drops);
  return g;
};

/** A slab of rock on a foot of ice, as the sun leaves them on a glacier. */
const icetable: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const seed = random.range(0, 40);
  const [wall, cap] = boulder(halfX - 0.04, halfS - 0.04, 1, (_deep, p, out) => mottled(out, tone(k.season.rock), p, 0.24, 0.6, seed), (p, out) => mottled(out, tone(k.season.rock), p, 0.1, 0.6), { square: 3, seed, bulge: 0.3, rough: 0.3, edge: 0.3 });
  const slab = part(join([wall, cap]), 'rock');
  slab.position.y = -0.16;
  const tall = -k.below - 0.9;
  const foot = icy(hewn(halfX * 0.42, halfS * 0.42, tall, seed, { sides: 9, flare: 0.55, rough: 0.4, light: 1 }));
  foot.position.y = -0.95;
  const g = group(slab, foot, snowy(halfX, halfS, k, { thick: 0.42, square: 3 }));
  const drops = hang(k, halfX, halfS, -0.6, 1.5, 2);
  if (drops) g.add(drops);
  return g;
};

/** The top of the needle: a level place on a mushroom of ice. */
const icecap: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const tall = Math.min(-k.below, 30);
  const seed = k.random.range(0, 40);
  const head = icy(hewn(halfX - 0.05, halfS - 0.05, 2.6, seed, { flare: -0.5, rough: 0.3, light: 1 }));
  const foot = icy(hewn(halfX * 0.45, halfS * 0.4, tall, seed + 3, { flare: 0.7, rough: 0.5, light: 0.85 }));
  foot.position.y = -2.2;
  const g = group(head, foot, snowy(halfX, halfS, k));
  const drops = hang(k, halfX, halfS, -0.4, 2.8, 1.8, true);
  if (drops) g.add(drops);
  return g;
};

/** A needle of ice with steps for small claws. */
const needle: PieceMaker = (solid, k) => {
  const r = solid.halfS;
  const tall = solid.top - Math.min(solid.bottom, solid.top + k.below - 0.6);
  const seed = k.random.range(0, 40);
  const rows = Math.round(tall / 0.9);
  const sides = 9;
  const body = facets(skin(rows, sides, (i, n, out) => {
    const t = i / (rows - 1);
    const a = ((n + (i % 2) * 0.5) / sides) * Math.PI * 2;
    const wide = r * (1 + 0.09 * (i % 2) + 0.9 * Math.max(0, t - 0.82) ** 1.2 * 3 + 0.1 * fbm(Math.cos(a) * 2 + seed, i * 0.4, Math.sin(a) * 2, 2));
    out.set(Math.cos(a) * wide, -t * tall, Math.sin(a) * wide);
  }, (i, n, _p, out) => frost(out, i % 2 ? 0.1 : 0.4, 1, 0.45 + 0.55 * Math.abs(Math.sin(n * 1.3 + i * 0.35)))));
  const g = group(icy(body), part(snowCover(r * 1.02, r * 1.02, seed, { thick: 0.3, square: 2, over: 0.06 }).translate(0, 0.02, 0), 'snow'));
  g.add(icy(join([-1, 1].map((side) => cluster(k.random, 5, 5.5, 1.3, [side * (r + 1.3), -tall + 0.4, -0.6])))));
  return g;
};

const iceledge: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const g = group(icy(hewn(halfX, halfS, 1.2, k.random.range(0, 40), { square: 3, flare: -0.2, rough: 0.3, light: 1 })), snowy(halfX, halfS, k, { thick: 0.3 }));
  const drops = hang(k, halfX, halfS, -0.6, 2.4, 2);
  if (drops) g.add(drops);
  return g;
};

/** Nothing to be seen of it: the scenery draws one smooth band through all its pieces. */
const band: PieceMaker = () => new THREE.Group();

/** A wave of hard snow at the end of a slide. */
const kicker: PieceMaker = (solid, k) => {
  const { halfX, halfS, riseS } = solid;
  const seed = k.random.range(0, 30);
  const g = skin(6, 28, (i, n, out) => {
    const a = (n / 28) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const share = [0.001, 0.7, 1, 1.05, 1.2, 1.5][i] as number;
    const r = border(halfX, halfS, cos, sin, 6) * share;
    const z = clamp(sin * r, -halfS, halfS);
    const top = -riseS * z;
    const low = -halfS * Math.abs(riseS) - 0.9;
    out.set(cos * r, i < 3 ? top : lerp(top, low, [0.1, 0.5, 1][i - 3] as number), z === sin * r ? z : sin * Math.min(r, border(halfX, halfS, cos, sin, 6) * (1 + (share - 1) * 0.4)));
  }, (i, _n, p, out) => mottled(out, i < 3 ? SNOW : tone('#c3d4f4'), p, 0.04, 1, seed));
  return group(part(g, 'snow'));
};

const lip: PieceMaker = (solid, k) => group(icy(hewn(solid.halfX, solid.halfS, solid.top - solid.bottom, k.random.range(0, 30), { square: 8, flare: 0.05, rough: 0.12, sides: 16, white: 0.3, light: 1 })));

export const AURORA_PIECES: Readonly<Record<string, PieceMaker>> = {
  snowrock: relit(WINTER_PIECES.rock),
  snowcliff: berg,
  icefloor,
  icefield: whole(icefield, floorIce),
  floe: whole(relit(WINTER_PIECES.floe, floorIce), floorIce),
  thinice: relit(WINTER_PIECES.thinice, floorIce),
  snowbridge: relit(WINTER_PIECES.snowbridge),
  icefall: relit(WINTER_PIECES.icefall),
  berg,
  pinnacle,
  iceblock,
  icewall,
  icearch: icewall,
  icegate,
  pillar: whole(pillar),
  span,
  iceshelf,
  iceledge,
  icetable,
  icecap,
  needle,
  slide: band,
  ramp: kicker,
  'ramp-edge': lip,
};
