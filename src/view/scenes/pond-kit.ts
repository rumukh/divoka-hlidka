import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { gearMaterial } from '../gear';
import { GLSL_NOISE, shared } from '../globals';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { NO_MIRROR } from '../scatter';
import { dress, materialName, surface } from '../surface';

/**
 * Obstacles and other things of the pond, the reeds, the mill and the deep, built from simple solids.
 * Own coordinates: X right, Y up, Z towards the player. Shapes are used again whenever they are the same;
 * what is seen is as large as what hits.
 */

/** Painted things that have to be seen in time: they get a little more light than the landscape. */
export const bright = (name: string): THREE.ShaderMaterial => gearMaterial(name, 'hazard');
export const TAU = Math.PI * 2;
/** Parts of the props that have a texture. */
const TEXTURED: ReadonlySet<string> = new Set(['wood', 'bark', 'rock', 'stone']);
function textured(name: string): THREE.ShaderMaterial {
  const material = surface(name, 'prop');
  // Bark is so dark that one would see it too late at night.
  (material.uniforms.uTint as THREE.IUniform<THREE.Color>).value.setScalar(name === 'bark' ? 2.3 : 1.4);
  return material;
}

export const WOOD = tones('#c8986a', '#b5845a', '#d6aa7a', '#a8784f');
export const DARK = tones('#8a6248', '#75523c', '#9a7050');
export const ROPE = new THREE.Color('#e8cf9a');
export const CREAM = new THREE.Color('#fff0d0');
const RED = new THREE.Color('#e0483f');
const GREEN = tones('#58b86a', '#47a05c', '#6cc872', '#3a8c56');
const UNDER = new THREE.Color('#2f7a58');
const LIGHT = new THREE.Color('#ffc874');

interface Piece {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** Remembers the shapes it has built. */
export class PondKit {
  private readonly made = new Map<string, readonly Piece[]>();

  constructor(readonly assets: Assets) {}

  /** Meshes of a thing; `build` fills one mesher for each material. */
  thing(key: string, build: (rng: Random) => readonly (readonly [Mesher, THREE.Material])[]): THREE.Group {
    let found = this.made.get(key);
    if (!found) {
      found = build(new Random(key))
        .filter(([m]) => !m.empty)
        .map(([m, material]) => ({ geometry: m.geometry(), material }));
      this.made.set(key, found);
    }
    const group = new THREE.Group();
    for (const { geometry, material } of found) {
      const mesh = new THREE.Mesh(geometry, material);
      // Panes are too small to be seen in the water; what shines there are their halos.
      if (material.name === 'window') mesh.layers.set(NO_MIRROR);
      group.add(mesh);
    }
    return group;
  }

  /** A model of the game in the materials of the game, at the origin. */
  model(name: string, variant = ''): THREE.Object3D {
    const object = dress(this.assets.clone(name), variant);
    object.position.set(0, 0, 0);
    return object;
  }

  /** One of the props as an obstacle, with a little more light than the landscape. */
  prop(name: string, size: number): THREE.Object3D {
    const object = this.assets.clone(name);
    object.position.set(0, 0, 0);
    object.scale.setScalar(size);
    object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const kind = materialName(node.material as THREE.Material);
      node.material = TEXTURED.has(kind) ? textured(kind) : bright(kind);
    });
    return object;
  }

  dispose(): void {
    for (const pieces of this.made.values()) for (const { geometry } of pieces) geometry.dispose();
    this.made.clear();
  }
}

// ---------------------------------------------------------------------------------- light

const halos = new Map<string, THREE.BufferGeometry>();
let glowing: THREE.ShaderMaterial | null = null;

const HERE: readonly Point[] = [[0, 0, 0]];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

