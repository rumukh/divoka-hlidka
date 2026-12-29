import * as THREE from 'three';

import type { Lang } from '../../learn/types';
import { JUMP, RUN } from '../../round/body';
import { DEFAULT_POST_LOOK, type PostLook } from '../../round/looks';
import { type Round, STEP } from '../../round/round';
import type { RoundDef, RoundEvent } from '../../round/types';
import { Debris, Flash, Sparks } from '../effects';
import { G } from '../globals';
import { defaultPost } from '../post';
import { freeGeometry } from '../show';
import type { Stage } from '../stage';
import { useClimate } from '../surface';
import { Answers } from './answers';
import { Cast } from './cast';
import { Curtain } from './curtain';
import { Eye } from './eye';
import { Inside } from './inside';
import { LANTERN } from './night';
import { People } from './people';
import type { RideBody, RoundContext, RoundScenery } from './scenery';
import { type ColleagueId, Squirrel, type SquirrelPose, STANDING } from './squirrel';
import { Traces } from './traces';
import { Traps } from './traps';
import { Treats } from './treats';

/** Shows one round: the postwoman, everybody she meets, the answers, the scenery and its hollows, the camera and all the sparkle. */

export interface RoundShowOptions {
  look?: PostLook;
  who?: ColleagueId;
  lang: () => Lang;
  scenery: (context: RoundContext) => RoundScenery;
  /** Calm camera and fewer flashes. */
  gentle: boolean;
  /** The night mail: dark, with a lantern. */
  night?: boolean;
  sound?: RoundContext['sound'];
}

const { clamp, damp } = THREE.MathUtils;

export class RoundShow {
  readonly scene = new THREE.Scene();
  readonly hero: Squirrel;
  readonly eye: Eye;
  readonly sparks = new Sparks();
  readonly debris = new Debris();
  readonly flash = new Flash();
  readonly scenery: RoundScenery;
  readonly cast: Cast;
  readonly people: People;
  readonly answers: Answers;
  readonly traces: Traces;
  readonly treats: Treats;
  readonly traps: Traps;
  /** The secret hollows of this round. */
  readonly insides: readonly Inside[];
  private readonly curtain: Curtain;
  private readonly pose: SquirrelPose = { ...STANDING };
  private readonly background = new THREE.Color(0, 0, 0);
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();
  private readonly spark = new THREE.Color();
  private readonly sparkPower: number;
  private readonly lantern: boolean;
  private turn = 0;
  private flashLight = 0;
  private blur = 0;
  private first = true;
  /** The way that is shown: 0 = the round, then its hollows. */
  private way = 0;
  private ride: { look: string; body: RideBody } | null = null;

