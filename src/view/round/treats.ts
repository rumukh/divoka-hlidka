import * as THREE from 'three';

import type { Land } from '../../round/land';
import type { Item, Round } from '../../round/round';
import type { RoundEvent } from '../../round/types';
import type { Assets } from '../assets';
import type { Sparks } from '../effects';
import { G, GLSL_ATMOSPHERE, GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import { GLSL_CLEARING, type MoonShadow, surface } from '../surface';
import { Bits, clamp, damp, hump, LEAVES, lerp, type Season, smoothstep, Workshop } from './answers-board';

/**
 * Everything that she collects: nuts, lost letters, rare stamps, heaps of cones; and the cones that she throws. All of it has to be seen from
 * far away, by day as well as by night, on leaves as well as on snow.
 *
 * Each picture: `begin`, then `add` for all that is there, then `end`. `take` when she has it. `show` and `handle` do the same for a round.
 */

export type TreatKind = 'nut' | 'letter' | 'gold' | 'stamp' | 'cones' | 'cone';

export interface TreatOptions {
  /** The way it faces, as a turn around the upright axis. */
  turn?: number;
  /** Hangs somewhere until it is hit. What holds it is decided when it is seen for the first time. */
  stuck?: boolean;
  hold?: Hold;
  /** On its way to her. */
  pulled?: boolean;
  /** A heap of cones that she has just taken. */
  empty?: boolean;
}

/** A twig that comes from above and behind, a pin in a wall, or a young tree whose foot is `high` units below. */
export type Hold = { by: 'twig'; turn: number; size: number } | { by: 'wall'; turn: number; gap: number } | { by: 'tree'; turn: number; high: number };

/** Farther away than this nothing is drawn. */
const VIEW = 130;
const NUTS = 260;
const GLOWS = 360;
/** A heap is full again after so many seconds. */
const REFILL = 9;

const at = new THREE.Vector3();
const from = new THREE.Vector3();

// ------------------------------------------------------------------------------------------ light

/** 0: a soft wreath around something, 1: the same with rays, 2: a beam above it, 3: a thin ring. */
export type GlowKind = 0 | 1 | 2 | 3;

/** Light that is seen in the sun as well: it is laid over the picture like thin paint. All of it is one call. */
export class Glows {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly spot = lane();
  private readonly tone = lane();
  private readonly look = lane();
  private readonly color = new THREE.Color();
  private count = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSpot', this.spot);
    g.setAttribute('aTone', this.tone);
    g.setAttribute('aLook', this.look);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aSpot, aTone, aLook;
          varying vec2 vP, vLook; varying vec4 vC;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          void main() {
            vP = position.xy; vC = aTone; vLook = aLook.xy;
            vec3 ray = aSpot.xyz - cameraPosition;
            float d = length(ray);
            vC.a *= 1.0 - 0.5 * hazeAmount(cameraPosition, ray / d, d);
            if (aLook.x > 1.5 && aLook.x < 2.5) {
              // Upright, and never thinner than a few pixels.
              vec3 side = normalize(cross(ray, vec3(0.0, 1.0, 0.0)));
              vec3 w = aSpot.xyz + side * position.x * max(aLook.z, d * 0.014) + vec3(0.0, (position.y * 0.5 + 0.5) * aSpot.w, 0.0);
              vC.a *= smoothstep(5.0, 13.0, d);
              gl_Position = projectionMatrix * (viewMatrix * vec4(w, 1.0));
              return;
            }
            vec4 m = viewMatrix * vec4(aSpot.xyz, 1.0);
            vC.a *= smoothstep(1.5, 5.0, d);
            m.xy += position.xy * max(aSpot.w, d * 0.012 * min(aSpot.w, 2.0));
            gl_Position = projectionMatrix * m;
            // Tested as if it were a little nearer: otherwise the ground would cut it off.
            vec4 near = projectionMatrix * vec4(m.xy, min(m.z + 1.3, -0.2), 1.0);
            gl_Position.z = near.z / near.w * gl_Position.w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP, vLook; varying vec4 vC;
          uniform float uTime; uniform sampler2D uNoise;
          void main() {
            float a, white;
            if (vLook.x > 2.5) {
              float r = length(vP);
              a = smoothstep(0.14, 0.0, abs(r - 0.84));
              white = 0.5 * a;
            } else if (vLook.x > 1.5) {
              float up = vP.y * 0.5 + 0.5, x = abs(vP.x);
              float streaks = texture2D(uNoise, vec2(vP.x * 0.16 + vLook.y, uTime * 0.021 + vLook.y)).r;
              float dust = smoothstep(0.62, 0.8, texture2D(uNoise, vec2(vP.x * 0.3 + vLook.y, up * 1.6 - uTime * 0.07)).g);
              a = exp(-x * x * 4.5) * smoothstep(1.0, 0.7, x) * pow(max(1.0 - up, 0.0), 1.25) * (0.55 + 0.9 * streaks + 0.5 * dust);
              white = exp(-x * x * 22.0) * 0.7;
            } else {
              float r = length(vP);
              a = smoothstep(0.24, 0.5, r) * pow(max(1.0 - r, 0.0), 1.5) * 2.1;
              if (vLook.x > 0.5 && r > 0.05) {
                float turn = atan(vP.y, vP.x);
                a *= 0.5 + 0.6 * pow(max(0.5 + 0.5 * sin(turn * 9.0 + uTime * 0.7 + vLook.y), 0.0), 3.0) + 0.5 * pow(max(0.5 + 0.5 * sin(turn * 14.0 - uTime * 0.5), 0.0), 3.0);
              }
              white = 0.35 * smoothstep(0.7, 0.3, r);
            }
            gl_FragColor = vec4(mix(vC.rgb, vec3(1.5, 1.4, 1.15), white), min(a * vC.a, 1.0));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 24;
  }

  begin(): void {
    this.count = 0;
  }

  add(kind: GlowKind, p: THREE.Vector3, size: number, color: string, power: number, seed = 0, wide = 0): void {
    if (this.count >= GLOWS || power <= 0.004) return;
    const i = this.count++;
    this.color.set(color).multiplyScalar(1.45);
    this.spot.setXYZW(i, p.x, p.y, p.z, size);
    this.tone.setXYZW(i, this.color.r, this.color.g, this.color.b, power);
    this.look.setXYZW(i, kind, seed, wide, 0);
  }

  end(): void {
    const { mesh, count } = this;
    mesh.geometry.instanceCount = count;
    mesh.visible = count > 0;
    for (const each of [this.spot, this.tone, this.look]) sent(each, count);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const lane = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;

/** Only what is in use goes to the graphics card. */
function sent(attribute: THREE.InstancedBufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, Math.max(1, count) * attribute.itemSize);
  attribute.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------- nuts

const SHELLS = ['mail_nut_a', 'mail_nut_b', 'mail_nut_c'] as const;

/** Never darker than a cloudy day, with a warm rim and a glint that wanders over them. */
const nutShell = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    name: 'nut',
    uniforms: shared(),
    vertexShader: /* glsl */ `
      attribute vec3 color; varying vec3 vW, vN, vC; varying float vShine; uniform float uTime;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(position, 1.0);
        vW = w.xyz; vN = mat3(m) * normal; vC = color;
        vShine = position.y * 1.6 + position.x * 0.7 + 1.4 - fract(uTime * 0.36 + dot(m[3].xyz, vec3(0.031, 0.0, 0.047))) * 6.0;
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vC; varying float vShine;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_CLEARING}
      void main() {
        clearing(vW);
        vec3 N = normalize(vN + vec3(0.0, 1e-5, 0.0)), V = normalize(cameraPosition - vW);
        if (!gl_FrontFacing) N = -N;
        float f = clamp(dot(N, V), 0.0, 1.0);
        vec3 light = uMoonColor * (0.3 + 0.9 * max(dot(N, uMoonDir), 0.0)) + ambientLight(N) * 1.5 + lampLight(vW, N);
        float power = max(dot(light, vec3(0.333)), 1e-3);
        vec3 c = vC * light * (max(power, 0.85) / power);
        c += vec3(1.0, 0.88, 0.66) * pow(max(dot(N, normalize(V + vec3(-0.35, 0.8, 0.1))), 0.0), 38.0) * 0.85;
        c += vec3(1.0, 0.8, 0.45) * exp(-vShine * vShine * 9.0) * 0.55;
        c += vec3(1.0, 0.58, 0.16) * pow(1.0 - f, 2.6) * 0.6;
        gl_FragColor = vec4(mix(atmosphere(c, vW, N), c, 0.4), 1.0);
      }`,
  });

class Nuts {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[];
  private readonly material = nutShell();
  private readonly pose = new THREE.Object3D();

  constructor(assets: Assets, shadow?: MoonShadow) {
    this.meshes = SHELLS.map((name) => {
      const mesh = new THREE.InstancedMesh(assets.merged(name).geometry, this.material, NUTS / 2);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      shadow?.casters.add(mesh);
      return mesh;
    });
    this.group.add(...this.meshes);
  }

  begin(): void {
    for (const mesh of this.meshes) mesh.count = 0;
  }

  add(id: number, p: THREE.Vector3, time: number, size: number): void {
    const mesh = this.meshes[id % 5 === 4 ? 2 : id % 3 === 1 ? 1 : 0] as THREE.InstancedMesh;
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const { pose } = this;
    const q = time * 1.9 + p.x * 0.23 + p.z * 0.31;
    pose.position.copy(p).y += 0.11 * Math.sin(q);
    pose.rotation.set(0.22 * Math.sin(q * 0.6), q, 0.2);
    pose.scale.setScalar(1.12 * size);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pose.matrix);
  }

  end(): void {
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      sent(mesh.instanceMatrix, mesh.count);
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose();
    this.material.dispose();
  }
}

// ----------------------------------------------------------------------------- what holds them

/** What a letter hangs in. It stays when the letter has gone. */
class Holder {
  readonly root = new THREE.Group();
  private readonly pin: THREE.Mesh | null = null;
  private shaken = -1;

  constructor(workshop: Workshop, hold: Hold, place: THREE.Vector3) {
    const { root } = this;
    root.position.copy(place);
    root.rotation.y = hold.turn;
    if (hold.by === 'tree') {
      const tree = workshop.part(workshop.model('mail_trap_net'), 'mail_trap_net_tree');
      const { high } = hold;
      // The letter hangs in front of the upper branches.
      tree.position.set(-0.05 * high, 0, -0.42);
      tree.rotation.z = -0.05;
      tree.scale.setScalar(clamp(high / 4.3, 0.5, 2.6));
      root.position.y -= high;
      root.add(tree);
      if (workshop.season === 'winter') tree.traverse((node) => (node.visible = !(node instanceof THREE.Mesh && node.material.name === 'leaf')));
    } else if (hold.by === 'twig') {
      const twig = workshop.model('mail_twig');
      twig.scale.setScalar(hold.size);
      root.add(twig);
    } else {
      this.pin = brassPin();
      this.pin.position.set(0, 0.34, 0.2 - hold.gap);
      root.add(this.pin);
    }
  }

  /** The letter has been knocked down. */
  shake(): void {
    this.shaken = 0;
  }

  update(dt: number): void {
    if (this.shaken < 0) return;
    this.shaken += dt;
    const t = this.shaken;
    if (this.pin) {
      this.pin.position.x += 0.6 * dt;
      this.pin.position.y += (2.4 - 18 * t) * dt;
      this.pin.position.z += 2.6 * dt;
      this.pin.visible = t < 1.2;
      return;
    }
    const swing = Math.exp(-t * 2.2);
    this.root.rotation.z = 0.2 * swing * Math.sin(t * 13);
    this.root.rotation.x = -0.16 * swing * Math.cos(t * 11);
  }

  dispose(): void {
    this.pin?.geometry.dispose();
  }
}

function brassPin(): THREE.Mesh {
  const g = new THREE.SphereGeometry(0.13, 12, 8);
  const count = g.getAttribute('position').count;
  const brass = new THREE.Color('#f2b63c');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => brass.toArray()).flat()), 3));
  return new THREE.Mesh(g, surface('gold'));
}

