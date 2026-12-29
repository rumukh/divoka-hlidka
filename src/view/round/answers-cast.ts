import * as THREE from 'three';

import type { Option } from '../../game/types';
import type { Lang, Text } from '../../learn/types';
import type { Sparks } from '../effects';
import { G } from '../globals';
import { figureLabel, label } from '../labels';
import { type Bits, Board, clamp, damp, hump, LEAVES, lerp, Mark, Picture, type Season, shade, smoothstep, spring, type Workshop } from './answers-board';

/** Everybody who can be an answer: letterboxes, round doors, hollow logs, parcels to step on, and letters with wings. */

/** The words over the two logs. */
const SIGNS: Readonly<Record<string, Text>> = { ANO: { cs: 'ANO', en: 'YES' }, NE: { cs: 'NE', en: 'NO' } };
/** Pictures are drawn with light lines: they need a dark ground. */
const SLATE = '#15225a';

export interface Kit {
  workshop: Workshop;
  bits: Bits;
  sparks: Sparks;
  season: Season;
  lang(): Lang;
}

/** `rise`: comes out of the ground. `right`, `wrong`: what it does when it was chosen. `leave`: goes away. `away`: not there. */
export type Phase = 'rise' | 'stand' | 'right' | 'wrong' | 'leave' | 'away';

/** Where the aim is shown: around this thing, so large and so round. */
export interface Frame {
  object: THREE.Object3D;
  half: THREE.Vector2;
  round: number;
}

const at = new THREE.Vector3();
const to = new THREE.Vector3();
const turn = new THREE.Quaternion();

export abstract class Actor {
  /** Stands where the answer is, and looks at the player. */
  readonly root = new THREE.Group();
  /** Everything that hops, leans and is squashed. */
  protected readonly body = new THREE.Group();
  phase: Phase = 'away';
  protected t = 0;
  aimed = false;
  /** The solution is shown, and this is it. */
  solved = false;
  /** How much she looks at it, 0 to 1. */
  protected look = 0;
  protected readonly random = Math.random() * 10;
  /** How long it takes to rise. */
  protected haste = 0.6;
  protected size = 1;
  abstract readonly frame: Frame;

  constructor(protected readonly kit: Kit) {
    this.root.add(this.body);
    this.root.visible = false;
  }

  /** `wait`: seconds until it comes. `size`: smaller than 1 where many stand side by side. */
  show(option: Option, wait: number, size = 1, haste = 0.6): void {
    this.phase = 'rise';
    this.t = -wait;
    this.look = 0;
    this.aimed = this.solved = false;
    this.size = size;
    this.haste = haste;
    this.root.visible = false;
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    this.write(option);
  }

  protected abstract write(option: Option): void;
  /** Everything it does by itself. `rise` and `leave` are done here. */
  protected abstract pose(dt: number, time: number, camera: THREE.Camera): void;

  /** She is on her way to it. */
  expect(): void {}

  struck(good: boolean): void {
    this.enter(good ? 'right' : 'wrong');
  }

  leave(wait = 0): void {
    if (this.phase === 'leave' || this.phase === 'away') return;
    this.enter('leave');
    this.t = -wait;
  }

  /** What it does in these phases ends by itself. */
  protected readonly ends: readonly Phase[] = ['right'];

  /** It is not needed any more. Whoever is busy goes when that is done. */
  dismiss(wait = 0): void {
    if (!this.ends.includes(this.phase)) this.leave(wait);
  }

  protected enter(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
  }

  /** Middle of what is written on it, in the world. */
  heart(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return this.frame.object.getWorldPosition(out);
  }

  get here(): boolean {
    return this.phase !== 'away';
  }

  /** True in the picture in which `moment` is passed. */
  protected passes(moment: number, dt: number): boolean {
    return this.t >= moment && this.t - dt < moment;
  }

  /** `flat`: how much it is squashed; it gets wider for that. */
  protected shape(high: number, flat = 0): void {
    const wide = 1 + 0.5 * flat;
    this.body.scale.set(wide, Math.max(0.001, high * (1 - flat)), wide).multiplyScalar(this.size);
  }