  constructor(
    private readonly stage: Stage,
    readonly round: Round,
    def: RoundDef,
    private readonly options: RoundShowOptions,
  ) {
    const { assets, quality } = stage;
    const { gentle, night = false, lang } = options;
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(stage.sky.mesh);
    stage.shadow.clear();
    stage.lamps.clear();
    G.uEchoPower.value = 0;
    this.sparkPower = night ? LANTERN.power : 0.32;
    this.spark.copy(G.uSparkColor.value);
    if (night) G.uSparkColor.value.set(LANTERN.color);
    G.uSparkPower.value = this.sparkPower;
    useClimate({ clear: true });
    this.scenery = options.scenery({
      assets,
      def,
      round,
      land: (round.ways[0] as (typeof round.ways)[number]).land,
      sky: stage.sky,
      lamps: stage.lamps,
      shadow: stage.shadow,
      post: stage.post,
      gentle,
      night,
      sound: options.sound ?? (() => undefined),
      quality: { mirror: quality.mirror, density: quality.density, shadows: quality.shadows },
    });
    // Snow and rain are only outside.
    useClimate({ clear: true });
    const { look } = this.scenery;
    this.lantern = night || Boolean(look.lantern);
    if (look.lantern && !night) {
      G.uSparkColor.value.set(LANTERN.color);
      G.uSparkPower.value = this.sparkPower = LANTERN.power * look.lantern;
    }
    const season = look.answers ?? 'autumn';
    const shadow = quality.shadows ? stage.shadow : null;
    this.insides = (def.secrets ?? []).map(({ theme, stretches }, i) => new Inside({ assets, way: round.ways[i + 1] as (typeof round.ways)[number], stretches, theme, lamps: stage.lamps, post: stage.post, seed: `${def.id}${i}`, ...(look.pieces ? { pieces: look.pieces } : {}), ...(look.furnish ? { furnish: look.furnish } : {}) }));
    this.hero = new Squirrel(assets.scene('squirrel'), { look: options.look ?? DEFAULT_POST_LOOK, who: options.who ?? 'vlocka', shells: quality.shells });
    this.eye = new Eye(gentle);
    if (this.scenery.behind) this.eye.behind = this.scenery.behind;
    this.cast = new Cast(assets, round, this.sparks, quality.shells, shadow, look.wear);
    this.people = new People(assets, round, { shells: quality.shells, shadow, chasers: look.chasers ?? {}, ...(look.raptor ? { raptor: look.raptor } : {}), floor: (s, x) => this.scenery.country.height(s, x) });
    this.scenery.meet(this.people);
    this.answers = new Answers(
      assets,
      {
        get challenge() {
          return round.challenge;
        },
        get path() {
          return round.path;
        },
        get s() {
          return round.counter.s;
        },
        get ground() {
          return round.counter.floor;
        },
      },
      { sparks: this.sparks, flash: this.flash, lang, season, ...(shadow ? { shadow } : {}) },
    );
    this.traces = new Traces(round, this.sparks, this.debris, this.flash, options.look ?? DEFAULT_POST_LOOK, season, gentle);
    const throwing = shadow ? { shadow } : {};
    this.treats = new Treats(assets, this.sparks, { season, ...throwing });
    this.traps = new Traps(assets, round, { sparks: this.sparks, season, ...throwing, captive: (who) => this.people.captive(who) });
    this.curtain = new Curtain(gentle);
    this.scene.add(this.treats.group, this.traps.group);
    this.scene.add(this.scenery.group, ...this.insides.map((inside) => inside.group), this.cast.group, this.people.group, this.answers.group, this.traces.group, this.hero.root);
    this.scene.add(this.sparks.mesh, this.debris.mesh, this.flash.mesh, this.curtain.mesh);
    if (shadow) {
      this.hero.root.traverse((node) => {
        if (node instanceof THREE.Mesh && node.name === 'shadow') shadow.casters.add(node);
      });
    }
  }

  /** 0 to 1: the last picture, from in front of her. */
  get ending(): number {
    return this.eye.ending;
  }
  set ending(value: number) {
    this.eye.ending = value;
  }

  handle(event: RoundEvent): void {
    const { round, eye } = this;
    // What happens in a hollow does not concern the country outside.
    if (round.way === 0 || event.type === 'door') this.scenery.event(event, round);
    this.cast.handle(event);
    this.people.handle(event);
    this.answers.handle(event);
    this.treats.handle(event);
    this.traces.handle(event);
    switch (event.type) {
      case 'door':
        this.change();
        break;
      case 'carry':
        this.curtain.fire();
        eye.jump();
        break;
      case 'bump':
      case 'caught':
        eye.shake = 1;
        break;
      case 'land':
        if (event.speed > 14) eye.shake = Math.max(eye.shake, 0.3);
        break;
      case 'answer':
        if (event.correct && event.last) this.flashLight = this.options.gentle ? 0.04 : 0.1;
        if (!event.correct) eye.shake = Math.max(eye.shake, 0.35);
        break;
      case 'stop':
        // Every letter is handed over with a salute.
        if (event.phase === 'leave') this.hero.play('salute');
        break;
      case 'cue':
        if (round.way === 0) this.scenery.cue(event.cue, round);
        break;
      default:
        break;
    }
  }

