import * as THREE from 'three';

import type { Room, Round, Switch, Trap, Way } from '../../round/round';
import type { Assets } from '../assets';
import type { Sparks } from '../effects';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { place } from '../place';
import { materialName, type MoonShadow, surface } from '../surface';
import { Bits, clamp, damp, hump, LEAVES, lerp, type Season, smoothstep, spring, Workshop } from './answers-board';
import { Glows } from './treats';

/**
 * Traps, switches and places to hide in. All of them read from the round what has happened: sprung with somebody or nobody in it, rung,
 * opened, hidden in. Nothing has to be told to them.
 */

export interface TrapHooks {
  sparks: Sparks;
  season: Season;
  shadow?: MoonShadow;
  /** The figure of somebody who sits in a cage. It is put there, and hops away when the door is open. */
  captive?(who: string): THREE.Object3D | null;
}

interface Kit extends TrapHooks {
  workshop: Workshop;
  bits: Bits;
  glows: Glows;
  round: Round;
}

/** One of them. It stands in `root`, which looks towards whoever comes along the way. */
interface Contraption {
  readonly root: THREE.Group;
  update(dt: number, time: number, camera: THREE.Camera): void;
}

const VIEW = 140;
/** What has happened before the round was shown happened long ago. */
const LONG_AGO = 99;

const at = new THREE.Vector3();
const to = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Where she is, seen from a thing. */
function heroIn(root: THREE.Object3D, { path, body }: Round, out: THREE.Vector3): THREE.Vector3 {
  path.point(body.s, body.x, body.y, out);
  return root.worldToLocal(out);
}

function flyingLeaves({ bits, season }: Kit, position: THREE.Vector3, count: number, up: number): void {
  if (season === 'winter') bits.blow({ position, count: Math.round(count / 2), bit: 0, colors: ['#ffffff', '#e4f0ff'], size: 0.7, radius: 1, spread: 3.5, up: up * 0.6, life: 0.9 });
  bits.blow({ position, count: season === 'winter' ? Math.round(count / 3) : count, bit: 1, colors: LEAVES, size: 0.22, radius: 1.2, spread: 3.6, up, life: 2 });
}

// --------------------------------------------------------------------------------- rope and net

/** Strands that wind around each other: light and dark hemp. */
function ropePaint(g: THREE.BufferGeometry, turns: number): void {
  const p = g.getAttribute('position');
  const paint = new Float32Array(p.count * 3);
  const [light, dark] = [new THREE.Color('#ecd09a'), new THREE.Color('#a67c46')];
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) c.copy(dark).lerp(light, 0.5 + 0.5 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) + p.getY(i) * turns * 6.28)).toArray(paint, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
}

/** A rope between two places that move. */
class Rope {
  readonly mesh: THREE.Mesh;
  private readonly way = new THREE.Vector3();

  constructor() {
    const g = new THREE.CylinderGeometry(0.055, 0.055, 1, 7, 28, true);
    ropePaint(g, 7);
    this.mesh = new THREE.Mesh(g, surface('cloth'));
    this.mesh.frustumCulled = false;
  }

  span(from: THREE.Vector3, end: THREE.Vector3): void {
    const { mesh, way } = this;
    way.subVectors(end, from);
    const long = Math.max(0.01, way.length());
    mesh.position.addVectors(from, end).multiplyScalar(0.5);
    mesh.scale.set(1, long, 1);
    mesh.quaternion.setFromUnitVectors(UP, way.divideScalar(long));
  }
}

/** Height of the bag from its bottom to where it is tied, with somebody in it and empty. */
const BAG = { full: 2.35, limp: 1.9 } as const;

/** A net that lies on the ground, and becomes a bag when it is pulled up. The origin is its middle, which is its bottom later. */
class Net {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** 0 on the ground, 1 a bag. `limp` 1: nobody in it. `kick`: somebody wriggles. */
  readonly u = { uPull: { value: 0 }, uLimp: { value: 0 }, uKick: { value: 0 } };