  update(dt: number, camera: THREE.Camera): void {
    if (this.phase === 'away') return;
    this.t += dt;
    this.look = damp(this.look, (this.aimed || this.solved) && this.phase === 'stand' ? 1 : 0, 9, dt);
    if (this.phase === 'rise') this.emerge();
    else if (this.phase === 'leave') this.vanish(dt);
    if (this.root.visible) this.pose(dt, G.uTime.value, camera);
  }

  /** Out of the ground: first flat, then a little too long. */
  protected emerge(): void {
    if (this.t < 0) return;
    if (!this.root.visible) {
      this.root.visible = true;
      this.kit.bits.puff(this.kit.season, this.root.getWorldPosition(at), this.size);
    }
    const k = this.t / this.haste;
    this.shape(1, 0.86 * (1 - spring(k)));
    if (k >= 1) this.enter('stand');
  }

  protected vanish(dt: number): void {
    if (this.t < 0) return;
    const k = this.t / 0.34;
    this.shape(1, -0.08 * hump(k, 0, 0.35) + 0.97 * smoothstep(k, 0.3, 1));
    if (this.passes(0.24, dt)) this.kit.bits.puff(this.kit.season, this.root.getWorldPosition(at), 0.8 * this.size);
    if (k >= 1) this.hide();
  }

  protected hide(): void {
    this.phase = 'away';
    this.root.visible = false;
  }

  protected glitter(position: THREE.Vector3, count = 34): void {
    const { sparks, bits } = this.kit;
    const now = G.uTime.value;
    sparks.burst({ position, count, colors: ['#ffd36b', '#fff2c0', '#ff9c4a'], spread: 8, size: 0.34, life: 0.9, power: 1.3 }, now);
    sparks.burst({ position, count: Math.round(count / 3), colors: ['#ffe27a', '#ffffff'], spread: 7, size: 0.5, life: 1.1, shape: 1, power: 1.2 }, now);
    bits.blow({ position, count: Math.round(count / 3), bit: 5, colors: ['#fff4d8'], size: 0.17, radius: 0.3, spread: 4.5, up: 5, life: 1.7 });
  }

  dispose(): void {
    for (const each of this.writings()) each.dispose();
  }
  protected abstract writings(): { dispose(): void }[];
}

// ------------------------------------------------------------------------------ letterboxes

export const BOXES = ['mail_box_street', 'mail_box_bird', 'mail_box_log', 'mail_box_alp'] as const;

export class Letterbox extends Actor {
  readonly frame: Frame;
  protected override readonly ends: readonly Phase[] = ['right', 'wrong'];
  private readonly board = new Board({ half: [1.52, 0.5], round: 0.16 });
  private readonly flag: THREE.Object3D;
  private readonly flap: THREE.Object3D;
  /** Somebody who lives in the box. */
  private readonly guest: THREE.Object3D | undefined;
  private readonly letter = new THREE.Group();
  private readonly mark = new Mark(1.36);
  private readonly slot = new THREE.Vector3();
  private readonly home = new THREE.Vector3();
  private mouth = 0;
  private raised = 0;

  constructor(kit: Kit, name: (typeof BOXES)[number]) {
    super(kit);
    const { workshop } = kit;
    const model = workshop.model(name);
    const sign = workshop.part(model, `${name}_sign`);
    this.flag = workshop.part(model, `${name}_flag`);
    this.flap = workshop.part(model, `${name}_flap`);
    this.guest = model.getObjectByName(`${name}_guest`);
    if (this.guest) this.home.copy(this.guest.position);
    this.slot.copy(this.flap.position).add(at.set(0, -0.2, 0.15));
    this.board.mesh.position.z = 0.005;
    sign.add(this.board.mesh);
    this.frame = { object: sign, half: new THREE.Vector2(1.66, 0.64), round: 0.28 };
    // The side with the address lies in front: there the post office leaves its marks.
    const paper = workshop.model('mail_letter');
    paper.rotation.y = Math.PI;
    this.mark.mesh.position.set(-0.01, -0.08, 0.215);
    this.mark.mesh.rotation.z = 0.13;
    this.letter.add(paper, this.mark.mesh);
    this.letter.visible = false;
    this.root.add(shade(2.1, 1.6), this.letter);
    this.body.add(model);
  }

