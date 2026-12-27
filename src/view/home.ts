import * as THREE from 'three';

import { FlightPath } from '../core/path';
import type { HeroLook } from '../game/looks';
import { TRAILS } from '../game/looks';
import type { HeroId, LevelDef } from '../game/types';
import { Flash, motes, Sparks } from './effects';
import { G } from './globals';
import { Hero, type HeroPose, IDLE_POSE } from './hero';
import { Jiskra } from './jiskra';
import { blendMood } from './scenery';
import { Valley } from './scenes/valley';
import { freeGeometry } from './show';
import type { Stage } from './stage';

/** The picture behind the menus: the hero hovering above Moon Valley, the moon behind it. */

export type HomeView = 'title' | 'wardrobe' | 'crew' | 'far';

const LEVEL: LevelDef = {
  id: 'cave',
  chapter: 'cave',
  name: { cs: '', en: '' },
  motto: { cs: '', en: '' },
  music: '',
  ambience: '',
  par: 1,
  swift: 1,
  skills: [],
  sections: [{ zone: 'valley', length: 400 }],
};

export class Home {
  readonly scene = new THREE.Scene();
  private readonly valley: Valley;
  private hero: Hero;
  private readonly jiskra: Jiskra;
  private readonly sparks = new Sparks(1200);
  private readonly flash = new Flash();
  private readonly pose: HeroPose = { ...IDLE_POSE, speed: 0.15 };
  private view: HomeView = 'title';
  private readonly eye = new THREE.Vector3(0, 1, -14);
  private readonly target = new THREE.Vector3(0, 0, -24);
  private readonly wantEye = new THREE.Vector3();
  private readonly wantTarget = new THREE.Vector3();
  private turn = 0;
  private wantTurn = 0;
  private spin = 0;
  private joy = 0;
  private readonly pointer = { x: 0, y: 0 };
  private phase = 0.1;
  wantPhase = 0.1;
  private first = true;

  constructor(
    private readonly stage: Stage,
    look: HeroLook,
    bat: HeroId = 'usak',
  ) {
    stage.shadow.clear();
    stage.lamps.clear();
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(stage.sky.mesh);
    stage.sky.mesh.visible = true;
    this.valley = new Valley(
      {
        assets: stage.assets,
        level: LEVEL,
        path: new FlightPath(LEVEL.sections),
        sky: stage.sky,
        lamps: stage.lamps,
        shadow: stage.shadow,
        post: stage.post,
        clear: new THREE.Color(),
        gentle: false,
        sound: () => undefined,
        quality: { mirror: stage.quality.mirror, density: stage.quality.density, shadows: false },
      },
      0,
    );
    this.scene.add(this.valley.group);
    this.hero = this.build(look, bat);
    this.scene.add(this.hero.root);
    this.jiskra = new Jiskra(stage.assets);
    this.scene.add(this.jiskra.root, this.sparks.mesh, this.flash.mesh, motes(260, '#dfe6ff'));
    // The moon stands behind the hero.
    G.uMoonDir.value.set(0.3, 0.3, -0.9).normalize();
    stage.sky.mesh.visible = true;
  }

  private build(look: HeroLook, bat: HeroId): Hero {
    const hero = new Hero(this.stage.assets.scene('hero'), { look, bat, shells: this.shells, density: 52 });
    hero.root.position.set(0, 0, -24);
    return hero;
  }

  /** The bat is large here, so his fur is thicker than in flight. */
  private get shells(): number {
    const { shells } = this.stage.quality;
    return shells < 12 ? 14 : shells + 6;
  }

  /** Another look, or another bat. */
  setLook(look: HeroLook, bat: HeroId, celebrate = true): void {
    const { visible } = this.hero.root;
    this.hero.dispose();
    this.hero = this.build(look, bat);
    this.hero.root.visible = visible;
    this.scene.add(this.hero.root);
    if (celebrate) {
      const trail = TRAILS[look.trail];
      this.joy = 1;
      this.spin = 1;
      this.sparks.burst({ position: this.hero.root.position, count: 50, colors: trail?.colors ?? ['#ffe08a'], spread: 6, size: 0.24, life: 1.1, shape: trail?.shape ?? 1, power: 1.1 }, G.uTime.value);
    }
  }

  /** Leaves the place in the picture empty, for a bat that is not here yet. */
  hide(hidden: boolean): void {
    this.hero.root.visible = !hidden;
  }

  /** Turns the hero: 0 = face, 1 = back (for the wings). */
  face(turned: boolean): void {
    this.wantTurn = turned ? Math.PI * 0.86 : 0;
  }