  constructor() {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared(), ...this.u },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vT; varying vec3 vW, vN;
        uniform float uPull, uLimp, uKick, uTime;
        void main() {
          vT = uv;
          float a = uv.x * 6.2831853, v = uv.y;
          vec2 way = vec2(cos(a), sin(a));
          vec3 lies = vec3(way.x * v * 1.62, 0.15 - 0.11 * v + 0.05 * sin(a * 3.0 + v * 8.0) * v, way.y * v * 1.62);
          float belly = pow(max(sin(3.14159 * pow(v, 0.7)), 0.0), 0.8);
          float wide = mix(1.1, 0.34, uLimp) * belly + 0.045;
          wide += uKick * 0.09 * belly * (sin(a * 2.0 + uTime * 11.0) + sin(a * 3.0 - uTime * 17.0));
          vec3 hangs = vec3(way.x * wide, -0.12 + mix(${BAG.full}, ${BAG.limp}, uLimp) * pow(v, 1.5), way.y * wide);
          // Its edge comes up first.
          float k = smoothstep(0.0, 1.0, clamp(uPull * 1.7 - (1.0 - v) * 0.7, 0.0, 1.0));
          vec4 w = modelMatrix * vec4(mix(lies, hangs, k), 1.0);
          vW = w.xyz;
          vN = mat3(modelMatrix) * mix(vec3(0.0, 1.0, 0.0), vec3(way.x, v - 0.35, way.y), k);
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vT; varying vec3 vW, vN;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        void main() {
          vec2 q = vec2(vT.x * 12.0 + vT.y * 7.0, vT.x * 12.0 - vT.y * 7.0);
          vec2 cell = fract(q + 0.5) - 0.5, d = abs(cell), soft = fwidth(q);
          const float wide = 0.105;
          vec2 rope = smoothstep(wide + soft, vec2(wide) - soft * 0.5, d);
          float knot = smoothstep(0.23 + soft.x, 0.19, length(cell)), rim = smoothstep(0.955, 0.965, vT.y);
          float a = max(max(rope.x, rope.y), max(knot, rim));
          // Right in front of the camera it would hide everything.
          a *= smoothstep(2.5, 6.5, distance(vW, cameraPosition));
          // Far away the meshes are too small to be seen one by one.
          a = mix(a, 0.42, smoothstep(0.3, 0.7, max(soft.x, soft.y)) * (1.0 - rim));
          if (a < 0.02) discard;
          float off = min(d.x, d.y) / wide, along = d.x < d.y ? q.y : q.x;
          vec3 hemp = mix(vec3(0.36, 0.21, 0.09), vec3(0.88, 0.69, 0.4), clamp(1.0 - off * off * 0.8, 0.0, 1.0)) * (0.86 + 0.14 * sin(along * 44.0));
          hemp = mix(hemp, vec3(0.86, 0.66, 0.36), max(knot, rim) * 0.8);
          vec3 N = normalize(vN + vec3(0.0, 1e-4, 0.0));
          if (dot(N, cameraPosition - vW) < 0.0) N = -N;
          vec3 light = uMoonColor * (0.4 + 0.7 * max(dot(N, uMoonDir), 0.0)) + ambientLight(N) * 1.5 + lampLight(vW, N) * 0.7;
          gl_FragColor = vec4(atmosphere(hemp * light, vW, N), a);
        }`,
    });
    // First the far side of the bag, then the near one.
    material.forceSinglePass = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 40, 18), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }

  /** Where the rope is tied to it. */
  tie(out: THREE.Vector3): THREE.Vector3 {
    const { mesh, u } = this;
    return out.set(0, lerp(BAG.full, BAG.limp, u.uLimp.value) - 0.14, 0).applyQuaternion(mesh.quaternion).add(mesh.position);
  }
}

// -------------------------------------------------------------------------------- the young tree

const TALL = 5.4;
const JOINTS = 24;

/** A young tree that can be bent: twigs and leaves go with the trunk. It bends towards the middle of the trap. */
class Sapling {
  private readonly parts: { place: THREE.BufferAttribute; normal: THREE.BufferAttribute; rest: Float32Array; restNormal: Float32Array }[] = [];
  /** How far out and how high the trunk is at each joint. */
  private readonly line = new Float32Array((JOINTS + 1) * 2);
  private readonly to: THREE.Vector2;
  private bent = NaN;

  constructor(private readonly tree: THREE.Object3D) {
    this.to = new THREE.Vector2(-tree.position.x, -tree.position.z).normalize();
    tree.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const from = node.geometry as THREE.BufferGeometry;
      const own = new THREE.BufferGeometry();
      own.setIndex(from.index);
      for (const name of ['uv', 'color']) if (from.hasAttribute(name)) own.setAttribute(name, from.getAttribute(name));
      const [rest, restNormal] = [plain(from.getAttribute('position')), plain(from.getAttribute('normal'))];
      const place_ = new THREE.BufferAttribute(rest.slice(), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
      const normal = new THREE.BufferAttribute(restNormal.slice(), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
      own.setAttribute('position', place_);
      own.setAttribute('normal', normal);
      node.geometry = own;
      this.parts.push({ place: place_, normal, rest, restNormal });
    });
  }

  bend(angle: number): void {
    if (Math.abs(angle - this.bent) < 0.003) return;
    this.bent = angle;
    const { line } = this;
    for (let i = 1; i <= JOINTS; i++) {
      const a = angle * ((i - 0.5) / JOINTS) ** 1.1;
      line[i * 2] = (line[i * 2 - 2] as number) + (Math.sin(a) * TALL) / JOINTS;
      line[i * 2 + 1] = (line[i * 2 - 1] as number) + (Math.cos(a) * TALL) / JOINTS;
    }
    for (const part of this.parts) this.lay(part, angle);
  }

  private lay({ place: spot, normal, rest, restNormal }: Sapling['parts'][number], angle: number): void {
    const { line, to: { x: ox, y: oz } } = this;
    for (let i = 0; i < rest.length; i += 3) {
      const [x, y, z] = [rest[i] as number, rest[i + 1] as number, rest[i + 2] as number];
      const h = clamp(y / TALL, 0, 1);
      const joint = Math.min(JOINTS - 1, Math.floor(h * JOINTS));
      const part = h * JOINTS - joint;
      const [sin, cos] = [Math.sin(angle * h ** 1.1), Math.cos(angle * h ** 1.1)];
      const [along, over] = [x * ox + z * oz, y - h * TALL];
      const out = lerp(line[joint * 2] as number, line[joint * 2 + 2] as number, part) + along * cos + over * sin - along;
      spot.setXYZ(i / 3, x + out * ox, lerp(line[joint * 2 + 1] as number, line[joint * 2 + 3] as number, part) - along * sin + over * cos, z + out * oz);
      const [nx, ny, nz] = [restNormal[i] as number, restNormal[i + 1] as number, restNormal[i + 2] as number];
      const flat = nx * ox + nz * oz;
      const turned = flat * cos + ny * sin - flat;
      normal.setXYZ(i / 3, nx + turned * ox, ny * cos - flat * sin, nz + turned * oz);
    }
    spot.needsUpdate = normal.needsUpdate = true;
  }

  /** Its top, as seen from the trap. */
  tip(out: THREE.Vector3): THREE.Vector3 {
    const far = this.line[JOINTS * 2] as number;
    return out.set(this.to.x * far, this.line[JOINTS * 2 + 1] as number, this.to.y * far).add(this.tree.position);
  }
}

/** The numbers of an attribute, whatever they are packed in. */
function plain(from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const out = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) out.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3);
  return out;
}

// ---------------------------------------------------------------------------------------- traps

/** How far the tree is bent: waiting, with somebody in the net, and with an empty one. */
const BENT = { armed: 2.5, loaded: 0.74, free: 0.3 } as const;
const PEG = new THREE.Vector3(-1.05, 0.12, 0.75);

/** A net under leaves. The tree whips up and pulls it together. */
class Snare implements Contraption {
  readonly root = new THREE.Group();
  /** So far above the ground she hangs in it. */
  lift = 0;
  private readonly leaves: THREE.Object3D;
  private readonly tree: Sapling;
  private readonly net = new Net();
  private readonly rope = new Rope();
  private readonly top = new THREE.Vector3();
  private readonly tied = new THREE.Vector3();
  private readonly hero = new THREE.Vector3();
  private bend: number;
  private speed = 0;
  /** Seconds since it was sprung, or -1. */
  private t: number;
  /** 1: the bag is around her, 0: it hangs from the tree. */
  private around = 0;

  constructor(
    private readonly kit: Kit,
    private readonly trap: Trap,
  ) {
    this.leaves = kit.workshop.model('mail_trap_net');
    const tree = kit.workshop.part(this.leaves, 'mail_trap_net_tree');
    // In winter the young tree is bare.
    if (kit.season === 'winter') tree.traverse((node) => (node.visible = !(node instanceof THREE.Mesh && materialName(node.material) === 'leaf')));
    this.root.add(this.leaves, tree, this.net.mesh, this.rope.mesh);
    this.tree = new Sapling(tree);
    this.t = trap.sprung ? LONG_AGO : -1;
    this.bend = trap.sprung ? BENT.free : BENT.armed;
    this.around = trap.holds ? 1 : 0;
  }

  update(dt: number, time: number): void {
    const { trap, tree, net, top } = this;
    if (trap.sprung && this.t < 0) this.snap();
    if (this.t >= 0) this.t += dt;
    const goal = this.t < 0 ? BENT.armed + 0.012 * Math.sin(time * 1.7) : trap.holds ? BENT.loaded + 0.05 * Math.sin(time * 9.2) : BENT.free;
    // It whips back and forth before it stands still.
    const step = Math.min(dt, 0.03);
    this.speed += ((goal - this.bend) * 62 - this.speed * 4.6) * step;
    this.bend += this.speed * step;
    tree.bend(this.bend);
    tree.tip(top);
    this.lift = trap.holds ? 0.95 * spring(this.t / 0.6) + 0.07 * Math.sin(time * 4.7) : damp(this.lift, 0, 11, dt);
    if (this.t < 0) this.rope.span(top, PEG);
    else this.pull(dt, time);
    net.u.uKick.value = damp(net.u.uKick.value, trap.holds ? 1 : 0, 9, dt);
  }

  private snap(): void {
    this.t = 0;
    this.around = this.trap.holds ? 1 : 0;
    this.net.u.uLimp.value = this.trap.holds ? 0 : 0.6;
    this.leaves.scale.set(1.2, 0.35, 1.2);
    flyingLeaves(this.kit, this.root.getWorldPosition(at), 34, 7);
  }

  /** Off the ground and up, around her or without her. */
  private pull(dt: number, time: number): void {
    const { net, rope, top, tied, trap, t, hero } = this;
    const { u, mesh } = net;
    u.uPull.value = smoothstep(t, 0, 0.24);
    u.uLimp.value = damp(u.uLimp.value, trap.holds ? 0 : 1, trap.holds ? 16 : 5, dt);
    this.around = damp(this.around, trap.holds ? 1 : 0, trap.holds ? 30 : 7, dt);
    // Without her it swings below the top of the tree.
    to.copy(top).setY(top.y - 0.7 - BAG.limp);
    heroIn(this.root, this.kit.round, hero).y += this.lift;
    to.lerp(hero, this.around);
    mesh.position.lerpVectors(at.set(0, 0, 0), to, smoothstep(t, 0, 0.3));
    const swing = trap.holds ? 0.05 : 0.05 + 0.3 * Math.exp(-t * 0.9);
    mesh.rotation.set(swing * Math.sin(time * 2.9), 0.3 * Math.sin(time * 1.1), swing * Math.sin(time * 3.7 + 1));
    rope.span(top, net.tie(tied));
  }
}

const HINGE = -1.05;
/** How far the crate is lifted while it waits. */
const PROPPED = -0.6;
/** Seconds until it is down. */
const FALL = 0.16;

/** A crate on a stick with a nut below it. */
class Crate implements Contraption {
  readonly root = new THREE.Group();
  readonly lift = 0;
  private readonly crate: THREE.Object3D;
  private readonly stick: THREE.Object3D;
  private readonly nut: THREE.Object3D;
  private readonly hero = new THREE.Vector3();
  private readonly aside = new THREE.Vector2();
  private t: number;
  private held = false;
  /** Seconds since she got out of it, or -1. */
  private out = -1;

  constructor(
    private readonly kit: Kit,
    private readonly trap: Trap,
  ) {
    const model = kit.workshop.model('mail_trap_box');
    this.crate = kit.workshop.part(model, 'mail_trap_box_crate');
    this.stick = kit.workshop.part(model, 'mail_trap_box_stick');
    this.nut = kit.workshop.part(model, 'mail_trap_box_nut');
    this.root.add(model);
    this.t = trap.sprung ? LONG_AGO : -1;
  }

  update(dt: number, time: number): void {
    const { trap, crate, stick, nut, kit, aside } = this;
    if (trap.sprung && this.t < 0) this.t = 0;
    if (this.t < 0) {
      crate.rotation.x = PROPPED + 0.008 * Math.sin(time * 2.1);
      nut.rotation.y = time * 0.8;
      kit.glows.add(0, nut.getWorldPosition(at), 0.8, '#ffc860', 0.4);
      return;
    }
    const before = this.t;
    this.t += dt;
    const { t } = this;
    if (before < FALL && t >= FALL) kit.bits.puff(kit.season, this.root.localToWorld(at.set(aside.x, 0.1, aside.y + 1)), 1);
    crate.rotation.set(PROPPED * (1 - clamp(t / FALL, 0, 1) ** 2) - 0.13 * hump(t, FALL, FALL + 0.2), 0, 0);
    // The stick flies away and stays on the grass.
    const k = clamp(t / 0.6, 0, 1);
    stick.position.set(1.5 * k, 0.09 * k + 1.3 * Math.sin(k * Math.PI), 0.98 + 1.1 * k);
    stick.rotation.set(0, 2 * k, -1.5 * k - 6.28 * k);
    if (trap.holds) this.rattle(dt, time);
    else if (this.held) this.open(dt);
    crate.position.set(aside.x, crate.position.y, HINGE + aside.y);
  }

  /** It hops and shakes: somebody is in it. */
  private rattle(dt: number, time: number): void {
    const { crate, aside } = this;
    if (!this.held) {
      this.held = true;
      hides(crate, true);
    }
    heroIn(this.root, this.kit.round, this.hero);
    aside.lerp(new THREE.Vector2(this.hero.x, this.hero.z), 1 - Math.exp(-dt * 30));
    const wild = smoothstep(this.t, 0.3, 0.45);
    const beat = Math.abs(Math.sin(time * 8.5));
    crate.position.y = 0.24 * beat * wild;
    crate.rotation.x -= 0.1 * beat * wild;
    crate.rotation.z = 0.1 * Math.sin(time * 8.5) * wild;
  }

  /** She throws it off: it tumbles onto its back. */
  private open(dt: number): void {
    const { crate } = this;
    if (this.out < 0) {
      this.out = 0;
      hides(crate, false);
    }
    this.out += dt;
    crate.position.y = 0.5 * hump(this.out, 0, 0.4);
    crate.rotation.set(-1.72 * smoothstep(this.out, 0, 0.34) + 0.14 * hump(this.out, 0.34, 0.6), 0, 0);
  }
}

// ----------------------------------------------------------------------------------- hiding places

/** Where the camera is. For the surfaces that hide her it is also where she is: so they do not dissolve between the two. */
const veil = { value: new THREE.Vector3() };
/** Not exactly where the camera is: a way needs a direction. */
const BESIDE = new THREE.Vector3(0, -0.7, 0.01);

/** Switches to surfaces that hide her instead of dissolving in front of her, and back. */
function hides(root: THREE.Object3D, on: boolean): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = surface(materialName(node.material), on ? 'hides' : '');
    if (on) material.uniforms.uHeroPos = veil;
    node.material = material;
  });
}

/** Two eyes that look out of the dark, look around and blink. */
class Eyes {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u = { uPower: { value: 0 }, uLid: { value: 1 }, uGaze: { value: new THREE.Vector2() } };
  private blink = 1.5;

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1),
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), ...this.u },
        transparent: true,
        depthWrite: false,
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform float uPower, uLid; uniform vec2 uGaze; uniform vec3 uMoonColor, uAmbientTop;
          float disc(vec2 q, float r) { float d = length(q) - r, soft = fwidth(d); return smoothstep(soft, -soft, d); }
          void main() {
            float side = vP.x < 0.0 ? -1.0 : 1.0;
            vec2 q = vP - vec2(side * 0.27, 0.0);
            q.y /= uLid;
            float gloom = smoothstep(1.0, 0.62, length(vP / vec2(0.85, 0.5)));
            vec3 c = vec3(0.022, 0.014, 0.034);
            float lit = 0.62 + 0.38 * smoothstep(0.1, 1.2, dot(uMoonColor + uAmbientTop, vec3(0.333)));
            c = mix(c, vec3(1.0, 0.95, 0.85) * lit * (0.82 - 0.9 * q.y * q.y - 0.5 * max(q.y, 0.0)), disc(q, 0.225));
            vec2 look = uGaze * 0.05 - vec2(side * 0.014, 0.0), i = q - look;
            c = mix(c, mix(vec3(0.62, 0.3, 0.07), vec3(0.2, 0.07, 0.02), smoothstep(-0.12, 0.12, i.y)) * lit, disc(i, 0.17) * disc(q, 0.225));
            c = mix(c, vec3(0.01, 0.006, 0.014), disc(i, 0.122) * disc(q, 0.225));
            c = mix(c, vec3(1.25) * lit, max(disc(i - vec2(0.052, 0.065), 0.041), disc(i + vec2(0.055, 0.06), 0.018)) * step(0.5, uLid));
            gl_FragColor = vec4(c, gloom * uPower);
          }`,
      }),
    );
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
  }

  /** `spot`: the place in the world where they look out, or null for nowhere. */
  update(dt: number, time: number, spot: THREE.Vector3 | null, camera: THREE.Camera): void {
    const { mesh, u } = this;
    if (spot) mesh.position.lerp(spot, u.uPower.value < 0.05 ? 1 : 1 - Math.exp(-dt * 16));
    u.uPower.value = damp(u.uPower.value, spot ? 1 : 0, spot ? 12 : 22, dt);
    mesh.visible = u.uPower.value > 0.03;
    if (!mesh.visible) return;
    mesh.quaternion.copy(camera.quaternion);
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.2 + Math.random() * 2.6;
    u.uLid.value = damp(u.uLid.value, this.blink < 0 ? 0.06 : 1, 45, dt);
    // From corner to corner: is anybody coming?
    u.uGaze.value.set(clamp(2.2 * Math.sin(time * 1.1) * Math.sin(time * 0.43 + 1), -1, 1), 0.3 * Math.sin(time * 0.7));
  }
}