/** Soft lights that always face the camera, one at each of `places`: a single thing to draw. All share one material. */
export function halo(color: string, size: number, places: readonly Point[] = HERE): THREE.Mesh {
  const key = `${color} ${size} ${places.join(' ')}`;
  let geometry = halos.get(key);
  if (!geometry) {
    geometry = new THREE.BufferGeometry();
    const { r, g, b } = new THREE.Color(color);
    const each = places.flatMap((p) => CORNERS.map(([x, y]) => ({ p, x, y })));
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(each.flatMap(({ x, y }) => [x, y, 0]), 3));
    geometry.setAttribute('aAt', new THREE.Float32BufferAttribute(each.flatMap(({ p }) => [...p]), 3));
    geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(each.flatMap(() => [r, g, b, size]), 4));
    geometry.setIndex(places.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((q) => i * 4 + q)));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.max(...places.map((p) => Math.hypot(...p))) + size * 1.5);
    geometry.userData.shared = true;
    halos.set(key, geometry);
  }
  glowing ??= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aAt; attribute vec4 aLight; varying vec2 vP; varying vec3 vC;
      void main() {
        vP = position.xy;
        vec4 m = modelViewMatrix * vec4(aAt, 1.0);
        vC = aLight.rgb * exp(m.z * 0.008) * smoothstep(1.0, 6.0, -m.z);
        m.xy += position.xy * aLight.w * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vC; void main() { gl_FragColor = vec4(vC * pow(max(1.0 - length(vP), 0.0), 2.4) * 0.6, 1.0); }`,
  });
  const mesh = new THREE.Mesh(geometry, glowing);
  mesh.renderOrder = 39;
  return mesh;
}

/** A little lantern with a roof and a glowing pane, hanging from its origin. */
export function lantern(frame: Mesher, pane: Mesher, x: number, y: number, z: number, size = 1): void {
  const s = 0.2 * size;
  frame.beam([x, y, z], [x, y - s * 1.2, z], 0.05, 0.05, DARK[1] as Tone);
  frame.lathe([x, y - s * 1.1, z], [0, -1, 0], [[0, 0.02], [s * 0.7, s * 1.35], [s * 0.85, s * 1.35], [s * 0.85, 0.02]], 6, DARK[0] as Tone);
  pane.lathe([x, y - s * 1.95, z], [0, -1, 0], [[0, 0.02], [0, s], [s * 2, s * 0.82], [s * 2, 0.02]], 6, LIGHT);
  frame.lathe([x, y - s * 3.9, z], [0, -1, 0], [[0, 0.02], [0, s], [s * 0.35, s * 0.9], [s * 0.35, 0.02]], 6, DARK[0] as Tone);
}

// ------------------------------------------------------------------------------ on the water

/** A round leaf like a bowl. */
function leaf(m: Mesher, p: Point, axis: Point, r: number, tone: Tone): void {
  const pale = tone.clone().lerp(CREAM, 0.24);
  const colors = [tone, tone, tone, pale, pale, UNDER, UNDER, UNDER];
  m.lathe(p, axis, [[0.02, 0.04], [0.06, r * 0.4], [0.16, r * 0.74], [0.5, r], [0.56, r * 0.98], [0.2, r * 0.7], [0, r * 0.4], [-0.06, 0.04]], 20, (_t, i) => colors[i] as Tone, (_t, a) => 1 + 0.035 * Math.cos(a * 9));
}

/** A tower of leaves with a lotus flower on top. `top`: its upper end, `water`: height of the water. */
export function lotus(kit: PondKit, radius: number, top: number, water: number): THREE.Object3D {
  const group = kit.thing(`lotus ${radius} ${top.toFixed(1)} ${water.toFixed(1)}`, (rng) => {
    const m = new Mesher();
    const under = top - 1.55;
    m.tube([[0.1, water - 2, 0], [-0.12, (water + under) / 2, 0.1], [0, under + 0.2, 0]], (t) => 0.5 - 0.18 * t, 9, GREEN[1] as Tone);
    // Never farther apart than a leaf is high: one could not fly through a gap.
    const count = Math.max(2, Math.ceil((under - water + 0.24) / 0.5) + 1);
    for (let i = 0; i < count; i++) {
      // The lowest leaf floats on the water, the uppermost one holds the flower.
      const y = water + 0.06 + ((under - water + 0.24) * i) / Math.max(1, count - 1);
      const a = i * 2.4 + 0.4;
      const [x, z] = [Math.cos(a) * 0.3, Math.sin(a) * 0.3];
      leaf(m, [x, y, z], [Math.cos(a) * 0.22, 1, Math.sin(a) * 0.22], radius * rng.range(0.88, 1), GREEN[i % 4] as Tone);
    }
    return [[m, bright('leaf')]];
  });
  const flower = kit.model('lotus_a', 'lotus');
  for (const [name, glow] of [['petal', 0.75], ['glow', 2.6]] as const) (surface(name, 'lotus').uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = glow;
  const k = (radius * 1.04) / 0.9;
  flower.scale.setScalar(k);
  flower.position.y = top - 0.72 * k;
  const light = halo('#ff8fc8', radius * 2.1);
  light.position.set(0, top - 0.4, 0.4);
  group.add(flower, light);
  return group;
}

/** A thick bundle of reeds, tied with ropes, from `low` to `high`. */
export function bundle(kit: PondKit, radius: number, low: number, high: number, kind = 0): THREE.Object3D {
  return kit.thing(`bundle ${radius} ${low.toFixed(1)} ${high.toFixed(1)} ${kind}`, (rng) => {
    const m = new Mesher();
    const green = tones('#b9c766', '#a3b95c', '#cbb873', '#92ae58', '#d8c987');
    const dry = new THREE.Color('#e6d394');
    const cob = new THREE.Color('#8a522e');
    const count = 24;
    for (let i = 0; i < count; i++) {
      const outer = i < 15;
      const a = (i / (outer ? 15 : 9)) * TAU + rng.range(-0.12, 0.12);
      const r = radius * (outer ? rng.range(0.8, 0.92) : rng.range(0.25, 0.55));
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const tone = (green[rng.int(0, 4)] as Tone).clone().multiplyScalar(rng.range(0.8, 1.1));
      const end = high + rng.range(-0.3, 1.2);
      const wide = rng.range(0.15, 0.21);
      const waist = (y: number): number => 1 - 0.12 * Math.exp(-(((((y - low) % 3.4) - 1.7) / 0.5) ** 2));
      const rows = Math.max(3, Math.round((end - low) / 2.4));
      m.tube(
        Array.from({ length: rows + 1 }, (_, k): Point => {
          const y = low + ((end - low) * k) / rows;
          const flare = waist(y) + 0.1 * Math.max(0, (y - high + 1.6) / 1.6);
          return [x * flare, y, z * flare];
        }),
        (t) => wide * (1 - 0.35 * t), 5, (t) => tint.copy(tone).lerp(dry, t * 0.55),
      );
      if (outer && i % 2 === 0) {
        // A long leaf bows out of the bundle, and cobs show here and there.
        const y = rng.range(Math.max(low + 2, -4), Math.min(high - 0.6, 4.5));
        const [cx, cz] = [Math.cos(a), Math.sin(a)];
        blade(m, [x, y, z], [cx, cz], rng.range(0.9, 1.5), tone);
        if (i % 4 === 0 && high > 2) {
          const t = y + rng.range(0.5, 1.4);
          m.tube([[x * 1.04, t, z * 1.04], [x * 1.12, t + 0.25, z * 1.12], [x * 1.16, t + 0.95, z * 1.16], [x * 1.18, t + 1.2, z * 1.18]], (k) => 0.05 + 0.17 * Math.sin(Math.min(1, k * 1.12) * Math.PI), 7, cob);
        }
      }
      if (high < 6 && i % 2) m.tube([[x, end - 0.1, z], [x * 1.02, end + 0.15, z], [x * 1.04, end + 0.95, z], [x * 1.05, end + 1.2, z]], (k) => 0.05 + 0.17 * Math.sin(Math.min(1, k * 1.12) * Math.PI), 7, cob);
    }
    for (let y = low + 1.7; y < high; y += 3.4) {
      for (const lift of [-0.14, 0.14]) {
        m.tube(Array.from({ length: 16 }, (_, k): Point => [Math.cos((k / 16) * TAU) * radius * 0.96, y + lift + 0.05 * Math.sin(k * 2), Math.sin((k / 16) * TAU) * radius * 0.96]), 0.12, 6, ROPE, { closed: true });
      }
    }
    return [[m, bright('leaf')]];
  });
}
const tint = new THREE.Color();

/** A leaf of reed that bows outwards. */
export function blade(m: Mesher, p: Point, way: readonly [number, number], long: number, tone: Tone): void {
  const rows = 4;
  const first = m.size;
  const [wx, wz] = way;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const w = 0.15 * Math.sin(Math.min(1, t + 0.18) * Math.PI) + 0.01;
    const [x, y, z] = [p[0] + wx * long * t, p[1] + long * (0.9 * t - 0.75 * t * t), p[2] + wz * long * t];
    m.vertex(x - wz * w, y, z + wx * w, 0, 0.8, 0.6, 0, 0, tone, 0.8);
    m.vertex(x + wz * w, y + 0.03, z - wx * w, 0, 0.8, 0.6, 0, 0, tone, 1.15);
    if (i < rows) {
      const q = first + i * 2;
      m.triangle(q, q + 1, q + 2);
      m.triangle(q + 1, q + 3, q + 2);
      m.triangle(q, q + 2, q + 1);
      m.triangle(q + 1, q + 2, q + 3);
    }
  }
}

/** The side of a boat made of planks; `long` along Z, `wide` across, `tall` from the keel to the edge. */
export function hull(m: Mesher, long: number, wide: number, tall: number, colors: readonly Tone[], o: { sheer?: number; missing?: (u: number, v: number, side: number) => boolean; columns?: number; lift?: number } = {}): void {
  const { sheer = 0.35, missing, columns = 12, lift = 0 } = o;
  const rows = 6;
  const at = (u: number, v: number, side: number, out = 0): Point => {
    const q = Math.abs(u * 2 - 1);
    // Full in the middle, pointed at the bow, blunt at the stern.
    const full = u < 0.5 ? 1 - q ** 3.2 * 0.45 : Math.sqrt(Math.max(0, 1 - q ** 2.4));
    const x = side * ((wide / 2) * full * (1 - (1 - v) ** 2.2) ** 0.75 + out);
    return [x, lift - tall + tall * v ** 1.5 + sheer * q * q * tall * v, (u - 0.5) * long];
  };
  for (const side of [-1, 1]) {
    for (let j = 0; j < rows; j++) {
      const tone = colors[(j + (side > 0 ? 1 : 0)) % colors.length] as Tone;
      for (let i = 0; i < columns; i++) {
        const [u0, u1, v0, v1] = [i / columns, (i + 1) / columns, j / rows, (j + 1) / rows];
        if (missing?.((u0 + u1) / 2, (v0 + v1) / 2, side)) continue;
        // Each plank overlaps the one below it.
        const p: [Point, Point, Point, Point] = [at(u0, v0, side, 0.07), at(u1, v0, side, 0.07), at(u1, v1, side), at(u0, v1, side)];
        m.quad(side > 0 ? [p[1], p[0], p[3], p[2]] : p, tone, [0.75, 0.75, 1.05, 1.05], [i * 0.9, j * 0.7]);
      }
    }
    // The edge.
    for (let i = 0; i < columns; i++) if (!missing?.((i + 0.5) / columns, 1, side)) m.beam(at(i / columns, 1, side), at((i + 1) / columns, 1, side), 0.22, 0.22, colors[0] as Tone, 0.05);
  }
}

/** A fishing boat at anchor. Its mast with the rolled-up sail is the obstacle. */
export function mast(kit: PondKit, radius: number, top: number, water: number): THREE.Object3D {
  const group = kit.thing(`mast ${radius} ${top.toFixed(1)} ${water.toFixed(1)}`, () => {
    const wood = new Mesher();
    const cloth = new Mesher();
    const pane = new Mesher();
    // The boat floats a little above its keel; benches and a deck.
    const lift = water + 0.75;
    hull(wood, 8.4, 3.5, 1.35, tones('#d8b080', '#4f8fa8', '#5fa0b4'), { lift });
    for (const z of [-2.2, -0.7, 0.8, 2.2]) wood.beam([-1.5, lift - 0.32, z], [1.5, lift - 0.32, z], 0.5, 0.12, WOOD[0] as Tone);
    wood.tube([[0, water - 0.4, 0], [0, (water + top) / 2, 0], [0, top + 1.5, 0]], (t) => 0.36 - 0.12 * t, 9, WOOD[2] as Tone);
    // Nets and baskets around its foot.
    wood.lathe([0, lift - 0.4, 0], [0, 1, 0], [[0, radius * 0.9], [0.5, radius], [1.0, radius * 0.92], [1.5, radius * 0.96], [2.0, radius * 0.8], [2.2, 0.3]], 14, (_t, i) => (i % 2 ? (DARK[2] as Tone) : ROPE), (t, a) => 1 + 0.06 * Math.sin(a * 5 + t * 9));
    // The sail, rolled around the mast.
    const from = lift + 1.9;
    const rows = 16;
    cloth.lathe(
      [0, from, 0], [0, 1, 0],
      Array.from({ length: rows + 1 }, (_, i) => {
        const t = i / rows;
        return [t * (top - from), Math.max(0.3, radius * (0.96 - 0.1 * Math.abs(Math.sin(t * Math.PI * 4)) ** 6) * Math.min(1, t * 8 + 0.35) * Math.min(1, (1 - t) * 6 + 0.35))] as const;
      }),
      16, (_t, i) => (Math.floor(i / 2) % 2 ? RED : CREAM), (t, a) => 1 + 0.07 * Math.sin(a * 6 + t * 5) + 0.03 * Math.sin(a * 11),
    );
    for (let i = 1; i < 4; i++) {
      const y = from + ((top - from) * i) / 4;
      wood.tube(Array.from({ length: 14 }, (_, k): Point => [Math.cos((k / 14) * TAU) * radius * 0.92, y + 0.04 * Math.sin(k), Math.sin((k / 14) * TAU) * radius * 0.92]), 0.09, 5, ROPE, { closed: true });
    }
    lantern(wood, pane, radius * 0.7, 2.6, radius * 0.75, 1.7);
    lantern(wood, pane, -radius * 0.7, -1.6, radius * 0.75, 1.5);
    return [[wood, surface('wood')], [cloth, bright('cloth')], [pane, surface('window')]];
  });
  group.add(halo('#ffb25a', 2.2, [[radius * 0.7, 2.05, radius], [radius * -0.7, -2.1, radius]]));
  return group;
}

/** A footbridge across the way, on piles, with a railing and lanterns. The hero passes under or over it. */
export function footbridge(kit: PondKit, radius: number, width: number, water: number): THREE.Object3D {
  const half = width + 15;
  const group = kit.thing(`bridge ${radius} ${width.toFixed(1)} ${water.toFixed(1)}`, (rng) => {
    const wood = new Mesher();
    const pane = new Mesher();
    const [low, high] = [-radius, radius];
    for (const z of [-0.95, 0.95]) wood.beam([-half, low + 0.28, z], [half, low + 0.28, z], 0.46, 0.36, WOOD[1] as Tone, 0.07, z);
    for (let x = -half; x < half; x += 0.66) {
      const y = low + 0.6 + rng.range(-0.03, 0.03);
      wood.beam([x, y, -1.4 - rng.range(0, 0.2)], [x, y, 1.4 + rng.range(0, 0.2)], 0.6, 0.16, WOOD[rng.int(0, 3)] as Tone, 0.04, x * 0.37);
    }
    const gap = 2.7;
    for (const z of [-1.22, 1.22]) {
      for (let x = -half + 1; x < half; x += gap) {
        wood.beam([x, low + 0.5, z], [x, high + 0.02, z], 0.24, 0.2, WOOD[0] as Tone, 0.05, x);
        const way = Math.round(x / gap) % 2 ? 1 : -1;
        wood.beam([x + 0.1, way > 0 ? low + 0.75 : high - 0.3, z], [x + gap - 0.1, way > 0 ? high - 0.3 : low + 0.75, z], 0.14, 0.1, WOOD[3] as Tone, 0.03, x);
      }
      wood.beam([-half, high - 0.12, z], [half, high - 0.12, z], 0.24, 0.3, WOOD[2] as Tone, 0.06, z * 3);
    }
    // Piles stand beside the way.
    for (const x of [-width - 9.5, -width - 1.6, width + 1.6, width + 9.5]) {
      for (const z of [-0.95, 0.95]) wood.tube([[x + rng.range(-0.2, 0.2), water - 3, z * 1.25], [x, low + 0.2, z]], (t) => 0.42 - 0.06 * t, 8, DARK[1] as Tone, { bump: (t, a) => 1 + 0.08 * Math.sin(a * 3 + t * 7) });
      wood.beam([x, water + 0.8, -1.1], [x, low - 0.1, 1.0], 0.2, 0.16, DARK[0] as Tone);
    }
    for (const x of LANTERNS) lantern(wood, pane, x, high - 0.25, 1.36, 1.5);
    return [[wood, surface('wood')], [pane, surface('window')]];
  });
  group.add(halo('#ffb25a', 2.4, LANTERNS.map((x): Point => [x, radius - 1, 1.5])));
  return group;
}
const LANTERNS = [-8.1, -2.7, 2.7, 8.1];

/** A fat buoy with stripes and a lamp. */
export function buoy(kit: PondKit, radius: number, top: number, water: number): THREE.Object3D {
  const group = kit.thing(`buoy ${radius} ${top.toFixed(1)} ${water.toFixed(1)}`, () => {
    const paint = new Mesher();
    const metal = new Mesher();
    const glow = new Mesher();
    const low = water - 1;
    const tall = top - 0.5 - low;
    const rows = 12;
    paint.lathe(
      [0, low, 0], [0, 1, 0],
      Array.from({ length: rows * 2 }, (_, k) => {
        // Every ring twice, for crisp stripes.
        const i = Math.ceil(k / 2);
        const t = i / rows;
        return [t * tall, radius * (t < 0.3 ? 1.12 : 1.12 - 0.3 * Math.min(1, (t - 0.3) / 0.7))] as const;
      }),
      20, (_t, k) => (Math.floor(k / 6) % 2 ? CREAM : RED),
    );
    for (const t of [0.3, 0.98]) {
      const r = radius * (t < 0.31 ? 1.16 : 0.86);
      metal.tube(Array.from({ length: 20 }, (_, k): Point => [Math.cos((k / 20) * TAU) * r, low + tall * t, Math.sin((k / 20) * TAU) * r]), 0.11, 6, new THREE.Color('#ffe0a0'), { closed: true });
    }
    metal.lathe([0, low + tall, 0], [0, 1, 0], [[0, radius * 0.82], [0.1, radius * 0.4], [0.14, 0.32], [0.2, 0.3]], 14, new THREE.Color('#9fb0c8'));
    glow.ball(0, top - 0.12, 0, 0.34, new THREE.Color('#ffd27a'), 10, 7);
    return [[paint, bright('skin')], [metal, bright('metal')], [glow, surface('glow')]];
  });
  const light = halo('#ffae4a', 3.4);
  light.position.set(0, top, 0.3);
  group.add(light);
  return group;
}

// -------------------------------------------------------------------------- small creatures

/** A spider on its thread. The middle of its body is the origin; the thread goes up. */
export function spider(kit: PondKit, radius: number): THREE.Object3D {
  const group = kit.thing('thread', () => {
    const m = new Mesher();
    m.tube([[0, 0.4, 0], [0.02, 9, 0], [0, 18, 0]], 0.035, 4, new THREE.Color('#dff0ff'));
    return [[m, bright('glow')]];
  });
  // The model was made with a radius of 0.8.
  const body = kit.prop('spider', radius / 0.8);
  body.name = 'body';
  group.add(body);
  return group;
}
let flame: THREE.ShaderMaterial | null = null;
/** A will-o'-the-wisp: a cold blue flame with a cheeky face. */
export function wisp(kit: PondKit, radius: number): THREE.Object3D {
  const group = kit.thing(`wisp ${radius}`, () => {
    const body = new Mesher();
    const face = new Mesher();
    const [core, rim, ink] = tones('#e8ffff', '#7fe4ff', '#0b2a5a');
    body.lathe([0, -radius * 0.78, 0], [0, 1, 0], [[0, 0.02], [0.12, 0.42], [0.42, 0.74], [0.8, 0.84], [1.2, 0.72], [1.6, 0.42], [1.95, 0.16], [2.2, 0.01]].map(([h, r]) => [(h as number) * radius * 0.92, (r as number) * radius] as const), 18, (t) => tint.copy(core as Tone).lerp(rim as Tone, Math.abs(t - 0.35) * 1.4), (t, a) => 1 + 0.05 * Math.sin(a * 3 + t * 6));
    for (const side of [-1, 1]) {
      face.ball(side * 0.27 * radius, 0.12 * radius, 0.74 * radius, [0.13 * radius, 0.2 * radius, 0.08], ink as Tone, 9, 7);
      face.beam([side * 0.12 * radius, 0.4 * radius, 0.78 * radius], [side * 0.44 * radius, 0.5 * radius, 0.66 * radius], 0.07 * radius, 0.05, ink as Tone);
    }
    face.tube([[-0.24 * radius, -0.2 * radius, 0.78 * radius], [-0.02, -0.33 * radius, 0.84 * radius], [0.28 * radius, -0.12 * radius, 0.76 * radius]], 0.045 * radius, 5, ink as Tone);
    return [[body, surface('glow', 'wisp')], [face, bright('skin')]];
  });
  (surface('glow', 'wisp').uniforms.uTint as THREE.IUniform<THREE.Color>).value.set('#6fb4e8');
  flame ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vP; varying float vS, vFar;
      void main() {
        vP = position.xy; vS = fract(modelMatrix[3].x * 0.13 + modelMatrix[3].z * 0.07);
        float size = length(modelMatrix[0].xyz) * 2.5;
        vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vFar = exp(m.z * 0.006) * smoothstep(1.0, 6.0, -m.z);
        m.xy += position.xy * size * vec2(1.0, 1.25) + vec2(0.0, size * 0.28);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vS, vFar; uniform float uTime;
      ${GLSL_NOISE}
      void main() {
        vec2 p = vP;
        float n = noise3(vec3(p * 2.4 + vec2(vS * 9.0, -uTime * 1.9), vS * 20.0 + uTime * 0.6));
        float up = p.y * 0.5 + 0.5;
        float wide = mix(0.62, 0.1, smoothstep(0.25, 1.0, up)) * (0.75 + 0.6 * n);
        float body = smoothstep(wide, wide * 0.35, abs(p.x + 0.16 * sin(uTime * 3.0 + p.y * 4.0 + vS * 6.0) * up)) * smoothstep(0.0, 0.2, up) * smoothstep(1.0, 0.55, up);
        float glow = pow(max(1.0 - length(vP * vec2(1.0, 0.85) + vec2(0.0, 0.22)), 0.0), 2.2);
        gl_FragColor = vec4((vec3(0.18, 0.62, 1.0) * body * 0.75 + vec3(0.1, 0.34, 0.95) * glow * 0.8) * vFar, 1.0);
      }`,
  });
  const cold = new THREE.Mesh(FLAT, flame);
  cold.scale.setScalar(radius);
  cold.renderOrder = 38;
  cold.name = 'flame';
  group.add(cold);
  return group;
}
const FLAT = new THREE.PlaneGeometry(2, 2);
FLAT.userData.shared = true;

