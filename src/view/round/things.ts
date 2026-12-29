import * as THREE from 'three';

import { Random } from '../../core/rng';
import { type Danger, instances, newInstance, placeDanger } from '../../round/dangers';
import type { Floor, Land } from '../../round/land';
import type { Draft, Hollow, Room, Round, Switch, Way } from '../../round/round';
import type { Assets } from '../assets';
import { GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { place } from '../place';
import type { MoonShadow } from '../surface';
import { roundWindow } from './houses';
import type { Season } from './pieces';
import { boulder, bough, cushion, join, mottled, part, skin, tone, turned, type Vec } from './shapes';

/**
 * What hurts, what lifts, what hides, and where secret hollows begin. Everything stands where the engine has it; a round can bring looks of
 * its own for its dangers.
 */

export interface DangerKit {
  assets: Assets;
  random: Random;
  season: Season;
}

/** One thing that hurts: origin in its middle, -Z along the way. `update` gets how it stands at this moment: `power` 0 quiet, up to 1 warning, 2 on. */
export interface DangerLook {
  root: THREE.Object3D;
  update?(power: number, turn: number, now: number, dt: number): void;
}
export type DangerMaker = (d: Danger, k: DangerKit) => DangerLook;

/** Something to hide in, with a look of its own; the origin is on the ground, -Z along the way. The usual ones are in `traps.ts`. */
export type CoverMaker = (room: Room, k: DangerKit) => THREE.Object3D;
/** Something that gives a signal: the origin is where the cone hits it. `update` gets the seconds since it was rung, or -1. */
export interface SwitchLook {
  root: THREE.Object3D;
  update?(since: number, now: number, dt: number): void;
}
export type SwitchMaker = (each: Switch, k: DangerKit) => SwitchLook;
/** The way into a hollow: origin on the ground in the middle of the entrance, it looks to +Z. */
export type DoorMaker = (hollow: Hollow, k: DangerKit) => THREE.Object3D;

/** What a round brings for itself. */
export interface OwnThings {
  dangers?: Readonly<Record<string, DangerMaker>>;
  covers?: Readonly<Record<string, CoverMaker>>;
  switches?: Readonly<Record<string, SwitchMaker>>;
  /** Entrance of the hollows; otherwise a hole between roots. */
  door?: DoorMaker;
}

/** Turns a rolling thing: `axis` across its way. */
function rolling(root: THREE.Object3D, d: Danger, radius: number): DangerLook {
  const outer = new THREE.Group();
  outer.add(root);
  const { s = 0, x = 0 } = d.run ?? { s: 1 };
  const n = Math.hypot(s, x) || 1;
  const axis = new THREE.Vector3(-(s / n), 0, -(x / n));
  return { root: outer, update: (_power, turn) => void root.quaternion.setFromAxisAngle(axis, turn / radius) };
}

/** A chestnut, half out of its prickly shell. */
const chestnut: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const brown = tone('#7a3c1c');
  const nut = turned([0, 0, 0], [[-r * 0.92, 0.02], [-r * 0.8, r * 0.5], [-r * 0.35, r * 0.93], [r * 0.15, r * 0.98], [r * 0.6, r * 0.74], [r * 0.88, r * 0.3], [r * 0.95, 0.02]], (i, _a, place3, out) => mottled(out, i > 4 ? tone('#d9b98a') : brown, place3, 0.14, 2), { sides: 18, wobble: 0.05 });
  const g = new THREE.Group();
  g.add(part(nut, 'skin'));
  if (d.drop > 0 || random.next() < 0.5) {
    const spikes: THREE.BufferGeometry[] = [];
    const green = tone('#9aa83c');
    const shell = turned([0, 0, 0], [[-r * 1.12, 0.02], [-r * 1.0, r * 0.62], [-r * 0.45, r * 1.06], [-r * 0.05, r * 1.1], [-r * 0.02, r * 1.0]], (_i, _a, place3, out) => mottled(out, green, place3, 0.2, 2), { sides: 16 });
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4;
      const up = -0.98 + (i / 40) * 0.98;
      const w = Math.sqrt(1 - up * up);
      const n: Vec = [Math.cos(a) * w, up, Math.sin(a) * w];
      spikes.push(bough([[n[0] * r, n[1] * r, n[2] * r], [n[0] * r * 1.2, n[1] * r * 1.2, n[2] * r * 1.2], [n[0] * r * 1.38, n[1] * r * 1.38, n[2] * r * 1.38]], (t) => 0.075 * r * (1 - t) + 0.004, (_t, _a, _p, out) => out.copy(green).multiplyScalar(1.15), { sides: 5, rows: 3, rough: 0 }));
    }
    g.add(part(join([shell, ...spikes]), 'cap', 'matt'));
  }
  return d.run ? rolling(g, d, r) : { root: g };
};