interface CoverLook {
  /** Width and depth of the solid part of the model. */
  size: readonly [number, number];
  /** Height at which she looks out, and how far in front of the solid part her eyes are, because of leaves. */
  eyes: number;
  out: number;
}
const COVERS: Readonly<Record<string, CoverLook>> = {
  leaves: { size: [4.3, 4.1], eyes: 1.15, out: 0.32 },
  bush: { size: [4.3, 3.9], eyes: 1.3, out: 0.5 },
  hay: { size: [4.2, 4.1], eyes: 1.25, out: 0.3 },
  snow: { size: [4.2, 3.9], eyes: 1.2, out: 0.22 },
  flowers: { size: [3.9, 3.8], eyes: 1.75, out: 0.55 },
  basket: { size: [4.3, 3.7], eyes: 1.75, out: 0.25 },
  barrel: { size: [2.9, 3.7], eyes: 1.4, out: 0.2 },
};
const ray = new THREE.Raycaster();

/** A heap, a bush or a barrel. Its front parts when she comes, and closes behind her. */
class Hideout implements Contraption {
  readonly root = new THREE.Group();
  private readonly model: THREE.Object3D;
  private readonly look: CoverLook;
  private readonly halves: readonly [THREE.Object3D, THREE.Object3D];
  /** What her eyes can look out of: everything but single leaves. */
  private readonly body: THREE.Object3D[] = [];
  readonly eyes = new Eyes();
  private readonly hero = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private hidden = false;
  private gap = 0;
  private stir = 0;
  /** 1 when she has just slipped in or out. */
  private shock = 0;