  protected write(option: Option): void {
    const picture = option.figure !== undefined && option.label === '';
    this.board.color(picture ? SLATE : '#fff4d6');
    this.board.write(picture && option.figure ? figureLabel(option.figure, this.kit.lang()) : label(option.label, 'sign'));
    this.mark.speak(this.kit.lang());
    this.letter.visible = false;
    this.mouth = 0;
    this.raised = 0;
  }

  override expect(): void {
    this.mouth = 1;
  }

  protected pose(dt: number, time: number, camera: THREE.Camera): void {
    const { phase, look, body, board, random } = this;
    const q = time + random;
    let open = this.mouth > 0 && phase === 'stand' ? 1 : 0.06 + look * (0.3 + 0.07 * Math.sin(q * 5));
    let lean = 0.012 * Math.sin(q * 1.6) + look * 0.11;
    let shake = 0;
    if (phase === 'stand') {
      const nod = this.solved ? Math.abs(Math.sin(time * 4.2)) * 0.13 : 0;
      this.shape(1 + 0.012 * Math.sin(q * 2.3) + 0.025 * look, -nod * 0.5);
      body.position.y = nod;
    }
    if (phase === 'right') {
      open = this.t < 0.17 ? 1 : 1 - smoothstep(this.t, 0.17, 0.25);
      this.receive(dt);
      lean = 0;
      this.raised = spring((this.t - 0.24) / 0.55);
    } else if (phase === 'wrong') {
      const quarrel = smoothstep(this.t, 0.16, 0.24) * (1 - smoothstep(this.t, 0.7, 0.95));
      shake = Math.sin(this.t * 27) * 0.36 * quarrel;
      open = this.t < 0.14 ? 1 : this.t < 0.4 ? 0 : 1 - smoothstep(this.t, 0.55, 0.8);
      lean = 0.16 * hump(this.t, 0.36, 0.7);
      this.refuse(dt, camera);
    } else if (phase === 'leave') this.raised = 0;
    body.rotation.set(lean, shake, 0);
    this.flap.rotation.x = damp(this.flap.rotation.x, -1.25 * open, 22, dt);
    this.flag.rotation.x = lerp(-1.78, 0, this.raised) + 0.05 * Math.sin(q * 6) * this.raised;
    if (this.guest) this.peep(q, look);
    board.glow = damp(board.glow, phase === 'right' ? 1 - smoothstep(this.t, 0.5, 1.4) * 0.7 : look * (this.solved ? 0.75 + 0.25 * Math.sin(time * 5) : 0.8), 10, dt);
  }

  /** Whoever lives here looks out when somebody comes, and draws back when there is trouble. */
  private peep(q: number, look: number): void {
    const guest = this.guest as THREE.Object3D;
    const joy = this.phase === 'right' ? Math.abs(Math.sin(this.t * 9)) * (1 - smoothstep(this.t, 1.2, 1.8)) : 0;
    guest.position.z = this.home.z + 0.02 + 0.13 * look + 0.2 * joy - (this.phase === 'wrong' ? 0.35 : 0);
    guest.rotation.set(0.1 * Math.sin(q * 2.3), 0.35 * Math.sin(q * 0.9), 0.28 * Math.sin(q * 1.3) + 0.3 * joy);
  }

  /** The letter goes in, the flag up, and the box is happy. */
  private receive(dt: number): void {
    const { letter, body, t } = this;
    letter.visible = t < 0.18;
    if (letter.visible) this.carry(smoothstep(t, 0, 0.17), 0.8, 0.45);
    const beat = Math.max(0, t - 0.2) / 0.36;
    const force = Math.max(0, 1 - beat / 4);
    const high = beat > 0 ? Math.abs(Math.sin(beat * Math.PI)) * force : 0;
    body.position.y = high * 0.62;
    this.shape(1, beat > 0 ? 0.17 * force * Math.cos(beat * Math.PI * 2) * smoothstep(beat, 0, 0.1) : 0);
    if (this.passes(0.2, dt)) this.glitter(body.localToWorld(at.copy(this.slot)), 40);
    for (const landing of [0.56, 0.92]) if (this.passes(landing, dt)) this.kit.bits.puff(this.kit.season, this.root.getWorldPosition(at), 0.5);
    if (t > 2.1) this.leave();
  }

