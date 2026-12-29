import * as THREE from 'three';

import { DEFAULT_LOOK } from '../../game/looks';
import type { Assets, ModelGroup } from '../assets';
import { filmMaterial } from '../film';
import { gearMaterial } from '../gear';
import { G } from '../globals';
import { ECHO_FUR, Hero, type HeroPose, IDLE_POSE } from '../hero';
import { Kanka } from '../kanka';
import { kankaMaterial } from '../kanka-ink';
import { materialName } from '../surface';
import { foeMaterial } from './foes-looks';
import type { FolkMood } from './folk-acts';
import { leap, rise, span, wave } from './folk-moves';

/** Old friends from World 1 who get a letter, too: they come in the bodies that they have there. */

interface Pose {
  mood: FolkMood;
  t: number;
  given?: boolean;
  gaze?: THREE.Vector3;
}

const { clamp, damp } = THREE.MathUtils;

/** An envelope with a red seal for those who do not come from the workshop of the folk. */
function envelope(): THREE.Object3D {
  const root = new THREE.Group();
  const piece = (geometry: THREE.BufferGeometry, color: string, material: string, z: number): void => {
    const tone = new THREE.Color(color);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => [tone.r, tone.g, tone.b]).flat()), 3));
    const mesh = new THREE.Mesh(geometry, foeMaterial(material));
    mesh.position.z = z;
    mesh.frustumCulled = false;
    root.add(mesh);
  };
  piece(new THREE.BoxGeometry(0.62, 0.42, 0.024), '#fff4d8', 'cloth', 0);
  const flap = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.3, 0.2), new THREE.Vector2(0, -0.04), new THREE.Vector2(0.3, 0.2)]), { depth: 0.006, bevelEnabled: false });
  piece(flap, '#f0dcae', 'cloth', 0.013);
  piece(new THREE.CylinderGeometry(0.055, 0.062, 0.02, 16).rotateX(Math.PI / 2), '#c8283a', 'claw', 0.026);
  root.visible = false;
  return root;
}

/** Shows or hides the letter with a little jump. */
function pop(letter: THREE.Object3D, wanted: boolean, size: number, dt: number): void {
  const now = damp(letter.scale.x, wanted ? size : 0.001, 9, dt);
  letter.scale.setScalar(now);
  letter.visible = now > 0.02;
}

const LIT = ['uMoonColor', 'uAmbientTop', 'uAmbientBottom'] as const;
/** How much of the light of lamps they get. */
const LAMPS = 0.4;

/**
 * World 1 knows only the moon. In the sun of World 2 its white fur and its paper would glow, so its people get a softer light:
 * by day about half of it, at night all of it, and never the full light of a lamp. Only copies of the materials are changed.
 */
class SoftLight {
  private readonly dim = Object.fromEntries(LIT.map((name) => [name, { value: new THREE.Color() }])) as Record<(typeof LIT)[number], { value: THREE.Color }>;
  private readonly lamps = { value: G.uLampColor.value.map(() => new THREE.Color()) };
  private readonly own = new Map<THREE.Material, THREE.ShaderMaterial>();

  constructor(root: THREE.Object3D) {
    root.traverse((node) => {
      if (node instanceof THREE.Mesh && node.material instanceof THREE.ShaderMaterial) node.material = this.copy(node.material);
    });
  }

  private copy(material: THREE.ShaderMaterial): THREE.ShaderMaterial {
    let own = this.own.get(material);
    if (!own) {
      own = material.clone();
      own.uniforms = { ...material.uniforms, ...this.dim, uLampColor: this.lamps };
      this.own.set(material, own);
    }
    return own;
  }

  update(): void {
    const power = ({ r, g, b }: THREE.Color): number => 0.3 * r + 0.6 * g + 0.1 * b;
    const k = Math.min(1, 1.05 / (power(G.uMoonColor.value) + 1.3 * power(G.uAmbientTop.value)));
    for (const name of LIT) this.dim[name].value.copy(G[name].value).multiplyScalar(k);
    G.uLampColor.value.forEach((color, i) => this.lamps.value[i]?.copy(color).multiplyScalar(LAMPS));
  }

  dispose(): void {
    for (const material of this.own.values()) material.dispose();
  }
}

/** Grandmother Echo with her glasses. She does not stand, she hovers in front of her door, and carries letters with her feet. */
class Echo {
  readonly root = new THREE.Group();
  private readonly hero: Hero;
  private readonly letter = envelope();
  private readonly pose: HeroPose = { ...IDLE_POSE, speed: 0 };
  private readonly gaze = new THREE.Vector3();
  private readonly beat = Math.random() * 20;
  private readonly lids: THREE.Object3D[] = [];
  private readonly light: SoftLight;
  private turn = 0;
  private asleep = 0;