  constructor(
    private readonly kit: Kit,
    private readonly room: Room,
  ) {
    const { workshop } = kit;
    const name = `mail_cover_${room.look}`;
    this.look = COVERS[room.look] as CoverLook;
    this.model = workshop.model(name);
    this.halves = [workshop.part(this.model, `${name}_left`), workshop.part(this.model, `${name}_right`)];
    this.model.traverse((node) => {
      if (node instanceof THREE.Mesh && !['leaf', 'petal'].includes(materialName(node.material))) this.body.push(node);
    });
    const [wide, deep] = this.look.size;
    const [x, z] = [(room.halfX * 2) / wide, (room.halfS * 2) / deep];
    this.size.set(x, clamp(Math.max((room.high - room.low - 0.6) / 2.4, 0.72 * Math.sqrt(x * z)), 0.75, 2), z);
    this.model.scale.copy(this.size);
    this.root.add(this.model);
  }

  update(dt: number, time: number, camera: THREE.Camera): void {
    const { kit, room, hero, model, size, halves, eyes } = this;
    const { body } = kit.round;
    heroIn(this.root, kit.round, hero);
    const out = Math.max(Math.abs(hero.x) - room.halfX, Math.abs(hero.z) - room.halfS);
    const hidden = kit.round.hidden && out < 0.3 && Math.abs(hero.y) < room.high - room.low;
    if (hidden !== this.hidden) {
      this.hidden = hidden;
      this.shock = 1;
      hides(model, hidden);
    }
    this.stir = damp(this.stir, hidden ? Math.min(1, Math.hypot(body.vs, body.vx) / 7) : 0, 9, dt);
    this.shock = damp(this.shock, 0, 4.5, dt);
    const near = !hidden && out < 1.7 && Math.abs(hero.y) < 2;
    this.gap = damp(this.gap, near ? 1 : 0, near ? 10 : 7, dt);
    const flutter = (0.05 * this.stir + 0.12 * this.shock) * Math.sin(time * 23);
    halves[0].rotation.y = -1.3 * this.gap - flutter;
    halves[1].rotation.y = 1.3 * this.gap - flutter;
    const squash = 0.03 * this.stir * Math.sin(time * 19) + 0.1 * this.shock * Math.sin(time * 26);
    model.scale.set(size.x * (1 - squash * 0.5), size.y * (1 + squash), size.z * (1 - squash * 0.5));
    if (hidden && Math.random() < dt * 9 * this.stir) flyingLeaves(kit, this.root.localToWorld(at.copy(hero).setY(1.2)), 2, 3);
    eyes.update(dt, time, hidden ? this.peephole(camera) : null, camera);
  }

