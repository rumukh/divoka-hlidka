import * as THREE from 'three';

import type { TrailLook } from '../../game/looks';
import { POST_TRAILS, type PostLook } from '../../round/looks';
import type { Round } from '../../round/round';
import type { RoundEvent } from '../../round/types';
import { Bubble, Rings } from '../aura';
import { type Debris, type Flash, Ribbon, type Sparks } from '../effects';
import { G } from '../globals';
import { type Bit, Bits, LEAVES, type Season } from './answers-board';

/**
 * What is left of everything she does: dust and leaves at her feet, threads of air behind her, drops, stars, rings of light. By day light
 * alone would not be seen; that is why most of it is made of things that really cover what is behind them.
 */

const GOLD = ['#ffe27a', '#fff4d8', '#ffb347'] as const;
const WATER = ['#f2fbff', '#cfeaf8', '#a6d3ea'] as const;
/** What flies out of a place to hide in. */
const RUSTLE: Readonly<Record<string, readonly [Bit, readonly string[]]>> = {
  leaves: [1, LEAVES],
  hay: [3, ['#e8c860', '#d9b048', '#f2dc8a']],
  straw: [3, ['#e8c860', '#d9b048', '#f2dc8a']],
  snow: [0, ['#ffffff', '#e4f0ff']],
  bigdrift: [0, ['#ffffff', '#e4f0ff']],
  flowers: [4, ['#ff9ab4', '#ffd257', '#ffffff', '#c78aff']],
  bush: [1, ['#7f9c4a', '#a3b85a', '#5f7f3a']],
};
/** The shapes of a trail that are made of paper, leaves and feathers instead of light. */
const SOLID: Readonly<Record<number, Bit>> = { 7: 1, 8: 4, 9: 5 };

export class Traces {
  readonly group = new THREE.Group();
  readonly bits = new Bits();
  private readonly bubble: Bubble;
  private readonly rings: Rings;
  private readonly threads: Ribbon[] = [];
  private readonly trail: TrailLook;
  private readonly feet = new THREE.Vector3();
  private readonly middle = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private readonly before = new THREE.Vector3();
  private strides = 0;
  private drops = 0;
  private first = true;

  constructor(
    private readonly round: Round,
    private readonly sparks: Sparks,
    private readonly debris: Debris,
    private readonly flash: Flash,
    look: PostLook,
    private readonly season: Season,
    private readonly gentle: boolean,
  ) {
    this.trail = POST_TRAILS[look.trail] ?? (POST_TRAILS.leaves as TrailLook);
    this.bubble = new Bubble(round.shields, 1.35);
    this.rings = new Rings(gentle);
    this.group.add(this.bubble.group, this.rings.group, this.bits.mesh);
    for (let i = 0; i < 2; i++) {
      const thread = new Ribbon(18, 0.05, '#fff4d8');
      this.threads.push(thread);
      this.group.add(thread.mesh);
    }
  }

  /** She is suddenly somewhere else. */
  jump(): void {
    this.first = true;
  }