  show(view: HomeView): void {
    this.view = view;
    if (view !== 'wardrobe') this.wantTurn = 0;
  }

  look(x: number, y: number): void {
    this.pointer.x = x;
    this.pointer.y = y;
  }

  cheer(): void {
    this.joy = 1;
  }

  update(dt: number): void {
    const t = G.uTime.value;
    const { stage } = this;
    this.phase = THREE.MathUtils.damp(this.phase, this.wantPhase, 0.9, dt);
    stage.sky.phase = this.phase;
    const aspect = stage.camera.aspect;
    const wide = Math.min(1.25, Math.max(0.6, aspect / 1.78));
    if (this.view === 'wardrobe') {
      this.wantEye.set(1.6 * wide, 0.4, -18.1);
      this.wantTarget.set(1.55 * wide, 0.12, -24);
    } else if (this.view === 'crew') {
      // The same place, higher in the picture: all the others sit in a row below.
      this.wantEye.set(1.6 * wide, 0.15, -17.7);
      this.wantTarget.set(1.55 * wide, -0.55, -24);
    } else if (this.view === 'far') {
      // Behind lists and maps: the sky above the valley, without the bat.
      this.wantEye.set(0, 5, -20);
      this.wantTarget.set(0, 7.6, -60);
    } else {
      this.wantEye.set(-1.55 * wide, 0.35, -16.6);
      this.wantTarget.set(-1.9 * wide, 0.62, -24);
    }
    this.wantEye.x += this.pointer.x * 0.35 + Math.sin(t * 0.23) * 0.18;
    this.wantEye.y += this.pointer.y * 0.2 + Math.sin(t * 0.31) * 0.12;
    const k = this.first ? 1 : 1 - Math.exp(-dt * 2.6);
    this.eye.lerp(this.wantEye, k);
    this.target.lerp(this.wantTarget, k);
    const { camera } = stage;
    camera.position.copy(this.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.target);
    camera.fov = aspect < 1.2 ? 52 : 42;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    this.joy = Math.max(0, this.joy - dt * 0.7);
    this.spin = Math.max(0, this.spin - dt * 1.1);
    this.turn = THREE.MathUtils.damp(this.turn, this.wantTurn, 4, dt);
    const whirl = this.spin > 0 ? (1 - this.spin) ** 2 * (3 - 2 * (1 - this.spin)) * Math.PI * 2 : 0;
    this.hero.root.position.set(Math.sin(t * 0.7) * 0.14, Math.sin(t * 1.15) * 0.16 - 0.12, -24);
    this.hero.root.rotation.y = this.turn + whirl + Math.sin(t * 0.43) * 0.16 + (this.view === 'title' ? -0.2 : 0);
    this.pose.joy = this.joy;
    this.pose.steerY = 0.12;
    this.pose.gaze = gaze.set(this.pointer.x * 0.5 + (this.view === 'title' ? -0.25 : 0.2), this.pointer.y * 0.35 + 0.05, 1);
    this.hero.setShells(this.shells);
    this.hero.update(dt, this.pose);
    G.uHeroPos.value.copy(this.hero.root.position);
    // Always beside the bat and inside the picture: above the wing, and below it where words stand above.
    if (this.view === 'wardrobe') spot.set(-1.3 * wide, -0.95, 0.3);
    else if (this.view === 'crew') spot.set(-1.35 * wide, -0.45, 0.3);
    else spot.set(-1.6 * wide, 1.15, 0.1);
    this.jiskra.update(dt, this.hero.root.position, side, 0, camera, spot);
    this.flash.update(dt);
    this.valley.update(dt, null, camera);
    blendMood(Valley.MOOD, k, stage.post);
    const h = G.uHaze.value;
    h.z = this.valley.level;
    stage.lamps.update(this.hero.root.position);
    const post = stage.post.settings;
    post.speed = 0;
    post.flash = 0;
    post.dof = 0;
    G.uFocus.value = 0;
    this.first = false;
  }

  render(): void {
    G.uShadowOn.value = 0;
    this.scene.updateMatrixWorld();
    this.valley.before(this.stage.renderer, this.scene, this.stage.camera);
    this.stage.post.render(this.scene, this.stage.camera);
  }

  dispose(): void {
    this.valley.dispose();
    freeGeometry(this.scene);
    this.stage.lamps.clear();
  }
}
const side = new THREE.Quaternion();
const spot = new THREE.Vector3();
const gaze = new THREE.Vector3();
