import * as THREE from 'three';

import type { Flight } from '../game/flight';
import type { Challenge, Entity, FlightEvent, Option } from '../game/types';
import type { Lang, Text } from '../learn/types';
import type { Assets } from './assets';
import { Drops } from './drops';
import type { Debris, Flash, Sparks } from './effects';
import { dressActor } from './film';
import { Dust, Flock } from './flock';
import { G, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { type HazardHooks, Hazards } from './hazards';
import { figureLabel, label, lampMaterial, signMaterial } from './labels';
import { place } from './place';

/**
 * Everything the hero meets: stars, swarms, drops, things along the way (see hazards.ts), and the actors
 * of the challenges (captains with lanterns, swarms with lanterns, gates, the number lock).
 */

export { filmMaterial } from './film';
export { place } from './place';

/** The words over the two tunnels. */
const SIGNS: Readonly<Record<string, Text>> = { ANO: { cs: 'ANO', en: 'YES' }, NE: { cs: 'NE', en: 'NO' } };
const UP = new THREE.Vector3(0, 1, 0);
// ------------------------------------------------------------------------------- lanterns

type LanternState = 'lit' | 'free' | 'dead' | 'dark';

/** A lantern with a number or a short text, alone or carried by an insect. */
class Lantern {
  readonly group = new THREE.Group();
  private readonly lamp = lampMaterial();
  private readonly sign: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly halo: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private state: LanternState = 'lit';
  private light = 1;
  private grey = 0;
  private sharp = 1;
  private readonly normal = new THREE.Vector3();

  constructor(assets: Assets) {
    const model = dressActor(assets.clone('lantern_number'), this.lamp);
    model.position.set(0, 0, 0);
    this.group.add(model);
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), signMaterial());
    this.sign.renderOrder = 30;
    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uColor: { value: new THREE.Color('#ffb24a') }, uAlpha: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vP; uniform vec3 uColor; uniform float uAlpha; void main() { float r = length(vP); gl_FragColor = vec4(uColor * pow(max(1.0 - r, 0.0), 2.2) * uAlpha, 1.0); }`,
      }),
    );
    this.halo.renderOrder = 20;
    this.group.add(this.sign, this.halo);
  }

  /** `large`: how much larger a plate is than usual. */
  set(option: Option, lang: Lang, dark: boolean, large = 1): void {
    const long = option.label.length > 3 || option.label.includes('_') || (option.label.length === 0 && !!option.figure);
    const made = option.figure && option.label.length === 0 ? figureLabel(option.figure, lang) : label(option.label, long ? 'plate' : 'lantern');
    const material = this.sign.material;
    (material.uniforms.tMap as THREE.IUniform).value = made.texture;
    const height = long ? 1.32 * large : 1.55;
    this.sign.scale.set(height * made.aspect, height, 1);
    this.state = dark ? 'dark' : 'lit';
    this.light = dark ? 0.1 : 1;
    this.grey = 0;
    this.sharp = dark ? 0 : 1;
  }

  turn(state: LanternState): void {
    this.state = state;
  }

  /** How wide the writing is, with its plate. */
  get wide(): number {
    return this.sign.scale.x;
  }

  update(dt: number, camera: THREE.Camera, target: boolean): void {
    const wanted = { lit: target ? 1.16 : 0.92, free: 2.6, dead: 0.25, dark: 0.12 }[this.state];
    this.light = THREE.MathUtils.damp(this.light, wanted, 9, dt);
    this.grey = THREE.MathUtils.damp(this.grey, this.state === 'dead' ? 1 : 0, 8, dt);
    this.sharp = THREE.MathUtils.damp(this.sharp, this.state === 'dark' || this.state === 'free' ? 0 : 1, 8, dt);
    const u = this.lamp.uniforms as Record<string, THREE.IUniform>;
    (u.uLight as THREE.IUniform).value = this.light;
    (u.uGrey as THREE.IUniform).value = this.grey;
    if (this.state === 'free') (u.uHeart as THREE.IUniform<THREE.Color>).value.lerp(MOONLIGHT, Math.min(1, dt * 8));
    else (u.uHeart as THREE.IUniform<THREE.Color>).value.lerp(CANDLE, Math.min(1, dt * 8));
    const s = this.sign.material.uniforms as Record<string, THREE.IUniform>;
    (s.uAlpha as THREE.IUniform).value = this.sharp;
    (s.uGrey as THREE.IUniform).value = this.grey;
    const h = this.halo.material.uniforms as Record<string, THREE.IUniform>;
    (h.uAlpha as THREE.IUniform).value = this.light * 0.34 * (1 - this.grey);
    // The writing always faces the camera and lies in front of the globe.
    this.group.updateWorldMatrix(true, false);
    this.group.getWorldQuaternion(quaternion).invert();
    this.sign.quaternion.copy(quaternion).multiply(camera.quaternion);
    this.halo.quaternion.copy(this.sign.quaternion);
    this.group.localToWorld(this.normal.set(0, -1.22, 0));
    this.normal.subVectors(camera.position, this.normal).normalize().applyQuaternion(quaternion);
    this.sign.position.set(0, -1.22, 0).addScaledVector(this.normal, 1.0);
    this.halo.position.set(0, -1.22, 0).addScaledVector(this.normal, -0.6);
    this.halo.scale.setScalar(2.7);
  }

  centre(out: THREE.Vector3): THREE.Vector3 {
    return this.group.localToWorld(out.set(0, -1.22, 0));
  }
}
const quaternion = new THREE.Quaternion();
const MOONLIGHT = new THREE.Color('#e4f1ff');
const CANDLE = new THREE.Color('#fff0b8');

/** One answer that can be struck: how it looks is up to the subclass. */
abstract class Target {
  readonly root = new THREE.Group();
  /** Seconds since it was struck, or -1. */
  protected gone = -1;
  protected good = false;
  busy = false;
  /** Smaller than 1 where many have to stand side by side. */
  size = 1;
  protected readonly random = Math.random() * 10;

  abstract show(option: Option, lang: Lang, hidden: boolean): void;
  abstract animate(dt: number, t: number, camera: THREE.Camera, target: boolean, solved: boolean): void;
  abstract heart(out: THREE.Vector3): THREE.Vector3;

  struck(good: boolean): void {
    this.gone = 0;
    this.good = good;
  }

  /** Others leave when the challenge is over. */
  leave(): void {
    if (this.gone < 0) {
      this.gone = 0;
      this.good = false;
    }
  }
}

class Captain extends Target {
  private static turn = 0;
  private readonly bodies: THREE.Object3D[] = [];
  private readonly lantern: Lantern;
  private readonly holder = new THREE.Group();
  private head: THREE.Object3D | undefined;
  private belly: THREE.Object3D | undefined;
  private readonly drift = new THREE.Vector3();
  private laugh = 0;
  /** Smaller than 1 with a long word: swaying, two of them would touch. */
  private sway = 1;

  constructor(assets: Assets) {
    super();
    for (const tag of ['a', 'b', 'c']) {
      const body = dressActor(assets.clone(`captain_${tag}`));
      body.position.set(0, 0, 0);
      body.visible = false;
      this.bodies.push(body);
      this.holder.add(body);
    }
    this.lantern = new Lantern(assets);
    this.lantern.group.position.set(0, -0.52, 0.66);
    this.lantern.group.scale.setScalar(0.98);
    this.holder.add(this.lantern.group);
    this.holder.scale.setScalar(1.42);
    this.root.add(this.holder);
  }

  show(option: Option, lang: Lang): void {
    const k = Captain.turn++ % 3;
    this.bodies.forEach((b, i) => (b.visible = i === k));
    const tag = 'abc'[k] as string;
    const body = this.bodies[k] as THREE.Object3D;
    this.head = body.getObjectByName(`captain_${tag}_head`);
    this.belly = body.getObjectByName(`captain_${tag}_belly`);
    this.lantern.set(option, lang, false);
    this.lantern.group.visible = true;
    this.sway = 1 - 0.75 * THREE.MathUtils.smoothstep(this.lantern.wide, 3, 4);
    this.gone = -1;
    this.laugh = 0;
    this.drift.set(0, 0, 0);
    this.holder.rotation.set(0, 0, 0);
    this.holder.position.set(0, 0, 0);
    this.root.visible = true;
  }

  override struck(good: boolean): void {
    super.struck(good);
    this.lantern.turn(good ? 'free' : 'dead');
    if (!good) this.laugh = 1;
    this.drift.set((Math.random() - 0.5) * 14, 9 + Math.random() * 5, -10);
  }

  taunt(): void {
    this.laugh = 1;
  }

  heart(out: THREE.Vector3): THREE.Vector3 {
    return this.lantern.centre(out);
  }

  animate(dt: number, t: number, camera: THREE.Camera, target: boolean, solved: boolean): void {
    const q = t + this.random;
    this.laugh = Math.max(0, this.laugh - dt * 0.8);
    const jolly = Math.sin(t * 24) * this.laugh;
    this.holder.position.set(Math.sin(q * 1.3) * 0.22 * this.sway, 2.72 + Math.sin(q * 2.1) * 0.28 + Math.abs(jolly) * 0.2, 0);
    this.holder.rotation.z = Math.sin(q * 1.1) * 0.07 * this.sway;
    this.holder.rotation.x = 0.05 + (target ? 0.08 : 0);
    if (this.head) this.head.rotation.set(jolly * 0.16 - (target ? 0.1 : 0), Math.sin(q * 0.7) * 0.3, Math.sin(q * 0.9) * 0.08);
    if (this.belly) this.belly.rotation.x = Math.sin(q * 3.1) * 0.07 + jolly * 0.1;
    this.lantern.group.rotation.set(Math.sin(q * 1.9) * 0.08, 0, Math.sin(q * 1.6) * 0.1 * this.sway);
    const grow = target ? 1.1 : 1;
    this.holder.scale.setScalar(THREE.MathUtils.damp(this.holder.scale.x, 1.42 * grow, 10, dt));
    this.lantern.update(dt, camera, target || solved);
    if (this.gone >= 0) {
      this.gone += dt;
      const g = this.gone;
      if (this.good) {
        this.lantern.group.visible = g < 0.12;
        this.holder.rotation.z += g * 9;
        this.holder.position.addScaledVector(this.drift, g * g * 1.6 + g * 0.4);
      } else {
        const wait = Math.max(0, g - 0.75);
        this.holder.position.addScaledVector(this.drift, wait * wait * 2.2);
        this.holder.rotation.z += wait * 2;
      }
      if (g > 2.2) this.root.visible = false;
    }
  }
}

/** A single mosquito (or nobody, for sequences) with a smaller lantern. */
class Carrier extends Target {
  readonly lantern: Lantern;
  private readonly bug: THREE.Object3D | null;
  private readonly holder = new THREE.Group();
  hidden = false;

  constructor(assets: Assets, withBug: boolean, private readonly scale: number) {
    super();
    this.lantern = new Lantern(assets);
    this.holder.add(this.lantern.group);
    this.bug = withBug ? dressActor(assets.clone('mosquito')) : null;
    if (this.bug) {
      this.bug.position.set(0, 0.42, 0.1);
      this.bug.scale.setScalar(2.1);
      this.holder.add(this.bug);
    }
    this.holder.scale.setScalar(scale);
    this.root.add(this.holder);
  }

  show(option: Option, lang: Lang, hidden: boolean): void {
    // A word has more letters than a number has digits, and in a swarm it is far away.
    this.lantern.set(option, lang, hidden, /\p{L}{2}|_/u.test(option.label) && !/^\d/.test(option.label) ? 1.4 : 1);
    this.hidden = hidden;
    this.gone = -1;
    this.lantern.group.visible = true;
    this.root.visible = true;
    this.holder.position.set(0, 0, 0);
    this.holder.rotation.set(0, 0, 0);
  }

  reveal(): void {
    this.hidden = false;
    if (this.gone < 0) this.lantern.turn('lit');
  }

  override struck(good: boolean): void {
    super.struck(good);
    this.lantern.turn(good ? 'free' : 'dead');
  }

  heart(out: THREE.Vector3): THREE.Vector3 {
    return this.lantern.centre(out);
  }

  animate(dt: number, t: number, camera: THREE.Camera, target: boolean, solved: boolean): void {
    const q = t * 1.1 + this.random;
    this.holder.position.set(Math.sin(q * 1.4) * 0.25, 1.22 * this.scale + Math.sin(q * 2.2) * 0.22, 0);
    this.holder.rotation.z = Math.sin(q * 1.7) * 0.1;
    this.holder.scale.setScalar(THREE.MathUtils.damp(this.holder.scale.x, this.scale * (target ? 1.16 : 1), 11, dt));
    this.lantern.update(dt, camera, target || solved);
    if (this.gone >= 0) {
      this.gone += dt;
      if (this.good) {
        this.holder.scale.setScalar(Math.max(0.001, this.scale * (1 + this.gone * 2) * (1 - this.gone / 0.22)));
        if (this.gone > 0.22) this.root.visible = false;
      } else {
        const w = Math.max(0, this.gone - 0.35);
        this.holder.position.y += w * w * (this.bug ? 14 : -16);
        this.holder.rotation.z += w * 3;
        if (this.gone > 1.6) this.root.visible = false;
      }
    }
  }
}

/** A gate with a shimmering skin that shows the answer. */
class Gate extends Target {
  private readonly skin: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private readonly model: THREE.Object3D;
  private open = 0;
  private shake = 0;

  constructor(assets: Assets) {
    super();
    this.model = dressActor(assets.clone('gate'));
    this.model.position.set(0, 0, 0);
    this.root.add(this.model);
    this.skin = new THREE.Mesh(
      new THREE.CircleGeometry(3.42, 64),
      new THREE.ShaderMaterial({
        uniforms: {
          ...shared(),
          tMap: { value: null },
          uAspect: { value: 1 },
          uOpen: { value: 0 },
          uTarget: { value: 0 },
          uTone: { value: new THREE.Color('#3f6bff') },
          uGrey: { value: 0 },
          uFill: { value: 0.8 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW; void main() { vP = position.xy / 3.42; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          uniform sampler2D tMap; uniform float uAspect, uOpen, uTarget, uGrey, uFill; uniform vec3 uTone;
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x);
            float swirl = texture2D(uNoise, vec2(a / 6.2831 * 2.0 + r * 0.5 - uTime * 0.03, r * 0.4 - uTime * 0.06)).r;
            float waves = 0.5 + 0.5 * sin(r * 26.0 - uTime * 4.0 + swirl * 6.0);
            vec3 deep = vec3(0.035, 0.045, 0.16);
            vec3 c = mix(deep, uTone * 0.55, smoothstep(0.35, 1.0, r) * (0.55 + 0.45 * swirl));
            c += uTone * waves * smoothstep(0.55, 1.0, r) * (0.3 + 0.5 * uTarget);
            c += uTone * smoothstep(0.88, 1.0, r) * (0.8 + 1.6 * uTarget);
            vec2 t = vP / uFill; t.x /= uAspect;
            vec2 q = t * 0.5 + 0.5;
            vec4 s = (abs(t.x) < 1.0 && abs(t.y) < 1.0) ? texture2D(tMap, q) : vec4(0.0);
            c = mix(c, s.rgb * (1.02 + 0.2 * uTarget), s.a);
            c = mix(c, vec3(dot(c, vec3(0.33))) * 0.35, uGrey);
            float hole = smoothstep(uOpen * 1.25 - 0.12, uOpen * 1.25, r + (swirl - 0.5) * 0.25 * step(0.001, uOpen));
            float edge = smoothstep(0.14, 0.0, abs(r - uOpen * 1.2)) * step(0.001, uOpen);
            gl_FragColor = vec4(c + uTone * edge * 3.0, mix(0.9, 0.96, s.a) * max(hole, edge));
          }`,
      }),
    );
    this.skin.renderOrder = 25;
    this.root.add(this.skin);
  }

  show(option: Option, lang: Lang): void {
    const u = this.skin.material.uniforms as Record<string, THREE.IUniform>;
    const made = option.figure ? figureLabel(option.figure, lang) : label(SIGNS[option.label]?.[lang] ?? option.label, 'gate');
    (u.tMap as THREE.IUniform).value = made.texture;
    const wide = made.aspect > 1.05;
    (u.uAspect as THREE.IUniform).value = made.aspect;
    (u.uFill as THREE.IUniform).value = option.figure ? 0.78 : wide ? Math.min(0.52, 0.9 / made.aspect) : 0.5;
    (u.uTone as THREE.IUniform<THREE.Color>).value.set(option.label === 'ANO' ? '#27d8b0' : option.label === 'NE' ? '#c05cff' : '#4f7dff');
    (u.uGrey as THREE.IUniform).value = 0;
    this.open = 0;
    this.gone = -1;
    this.shake = 0;
    this.root.scale.setScalar(this.size);
    this.root.visible = true;
  }

  override struck(good: boolean): void {
    super.struck(good);
    if (!good) this.shake = 1;
  }

  heart(out: THREE.Vector3): THREE.Vector3 {
    return this.root.localToWorld(out.set(0, 0, 0));
  }

  animate(dt: number, t: number, _camera: THREE.Camera, target: boolean, solved: boolean): void {
    const u = this.skin.material.uniforms as Record<string, THREE.IUniform>;
    const live = this.gone < 0;
    (u.uTarget as THREE.IUniform).value = THREE.MathUtils.damp((u.uTarget as THREE.IUniform).value as number, live && (target || solved) ? 1 : 0, 9, dt);
    if (this.gone >= 0) {
      this.gone += dt;
      if (this.good) this.open = Math.min(1, this.open + dt * 3.2);
      else (u.uGrey as THREE.IUniform).value = Math.min(1, this.gone * 3);
    }
    (u.uOpen as THREE.IUniform).value = this.open;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const wobble = Math.sin(t * 38) * this.shake * 0.12;
    const s = THREE.MathUtils.damp(this.root.scale.z, (live && target ? 1.07 : 1) * this.size, 9, dt);
    this.root.scale.set(s + wobble, s - wobble, s);
    this.skin.position.z = Math.sin(t * 30) * this.shake * 0.5;
  }
}

