import * as THREE from 'three';

import type { TrailLook } from '../../game/looks';
import type { TaskSource } from '../../game/types';
import type { PostLook } from '../../round/looks';
import { POST_TRAILS } from '../../round/looks';
import { Round } from '../../round/round';
import type { Assets } from '../assets';
import { Debris, Flash, Sparks } from '../effects';
import { G } from '../globals';
import { defaultPost } from '../post';
import { freeGeometry } from '../show';
import type { Stage } from '../stage';
import { dress, MoonShadow, useClimate } from '../surface';
import { Folk } from './folk';
import { HER, PostYard, seasonOf, YARD } from './post-yard';
import { BUILDS } from './squirrel-builds';
import { type ColleagueId, Squirrel, type SquirrelPose, STANDING } from './squirrel';

/** The picture behind the menus of world 2: the postwoman in front of the post office in the old oak, sorting letters. */

export type PostHomeView = 'title' | 'wardrobe' | 'crew' | 'far';

/** A part of the picture: its edges as shares of the width and the height, from the left and from the top. */
export interface Room {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Views in which she stands on the left, beside a paper. In the title she stands on the right. */
const BESIDE: ReadonlySet<PostHomeView> = new Set(['wardrobe', 'crew']);

/** How far each of them reaches from where she stands, whatever she wears: to the left (the tail), to the right, up and down. In units of her size. */
const REACH: Record<ColleagueId, { left: number; right: number; up: number; down: number }> = {
  vlocka: { left: 0.73, right: 0.5, up: 1.48, down: 0.04 },
  assapan: { left: 0.82, right: 0.53, up: 1.47, down: 0.04 },
  zrzka: { left: 0.82, right: 0.61, up: 1.56, down: 0.12 },
  vakoveverka: { left: 0.88, right: 0.57, up: 1.48, down: 0.04 },
  poletucha: { left: 0.72, right: 0.51, up: 1.48, down: 0.04 },
};
/** So much of a free place she fills. The rest is air, and room for the camera to sway. */
const FILL = 0.92;
/** How steeply the camera looks down at her there, in radians. */
const DOWN = 0.1;
/** When the camera has changed its place at once, it takes this last step slowly. */
const STEP = 0.3;

const { clamp, damp, lerp } = THREE.MathUtils;
const ease = (t: number): number => t * t * (3 - 2 * t);

/** Nobody asks anything here. */
const NOBODY: TaskSource = {
  next: () => {
    throw new Error('no tasks at home');
  },
  lessonDue: () => undefined,
  markTaught: () => undefined,
  report: () => [],
};

/** Half of the area in which things throw a shadow. She is seen from close by, so it is small and sharp. */
const SHADE = 24;
/** Seconds: she looks at a letter, throws it, and it flies. */
const READ = 1.25;
const THROW = 0.55;
const FLY = 0.95;

/** One letter on its way from her paw. */
interface Flight {
  mesh: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  spin: number;
  sack: boolean;
}

export class PostHome {
  readonly scene = new THREE.Scene();
  private readonly yard: PostYard;
  private readonly round: Round;
  private readonly shadow: MoonShadow;
  private readonly before: { map: THREE.Texture | null; texel: number };
  private hero: Squirrel;
  private who: ColleagueId;
  private readonly master: Folk | null;
  private readonly sparks = new Sparks(1200);
  private readonly debris = new Debris();
  private readonly flash = new Flash();
  private readonly pose: SquirrelPose = { ...STANDING };
  private readonly gaze = new THREE.Vector3(0, 0.9, 3);
  private readonly place = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private view: PostHomeView = 'title';
  private room: (() => Room) | null = null;
  /** With the next picture the camera is where it wants to be, instead of travelling there. */
  private arrive = false;
  private readonly eye = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly wantEye = new THREE.Vector3();
  private readonly wantTarget = new THREE.Vector3();
  private readonly pointer = { x: 0, y: 0 };
  /** How much the pointer has moved lately: she looks at it only then. */
  private stir = 0;
  private turn = 0;
  private wantTurn = 0;
  private joy = 0;
  private first = true;
  /** The letter in her paw, and how long she has had it; the pause until the next one. */
  private readonly held: THREE.Object3D;
  private reading = -1;
  private toss = 0;
  private wait = 1.6;
  private toSack = true;
  private readonly flights: Flight[] = [];
  private bump = 0;
  private time = 0;