/** A window shutter that flies open in the wind. */
const shutter: DangerMaker = (d) => {
  const [deep, wide, high] = d.size;
  const root = new THREE.Group();
  const leaves: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(side * wide, 0, -deep + 0.1);
    const boards = [0, 1, 2].map((i) => {
      const x = -side * (0.2 + i * 0.36) * (wide / 1.2);
      return skin(2, 4, (row, k, out) => out.set(x + [-0.17, 0.17, 0.17, -0.17][k]! * (wide / 1.2), row === 0 ? high : -high, [0.06, 0.06, -0.06, -0.06][k]!), (_i, k, _p, out) => out.copy(tone('#3f7a4a')).multiplyScalar(k < 2 ? 1 : 0.75));
    });
    hinge.add(part(join(boards), 'wood'));
    root.add(hinge);
    leaves.push(hinge);
  }
  const window = roundWindow(Math.min(wide, high) * 0.92, { frame: '#6b4a2e' });
  window.position.z = -deep - 0.05;
  root.add(window);
  let open = 0;
  return {
    root,
    update: (power, _turn, now, dt) => {
      open += ((power === 2 ? 1 : power > 0 ? 0.1 + 0.06 * Math.sin(now * 40) : 0) - open) * (1 - Math.exp(-dt * (power === 2 ? 22 : 9)));
      leaves.forEach((leaf, i) => (leaf.rotation.y = (i ? -1 : 1) * (0.06 + open * 1.75)));
    },
  };
};

const log: DangerMaker = (d, { random, season }) => {
  // The longer side is its axis.
  const across = d.size[1] >= d.size[0];
  const r = d.size[2];
  const half = across ? d.size[1] : d.size[0];
  const end = (t: number): Vec => (across ? [t * half, 0, 0] : [0, 0, -t * half]);
  const seed = random.range(0, 30);
  const g = new THREE.Group();
  g.add(part(bough([end(-1), end(0), end(1)], () => r, (_t, _a, place3, out) => mottled(out, tone(season.bark), place3, 0.24, 1, seed), { sides: 14, rows: 12, seed }), 'bark', 'still'));
  const caps = [-1, 1].map((side) => turned([0, 0, 0], [[0, r * 0.96], [0.06, r * 0.5], [0.07, 0.01]], (i, _a, _p, out) => out.copy(tone(i === 1 ? '#c98f58' : '#ecc994')), { sides: 14 }).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(across ? new THREE.Euler(0, 0, -side * (Math.PI / 2)) : new THREE.Euler(-side * (Math.PI / 2), 0, 0)).setPosition(...end(side))));
  g.add(part(join(caps), 'wood'));
  return d.run ? rolling(g, d, r) : { root: g };
};