  /** The place on its surface behind which she sits, seen from the camera; null if she can be seen herself. */
  private peephole(camera: THREE.Camera): THREE.Vector3 | null {
    const { origin, direction } = ray.ray;
    origin.setFromMatrixPosition(camera.matrixWorld);
    this.root.localToWorld(to.copy(this.hero).setY(this.look.eyes * this.size.y)).sub(origin);
    ray.far = to.length();
    to.normalize();
    // Straight ahead there may be the slit between the two halves: then what is beside it counts.
    for (const aside of [0, 0.07, -0.07]) {
      direction.copy(to).applyAxisAngle(UP, aside);
      const hit = ray.intersectObjects(this.body, false)[0];
      // The leaves of a large heap stand out farther.
      if (hit) return at.copy(origin).addScaledVector(to, hit.distance - this.look.out * Math.max(1, this.size.x, this.size.z));
    }
    return null;
  }
}
// ---------------------------------------------------------------------------------------- switches

/** Height of what the cone hits, and where that is. */
const TARGET: Readonly<Record<string, readonly [number, number, number]>> = { bell: [0, 2.0, 0.42], lever: [0, 2.05, -0.8], cage: [0, 1.3, 1.3] };

/** A bell, a lever or a cage. */
class Trigger implements Contraption {
  readonly root = new THREE.Group();
  private readonly hang = new THREE.Group();
  private readonly target = new THREE.Object3D();
  private readonly parts: Record<'bell' | 'arm' | 'door' | 'latch', THREE.Object3D | undefined>;
  private readonly captive: THREE.Object3D | null;
  /** How high the cage hangs. */
  private readonly high: number;
  private readonly lock = new THREE.Vector3();
  private t: number;

