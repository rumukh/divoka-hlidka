import * as THREE from 'three';

import type { Entity, Hole } from '../game/types';
import type { Frame } from '../core/path';
import { gearMaterial } from './gear';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { surface } from './surface';

/** What walls, rings and rotors have in common: openings, materials that can burst, and light at the edges. */

// ------------------------------------------------------------------------------ openings

/** The part of the picture a wall covers, in its own coordinates; `w` and `h` are the corridor. */
export interface Area {
  left: number;
  right: number;
  bottom: number;
  top: number;
  w: number;
  h: number;
}

export interface Reach {
  /** How far a wall goes on beyond the corridor. */
  side: number;
  up: number;
  down: number;
}

export function areaOf(e: Entity, f: Frame, reach: Reach): Area {
  // A wall that moves must cover the corridor at every moment.
  const mx = Math.abs(e.move?.x ?? 0) + Math.abs(e.baseX);
  const my = Math.abs(e.move?.y ?? 0) + Math.abs(e.baseY);
  return { left: -f.width - reach.side - mx, right: f.width + reach.side + mx, bottom: -f.height - reach.down - my, top: f.height + reach.up + my, w: f.width + mx, h: f.height + my };
}

const CORNER = 0.35;

/** Distance from the edge of an opening: positive on the wall, negative inside. The same shape that hits. */
export function gapOf(hole: Hole, x: number, y: number): number {
  const dx = Math.abs(x - hole.x);
  const dy = Math.abs(y - hole.y);
  if (hole.round) return (Math.hypot(dx / hole.w, dy / hole.h) - 1) * Math.min(hole.w, hole.h);
  const qx = dx - hole.w + CORNER;
  const qy = dy - hole.h + CORNER;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - CORNER;
}

export function gapOfAll(holes: readonly Hole[], x: number, y: number): number {
  let best = 1e3;
  for (const hole of holes) best = Math.min(best, gapOf(hole, x, y));
  return best;
}

/** Points around an opening that has grown by `grow` (negative = shrunk), counter-clockwise from the right. */
export function outline(hole: Hole, grow: number, count: number): [number, number][] {
  const w = Math.max(0.001, hole.w + grow);
  const h = Math.max(0.001, hole.h + grow);
  if (hole.round) {
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      return [hole.x + Math.cos(a) * w, hole.y + Math.sin(a) * h];
    });
  }
  const r = Math.min(Math.max(0.02, CORNER + grow), w, h);
  const straight = [2 * (h - r), 2 * (w - r)];
  const out: [number, number][] = [];
  const quarter = Math.max(2, Math.round(count / 12));
  const flat = Math.round(count / 4) - quarter;
  // Right side, top, left side, bottom; each side followed by its corner.
  for (let k = 0; k < 4; k++) {
    const cos = [1, 0, -1, 0][k] as number;
    const sin = [0, 1, 0, -1][k] as number;
    const long = straight[k % 2] as number;
    const deep = k % 2 ? h : w;
    for (let i = 0; i < flat; i++) {
      const t = i / flat - 0.5;
      out.push([hole.x + cos * deep - sin * long * t, hole.y + sin * deep + cos * long * t]);
    }
    const mx = cos * (k % 2 ? 0 : w - r) - sin * (w - r);
    const my = sin * (k % 2 ? h - r : 0) + cos * (h - r);
    for (let i = 0; i < quarter; i++) {
      const a = (k + i / quarter) * (Math.PI / 2);
      out.push([hole.x + mx + Math.cos(a) * r, hole.y + my + Math.sin(a) * r]);
    }
  }
  return out;
}

/** An upright strip of a wall between openings; its ends follow them. */
export interface Strip {
  x0: number;
  x1: number;
  low: [number, number];
  high: [number, number];
  /** It ends at an opening (not at the edge of the wall). */
  cutLow: boolean;
  cutHigh: boolean;
}

