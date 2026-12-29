import * as THREE from 'three';

import type { Assets } from '../assets';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { clamp, damp, type FoePose, lerp, put, Rig, smoothstep, Spring, stand, TAU, v3 } from './foes-kit';
import type { BodyWish } from './foes-men';
import { Nimrod } from './nimrod';

/**
 * The Veverkolap, Nimrod's machine for catching squirrels: half sledge, half locomotive, all of it from the scrap yard. A gramophone horn
 * sucks, butterfly nets turn, a lamp rolls its eye, and he sits on top of it in an armchair. With every blow more of it hangs loose, and
 * in the end it falls apart, slowly enough for everybody to see how.
 */

export interface MachinePose {
  /** Units per second over the ground. */
  drive: number;
  /** How fast the nets turn, and how hard the horn sucks, 0 to 1. */
  arms: number;
  suck: number;
  /** Shaken by a blow, 1 = just now, falling to 0. */
  hurt: number;
  /** 0 = as good as new, 4 = a heap of scrap. */
  damage: number;
  /** What Nimrod does up there; `gaze` in the space of the machine. */
  driver: FoePose;
}

/** Radius of the wheels, and full speed of the nets in radians per second. */
const WHEEL = 1.12;
const SAILS = 5.2;
/** The knob at the end of a lever, and where he sits, counted from the armchair. */
const KNOB = v3(0, 1.21, -0.08);
const SEAT = v3(0, -0.375, 0.05);
const PULL = 24;

// ------------------------------------------------------------------------------------------------- the driver

/** Nimrod at the levers. */
class Driver extends Nimrod {
  /** Where the knobs are, in his own space. */
  readonly knobs = [v3(), v3()] as const;
  /** How hard he is thrown about, and how far the levers are pulled. */
  shaken = 0;
  /** 1 = the levers are gone. */
  lost = 0;

  protected override wish(pose: FoePose, w: BodyWish, t: number): void {
    const [left, right] = this.hands;
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    super.wish({ ...pose, speed: 0, mode: SEATED[pose.mode] ?? pose.mode }, w, t);
    // Whatever he does, he does it sitting.
    w.down = 0.8;
    w.fore = w.side = w.turn = 0;
    w.bounce = 0.05 * this.shaken * Math.abs(beat(17));
    this.feet.forEach((foot, i) => {
      foot.move.set((i ? 1 : -1) * 0.05, 0, 0.62);
      foot.heel = 0.1 * Math.max(0, beat(6, i * 2));
      foot.yaw = (i ? -1 : 1) * 0.12;
    });
    for (const [i, hand] of [left, right].entries()) {
      const busy = i === 0 && (pose.mode === 'look' || pose.mode === 'wait' || pose.mode === 'notice');
      hand.hold = 0;
      if (busy) continue;
      this.lever(i, hand);
    }
    if (pose.mode === 'chase' || pose.mode === 'walk' || pose.mode === 'throw' || pose.mode === 'pounce' || pose.mode === 'aim') this.drives(w, pose, t);
    if (pose.mode === 'notice') this.points(w);
    if (pose.mode === 'dizzy' || pose.mode === 'caught') {
      w.lean = 0.1 * beat(2.8);
      w.tilt = 0.12 * beat(2.8, 1);
      w.curl = 0.18;
    }
  }

  private lever(i: number, hand: (typeof this.hands)[number]): void {
    const side = i ? -1 : 1;
    const knob = this.knobs[i] as THREE.Vector3;
    hand.set = 1;
    if (this.lost > 0.5) {
      // Nothing left to pull: his arms hang over those of the chair.
      hand.on = 'root';
      hand.at.set(side * 0.72, 1.28, 0.34);
      hand.bend.set(side, 0.3, -0.8);
      hand.fingers.set(side * 0.1, -0.7, 0.7);
      hand.palm.set(-side, 0, 0);
      hand.fist = 0.2;
      return;
    }
    hand.on = 'root';
    hand.at.copy(knob).add(this.above.set(0, 0.1, -0.12));
    hand.bend.set(side, -0.35, -0.3);
    hand.fingers.set(0, -0.5, 0.85);
    hand.palm.set(0, -0.86, -0.5);
    hand.fist = 0.72;
  }
  private readonly above = v3();