  /** From the round into a hollow or back: behind a curtain everything changes at once. */
  private change(): void {
    const { round, eye, insides } = this;
    if (round.way === this.way) return;
    insides[this.way - 1]?.leave();
    this.way = round.way;
    const inside = insides[this.way - 1];
    this.scenery.group.visible = !inside;
    if (inside) {
      this.stage.sky.mesh.visible = false;
      inside.enter();
      this.background.copy(G.uHazeLow.value);
    } else {
      this.background.setRGB(0, 0, 0);
      this.scenery.relight(round.body.s);
    }
    eye.roof = inside?.roof ?? Infinity;
    eye.jump();
    this.traces.jump();
    this.curtain.fire();
  }

  /** `alpha` is the part of a simulation step that has passed since the last one. */
  update(dt: number, alpha: number): void {
    const { round, stage, hero, scenery } = this;
    const { body } = round;
    const s = body.s + body.vs * STEP * alpha;
    const x = body.x + body.vx * STEP * alpha;
    const y = body.y + (body.mode === 'ground' ? 0 : body.vy * STEP * alpha);
    const inside = this.insides[this.way - 1];
    this.present(dt, s, x, y);
    this.eye.update(dt, round, stage.camera, s, x, y, inside ? (at) => round.land.ground(at) : (at, across) => this.ground(at, across));
    if (inside) inside.update(dt, round);
    else scenery.update(dt, round, stage.camera);
    this.eye.intro = Math.max(this.eye.intro, scenery.glance);
    this.eye.shake = Math.max(this.eye.shake, scenery.shaking);
    this.eye.turned = scenery.turned;
    scenery.glance = scenery.shaking = scenery.turned = 0;
    this.treats.show(round, dt, stage.camera);
    this.traps.update(dt, stage.camera);
    this.cast.update(dt, hero.root.position, this.traps.holds);
    this.people.update(dt, hero.root.position, stage.camera, this.cast.alarm);
    this.answers.update(dt, stage.camera);
    this.traces.update(dt, hero.root, stage.camera, this.pose.express);
    stage.lamps.update(this.v);
    this.debris.update(G.uTime.value);
    this.flash.update(dt);
    this.curtain.update(dt, stage.camera, this.v);
    G.uFocus.value = this.eye.focus * 0.5;

    const post = stage.post.settings;
    this.blur = damp(this.blur, (round.express > 0 ? 0.42 : 0) * (this.options.gentle ? 0.3 : 1), 6, dt);
    post.speed = this.blur;
    this.flashLight = Math.max(0, this.flashLight - dt * 0.7);
    post.flash = this.flashLight;
    this.first = false;
  }

  /** Height of the ground outside. Where she rides, the water or the snow under her counts as well. */
  private ground(s: number, x: number): number {
    const { round } = this;
    const high = this.scenery.country.height(s, x);
    return round.riding && !round.land.hole(s, x) ? Math.max(high, round.land.ground(s)) : high;
  }

  /** The postwoman herself, and what she rides on. */
  private present(dt: number, s: number, x: number, y: number): void {
    const { round, hero, pose } = this;
    const { body, path } = round;
    path.point(s, x, y, hero.root.position);
    const heading = path.heading(s) + body.face;
    const by = Math.atan2(Math.sin(heading - this.turn), Math.cos(heading - this.turn));
    this.turn += by * (this.first ? 1 : 1 - Math.exp(-dt * (body.mode === 'climb' ? 22 : 15)));
    hero.root.rotation.y = Math.PI - this.turn;
    const speed = Math.hypot(body.vs, body.vx) / RUN;
    pose.mode = round.held > 0 ? 'caught' : round.riding ? 'ride' : body.mode === 'ground' ? (speed > 0.05 ? 'run' : 'stand') : body.mode;
    pose.speed = speed;
    pose.rise = clamp(body.vy / JUMP, -2, 1);
    pose.steer = clamp(body.mode === 'ground' && !round.riding ? by * 1.6 : round.steerX, -1, 1);
    pose.climbX = round.steerX;
    pose.climbY = round.steerY;
    pose.land = round.thud;
    pose.toss = round.toss;
    pose.express = damp(pose.express, round.express > 0 ? 1 : 0, 8, dt);
    pose.joy = round.joy;
    pose.hurt = round.hurt;
    pose.hide = damp(pose.hide, round.hidden ? 1 : 0, 9, dt);
    pose.calm = this.eye.focus;
    this.carry(dt, s, x, y, speed);
    hero.root.position.y += this.traps.lift;
    // She looks at the answer that she aims at.
    const c = round.challenge;
    const aim = c && c.phase === 'think' ? this.answers.optionPosition(c.target, this.gaze) : null;
    if (aim) {
      hero.root.updateMatrixWorld(true);
      pose.gaze = hero.root.worldToLocal(aim);
    } else delete pose.gaze;
    hero.update(dt, pose);
    hero.root.visible = round.away < 0 || round.away < 0.35;
    hero.root.updateMatrixWorld(true);
    this.v.copy(hero.root.position);
    G.uHeroPos.value.copy(this.v);
    this.v.y += 0.6;
    G.uSparkPos.value.copy(this.v);
    if (this.lantern) {
      // The lantern swings a little in front of her.
      G.uSparkPos.value.y += 0.5;
      G.uSparkPower.value = this.sparkPower * (1 + 0.06 * Math.sin(G.uTime.value * 9) * Math.sin(G.uTime.value * 3.7));
    }
  }