/** Looks for something near a place that can hold a letter there: a trunk or a wall, otherwise a young tree on whatever is below. */
export function holdAt(land: Land, { s, x, y }: Pick<Item, 's' | 'x' | 'y'>, town = false): Hold {
  const facing = -land.path.heading(s);
  let near = 2.4;
  let turn = 0;
  for (const each of land.near(s)) {
    if (each.kind === 'rope' || y > each.top + 0.2 || y < each.bottom) continue;
    // From the letter to the nearest point of its side.
    const ds = clamp(s, each.s - each.halfS, each.s + each.halfS) - s;
    const dx = clamp(x, each.x - each.halfX, each.x + each.halfX) - x;
    const far = Math.hypot(ds, dx) - (each.kind === 'trunk' ? 0.3 : 0);
    if (far >= near || (ds === 0 && dx === 0)) continue;
    near = far;
    turn = Math.atan2(dx, -ds);
  }
  // A letter shows its back to the wall; the foot of the twig is behind it to the right.
  if (near < 2.4) return town ? { by: 'wall', turn: facing + turn + Math.PI, gap: Math.max(0, near - 0.2) } : { by: 'twig', turn: facing + turn - Math.PI * 0.75, size: clamp(near / 1.05, 0.8, 1.9) };
  const high = y - (land.floor(s, x, y, 0, 0.1, 0, { y: 0, solid: null })?.y ?? -Infinity);
  return high < 13 ? { by: 'tree', turn: facing, high } : { by: 'twig', turn: facing, size: 1 };
}