  private drives(w: BodyWish, pose: FoePose, t: number): void {
    const pulls = pose.mode === 'aim' ? 1 : 0;
    w.lean = 0.2 - 0.38 * pulls + 0.05 * Math.sin(t * 5);
    w.curl = 0.12;
    w.tilt = 0.06 * Math.sin(t * 3.1);
    w.twist = 0;
    w.neckX = 0.2;
    w.headX = -0.3;
    w.headY = 0.2 * Math.sin(t * 1.3);
    w.open = 0.7 + 0.28 * Math.sin(t * 9);
    w.jaw = 0.5;
    w.wide = 0.7;
    w.grin = 1;
    w.angry = 0.6;
    w.browL = 0.8;
    w.browR = 0.2;
    w.tash = 0.4 + 0.3 * Math.sin(t * 11);
  }

  /** There she is! */
  private points(w: BodyWish): void {
    const [left] = this.hands;
    left.at.set(0.3, 2.85, 0.85);
    left.bend.set(1, -0.3, 0);
    left.fingers.set(-0.05, 0.12, 1);
    left.palm.set(-0.3, -1, 0);
    left.fist = 0.1;
    w.lean = 0.3;
  }

  protected override loose(dt: number, pose: FoePose, t: number): void {
    super.loose(dt, pose, t);
    // His net is in the machine now.
    this.rig.size('net', 0);
  }

  override update(dt: number, pose: FoePose): void {
    super.update(dt, { ...pose, speed: 0 });
  }
}
/** Standing poses that cannot be done in an armchair. */
const SEATED: Partial<Record<FoePose['mode'], FoePose['mode']>> = { walk: 'chase', throw: 'chase', pounce: 'chase', aim: 'chase', fetch: 'chase', sleep: 'wait' };

// ----------------------------------------------------------------------------------------------- steam and air

const COUNT = 72;

