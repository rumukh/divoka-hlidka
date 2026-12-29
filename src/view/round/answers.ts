import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Challenge, Option } from '../../game/types';
import type { Lang, Mechanic } from '../../learn/types';
import type { RoundEvent } from '../../round/types';
import type { Assets } from '../assets';
import type { Flash, Sparks } from '../effects';
import { shared } from '../globals';
import { place } from '../place';
import type { MoonShadow } from '../surface';
import { Bits, clamp, damp, type Season, Workshop } from './answers-board';
import { type Actor, Airmail, BOXES, Door, type Kit, Letterbox, Log, Parcel, PARCELS } from './answers-cast';
import { Lock, lockFor } from './answers-locks';

/**
 * The actors of the tasks in World 2. Whoever is an answer rises where the task wants it, shows when she aims at it, and does what
 * a right or a wrong answer does. The rules of the task are elsewhere (`src/round/counter.ts`).
 */

export type { Season } from './answers-board';

export interface AnswerStage {
  readonly challenge: Challenge | null;
  readonly path: FlightPath;
  /** Way position and height of the place where she stands during a task. */
  readonly s: number;
  readonly ground: number;
}

export interface AnswerHooks {
  sparks: Sparks;
  flash: Flash;
  lang(): Lang;
  season: Season;
  /** With it the actors throw shadows. */
  shadow?: MoonShadow;
}

/** So much farther than the answer itself stands what carries it: she leaps up to a letterbox, not into it. */
const BEHIND: Readonly<Record<Mechanic, number>> = { pick: 1.9, gates: 0, tunnel: 0.4, chain: 0, hunt: 0, lock: 0.6 };
/** Room that one of them needs from side to side. */
const ROOM: Readonly<Record<Mechanic, number>> = { pick: 3.72, gates: 7.75, tunnel: 4.6, chain: 2.9, hunt: 3.6, lock: 0 };
/** The largest size at which all writing stays below the card with the question. The camera counts on these heights, see `TALL` in eye.ts. */
const MOST: Readonly<Record<Mechanic, number>> = { pick: 1.06, gates: 1, tunnel: 0.93, chain: 1.07, hunt: 1, lock: 1 };

/** The frame around the answer she aims at: the stripes of an airmail letter, running slowly. */
class Aim {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly half = new THREE.Vector2(1, 1);
  private readonly u: Record<string, THREE.IUniform>;
  private shown: Actor | null = null;
  private power = 0;
  /** 1 right after it has jumped to another answer. */
  private fresh = 0;