  constructor(assets: Assets, shells: number) {
    this.hero = new Hero(assets.scene('hero'), { look: DEFAULT_LOOK, fur: ECHO_FUR, glasses: true, shells, density: 52 });
    // As upright as on her portrait.
    this.hero.root.rotation.x = -0.62;
    this.letter.position.set(0, -0.62, 0.02);
    this.hero.root.traverse((node) => {
      if (/^lid_/.test(node.name)) this.lids.push(node);
    });
    this.light = new SoftLight(this.hero.root);
    this.root.add(this.hero.root, this.letter);
  }

  update(dt: number, { mood, t, given = true, gaze }: Pose): void {
    const { pose, hero } = this;
    const time = G.uTime.value + this.beat;
    const happy = mood === 'happy' ? 1 : 0;
    const sorry = mood === 'sorry' ? 1 : 0;
    pose.joy = damp(pose.joy, happy ? 1 : mood === 'greet' ? 0.5 * span(t, 0.1, 0.4, 1.8, 2.4) : 0, 7, dt);
    pose.calm = mood === 'sleep' ? 1 : 0.5 * (1 - happy);
    pose.nod = 0.5 + (mood === 'greet' ? 0.35 * span(t, 0.2, 0.6, 0.9, 1.4) : 0) + (mood === 'sleep' ? 0.35 * rise(t, 0, 1.5) : 0) - 0.12 * sorry;
    pose.steerX = sorry * 0.45 * wave(t, 3.4) * span(t, 0, 0.3, 1.6, 2.2) + (mood === 'curious' ? 0.35 * wave(t, 1.6) : 0);
    pose.shout = mood === 'greet' ? 0.7 * span(t, 0.9, 1.1, 1.6, 1.9) * Math.abs(wave(t, 11)) : 0;
    this.gaze.copy(gaze ?? AHEAD).sub(this.root.position).setY((gaze ?? AHEAD).y - 1.5);
    this.turn = damp(this.turn, clamp(Math.atan2(this.gaze.x, Math.max(0.5, this.gaze.z)), -0.7, 0.7) * 0.6, 4, dt);
    pose.turn = this.turn;
    pose.gaze = this.gaze.normalize();
    const loop = happy ? Math.PI * 2 * smooth(rise(t, 0.4, 1.4)) : 0;
    hero.root.rotation.set(-0.62, 0, loop);
    hero.root.position.set(0.12 * wave(time, 0.9), 1.45 + 0.1 * wave(time, 1.7) + happy * 0.35 * Math.abs(wave(t, 5.5)) - (mood === 'sleep' ? 0.25 * rise(t, 0, 2) : 0), 0);
    hero.update(dt, pose);
    this.light.update();
    this.asleep = damp(this.asleep, mood === 'sleep' ? 1 : 0, 3, dt);
    for (const lid of this.lids) lid.rotation.x += (0.83 - lid.rotation.x) * this.asleep;
    pop(this.letter, happy > 0 && given, 0.85, dt);
    this.letter.position.set(hero.root.position.x + 0.04 * wave(time, 3), hero.root.position.y - 0.72, 0.16);
    this.letter.rotation.set(-0.12, 0.2 * wave(time, 1.3), 0.12 * wave(time, 2.1) + loop * 0.2);
  }

  dispose(): void {
    this.light.dispose();
    this.hero.dispose();
    this.root.removeFromParent();
  }
}

type Limb = { node: THREE.Object3D; at: THREE.Vector3 };
type Angles = Parameters<Kanka['pose']>[0];
type Situation = Parameters<Kanka['pose']>[1];
const ANGLES = ['lean', 'turn', 'tilt', 'headX', 'headY', 'headZ', 'aX', 'aY', 'aZ', 'bX', 'bY', 'bZ', 'legs', 'lids', 'brows', 'anger', 'dive'] as const;
const zero = (): Angles => Object.fromEntries(ANGLES.map((a) => [a, 0])) as Angles;

/** Captain Kaňka, who can write now. He is as large as a man here, and only half full. */
class Captain {
  readonly root = new THREE.Group();
  private readonly model: THREE.Object3D;
  private readonly parts = new Map<string, Limb>();
  private readonly kanka: Kanka;
  private readonly now = zero();
  private readonly want = zero();
  private readonly letter = envelope();
  private readonly situation: Situation = { mode: 'wait', t: 0, recoil: 0, laugh: 0, dizzy: 0, spent: 0.3, soon: Infinity, words: 1 };
  private readonly beat = Math.random() * 6;
  private readonly light: SoftLight;

  constructor(assets: Assets) {
    this.model = assets.clone('kanka');
    this.model.traverse((node) => {
      if (node !== this.model && node.name.startsWith('kanka_')) this.parts.set(node.name.slice(6), { node, at: node.position.clone() });
      if (!(node instanceof THREE.Mesh)) return;
      const name = materialName(node.material);
      node.material = kankaMaterial(name) ?? (name === 'film' ? filmMaterial() : gearMaterial(name, 'folk'));
      node.frustumCulled = false;
    });
    this.light = new SoftLight(this.model);
    this.root.add(this.model, this.letter);
    this.kanka = new Kanka(this.parts);
    this.kanka.arrive();
  }