  /** Everything that the scene is built from. */
  static async load(assets: Assets): Promise<void> {
    await assets.loadCore();
    await Promise.all([assets.tiles(['litter']), ...(['trees', 'mail', 'squirrel'] as const).map((group) => assets.group(group)), assets.group('folkwoods').catch(() => null)]);
  }

  /** `rounds`: how many rounds are done; the season follows them. */
  constructor(
    private readonly stage: Stage,
    look: PostLook,
    who: ColleagueId = 'vlocka',
    rounds = 0,
  ) {
    const { assets, quality } = stage;
    const season = seasonOf(rounds);
    stage.shadow.clear();
    stage.lamps.clear();
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(stage.sky.mesh);
    G.uEchoPower.value = 0;
    G.uFocus.value = 0;
    G.uSnow.value = season === 'snow' ? 0.94 : 1;
    // A shadow map of its own, around her alone.
    this.before = { map: G.uShadowMap.value, texel: G.uShadowTexel.value };
    this.shadow = new MoonShadow(quality.shadowSize, SHADE);
    this.round = new Round(YARD, NOBODY, 'home');
    Object.assign(this.round.body, { s: HER, x: 0 });
    this.yard = new PostYard(
      {
        assets,
        def: YARD,
        round: this.round,
        land: (this.round.ways[0] as (typeof this.round.ways)[number]).land,
        sky: stage.sky,
        lamps: stage.lamps,
        shadow: this.shadow,
        post: stage.post,
        gentle: false,
        night: false,
        sound: () => undefined,
        quality: { mirror: 0, density: quality.density, shadows: quality.shadows },
      },
      season,
    );
    this.who = who;
    this.hero = this.build(look, who);
    this.held = this.letter();
    this.held.visible = false;
    this.scene.add(this.yard.group, this.hero.root, this.held, this.sparks.mesh, this.debris.mesh, this.flash.mesh);
    this.master = this.postmaster();
  }

  private build(look: PostLook, who: ColleagueId): Squirrel {
    const hero = new Squirrel(this.stage.assets.scene('squirrel'), { look, who, shells: this.shells });
    hero.root.position.set(0, 0, -HER);
    if (this.stage.quality.shadows) {
      hero.root.traverse((node) => {
        if (node instanceof THREE.Mesh && node.name === 'shadow') this.shadow.casters.add(node);
      });
    }
    return hero;
  }

  /** Razítko stands in the door and reads the addresses. */
  private postmaster(): Folk | null {
    if (!this.stage.assets.has('razitko')) return null;
    const master = new Folk(this.stage.assets, 'razitko', Math.min(16, this.stage.quality.shells));
    master.root.position.copy(this.yard.threshold);
    master.root.rotation.y = 0.12;
    this.scene.add(master.root);
    if (this.stage.quality.shadows) this.shadow.add(master.root);
    return master;
  }

  private letter(): THREE.Object3D {
    const letter = dress(this.stage.assets.clone('mail_letter'));
    letter.scale.setScalar(0.23);
    return letter;
  }

  /** She is large here, so her fur is thicker than on the way. */
  private get shells(): number {
    const { shells } = this.stage.quality;
    return shells < 12 ? 16 : shells + 8;
  }

  // ------------------------------------------------------------------------- what the menus ask for

  /** Another look, or somebody else. */
  setLook(look: PostLook, who: ColleagueId, celebrate = true): void {
    // A larger one would not have room at the old distance.
    if (who !== this.who && BESIDE.has(this.view)) this.arrive = true;
    const { visible } = this.hero.root;
    this.hero.dispose();
    this.shadow.casters.forEach((mesh) => mesh.name === 'shadow' && this.shadow.casters.delete(mesh));
    this.who = who;
    this.hero = this.build(look, who);
    this.hero.root.visible = visible;
    this.scene.add(this.hero.root);
    this.drop();
    if (celebrate) this.celebrate(POST_TRAILS[look.trail]);
  }