// --------------------------------------------------------------------- letters, stamps and heaps

type Single = Exclude<TreatKind, 'nut' | 'cone'>;

const MODELS: Readonly<Record<Single, string>> = { letter: 'mail_letter', gold: 'mail_letter_gold', stamp: 'mail_stamp', cones: 'mail_cones' };
/** Light around them and above them: colour, size of the wreath, its power, height and power of the beam. */
const SHINE: Readonly<Record<Single, { color: string; snow: string; wreath: number; power: number; beam: number; bright: number }>> = {
  letter: { color: '#ffd890', snow: '#ffa53c', wreath: 1.9, power: 0.6, beam: 10, bright: 0.8 },
  gold: { color: '#ffbe3c', snow: '#ff9420', wreath: 2.3, power: 0.75, beam: 12, bright: 0.9 },
  stamp: { color: '#ffb52e', snow: '#ff8c1a', wreath: 2.8, power: 0.75, beam: 10, bright: 0.75 },
  cones: { color: '#ffd890', snow: '#ffa53c', wreath: 0, power: 0, beam: 0, bright: 0 },
};
/** A little larger than life, like everything that is worth something. */
const SIZE: Readonly<Record<Single, number>> = { letter: 1.2, gold: 1.25, stamp: 1.05, cones: 1.12 };
/** Seconds from her touch until it is in her bag. A rare stamp shows itself first. */
const FLIGHT: Readonly<Record<Single, number>> = { letter: 0.55, gold: 0.95, stamp: 1.25, cones: 0.5 };

