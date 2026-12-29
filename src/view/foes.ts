import * as THREE from 'three';

import { emptyFrame } from '../core/path';
import { RAM_REACH } from '../game/duel';
import { type Flight, STEP } from '../game/flight';
import type { Foe, FoeId, FlightEvent } from '../game/types';
import type { Assets } from './assets';
import type { Flash, Sparks } from './effects';
import { filmMaterial } from './film';
import { gearMaterial } from './gear';
import { G, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { farewell, Kanka } from './kanka';
import { kankaMaterial, Letters } from './kanka-ink';
import { place } from './place';
import { materialName } from './surface';

/**
 * The bosses in front of the hero. The engine (src/game/duel.ts) says where they are and what they are
 * about to do; this is how they do it: an entrance from above, taunts, a deep breath before every
 * volley, a clear mark before a charge, the number shield during tasks, and a big exit.
 */

type Mode = Foe['mode'];

interface Style {
  size: number;
  /** Heights in the model: the point that is at the place of the engine in flight, the same behind the shield, and the middle of the head. */
  heart: number;
  rest: number;
  head: number;
  /** Radius of the shield and the height of its middle in the model. */
  shield: number;
  middle: number;
  /** Colours: edge of the shield, its numbers, a hit; the warning before a charge; the sparks. */
  tone: readonly [string, string, string];
  warn: string;
  sparks: readonly string[];
  /** Falls off when he is beaten. */
  loses: readonly string[];
  /** Behind the shield: how much farther to the left than the engine says, and the place on the right. */
  left: number;
  right: readonly [x: number, y: number];
}

const STYLES: Record<FoeId, Style> = {
  bodec: { size: 3, heart: 0.5, rest: 0.15, head: 1.2, shield: 7.2, middle: 0.15, tone: ['#ff9a2a', '#ffd27a', '#fff0c0'], warn: '#ff7a1a', sparks: ['#ffb84a', '#ff7a2a', '#fff0c0'], loses: ['helmet'], left: -4, right: [19.5, 2.4] },
  splouch: { size: 2.95, heart: 0.5, rest: 0.1, head: 1.2, shield: 7.4, middle: 0.15, tone: ['#25b8ff', '#9ff0ff', '#e8ffff'], warn: '#ff8c12', sparks: ['#6fe0ff', '#ffe04a', '#ffffff'], loses: ['ring'], left: -4, right: [19.5, 2.4] },
  kudla: { size: 2.85, heart: 0.5, rest: 0.2, head: 1.2, shield: 7.6, middle: 0.35, tone: ['#9a5cff', '#ffd98a', '#f4e8ff'], warn: '#ff3a7a', sparks: ['#c79bff', '#ffd36b', '#ffffff'], loses: ['armour', 'helmet'], left: -4, right: [19.5, 2] },
  komarula: { size: 2.3, heart: 0.9, rest: 0, head: 2.35, shield: 8.6, middle: 0.26, tone: ['#ff4080', '#ff9e59', '#ffcc99'], warn: '#ff3a4a', sparks: ['#ff7a9a', '#ffd36b', '#ffffff'], loses: ['tiara'], left: -4, right: [19.5, 1.6] },
  // He does not fly head first, he rolls: around the middle of his belly.
  kanka: { size: 2.65, heart: 0.35, rest: 0.1, head: -0.27, shield: 7.9, middle: 0.38, tone: ['#4a62ff', '#a9b8ff', '#eef0ff'], warn: '#ff3a7a', sparks: ['#5a6bff', '#c9d2ff', '#ffffff'], loses: ['helmet', 'pot'], left: -7, right: [19.5, 2.4] },
};

/** Except in a charge he never comes nearer to the hero than this: the camera flies right behind him. */
const NEAREST = 20;
/** The charge as the engine flies it: seconds of the sign, distance and speed. */
const SIGN = 0.85;
const START = 40;
const RAM = 46;
/** Seconds until the opening shot looks ahead: before that nobody would see him come. */
const OPENING = 2.2;
/** Who gets into this ring is hit. */
const DANGER = RAM_REACH + 0.5;

const { damp, clamp, lerp, smoothstep } = THREE.MathUtils;

/** Everything about a figure that moves softly from one pose to the next. */
const CHANNELS = ['lean', 'turn', 'tilt', 'heart', 'dive', 'headX', 'headY', 'headZ', 'aX', 'aY', 'aZ', 'bX', 'bY', 'bZ', 'legs', 'belly', 'lids', 'brows', 'anger', 'visor', 'cape'] as const;
type Channel = (typeof CHANNELS)[number];
type Pose = Record<Channel, number>;
const blank = (): Pose => Object.fromEntries(CHANNELS.map((c) => [c, 0])) as Pose;

interface Moment {
  mode: Mode;
  /** Seconds in this mode. */
  t: number;
  /** 0 to 1: breath before a volley, recoil of a shot, laughter, dizziness. */
  breath: number;
  recoil: number;
  laugh: number;
  dizzy: number;
  hits: number;
  /** For Captain Kaňka, who loses ink all the time and drinks some before he spits (see `Situation` in kanka.ts). */
  spent: number;
  soon: number;
  words: 1 | -1;
}

/** One boss: his model and his body language. */
class Figure {
  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly style: Style;
  readonly nose = new THREE.Vector3();
  private readonly parts = new Map<string, { node: THREE.Object3D; at: THREE.Vector3 }>();
  private readonly materials = new Set<THREE.ShaderMaterial>();
  private readonly now = blank();
  private readonly want = blank();
  private readonly stars: THREE.Object3D[] = [];
  private readonly lost: { node: THREE.Object3D; speed: THREE.Vector3; spin: THREE.Vector3; age: number }[] = [];
  private readonly cycle = Math.random() * 6;
  readonly kanka: Kanka | null;
  size: number;

  constructor(
    assets: Assets,
    readonly who: FoeId,
  ) {
    this.style = STYLES[who];
    this.size = this.style.size;
    this.model = assets.clone(who);
    this.model.position.set(0, 0, 0);
    this.model.traverse((node) => {
      if (node !== this.model && node.name.startsWith(`${who}_`)) this.parts.set(node.name.slice(who.length + 1), { node, at: node.position.clone() });
      if (!(node instanceof THREE.Mesh)) return;
      const name = materialName(node.material);
      node.material = (who === 'kanka' ? kankaMaterial(name) : null) ?? (name === 'film' ? filmMaterial() : gearMaterial(name, 'boss'));
      if (node.material instanceof THREE.ShaderMaterial && node.material.uniforms.uFlash) this.materials.add(node.material);
      node.frustumCulled = false;
    });
    this.root.add(this.model);
    this.kanka = who === 'kanka' ? new Kanka(this.parts) : null;
    // Little stars circle around the head after a blow.
    const head = this.part('head');
    if (head && assets.has('star')) {
      for (let i = 0; i < 4; i++) {
        const star = assets.clone('star');
        star.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.material = gearMaterial('cap', 'boss');
            node.frustumCulled = false;
          }
        });
        star.visible = false;
        head.add(star);
        this.stars.push(star);
      }
    }
    this.root.visible = false;
  }

  part(name: string): THREE.Object3D | undefined {
    return this.parts.get(name)?.node;
  }

  /** Turns a part, and moves it away from its place. */
  private set(name: string, x: number, y: number, z: number, up = 0, forward = 0): void {
    const part = this.parts.get(name);
    if (!part) return;
    part.node.rotation.set(x, y, z);
    part.node.position.set(part.at.x, part.at.y + up, part.at.z + forward);
  }

  flash(value: number): void {
    for (const m of this.materials) (m.uniforms.uFlash as THREE.IUniform).value = value;
  }

  /** What falls off flies on by itself, in the space of `world`. */
  drop(world: THREE.Object3D, ahead: THREE.Vector3): void {
    this.style.loses.forEach((name, i) => {
      const node = this.part(name);
      if (!node?.parent) return;
      world.attach(node);
      const side = i % 2 ? 1 : -1;
      this.lost.push({ node, speed: new THREE.Vector3(side * 5, 15 - 3 * i, 0).add(ahead), spin: new THREE.Vector3(5 + i, side * 3, side * 7), age: 0 });
    });
  }

  private falling(dt: number): void {
    for (const thing of this.lost) {
      const { node, speed, spin } = thing;
      thing.age += dt;
      speed.y -= 13 * dt;
      node.position.addScaledVector(speed, dt);
      node.rotation.x += spin.x * dt;
      node.rotation.y += spin.y * dt;
      node.rotation.z += spin.z * dt;
      node.visible = thing.age < 4;
    }
  }

  update(dt: number, m: Moment): void {
    const { now, want } = this;
    const t = G.uTime.value + this.cycle;
    for (const c of CHANNELS) want[c] = 0;
    want.heart = m.mode === 'guard' || m.mode === 'wait' ? this.style.rest : this.style.heart;
    this.gesture(m, t);
    const quick = m.mode === 'aim' || m.mode === 'charge' ? 11 : m.mode === 'hurt' ? 14 : 6.5;
    for (const c of CHANNELS) now[c] = damp(now[c], want[c], c === 'visor' ? 20 : quick, dt);

    // The whole body. In a charge he flies head first, and the head is in the middle.
    const ha = Math.sin(t * 20) * m.laugh;
    const { model } = this;
    const focus = lerp(now.heart, this.style.head, now.dive);
    const lean = now.lean + (this.kanka?.roll ?? 0);
    model.rotation.set(lean + ha * 0.03, now.turn, now.tilt, 'YXZ');
    model.scale.setScalar(this.size);
    model.position.set(0, -focus * Math.cos(lean) * this.size + Math.abs(ha) * 0.35, -focus * Math.sin(lean) * this.size * now.dive);

    const swing = Math.sin(t * 1.9);
    this.set('head', now.headX + ha * 0.12 - m.recoil * 0.12, now.headY, now.headZ + swing * 0.03);
    this.set('belly', now.belly + swing * 0.05 + ha * 0.06 + m.breath * 0.12, Math.sin(t * 1.4) * 0.07, 0);
    this.set('arm_a', now.aX, now.aY, now.aZ);
    this.set('arm_b', now.bX, now.bY, now.bZ);
    this.set('legs', now.legs + Math.sin(t * 2.3) * 0.06, 0, Math.sin(t * 1.7) * 0.04);
    this.set('lids', now.lids + (Math.sin(t * 0.9) > 0.985 && m.mode !== 'charge' ? 0.9 : 0), 0, 0);
    this.set('brow_l', 0, 0, -now.anger * 0.35, now.brows * 0.09 - now.anger * 0.03);
    this.set('brow_r', 0, 0, now.anger * 0.35, now.brows * 0.09 - now.anger * 0.03);
    this.set('tash', Math.abs(ha) * 0.1, 0, Math.sin(t * 9) * 0.03 * (1 + 2 * m.laugh));
    const nose = this.parts.get('nose')?.node;
    if (nose) nose.scale.set(1 + m.recoil * 0.35 + m.breath * 0.2, 1 + m.recoil * 0.35 + m.breath * 0.2, 1 - m.recoil * 0.45 + m.breath * 0.12);

    // What is typical for each of them.
    const askew = 0.13 * m.hits;
    const pop = m.mode === 'hurt' ? Math.abs(Math.sin(m.t * 9)) * 0.22 * Math.max(0, 1 - m.t) : 0;
    switch (this.who) {
      case 'bodec':
        if (!this.gone('helmet')) this.set('helmet', ha * 0.06, 0, askew, pop);
        break;
      case 'splouch':
        this.set('helmet', now.headX * 0.75 + ha * 0.06, now.headY * 0.7, now.headZ * 0.8 + askew * 0.7, pop * 0.4);
        if (!this.gone('ring')) this.set('ring', Math.sin(t * 2.1) * 0.05, Math.sin(t * 0.9) * 0.22 + m.dizzy * m.t * 9, Math.sin(t * 2.6) * 0.05 + askew * 0.6, Math.sin(t * 3.1) * 0.03 + pop);
        break;
      case 'kudla':
        if (!this.gone('helmet')) this.set('helmet', 0, 0, askew * 0.8, pop * 0.7);
        this.set('visor', now.visor + (m.dizzy > 0.1 ? Math.sin(m.t * 17) * 0.35 * m.dizzy : 0), 0, 0);
        this.set('plume', Math.sin(t * 2.2) * 0.07 + now.cape * 0.35, 0, Math.sin(t * 1.7) * 0.09);
        this.set('cape', now.cape + 0.12 + Math.sin(t * 4.1) * 0.06, Math.sin(t * 2.7) * 0.05, Math.sin(t * 3.3) * 0.04);
        break;
      case 'komarula':
        this.set('arm_c', now.legs * 0.4, 0, Math.sin(t * 2.2) * 0.05);
        this.set('arm_d', now.legs * 0.4, 0, -Math.sin(t * 2.2) * 0.05);
        if (!this.gone('tiara')) this.set('tiara', ha * 0.04, 0, -askew * 0.7, pop * 0.6);
        break;
      case 'kanka':
        if (!this.gone('helmet')) this.set('helmet', 0, 0, askew * 0.6, pop);
        this.kanka?.move(dt, m, model, (name) => this.gone(name));
        break;
    }

    this.stars.forEach((star, i) => {
      star.visible = m.dizzy > 0.05 && this.root.visible;
      const a = t * 5.2 + (i / this.stars.length) * Math.PI * 2;
      const crown = this.who === 'komarula' ? 1.0 : this.who === 'kanka' ? 1.5 : 0.95;
      star.position.set(Math.cos(a) * 0.85, crown + Math.sin(a * 2) * 0.06, Math.sin(a) * 0.85);
      star.rotation.y = -a;
      star.scale.setScalar(0.55 * Math.min(1, m.dizzy * 2));
    });
    this.falling(dt);
    const tip = nose ?? this.part('head');
    if (tip) tip.localToWorld(this.nose.set(0, nose ? -0.3 : 0.2, nose ? 1 : 2.2));
    // The nose of Captain Kaňka is short and points down. What he spits must not flash in the middle of his face.
    const drop = this.kanka && this.parts.get('drop');
    if (drop && nose) nose.localToWorld(this.nose.copy(drop.at));
  }

  private gone(name: string): boolean {
    return this.lost.some((thing) => thing.node === this.part(name));
  }

  /** Something has fallen off: he cannot come back like this. */
  get broken(): boolean {
    return this.lost.length > 0;
  }

  /** The pose of this moment, before it is smoothed. */
  private gesture(m: Moment, t: number): void {
    const w = this.want;
    const { who } = this;
    if (this.kanka) {
      this.kanka.pose(w, m, t);
      return;
    }
    const beat = (speed: number, lag = 0): number => Math.sin(t * speed + lag);
    // One gesture after another: 0 to 1 while it lasts, again and again.
    const turnOf = (n: number, of: number, long = 3.2): number => {
      const p = (t / long) % of;
      return p >= n && p < n + 1 ? smoothstep(p - n, 0, 0.18) * smoothstep(n + 1 - p, 0, 0.18) : 0;
    };
    switch (m.mode) {
      case 'wait':
      case 'guard': {
        const first = turnOf(0, 2);
        const second = turnOf(1, 2);
        w.lean = 0.06 + 0.05 * beat(1.7);
        w.tilt = 0.07 * beat(1.2);
        w.headY = 0.16 * beat(0.9);
        w.headZ = 0.06 * beat(1.3);
        w.brows = 0.2;
        if (who === 'bodec') {
          // Shakes his fist, then taps the pickaxe.
          w.bZ = 0.75 * first;
          w.bX = first * 0.32 * beat(15);
          w.headY = lerp(w.headY, 0.13 * beat(12), first);
          w.anger = 0.5 + 0.5 * first;
          w.aX = second * (0.35 + 0.3 * beat(7));
        } else if (who === 'splouch') {
          // Waves, chats, waves again.
          w.bZ = 0.15 + first * (0.35 + 0.45 * beat(8));
          w.headX = second * 0.14 * beat(11);
          w.headY = lerp(w.headY, 0.35 * beat(2.1), second);
          w.bX = second * 0.3 * beat(5);
          w.brows = 0.6 + 0.4 * second * beat(6);
          w.aX = 0.08 * beat(2);
        } else if (who === 'kudla') {
          // Admires himself in the mirror; then a bow.
          w.bX = -0.25 * first;
          w.bY = -0.25 * first;
          w.headY = lerp(w.headY, 0.42, first);
          w.headX = lerp(-0.08, 0.08, first);
          w.headZ = lerp(w.headZ, -0.12 + 0.1 * beat(1.6), first);
          w.lean += second * 0.4;
          w.aZ = second * 0.35;
          w.brows = 0.5 + 0.4 * first;
          w.visor = -0.95;
        } else {
          w.aZ = 0.1 + 0.2 * beat(5);
          w.bX = 0.1 * beat(1.1);
          w.bZ = -0.05 + 0.06 * beat(1.6);
          w.headX = -0.1;
          w.brows = 0.3 * first;
        }
        if (m.mode === 'guard') {
          w.lean -= 0.05;
          w.brows += m.laugh * 0.8;
        }
        break;
      }
      case 'attack': {
        const ready = m.breath;
        w.lean = 0.12 - 0.42 * ready + 0.3 * m.recoil;
        w.tilt = 0.08 * beat(1.6);
        w.headX = -0.3 * ready + 0.25 * m.recoil;
        w.headY = 0.1 * beat(1.4);
        w.anger = 1;
        w.lids = 0.1 + 0.2 * ready;
        w.belly = 0.25 * ready;
        w.legs = 0.25 * beat(1.8) - 0.2 * m.recoil;
        w.bZ = 0.35 * ready + 0.1 * beat(2.4);
        w.bX = -0.2 * ready;
        w.aX = who === 'bodec' ? -0.35 * ready + 0.5 * m.recoil : 0.22 + 0.25 * m.recoil;
        w.aZ = who === 'komarula' ? 0.35 * ready : 0;
        w.visor = -0.95;
        w.cape = 0.25;
        break;
      }
      case 'aim': {
        // He draws back, trembling, and never looks away.
        const k = clamp(m.t / SIGN, 0, 1);
        w.lean = -0.5;
        w.tilt = 0.05 * beat(38) * k;
        w.headX = 0.42;
        w.anger = 1.3;
        w.lids = 0.28;
        w.legs = -0.5;
        w.belly = 0.4;
        w.aX = who === 'bodec' ? -0.75 : 1.05;
        w.aZ = who === 'komarula' ? 0.8 : 0;
        w.bX = who === 'kudla' ? 0.5 : -0.7;
        w.bZ = who === 'komarula' ? -0.6 : 0.5;
        w.visor = k > 0.35 ? 0 : -0.95;
        w.cape = 0.5;
        break;
      }
      case 'charge': {
        // The ruff of the countess must not hide her face.
        w.lean = who === 'komarula' ? 0.6 : 1.12;
        w.dive = 1;
        w.headX = who === 'komarula' ? -0.5 : -0.95;
        w.anger = 1.4;
        w.lids = -0.18;
        w.legs = 0.35 + 0.15 * beat(18);
        w.belly = 0.1;
        w.aX = who === 'bodec' ? -0.35 + 0.12 * beat(24) : who === 'komarula' ? -0.5 : 0.42;
        w.aY = who === 'komarula' ? 0.9 : 0;
        w.bX = who === 'komarula' ? -0.5 : -1.1;
        w.bY = who === 'komarula' ? -0.9 : 0;
        w.tilt = 0.16 * beat(9);
        w.visor = 0;
        w.cape = 1.2;
        break;
      }
      case 'hurt': {
        const k = Math.max(0, 1 - m.t / 1.4);
        w.lean = -0.55 * k;
        w.tilt = 0.4 * Math.sin(m.t * 15) * k;
        w.headX = -0.35 * k;
        w.headZ = 0.35 * Math.sin(m.t * 9) * k;
        w.brows = 1.4 * k;
        w.anger = -0.8 * k;
        w.lids = 0.45 * k;
        w.legs = -0.7 * k;
        w.aX = -0.6 * k + 0.3 * beat(13) * k;
        w.bX = -0.6 * k - 0.3 * beat(13) * k;
        w.bZ = 0.6 * k;
        w.aZ = -0.6 * k;
        w.visor = -0.95 * (1 - k) - 0.4 * k;
        w.cape = 0.6 * k;
        break;
      }
      case 'beaten':
        w.lean = -0.3;
        w.brows = 1.6;
        w.anger = -1;
        w.lids = -0.15;
        w.legs = 0.6 * beat(14);
        w.aX = 0.9 * beat(12);
        w.bX = 0.9 * beat(12, 2);
        w.aZ = -0.7;
        w.bZ = 0.7;
        w.visor = -0.6 + 0.4 * beat(16);
        w.cape = 0.7;
        break;
    }
  }
}