  /** From her paws into the slot. */
  private carry(k: number, first: number, last: number): void {
    const { letter, root } = this;
    root.worldToLocal(at.copy(G.uHeroPos.value)).add(to.set(0, 0.9, 0.4));
    letter.position.lerpVectors(at, to.copy(this.slot).multiplyScalar(this.size), k);
    letter.rotation.set(-0.5 * (1 - k), 0, 0);
    letter.scale.setScalar(lerp(first, last, k));
  }

  /** It spits the letter out, and there is a mark on it. */
  private refuse(dt: number, camera: THREE.Camera): void {
    const { letter, root, t } = this;
    letter.visible = t < 0.14 || (t > 0.42 && t < 2.05);
    this.mark.press(t < 0.5 ? 0 : smoothstep(t, 0.68, 0.79));
    if (t < 0.14) this.carry(smoothstep(t, 0, 0.13), 0.8, 0.45);
    else if (letter.visible) {
      const out = spring((t - 0.42) / 0.5);
      const down = smoothstep(t, 1.62, 2.05);
      at.copy(this.slot).multiplyScalar(this.size);
      letter.position.set(at.x, lerp(at.y, 2.35, out) - 1.6 * down * down, lerp(at.z, 2.5, out));
      // Towards her, so that she can read it.
      root.getWorldQuaternion(turn).invert().multiply(camera.quaternion);
      letter.quaternion.slerpQuaternions(letter.quaternion.identity(), turn, 0.85);
      letter.rotateZ(-0.09 + 0.5 * (1 - out) + 0.03 * Math.sin(t * 5) + 1.4 * down);
      const thump = 1 - 0.13 * hump(t, 0.76, 0.92);
      letter.scale.setScalar(lerp(0.5, 2.3, clamp(out, 0, 1.06)) * thump * (1 - 0.8 * down));
    }
    if (this.passes(0.42, dt)) this.kit.bits.blow({ position: this.body.localToWorld(at.copy(this.slot)), count: 7, bit: 0, colors: ['#fff6e4', '#e8dcc8'], size: 0.5, radius: 0.2, spread: 2, up: 1.4, life: 0.6 });
    const fold = (t - 1.0) / 0.42;
    this.shape(1, fold < 0 ? 0.07 * hump(t, 0.36, 0.56) : -0.06 * hump(fold, 0, 0.35) + 0.97 * smoothstep(fold, 0.3, 1));
    this.body.visible = fold < 1;
    if (this.passes(1.34, dt)) this.kit.bits.puff(this.kit.season, this.root.getWorldPosition(at), 0.8);
    if (t > 2.05) {
      this.body.visible = true;
      this.hide();
    }
  }

  protected writings(): { dispose(): void }[] {
    return [this.board, this.mark];
  }
}

// ------------------------------------------------------------------------------------ doors

export class Door extends Actor {
  readonly frame: Frame;
  private readonly picture = new Picture(2.37);
  private readonly left: THREE.Object3D;
  private readonly right: THREE.Object3D;
  private readonly rim: THREE.Object3D;
  private readonly mark = new Mark(3.7, 'closed');

  constructor(kit: Kit, name: 'mail_door_burrow' | 'mail_door_town') {
    super(kit);
    const { workshop } = kit;
    const model = workshop.model(name);
    this.left = workshop.part(model, `${name}_left`);
    this.right = workshop.part(model, `${name}_right`);
    this.rim = workshop.part(model, `${name}_rim`);
    this.picture.mesh.position.copy(this.rim.position).z += 0.03;
    this.mark.mesh.position.copy(this.rim.position).z += 0.16;
    this.mark.mesh.rotation.z = 0.2;
    model.add(this.picture.mesh, this.mark.mesh);
    this.frame = { object: this.rim, half: new THREE.Vector2(0, 0), round: 2.7 };
    this.root.add(shade(4.4, 1.3));
    this.body.add(model);
  }

  protected write(option: Option): void {
    const made = option.figure ? figureLabel(option.figure, this.kit.lang()) : label(option.label, 'gate');
    this.picture.show(made, option.figure !== undefined);
    this.mark.speak(this.kit.lang());
    this.left.rotation.y = this.right.rotation.y = 0;
    this.rim.scale.setScalar(1);
  }