// ------------------------------------------------------------------------- buildings on the banks

/** Adds a model made by code to the models of the game, once. Its materials have the names every scenery knows. */
export function enlist(assets: Assets, name: string, build: (rng: Random) => readonly (readonly [Mesher, string])[]): void {
  if (assets.has(name)) return;
  const root = new THREE.Group();
  for (const [m, material] of build(new Random(name))) {
    if (m.empty) continue;
    const geometry = m.geometry();
    geometry.userData.shared = true;
    const stand = new THREE.MeshBasicMaterial();
    stand.name = material;
    root.add(new THREE.Mesh(geometry, stand));
  }
  assets.register(name, root);
}

const moved = new THREE.Vector3();
const facing = new THREE.Vector3();
/** Adds a model to a mesher; `place` moves, turns and sizes it. */
export function pour(m: Mesher, assets: Assets, name: string, place: THREE.Matrix4, light = 1): void {
  for (const { geometry, matrix } of assets.parts(name)) {
    const whole = place.clone().multiply(matrix);
    const turn = new THREE.Matrix3().getNormalMatrix(whole);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const color = geometry.getAttribute('color');
    const first = m.size;
    for (let i = 0; i < position.count; i++) {
      moved.fromBufferAttribute(position, i).applyMatrix4(whole);
      facing.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      m.vertex(moved.x, moved.y, moved.z, facing.x, facing.y, facing.z, uv?.getX(i) ?? 0, uv?.getY(i) ?? 0, tint.setRGB(color.getX(i), color.getY(i), color.getZ(i)), light);
    }
    const index = geometry.index as THREE.BufferAttribute;
    for (let i = 0; i < index.count; i += 3) m.triangle(first + index.getX(i), first + index.getX(i + 1), first + index.getX(i + 2));
  }
}