/** Cuts a wall into upright strips about `wide` units wide that leave the openings free. */
export function strips(area: Area, holes: readonly Hole[], wide: number, random: () => number, wild = 0.16): Strip[] {
  const edges = [area.left, area.right];
  for (const hole of holes) for (const x of [hole.x - hole.w, hole.x + hole.w]) if (x > area.left + 0.1 && x < area.right - 0.1) edges.push(x);
  edges.sort((p, q) => p - q);
  const out: Strip[] = [];
  const cover = (hole: Hole, x: number): number => (hole.round ? hole.h * Math.sqrt(Math.max(0, 1 - ((x - hole.x) / hole.w) ** 2)) : hole.h);
  for (let i = 0; i + 1 < edges.length; i++) {
    const from = edges[i] as number;
    const to = edges[i + 1] as number;
    if (to - from < 0.02) continue;
    const count = Math.max(1, Math.round((to - from) / wide));
    let x0 = from;
    for (let k = 1; k <= count; k++) {
      const x1 = k === count ? to : from + ((to - from) * (k + (random() - 0.5) * wild * 2)) / count;
      const middle = (x0 + x1) / 2;
      const free = holes.filter((hole) => Math.abs(middle - hole.x) < hole.w).sort((p, q) => p.y - q.y);
      let low: [number, number] = [area.bottom, area.bottom];
      let cutLow = false;
      for (const hole of free) {
        const high: [number, number] = [hole.y - cover(hole, x0), hole.y - cover(hole, x1)];
        if (high[0] + high[1] > low[0] + low[1] + 0.2) out.push({ x0, x1, low, high, cutLow, cutHigh: true });
        const next: [number, number] = [hole.y + cover(hole, x0), hole.y + cover(hole, x1)];
        if (next[0] + next[1] > low[0] + low[1]) low = next;
        cutLow = true;
      }
      if (low[0] + low[1] < area.top * 2 - 0.2) out.push({ x0, x1, low, high: [area.top, area.top], cutLow, cutHigh: false });
      x0 = x1;
    }
  }
  return out;
}

/** The same lying down: free stretches of a horizontal line at height `y` between openings that are `more` larger. */
export function stretches(area: Area, holes: readonly Hole[], y: number, more = 0): [number, number][] {
  const blocks = holes
    .filter((hole) => Math.abs(y - hole.y) < hole.h + more)
    .map((hole): [number, number] => {
      const w = hole.round ? hole.w * Math.sqrt(Math.max(0, 1 - (Math.max(0, Math.abs(y - hole.y) - more) / hole.h) ** 2)) + more : hole.w + more;
      return [hole.x - w, hole.x + w];
    })
    .sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  let from = area.left;
  for (const [a, b] of blocks) {
    if (a > from + 0.3) out.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < area.right - 0.3) out.push([from, area.right]);
  return out;
}

/** A place in the corridor with much wall around it: here a wall that can burst shows its cracks. */
export function weakSpot(area: Area, holes: readonly Hole[]): { x: number; y: number; room: number } {
  let best = { x: 0, y: 0, room: 1 };
  let most = -Infinity;
  for (let i = -6; i <= 6; i++) {
    for (let j = -3; j <= 3; j++) {
      const x = (i / 6) * (area.w - 2.4);
      const y = (j / 3) * (area.h - 2.2);
      const room = Math.min(4, gapOfAll(holes, x, y));
      const worth = room - Math.hypot(x, y) * 0.2;
      if (worth > most) {
        most = worth;
        best = { x, y, room };
      }
    }
  }
  return best;
}

// ------------------------------------------------------------------------------- bursting

/** `uBurst`: where it was hit (x, y), the seconds since then (below 0: whole), and how hard. */
const GLSL_BURST = /* glsl */ `
attribute vec4 aPiece;
uniform vec4 uBurst;
vec3 turned(vec3 v, vec3 axis, float a) { return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - cos(a)); }
void burst(inout vec3 p, inout vec3 n) {
  if (uBurst.z <= 0.0) return;
  vec2 off = aPiece.xy - uBurst.xy;
  float far = length(off), r = aPiece.w;
  float hit = exp(-far * far * 0.011) * uBurst.w;
  float t = max(uBurst.z - far * 0.014, 0.0);
  vec3 axis = normalize(vec3(fract(r * 7.31) - 0.5, fract(r * 13.7) - 0.5, fract(r * 3.17) - 0.4));
  float a = t * (3.0 + 13.0 * fract(r * 5.3)) * (0.25 + hit);
  float drag = (1.0 - exp(-1.5 * t)) / 1.5;
  vec3 v = vec3(off / (far + 0.7) * (6.0 + 10.0 * fract(r * 9.1)), -(5.0 + 24.0 * r)) * hit;
  p = aPiece.xyz + turned(p - aPiece.xyz, axis, a) * (1.0 - smoothstep(0.55, 1.35, t)) + v * drag;
  p.y -= 8.0 * t * t * (0.4 + hit);
  n = turned(n, axis, a);
}
`;