  protected pose(dt: number, time: number): void {
    const { phase, look, body, picture, t } = this;
    if (phase === 'stand') this.shape(1 + 0.02 * look + (this.solved ? 0.018 * Math.sin(time * 5) : 0));
    picture.glow = damp(picture.glow, phase === 'right' ? 1 : look, 9, dt);
    let shake = 0;
    if (phase === 'right') {
      picture.open = smoothstep(t, 0, 0.32);
      const wide = 1.9 * spring((t - 0.03) / 0.6);
      this.left.rotation.y = wide;
      this.right.rotation.y = -wide;
      // The golden rim settles in the frame, out of her way.
      this.rim.scale.setScalar(1 + 0.13 * smoothstep(t, 0, 0.2));
      this.shape(1, -0.05 * hump(t, 0, 0.3) + 0.03 * hump(t, 0.3, 0.55));
      if (this.passes(0.04, dt)) this.cheer();
      if (t > 1) this.leave();
    } else if (phase === 'wrong') {
      shake = Math.sin(t * 34) * 0.16 * (1 - smoothstep(t, 0.1, 0.6));
      picture.grey = smoothstep(t, 0.1, 0.5);
      this.mark.press(smoothstep(t, 0.34, 0.46));
      this.left.rotation.y = 0.12 * Math.abs(shake) * 4;
      this.right.rotation.y = -this.left.rotation.y;
    }
    body.position.x = shake;
  }

  private cheer(): void {
    const { sparks, bits, season } = this.kit;
    const middle = this.heart(at);
    sparks.burst({ position: middle, count: 70, colors: ['#ffd36b', '#fff2c0', '#9fc4ff'], spread: 9, size: 0.34, life: 1, radius: 2.4, power: 1.2 }, G.uTime.value);
    bits.blow({ position: middle, count: 26, bit: season === 'autumn' ? 1 : 4, colors: season === 'autumn' ? LEAVES : ['#ffb040', '#ff7ab0', '#fff4d8', '#7fb0ff'], size: 0.2, radius: 2, spread: 5, up: 4, life: 1.8 });
  }

  protected writings(): { dispose(): void }[] {
    return [this.picture, this.mark];
  }
}

// ------------------------------------------------------------------------------- hollow logs

export class Log extends Actor {
  readonly frame: Frame;
  private readonly board = new Board({ half: [1.62, 0.62], round: 0.21 });
  private readonly lid: THREE.Object3D;
  private readonly mark = new Mark(2.7, 'closed');

  constructor(kit: Kit, name: 'mail_log_a' | 'mail_log_b') {
    super(kit);
    const { workshop } = kit;
    const model = workshop.model(name);
    const sign = workshop.part(model, `${name}_sign`);
    this.lid = workshop.part(model, `${name}_lid`);
    this.board.mesh.position.z = 0.005;
    this.mark.mesh.position.set(0, -1.6, 0.17);
    this.mark.mesh.rotation.z = 0.2;
    this.lid.add(this.mark.mesh);
    sign.add(this.board.mesh);
    this.frame = { object: sign, half: new THREE.Vector2(1.76, 0.76), round: 0.34 };
    const spot = shade(3, 3.2);
    spot.position.z = 0.5;
    this.root.add(spot);
    this.body.add(model);
  }

  protected write(option: Option): void {
    const yes = option.label === 'ANO';
    this.board.color(yes ? '#1a9a5c' : option.label === 'NE' ? '#8440d8' : '#fff4d6', SIGNS[option.label] ? '#fffbea' : undefined);
    this.board.write(label(SIGNS[option.label]?.[this.kit.lang()] ?? option.label, 'sign'));
    this.mark.speak(this.kit.lang());
    this.lid.visible = false;
  }