  private set(name: string, x: number, y: number, z: number, up = 0): void {
    const part = this.parts.get(name);
    if (!part) return;
    part.node.rotation.set(x, y, z);
    part.node.position.set(part.at.x, part.at.y + up, part.at.z);
  }

  update(dt: number, { mood, t, given = true, gaze }: Pose): void {
    const { now, want, situation: m, model } = this;
    this.light.update();
    const time = G.uTime.value + this.beat;
    for (const a of ANGLES) want[a] = 0;
    m.t = time;
    m.laugh = damp(m.laugh, mood === 'happy' ? 1 : 0, 6, dt);
    this.kanka.pose(want, m, mood === 'wait' ? time : 1.2 * wave(time, 0.2));
    let hop = 0;
    if (mood === 'happy') {
      hop = 0.45 * Math.abs(wave(t, 6)) * (1 - 0.7 * rise(t, 2, 2.6));
      Object.assign(want, { lids: 0.7, brows: 1.3, anger: -0.6, aX: -0.7 + 0.25 * wave(t, 12), legs: 0.4 * wave(t, 12), tilt: 0.14 * wave(t, 6), headX: -0.12 });
    } else if (mood === 'greet') {
      const up = span(t, 0.05, 0.4, 1.5, 2);
      Object.assign(want, { aX: -0.85 * up, aZ: -0.25 * up, headZ: 0.16 * up, brows: 1.2 * up, lids: -0.2, lean: 0.16 * span(t, 0.5, 0.8, 1, 1.4) });
      hop = 0.2 * leap(t, 0.1, 0.35);
    } else if (mood === 'curious') Object.assign(want, { lean: 0.22, headZ: 0.22 * wave(t, 1.2), brows: 1.2, lids: -0.35 });
    else if (mood === 'sorry') Object.assign(want, { headZ: 0.26, brows: 1.4, anger: -1, lids: 0.1, headX: 0.12, aX: -0.3 * span(t, 0, 0.3, 1.4, 2), tilt: 0.06 });
    else if (mood === 'sleep') Object.assign(want, { headX: 0.4 + 0.05 * wave(t, 2), lids: 1.05, tilt: 0.12, brows: 0 });
    const eyes = gaze ?? AHEAD;
    if (mood !== 'sleep') want.headY += clamp(Math.atan2(eyes.x, Math.max(0.5, eyes.z)), -0.7, 0.7) * 0.8;
    for (const a of ANGLES) now[a] = damp(now[a], want[a], 7, dt);

    const ha = wave(time, 20) * m.laugh;
    model.rotation.set(now.lean + ha * 0.02, now.turn, now.tilt, 'YXZ');
    model.scale.setScalar(SIZE);
    model.position.set(0, FEET * SIZE + hop, 0);
    this.set('head', now.headX + ha * 0.06, now.headY, now.headZ + 0.03 * wave(time, 1.9));
    this.set('arm_a', now.aX, now.aY, now.aZ);
    this.set('arm_b', now.bX, now.bY, now.bZ);
    this.set('legs', now.legs, 0, 0.03 * wave(time, 1.7));
    this.set('lids', now.lids + (wave(time, 0.9) > 0.985 ? 0.9 : 0), 0, 0);
    this.set('brow_l', 0, 0, -now.anger * 0.35, now.brows * 0.09);
    this.set('brow_r', 0, 0, now.anger * 0.35, now.brows * 0.09);
    this.set('tash', Math.abs(ha) * 0.1, 0, 0.03 * wave(time, 9));
    this.set('helmet', 0, 0, 0);
    this.kanka.ride(this.root, 0, hop, 0);
    this.kanka.move(dt, m, model, () => false);
    // His belly is his table: there the letter lies under his hand.
    pop(this.letter, mood === 'happy' && given, 1.15, dt);
    this.letter.position.set(0.44, (FEET - 0.06) * SIZE + hop, 1.02);
    this.letter.rotation.set(-0.16, 0.42, 0.1 + 0.06 * wave(t, 6));
  }

  dispose(): void {
    this.light.dispose();
    this.kanka.dispose();
    this.root.removeFromParent();
  }
}
/** Units for one of the model, and how far his soles are below its origin. */
const SIZE = 0.76;
const FEET = 1.86;

const smooth = (k: number): number => k * k * (3 - 2 * k);
const AHEAD = new THREE.Vector3(0, 1, 8);

export const GUESTS: Record<'echo' | 'kanka', { group: ModelGroup; tall: number; make: (assets: Assets, shells: number) => Echo | Captain }> = {
  echo: { group: 'hero', tall: 2, make: (assets, shells) => new Echo(assets, shells) },
  kanka: { group: 'kanka', tall: 2.6, make: (assets) => new Captain(assets) },
};