/** A wall of round timber from corner to corner. */
export function logs(m: Mesher, a: readonly [number, number], b: readonly [number, number], low: number, high: number, tone: readonly Tone[], thick = 0.42): void {
  const count = Math.round((high - low) / (thick * 0.92));
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dz);
  const over = 0.35 / l;
  for (let i = 0; i < count; i++) {
    const y = low + ((i + 0.5) * (high - low)) / count;
    m.beam([a[0] - dx * over, y, a[1] - dz * over], [b[0] + dx * over, y, b[1] + dz * over], thick, thick * 0.96, tone[i % tone.length] as Tone, 0.12, i * 1.3);
  }
}

/** A lit window in a wall that looks along +Z or -Z (`way`), or along X (`turned`). */
export function pane(frame: Mesher, light: Mesher, p: Point, wide: number, tall: number, way: 1 | -1 = 1, turned = false): void {
  const [x, y, z] = p;
  const q = (a: number, b: number, out: number): Point => (turned ? [x + way * out, y + b, z + a] : [x + a, y + b, z + way * out]);
  const [w, h] = [wide / 2, tall / 2];
  const flip = turned ? way < 0 : way > 0;
  const corners: [Point, Point, Point, Point] = flip ? [q(-w, -h, 0.05), q(w, -h, 0.05), q(w, h, 0.05), q(-w, h, 0.05)] : [q(w, -h, 0.05), q(-w, -h, 0.05), q(-w, h, 0.05), q(w, h, 0.05)];
  light.quad(corners, LIGHT, [0.8, 0.8, 1.1, 1.1]);
  const bar = (a: Point, b: Point, thick: number): void => frame.beam(a, b, thick, thick, CREAM, 0.03);
  for (const s of [-1, 1]) {
    bar(q(s * w, -h - 0.08, 0.1), q(s * w, h + 0.08, 0.1), 0.18);
    bar(q(-w - 0.12, s * h, 0.1), q(w + 0.12, s * h, 0.1), 0.18);
  }
  bar(q(0, -h, 0.09), q(0, h, 0.09), 0.09);
  bar(q(-w, 0, 0.09), q(w, 0, 0.09), 0.09);
}