/** The bodies for new answers, never one for two of them: first those that are free, then the ones that have been leaving for longest. */
export function lend<T>(pool: readonly T[], leaving: ReadonlySet<T>, visible: (body: T) => boolean): T[] {
  const busy = [...leaving].filter((body) => pool.includes(body) && visible(body));
  return [...pool.filter((body) => !busy.includes(body)), ...busy];
}

// ------------------------------------------------------------------------------ the whole

export interface ActorHooks {
  /** Model of an obstacle; the scenery decides. Unit: path space size of the entity. */
  obstacle(e: Entity): THREE.Object3D | null;
  /** What the scenery adds to walls, rings, rotors and jets. */
  scenery: HazardHooks;
  sparks: Sparks;
  debris: Debris;
  blobs: Debris;
  flash: Flash;
  gentle: boolean;
  lang(): Lang;
}

export class Actors {
  readonly group = new THREE.Group();
  /** Everything solid along the way. */
  readonly hazards: Hazards;
  private readonly dust: Dust;
  private readonly flock: Flock;
  private readonly drops: Drops;
  private readonly entities = new Map<number, Entity>();
  private readonly captains: Captain[] = [];
  private readonly carriers: Carrier[] = [];
  private readonly lanterns: Carrier[] = [];
  private readonly gates: Gate[] = [];
  private readonly door: THREE.Object3D;
  private readonly doorParts: { left: THREE.Object3D; right: THREE.Object3D; lock: THREE.Object3D };
  private doorOpen = -1;
  private doorS = 0;
  /** Targets of the running challenge, in option order. */
  private active: Target[] = [];
  private readonly leaving = new Set<Target>();
  private readonly spots = new Map<Target, { s: number; x: number; y: number }>();
  private readonly reticle: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly beams: { from: THREE.Vector3; t: number }[] = [];
  private shownChallenge = 0;
  private shownRow = -1;
  private shownWay = 0;
  private approach = 0;
  /** How far a swarm that flies along is behind its place after a strike (see `Show`). */
  behind = 0;
  private readonly p = new THREE.Vector3();