  constructor(
    private readonly kit: Kit,
    private readonly each: Switch,
    /** Height of what is below it. */
    floor: number,
  ) {
    const name = `mail_${each.look}`;
    const model = kit.workshop.model(name);
    const part = (tag: string): THREE.Object3D | undefined => model.getObjectByName(`${name}_${tag}`);
    this.parts = { bell: part('bell'), arm: part('arm'), door: part('door'), latch: part('latch') };
    if (this.parts.latch) this.lock.copy(this.parts.latch.position);
    const [x, y, z] = TARGET[each.look] as readonly [number, number, number];
    this.target.position.set(x, y, z);
    model.add(this.target);
    // On the ground, on a post, or a cage high up on a rope.
    const high = each.y - floor - y;
    this.high = high > 1.2 && each.look === 'cage' ? high : 0;
    this.root.add(this.hang);
    this.hang.add(model);
    if (this.high > 0) {
      const rope = new Rope();
      rope.span(at.set(0, 3.2 - ROPE, 0), to.set(0, 0, 0));
      this.hang.position.y = high + ROPE;
      model.position.y = -ROPE;
      this.hang.add(rope.mesh);
    } else if (high > 0.5) {
      this.hang.position.y = high;
      this.hang.add(stilt(high + 0.3, each.look === 'bell' ? 0.2 : 0.62));
    }
    this.captive = each.frees && each.rung < 0 ? (kit.captive?.(each.frees) ?? null) : null;
    if (this.captive) this.root.add(this.captive);
    this.t = each.rung >= 0 ? LONG_AGO : -1;
  }

