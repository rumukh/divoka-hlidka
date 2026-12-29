import * as THREE from 'three';

import type { Lang } from '../../learn/types';
import { JUMP, RUN } from '../../round/body';
import { DEFAULT_POST_LOOK, type PostLook } from '../../round/looks';
import { type Round, STEP } from '../../round/round';
import type { RoundDef, RoundEvent } from '../../round/types';
import { Debris, Flash, Ribbon, Sparks } from '../effects';
import { G } from '../globals';
import { defaultPost } from '../post';
import { freeGeometry } from '../show';
import type { Stage } from '../stage';
import { useClimate } from '../surface';
import { Cast } from './cast';
import { Eye } from './eye';
import type { RoundContext, RoundScenery } from './scenery';
import { type ColleagueId, Squirrel, type SquirrelPose, STANDING } from './squirrel';

/** Shows one round: the postwoman, everybody she meets, the scenery, the camera and all the sparkle. */

export interface RoundShowOptions {
  look?: PostLook;
  who?: ColleagueId;
  lang: () => Lang;
  scenery: (context: RoundContext) => RoundScenery;
  /** Calm camera and fewer flashes. */
  gentle: boolean;
  sound?: RoundContext['sound'];
}

const { clamp, damp } = THREE.MathUtils;
/** Colours of what flies off her when something good happens. */
const JOY = ['#ffe27a', '#fff4d8', '#ffb347'] as const;

export class RoundShow {
  readonly scene = new THREE.Scene();
  readonly hero: Squirrel;
  readonly eye: Eye;
  readonly sparks = new Sparks();
  readonly debris = new Debris();
  readonly flash = new Flash();
  readonly scenery: RoundScenery;
  readonly cast: Cast;
  private readonly pose: SquirrelPose = { ...STANDING };
  private readonly background = new THREE.Color(0, 0, 0);
  private readonly trail: Ribbon[] = [];
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private turn = 0;
  private flashLight = 0;
  private blur = 0;
  private first = true;
  ending = 0;