  protected pose(dt: number, time: number): void {
    const { phase, look, body, board, lid, t } = this;
    const q = time + this.random;
    let roll = 0;
    if (phase === 'stand') {
      this.shape(1, -0.02 * look - (this.solved ? 0.03 * Math.abs(Math.sin(time * 4)) : 0));
      roll = 0.008 * Math.sin(q * 1.4);
    } else if (phase === 'right') {
      const beat = t / 0.4;
      this.shape(1, 0.07 * Math.max(0, 1 - beat / 3) * Math.sin(beat * Math.PI * 2));
      if (this.passes(0.02, dt)) this.cheer();
      if (t > 1.05) this.leave();
    } else if (phase === 'wrong') {
      // A lid falls into its mouth.
      lid.visible = true;
      const k = clamp(t / 0.2, 0, 1);
      lid.rotation.x = 1.5 * (1 - k * k) + 0.16 * hump(t, 0.2, 0.36);
      this.mark.press(smoothstep(t, 0.42, 0.54));
      board.grey = smoothstep(t, 0.2, 0.6);
      roll = Math.sin(t * 30) * 0.05 * (1 - smoothstep(t, 0.2, 0.7)) * smoothstep(t, 0.15, 0.22);
      if (this.passes(0.2, dt)) this.kit.bits.puff(this.kit.season, this.root.localToWorld(at.set(0, 0.2, 2.9)), 0.8);
    }
    body.rotation.z = roll;
    board.glow = damp(board.glow, phase === 'right' ? 1 : look, 9, dt);
  }

  private cheer(): void {
    this.glitter(this.heart(at), 44);
    const { bits, season } = this.kit;
    bits.blow({ position: this.root.localToWorld(at.set(0, 3.6, 0)), count: 20, bit: season === 'winter' ? 0 : 1, colors: season === 'winter' ? ['#ffffff', '#e0eeff'] : LEAVES, size: season === 'winter' ? 0.5 : 0.22, radius: 1.6, spread: 3.5, up: 4, life: 1.6 });
  }

  protected writings(): { dispose(): void }[] {
    return [this.board, this.mark];
  }
}

// ---------------------------------------------------------------------------------- parcels

export const PARCELS = ['mail_parcel_a', 'mail_parcel_b', 'mail_parcel_c'] as const;