  /** A log, a sledge or whatever she rides on. */
  private carry(dt: number, s: number, x: number, y: number, speed: number): void {
    const { round, hero } = this;
    const look = round.riding;
    if (!look) {
      if (this.ride) this.ride.body.root.visible = false;
      this.people.carrier = null;
      return;
    }
    if (this.ride?.look !== look) {
      if (this.ride) this.scene.remove(this.ride.body.root);
      const make = this.scenery.look.rides?.[look];
      if (!make) {
        console.warn(`Nothing to ride on: ${look}`);
        return;
      }
      this.ride = { look, body: make(this.stage.assets) };
      this.scene.add(this.ride.body.root);
      if (this.stage.quality.shadows) this.stage.shadow.add(this.ride.body.root);
    }
    const { body } = this.ride;
    this.people.carrier = body.who ?? null;
    const down = round.land.ground(s);
    round.path.point(s, x, body.leaps ? Math.max(y, down) : down, body.root.position);
    const rise = Math.atan2(round.land.ground(s + 1.5) - round.land.ground(s - 1.5), 3);
    const air = round.body.mode !== 'ground';
    body.root.rotation.set(damp(body.root.rotation.x, body.leaps && air ? clamp(round.body.vy * 0.02, -0.4, 0.4) : rise, 9, dt), -round.path.heading(s) - round.steerX * 0.2, damp(body.root.rotation.z, -round.steerX * 0.14, 7, dt), 'YXZ');
    body.root.visible = true;
    body.update?.(dt, { speed, steer: round.steerX, air });
    hero.root.position.y += body.seat;
  }

  render(): void {
    const { stage } = this;
    const { camera } = stage;
    this.scene.updateMatrixWorld();
    stage.renderer.setClearColor(this.background, 1);
    if (this.way === 0) {
      if (stage.quality.shadows) {
        camera.getWorldDirection(this.w);
        this.w.y = 0;
        stage.shadow.render(stage.renderer, this.scene, this.w.normalize().multiplyScalar(38).add(G.uHeroPos.value));
      }
      this.scenery.before(stage.renderer, this.scene, camera);
    } else G.uShadowOn.value = 0;
    stage.post.render(this.scene, camera);
  }

  dispose(): void {
    this.scenery.dispose();
    for (const inside of this.insides) inside.dispose();
    this.cast.dispose();
    this.people.dispose();
    this.answers.dispose();
    this.treats.dispose();
    this.traps.dispose();
    this.traces.dispose();
    this.curtain.dispose();
    this.debris.dispose();
    this.hero.dispose();
    freeGeometry(this.scene);
    this.stage.shadow.clear();
    this.stage.lamps.clear();
    Object.assign(this.stage.post.settings, defaultPost());
    this.stage.camera.clearViewOffset();
    G.uFocus.value = 0;
    G.uSparkPower.value = 1;
    G.uSparkColor.value.copy(this.spark);
    useClimate(null);
  }
}