const stone: DangerMaker = (d, { random, season }) => {
  const r = d.size[0];
  const seed = random.range(0, 40);
  const [wall, cap] = boulder(r * 0.8, r * 0.8, r * 1.8, (_deep, place3, out) => mottled(out, tone(season.rock), place3, 0.2, 0.8, seed), (place3, out) => mottled(out, tone(season.rock), place3, 0.2, 0.8, seed), { square: 2, bulge: r * 0.22, rough: r * 0.14, edge: r * 0.5, seed });
  const g = new THREE.Group();
  const inner = part(join([wall, cap]), 'rock');
  inner.position.y = r * 0.9;
  g.add(inner);
  return d.run ? rolling(g, d, r) : { root: g };
};

export const DANGERS: Readonly<Record<string, DangerMaker>> = { chestnut, shutter, log, stone };

/** A bright shape in place of a look that nobody has made yet. */
const plain: DangerMaker = (d) => {
  const [a, b, c] = d.size;
  const g = d.shape === 'ball' ? new THREE.SphereGeometry(a, 16, 12) : new THREE.BoxGeometry(b * 2, c * 2, a * 2);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.6), 3));
  return { root: part(g, 'skin') };
};

// ------------------------------------------------------------------------------------- rising air

/** Colours of rising air: what whirls in it, and its glow. `leafy`: leaves instead of sparks. */
const AIR: Readonly<Record<string, { dots: readonly string[]; glow: string; leafy: boolean; power: number }>> = {
  warm: { dots: ['#ffb84a', '#f07a2a', '#ffd97a', '#d8482a'], glow: '#ffcf7a', leafy: true, power: 0.1 },
  steam: { dots: ['#ffffff', '#dfe9ff'], glow: '#cfe0ff', leafy: false, power: 0.16 },
  smoke: { dots: ['#ffe2b8', '#ffc98a'], glow: '#ffd9a8', leafy: false, power: 0.13 },
  snow: { dots: ['#ffffff', '#dff0ff'], glow: '#bfe0ff', leafy: false, power: 0.12 },
  aurora: { dots: ['#7dffcf', '#b59cff', '#8affe0'], glow: '#4affb8', leafy: false, power: 0.03 },
  music: { dots: ['#ffd24a', '#ff8ab0', '#8ad4ff'], glow: '#ffe29a', leafy: false, power: 0.12 },
};