// -------------------------------------------------------------------------------- the shield

const scripts = new Map<string, THREE.CanvasTexture>();
/** Numbers and signs, scattered; they run over the shields of all bosses. In the library they are letters. */
function digitsTexture(signs = '0123456789+−·:='): THREE.CanvasTexture {
  const found = scripts.get(signs);
  if (found) return found;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#000';
  c.fillRect(0, 0, 1024, 512);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let seed = 7;
  const next = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 13; x++) {
      c.font = `800 ${44 + next() * 26}px 'Baloo 2 Variable', 'Trebuchet MS', sans-serif`;
      c.globalAlpha = 0.45 + next() * 0.55;
      c.fillText(signs[Math.floor(next() * signs.length)] as string, (x + 0.5 + (y % 2) * 0.5) * 79, (y + 0.5) * 85);
    }
  }
  const digits = new THREE.CanvasTexture(canvas);
  digits.wrapS = THREE.RepeatWrapping;
  digits.anisotropy = 4;
  scripts.set(signs, digits);
  return digits;
}

function makeShield(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), tDigits: { value: digitsTexture() }, uLevel: { value: 0 }, uHit: { value: 0 }, uEdge: { value: new THREE.Color() }, uSign: { value: new THREE.Color() }, uBlow: { value: new THREE.Color() }, uRadius: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `uniform float uRadius; varying vec3 vW, vN; varying vec2 vT; varying vec3 vL; void main() { vL = position * uRadius; vT = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * (viewMatrix * w); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN, vL; varying vec2 vT;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        uniform sampler2D tDigits; uniform float uLevel, uHit; uniform vec3 uEdge, uSign, uBlow;
        void main() {
          vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
          float f = pow(1.0 - abs(dot(N, V)), 2.4);
          float digits = texture2D(tDigits, vec2(vT.x * 1.0 + uTime * 0.02, vT.y)).r;
          float scan = 0.6 + 0.4 * sin(vL.y * 5.0 - uTime * 5.0);
          float n = noise3(vL * 0.9 + uTime * 0.6);
          float dissolve = smoothstep(1.0 - uLevel, 1.12 - uLevel, n + 0.06);
          float edge = smoothstep(0.1, 0.0, abs(n - (1.0 - uLevel))) * step(uLevel, 0.98);
          vec3 c = uEdge * f * 1.1 + uSign * digits * 0.42 * scan * (gl_FrontFacing ? 1.0 : 0.35);
          c += uBlow * uHit * (f + 0.35);
          gl_FragColor = vec4(c * dissolve + uSign * edge * 2.0 * uLevel, 1.0);
        }`,
    }),
  );
  mesh.renderOrder = 22;
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}