  private celebrate(trail: TrailLook | undefined): void {
    this.joy = 1;
    const { size } = BUILDS[this.who];
    this.place.copy(this.hero.root.position).y += 0.75 * size;
    const shape = trail?.shape ?? 1;
    this.sparks.burst({ position: this.place, count: 44, colors: trail?.colors ?? ['#ffe08a'], spread: 3.4, size: 0.12, life: 1.1, shape: shape > 6 ? 1 : shape, power: 0.9 }, G.uTime.value);
  }

  /** Leaves her place in the picture empty, for somebody who is not here yet. */
  hide(hidden: boolean): void {
    this.hero.root.visible = !hidden;
    if (hidden) this.drop();
  }

  /** Turns her round: 0 = face, 1 = back (for bags and tails). */
  face(turned: boolean): void {
    this.wantTurn = turned ? Math.PI * 0.8 : 0;
  }

  /** `room`: the part of the picture that is free for her. It is asked for with every picture, because windows change. */
  show(view: PostHomeView, room: (() => Room) | null = null): void {
    // On the way to the other side she would pass behind the paper that lies there.
    if (view !== 'far' && BESIDE.has(view) !== BESIDE.has(this.view)) this.arrive = true;
    this.view = view;
    this.room = room;
    if (view !== 'wardrobe') this.wantTurn = 0;
    if (view !== 'title') this.drop();
  }

  look(x: number, y: number): void {
    this.stir = Math.min(1.6, this.stir + Math.hypot(x - this.pointer.x, y - this.pointer.y) * 2.4);
    this.pointer.x = x;
    this.pointer.y = y;
  }

  cheer(): void {
    this.joy = 1;
  }

  /** Somebody has touched the picture. When it was her, she is glad about it. */
  poke(x: number, y: number): boolean {
    if (!this.hero.root.visible || this.view === 'far') return false;
    const { size } = BUILDS[this.who];
    const { camera } = this.stage;
    this.place.copy(this.hero.root.position).y += 0.7 * size;
    const middle = this.place.project(camera);
    const high = size / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(this.hero.root.position));
    if (Math.abs(middle.x - x) * camera.aspect > high * 0.62 || Math.abs(middle.y - y) > high * 0.8) return false;
    this.drop();
    if (Math.random() < 0.5) this.hero.play('salute');
    else this.joy = 1;
    return true;
  }

  // ---------------------------------------------------------------------------------- sorting letters

  private drop(): void {
    this.reading = -1;
    this.toss = 0;
    this.held.visible = false;
    this.wait = 1.4;
  }

  private sort(dt: number): void {
    const { hero, held, pose, yard } = this;
    this.toss = Math.max(0, this.toss - dt / THROW);
    pose.toss = this.toss;
    if (this.view !== 'title' || !hero.root.visible || this.joy > 0.05) return;
    if (this.reading < 0) {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.reading = 0;
      held.visible = true;
    }
    if (this.toss > 0) {
      // Halfway through the swing it leaves her paw.
      if (held.visible && this.toss < 0.62) {
        held.visible = false;
        const mesh = this.letter();
        hero.paw(1, mesh.position);
        this.scene.add(mesh);
        const to = this.toSack ? yard.sack.position.clone().add(this.place.set(0, 0.98, 0)) : yard.slot.clone();
        this.flights.push({ mesh, from: mesh.position.clone(), to, t: 0, spin: (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random()), sack: this.toSack });
        this.toSack = !this.toSack;
        this.reading = -1;
        this.wait = 2.2 + Math.random() * 3;
      }
      return;
    }
    this.reading += dt;
    if (this.reading > READ) this.toss = 1;
  }