/** A column of rising air that can be seen: things that whirl up in it, and threads of light. */
export function column(draft: Draft, look: string): THREE.Group {
  const { dots, glow, leafy, power } = AIR[look] ?? (AIR.warm as (typeof AIR)[string]);
  const tall = draft.high - draft.low;
  const count = Math.round(Math.min(160, 24 + draft.halfX * draft.halfS * tall * 0.03));
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 4);
  const color = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    new THREE.Color(dots[i % dots.length]).toArray(color, i * 3);
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.setAttribute('aTone', new THREE.InstancedBufferAttribute(color, 3));
  g.instanceCount = count;
  const uniforms = { ...shared(), uBox: { value: new THREE.Vector3(draft.halfX, tall, draft.halfS) }, uRise: { value: draft.lift }, uPower: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    defines: leafy ? { LEAFY: 1 } : {},
    uniforms,
    transparent: !leafy,
    depthWrite: leafy,
    side: THREE.DoubleSide,
    blending: leafy ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aTone;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      uniform vec3 uBox; uniform float uRise, uPower;
      varying vec2 vP; varying vec3 vC; varying float vA;
      void main() {
        vP = position.xy;
        float t = fract(aSeed.x + uTime * uRise * (0.55 + 0.5 * aSeed.w) / uBox.y);
        float a = aSeed.y * 6.2831853 + uTime * (0.7 + aSeed.z) + t * 5.0;
        float r = sqrt(aSeed.z) * (0.75 + 0.2 * sin(t * 9.0));
        vec3 p = vec3(cos(a) * r * uBox.x, t * uBox.y, sin(a) * r * uBox.z);
        vA = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.86, t) * uPower;
        vec4 w = modelMatrix * vec4(p, 1.0);
        float d = distance(w.xyz, cameraPosition);
        vA *= smoothstep(1.0, 3.5, d) * (1.0 - hazeAmount(cameraPosition, (w.xyz - cameraPosition) / d, d));
        #ifdef LEAFY
          float b = uTime * (2.0 + aSeed.x * 3.0) + aSeed.w * 9.0, e = uTime * (1.4 + aSeed.y * 2.0);
          vec3 u = vec3(cos(b), sin(b) * 0.4, sin(b)), v = normalize(vec3(-sin(b) * sin(e), cos(e), cos(b) * sin(e)));
          w.xyz += (u * position.x * 0.62 + v * position.y) * (0.2 + 0.16 * aSeed.w) * step(0.3, vA);
          vC = aTone * (uAmbientTop * 1.4 + uMoonColor * (0.35 + abs(dot(normalize(cross(u, v)), uMoonDir))));
          gl_Position = projectionMatrix * (viewMatrix * w);
        #else
          vC = aTone;
          vec4 m = viewMatrix * w;
          m.xy += vec2(position.x * 0.07, position.y * (0.24 + 0.4 * aSeed.w)) * (0.8 + aSeed.w);
          gl_Position = projectionMatrix * m;
        #endif
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vC; varying float vA;
      void main() {
        #ifdef LEAFY
          if (abs(vP.x) > (1.0 - vP.y * vP.y) * (0.72 - 0.25 * vP.y)) discard;
          gl_FragColor = vec4(vC * (0.85 - 0.3 * smoothstep(0.1, 0.02, abs(vP.x))), 1.0);
        #else
          float r = length(vP);
          gl_FragColor = vec4(vC * vA * 0.7 * pow(max(1.0 - r, 0.0), 1.5), 1.0);
        #endif
      }`,
  });
  const things = new THREE.Mesh(g, material);
  things.frustumCulled = false;
  things.renderOrder = 42;
  // Threads of light around the column, that rise.
  const wall = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
  const veil = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uBox: { value: new THREE.Vector3(draft.halfX, tall, draft.halfS) }, uGlow: { value: new THREE.Color(glow).multiplyScalar(power) }, uPower: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform vec3 uBox; varying vec2 vT; varying float vFar;
      void main() {
        vT = uv;
        vec4 w = modelMatrix * vec4(position.x * uBox.x * 0.92, (position.y + 0.5) * uBox.y, position.z * uBox.z * 0.92, 1.0);
        vFar = smoothstep(1.5, 6.0, distance(w.xyz, cameraPosition));
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vT; varying float vFar; uniform vec3 uGlow, uBox; uniform float uPower;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      void main() {
        float high = vT.y * uBox.y;
        float thread = texture2D(uNoise, vec2(vT.x * 3.0 + high * 0.012, high * 0.02 - uTime * 0.22)).g;
        float fine = texture2D(uNoise, vec2(vT.x * 9.0, high * 0.05 - uTime * 0.5)).r;
        float k = smoothstep(0.5, 0.8, thread * 0.65 + fine * 0.4) * smoothstep(0.0, 0.1, vT.y) * smoothstep(1.0, 0.7, vT.y);
        gl_FragColor = vec4(uGlow * k * vFar * uPower, 1.0);
      }`,
  });
  const threads = new THREE.Mesh(wall, veil);
  threads.frustumCulled = false;
  threads.renderOrder = 41;
  const root = new THREE.Group();
  root.add(things, threads);
  return root;
}

// ----------------------------------------------------------------------------------- hollow doors

let glimmer: THREE.ShaderMaterial | null = null;