  update(dt: number, time: number): void {
    const { kit, each, target } = this;
    if (each.rung >= 0 && this.t < 0) {
      this.t = 0;
      this.struck();
    }
    if (this.t >= 0) this.t += dt;
    const { t } = this;
    target.getWorldPosition(at);
    // Here is something to throw at.
    if (t < 0) kit.glows.add(0, at, 1.5, kit.season === 'winter' ? '#ff9a30' : '#ffd070', 0.42 + 0.14 * Math.sin(time * 2.6));
    if (this.high > 0) this.hang.rotation.set(0.03 * Math.sin(time * 1.2) + 0.16 * fade(t, 1.4) * Math.sin(t * 5), 0, 0.03 * Math.sin(time * 0.9));
    this.swing(t, time, at);
    this.pull(t, time);
    this.unlock(t, time);
    if (this.captive) this.leave(this.captive, t, time);
  }

  /** Somebody sits in the cage, and hops out and away to the side as soon as it is open. */
  private leave(who: THREE.Object3D, t: number, time: number): void {
    const { high, each } = this;
    if (t < 0.45) {
      who.position.set(0, 0.36 + high + 0.14 * Math.max(0, Math.sin(time * 7)) * Math.max(0, Math.sin(time * 0.9)) ** 6, 0.1);
      return;
    }
    const away = each.x < 0 ? -1 : 1;
    const [out, far] = [smoothstep(t, 0.45, 0.95), Math.max(0, t - 0.95)];
    who.position.set(away * 7.5 * far, (0.36 + high) * (1 - out * out) + 0.9 * Math.abs(Math.sin((t - 0.45) * 6.3)), lerp(0.1, 3, out) - 2.2 * far);
    who.rotation.y = away * 1.9 * smoothstep(t, 0.75, 1.1);
    who.visible = far < 2.6;
  }

  private struck(): void {
    const { kit, target } = this;
    const now = G.uTime.value;
    target.getWorldPosition(at);
    kit.sparks.burst({ position: at, count: 16, colors: ['#ffe27a', '#fff4d8', '#ffb347'], spread: 8, size: 0.36, life: 0.9, shape: 1, radius: 0.7 }, now);
    if (this.each.look === 'bell') kit.sparks.burst({ position: at, count: 9, colors: ['#ffd36b', '#ffffff', '#9fd8ff'], spread: 5, size: 0.7, life: 1.6, shape: 5 }, now);
    if (this.parts.door) kit.bits.blow({ position: at, count: 22, bit: 3, colors: ['#e8c860', '#d9b048', '#f2dc8a'], size: 0.4, radius: 1, spread: 4, up: 4, life: 1.5 });
    if (this.each.frees) kit.sparks.burst({ position: at, count: 14, colors: ['#ff7a8a', '#ffb0a0', '#ffd0d8'], spread: 4, size: 0.5, life: 1.7, shape: 2, gravity: -2, radius: 0.9 }, now);
  }

  /** The bell swings, and rings of sound spread from it. */
  private swing(t: number, time: number, middle: THREE.Vector3): void {
    const { bell } = this.parts;
    if (!bell) return;
    bell.rotation.x = 0.045 * Math.sin(time * 1.6) + (t < 0 ? 0 : -1.05 * fade(t, 0.75) * Math.sin(t * 8.5));
    bell.rotation.z = 0.03 * Math.sin(time * 1.1);
    for (let i = 0; i < 4; i++) {
      const k = (t - i * 0.37) / 1.1;
      if (t >= 0 && k > 0 && k < 1) this.kit.glows.add(3, middle, 0.7 + 4.4 * k, '#ffd257', 0.75 * (1 - k) ** 1.5);
    }
  }

  /** The lever leans back, and flips to the front. */
  private pull(t: number, time: number): void {
    const { arm } = this.parts;
    if (!arm) return;
    arm.rotation.x = t < 0 ? -0.55 + 0.02 * Math.sin(time * 2.2) : -0.55 + 1.2 * spring(t / 0.55);
  }