  handle(event: RoundEvent): void {
    const { round, sparks, bits, feet, middle, rings, flash, season } = this;
    const now = G.uTime.value;
    const stars = (count: number, spread: number, size = 0.4, colors: readonly string[] = GOLD, shape = 1): void => sparks.burst({ position: middle, count, colors, spread, size, life: 0.9, shape }, now);
    switch (event.type) {
      case 'jump':
        if (event.bounce) stars(12, 5, 0.3);
        else if (this.afloat) this.spray(8, 0.7);
        else if (this.onEarth()) bits.puff(season, feet, 0.4);
        break;
      case 'land':
        if (this.afloat) this.spray(Math.round(10 + event.speed), THREE.MathUtils.clamp(event.speed / 10, 0.8, 1.5));
        else if (event.speed > 6 && this.onEarth()) bits.puff(season, feet, THREE.MathUtils.clamp(event.speed / 16, 0.35, 1.2));
        else if (event.speed > 6) bits.blow({ position: feet, count: 5, bit: 0, colors: ['#e8dcc4', '#d4c4a4'], size: 0.4, radius: 0.4, spread: 2.6, up: 0.6, life: 0.5 });
        break;
      case 'glide':
        if (event.on) this.shed(4, 0.6);
        break;
      case 'fall':
        if (event.look === 'water') {
          bits.blow({ position: feet, count: 22, bit: 0, colors: WATER, size: 0.62, radius: 0.9, spread: 3.4, up: 9, life: 0.95 });
          this.debris.burst({ position: feet, count: 26, colors: WATER, spread: 8, size: 0.1, life: 1, radius: 0.6, velocity: this.v.set(0, 5, 0) }, now);
        }
        break;
      case 'back':
      case 'carry':
        this.first = true;
        rings.celebrate(['#9fd4ff', 0.9]);
        break;
      case 'near':
        sparks.burst({ position: middle, count: 8, colors: ['#ffffff', '#ffe9b0'], spread: 5, size: 0.6, life: 0.4, shape: 6, radius: 0.8 }, now);
        rings.celebrate(['#ffe6a8', 0.6]);
        break;
      case 'bump':
      case 'caught':
        stars(12, 7, 0.45, ['#ffffff', '#ffd36b', '#ff9a5a']);
        // Some of her nuts are lost.
        if (round.nuts > 0) this.debris.burst({ position: middle, count: Math.min(7, 2 + Math.round(round.nuts / 12)), colors: ['#b4753a', '#8f5426', '#d29a55'], spread: 7, size: 0.2, life: 1.3, radius: 0.4 }, now);
        break;
      case 'shield':
        if (event.lost) {
          this.bubble.lose(event.left);
          sparks.burst({ position: middle, count: 22, colors: ['#bfe8ff', '#ffffff', '#ffd0f4'], spread: 8, size: 0.4, life: 0.7, radius: 1.3, shape: 3 }, now);
        } else {
          this.bubble.gain(event.left);
          rings.celebrate(['#8fd8ff', 1]);
        }
        break;
      case 'hide':
        this.rustle();
        break;
      case 'letter':
        rings.celebrate(['#fff0c8', 0.8]);
        stars(14, 6, 0.42);
        break;
      case 'stamp':
        rings.celebrate(['#ffd24a', 1], ['#ff8a70', 0.7]);
        flash.fire(middle, '#5c4418', 5, 0.6);
        stars(34, 9, 0.5);
        break;
      case 'charged':
        rings.celebrate(['#9fd8ff', 1]);
        stars(16, 6, 0.4, this.trail.colors, this.trail.shape);
        break;
      case 'express':
        if (!event.on) break;
        flash.fire(middle, this.gentle ? '#2a2414' : '#5a4a28', 5, 0.6);
        rings.celebrate(['#ffe27a', 1]);
        stars(40, 11, 0.32);
        break;
      case 'answer':
        if (!event.correct || !event.last) break;
        bits.blow({ position: middle, count: 9, bit: 5, colors: ['#fff4d8', '#ffe9bd', '#ffffff'], size: 0.24, radius: 0.5, spread: 5, up: 7, life: 1.9 });
        stars(18, 7);
        break;
      case 'chase':
        if (event.phase === 'end' && event.clean) this.party();
        break;
      case 'race':
        if (event.phase === 'won') this.party();
        break;
      case 'finish':
        this.party();
        break;
      case 'learn':
        sparks.burst({ position: middle, count: 24, colors: GOLD, spread: 6, size: 0.5, life: 1.2, shape: 1 }, now);
        break;
      default:
        break;
    }
  }

  /** Does she stand on the ground itself, where there is something to be stirred up? */
  private onEarth(): boolean {
    const { round } = this;
    return !round.stretch.deck && Math.abs(round.body.y - round.land.ground(round.body.s)) < 0.4;
  }

  /** She rides on a log: under her is water. */
  private get afloat(): boolean {
    return this.round.riding === 'log';
  }

  /** Water splashes up under her. */
  private spray(count: number, power: number): void {
    const { round, feet, v } = this;
    this.bits.blow({ position: v.copy(feet).setY(round.land.ground(round.body.s) + 0.2), count, bit: 0, colors: WATER, size: 0.42 * power, radius: 0.8, spread: 3.2 * power, up: 5 * power, life: 0.8 });
  }