  private fly(dt: number): void {
    const { held, hero, yard } = this;
    if (held.visible) {
      hero.paw(1, held.position);
      held.position.y += 0.05;
      held.position.z += 0.05;
      const grown = ease(clamp(this.reading / 0.25, 0, 1));
      held.scale.setScalar(0.23 * grown);
      held.rotation.set(-0.35, hero.root.rotation.y + 0.25, 0.12 + 0.1 * Math.sin(this.time * 5));
    }
    for (const flight of this.flights) {
      const long = flight.sack ? FLY : FLY * 1.25;
      flight.t += dt / long;
      const t = Math.min(1, flight.t);
      const { mesh, from, to } = flight;
      mesh.position.lerpVectors(from, to, t);
      mesh.position.y += Math.sin(t * Math.PI) * (flight.sack ? 0.75 : 1.5);
      mesh.rotation.set(-0.4 - 1.1 * t, flight.spin * t * 5, flight.spin * t * 3);
      mesh.scale.setScalar(0.23 * (flight.sack ? 1 : 1 + 0.6 * t) * (t > 0.92 ? (1 - t) / 0.08 + 0.02 : 1));
      if (t < 1) continue;
      mesh.removeFromParent();
      if (flight.sack) this.bump = 1;
    }
    for (let i = this.flights.length - 1; i >= 0; i--) if ((this.flights[i] as Flight).t >= 1) this.flights.splice(i, 1);
    this.bump = Math.max(0, this.bump - dt * 2.4);
    const shake = Math.sin(this.bump * Math.PI * 3) * this.bump;
    yard.sack.scale.set(0.4 * (1 + 0.07 * shake), 0.4 * (1 - 0.09 * shake), 0.4 * (1 + 0.07 * shake));
  }

  // ------------------------------------------------------------------------------------- each picture

  /** Where the camera wants to be. `wide`: how much the picture is wider or narrower than usual. */
  private frame(wide: number): void {
    const { wantEye: eye, wantTarget: at, view } = this;
    if (this.room && this.fit(this.room())) return;
    const { size } = BUILDS[this.who];
    // Large colleagues need more room, and so does the row of the others below them.
    const far = view === 'crew' ? lerp(1, size, 0.75) : lerp(1, size, 0.9);
    if (view === 'title') {
      eye.set(-0.6 * wide * far, 0.78 * far, 3.05 * far);
      at.set(-0.82 * wide * far, 0.86 * far, 0);
    } else if (view === 'wardrobe') {
      eye.set(0.95 * wide * far, 0.86 * far, 3.2 * far);
      at.set(0.92 * wide * far, 0.72 * far, 0);
    } else if (view === 'crew') {
      eye.set(0.98 * wide * far, 0.78 * far, 3.7 * far);
      at.set(0.96 * wide * far, 0.42 * far, 0);
    } else {
      // Behind lists: up into the golden crowns and the sky.
      eye.set(-3, 2.2, 6);
      at.set(-9, 6.2, -20);
    }
    eye.z -= HER;
    at.z -= HER;
  }

  /** She stands in the middle of a free part of the picture, as large as it allows. Returns false when there is no room at all. */
  private fit({ left, right, top, bottom }: Room): boolean {
    if (!(right > left && bottom > top)) return false;
    const { stage: { camera }, yard, who } = this;
    const { size } = BUILDS[who];
    const reach = REACH[who];
    // Half of what the camera sees at a distance of 1.
    const high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const wide = high * camera.aspect;
    const far = (size / (2 * FILL)) * Math.max((reach.left + reach.right) / ((right - left) * wide), (reach.up + reach.down) / ((bottom - top) * high));
    // The middle of the free place, seen from the middle of the picture.
    const x = (left + right - 1) * wide;
    const y = (1 - top - bottom) * high;
    const [sin, cos] = [Math.sin(DOWN), Math.cos(DOWN)];
    this.wantEye.set(((reach.right - reach.left) / 2) * size - x * far, yard.ground + ((reach.up - reach.down) / 2) * size + (sin - y * cos) * far, (cos + y * sin) * far - HER);
    this.wantTarget.set(0, -sin, -cos).multiplyScalar(far).add(this.wantEye);
    return true;
  }