/** One of the few things that have a body of their own. */
class Treat {
  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly ring: THREE.Object3D | undefined;
  readonly seed = Math.random() * 10;
  holder: Holder | null = null;
  stuck = false;
  /** How far behind it the wall is that it sticks to. */
  gap = 0;
  /** Picture in which it was there last. */
  seen = -1;
  /** Seconds since it was knocked down, and since she took it; -1 = not yet. */
  fallen = -1;
  taken = -1;
  to: THREE.Vector3 | null = null;
  readonly start = new THREE.Vector3();
  /** How much of a heap is there. */
  full = 1;
  private lastY = 0;
  private flutter = 0;

  constructor(
    workshop: Workshop,
    readonly kind: Single,
  ) {
    this.model = workshop.model(MODELS[kind], kind === 'cones' ? '' : 'treat');
    this.ring = this.model.getObjectByName('mail_stamp_frame');
    this.root.add(this.model);
    this.model.scale.setScalar(SIZE[kind]);
  }

  /** Floats and turns, longest with its face or its back to whoever comes. */
  float(dt: number, time: number): void {
    const { model, kind, seed, ring } = this;
    const q = time + seed;
    if (kind === 'cones') {
      this.full = damp(this.full, 1, 7, dt);
      model.scale.set(1, 1 + 0.03 * Math.sin(q * 2.4), 1).multiplyScalar(0.001 + this.full * SIZE.cones);
      return;
    }
    const around = q * (kind === 'stamp' ? 0.8 : 1.05);
    const free = this.gap > 0 ? 0 : 1;
    if (this.stuck) model.rotation.set(0.05 * free * Math.sin(q * 1.9), 0.3 * free * Math.sin(q * 0.8), 0.13 * Math.sin(q * 1.5));
    else model.rotation.set(0.09 * Math.sin(q * 1.3), around - 0.44 * Math.sin(around * 2), 0.08 * Math.sin(q * 1.7));
    model.position.set(0, this.stuck ? 0 : 0.16 * Math.sin(q * 1.9), -this.gap * (this.stuck ? 1 : 1 - smoothstep(this.fallen, 0, 0.3)));
    if (ring) ring.rotation.y = q * 1.5;
    if (this.fallen >= 0) this.sail(dt);
  }