  /** The lock falls down, and the door flies open. */
  private unlock(t: number, time: number): void {
    const { door, latch } = this.parts;
    if (!door || !latch) return;
    const { lock } = this;
    if (t < 0) {
      // Now and then somebody shakes at it.
      const shake = Math.max(0, Math.sin(time * 0.9)) ** 12;
      door.rotation.y = -0.03 * shake * Math.abs(Math.sin(time * 21));
      latch.rotation.z = 0.35 * shake * Math.sin(time * 19);
      return;
    }
    door.rotation.y = -2.05 * spring((t - 0.18) / 0.9);
    // It is part of the door, but falls straight down.
    const drop = Math.min(5 * t * t, 1.24) - 0.3 * hump(t, 0.5, 0.72);
    latch.position.set(lock.x, lock.y - drop, lock.z + 0.9 * Math.min(t, 0.7));
    latch.rotation.set(1.5 * smoothstep(t, 0.2, 0.5), 0, 5 * Math.min(t, 0.5));
    latch.visible = t < 2.5;
  }
}
/** Length of the rope from which a cage hangs. */
const ROPE = 9;
/** Dies away after a hit. */
const fade = (t: number, speed: number): number => (t < 0 ? 0 : Math.exp(-t * speed));

/** A post, from the ground up to y = 0. */
function stilt(high: number, radius: number): THREE.Mesh {
  const g = new THREE.CylinderGeometry(radius * 0.92, radius, high, 10, 1);
  const count = g.getAttribute('position').count;
  const uv = g.getAttribute('uv');
  for (let i = 0; i < count; i++) uv.setXY(i, uv.getX(i) * radius * 6.28, uv.getY(i) * high);
  const brown = new THREE.Color('#9a6c44');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => brown.toArray()).flat()), 3));
  const mesh = new THREE.Mesh(g, surface('wood'));
  mesh.position.y = -high / 2 + 0.04;
  return mesh;
}

// ------------------------------------------------------------------------------- all of a round

export class Traps {
  readonly group = new THREE.Group();
  private readonly kit: Kit;
  private readonly ways: { way: Way; group: THREE.Group; all: { s: number; thing: Contraption }[]; traps: (Snare | Crate)[] }[];

  constructor(assets: Assets, round: Round, hooks: TrapHooks) {
    const kit: Kit = { ...hooks, workshop: new Workshop(assets, hooks.season, hooks.shadow), bits: new Bits(), glows: new Glows(), round };
    this.kit = kit;
    this.group.add(kit.bits.mesh, kit.glows.mesh);
    this.ways = round.ways.map((way) => {
      const group = new THREE.Group();
      const all: { s: number; thing: Contraption }[] = [];
      const put = <T extends Contraption>(thing: T, s: number, x: number, y: number): T => {
        place(thing.root, way.land.path, s, x, y);
        thing.root.updateMatrixWorld(true);
        group.add(thing.root);
        all.push({ s, thing });
        return thing;
      };
      const traps = way.traps.map((trap) => put(trap.look === 'net' ? new Snare(kit, trap) : new Crate(kit, trap), trap.s, trap.x, trap.y));
      for (const room of way.covers) {
        if (!(room.look in COVERS)) continue;
        const cover = put(new Hideout(kit, room), room.s, room.x, room.low + 0.6);
        // Her eyes look at the camera, wherever the cover looks.
        group.add(cover.eyes.mesh);
      }
      for (const each of way.switches) {
        if (!(each.look in TARGET)) continue;
        const floor = way.land.floor(each.s, each.x, each.y, 0, 0.3, 0.5, { y: 0, solid: null })?.y ?? each.y - 1.5;
        put(new Trigger(kit, each, floor), each.s, each.x, floor);
      }
      this.group.add(group);
      return { way, group, all, traps };
    });
  }

  update(dt: number, camera: THREE.Camera): void {
    const { kit } = this;
    const { round, glows, bits } = kit;
    const time = G.uTime.value;
    veil.value.setFromMatrixPosition(camera.matrixWorld).add(BESIDE);
    glows.begin();
    for (const { way, group, all } of this.ways) {
      group.visible = way === round.current;
      if (!group.visible) continue;
      for (const { s, thing } of all) {
        thing.root.visible = s > round.body.s - 40 && s < round.body.s + VIEW;
        if (thing.root.visible) thing.update(dt, time, camera);
      }
    }
    glows.end();
    bits.update();
  }

  /** She hangs in a net: her figure belongs so far above the ground. */
  get lift(): number {
    const here = this.ways.find(({ way }) => way === this.kit.round.current);
    return Math.max(0, ...(here?.traps ?? []).map((trap) => trap.lift));
  }

  /** A trap holds her: whoever draws the nets of the hunters does not need to draw one. */
  get holds(): boolean {
    return this.kit.round.current.traps.some((trap) => trap.holds);
  }

  dispose(): void {
    this.kit.glows.dispose();
    this.kit.bits.dispose();
    this.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (!node.geometry.userData.shared) node.geometry.dispose();
      if (node.material.type === 'ShaderMaterial' && node.material.name === '') node.material.dispose();
    });
    this.group.removeFromParent();
  }
}