  constructor(
    private readonly stage: Stage,
    readonly round: Round,
    def: RoundDef,
    private readonly options: RoundShowOptions,
  ) {
    const { assets, quality } = stage;
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(stage.sky.mesh);
    stage.shadow.clear();
    stage.lamps.clear();
    G.uEchoPower.value = 0;
    G.uSparkPower.value = 0.32;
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
      gentle: options.gentle,
      sound: options.sound ?? (() => undefined),
      quality: { mirror: quality.mirror, density: quality.density, shadows: quality.shadows },
    });
    this.hero = new Squirrel(assets.scene('squirrel'), { look: options.look ?? DEFAULT_POST_LOOK, who: options.who ?? 'vlocka', shells: quality.shells });
    this.eye = new Eye(options.gentle);
    this.cast = new Cast(assets, round, this.sparks, quality.shells);
    this.scene.add(this.scenery.group, this.cast.group, this.hero.root, this.sparks.mesh, this.debris.mesh, this.flash.mesh);
    for (let i = 0; i < 2; i++) {
      const ribbon = new Ribbon(18, 0.05, '#fff4d8');
      this.trail.push(ribbon);
      this.scene.add(ribbon.mesh);
    }
    if (quality.shadows) {
      this.hero.root.traverse((node) => {
        if (node instanceof THREE.Mesh && node.name === 'shadow') stage.shadow.casters.add(node);
      });
    }
  }

  handle(event: RoundEvent): void {
    const { round } = this;
    this.scenery.event(event, round);
    this.cast.handle(event);
    this.hero.root.getWorldPosition(this.v).y += 0.6;
    const now = G.uTime.value;
    switch (event.type) {
      case 'bump':
      case 'caught':
        this.eye.shake = 1;
        break;
      case 'answer':
        if (event.correct && event.last) this.flashLight = this.options.gentle ? 0.04 : 0.1;
        if (!event.correct) this.eye.shake = Math.max(this.eye.shake, 0.35);
        break;
      case 'express':
        if (event.on) {
          this.flash.fire(this.v, '#5a4a28', 4, 0.6);
          this.sparks.burst({ position: this.v, count: 50, colors: JOY, spread: 11, size: 0.26, life: 0.9, shape: 1 }, now);
        }
        break;
      case 'learn':
        this.sparks.burst({ position: this.v, count: 24, colors: JOY, spread: 6, size: 0.5, life: 1.2, shape: 1 }, now);
        break;
      case 'cue':
        if (round.way === 0) this.scenery.cue(event.cue, round);
        break;
      default:
        break;
    }
  }

  /** `alpha` is the part of a simulation step that has passed since the last one. */
  update(dt: number, alpha: number): void {
    const { round, stage, hero } = this;
    const { body, path } = round;
    const s = body.s + body.vs * STEP * alpha;
    const x = body.x + body.vx * STEP * alpha;
    const y = body.y + (body.mode === 'ground' ? 0 : body.vy * STEP * alpha);

    this.present(dt, s, x, y);
    this.eye.update(dt, round, stage.camera, s, x, y, (at, across) => this.scenery.country.height(at, across));
    this.scenery.update(dt, round, stage.camera);
    this.cast.update(dt, this.hero.root.position);
    stage.lamps.update(this.v);
    this.debris.update(G.uTime.value);
    this.flash.update(dt);

    const post = stage.post.settings;
    this.blur = damp(this.blur, (round.express > 0 ? 0.42 : 0) * (this.options.gentle ? 0.3 : 1), 6, dt);
    post.speed = this.blur;
    this.flashLight = Math.max(0, this.flashLight - dt * 0.7);
    post.flash = this.flashLight;
    this.first = false;
    void path;
    void hero;
  }

  /** The postwoman herself. */
  private present(dt: number, s: number, x: number, y: number): void {
    const { round, hero, pose, stage } = this;
    const { body, path } = round;
    path.point(s, x, 0, hero.root.position);
    hero.root.position.y = y;
    const heading = path.heading(s) + body.face;
    const by = Math.atan2(Math.sin(heading - this.turn), Math.cos(heading - this.turn));
    this.turn += by * (this.first ? 1 : 1 - Math.exp(-dt * (body.mode === 'climb' ? 22 : 15)));
    hero.root.rotation.y = Math.PI - this.turn;
    const speed = Math.hypot(body.vs, body.vx) / RUN;
    pose.mode = round.held > 0 ? 'caught' : round.riding ? 'ride' : body.mode === 'ground' ? (speed > 0.05 ? 'run' : 'stand') : body.mode;
    pose.speed = speed;
    pose.rise = clamp(body.vy / JUMP, -2, 1);
    pose.steer = clamp(body.mode === 'ground' ? by * 1.6 : round.steerX, -1, 1);
    pose.climbX = round.steerX;
    pose.climbY = round.steerY;
    pose.land = round.thud;
    pose.toss = round.toss;
    pose.express = damp(pose.express, round.express > 0 ? 1 : 0, 8, dt);
    pose.joy = round.joy;
    pose.hurt = round.hurt;
    pose.hide = damp(pose.hide, round.hidden ? 1 : 0, 9, dt);
    pose.calm = this.eye.focus;
    hero.update(dt, pose);
    hero.root.visible = round.away < 0 || round.away < 0.35;
    hero.root.updateMatrixWorld(true);
    this.v.copy(hero.root.position);
    G.uHeroPos.value.copy(this.v);
    this.v.y += 0.6;
    G.uSparkPos.value.copy(this.v);
    // Two threads of air behind her tail while she flies fast.
    hero.root.getWorldPosition(this.w);
    this.trail.forEach((ribbon, i) => {
      if (this.first) ribbon.reset();
      this.ahead.set((i ? 1 : -1) * 0.8, 0.7, -0.2).applyQuaternion(hero.root.quaternion).add(hero.root.position);
      ribbon.push(this.ahead);
      ribbon.power = (body.mode === 'glide' ? 0.22 : 0) + pose.express * 0.7;
    });
    void stage;
  }

  render(): void {
    const { stage } = this;
    this.scene.updateMatrixWorld();
    stage.renderer.setClearColor(this.background, 1);
    if (stage.quality.shadows) {
      stage.camera.getWorldDirection(this.ahead);
      this.ahead.y = 0;
      stage.shadow.render(stage.renderer, this.scene, this.w.copy(G.uHeroPos.value).addScaledVector(this.ahead.normalize(), 38));
    }
    this.scenery.before(stage.renderer, this.scene, stage.camera);
    stage.post.render(this.scene, stage.camera);
  }

  dispose(): void {
    this.scenery.dispose();
    this.cast.dispose();
    this.debris.dispose();
    freeGeometry(this.scene);
    this.stage.shadow.clear();
    this.stage.lamps.clear();
    Object.assign(this.stage.post.settings, defaultPost());
    this.stage.camera.clearViewOffset();
    G.uFocus.value = 0;
    G.uSparkPower.value = 1;
    useClimate(null);
  }
}