  private rustle(): void {
    const { body, current } = this.round;
    const cover = current.covers.find((each) => Math.abs(each.s - body.s) < each.halfS + 1.5 && Math.abs(each.x - body.x) < each.halfX + 1.5);
    const [bit, colors] = RUSTLE[cover?.look ?? ''] ?? [0, ['#d8c8a8']];
    this.bits.blow({ position: this.middle, count: 14, bit, colors, size: bit === 0 ? 0.6 : 0.24, radius: 0.9, spread: 3.6, up: 5, life: 1.5 });
  }

  /** Letters and stars rain down around her. */
  private party(): void {
    this.rings.celebrate(['#ffd24a', 1], ['#9fd8ff', 0.7]);
    this.bits.blow({ position: this.v.copy(this.middle).setY(this.middle.y + 1), count: 26, bit: 5, colors: ['#fff4d8', '#ffd9a0', '#cfe4ff'], size: 0.26, radius: 1.6, spread: 6, up: 9, life: 2.6 });
    this.sparks.burst({ position: this.middle, count: 44, colors: ['#ffe27a', '#ffffff', '#ff9a5a', '#9fd8ff'], spread: 11, size: 0.42, life: 1.4, shape: 1 }, G.uTime.value);
  }

  /** Something of her trail stays behind. */
  private shed(count: number, radius: number): void {
    const { colors, shape } = this.trail;
    const solid = SOLID[shape];
    if (solid !== undefined) this.bits.blow({ position: this.middle, count, bit: solid, colors, size: 0.17, radius, spread: 1.1, up: 1.2, life: 1.2 });
    else this.sparks.burst({ position: this.middle, count, colors, spread: 1.6, size: 0.36, life: 0.9, shape, radius, power: 1.3 }, G.uTime.value);
  }

  /** `hero`: her figure on the ground. `express` 0 to 1. */
  update(dt: number, hero: THREE.Object3D, camera: THREE.PerspectiveCamera, express: number): void {
    const { round, feet, middle, bits } = this;
    const { body } = round;
    feet.copy(hero.position);
    middle.copy(feet).setY(feet.y + 0.65);
    this.speed.subVectors(middle, this.before).divideScalar(Math.max(dt, 1e-3));
    this.before.copy(middle);
    this.bubble.update(dt, this.around(hero));
    this.rings.update(dt, middle, camera);
    this.bits.update();
    this.threads.forEach((thread, i) => {
      if (this.first) thread.reset();
      thread.push(this.v.set((i ? 1 : -1) * 0.8, 0.7, -0.2).applyQuaternion(hero.quaternion).add(hero.position));
      thread.power = (body.mode === 'glide' ? 0.22 : 0) + express * 0.7;
    });
    this.first = false;
    if (dt === 0) return;
    // Her feet stir up leaves, dust or snow.
    const pace = Math.hypot(body.vs, body.vx);
    if (body.mode === 'ground' && pace > 8 && this.onEarth()) {
      this.strides += dt * pace;
      if (this.strides > 2.1) {
        this.strides = 0;
        if (this.afloat) this.spray(1, 0.6);
        else if (this.season === 'autumn' && Math.random() < 0.6) bits.blow({ position: feet, count: 1, bit: 1, colors: LEAVES, size: 0.15, radius: 0.35, spread: 1.5, up: 2.6, life: 1 });
        else bits.blow({ position: feet, count: 1, bit: 0, colors: this.season === 'winter' ? ['#ffffff'] : ['#d8c4a0'], size: 0.3, radius: 0.3, spread: 0.8, up: 0.6, life: 0.5 });
      }
    }
    const every = express > 0.5 ? 0.028 : body.mode === 'glide' ? 0.13 : Infinity;
    this.drops += dt;
    if (this.drops > every) {
      this.drops = 0;
      this.shed(1, express > 0.5 ? 0.5 : 0.25);
    }
  }

  private readonly holder = new THREE.Object3D();
  /** The bubble is around her middle. */
  private around(hero: THREE.Object3D): THREE.Object3D {
    this.holder.position.copy(this.middle);
    this.holder.quaternion.copy(hero.quaternion);
    return this.holder;
  }

  dispose(): void {
    this.bits.dispose();
  }
}