/** Cloth on a line: the V coordinate counts how far it hangs below, and the U coordinate shifts its waves. */
const GLSL_WAVE = /* glsl */ `
uniform float uFlap;
void flutter(inout vec3 p, inout vec3 n, vec2 at) {
  float deep = max(-at.y, 0.0), k = 0.11 * deep * uFlap;
  float q = p.x * 0.85 + at.x * 5.0;
  float w1 = q + uTime * 2.3 - deep * 0.5, w2 = q * 2.3 - uTime * 3.7 + deep * 1.1;
  p.z += (sin(w1) + 0.45 * sin(w2)) * k + sin(uTime * 0.9 + at.x * 3.0) * deep * 0.09 * uFlap;
  n = normalize(n + vec3(-(cos(w1) * 0.85 + cos(w2) * 0.88) * k, 0.0, 0.0) * sign(n.z));
}
`;

/** Openings of one wall that its shader knows. */
export const HOLES = 6;

/** Distance to the nearest opening. `uHoles`: middle and half sizes; the third number below 0 = a rectangle. */
export const GLSL_HOLES = /* glsl */ `
uniform vec4 uHoles[${HOLES}];
float gapAt(vec2 p) {
  float gap = 99.0;
  for (int i = 0; i < ${HOLES}; i++) {
    vec4 h = uHoles[i];
    if (h.w <= 0.0) continue;
    vec2 d = abs(p - h.xy), s = vec2(abs(h.z), h.w), k = d - s + ${CORNER};
    gap = min(gap, h.z > 0.0 ? (length(d / s) - 1.0) * min(s.x, s.y) : length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - ${CORNER});
  }
  return gap;
}
`;

export function setHoles(uniform: THREE.IUniform<THREE.Vector4[]>, holes: readonly Hole[]): void {
  uniform.value.forEach((v, i) => {
    const hole = holes[i];
    if (hole) v.set(hole.x, hole.y, hole.round ? hole.w : -hole.w, hole.h);
    else v.set(0, 0, 0, 0);
  });
}

