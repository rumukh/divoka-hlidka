import * as THREE from 'three';

import type { Challenge } from '../../game/types';
import { G } from '../globals';
import { label } from '../labels';
import { Board, clamp, damp, hump, lerp, type Season, shade, smoothstep, spring } from './answers-board';
import { Actor, type Frame, type Kit } from './answers-cast';

/** What wants to have a number typed: the postal scales, the safe, and the bell of a house. */

type LockName = 'mail_scales' | 'mail_safe' | 'mail_doorbell';

/** Room for the number: half its width and height, and its place on the dial. `size`: so large that it stays below the card. */
const FACE: Readonly<Record<LockName, { half: readonly [number, number]; y: number; ring: number; size: number }>> = {
  mail_scales: { half: [0.8, 0.33], y: -0.62, ring: 1.7, size: 0.93 },
  mail_safe: { half: [0.62, 0.36], y: 0, ring: 1.3, size: 1 },
  mail_doorbell: { half: [0.5, 0.3], y: 0, ring: 1.28, size: 0.89 },
};

const at = new THREE.Vector3();

export class Lock extends Actor {
  readonly frame: Frame;
  readonly fits: number;
  private readonly board: Board;
  private readonly parts: Record<'sign' | 'needle' | 'pan' | 'door' | 'wheel' | 'dial' | 'bell', THREE.Object3D | undefined>;
  private readonly home = new THREE.Vector3();
  /** The needle, the wheel or the dial: where it is, where it wants to be, how fast it moves. */
  private angle = 0;
  private speed = 0;
  private aim = 0;
  private number = '';

  constructor(
    kit: Kit,
    private readonly name: LockName,
  ) {
    super(kit);
    const model = kit.workshop.model(name);
    const part = (tag: string): THREE.Object3D | undefined => model.getObjectByName(`${name}_${tag}`);
    this.parts = { sign: part('sign'), needle: part('needle'), pan: part('pan'), door: part('door'), wheel: part('wheel'), dial: part('dial'), bell: part('bell') };
    if (this.parts.pan) this.home.copy(this.parts.pan.position);
    const face = FACE[name];
    this.fits = face.size;
    this.board = new Board({ half: face.half, round: 0.13, paper: '#fffbee' });
    this.board.mesh.position.set(0, face.y, 0.03);
    const sign = this.parts.sign as THREE.Object3D;
    sign.add(this.board.mesh);
    this.frame = { object: sign, half: new THREE.Vector2(0, 0), round: face.ring };
    this.root.add(shade(2.6, 2));
    this.body.add(model);
  }

  protected write(): void {
    this.say('?');
    this.angle = this.speed = 0;
    this.aim = 0;
  }

  private say(text: string): void {
    if (this.number === text) return;
    this.number = text;
    this.board.write(label(text, 'sign'));
  }

  /** `value`: the right number, once somebody has typed it. */
  answer(good: boolean, value: number): void {
    this.enter(good ? 'right' : 'wrong');
    if (good) this.say(String(value));
  }

  protected pose(dt: number, time: number): void {
    const { phase, parts, body, t } = this;
    const q = time + this.random;
    let shake = 0;
    if (phase === 'stand') {
      this.aim = 0.35 * Math.sin(q * 0.7) + 0.12 * Math.sin(q * 1.9) + (this.solved ? 0.2 * Math.sin(q * 6) : 0);
      this.shape(1 + 0.006 * Math.sin(q * 2));
    } else if (phase === 'wrong') {
      this.aim = 2 * Math.sin(t * 13) * (1 - smoothstep(t, 0.4, 0.9));
      shake = Math.sin(t * 31) * 0.2 * (1 - smoothstep(t, 0.15, 0.7));
      this.shape(1, 0.05 * hump(t, 0, 0.16));
      this.board.alarm = hump(t, -0.12, 1);
      if (this.passes(0.06, dt)) this.kit.bits.puff(this.kit.season, this.root.localToWorld(at.set(0, 0.1, 1.2)), 0.8);
      if (t > 1) this.enter('stand');
    } else if (phase === 'right') {
      this.aim = this.name === 'mail_scales' ? 1.75 : lerp(0, -9.4, smoothstep(t, 0, 0.75));
      this.shape(1, 0.06 * Math.max(0, 1 - t / 0.9) * Math.sin(t * 16));
      if (this.passes(this.name === 'mail_safe' ? 0.55 : 0.12, dt)) this.cheer();
      if (t > 2.4) this.leave();
    }
    body.position.x = shake;
    body.rotation.y = shake * 0.55;
    // A needle on a spring: it swings past its goal and back.
    const step = Math.min(dt, 0.03);
    this.speed += ((this.aim - this.angle) * 70 - this.speed * 7) * step;
    this.angle += this.speed * step;
    const joy = phase === 'right' ? Math.max(0, 1 - t / 1.8) : 0;
    if (parts.needle) parts.needle.rotation.z = -this.angle;
    if (parts.pan) parts.pan.position.y = this.home.y - 0.06 * this.angle + 0.24 * Math.abs(Math.sin(t * 11)) * joy;
    if (parts.dial) parts.dial.rotation.z = this.angle * (phase === 'right' ? 0.7 : 0.5);
    if (parts.wheel) parts.wheel.rotation.z = this.angle;
    if (parts.door) parts.door.rotation.y = phase === 'right' ? -1.95 * spring((t - 0.6) / 0.8) : -0.02 * Math.abs(shake) * 9;
    if (parts.bell) parts.bell.rotation.z = 0.03 * Math.sin(q * 1.5) + 0.75 * Math.sin(t * 17) * joy + (phase === 'wrong' ? 0.16 * Math.sin(t * 30) * (1 - clamp(t, 0, 1)) : 0);
    this.board.glow = damp(this.board.glow, phase === 'right' ? 1 : 0.35 + 0.2 * Math.sin(time * 2.4), 9, dt);
  }

  private cheer(): void {
    const top = this.parts.pan ?? this.parts.bell ?? this.frame.object;
    this.glitter(top.getWorldPosition(at).add(new THREE.Vector3(0, 0.4, 0)), 56);
    this.kit.sparks.burst({ position: this.heart(at), count: 40, colors: ['#ffd36b', '#fff2c0'], spread: 9, size: 0.34, life: 1, radius: 1.2, power: 1.2 }, G.uTime.value);
  }

  protected writings(): { dispose(): void }[] {
    return [this.board];
  }
}

/** Which lock is asked: gold lies in a safe, houses have bells, and everywhere else there are scales. */
export function lockFor(c: Challenge, season: Season): LockName {
  if (c.spec.gold) return 'mail_safe';
  const choice: readonly LockName[] = season === 'town' ? ['mail_doorbell', 'mail_scales'] : ['mail_scales', 'mail_safe'];
  return choice[c.id % 2] as LockName;
}