// --------------------------------------------------------------------------- mark of a charge

/** The place he goes for: a ring at the hero's distance. Another ring closes in on it until he is there. */
function makeMark(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uK: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform float uTime, uK, uAlpha; uniform vec3 uColor;
        void main() {
          const float R = 0.5;
          float r = length(vP), a = atan(vP.y, vP.x);
          float soft = fwidth(r) + 0.004;
          float pulse = 0.5 + 0.5 * sin(uTime * (9.0 + 9.0 * uK));
          float ring = smoothstep(0.034 + soft, 0.034 - soft, abs(r - R));
          float rim = smoothstep(0.085, 0.03, abs(r - R));
          float dashes = smoothstep(0.42, 0.36, abs(fract(a / 6.2831853 * 12.0 + uTime * 0.35) - 0.5)) * smoothstep(0.02 + soft, 0.02 - soft, abs(r - R * 0.82)) * 0.7;
          float c = mix(1.0, R, uK * uK * (3.0 - 2.0 * uK));
          float closing = smoothstep(0.022 + soft, 0.022 - soft, abs(r - c)) * step(uK, 0.995);
          // Four arrows that point to the middle.
          float q = abs(mod(a + 0.7853982, 1.5707963) - 0.7853982) * r;
          float far = r - (R + 0.09 + 0.05 * pulse);
          float arrow = smoothstep(soft, -soft, q - far * 0.8) * step(0.0, far) * step(far, 0.15);
          float fill = smoothstep(R, R - 0.05, r) * (0.05 * pulse * uK + 0.14 * smoothstep(0.24, R, r));
          float light = max(max(ring, arrow), max(closing, dashes));
          float alpha = max(light, fill);
          vec3 bright = mix(uColor, vec3(1.0, 0.95, 0.85), 0.2 * ring + 0.12 * closing) * (1.15 + 0.4 * pulse * uK);
          // A dark edge keeps the ring readable before bright clouds and the moon.
          alpha = max(alpha, max(rim * 0.7, 0.5 * smoothstep(0.05, 0.02, abs(r - c)) * step(uK, 0.995)));
          gl_FragColor = vec4(mix(vec3(0.05, 0.0, 0.06), bright, clamp(light + fill * 2.0, 0.0, 1.0)), alpha * uAlpha);
        }`,
    }),
  );
  mesh.renderOrder = 54;
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}

/** The way he will take: a tunnel of light with arrows that run towards the player. */
function makeLane(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const geometry = new THREE.CylinderGeometry(1, 0.42, 1, 30, 1, true);
  // From z = 0 (the boss) to z = 1 (the mark).
  geometry.rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uAlpha: { value: 0 }, uLong: { value: 1 }, uColor: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `varying float vZ, vA; void main() { vZ = position.z; vA = atan(position.y, position.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying float vZ, vA; uniform float uTime, uAlpha, uLong; uniform vec3 uColor;
        void main() {
          float lane = abs(fract(vA / 6.2831853 * 6.0) - 0.5) * 2.0;
          float run = fract(vZ * uLong * 0.16 - uTime * 2.6 + lane * 0.42);
          float arrow = smoothstep(0.0, 0.1, run) * smoothstep(0.42, 0.3, run) * smoothstep(0.95, 0.7, lane);
          float ends = smoothstep(0.25, 0.7, vZ) * smoothstep(1.0, 0.86, vZ);
          gl_FragColor = vec4(uColor * (0.07 + 0.42 * arrow) * ends * uAlpha, 1.0);
        }`,
    }),
  );
  mesh.renderOrder = 21;
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------------- the whole

export class Foes {
  readonly group = new THREE.Group();
  private figure: Figure | null = null;
  private readonly shield = makeShield();
  private readonly mark = makeMark();
  private readonly lane = makeLane();
  private readonly moment: Moment = { mode: 'wait', t: 0, breath: 0, recoil: 0, laugh: 0, dizzy: 0, hits: 0, spent: 0, soon: Infinity, words: 1 };
  /** The letters that Captain Kaňka loses. */
  private letters: Letters | null = null;
  /** Tasks of the fight that were solved before a flight was broken off. The engine counts anew after that. */
  private before = 0;
  /** The last that was seen of him: he flies away from there when the engine has no use for him. */
  private readonly last = { ahead: 0, x: 0, y: 0 };
  private readonly goal = { x: 0, y: 0, known: false };
  private age = 0;
  private away = 0;
  private flash = 0;
  private level = 0;
  /** How far he has moved to his place beside the answers. */
  private besideX = 0;
  private besideY = 0;
  private spin = 0;
  /** How far the camera is behind the flight after a strike (see `Show`), and the strikes counted so far. */
  private behind = 0;
  private struck = 0;
  /** Struck at a number lock he stays beside it until its leaves open: behind them nobody would see what he does. */
  private readonly held = { ahead: 0, x: 0, y: 0, known: false };
  private readonly frame = emptyFrame();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  private readonly look = new THREE.Vector3();

  /** `who` will come in this flight. Everything is there from the start, so that the shaders are compiled before it. */
  constructor(
    private readonly assets: Assets,
    private readonly sparks: Sparks,
    private readonly burst: Flash,
    who?: FoeId,
  ) {
    this.group.add(this.shield, this.mark, this.lane);
    if (who) this.call(who);
  }

  /** The body, for tools that measure. */
  get body(): THREE.Object3D | null {
    return this.figure?.root ?? null;
  }

  /** He appears high above and comes down. */
  private call(who: FoeId, flight?: Flight): void {
    this.before = flight ? Math.max(0, solved(flight) - (flight.duel.foe?.hits ?? 0)) : 0;
    let { figure } = this;
    if (figure?.who !== who || figure.broken) {
      figure?.kanka?.dispose();
      figure?.root.removeFromParent();
      figure = new Figure(this.assets, who);
      this.figure = figure;
      this.group.add(figure.root);
    }
    figure.kanka?.arrive();
    if (figure.kanka && !this.letters) {
      this.letters = new Letters();
      this.group.add(this.letters.mesh);
    }
    const u = this.shield.material.uniforms as Record<string, THREE.IUniform>;
    const { tone, warn, shield } = figure.style;
    (u.uEdge as THREE.IUniform<THREE.Color>).value.set(tone[0]);
    (u.uSign as THREE.IUniform<THREE.Color>).value.set(tone[1]);
    (u.uBlow as THREE.IUniform<THREE.Color>).value.set(tone[2]);
    (u.uRadius as THREE.IUniform).value = shield;
    (u.tDigits as THREE.IUniform).value = digitsTexture(who === 'kanka' ? 'aábcčdďeěhiíjklmnoóprřsštťuůvyýzž' : undefined);
    for (const mesh of [this.mark, this.lane]) (mesh.material.uniforms.uColor as THREE.IUniform<THREE.Color>).value.set(warn);
    Object.assign(this.moment, { mode: 'wait', t: 0, breath: 0, recoil: 0, laugh: 0, dizzy: 0, hits: 0, spent: 0, soon: Infinity });
    this.age = this.away = this.flash = this.level = this.spin = 0;
    this.besideX = this.besideY = 0;
    this.held.known = false;
  }

  handle(event: FlightEvent, flight: Flight): void {
    const { figure, moment, sparks } = this;
    const now = G.uTime.value;
    if (event.type === 'foe') {
      if (event.phase === 'enter') this.call(event.who, flight);
      const f = this.figure;
      if (!f) return;
      const colors = f.style.sparks;
      f.root.getWorldPosition(this.p);
      switch (event.phase) {
        case 'charge':
          Object.assign(this.goal, { x: flight.x, y: flight.y, known: true });
          sparks.burst({ position: this.p, count: 26, colors, spread: 12, size: 0.6, life: 0.6, shape: 6, radius: 3 }, now);
          break;
        case 'parried':
          this.held.known = false;
          this.flash = 1;
          this.spin = 1;
          this.burst.fire(this.p, colors[0] as string, 9, 0.5);
          sparks.burst({ position: this.p, count: 60, colors, spread: 18, size: 0.7, life: 0.9, shape: 1, radius: 2, power: 1.4 }, now);
          f.kanka?.jolt(1);
          this.spill(f, flight, 7);
          break;
        case 'hit':
        case 'down':
          this.held.known = flight.challenge?.task.mechanic === 'lock';
          this.flash = 1;
          this.burst.fire(this.p, f.kanka ? '#5a62c8' : '#8a5a6a', 14, 0.7);
          sparks.burst({ position: this.p, count: 110, colors, spread: 20, size: 0.6, life: 1.3, radius: f.style.shield * 0.8, power: 1.2 }, now);
          if (event.phase === 'down') {
            // Captain Kaňka stays where he is, and so does what he loses.
            f.drop(this.group, this.onward(flight, flight.speed + (f.kanka ? 4 : 24)));
          }
          f.kanka?.jolt(1.4);
          this.spill(f, flight, event.phase === 'down' ? 70 : 40);
          break;
        default:
          break;
      }
    } else if (event.type === 'say') {
      figure?.kanka?.hear(event.line);
    } else if (event.type === 'answer') {
      if (!event.correct && flight.challenge?.spec.boss) moment.laugh = 1;
    } else if (event.type === 'crash') {
      if (figure && event.look === figure.who) moment.laugh = 1;
    } else if (event.type === 'sting') {
      if (figure && moment.mode === 'attack') moment.laugh = Math.max(moment.laugh, 0.6);
    } else if (event.type === 'shot' && figure && flight.duel.foe) {
      const shot = flight.duel.shots.find((s) => s.id === event.id);
      if (!shot || Math.abs(shot.s - flight.s - flight.duel.foe.ahead) > 2) return;
      moment.recoil = 1;
      sparks.burst({ position: figure.nose, count: 5, colors: figure.kanka ? ['#4a52ff', '#7a4cff'] : figure.style.sparks, spread: 6, size: 0.5, life: 0.4 }, now);
    }
  }

  /** The way the whole company flies, so many units in a second. What leaves a captain has to fly along at first. */
  private onward({ path, s }: Flight, speed: number): THREE.Vector3 {
    const { tx, ty, tz } = path.frame(s, this.frame);
    return this.q.set(tx, ty, tz).multiplyScalar(speed);
  }

  /** The letters fly out of him, together with the flight. */
  private spill({ kanka, style, root }: Figure, flight: Flight, count: number, size = 1): void {
    if (!kanka || !this.letters) return;
    this.letters.burst({ position: root.position, count, velocity: this.onward(flight, flight.speed * 1.5), spread: 26 * size, size: 1.05, life: 2.4, radius: style.size * size }, G.uTime.value);
  }

  /** Seconds until the next attack in the script, or Infinity. He takes a deep breath before it. */
  private next(flight: Flight, charges = true): number {
    const { attacks } = flight.section.foe ?? {};
    if (!attacks) return Infinity;
    const start = flight.path.starts[flight.path.section(flight.s)] ?? 0;
    let least = Infinity;
    for (const attack of attacks) {
      if (attack.kind === 'charge' && !charges) continue;
      const left = start + attack.at - flight.s;
      if (left > 0) least = Math.min(least, left);
    }
    return least / Math.max(10, flight.speed);
  }

  /** `aside`: the task card covers the left side. `alpha`: part of a step of the flight that has passed since the last one. */
  update(dt: number, flight: Flight, camera: THREE.Camera, aside: boolean, alpha = 0): void {
    this.behind = damp(this.behind + flight.struck - this.struck, 0, 5, dt);
    this.struck = flight.struck;
    // In a secret passage nobody is waiting.
    const foe = flight.way === 0 ? flight.duel.foe : null;
    if (foe && (!this.figure || this.figure.who !== foe.who)) this.call(foe.who, flight);
    const { figure, moment, last, goal } = this;
    if (!figure) return;
    const { style, root } = figure;
    const t = G.uTime.value;
    if (flight.time > OPENING) this.age += dt;

    if (foe) {
      if (foe.mode === 'aim' && moment.mode !== 'aim' && !goal.known) Object.assign(goal, { x: flight.x, y: flight.y, known: true });
      if (foe.mode !== 'aim' && foe.mode !== 'charge') goal.known = false;
      Object.assign(moment, { mode: foe.mode, t: foe.t, hits: foe.hits, spent: foe.lives > 0 ? Math.min(1, (foe.hits + this.before) / foe.lives) : 0, words: aside ? -1 : 1 });
      Object.assign(last, { ahead: foe.ahead, x: foe.x, y: foe.y });
      this.away = 0;
    } else {
      this.away += dt;
      goal.known = false;
      last.ahead += dt * (20 + 60 * this.away);
      last.y += dt * 70 * this.away;
      if (moment.mode === 'beaten') moment.t += dt;
    }
    this.letters?.update(t);
    const { mode } = moment;
    // Captain Kaňka does not run away when he is beaten. He has to say something first.
    const end = figure.kanka && mode === 'beaten' ? farewell(moment.t, figure.kanka.stay(moment.t, flight.section.challenges?.some((c) => c.boss) === true), this.held) : null;
    root.visible = end ? !end.over && flight.way === 0 : foe !== null || (flight.way === 0 && this.away < 1.2 && mode !== 'beaten');
    if (!root.visible) {
      this.shield.visible = this.mark.visible = this.lane.visible = false;
      figure.update(dt, moment);
      return;
    }

    moment.breath = damp(moment.breath, mode === 'attack' && this.next(flight) < 0.5 ? 1 : 0, 9, dt);
    moment.recoil = Math.max(0, moment.recoil - dt * 5.5);
    moment.laugh = Math.max(0, moment.laugh - dt * 0.45);
    moment.dizzy = mode === 'hurt' ? Math.max(0, 1 - moment.t / 1.7) : mode === 'beaten' ? (end ? 1 - smoothstep(moment.t, 3, 4.5) : 1) : damp(moment.dizzy, 0, 6, dt);
    if (figure.kanka) moment.soon = mode === 'attack' ? this.next(flight, false) : Infinity;

    // Where he is. The engine counts from the hero; between two steps of it the picture goes on.
    const step = (flight.speed + 30 * flight.dash * flight.dash) * STEP * alpha;
    const guard = mode === 'guard' ? 1 : 0;
    this.besideX = damp(this.besideX, guard ? (aside ? style.right[0] + 18 : style.left) : 0, 2.6, dt);
    this.besideY = damp(this.besideY, guard && aside ? style.right[1] - 3.4 : 0, 2.6, dt);
    let ahead = mode === 'charge' ? last.ahead - RAM * flight.pace * STEP * alpha : Math.max(NEAREST, last.ahead);
    if (mode === 'hurt') ahead = Math.max(last.ahead, moment.t * 60);
    const enter = Math.max(0, 1 - this.age / 1.5);
    let x = last.x + this.besideX;
    let y = last.y + this.besideY + 26 * enter * enter;
    if (mode === 'charge' && ahead < -0.5) {
      // Past the hero: over the camera and away, never through it.
      const past = smoothstep(-ahead, 0.5, 5);
      x += (goal.x < flight.x ? -1 : 1) * 6 * past;
      y += 8 * past;
    }
    const { held } = this;
    if (guard) Object.assign(held, { ahead, x, y });
    else if (held.known && (mode === 'hurt' || mode === 'beaten')) {
      const stay = 1 - smoothstep(moment.t, 0.5, 0.95);
      ahead = lerp(ahead, held.ahead, stay);
      x = lerp(x, held.x, stay);
      y = lerp(y, held.y, stay);
    }
    let turn = mode === 'beaten' ? moment.t * 7 : 0;
    let share = mode === 'beaten' ? Math.max(0.05, 1 - moment.t / 4.8) : 1;
    if (end) ({ ahead, x, y, turn, size: share } = end);
    place(root, flight.path, flight.s + step + ahead - this.behind, x, y);
    figure.kanka?.ride(root, x, y, ahead);

    // He keeps an eye on the player.
    this.look.copy(camera.position).sub(root.position);
    const own = euler.setFromQuaternion(root.quaternion, 'YXZ').y;
    const yaw = (Math.atan2(this.look.x, this.look.z) - own) * 0.8;
    this.spin = Math.max(0, this.spin - dt * 1.1);
    root.rotateY(yaw + (mode === 'wait' ? 0.35 * Math.sin(t * 0.8) : 0) + enter * enter * 9);
    if (this.spin > 0) root.rotateX(-this.spin * this.spin * 9);
    if (mode === 'beaten') root.rotateZ(turn);
    figure.size = style.size * share;
    this.flash = Math.max(0, this.flash - dt * 2.2);
    figure.flash(this.flash * 0.7);
    figure.update(dt, moment);

    if (end) this.ink(dt, figure, flight);
    else this.trail(dt, mode, figure, flight);
    if (figure.kanka?.hiccup) this.hiccup(figure, flight);
    this.guard(dt, guard, figure);
    this.warn(dt, mode, ahead, flight, step);
  }

  /** Sparks that belong to what he does. */
  private trail(dt: number, mode: Mode, figure: Figure, flight: Flight): void {
    const { sparks } = this;
    const now = G.uTime.value;
    const { position } = figure.root;
    if (mode === 'beaten' && Math.random() < dt * 30) sparks.burst({ position, count: 3, colors: ['#ffd36b', '#b56bff', '#ff7aa0'], spread: 5, size: 0.7, life: 1.2, shape: 1 }, now);
    if (mode === 'charge' && Math.random() < dt * 70) {
      // They stay behind him: nothing may cover his face now.
      this.p.set(0, 0, -4).applyQuaternion(figure.root.quaternion).add(position);
      sparks.burst({ position: this.p, count: 2, colors: figure.style.sparks, spread: 7, size: 0.8, life: 0.45, shape: 6, radius: 2.4 }, now);
    }
    if (figure.who === 'splouch' && mode !== 'charge' && Math.random() < dt * 5) {
      figure.part('helmet')?.localToWorld(this.p.set(0.4, 0.95, -0.7));
      sparks.burst({ position: this.p, count: 1, colors: ['#bff4ff', '#7fdcff'], spread: 1.4, size: 0.75, life: 1.3, shape: 3, gravity: -5, power: 1 }, now);
    }
    // After the second blow Captain Kaňka says that it is only his ear that drips.
    if (figure.kanka && this.before + this.moment.hits === 2 && mode !== 'charge' && Math.random() < dt * 22) {
      figure.part('head')?.localToWorld(this.p.set(0.5, 0.62, 0.02));
      this.look.set(2.2, 1.2, 0).applyQuaternion(figure.root.quaternion);
      sparks.burst({ position: this.p, count: 1, colors: ['#5a6bff', '#8f9dff'], velocity: this.onward(flight, flight.speed * 1.35).add(this.look), spread: 0.7, size: 0.62, life: 0.9, gravity: 15, power: 1.7 }, now);
    }
  }

  /** What is left in him comes out while he whizzes about. */
  private ink(dt: number, figure: Figure, flight: Flight): void {
    if (this.moment.t > 1.8 || Math.random() > dt * 40) return;
    this.spill(figure, flight, 2, 0.3);
    this.sparks.burst({ position: figure.root.position, count: 3, colors: figure.style.sparks, velocity: this.onward(flight, flight.speed), spread: 8, size: 0.6, life: 0.9, gravity: 9 }, G.uTime.value);
  }

  /** Hik! Something always comes out: a bubble, and now and then a letter. */
  private hiccup(figure: Figure, flight: Flight): void {
    const { kanka, nose } = figure;
    if (!kanka) return;
    kanka.hiccup = false;
    const now = G.uTime.value;
    this.sparks.burst({ position: nose, count: 4, colors: ['#8f9dff', '#c4b0ff', '#dfe6ff'], velocity: this.onward(flight, flight.speed), spread: 3, size: 0.85, life: 1.5, shape: 3, gravity: -5, power: 1.1 }, now);
    if (this.moment.mode === 'beaten' || Math.random() < 0.6) this.letters?.burst({ position: nose, count: 1, velocity: this.onward(flight, flight.speed * 1.6), spread: 2, size: 0.9, life: 2, rise: 5, radius: 0.2 }, now);
  }

  private guard(dt: number, want: number, figure: Figure): void {
    const { shield } = this;
    const t = G.uTime.value;
    this.level = damp(this.level, want, want ? 3 : 5, dt);
    const u = shield.material.uniforms as Record<string, THREE.IUniform>;
    (u.uLevel as THREE.IUniform).value = this.level;
    (u.uHit as THREE.IUniform).value = this.flash;
    shield.visible = this.level > 0.01;
    if (!shield.visible) return;
    const { shield: radius, middle, rest, size } = figure.style;
    shield.position.set(0, (middle - rest) * size, 0).applyQuaternion(figure.root.quaternion).add(figure.root.position);
    shield.quaternion.copy(figure.root.quaternion);
    shield.rotateY(t * 0.25);
    shield.scale.setScalar(radius * (1 + (1 - this.level) * 0.35 + 0.015 * Math.sin(t * 6)));
  }

  /** The ring around the place he goes for, and the way there. */
  private warn(dt: number, mode: Mode, ahead: number, flight: Flight, step: number): void {
    const { mark, lane, goal, moment } = this;
    const on = goal.known && (mode === 'aim' || (mode === 'charge' && ahead > 0.5));
    const u = mark.material.uniforms as Record<string, THREE.IUniform>;
    const alpha = u.uAlpha as THREE.IUniform<number>;
    alpha.value = damp(alpha.value, on ? 1 : 0, on ? 16 : 11, dt);
    mark.visible = alpha.value > 0.02;
    lane.visible = mark.visible;
    if (!mark.visible) return;
    const whole = SIGN + START / RAM;
    (u.uK as THREE.IUniform).value = mode === 'aim' ? moment.t / whole : clamp((SIGN + (START - Math.max(0, ahead)) / RAM) / whole, 0, 1);
    if (goal.known) place(mark, flight.path, flight.s + step + 1.2 - this.behind, goal.x, goal.y);
    mark.scale.setScalar(DANGER * 2);
    // The lane leads from him to the mark.
    lane.position.copy((this.figure as Figure).root.position);
    this.q.copy(mark.position);
    lane.lookAt(this.q);
    const long = lane.position.distanceTo(this.q);
    lane.scale.set(DANGER, DANGER, long);
    const v = lane.material.uniforms as Record<string, THREE.IUniform>;
    (v.uLong as THREE.IUniform).value = long;
    // While he comes, nothing may lie over him.
    (v.uAlpha as THREE.IUniform).value = alpha.value * smoothstep(long, 4, 14) * (mode === 'charge' ? 0.2 : 1);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [this.shield, this.mark, this.lane]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.letters?.dispose();
    this.figure?.kanka?.dispose();
    this.figure?.flash(0);
    this.figure = null;
  }
}

/** Tasks of a fight in the parts of the level that lie behind the hero. */
export function solved({ level, path, s }: Flight): number {
  return level.sections.reduce((n, section, i) => n + ((path.starts[i + 1] ?? Infinity) <= s ? (section.challenges?.filter((c) => c.boss).length ?? 0) : 0), 0);
}
const euler = new THREE.Euler();