/** Steam and smoke: soft balls that rise, grow and fade. They live in the space of the world. */
class Steam {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly puffs = Array.from({ length: COUNT }, () => ({ at: v3(), speed: v3(), age: 1, life: 1, size: 0, dark: 0 }));
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly looks: THREE.InstancedBufferAttribute;
  private next = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.looks = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPlace', this.place);
    g.setAttribute('aLook', this.looks);
    const material = new THREE.ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace; attribute vec3 aLook;
        varying vec2 vP; varying vec3 vC, vLook; varying float vR;
        void main() {
          vP = position.xy; vC = aPlace.xyz; vLook = aLook; vR = aPlace.w;
          vec4 m = viewMatrix * vec4(aPlace.xyz, 1.0);
          m.xy += position.xy * aPlace.w;
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC, vLook; varying float vR;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        void main() {
          float r = length(vP);
          if (r > 1.0 || vLook.x <= 0.0) discard;
          float n = fbm3(vec3(vP * 1.7 + vLook.z * 13.0, vLook.z * 7.0 + vLook.y * 0.9));
          float body = 1.0 - r + (n - 0.5) * 0.9;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec2 e = vP + (n - 0.5) * 0.8;
          vec3 N = normalize(right * e.x + up * e.y + back * sqrt(max(1.0 - dot(e, e), 0.05)));
          vec3 p = vC + (right * vP.x + up * vP.y) * vR;
          float soft = dot(N, uMoonDir) * 0.5 + 0.5;
          vec3 light = uMoonColor * soft * soft * 0.9 + ambientLight(N) * 1.6 + lampLight(p, N) * 0.7 + 0.12;
          vec3 color = mix(vec3(0.86, 0.84, 0.82), vec3(0.17, 0.15, 0.15), step(0.5, vLook.z)) * (0.75 + 0.4 * n);
          float alpha = smoothstep(0.05, 0.6, body) * smoothstep(1.0, 0.7, r) * vLook.x;
          gl_FragColor = vec4(atmosphere(color * light, p, N), alpha);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }

  /** `dark`: smoke instead of steam. */
  puff(at: THREE.Vector3, speed: THREE.Vector3, size: number, life: number, dark = false): void {
    const puff = this.puffs[this.next] as (typeof this.puffs)[number];
    this.next = (this.next + 1) % COUNT;
    puff.at.copy(at);
    puff.speed.copy(speed);
    puff.age = 0;
    puff.life = life;
    puff.size = size;
    puff.dark = (dark ? 0.5 : 0) + Math.random() * 0.49;
  }

  update(dt: number): void {
    this.puffs.forEach((puff, i) => {
      puff.age += dt / puff.life;
      const on = puff.age < 1;
      if (on) {
        puff.speed.multiplyScalar(Math.exp(-dt * 1.6)).y += dt * 1.5;
        puff.at.addScaledVector(puff.speed, dt);
      }
      const grown = puff.size * (0.35 + 1.15 * Math.sqrt(Math.min(1, puff.age)));
      this.place.setXYZW(i, puff.at.x, puff.at.y, puff.at.z, on ? grown : 0);
      this.looks.setXYZ(i, on ? smoothstep(puff.age, 0, 0.08) * (1 - puff.age) ** 1.3 * 0.9 : 0, puff.age, puff.dark);
    });
    this.place.needsUpdate = this.looks.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Air that rushes into the horn: streaks on a funnel in front of it. */
function funnel(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.CylinderGeometry(3.1, 0.75, 1, 40, 14, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uPower: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying float vZ, vA; uniform float uTime;
      void main() {
        vZ = position.z; vA = atan(position.y, position.x);
        // The funnel turns and is never quite round.
        float r = 1.0 + 0.09 * sin(vA * 3.0 + uTime * 7.0 - vZ * 5.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * r * mix(0.35, 1.0, pow(max(vZ, 0.0), 0.7)), position.z, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vZ, vA; uniform float uTime, uPower; uniform vec3 uMoonColor, uAmbientTop;
      ${GLSL_NOISE}
      void main() {
        float turn = vA + vZ * 1.4 + uTime * 1.2;
        vec3 q = vec3(cos(turn) * 5.5, sin(turn) * 5.5, vZ * 1.3 + uTime * 3.4);
        float streak = smoothstep(0.6, 0.82, noise3(q) * 0.6 + noise3(q * vec3(2.3, 2.3, 1.0) + 7.0) * 0.5);
        float ends = smoothstep(1.0, 0.55, vZ) * smoothstep(0.0, 0.12, vZ);
        vec3 light = uMoonColor * 0.45 + uAmbientTop + 0.25;
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * light, streak * ends * uPower * 0.7);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 13;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------------------- pieces that fall off

interface Fall {
  bone: string;
  /** Seconds after the beginning of the end. */
  after: number;
  speed: readonly [number, number, number];
  /** Turns per second in the air. */
  spin: readonly [number, number, number];
  /** How it lies in the end: turns, and how high its pivot is then. */
  rest: readonly [number, number, number];
  low: number;
}

const FALLS: readonly Fall[] = [
  { bone: 'potlid', after: 0.05, speed: [-2.6, 7.5, 1.5], spin: [1.4, 0.3, 0.8], rest: [0, 0, 0], low: 0.06 },
  { bone: 'plate', after: 0.1, speed: [-3.4, 5, 2.2], spin: [0.9, 0.5, 1.2], rest: [0, 0.4, 0.5], low: -0.02 },
  { bone: 'door', after: 0.35, speed: [0.8, 3, -4.2], spin: [1.1, 0, 0.3], rest: [-1.57, 0, 0.3], low: 0.06 },
  { bone: 'chimney2', after: 0.55, speed: [-2.4, 1.6, 0.3], spin: [0, 0, 0.3], rest: [0.1, 0.5, 1.5], low: 0.24 },
  { bone: 'wheel_l', after: 0.75, speed: [2.9, 1.2, -0.4], spin: [0.9, 0, -0.1], rest: [0, 0.6, -1.5], low: 0.2 },
  { bone: 'wheel_r', after: 0.95, speed: [-2.7, 1.4, 0.5], spin: [1.2, 0, 0.1], rest: [0, -0.4, 1.5], low: 0.2 },
  { bone: 'arms_l', after: 1.15, speed: [2, 2.4, 1.4], spin: [0.7, 0.2, -0.4], rest: [0, 0.3, -1.45], low: 0.3 },
  { bone: 'arms_r', after: 1.3, speed: [-1.8, 2, 1.7], spin: [0.5, -0.2, 0.4], rest: [0, -0.5, 1.45], low: 0.3 },
];

/** One of them on its way. */
class Piece {
  private readonly at = v3();
  private readonly speed = v3();
  private readonly turn = new THREE.Quaternion();
  private readonly end = new THREE.Quaternion();
  private readonly m = new THREE.Matrix4();
  private readonly axis = v3();
  private flying = false;
  /** How often it has touched the ground, and how much it still rattles there. */
  private rattle = 0;

  constructor(
    private readonly rig: Rig,
    private readonly fall: Fall,
  ) {
    this.end.setFromEuler(new THREE.Euler(...fall.rest, 'YXZ'));
    this.axis.set(...fall.spin).multiplyScalar(TAU);
  }

  /** Where it touches the ground for the first time, or null. */
  update(dt: number, since: number): THREE.Vector3 | null {
    const { rig, fall, at, speed, turn, end, m, axis } = this;
    if (since < fall.after) {
      this.flying = false;
      return null;
    }
    if (!this.flying) {
      this.flying = true;
      this.rattle = 0;
      rig.frame(fall.bone, m).decompose(at, turn, SIZE);
      speed.set(...fall.speed);
    }
    speed.y -= PULL * dt;
    at.addScaledVector(speed, dt);
    let hit: THREE.Vector3 | null = null;
    if (at.y < fall.low) {
      at.y = fall.low;
      if (speed.y < -1.5 && this.rattle === 0) hit = at;
      this.rattle = this.rattle || 1;
      speed.y = Math.abs(speed.y) > 1.5 ? -speed.y * 0.36 : 0;
      speed.x *= 0.72;
      speed.z *= 0.72;
    }
    if (this.rattle > 0) {
      // It tips over and settles like a coin on a table.
      turn.slerp(end, 1 - Math.exp(-dt * 5));
      this.rattle = Math.max(0.001, this.rattle - dt * 0.75);
      const left = this.rattle ** 2 * 0.16;
      Q.setFromEuler(E.set(Math.sin(since * 21) * left, 0, Math.cos(since * 21) * left));
      put(rig, fall.bone, at);
      stand(rig, fall.bone, Q.multiply(turn));
      return hit;
    }
    Q.setFromAxisAngle(DIR.copy(axis).normalize(), axis.length() * dt);
    turn.premultiply(Q);
    put(rig, fall.bone, at);
    stand(rig, fall.bone, turn);
    return hit;
  }
}
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const DIR = v3();
const SIZE = v3();

// ------------------------------------------------------------------------------------------------ the whole thing

export class Machine {
  readonly root = new THREE.Group();
  private readonly rig: Rig;
  private readonly driver: Driver;
  private readonly steam = new Steam();
  private readonly air = funnel();
  private readonly pieces: readonly Piece[];
  private readonly clock = Math.random() * 9;
  /** The damage as it is shown; it follows the real one, so that one can see it happen. */
  private broken = 0;
  /** Seconds since it began to fall apart, or -1. */
  private end = -1;
  private roll = 0;
  private sails = 0;
  private sailing = 0;
  private stroke = 0;
  private suck = 0;
  private spill = 0;
  private lastHurt = 0;
  private readonly seat = new Spring(120, 5);
  private readonly rock = new Spring(90, 5);
  private readonly pitch = new Spring(80, 5);
  private readonly nod = new Spring(60, 5);
  private readonly droop = [new Spring(50, 4), new Spring(42, 4), new Spring(36, 3.6)] as const;
  private readonly at = v3();
  private readonly way = v3();
  private readonly m = new THREE.Matrix4();
  private readonly n = new THREE.Matrix4();

  constructor(assets: Assets, shells?: number) {
    this.rig = new Rig(assets, 'hunters', 'machine', { reach: 9, height: 6 });
    this.driver = new Driver(assets, shells);
    this.pieces = FALLS.map((fall) => new Piece(this.rig, fall));
    this.root.name = 'machine';
    this.root.add(this.rig.root, this.air);
    // He sits on the chair and goes wherever that goes.
    this.rig.node('chair').add(this.driver.root);
    this.driver.root.position.copy(SEAT);
  }

  /** Where the lamp is and where the middle of the horn is, in the space of the world. */
  lamp(out: THREE.Vector3): THREE.Vector3 {
    return this.rig.node('lamp').localToWorld(out.set(0, 0, 0.3));
  }

  mouth(out: THREE.Vector3): THREE.Vector3 {
    return this.rig.node('horn').localToWorld(out.set(0, 0.2, 1.3));
  }

  update(dt: number, pose: MachinePose): void {
    const t = G.uTime.value + this.clock;
    // Steam hangs in the air behind it, not on it.
    if (this.root.parent && this.steam.mesh.parent !== this.root.parent) this.root.parent.add(this.steam.mesh);
    this.breaks(dt, pose);
    const whole = this.end < 0 ? 1 : 0;
    this.blow(pose);
    this.frame(dt, pose, t, whole);
    this.boiler(dt, pose, t, whole);
    this.trunk(dt, pose, t, whole);
    this.lampEye(dt, pose, t, whole);
    this.nets(dt, pose, t, whole);
    this.wrecks(dt, t);
    this.falling(dt);
    this.drive(dt, pose);
    this.puffs(dt, pose, whole);
    this.steam.update(dt);
  }

  private breaks(dt: number, { damage }: MachinePose): void {
    this.broken = damage < this.broken ? damage : Math.min(damage, this.broken + dt * 2.2);
    if (this.broken < 3.5) this.end = -1;
    else this.end = this.end < 0 ? 0 : this.end + dt;
  }

  /** Every new blow goes through all springs. */
  private blow({ hurt }: MachinePose): void {
    if (hurt > this.lastHurt + 0.2) {
      this.seat.push(4.5);
      this.rock.push(Math.random() < 0.5 ? 2.2 : -2.2);
      this.pitch.push(-1.8);
      this.nod.push(5);
      for (const spring of this.droop) spring.push(3);
    }
    this.lastHurt = hurt;
  }

  /** How far a stage of the damage is reached. */
  private stage(n: number): number {
    return smoothstep(this.broken, n - 1, n - 0.2);
  }

  private frame(dt: number, { drive, hurt }: MachinePose, t: number, whole: number): void {
    const { rig } = this;
    this.roll += (drive * dt) / WHEEL;
    const bumps = clamp(Math.abs(drive) / 6, 0, 1) * whole;
    const limp = this.stage(3) * whole;
    // One wheel is not round any more.
    const egg = limp * 0.12 * Math.max(0, Math.sin(this.roll + 1));
    const shake = (0.012 + 0.04 * hurt) * whole;
    const side = this.rock.to(0.03 * bumps * Math.sin(t * 5.3) + egg * 0.5, dt);
    const nose = this.pitch.to(0.025 * bumps * Math.sin(t * 7.1), dt);
    const fallen = smoothstep(this.end, 0.8, 1.15);
    rig.shift('frame', 0, 0.05 * bumps * Math.abs(Math.sin(t * 6.1)) + egg + shake * Math.sin(t * 47) - 0.42 * fallen, 0);
    rig.turn('frame', nose - 0.1 * fallen, 0, side + 0.07 * fallen);
    if (whole) {
      for (const [n, sign] of [['l', 1], ['r', -1]] as const) {
        const sick = n === 'r' ? limp : 0;
        rig.shift(`wheel_${n}`, sign * 0.05 * sick, 0, 0);
        rig.turn(`wheel_${n}`, this.roll, 0, 0);
        rig.node(`wheel_${n}`).rotation.set(this.roll, 0.13 * sick * Math.sin(this.roll), -sign * (0.12 * sick + 0.1 * sick * Math.cos(this.roll)), 'YZX');
      }
    }
    rig.turn('runner_l', 0, 0.16 * limp + 0.3 * fallen, 0.1 * limp);
    rig.turn('runner_r', 0, -0.3 * fallen, -0.12 * fallen);
  }

  private boiler(dt: number, { drive, suck, hurt }: MachinePose, t: number, whole: number): void {
    const { rig } = this;
    // The pump beats faster the more is asked of it.
    const work = whole * (0.55 + 0.1 * Math.abs(drive) + 0.9 * suck);
    this.stroke += dt * work * 1.35;
    const beat = Math.sin(this.stroke * TAU);
    const pressed = 0.5 + 0.5 * beat;
    rig.turn('pump_a', 0, 0, 0.15 * pressed);
    rig.turn('pump_b', 0, 0, -0.15 * pressed);
    const swell = 1 + (0.012 + 0.02 * this.stage(2)) * beat * whole;
    rig.size('boiler', swell, swell, 1);
    const crooked = 0.05 * this.stage(3) + 0.07 * smoothstep(this.end, 1, 1.4);
    rig.turn('boiler', 0.012 * beat, 0.02 * hurt * Math.sin(t * 31), crooked + 0.012 * Math.sin(t * 23) * whole);
    this.chimney(beat, t, whole);
    this.armchair(dt, t, beat, drive);
    for (const [name, lag] of [['needle_a', 0], ['needle_b', 1.7]] as const) {
      const mad = this.stage(1) * whole;
      rig.turn(name, 0, 0, -0.9 + 1.4 * suck + 0.5 * beat + 0.1 * Math.sin(t * 29 + lag) + mad * (1.2 * Math.sin(t * 6 + lag) + this.stage(3) * t * 9));
    }
    const pull = 0.22 * Math.sin(t * 2.3) * whole;
    rig.turn('lever_l', pull + 0.22 * suck, 0, 0.05 * Math.sin(t * 19) + 0.5 * smoothstep(this.end, 0.4, 0.7));
    rig.turn('lever_r', -pull + 0.02 * drive, 0, 0.05 * Math.sin(t * 17) - 0.6 * smoothstep(this.end, 0.5, 0.8));
  }

  private chimney(beat: number, t: number, whole: number): void {
    const { rig } = this;
    const bent = this.stage(2);
    // It swallows before every puff.
    rig.size('chimney1', 1 - 0.05 * beat * whole, 1 + 0.05 * beat * whole, 1 - 0.05 * beat * whole);
    rig.turn('chimney1', 0.03 * Math.sin(t * 9), 0, 0.03 * Math.sin(t * 7) + 0.1 * bent);
    if (!whole) return;
    rig.shift('chimney2');
    rig.turn('chimney2', 0.25 * bent + 0.05 * Math.sin(t * 8.3), 0, 0.5 * bent + 0.28 * this.stage(3) + 0.05 * Math.sin(t * 6.7) * (1 + bent));
    // The lid dances on the steam.
    const hop = Math.max(0, beat) ** 2 * (0.22 + 0.2 * bent);
    rig.shift('potlid', -0.05 * hop, hop, 0);
    rig.turn('potlid', 0.5 * hop * Math.sin(t * 13), 0, 0.5 * hop * Math.cos(t * 11));
  }

  /** It hops on its spring, and in the end that has the last word. */
  private armchair(dt: number, t: number, beat: number, drive: number): void {
    const { rig, end } = this;
    const ride = clamp(Math.abs(drive) / 6, 0, 1);
    const hop = this.seat.to(0.02 * beat + 0.07 * ride * Math.sin(t * 6.1 + 0.8), dt);
    // Up into the air, and down again onto the heap.
    const up = end > 1.45 ? 5.2 * Math.max(0, bounce(end - 1.45)) : 0;
    const wobble = end > 1.45 ? 0.32 * Math.exp(-(end - 1.45) * 0.9) * Math.sin((end - 1.45) * 7) : 0;
    const lean = this.stage(3);
    rig.shift('chair', 0.05 * lean, clamp(hop, -0.32, 0.6) + up, 0);
    rig.turn('chair', 0.05 * Math.sin(t * 6.1) * ride + wobble * 0.6, 0, 0.13 * lean + 0.04 * Math.sin(t * 4.3) * (1 + lean) + wobble);
  }

  private trunk(dt: number, { suck, driver }: MachinePose, t: number, whole: number): void {
    const { rig, air } = this;
    this.suck = damp(this.suck, suck * whole, 6, dt);
    const s = this.suck;
    // The horn looks for her.
    const aim = driver.gaze ? clamp(Math.atan2(driver.gaze.x, driver.gaze.z), -0.8, 0.8) : 0.35 * Math.sin(t * 0.9) * whole;
    const limp = 0.5 * this.stage(3) + 0.7 * (1 - whole);
    this.droop.forEach((spring, i) => {
      const down = spring.to(limp * (0.5 - 0.1 * i) - 0.05 * s + 0.03 * Math.sin(t * 2.7 - i), dt);
      rig.turn(`neck${i + 1}`, down * 0.62, aim * 0.3 + 0.05 * Math.sin(t * 1.9 - i * 0.7), 0);
    });
    // What it swallows runs through it as a lump.
    const lump = (i: number): number => 1 + s * 0.16 * Math.max(0, Math.sin(t * 11 + i * 1.5)) ** 2;
    let before = 1;
    for (let i = 3; i > 0; i--) {
      const own = lump(i);
      rig.size(`neck${4 - i}`, own / before, own / before, 1 + 0.1 * s);
      before = own;
    }
    rig.turn('horn', -limp * 0.35 + 0.05 * Math.sin(t * 23) * s, aim * 0.25, 0.06 * Math.sin(t * 17) * s);
    const wide = (1 + 0.06 * s * Math.sin(t * 19)) / before;
    rig.size('horn', wide, wide, 1 + 0.05 * s * Math.sin(t * 19 + 1.5));
    air.visible = s > 0.02;
    if (!air.visible) return;
    rig.frame('horn', this.m).decompose(this.at, air.quaternion, this.way);
    air.position.copy(this.at.set(0, 0.2, 1.2).applyMatrix4(this.m));
    air.rotation.x -= 0.16;
    air.scale.set(1, 1, 6.5);
    (air.material.uniforms.uPower as THREE.IUniform<number>).value = s;
  }

  /** Curious, angry, tired: all of it with one lid. */
  private lampEye(dt: number, { driver, hurt, suck }: MachinePose, t: number, whole: number): void {
    const { rig } = this;
    const loose = this.stage(1);
    const nod = this.nod.to(0, dt);
    const yaw = driver.gaze ? clamp(Math.atan2(driver.gaze.x, driver.gaze.z), -1, 1) : 0.5 * Math.sin(t * 0.8) * whole;
    const pitch = driver.gaze ? clamp(-Math.atan2(driver.gaze.y - 3.3, driver.gaze.z), -0.5, 0.7) : 0.1;
    const dead = smoothstep(this.end, 2, 2.6);
    rig.turn('stalk', 0.05 * nod + 0.05 * Math.sin(t * 5) + 0.35 * dead, 0, 0.16 * loose);
    rig.turn('lamp', pitch + 0.12 * nod + 0.7 * dead, yaw, 0.32 * loose + 0.06 * Math.sin(t * 7) * (1 + 2 * loose));
    const blink = Math.sin(t * 0.83) > 0.996 ? 1 : 0;
    const shut = lerp(-0.55 + 0.45 * suck, 1.15, Math.max(blink, dead)) - 0.6 * hurt + 0.35 * this.stage(3) * whole;
    rig.turn('lamp_lid', damp(rig.node('lamp_lid').rotation.x, shut, 16, dt));
  }

  private nets(dt: number, { arms }: MachinePose, t: number, whole: number): void {
    const { rig } = this;
    this.sailing = damp(this.sailing, arms * whole, 2.6, dt);
    this.sails += this.sailing * SAILS * dt;
    if (!whole) return;
    for (const [n, sign] of [['l', 1], ['r', -1]] as const) {
      const sick = n === 'r' ? this.stage(2) : this.stage(3);
      const angle = this.sails * (1 - 0.35 * sick) * (sign > 0 ? 1 : 1.13) + 0.35 * sick * Math.sin(this.sails * 2);
      rig.shift(`arms_${n}`, 0, -0.18 * sick, 0);
      rig.node(`arms_${n}`).rotation.set(angle, 0, -sign * (0.24 * sick + 0.04 * Math.sin(t * 8)), 'ZXY');
      for (let k = 0; k < 3; k++) {
        // The nets bend back against the wind; a broken one flaps.
        const flap = sick > 0.5 && k === 1 ? 0.9 * Math.sin(this.sails * 1.7) : 0;
        rig.turn(`net_${n}${k}`, -0.34 * this.sailing + 0.06 * Math.sin(t * 9 + k * 2) + flap, 0, 0);
      }
    }
  }

  /** Springs, a plate that hangs on one nail, and a cuckoo that was asleep. */
  private wrecks(dt: number, t: number): void {
    const { rig } = this;
    const [one, two, three] = [this.stage(1), this.stage(2), this.stage(3)];
    const whole = this.end < 0;
    const jiggle = Math.sin(t * 15);
    rig.size('coil_a', one > 0.02 ? 1 : 0, one * (1 + 0.12 * jiggle), one > 0.02 ? 1 : 0);
    rig.turn('coil_a', 0.2 * Math.sin(t * 6), 0, 0.25 * Math.sin(t * 7.3));
    rig.size('coil_b', two);
    rig.turn('coil_b', 0.2 * Math.sin(t * 5.1), 0.2 * Math.sin(t * 6.3), 0.12 * jiggle);
    if (whole) {
      rig.shift('plate', -0.05 * one, 0.06 * one, 0);
      rig.turn('plate', -0.25 * one + 0.12 * one * Math.sin(t * 8), 0, 0.55 * one + 0.2 * one * Math.abs(Math.sin(t * 5.7)));
      rig.shift('door');
      rig.turn('door', 0, -(1.3 + 0.35 * Math.sin(t * 3.7)) * three, 0);
    }
    // The cuckoo: every few seconds, and once more when all is quiet.
    const last = this.end > 3.3 ? this.end - 3.3 : -1;
    const calls = whole ? two * during2((t % 4.6) / 1.1) : last > 0 ? Math.min(1, last * 6) : 0;
    this.spill = damp(this.spill, calls, calls > this.spill ? 26 : 9, dt);
    const out = this.spill;
    rig.turn('hatch', 0, 2.1 * smoothstep(out, 0.02, 0.2), 0);
    rig.size('spiral', out > 0.02 ? 1 : 0, out > 0.02 ? 1 : 0, out);
    rig.size('cuckoo', out > 0.02 ? 1.25 : 0);
    rig.shift('cuckoo', 0.03 * Math.sin(t * 19) * out, 0.05 * Math.sin(t * 23) * out, 0.5 * out);
    rig.turn('cuckoo', 0.35 * Math.max(0, Math.sin(t * 9)) * out, 0.3 * Math.sin(t * 4), 0);
    rig.turn('clock', 0, 0, 0.12 * two + 0.25 * smoothstep(this.end, 1.2, 1.6));
  }

  private falling(dt: number): void {
    if (this.end < 0) return;
    for (const piece of this.pieces) {
      const hit = piece.update(dt, this.end);
      if (!hit) continue;
      this.root.localToWorld(this.at.copy(hit));
      for (let i = 0; i < 3; i++) this.steam.puff(this.at, this.way.set((Math.random() - 0.5) * 4, 0.6, (Math.random() - 0.5) * 4), 0.7, 1.1);
    }
  }

  private drive(dt: number, { driver, hurt, drive }: MachinePose): void {
    const { rig, m, n } = this;
    const him = this.driver;
    rig.frame('chair', n).invert();
    for (const [i, name] of (['lever_l', 'lever_r'] as const).entries()) {
      (him.knobs[i] as THREE.Vector3).copy(KNOB).applyMatrix4(rig.frame(name, m)).applyMatrix4(n).sub(SEAT);
    }
    him.lost = smoothstep(this.end, 0.4, 0.5);
    him.shaken = Math.max(hurt, clamp(Math.abs(drive) / 8, 0, 1) * 0.6);
    const gaze = driver.gaze ? this.at.copy(driver.gaze).applyMatrix4(n).sub(SEAT) : undefined;
    him.update(dt, { ...driver, gaze });
  }

  private puffs(dt: number, { hurt }: MachinePose, whole: number): void {
    const { rig, steam, at, way } = this;
    const world = (bone: string, x: number, y: number, z: number): THREE.Vector3 => rig.node(bone).localToWorld(at.set(x, y, z));
    const chance = (perSecond: number): boolean => Math.random() < perSecond * dt;
    if (whole) {
      // One puff for each beat of the pump.
      const beat = Math.sin(this.stroke * TAU);
      if (beat > 0.2 && chance(9)) steam.puff(world('potlid', 0, -0.05, 0), way.set((Math.random() - 0.5) * 0.8, 2.2, (Math.random() - 0.5) * 0.8), 0.5 + 0.3 * Math.random(), 1.9, this.stage(3) > 0.5 && Math.random() < 0.5);
      if (chance(16 * this.stage(1))) steam.puff(world('boiler', -0.56, 1.52, 0.55), way.set(-1.9, 2.6, 0.4), 0.3, 0.8);
      if (chance(16 * this.stage(2))) steam.puff(world('chimney1', 0, 1.2, 0), way.set(1.4, 1, 1.2), 0.42, 1.0, true);
      if (chance(18 * this.stage(3))) steam.puff(world('boiler', 0.9, 1.1, -0.45), way.set(3.4, 1.0, 0), 0.34, 0.7);
      if (hurt > 0.6 && chance(40)) steam.puff(world('boiler', (Math.random() - 0.5) * 2, 1.4, (Math.random() - 0.5) * 2), way.set((Math.random() - 0.5) * 5, 2, (Math.random() - 0.5) * 5), 0.5, 0.9);
      return;
    }
    // One great sigh, then only a thread of smoke.
    const sigh = during2(this.end / 2.4);
    if (chance(46 * sigh)) steam.puff(world('boiler', (Math.random() - 0.5) * 2.4, 0.9 + Math.random(), (Math.random() - 0.5) * 2.6), way.set((Math.random() - 0.5) * 6, 1.4, (Math.random() - 0.5) * 6), 0.9, 1.7, Math.random() < 0.3);
    if (this.end > 2.4 && chance(5)) steam.puff(world('chimney1', 0, 1.25, 0), way.set(0.2, 1.3, 0), 0.4, 2.2, true);
  }

  dispose(): void {
    this.driver.dispose();
    this.steam.dispose();
    this.air.geometry.dispose();
    this.air.material.dispose();
    this.rig.dispose();
    this.root.removeFromParent();
  }
}

/** 0 at both ends of 0 to 1, and 1 in between. */
const during2 = (k: number): number => (k <= 0 || k >= 1 ? 0 : smoothstep(k, 0, 0.12) * (1 - smoothstep(k, 0.75, 1)));

/** Height of something that jumps so high as 1 and comes down three times, each time lower. */
function bounce(t: number): number {
  let time = t;
  let high = 1;
  for (let i = 0; i < 4; i++) {
    const half = Math.sqrt((2 * high * 5.2) / PULL);
    if (time < 2 * half) return high * (1 - ((time - half) / half) ** 2);
    time -= 2 * half;
    high *= 0.24;
  }
  return 0;
}