  /** Like a sheet of paper that sinks to the ground. */
  private sail(dt: number): void {
    this.fallen += dt;
    const { model, root, fallen: t } = this;
    this.flutter = damp(this.flutter, this.lastY - root.position.y > 0.01 ? 1 : 0, 7, dt);
    this.lastY = root.position.y;
    model.rotation.x += 0.7 * Math.sin(t * 9) * this.flutter;
    model.rotation.z += 0.75 * Math.sin(t * 6.3) * this.flutter;
    model.position.x += 0.5 * Math.sin(t * 6.3) * this.flutter;
  }

  /** Before she takes it into her bag she may look at it. Returns false when it is there. */
  travel(dt: number): boolean {
    const { root, model, kind, start, to } = this;
    this.taken += dt;
    const k = clamp(this.taken / FLIGHT[kind], 0, 1);
    const show = kind === 'letter' ? 0.3 : 0.6;
    const [up, down] = [smoothstep(k, 0, show * 0.7), smoothstep(k, show, 1)];
    from.copy(to as THREE.Vector3).y += kind === 'stamp' ? 2.9 : 2.3;
    root.position.lerpVectors(start, from, up);
    from.y -= (kind === 'stamp' ? 2.3 : 1.7) * down;
    root.position.lerp(from, down);
    model.rotation.set(0.1 * (1 - up), model.rotation.y + dt * (kind === 'letter' ? 9 : 7.5 - 4 * hump(k, 0.15, show)), 0);
    model.scale.setScalar(SIZE[kind] * lerp(1 + 0.3 * hump(k, 0, show + 0.2), 0.25, down * down));
    if (this.ring) this.ring.rotation.y += dt * 11;
    return k < 1;
  }
}

/** A cone that she has thrown, and what it does when it has hit something. */
interface Thrown {
  root: THREE.Object3D;
  seen: number;
  /** Seconds since it came down, or -1. */
  spent: number;
  readonly speed: THREE.Vector3;
}

export interface TreatHooks {
  season?: Season;
  /** With it they throw shadows. */
  shadow?: MoonShadow;
}

export class Treats {
  readonly group = new THREE.Group();
  private readonly workshop: Workshop;
  private readonly season: Season;
  private readonly nuts: Nuts;
  private readonly glows = new Glows();
  private readonly bits = new Bits();
  private readonly singles = new Map<number, Treat>();
  private readonly cones = new Map<number, Thrown>();
  private readonly holds = new Map<number, Hold>();
  /** Cones of a heap on their way into her bag. */
  private readonly hops: { cone: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number }[] = [];
  private readonly eye = new THREE.Vector3();
  private picture = 0;
  private dt = 0;