  constructor(
    assets: Assets,
    private readonly flight: Flight,
    private readonly hooks: ActorHooks,
  ) {
    const { sparks, debris, blobs, flash, gentle } = hooks;
    for (const way of flight.ways) for (const e of way.entities) this.entities.set(e.id, e);
    this.dust = new Dust(assets);
    this.flock = new Flock(assets, sparks);
    this.drops = new Drops(flight, sparks, flash);
    this.hazards = new Hazards({ flight, assets, sparks, debris, blobs, flash, gentle, hooks: hooks.scenery, obstacle: (e) => hooks.obstacle(e) });
    this.group.add(this.dust.group, this.flock.group, this.drops.group, this.hazards.group);
    for (let i = 0; i < 4; i++) this.captains.push(new Captain(assets));
    for (let i = 0; i < 9; i++) this.carriers.push(new Carrier(assets, true, 1.02));
    for (let i = 0; i < 6; i++) this.lanterns.push(new Carrier(assets, false, 1.35));
    for (let i = 0; i < 4; i++) this.gates.push(new Gate(assets));
    for (const t of [...this.captains, ...this.carriers, ...this.lanterns, ...this.gates]) {
      t.root.visible = false;
      this.group.add(t.root);
    }
    this.door = dressActor(assets.clone('moongate'));
    this.doorParts = {
      left: this.door.getObjectByName('moongate_left') as THREE.Object3D,
      right: this.door.getObjectByName('moongate_right') as THREE.Object3D,
      lock: this.door.getObjectByName('moongate_lock') as THREE.Object3D,
    };
    this.door.visible = false;
    this.group.add(this.door);
    this.reticle = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uAlpha: { value: 0 }, uColor: { value: new THREE.Color('#8fffe0') } },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform float uTime, uAlpha; uniform vec3 uColor;
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x);
            float dash = smoothstep(0.1, 0.2, abs(fract(a / 6.2831 * 6.0 + uTime * 0.25) - 0.5));
            float ring = smoothstep(0.045, 0.0, abs(r - 0.86)) * dash;
            float inner = smoothstep(0.02, 0.0, abs(r - 0.78)) * 0.5;
            float tick = smoothstep(0.03, 0.0, abs(abs(vP.x) - abs(vP.y))) * step(0.9, r) * step(r, 0.99);
            gl_FragColor = vec4(uColor * (ring + inner + tick) * uAlpha * 1.5, 1.0);
          }`,
      }),
    );
    this.reticle.renderOrder = 55;
    this.reticle.frustumCulled = false;
    this.group.add(this.reticle);
  }

  /** World position of the centre of option `index`. */
  optionPosition(index: number, out: THREE.Vector3): THREE.Vector3 | null {
    const target = this.active[index];
    return target ? target.heart(out) : null;
  }

  // ------------------------------------------------------------------------- challenges

  private pool(c: Challenge): Target[] {
    switch (c.task.mechanic) {
      case 'pick':
        return this.captains;
      case 'hunt':
        return this.carriers;
      case 'chain':
        return this.lanterns;
      case 'gates':
      case 'tunnel':
        return this.gates;
      case 'lock':
        return [];
    }
  }

  private present(c: Challenge): void {
    for (const t of this.active) {
      t.leave();
      this.leaving.add(t);
    }
    const bodies = lend(this.pool(c), this.leaving, (t) => t.root.visible);
    // The rings of neighbouring gates must not cover each other.
    const [first, second] = c.options;
    const size = c.task.mechanic === 'gates' && first && second ? Math.min(1, Math.abs(second.x - first.x) / 8.4) : 1;
    this.active = c.options.map((option, i) => {
      const target = bodies[i] as Target;
      this.leaving.delete(target);
      target.size = size;
      target.show(option, this.hooks.lang(), c.task.mechanic === 'hunt' && !c.revealed);
      return target;
    });
    if (c.task.mechanic === 'lock') {
      this.doorS = c.anchor;
      this.doorOpen = -1;
      place(this.door, this.flight.path, c.anchor, 0, 0);
      this.door.visible = true;
      this.doorParts.left.position.set(0, 0, 0);
      this.doorParts.right.position.set(0, 0, 0);
    }
    this.approach = c.row > 0 ? 0.55 : 1;
  }

  /** An entity of any way by its number. */
  entity(id: number): Entity | undefined {
    return this.entities.get(id);
  }

  handle(event: FlightEvent): void {
    const { flight, hooks } = this;
    const { sparks } = hooks;
    const c = flight.challenge;
    const now = G.uTime.value;
    this.hazards.handle(event);
    this.drops.handle(event);
    switch (event.type) {
      case 'answer': {
        const target = this.active[event.index];
        if (target) {
          target.heart(this.p);
          target.struck(event.correct);
          if (event.correct) this.free(this.p, event.last);
          else {
            sparks.burst({ position: this.p, count: 26, colors: ['#5a5f8a', '#8088b8', '#3a3f66'], spread: 6, size: 0.6, life: 0.9, power: 0.5 }, now);
            hooks.flash.fire(this.p, '#6a70b8', 4, 0.35);
          }
        } else if (event.correct && c?.task.mechanic === 'lock') {
          this.doorOpen = 0;
          this.door.localToWorld(this.p.set(0, 0, 1));
          this.free(this.p, true);
        }
        break;
      }
      case 'dust':
      case 'catch':
      case 'gold': {
        const e = this.entities.get(event.id);
        if (!e) break;
        flight.path.point(e.s, e.x, e.y, this.p);
        if (event.type === 'dust') sparks.burst({ position: this.p, count: 7, colors: ['#ffe9a0', '#ffc04a'], spread: 4, size: 0.24, life: 0.55 }, now);
        else if (event.type === 'gold') sparks.burst({ position: this.p, count: event.caught ? 40 : 18, colors: ['#ffd24a', '#fff2b8'], spread: 10, size: 0.3, life: 0.8 }, now);
        else {
          sparks.burst({ position: this.p, count: 16, colors: event.armored ? ['#ff5a5a', '#ffd36b', '#ffffff'] : e.gun ? ['#5affb8', '#ff5a5a', '#ffffff'] : ['#c79bff', '#ff8fb0', '#ffffff'], spread: 9, size: 0.2, life: 0.55, power: 0.9 }, now);
          sparks.burst({ position: this.p, count: 2, colors: ['#ffffff'], spread: 5, size: 0.36, life: 0.5, shape: 1, power: 0.9 }, now);
        }
        break;
      }
      case 'ring':
      case 'gem':
      case 'reveal':
      case 'crash':
      case 'sting': {
        const e = this.entities.get(event.id);
        // What has no place of its own (drops, the boss, a flood) hits right at the hero.
        const own = e !== undefined && (event.type !== 'sting' || e.kind === 'bug') && Math.abs(e.s - flight.s) < 20;
        if (own || event.type === 'reveal') {
          if (!e) break;
          flight.path.point(e.s, e.kind === 'beam' ? flight.x : e.x, e.kind === 'post' || e.kind === 'fall' ? flight.y : e.y, this.p);
          if (e.kind === 'wall' || e.kind === 'jet' || e.kind === 'hoop' || e.kind === 'rotor') flight.path.point(e.s, flight.x, flight.y, this.p);
        } else flight.path.point(flight.s + 0.8, flight.x, flight.y, this.p);
        if (event.type === 'ring') {
          sparks.burst({ position: this.p, count: 70, colors: ['#9fdcff', '#ffffff', '#ffe08a'], spread: 12, size: 0.24, life: 0.8, radius: 3.4, power: 1.1 }, now);
        } else if (event.type === 'gem') {
          hooks.flash.fire(this.p, '#4c5a70', 6, 0.7);
          sparks.burst({ position: this.p, count: 70, colors: ['#9fc4ff', '#ffffff', '#c9b0ff'], spread: 10, size: 0.36, life: 1.3, shape: 1 }, now);
        } else if (event.type === 'reveal') {
          const door = e?.kind === 'door';
          sparks.burst({ position: this.p, count: door ? 60 : 30, colors: ['#8fffe0', '#ffffff'], spread: door ? 9 : 5, size: door ? 0.34 : 0.26, life: 0.9, radius: door ? 2.4 : 0 }, now);
          if (door) hooks.flash.fire(this.p, '#4a8a80', 7, 0.6);
        } else {
          sparks.burst({ position: this.p, count: 26, colors: event.type === 'sting' ? ['#ff5a6e', '#ffd36b'] : ['#ffffff', '#b8c4ff', '#ffe08a'], spread: 9, size: 0.34, life: 0.7, shape: 1 }, now);
        }
        break;
      }
      default:
        break;
    }
  }
  /** Moonlight escapes and rises to the moon. */
  private free(at: THREE.Vector3, big: boolean): void {
    const { sparks, flash } = this.hooks;
    flash.fire(at, big ? '#a9bcd6' : '#6f7f95', big ? 9 : 5.5, big ? 0.7 : 0.45);
    sparks.burst({ position: at, count: big ? 90 : 34, colors: ['#ffffff', '#bfe0ff', '#ffe9a0'], spread: big ? 13 : 9, size: 0.36, life: big ? 1.4 : 0.8 }, G.uTime.value);
    sparks.burst({ position: at, count: big ? 26 : 8, colors: ['#ffe27a', '#ffffff'], spread: 9, size: 0.5, life: 1.2, shape: 1 }, G.uTime.value);
    if (big) this.beams.push({ from: at.clone(), t: 0 });
  }

  // ----------------------------------------------------------------------------- update

  /** `alpha` is the part of a simulation step that has passed since the last one. */
  update(dt: number, alpha: number, camera: THREE.Camera): void {
    const { flight, dust, flock, hooks } = this;
    const { path, entities } = flight;
    const t = G.uTime.value;
    const c = flight.challenge;
    if (flight.way !== this.shownWay) {
      // Nobody follows the hero into another world.
      this.shownWay = flight.way;
      for (const target of [...this.active, ...this.leaving]) target.root.visible = false;
      this.active = [];
      this.door.visible = false;
      this.beams.length = 0;
    }

    // Stars and swarms.
    dust.begin();
    flock.begin();
    let golden = false;
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      const ahead = e.s - flight.s;
      if (ahead > 135) break;
      if (!e.alive || ahead < -20) continue;
      if (e.kind === 'dust') dust.add(path, e, THREE.MathUtils.clamp((135 - ahead) / 12, 0.01, 1), hooks.sparks, dt);
      else if (e.kind === 'bug') {
        golden ||= e.gold;
        flock.add(flight, e, t, dt);
      }
    }
    dust.end();
    flock.end(golden);
    this.hazards.update(dt, alpha);
    this.drops.update(alpha);
    // The running challenge.
    if (c && (c.id !== this.shownChallenge || c.row !== this.shownRow)) {
      this.shownChallenge = c.id;
      this.shownRow = c.row;
      this.present(c);
    }
    if (!c && this.active.length > 0) {
      for (const target of this.active) {
        target.leave();
        this.leaving.add(target);
      }
      this.active = [];
    }
    if (c?.task.mechanic === 'hunt' && c.revealed) for (const target of this.active) if (target instanceof Carrier && target.hidden) target.reveal();
    this.approach = THREE.MathUtils.damp(this.approach, 0, 3.4, dt);
    let shown = false;
    if (c) {
      this.active.forEach((target, i) => {
        const option = c.options[i] as Option;
        if (!option.gone || !this.spots.has(target)) {
          const s = flight.s + c.distance - (c.anchor < 0 ? this.behind : 0);
          const from = c.anchor < 0 || c.row > 0 ? this.approach : 0;
          this.spots.set(target, { s: s + from * 60, x: option.x * (1 + from * 1.6), y: option.y + from * from * 16 });
        }
        const spot = this.spots.get(target) as { s: number; x: number; y: number };
        place(target.root, path, spot.s, spot.x, spot.y);
        const aimed = c.phase === 'think' && c.target === i && !option.gone;
        target.animate(dt, t, camera, aimed, c.solved && option.good);
        if (aimed) {
          shown = true;
          target.heart(this.p);
          this.reticle.position.copy(this.p);
          this.reticle.quaternion.copy(camera.quaternion);
          this.reticle.scale.setScalar(THREE.MathUtils.damp(this.reticle.scale.x, target instanceof Gate ? 4.6 : target instanceof Captain ? 2.7 : 2.1, 12, dt));
        }
      });
    }
    const light = this.reticle.material.uniforms.uAlpha as THREE.IUniform;
    light.value = THREE.MathUtils.damp(light.value as number, shown ? 1 : 0, 14, dt);
    this.reticle.visible = (light.value as number) > 0.01;
    for (const target of this.leaving) {
      if (!target.root.visible) {
        this.leaving.delete(target);
        this.spots.delete(target);
        continue;
      }
      target.animate(dt, t, camera, false, false);
      const spot = this.spots.get(target);
      if (spot && spot.s < flight.s - 25) target.root.visible = false;
    }

    // The number lock stays where it is; the leaves slide apart.
    if (this.door.visible) {
      this.doorParts.lock.rotation.y = this.doorOpen >= 0 ? this.doorOpen * 7 : Math.sin(t * 0.7) * 0.25;
      if (this.doorOpen >= 0) {
        this.doorOpen += dt;
        const k = THREE.MathUtils.smootherstep(this.doorOpen, 0.15, 1.15);
        this.doorParts.left.position.x = -k * 9.4;
        this.doorParts.right.position.x = k * 9.4;
        this.doorParts.lock.position.z = 0.95 + k * 1.5;
        this.doorParts.lock.scale.setScalar(Math.max(0.001, 1 - k));
      } else this.doorParts.lock.scale.setScalar(1);
      if (this.doorS < flight.s - 25) this.door.visible = false;
    }

    // Freed light flies up to the moon.
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const beam = this.beams[i] as { from: THREE.Vector3; t: number };
      beam.t += dt * 0.75;
      if (beam.t >= 1) {
        this.beams.splice(i, 1);
        continue;
      }
      const k = beam.t * beam.t;
      this.p.copy(beam.from).addScaledVector(G.uMoonDir.value, k * 170).addScaledVector(UP, Math.sin(beam.t * Math.PI) * 9);
      this.p.x += Math.sin(beam.t * 14) * 1.4;
      this.hooks.sparks.burst({ position: this.p, count: 3, colors: ['#ffffff', '#cfe6ff', '#fff0b8'], spread: 1.4, size: 0.75, life: 0.75 }, G.uTime.value);
    }
  }

  dispose(): void {
    this.dust.dispose();
    this.flock.dispose();
    this.drops.dispose();
    this.hazards.dispose();
    this.group.traverse((node) => {
      if (node instanceof THREE.InstancedMesh) node.dispose();
    });
  }
}