  update(dt: number): void {
    const { stage, pose, hero } = this;
    const { camera } = stage;
    this.time += dt;
    const aspect = camera.aspect;
    camera.fov = aspect < 1.2 ? 52 : 42;
    this.frame(clamp(aspect / 1.78, 0.62, 1.22));
    this.wantEye.x += this.pointer.x * 0.12 + Math.sin(this.time * 0.23) * 0.05;
    this.wantEye.y += this.pointer.y * 0.06 + Math.sin(this.time * 0.31) * 0.03;
    const k = this.first || this.arrive ? 1 : 1 - Math.exp(-dt * 2.6);
    this.eye.lerp(this.wantEye, k);
    this.target.lerp(this.wantTarget, k);
    if (this.arrive && !this.first) for (const point of [this.eye, this.target]) point.z += STEP;
    this.arrive = false;
    camera.position.copy(this.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    this.joy = Math.max(0, this.joy - dt * 0.75);
    this.stir = Math.max(0, this.stir - dt * 0.35);
    this.turn = damp(this.turn, this.wantTurn, 4, dt);
    hero.root.position.set(0, this.yard.ground, -HER);
    // In the title she stands turned a little towards the menu, everywhere else towards us.
    const lean = this.view === 'title' ? -0.2 : this.view === 'far' ? 0 : 0.16;
    hero.root.rotation.y = this.turn + lean + Math.sin(this.time * 0.43) * 0.05;
    this.sort(dt);
    pose.joy = this.joy;
    this.attend(dt);
    hero.setShells(this.shells);
    hero.update(dt, pose);
    hero.root.updateMatrixWorld(true);
    this.fly(dt);

    this.focus.copy(hero.root.position).y += 0.7;
    // Far away from the shader's point of view: nothing here has to dissolve in front of her.
    G.uHeroPos.value.copy(hero.root.position);
    // A soft warm light from the side of the camera, as from a window.
    G.uSparkPower.value = this.yard.season === 'eve' ? 0.62 : 0.34;
    G.uSparkPos.value.set(this.eye.x - 1.1, 1.7, this.eye.z - 0.9);
    this.round.body.s = HER;
    this.yard.update(dt, this.round, camera);
    this.master?.update(dt, { mood: 'wait', t: this.time, gaze: this.gazeOfMaster });
    stage.lamps.update(this.focus);
    this.debris.update(G.uTime.value);
    this.flash.update(dt);
    const post = stage.post.settings;
    post.speed = 0;
    post.flash = 0;
    post.focus = this.eye.distanceTo(this.focus);
    post.dof = damp(post.dof, this.view === 'far' ? 0.5 : 0.4, 3, dt);
    this.first = false;
  }
  private readonly gazeOfMaster = new THREE.Vector3(0.6, 1.1, 6);

  /** Whom or what she looks at: the letter in her paw, the pointer when it moves, otherwise wherever she likes. */
  private attend(dt: number): void {
    const { pose, gaze, pointer, hero } = this;
    const { size } = BUILDS[this.who];
    const reads = this.held.visible && this.toss === 0;
    const wants = reads || this.stir > 0.12 || this.view === 'wardrobe';
    if (!wants) {
      delete pose.gaze;
      return;
    }
    if (reads) this.place.set(-0.12, 0.5 * size, 0.62);
    else {
      this.place.set(pointer.x * 2.3 * this.stage.camera.aspect * 0.62, 0.85 * size + pointer.y * 1.1, 2.4);
      // From the picture into her own space: she is turned.
      this.place.applyAxisAngle(UP, -hero.root.rotation.y);
      if (this.wantTurn > 1) this.place.set(1.4, 0.95 * size, -0.4);
    }
    gaze.lerp(this.place, 1 - Math.exp(-dt * 7));
    pose.gaze = gaze;
  }

  render(): void {
    const { stage } = this;
    this.scene.updateMatrixWorld();
    if (stage.quality.shadows) this.shadow.render(stage.renderer, this.scene, this.focus);
    else G.uShadowOn.value = 0;
    stage.post.render(this.scene, stage.camera);
  }

  dispose(): void {
    for (const { mesh } of this.flights) mesh.removeFromParent();
    this.master?.dispose();
    this.hero.dispose();
    this.yard.dispose();
    this.debris.dispose();
    freeGeometry(this.scene);
    this.shadow.dispose();
    G.uShadowMap.value = this.before.map;
    G.uShadowTexel.value = this.before.texel;
    G.uShadowOn.value = 0;
    G.uSparkPower.value = 1;
    G.uSnow.value = 1;
    this.stage.shadow.clear();
    this.stage.lamps.clear();
    Object.assign(this.stage.post.settings, defaultPost());
    this.stage.camera.clearViewOffset();
    useClimate(null);
  }
}
const UP = new THREE.Vector3(0, 1, 0);