  constructor() {
    this.u = { ...shared(), uHalf: { value: this.half }, uRound: { value: 0.2 }, uPower: { value: 0 }, uGrow: { value: 0 } };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          varying vec2 vP; uniform vec2 uHalf; uniform float uRound, uGrow;
          void main() { vP = position.xy * (uHalf + uRound + 0.5 + uGrow); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform vec2 uHalf; uniform float uRound, uPower, uGrow, uTime;
          void main() {
            vec2 q = abs(vP) - uHalf;
            float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRound - uGrow, soft = fwidth(d);
            float wide = 0.062;
            float band = smoothstep(wide + soft, wide - soft, abs(d - wide));
            // Along a round frame the stripes follow the circle.
            float along = max(uHalf.x, uHalf.y) < 0.01 ? atan(vP.y, vP.x) * 5.0929 : (vP.x + vP.y) * 1.5;
            float k = fract(along * 0.5 - uTime * 0.22), edge = fwidth(along) * 0.5 + 0.002;
            float orange = smoothstep(0.0, edge, k) * smoothstep(0.26 + edge, 0.26, k), navy = smoothstep(0.5, 0.5 + edge, k) * smoothstep(0.76 + edge, 0.76, k);
            vec3 c = mix(mix(vec3(1.05, 0.98, 0.84), vec3(1.0, 0.3, 0.03), orange), vec3(0.02, 0.09, 0.42), navy);
            float dark = smoothstep(0.19, 0.0, abs(d - wide) - wide) * 0.42;
            float a = max(band, dark * (1.0 - band));
            // Also keeps the middle out, where the angle is no number.
            if (a < 0.004) discard;
            gl_FragColor = vec4(mix(vec3(0.015, 0.02, 0.08), c, band), a * uPower);
          }`,
      }),
    );
    this.mesh.renderOrder = 29;
    this.mesh.frustumCulled = false;
  }

  update(dt: number, actor: Actor | null): void {
    const { mesh, u, half } = this;
    if (actor && actor !== this.shown) {
      this.shown = actor;
      this.fresh = 1;
    }
    this.fresh = Math.max(0, this.fresh - dt * 5);
    this.power = damp(this.power, actor ? 1 : 0, 16, dt);
    mesh.visible = this.power > 0.02 && this.shown !== null;
    if (!mesh.visible || !this.shown) return;
    const { frame } = this.shown;
    frame.object.updateWorldMatrix(true, false);
    frame.object.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.scale.setScalar(mesh.scale.y);
    mesh.position.add(front.set(0, 0, 0.09 * mesh.scale.y).applyQuaternion(mesh.quaternion));
    const flat = Math.min(frame.half.x, frame.half.y) < 0.01;
    const round = flat ? frame.round : Math.min(frame.round, frame.half.y);
    half.set(flat ? 0 : frame.half.x - round, flat ? 0 : frame.half.y - round);
    (u.uRound as THREE.IUniform).value = round;
    (u.uGrow as THREE.IUniform).value = 0.02 + 0.02 * Math.sin((u.uTime as THREE.IUniform<number>).value * 3) + 0.3 * this.fresh * this.fresh;
    (u.uPower as THREE.IUniform).value = this.power;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const front = new THREE.Vector3();

export class Answers {
  readonly group = new THREE.Group();
  private readonly bits = new Bits();
  private readonly aim = new Aim();
  private readonly casts: Readonly<Record<'pick' | 'gates' | 'tunnel' | 'chain' | 'hunt', readonly Actor[]>>;
  private readonly locks: readonly Lock[];
  private readonly lockNames = ['mail_scales', 'mail_safe', 'mail_doorbell'] as const;
  /** Those of the running task, in the order of its options. */
  private active: readonly Actor[] = [];
  private lock: Lock | null = null;
  /** The parcel she stands on. */
  private under: Actor | null = null;
  private shownId = 0;
  private shownRow = -1;
  /** Height of the ground at this stop; on a parcel she stands higher than that. */
  private floor = 0;
  private readonly v = new THREE.Vector3();

  constructor(
    assets: Assets,
    private readonly stage: AnswerStage,
    private readonly hooks: AnswerHooks,
  ) {
    const { sparks, season, lang, shadow } = hooks;
    const kit: Kit = { workshop: new Workshop(assets, season, shadow), bits: this.bits, sparks, season, lang };
    const many = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));
    this.casts = {
      pick: BOXES.map((name) => new Letterbox(kit, name)),
      gates: many(4, () => new Door(kit, season === 'town' ? 'mail_door_town' : 'mail_door_burrow')),
      tunnel: [new Log(kit, 'mail_log_a'), new Log(kit, 'mail_log_b')],
      // One row to stand on, one to choose from, one that is still sinking.
      chain: many(9, (i) => new Parcel(kit, PARCELS[i % PARCELS.length] as (typeof PARCELS)[number])),
      hunt: many(9, (i) => new Airmail(kit, i)),
    };
    this.locks = this.lockNames.map((name) => new Lock(kit, name));
    for (const actor of this.everybody()) this.group.add(actor.root);
    this.group.add(this.bits.mesh, this.aim.mesh);
  }

  private everybody(): Actor[] {
    return [...Object.values(this.casts).flat(), ...this.locks];
  }

  // ---------------------------------------------------------------------------------- a task begins

  private present(c: Challenge): void {
    const { mechanic } = c.task;
    this.dismiss(mechanic === 'chain' && c.row > 0);
    if (c.id !== this.shownId) this.floor = this.stage.ground;
    if (mechanic === 'lock') {
      this.lock = this.locks[this.lockNames.indexOf(lockFor(c, this.hooks.season))] as Lock;
      this.stand(this.lock, c, 0, 0);
      this.lock.show({ label: '', good: true, x: 0, y: 0, gone: false }, 0.05, this.lock.fits);
      return;
    }
    const [first, second] = c.options;
    const gap = first && second && mechanic !== 'hunt' ? Math.abs(second.x - first.x) : Infinity;
    const size = clamp(gap / ROOM[mechanic], 0.6, MOST[mechanic]);
    const cast = this.casting(this.casts[mechanic], c);
    const quick = c.row > 0;
    this.active = c.options.map((option, i) => {
      const actor = cast[i] as Actor;
      this.stand(actor, c, option.x, mechanic === 'hunt' ? option.y : 0);
      actor.show(option, i * (quick ? 0.03 : 0.09), size, quick ? 0.34 : 0.6);
      return actor;
    });
  }

  /** Other bodies for every task, and never one that is still on its way out while there is a free one. */
  private casting(pool: readonly Actor[], c: Challenge): Actor[] {
    const from = c.id % Math.max(1, pool.length);
    const turned = pool.length === 4 ? [...pool.slice(from), ...pool.slice(0, from)] : [...pool];
    return [...turned.filter((actor) => !actor.here), ...turned.filter((actor) => actor.here && actor !== this.under), ...turned.filter((actor) => actor === this.under)];
  }

  private stand(actor: Actor, c: Challenge, x: number, y: number): void {
    const { stage } = this;
    place(actor.root, stage.path, stage.s + c.distance + BEHIND[c.task.mechanic], x, this.floor + y);
    // In a row they all turn a little to where she stands.
    if (c.task.mechanic === 'pick' || c.task.mechanic === 'gates' || c.task.mechanic === 'tunnel') actor.root.rotateY(-Math.atan2(x, c.distance + 7) * 0.45);
  }

  /** Everybody goes. `on`: she still stands on her parcel. */
  private dismiss(on = false): void {
    this.active.forEach((actor, i) => {
      if (actor.phase === 'right' && on) this.under = actor;
      else actor.dismiss(i * 0.05);
    });
    if (!on) {
      this.under?.leave();
      this.under = null;
    }
    this.active = [];
    this.lock?.dismiss();
    this.lock = null;
  }

  // ----------------------------------------------------------------------------------------- events

  handle(event: RoundEvent): void {
    if (event.type === 'strike') this.active[event.index]?.expect();
    if (event.type !== 'answer') return;
    const { flash } = this.hooks;
    const c = this.stage.challenge;
    if (this.lock && c?.task.mechanic === 'lock') {
      this.lock.answer(event.correct, c.task.answer);
      if (event.correct) flash.fire(this.lock.heart(this.v), '#4c3a1c', 7, 0.35);
      return;
    }
    const actor = this.active[event.index];
    if (!actor) return;
    actor.struck(event.correct);
    if (!event.correct) return;
    // The others make room at once; only letters are caught one after the other.
    if (!(actor instanceof Airmail)) for (const other of this.active) if (other !== actor) other.dismiss(0.06);
    // She has left the parcel of the row before.
    this.under?.leave();
    this.under = null;
    flash.fire(actor.heart(this.v), event.last ? '#4c3a1c' : '#352a16', event.last ? 7 : 4, 0.35);
  }

  // ----------------------------------------------------------------------------------------- update

  update(dt: number, camera: THREE.Camera): void {
    const c = this.stage.challenge;
    if (c && (c.id !== this.shownId || c.row !== this.shownRow)) {
      this.present(c);
      this.shownId = c.id;
      this.shownRow = c.row;
    }
    if (!c && (this.active.length > 0 || this.lock)) this.dismiss();
    let aimed: Actor | null = null;
    this.active.forEach((actor, i) => {
      const option = c?.options[i] as Option;
      actor.aimed = c?.phase === 'think' && c.target === i && !option.gone && !c.lesson && !c.reading;
      actor.solved = c?.solved === true && option.good && !option.gone;
      if (actor.aimed) aimed = actor;
    });
    if (this.lock) this.lock.solved = c?.solved === true;
    for (const actor of this.everybody()) if (actor.here) actor.update(dt, camera);
    this.aim.update(dt, aimed);
    this.bits.update();
  }

  /** Middle of the writing of answer `index` in the world; -1 is the lock. */
  optionPosition(index: number, out: THREE.Vector3): THREE.Vector3 | null {
    const actor = index < 0 ? this.lock : this.active[index];
    return actor ? actor.heart(out) : null;
  }

  dispose(): void {
    for (const actor of this.everybody()) actor.dispose();
    this.aim.dispose();
    this.bits.dispose();
    this.group.removeFromParent();
  }
}