  constructor(
    assets: Assets,
    private readonly sparks: Sparks,
    { season = 'autumn', shadow }: TreatHooks = {},
  ) {
    this.season = season;
    this.workshop = new Workshop(assets, season, shadow);
    this.nuts = new Nuts(assets, shadow);
    this.group.add(this.nuts.group, this.glows.mesh, this.bits.mesh);
    // They shine a little by themselves, so that the shade does not swallow them.
    for (const [name, glow] of Object.entries({ cloth: 0.3, skin: 0.35, gold: 0.7 })) (surface(name, 'treat').uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = glow;
  }

  // ------------------------------------------------------------------------------- for each picture

  begin(dt: number, camera: THREE.Camera): void {
    this.dt = dt;
    this.picture++;
    camera.getWorldPosition(this.eye);
    this.nuts.begin();
    this.glows.begin();
  }

  add(kind: TreatKind, id: number, position: THREE.Vector3, options: TreatOptions = {}): void {
    const far = this.eye.distanceTo(position);
    if (far > VIEW) return;
    const time = G.uTime.value;
    if (kind === 'nut') {
      this.nuts.add(id, position, time, options.pulled ? 1.2 : 1);
      // One that flies to her does not shine: many of them would hide her.
      if (!options.pulled) this.glows.add(0, position, 0.72, this.season === 'winter' ? '#ff9a30' : '#ffc860', 0.3, id);
      return;
    }
    if (kind === 'cone') this.throw(id, position, time);
    else this.single(kind, id, position, options, far, time);
  }

  private single(kind: Single, id: number, position: THREE.Vector3, options: TreatOptions, far: number, time: number): void {
    let treat = this.singles.get(id);
    if (!treat) {
      treat = new Treat(this.workshop, kind);
      if (options.stuck) {
        const hold = options.hold ?? { by: 'twig', turn: options.turn ?? 0, size: 1 };
        treat.holder = new Holder(this.workshop, hold, position);
        treat.gap = hold.by === 'wall' ? hold.gap : 0;
        this.group.add(treat.holder.root);
      }
      if (options.empty) treat.full = 0;
      treat.stuck = options.stuck ?? false;
      this.singles.set(id, treat);
      this.group.add(treat.root);
    }
    if (treat.taken >= 0) return;
    const { root } = treat;
    treat.seen = this.picture;
    root.position.copy(position);
    root.rotation.y = options.turn ?? 0;
    root.visible = !options.empty;
    if (options.empty) {
      treat.full = 0;
      return;
    }
    if (treat.stuck && !options.stuck) this.loosen(treat);
    if (kind === 'cones' && treat.full < 0.02) this.dust(position);
    treat.float(this.dt, time);
    this.shine(treat, far, time);
  }

  /** Light around it, and small stars now and then. */
  private shine({ kind, root, seed }: Treat, far: number, time: number): void {
    const look = SHINE[kind];
    if (look.beam === 0) return;
    const { glows, season } = this;
    const color = season === 'winter' ? look.snow : look.color;
    const breath = 0.88 + 0.12 * Math.sin(time * 2.3 + seed);
    glows.add(kind === 'letter' ? 0 : 1, root.position, look.wreath, color, look.power * breath, seed);
    glows.add(2, root.position, look.beam, color, look.bright * breath, seed, kind === 'letter' ? 0.62 : 0.85);
    if (far < 60 && Math.random() < this.dt * (kind === 'letter' ? 2.2 : 9)) {
      at.copy(root.position).add(from.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(kind === 'letter' ? 1.7 : 2.6));
      this.sparks.burst({ position: at, count: 1, colors: ['#ffe9a8', '#ffffff', '#ffcf5a'], spread: 0.4, size: kind === 'letter' ? 0.32 : 0.45, life: 0.9, shape: 1, power: 1.5 }, time);
    }
  }

  /** A cone has hit it: it comes loose, and leaves fly. */
  private loosen(treat: Treat): void {
    treat.stuck = false;
    treat.fallen = 0;
    treat.holder?.shake();
    this.spark(treat.root.position, 16, 5, 0.34);
    this.bits.blow({ position: treat.root.position, count: 16, bit: this.season === 'winter' ? 0 : 1, colors: this.season === 'winter' ? ['#ffffff', '#e4f0ff'] : LEAVES, size: this.season === 'winter' ? 0.4 : 0.2, radius: 0.7, spread: 3, up: 2.2, life: 2 });
  }

  end(): void {
    const { dt, picture } = this;
    for (const [id, treat] of this.singles) {
      treat.holder?.update(dt);
      if (treat.holder) treat.holder.root.visible = this.eye.distanceTo(treat.holder.root.position) < VIEW;
      if (treat.taken >= 0) this.carry(id, treat);
      else if (treat.seen !== picture) treat.root.visible = false;
    }
    for (const [id, cone] of this.cones) if (cone.seen !== picture) this.rebound(id, cone);
    this.hopOn();
    this.nuts.end();
    this.glows.end();
    this.bits.update();
  }

  // -------------------------------------------------------------------------------- what is taken

  /** She has it: it flies to her, and into her bag. `to` is where she is; it may move. `run`: how many nuts she has taken in a row. */
  take(id: number, to: THREE.Vector3, run = 0): void {
    const treat = this.singles.get(id);
    if (!treat) {
      this.twinkle(to, run);
      return;
    }
    if (treat.kind === 'cones') {
      this.dust(treat.root.position);
      for (let i = 0; i < 3; i++) this.hop(treat.root.position, to, i);
      return;
    }
    if (treat.taken >= 0) return;
    treat.taken = 0;
    treat.to = to;
    treat.start.copy(treat.root.position);
    this.spark(treat.start, treat.kind === 'letter' ? 9 : 26, treat.kind === 'letter' ? 5 : 8, 0.32);
  }

  /** She takes a nut every moment, so a single one is only a tiny flash above her head; every tenth in a row is worth some stars. */
  private twinkle(to: THREE.Vector3, run: number): void {
    at.copy(to).add(from.set(0, 1.35, 0));
    if (run > 0 && run % 10 === 0) this.spark(at, 8, 4.5, 0.26);
    else this.sparks.burst({ position: at, count: 2 + (run % 2), colors: ['#ffc24a', '#ffdf8a'], spread: 1.9, size: 0.12, life: 0.34, radius: 0.3, power: 0.8 }, G.uTime.value);
  }

  private carry(id: number, treat: Treat): void {
    const { dt, glows } = this;
    const { kind, root } = treat;
    const time = G.uTime.value;
    root.visible = true;
    const on = treat.travel(dt);
    const k = treat.taken / FLIGHT[kind];
    const look = SHINE[kind];
    glows.add(kind === 'letter' ? 0 : 1, root.position, look.wreath, look.color, look.power * (kind === 'letter' ? 0.5 : 1) * (1 - smoothstep(k, 0.7, 1)), treat.seed);
    if (Math.random() < dt * 34) this.sparks.burst({ position: root.position, count: 1, colors: ['#ffe27a', '#fff4d8'], spread: 1.4, size: 0.3, life: 0.5, shape: kind === 'letter' ? 0 : 1 }, time);
    if (on) return;
    this.spark(root.position, kind === 'letter' ? 7 : 22, kind === 'letter' ? 3.5 : 6, 0.3);
    if (kind !== 'letter') this.bits.blow({ position: root.position, count: 10, bit: 5, colors: ['#fff4d8'], size: 0.15, radius: 0.2, spread: 4, up: 4, life: 1.4 });
    this.group.remove(root);
    if (!treat.holder) this.singles.delete(id);
    else treat.taken = treat.seen = -1;
    treat.root.visible = false;
  }

  private spark(position: THREE.Vector3, count: number, spread: number, size: number): void {
    const now = G.uTime.value;
    this.sparks.burst({ position, count, colors: ['#ffd36b', '#fff2c0', '#ffae4a'], spread, size, life: 0.6, power: 1.4 }, now);
    if (count > 5) this.sparks.burst({ position, count: Math.ceil(count / 4), colors: ['#ffe27a', '#ffffff'], spread: spread * 0.8, size: size * 1.4, life: 0.9, shape: 1, power: 1.3 }, now);
  }

  private dust(position: THREE.Vector3): void {
    this.bits.blow({ position, count: 9, bit: 0, colors: this.season === 'winter' ? ['#ffffff', '#e4f0ff'] : ['#cdb48a', '#b99a70'], size: 0.6, radius: 0.7, spread: 2.2, up: 1.2, life: 0.7 });
  }

  // --------------------------------------------------------------------------------------- cones

  private cone(id: number): Thrown {
    let cone = this.cones.get(id);
    if (!cone) {
      cone = { root: this.workshop.model('mail_cone'), seen: 0, spent: -1, speed: new THREE.Vector3() };
      this.cones.set(id, cone);
      this.group.add(cone.root);
    }
    return cone;
  }

  /** In the air: it turns head over heels and draws a thin trail. */
  private throw(id: number, position: THREE.Vector3, time: number): void {
    const cone = this.cone(id);
    const { root, speed } = cone;
    if (cone.seen > 0) speed.copy(position).sub(root.position).divideScalar(Math.max(this.dt, 1e-3));
    cone.seen = this.picture;
    root.position.copy(position);
    root.rotation.set(time * 17, id, time * 5);
    root.scale.setScalar(1.05);
    this.glows.add(0, position, 1.1, '#ffd890', 0.35, id);
    this.sparks.burst({ position, count: 1, colors: ['#ffe9b8', '#ffd07a'], spread: 0.3, size: 0.34, life: 0.35 }, time);
  }

  /** It has arrived: scales and stars fly, and it jumps back. */
  private rebound(id: number, cone: Thrown): void {
    const { root, speed } = cone;
    if (cone.spent < 0) {
      cone.spent = 0;
      this.spark(root.position, 12, 5, 0.34);
      this.bits.blow({ position: root.position, count: 8, bit: 1, colors: ['#a8703c', '#7a4e2a', '#c89058'], size: 0.09, radius: 0.15, spread: 3, up: 2, life: 0.8 });
      speed.multiplyScalar(-0.14).y = 5;
    }
    cone.spent += this.dt;
    speed.y -= 17 * this.dt;
    root.position.addScaledVector(speed, this.dt);
    root.rotation.x += this.dt * 9;
    root.scale.setScalar(Math.max(0.001, 1.05 * (1 - smoothstep(cone.spent, 0.45, 0.75))));
    if (cone.spent < 0.75) return;
    root.removeFromParent();
    this.cones.delete(id);
  }

  /** Three cones of a heap hop into her bag. */
  private hop(position: THREE.Vector3, to: THREE.Vector3, i: number): void {
    const cone = this.workshop.model('mail_cone');
    cone.visible = false;
    this.group.add(cone);
    this.hops.push({ cone, from: position.clone().add(at.set((i - 1) * 0.45, 0.5, 0.2)), to, t: -0.07 * i });
  }

  private hopOn(): void {
    for (let i = this.hops.length - 1; i >= 0; i--) {
      const each = this.hops[i] as (typeof this.hops)[number];
      const { cone } = each;
      each.t += this.dt;
      const k = clamp(each.t / FLIGHT.cones, 0, 1);
      cone.visible = each.t > 0;
      cone.position.lerpVectors(each.from, at.copy(each.to).add(from.set(0, 0.7, 0)), k * k).y += 1.5 * Math.sin(k * Math.PI);
      cone.rotation.set(k * 9, i, k * 5);
      cone.scale.setScalar(lerp(1, 0.35, k * k));
      if (k < 1) continue;
      this.spark(cone.position, 4, 2.4, 0.26);
      cone.removeFromParent();
      this.hops.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------------------- a whole round

  /** Everything of a round that lies near, and the cones in the air. */
  show(round: Round, dt: number, camera: THREE.Camera): void {
    this.begin(dt, camera);
    this.addAll(round);
    this.end();
  }

  /** The same between `begin` and `end`, for whoever has something to add. */
  addAll(round: Round): void {
    const { path, land, body, current } = round;
    for (const item of current.items) {
      if (item.s < body.s - 30) continue;
      if (item.s > body.s + VIEW) break;
      if (!item.alive) continue;
      path.point(item.s, item.x, item.y, at);
      if (item.kind === 'nut') {
        this.add('nut', item.id, at, item.pulled ? PULLED : PLAIN);
        continue;
      }
      const hold = this.holdOf(land, item);
      const options: TreatOptions = { turn: hold?.by === 'wall' ? hold.turn : -path.heading(item.s), stuck: item.stuck, empty: item.kind === 'cones' && item.since >= 0 && round.time - item.since < REFILL };
      if (hold) options.hold = hold;
      this.add(item.kind, item.id, at.clone(), options);
    }
    for (const cone of round.flying) {
      path.point(cone.s, cone.x, cone.y, at);
      this.add('cone', cone.id, at);
    }
  }

  private holdOf(land: Land, item: Item): Hold | undefined {
    let hold = this.holds.get(item.id);
    if (!hold && item.stuck) {
      hold = holdAt(land, item, this.season === 'town');
      this.holds.set(item.id, hold);
    }
    return hold;
  }

  handle(event: RoundEvent): void {
    if (event.type === 'nut') this.take(event.id, G.uHeroPos.value, event.run);
    else if (event.type === 'letter' || event.type === 'stamp' || event.type === 'cones') this.take(event.id, G.uHeroPos.value);
  }

  dispose(): void {
    for (const { holder } of this.singles.values()) holder?.dispose();
    this.nuts.dispose();
    this.glows.dispose();
    this.bits.dispose();
    this.group.removeFromParent();
  }
}
const PLAIN: TreatOptions = {};
const PULLED: TreatOptions = { pulled: true };