/** Light that spreads over the top of a parcel. */
function gleam(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0 }, uTime: G.uTime },
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz / 2.3; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform float uPower, uTime;
        void main() {
          float r = length(vP), ring = smoothstep(0.16, 0.0, abs(r - 0.66 - 0.03 * sin(uTime * 4.0)));
          float a = (0.75 * ring + 0.42 * smoothstep(0.7, 0.1, r)) * uPower * smoothstep(1.0, 0.8, r);
          gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.12), vec3(1.3, 1.1, 0.6), ring) * 1.2, a);
        }`,
    }),
  );
  mesh.renderOrder = 26;
  mesh.visible = false;
  return mesh;
}

export class Parcel extends Actor {
  readonly frame: Frame;
  protected override readonly ends: readonly Phase[] = ['wrong'];
  private readonly board = new Board({ half: [1.4, 0.55], round: 0.15 });
  private readonly light = gleam();

  constructor(kit: Kit, name: (typeof PARCELS)[number]) {
    super(kit);
    const model = kit.workshop.model(name);
    const sign = kit.workshop.part(model, `${name}_sign`);
    // A little towards the eyes of somebody who looks down on it.
    sign.rotation.x = -0.16;
    this.board.mesh.position.z = 0.005;
    sign.add(this.board.mesh);
    this.light.position.y = 0.6;
    this.frame = { object: sign, half: new THREE.Vector2(1.53, 0.68), round: 0.26 };
    this.root.add(shade(1.9, 1.8));
    this.body.add(model, this.light);
  }

  protected write(option: Option): void {
    this.board.write(label(option.label, 'sign'));
    this.light.visible = false;
  }

  protected pose(dt: number, time: number): void {
    const { phase, look, body, board, light, t } = this;
    if (phase === 'stand') {
      this.shape(1 + 0.03 * look, -(this.solved ? 0.06 * Math.abs(Math.sin(time * 4)) : 0));
      body.position.y = 0.05 * look;
    } else if (phase === 'right') {
      // It gives way under her, and comes back.
      const give = 0.24 * hump(t, 0, 0.16) - 0.06 * hump(t, 0.16, 0.34) + 0.06 * smoothstep(t, 0.2, 0.4);
      this.shape(1, give);
      body.position.y = 0;
      if (this.passes(0.02, dt)) this.glitter(this.root.localToWorld(at.set(0, 0.7, 0)), 26);
    } else if (phase === 'wrong') this.tumble(dt);
    light.visible = phase === 'right';
    (light.material.uniforms.uPower as THREE.IUniform).value = phase === 'right' ? smoothstep(t, 0, 0.12) * (0.65 + 0.35 * (1 - smoothstep(t, 0.3, 1))) : 0;
    board.glow = damp(board.glow, phase === 'right' ? 1 : look, 11, dt);
  }

  /** It sways and sinks into the ground. */
  private tumble(dt: number): void {
    const { body, t } = this;
    const sway = smoothstep(t, 0, 0.1) * (1 - smoothstep(t, 0.5, 0.7));
    body.rotation.set(0.1 * Math.sin(t * 19) * sway, 0, 0.2 * Math.sin(t * 24) * sway);
    const k = smoothstep(t, 0.48, 0.86);
    body.position.y = -2.1 * k * k;
    this.shape(1, 0.2 * hump(t, 0, 0.14));
    this.board.grey = smoothstep(t, 0.1, 0.4);
    if (this.passes(0.52, dt)) this.kit.bits.puff(this.kit.season, this.root.getWorldPosition(at), 1);
    if (t > 0.9) this.hide();
  }

  protected writings(): { dispose(): void }[] {
    return [this.board, this.light.geometry, this.light.material];
  }
}

// ------------------------------------------------------------------------- letters with wings

/** Height of the sheet, and how much wider than its writing it is. */
const SHEET = { wide: 2.4, high: 1.16, least: 1.72, most: 3.3 } as const;

export class Airmail extends Actor {
  readonly frame: Frame;
  protected override readonly ends: readonly Phase[] = ['right', 'wrong'];
  private readonly board = new Board({ half: [1.14, 0.53], round: 0.07 });
  private readonly paper = new THREE.Group();
  private readonly sheet: THREE.Object3D;
  private readonly wings: readonly [THREE.Object3D, THREE.Object3D];
  private readonly crumple: THREE.Object3D;
  private readonly away = new THREE.Vector3();
  private readonly start = new THREE.Vector3();

  constructor(
    kit: Kit,
    private readonly index: number,
  ) {
    super(kit);
    const { workshop } = kit;
    this.sheet = workshop.model('mail_airmail');
    this.wings = [workshop.part(this.sheet, 'mail_airmail_left'), workshop.part(this.sheet, 'mail_airmail_right')];
    this.crumple = workshop.model('mail_crumple');
    this.crumple.visible = false;
    this.board.mesh.position.z = 0.012;
    this.paper.add(this.sheet, ...this.wings, this.board.mesh);
    this.body.add(this.paper, this.crumple);
    this.frame = { object: this.paper, half: new THREE.Vector2(1.2, 0.58), round: 0.16 };
  }

  protected write(option: Option): void {
    const made = label(option.label, 'sign');
    const wide = clamp(SHEET.high * made.aspect * 0.77 + 0.22, SHEET.least, SHEET.most);
    this.sheet.scale.x = wide / SHEET.wide;
    this.wings.forEach((wing, i) => (wing.position.x = (i ? 1 : -1) * (wide / 2 - 0.06)));
    this.board.resize(wide / 2 - 0.05, SHEET.high / 2 - 0.05);
    this.board.write(made);
    this.frame.half.set(wide / 2 + 0.05, SHEET.high / 2 + 0.05);
    this.paper.visible = true;
    this.crumple.visible = false;
    this.away.set((this.index % 2 ? 1 : -1) * (5 + (this.index % 3)), 5 + (this.index % 4), -3);
  }

  /** They come on the wind and go with it. */
  protected override emerge(): void {
    if (this.t < 0) return;
    this.root.visible = true;
    if (this.t >= this.haste) this.enter('stand');
  }
  protected override vanish(): void {
    if (this.t > 0.6) this.hide();
  }

  protected pose(dt: number, time: number, camera: THREE.Camera): void {
    const { phase, look, body, paper, t, away } = this;
    const q = time + this.random;
    const calm = 1 - 0.65 * look;
    this.root.getWorldQuaternion(turn).invert();
    paper.quaternion.copy(turn).multiply(camera.quaternion);
    paper.rotateY(0.13 * Math.sin(q * 0.9) * calm);
    paper.rotateZ(0.075 * Math.sin(q * 1.3 + 1) * calm);
    let far = 0;
    if (phase === 'rise') far = 1 - spring(t / this.haste);
    else if (phase === 'leave') far = smoothstep(t, 0, 0.6) ** 2 * 1.7;
    const circle = far * 5 + this.random;
    body.position.set(0.17 * Math.sin(q * 1.1) * calm + away.x * far + Math.sin(circle) * far, 0.15 * Math.sin(q * 1.7) * calm + away.y * far, away.z * far + Math.cos(circle) * far);
    let size = (1 + 0.1 * look + (this.solved ? 0.05 * Math.sin(time * 6) : 0)) * (phase === 'rise' ? smoothstep(t, 0, 0.25) : 1 - smoothstep(phase === 'leave' ? t : 0, 0.4, 0.6));
    const beat = phase === 'stand' ? 3.4 + 2.5 * look : 11;
    this.wings.forEach((wing, i) => (wing.rotation.y = (i ? 1 : -1) * (0.42 + 0.5 * Math.sin(q * beat))));
    if (phase === 'right') size = this.caught(dt);
    else if (phase === 'wrong') size = this.crushed(dt);
    body.scale.setScalar(Math.max(0.001, size * this.size));
    this.board.glow = damp(this.board.glow, phase === 'right' ? 1 : look, 11, dt);
  }

  /** Into her bag. */
  private caught(dt: number): number {
    const { body, root, t } = this;
    if (t <= dt) {
      this.start.copy(body.position);
      this.kit.sparks.burst({ position: body.getWorldPosition(at), count: 26, colors: ['#ffd36b', '#fff2c0', '#ffffff'], spread: 6, size: 0.3, life: 0.7, power: 1.3 }, G.uTime.value);
    }
    const k = clamp(t / 0.42, 0, 1);
    root.worldToLocal(to.copy(G.uHeroPos.value)).y += 0.55;
    body.position.lerpVectors(this.start, to, k * k).y += 0.7 * Math.sin(k * Math.PI);
    if (t < 0.4) this.kit.sparks.burst({ position: body.getWorldPosition(at), count: 1, colors: ['#ffd36b', '#fff2c0'], spread: 0.8, size: 0.3, life: 0.5 }, G.uTime.value);
    if (k >= 1) this.hide();
    return (1 + 0.25 * hump(k, 0, 0.35)) * lerp(1, 0.22, k * k);
  }

  /** The wind crushes it to a ball, which falls down and rolls. */
  private crushed(dt: number): number {
    const { paper, crumple, body, t } = this;
    this.board.grey = smoothstep(t, 0, 0.2);
    const k = smoothstep(t, 0.08, 0.34);
    paper.rotateZ(Math.sin(t * 40) * 0.22 * (1 - k));
    paper.scale.set(1 - 0.72 * k, 1 - 0.3 * k + 0.12 * Math.sin(t * 50) * (1 - k), 1);
    paper.visible = k < 0.96;
    crumple.visible = k > 0.25;
    crumple.scale.setScalar(lerp(0.4, 1, k));
    if (this.passes(0.3, dt)) this.kit.bits.blow({ position: body.getWorldPosition(at), count: 9, bit: 2, colors: ['#fff4d8', '#e8d8b4'], size: 0.11, radius: 0.4, spread: 3, up: 1.5, life: 1 });
    // The root stands in the air; the ground is so far below it.
    const fall = Math.max(0, t - 0.36);
    const deep = this.root.position.y - this.floor - 0.42;
    const down = 9 * fall * fall;
    const touch = Math.sqrt(deep / 9);
    const hop = fall > touch ? 0.7 * hump(fall, touch, touch + 0.4) + 0.2 * hump(fall, touch + 0.4, touch + 0.62) : 0;
    body.position.y = Math.max(-deep, -down) + hop;
    body.position.z = 0.9 * Math.min(fall, touch + 0.7);
    crumple.rotation.set(fall * 7, fall * 3, fall * 2);
    if (t > touch + 1.5) {
      paper.scale.setScalar(1);
      this.hide();
    }
    return 1 - smoothstep(t, touch + 1.2, touch + 1.5);
  }

  /** Height of the ground below it. */
  floor = 0;

  protected writings(): { dispose(): void }[] {
    return [this.board];
  }
}