export const holeUniform = (): THREE.IUniform<THREE.Vector4[]> => ({ value: Array.from({ length: HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) });

const loosened = new Map<THREE.ShaderMaterial, Map<string, THREE.ShaderMaterial>>();
const HEAD = /vec4 p = vec4\(position, 1\.0\);\s*vec3 n = normal;/;
/** Where the shaders of the game have added up all light. */
const LIT = /vec3 lit = (lightSurface\(color, vW, N, ao, f\) \+ glowing|gearLight\(color, vW, N, f\));/;

/**
 * A material of the game for walls: its parts can fly away (attribute `aPiece`), the light of the openings
 * falls on it, and, with `wave`, it flutters in the wind.
 */
export function loose(base: THREE.ShaderMaterial, wave = false): THREE.ShaderMaterial {
  const key = wave ? 'wave' : '';
  let variants = loosened.get(base);
  if (!variants) loosened.set(base, (variants = new Map()));
  const found = variants.get(key);
  if (found) return found;
  const head = `${/uniform float uTime/.test(base.vertexShader) || !wave ? '' : 'uniform float uTime;\n'}${wave ? GLSL_WAVE : ''}${GLSL_BURST}\nvarying vec3 vPlace;\nvoid main() {`;
  const material = new THREE.ShaderMaterial({
    name: base.name,
    defines: { ...base.defines },
    uniforms: { ...base.uniforms, uBurst: { value: new THREE.Vector4(0, 0, -1, 1) }, uFlap: { value: 1 }, uHoles: holeUniform(), uGlow: { value: new THREE.Color() } },
    vertexShader: base.vertexShader
      .replace(HEAD, `vec4 p = vec4(position, 1.0);\n vec3 n = normal;\n vPlace = position;\n ${wave ? 'flutter(p.xyz, n, uv);' : ''}\n burst(p.xyz, n);`)
      .replace(/void main\(\) \{/, head),
    fragmentShader: base.fragmentShader
      .replace(/void main\(\) \{/, `varying vec3 vPlace;\nuniform vec3 uGlow;\n${GLSL_HOLES}\nvoid main() {`)
      .replace(LIT, (line) => `${line}
        // The light of the openings: strong at their edge, a glimmer far away.
        float gapHere = max(gapAt(vPlace.xy), 0.0);
        lit += (color + 0.02) * uGlow * (1.5 * exp(-gapHere * 1.05) + 0.42 * exp(-gapHere * 0.26) + 0.1) * (0.92 + 0.08 * sin(uTime * 2.4));`),
    side: THREE.DoubleSide,
  });
  variants.set(key, material);
  return material;
}

/** A small painted surface that is seen a little better in the dark than those of the landscape. */
function painted(name: string, fill: number, glow = 0, rim = -1): THREE.ShaderMaterial {
  const material = gearMaterial(name, `hazard${rim < 0 ? '' : rim}`);
  (material.uniforms.uFill as THREE.IUniform<number>).value = fill;
  if (glow > 0) (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = glow;
  if (rim >= 0) (material.uniforms.uFinishB as THREE.IUniform<THREE.Vector3>).value.y = rim;
  return material;
}

function lively(name: string, glow: number): THREE.ShaderMaterial {
  const material = surface(name, 'hazard');
  (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = glow;
  (material.uniforms.uFinishB as THREE.IUniform<THREE.Vector3>).value.y = 0.9;
  return material;
}

/** Materials of walls and other obstacles. The rock has the same veins as the walls of the cave. */
export const STUFF = {
  rock: (cave: boolean): THREE.ShaderMaterial => {
    const material = surface('rock', cave ? 'cave' : 'cave-plain');
    if (!cave) (material.uniforms.uVein as THREE.IUniform<THREE.Color>).value.set('#000000');
    return material;
  },
  /** Single stones in the way: paler, without veins, and with a little light of their own. */
  boulder: (): THREE.ShaderMaterial => {
    const material = surface('rock', 'boulder');
    (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = 0.24;
    return material;
  },
  wood: (): THREE.ShaderMaterial => surface('wood'),
  /** Wood and bark of things that move: with a little light of their own. */
  timber: (): THREE.ShaderMaterial => lively('wood', 0.3),
  bough: (): THREE.ShaderMaterial => lively('bark', 0.3),
  plaster: (): THREE.ShaderMaterial => surface('plaster'),
  stone: (): THREE.ShaderMaterial => surface('stone'),
  roof: (): THREE.ShaderMaterial => surface('roof'),
  window: (): THREE.ShaderMaterial => surface('window'),
  glow: (): THREE.ShaderMaterial => surface('glow'),
  crystal: (): THREE.ShaderMaterial => {
    // Less light of its own than small crystals have: a whole wall of them would dazzle.
    const material = surface('crystal', 'hazard');
    (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = 0.4;
    return material;
  },
  cloth: (): THREE.ShaderMaterial => painted('cloth', 1.7),
  /** Cloth of balloons and tents: without light at its edges. */
  canvas: (): THREE.ShaderMaterial => painted('cloth', 1.9, 0, 0.1),
  leaf: (): THREE.ShaderMaterial => painted('leaf', 1.7),
  metal: (): THREE.ShaderMaterial => painted('metal', 2.6),
  gold: (): THREE.ShaderMaterial => painted('gold', 2.8, 0.09),
  skin: (): THREE.ShaderMaterial => painted('skin', 2.2),
} as const;

// ---------------------------------------------------------------------- light at the edges

let edge: THREE.ShaderMaterial | null = null;

/** Soft light around openings; it fades when the hero is close, so that it never dazzles. */
export function edgeMaterial(): THREE.ShaderMaterial {
  edge ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aEdge; attribute vec3 color; varying float vD; varying vec3 vC, vW;
      void main() { vD = aEdge; vC = color; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying float vD; varying vec3 vC, vW;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      void main() {
        // From the edge inwards; what falls on the wall is part of its own material.
        vec3 ray = vW - cameraPosition;
        float d = length(ray), wide = 1.0 + d * 0.022;
        float line = exp(-abs(vD) * 7.0 / wide) * smoothstep(0.55, 0.2, vD / wide);
        float soft = vD > 0.0 ? 0.0 : exp(vD * 1.15);
        float veil = vD < 0.0 ? smoothstep(10.0, 70.0, d) * 0.16 : 0.0;
        float wisp = 0.75 + 0.5 * texture2D(uNoise, vW.xy * 0.05 + vec2(vW.z * 0.05 + uTime * 0.03, uTime * 0.05)).g;
        float near = smoothstep(2.0, 16.0, d) * (0.85 + 0.15 * sin(uTime * 2.4 + d * 0.05));
        float haze = 1.0 - 0.6 * hazeAmount(cameraPosition, ray / d, d);
        gl_FragColor = vec4(vC * (line * 0.55 + soft * 0.3 + veil) * wisp * near * haze, 1.0);
      }`,
  });
  return edge;
}

/** The glowing rims of all openings of a wall. */
export function rims(holes: readonly Hole[], color: THREE.ColorRepresentation, front: number): THREE.Mesh {
  const tone = new THREE.Color(color);
  const position: number[] = [];
  const far: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  const count = 48;
  for (const hole of holes) {
    const deep = Math.min(hole.w, hole.h) - 0.02;
    const rows = [0.7, 0.3, 0.1, 0, -0.12, -0.4, -Math.min(1.1, deep * 0.55), -deep];
    const first = position.length / 3;
    let around = 0;
    for (const grow of rows) {
      const line = outline(hole, grow, count);
      around = line.length;
      for (const [x, y] of line) {
        position.push(x, y, front);
        far.push(grow);
        shade.push(tone.r, tone.g, tone.b);
      }
    }
    for (let j = 0; j + 1 < rows.length; j++) {
      for (let i = 0; i < around; i++) {
        const p = first + j * around + i;
        const q = first + j * around + ((i + 1) % around);
        index.push(p, q, p + around, q, q + around, p + around);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(far, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, edgeMaterial());
  mesh.renderOrder = 21;
  mesh.userData.own = true;
  return mesh;
}

let crack: THREE.ShaderMaterial | null = null;

/** Glowing cracks that say: a dash bursts this. */
function crackMaterial(): THREE.ShaderMaterial {
  crack ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed; varying vec2 vP; varying vec3 vS, vW;
      void main() { vP = uv; vS = aSeed; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vS, vW; uniform float uTime; uniform sampler2D uNoise;
      ${GLSL_NOISE}
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x);
        float bent = (texture2D(uNoise, vP * 0.17 + vS.x).r - 0.5) * 1.5 + (texture2D(uNoise, vP * 0.6 + vS.x).g - 0.5) * 0.5;
        // Long cracks from the middle, and short ones between them.
        float k = 7.0;
        float q = (a + bent) / 6.2831853 * k;
        float id = floor(q + 0.5);
        float ray = abs(q - id) / k * 6.2831853 * r;
        float reach = 0.55 + 0.45 * hash11(id + vS.x * 91.0);
        float line = smoothstep(0.035, 0.006, ray) * smoothstep(reach, reach * 0.55, r);
        float ring = r * 3.1 + bent * 1.6 + hash11(id * 3.0 + vS.x) * 0.7;
        line += smoothstep(0.055, 0.01, abs(fract(ring) - 0.5) / 3.1) * step(hash12(vec2(floor(ring), id)), 0.55) * smoothstep(0.95, 0.4, r) * 0.7;
        float d = distance(vW, cameraPosition);
        float beat = 0.6 + 0.4 * sin(uTime * 3.4 - r * 3.0);
        float glow = exp(-r * r * 3.6) * 0.16;
        vec3 c = mix(vec3(1.0, 0.86, 0.5), vec3(1.0, 0.55, 0.2), r) * (line * 1.5 + glow) * beat;
        gl_FragColor = vec4(c * smoothstep(2.0, 9.0, d) * exp(-d * 0.006), 1.0);
      }`,
  });
  return crack;
}

export function cracks(x: number, y: number, size: number, front: number, seed: number): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1].flatMap((v, i) => (i % 2 ? [y + v * size, front] : [x + v * size])), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => [seed, 0, 0]).flat(), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(g, crackMaterial());
  mesh.renderOrder = 22;
  return mesh;
}