/** A gable roof over a rectangle: its ridge runs along Z. */
export function gable(m: Mesher, wide: number, long: number, eaves: number, ridge: number, tone: Tone, over = 0.7): void {
  const [w, l] = [wide / 2 + over, long / 2 + over];
  const drop = ((ridge - eaves) * over) / (wide / 2);
  for (const s of [-1, 1]) {
    const [e, r]: [number, number] = [eaves - drop, ridge];
    const p: [Point, Point, Point, Point] = s > 0 ? [[w, e, l], [w, e, -l], [0, r, -l], [0, r, l]] : [[-w, e, -l], [-w, e, l], [0, r, l], [0, r, -l]];
    m.quad(p, tone, [0.82, 0.82, 1.1, 1.1]);
    const under: [Point, Point, Point, Point] = [[...p[1]], [...p[0]], [...p[3]], [...p[2]]];
    m.quad(under.map(([x, y, z]): Point => [x, y - 0.22, z]) as [Point, Point, Point, Point], tone, 0.45);
    for (const z of [-l, l]) {
      const [a, b] = [[s * w, e - 0.11, z], [0, r - 0.11, z]] as [Point, Point];
      m.beam(a, b, 0.3, 0.26, tone, 0.05);
    }
  }
  m.beam([0, ridge + 0.06, -l - 0.1], [0, ridge + 0.06, l + 0.1], 0.36, 0.3, tone, 0.08);
}