/** The way into a hollow: a dark hole between roots, with warm light deep inside. */
function doorway(random: Random, season: Season): THREE.Group {
  const root = new THREE.Group();
  const bark = tone(season.bark);
  const arch: Vec[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (i / 10);
    arch.push([Math.cos(a) * 1.55, Math.max(-0.3, Math.sin(a) * 2.1 - 0.2), 0]);
  }
  const ring = bough(arch, (t) => 0.42 + 0.12 * Math.sin(t * 9), (_t, _a, p, out) => mottled(out, bark, p, 0.24, 1.2), { sides: 10, rows: 26, rough: 0.14, seed: 4 });
  const roots = [-1, 1].map((side) => bough([[side * 1.5, 0.9, 0], [side * 2.2, 0.35, 0.5], [side * 3.1, -0.2, 0.9]], (t) => 0.4 - 0.26 * t, (_t, _a, p, out) => mottled(out, bark, p, 0.24, 1.2), { sides: 8, rows: 10 }));
  root.add(part(join([ring, ...roots]), 'bark', 'still'));
  root.add(part(join([cushion(0.9, 0.35, random, tone(season.moss), { y: 1.98, thick: 0.18 }), cushion(0.5, 0.3, random, tone(season.moss), { y: 0.95, thick: 0.14, x: -1.75, z: 0.2 })]), 'moss'));
  glimmer ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform float uTime; uniform sampler2D uNoise;
      void main() {
        vec2 p = (vP - vec2(0.0, 0.75)) / vec2(1.45, 1.6);
        float r = length(p);
        float n = texture2D(uNoise, p * 0.3 + uTime * vec2(0.02, 0.05)).r;
        vec3 deep = mix(vec3(0.95, 0.5, 0.16), vec3(0.05, 0.02, 0.015), smoothstep(0.0, 0.85, r + (n - 0.5) * 0.3));
        gl_FragColor = vec4(deep * (1.0 + 0.15 * sin(uTime * 2.3)), 1.0);
      }`,
  });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.75, 24), glimmer);
  hole.scale.set(0.95, 1.05, 1);
  hole.position.set(0, 0.55, -0.12);
  root.add(hole);
  return root;
}

// ------------------------------------------------------------------------------------ everything

const VIEW = 170;

export class Things {
  readonly group = new THREE.Group();
  private readonly dangers: { d: Danger; looks: DangerLook[]; shade: THREE.Mesh | null }[] = [];
  private readonly drafts: { draft: Draft; root: THREE.Group; power: number }[] = [];
  private readonly doors: { hollow: Hollow; root: THREE.Object3D }[] = [];
  private readonly covers: { s: number; root: THREE.Object3D }[] = [];
  private readonly switches: { each: Switch; look: SwitchLook }[] = [];
  private readonly at = newInstance();
  private readonly land: Land;

  constructor(way: Way, assets: Assets, season: Season, { dangers = {}, covers = {}, switches = {}, door }: OwnThings, shadow: MoonShadow | null) {
    this.land = way.land;
    const kit = (name: string): DangerKit => ({ assets, random: new Random(name), season });
    const { path } = way.land;
    for (const d of way.dangers) {
      const make = dangers[d.look] ?? DANGERS[d.look] ?? plain;
      if (make === plain) console.warn(`No look for the danger ${d.look} (${d.zone})`);
      const looks = Array.from({ length: instances(d) }, (_, i) => make(d, kit(`${d.look}${d.id}${i}`)));
      for (const { root } of looks) {
        shadow?.add(root);
        this.group.add(root);
      }
      // Whatever falls announces itself by its shadow.
      let shade: THREE.Mesh | null = null;
      if (d.drop > 0) {
        shade = blot(d.size[0] * 1.5);
        this.group.add(shade);
      }
      this.dangers.push({ d, looks, shade });
    }
    for (const draft of way.drafts) {
      const root = column(draft, draft.look);
      place(root, path, draft.s, draft.x, draft.low);
      this.group.add(root);
      this.drafts.push({ draft, root, power: 1 });
    }
    for (const hollow of way.hollows) {
      const root = door ? door(hollow, kit(`door${hollow.id}`)) : doorway(new Random(`door${hollow.id}`), season);
      if (door) shadow?.add(root);
      place(root, path, hollow.s, hollow.x, hollow.y);
      // It looks towards the way.
      root.rotateY(hollow.x < 0 ? 0.75 : -0.75);
      this.group.add(root);
      this.doors.push({ hollow, root });
    }
    for (const room of way.covers) {
      const make = covers[room.look];
      if (!make) continue;
      const root = make(room, kit(`cover${room.id}`));
      place(root, path, room.s, room.x, room.low + 0.6);
      shadow?.add(root);
      this.group.add(root);
      this.covers.push({ s: room.s, root });
    }
    for (const each of way.switches) {
      const make = switches[each.look];
      if (!make) continue;
      const look = make(each, kit(`switch${each.id}`));
      place(look.root, path, each.s, each.x, each.y);
      shadow?.add(look.root);
      this.group.add(look.root);
      this.switches.push({ each, look });
    }
  }

  update(dt: number, round: Round): void {
    const { land, at } = this;
    const { s } = round.body;
    const now = round.clock;
    for (const { d, looks, shade } of this.dangers) {
      const near = Math.abs(d.s - s) < VIEW + Math.abs(d.run?.s ?? 0);
      if (shade) shade.visible = false;
      looks.forEach(({ root, update }, i) => {
        root.visible = near && placeDanger(d, i, now, land, at);
        if (!root.visible) return;
        place(root, land.path, at.s, at.x, at.y);
        if (d.shape === 'bar') root.rotateY(-at.turn);
        if (d.run?.grow !== undefined) root.scale.setScalar(at.scale);
        update?.(at.power, at.turn, now, dt);
        if (shade) {
          const floor = land.floor(at.s, at.x, at.y, now, 0, 0, under)?.y ?? land.hole(at.s, at.x)?.y ?? land.ground(at.s);
          const high = at.y - floor;
          // Before it falls it trembles, and there is a shadow where it will come down.
          if (d.began < 0 && d.s - s < 26 && d.s > s - 4) root.position.y += Math.sin(now * 30) * 0.05;
          shade.visible = high > d.size[2] * 1.2;
          place(shade, land.path, at.s, at.x, floor + 0.07);
          shade.scale.setScalar(1.25 - 0.45 * Math.min(1, high / Math.max(1, d.drop)));
        }
      });
    }
    for (const each of this.drafts) {
      const { draft, root } = each;
      root.visible = Math.abs(draft.s - s) < VIEW * 1.3;
      if (!root.visible) continue;
      // Where it comes and goes one sees it swell.
      const on = !draft.cycle || ((((now / draft.cycle.period + (draft.cycle.phase ?? 0)) % 1) + 1) % 1) * draft.cycle.period < draft.cycle.on;
      each.power += ((draft.woken < 0 ? 0 : on ? 1 : 0.12) - each.power) * (1 - Math.exp(-dt * 5));
      for (const child of root.children) ((child as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms.uPower as THREE.IUniform).value = each.power;
    }
    for (const { hollow, root } of this.doors) root.visible = hollow.alive && Math.abs(hollow.s - s) < VIEW;
    for (const { s: where, root } of this.covers) root.visible = Math.abs(where - s) < VIEW;
    for (const { each, look } of this.switches) {
      look.root.visible = Math.abs(each.s - s) < VIEW;
      if (look.root.visible) look.update?.(each.rung < 0 ? -1 : now - each.rung, now, dt);
    }
  }
}

const under: Floor = { y: 0, solid: null };
let shadeMaterial: THREE.ShaderMaterial | null = null;

/** A soft dark spot on the ground. */
export function blot(radius: number): THREE.Mesh {
  shadeMaterial ??= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; void main() { gl_FragColor = vec4(0.05, 0.03, 0.08, 0.62 * smoothstep(1.0, 0.45, length(vP))); }`,
  });
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, shadeMaterial);
  mesh.renderOrder = 5;
  return mesh;
}