/** Houses of the fishermen, on piles. Their fronts look along +Z. */
export function huts(assets: Assets): readonly string[] {
  const names = ['pond_hut_a', 'pond_hut_b'];
  names.forEach((name, k) =>
    enlist(assets, name, (rng) => {
      const wood = new Mesher();
      const roof = new Mesher();
      const light = new Mesher();
      const [w, l, floor, eaves] = k ? [2.6, 2.3, 2.0, 5.0] : [3.2, 2.6, 1.6, 4.6];
      // Piles, platform and porch.
      for (const x of [-w - 0.6, 0, w + 0.6]) for (const z of [-l, 0.4, l + 1.8]) wood.tube([[x + rng.range(-0.15, 0.15), -4, z], [x, floor, z]], 0.27, 7, DARK[1] as Tone);
      for (let x = -w - 0.8; x <= w + 0.8; x += 0.62) wood.beam([x, floor + 0.1, -l - 0.3], [x, floor + 0.1, l + 2.2 + rng.range(-0.1, 0.15)], 0.56, 0.18, WOOD[rng.int(0, 3)] as Tone, 0.04, x);
      const walls = k ? tones('#7f9fae', '#6d8fa2') : tones('#b98a62', '#a87a55', '#c49870');
      logs(wood, [-w, l], [w, l], floor + 0.2, eaves, walls);
      logs(wood, [-w, -l], [w, -l], floor + 0.2, eaves, walls);
      logs(wood, [-w, -l], [-w, l], floor + 0.2, eaves, walls);
      logs(wood, [w, -l], [w, l], floor + 0.2, eaves, walls);
      // Gable ends.
      const ridge = eaves + w * 0.95;
      for (const z of [-l - 0.02, l + 0.02]) for (let y = eaves + 0.2; y < ridge - 0.3; y += 0.4) {
        const half = w * (1 - (y - eaves) / (ridge - eaves));
        wood.beam([-half, y, z], [half, y, z], 0.4, 0.3, walls[0] as Tone, 0.08, y);
      }
      gable(roof, w * 2, l * 2, eaves, ridge, k ? (tones('#c8705a')[0] as Tone) : (tones('#5f8f86')[0] as Tone));
      // Door, windows, and a lamp in the gable.
      wood.board(-0.55, 0.55, [floor + 0.2, floor + 0.2], [floor + 2.3, floor + 2.3], l + 0.36, 0.12, tones('#8f4f42')[0] as Tone, 0.05);
      pane(wood, light, [-w * 0.62, floor + 1.7, l + 0.22], 1.1, 1.0);
      pane(wood, light, [w * 0.62, floor + 1.7, l + 0.22], 1.1, 1.0);
      pane(wood, light, [-w - 0.22, floor + 1.7, 0], 1.2, 1.0, -1, true);
      pane(wood, light, [w + 0.22, floor + 1.7, 0], 1.2, 1.0, 1, true);
      pane(wood, light, [0, eaves + w * 0.36, l + 0.2], 0.7, 0.7);
      lantern(wood, light, 0, floor + 3.1, l + 0.9, 1.6);
      // Railing, a rod with its line in the water, a barrel.
      for (const s of [-1, 1]) {
        wood.beam([s * (w + 0.8), floor, l + 2.1], [s * (w + 0.8), floor + 1.1, l + 2.1], 0.2, 0.2, WOOD[0] as Tone);
        wood.beam([s * (w + 0.8), floor + 1.0, l + 0.2], [s * (w + 0.8), floor + 1.0, l + 2.2], 0.16, 0.16, WOOD[2] as Tone);
      }
      wood.tube([[w * 0.8, floor + 0.3, l + 1.6], [w * 0.9, floor + 2.4, l + 3.4], [w, floor + 3.2, l + 5.4]], (t) => 0.07 - 0.045 * t, 5, WOOD[2] as Tone);
      wood.tube([[w, floor + 3.2, l + 5.4], [w, 0, l + 5.6]], 0.018, 3, CREAM);
      wood.ball(w, 0.05, l + 5.6, [0.12, 0.2, 0.12], RED, 7, 5);
      wood.lathe([-w * 0.95, floor + 0.2, l + 1.3], [0, 1, 0], [[0, 0.42], [0.3, 0.52], [0.6, 0.55], [0.9, 0.52], [1.2, 0.42], [1.2, 0.02]], 12, (_t, i) => (i === 1 || i === 3 ? (DARK[0] as Tone) : (WOOD[1] as Tone)));
      return [[wood, 'wood'], [roof, 'roof'], [light, 'window']];
    }),
  );
  return names;
}

/** A boat with a lamp at its bow, drawn up beside a pier; and one that drifts with a net. */
export function dinghy(assets: Assets): string {
  enlist(assets, 'pond_dinghy', () => {
    const wood = new Mesher();
    const light = new Mesher();
    hull(wood, 7.4, 3.1, 1.2, tones('#d8a878', '#b9524a', '#c8655a'), { lift: 0.7 });
    for (const z of [-1.9, 0, 1.9]) wood.beam([-1.3, 0.42, z], [1.3, 0.42, z], 0.5, 0.12, WOOD[0] as Tone);
    for (const s of [-1, 1]) wood.tube([[s * 0.4, 0.62, -1.4], [s * 2.6, 0.9, 0.8]], 0.07, 5, WOOD[2] as Tone);
    wood.tube([[0, 0.7, -3.4], [0, 2.3, -3.9]], 0.06, 5, DARK[0] as Tone);
    lantern(wood, light, 0, 2.3, -3.9, 1.7);
    return [[wood, 'wood'], [light, 'window']];
  });
  return 'pond_dinghy';
}
