import * as THREE from 'three';

import { emptyFrame } from '../core/path';
import { Flight, HOVER, STEP } from '../game/flight';
import { type HeroLook, TRAILS, type TrailLook, WINGS } from '../game/looks';
import { placeAt, type Spot } from '../game/obstacles';
import type { Challenge, Entity, FlightEvent, HeroId, Hole, LevelDef } from '../game/types';
import type { Lang, Mechanic } from '../learn/types';
import { cardEdge, type Cover, sideCard, sideShift } from '../ui/layout';
import { Actors, place } from './actors';
import { Aura } from './aura';
import { Burrow, burrowObstacle, Iris } from './burrow';
import { Chase } from './chase';
import { Dark } from './dark';
import { Debris, Flash, motes, Ribbon, Sparks } from './effects';
import { Foes } from './foes';
import { G } from './globals';
import type { HazardHooks } from './hazards';
import { Hero, type HeroPose, IDLE_POSE } from './hero';
import { Jiskra } from './jiskra';
import { gapOf } from './openings';
import { RivalBat } from './rival';
import type { Scenery, SceneryContext } from './scenery';
import type { Stage } from './stage';

/** Shows one flight: hero, camera, actors, scenery and all the sparkle. */

export interface ShowOptions {
  look: HeroLook;
  lang: () => Lang;
  scenery: (context: SceneryContext) => Scenery;
  /** Calm camera and fewer flashes. */
  gentle: boolean;
  /** The moon hides: only lamps, glowing things and the echo show the way. */
  dark?: boolean;
  /** Who flies. */
  bat?: HeroId;
  /** What the player's own bat wears, for races in which it is the rival. */
  own?: HeroLook;
  sound?: SceneryContext['sound'];
}

/** Room under the answers for the ears and wings of the hero, as a part of half the picture. */
const CLEAR = 0.38;
/** Half the width of an answer. */
const HALF: Readonly<Record<Mechanic, number>> = { pick: 2.2, gates: 3.4, tunnel: 4.2, chain: 1.4, hunt: 1.4, lock: 0 };

/**
 * The camera has to fit through the openings of walls: it begins to move there `before` the wall, is inside
 * from `front` to `back`, and free again `after` it. `room`: how far it keeps from the edge. `to` and `fro`:
 * its greatest speed on the way there and back.
 */
const DUCK = { before: 14, front: 2.2, back: 1.4, after: 16, room: 0.5, to: 17, fro: 5 } as const;

/** The camera in path space: behind the hero, looking at a point ahead of it. */
interface Rig {
  back: number;
  reach: number;
  x: number;
  y: number;
  lookX: number;
  lookY: number;
  fov: number;
  /** The picture moves to the right by this part of its width. */
  shift: number;
}

export class Show {
  readonly scene = new THREE.Scene();
  readonly hero: Hero;
  readonly jiskra: Jiskra;
  readonly actors: Actors;
  readonly sparks = new Sparks();
  private readonly debris = new Debris();
  private readonly blobs = new Debris(120, true);
  private readonly flash = new Flash();
  private readonly flash2 = new Flash();
  /** The boss, and another bat in a race. */
  readonly foes: Foes;
  private readonly rival: RivalBat;
  private readonly scenery: Scenery;
  private readonly aura: Aura;
  private readonly chase: Chase;
  private readonly dark: Dark | null;
  private readonly iris: Iris;
  /** The secret passages of this level. */
  private readonly burrows: Burrow[];
  private readonly tips: Ribbon[] = [];
  private readonly comet: Ribbon[] = [];
  private readonly trail: TrailLook;
  private readonly pose: HeroPose = { ...IDLE_POSE };
  private readonly background = new THREE.Color(0, 0, 0);
  private readonly frame = emptyFrame();
  private readonly position = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly speeds = new THREE.Vector3();
  private readonly rig: Rig = { back: 6.6, reach: 13, x: 0, y: 1.75, lookX: 0, lookY: 0.2, fov: 60, shift: 0 };
  private readonly wanted: Rig = { ...this.rig };
  /** How far camera and swarm are behind the flight after a strike, and the strikes counted so far. */
  private behind = 0;
  private struck = 0;
  /** Lower edge of the task card on the screen, once the page has drawn it. */
  edge: number | null = null;
  /** The left side of the picture is covered, although the card is not there. */
  aside = false;
  /** An explanation in the lower left corner. */
  cover: Cover | null = null;
  /** 1 right after the camera has changed its job, falling to 0. */
  private ease = 0;
  private wasThinking = false;
  private roll = 0;
  private shake = 0;
  private shout = 0;
  private focus = 0;
  private speedBlur = 0;
  private flashLight = 0;
  private trailClock = 0;
  private first = true;
  /** The hero is suddenly somewhere else: the camera goes there with him. */
  private snap = false;
  /** Where the camera is across the way, and the openings the hero has taken. */
  private readonly eye: Spot = { x: 0, y: 0 };
  private readonly dodge: Spot = { x: 0, y: 0 };
  private readonly spot: Spot = { x: 0, y: 0 };
  private readonly doorways = new Map<number, Hole>();
  /** 0 to 1 while the opening shot runs. */
  private intro = 1;
  /** The way that is shown: 0 = the level, then its secret passages. */
  private way = 0;
  ending = 0;

  constructor(
    private readonly stage: Stage,
    readonly flight: Flight,
    level: LevelDef,
    private readonly options: ShowOptions,
  ) {
    const { assets } = stage;
    // One update for each frame, not one for each of the three pictures drawn (see `render`).
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(stage.sky.mesh);
    stage.shadow.clear();
    stage.lamps.clear();
    G.uEchoPower.value = 0;
    this.scenery = options.scenery({
      assets,
      level,
      path: flight.path,
      sky: stage.sky,
      lamps: stage.lamps,
      shadow: stage.shadow,
      post: stage.post,
      clear: this.background,
      gentle: options.gentle,
      sound: options.sound ?? (() => undefined),
      quality: { mirror: stage.quality.mirror, density: stage.quality.density, shadows: stage.quality.shadows },
    });
    this.scene.add(this.scenery.group);
    this.hero = new Hero(assets.scene('hero'), { look: options.look, bat: options.bat ?? 'usak', shells: stage.quality.shells, density: 40 });
    this.scene.add(this.hero.root);
    this.jiskra = new Jiskra(assets);
    this.scene.add(this.jiskra.root);
    this.burrows = (level.secrets ?? []).map(({ theme }, i) => {
      const { path, sections } = flight.ways[i + 1] as (typeof flight.ways)[number];
      return new Burrow({ assets, path, sections, theme, lamps: stage.lamps, post: stage.post, sky: stage.sky, background: this.background, quality: stage.quality });
    });
    this.actors = new Actors(assets, flight, {
      obstacle: (e) => this.obstacle(e),
      scenery: this.scenery as Scenery & HazardHooks,
      sparks: this.sparks,
      debris: this.debris,
      blobs: this.blobs,
      flash: this.flash,
      gentle: options.gentle,
      lang: options.lang,
    });
    this.aura = new Aura(flight, this.sparks, options.gentle, Math.max(0.5, Math.min(1.2, stage.quality.density)));
    this.chase = new Chase(flight, this.sparks, options.gentle);
    this.iris = new Iris(options.gentle);
    this.foes = new Foes(assets, this.sparks, this.flash, level.sections.find((s) => s.foe)?.foe?.who);
    this.rival = new RivalBat(assets, this.sparks, flight, Math.min(16, stage.quality.shells), options.own);
    this.scene.add(this.foes.group, this.rival.group);
    this.dark = options.dark ? new Dark(stage.sky, this.background, stage.lamps) : null;
    this.scene.add(this.actors.group, this.aura.group, this.chase.group, this.iris.mesh, this.sparks.mesh, this.debris.mesh, this.blobs.mesh, this.flash.mesh, this.flash2.mesh, motes(stage.quality.motes, '#cfd8ff'));
    for (const burrow of this.burrows) this.scene.add(burrow.group);
    if (this.dark) this.scene.add(this.dark.mesh);
    const wings = WINGS[options.look.wings] as (typeof WINGS)[string];
    this.trail = TRAILS[options.look.trail] as TrailLook;
    for (let i = 0; i < 2; i++) {
      const tip = new Ribbon(11, 0.045, wings.glow);
      const comet = new Ribbon(26, 0.16, this.trail.colors[i] as string);
      this.tips.push(tip);
      this.comet.push(comet);
      this.scene.add(tip.mesh, comet.mesh);
    }
    // Shadows also fall from the hero onto roofs and leaves.
    if (stage.quality.shadows) {
      this.hero.root.traverse((n) => {
        if (n instanceof THREE.Mesh && n.name === 'shadow') stage.shadow.casters.add(n);
      });
    }
  }

  /** Model of an obstacle: in a passage in its own stones, otherwise as the level wants it. */
  private obstacle(e: Entity): THREE.Object3D | null {
    const { ways } = this.flight;
    const way = ways.findIndex((w) => w.entities.includes(e));
    const burrow = this.burrows[way - 1];
    const own = burrow ? burrowObstacle(e, (ways[way] as (typeof ways)[number]).path.frame(e.s), burrow.theme, this.stage.assets) : null;
    return own ?? this.scenery.obstacle(e);
  }

  handle(event: FlightEvent): void {
    const { flight } = this;
    this.actors.handle(event);
    this.chase.handle(event);
    this.foes.handle(event, flight);
    this.rival.handle(event, flight);
    // What happens in a passage does not concern the level, which stands still meanwhile.
    if (flight.way === 0 || event.type === 'door') this.scenery.event?.(event, flight);
    this.hero.root.getWorldPosition(this.v);
    this.aura.handle(event, this.v, (id) => this.actors.entity(id));
    switch (event.type) {
      case 'door':
        this.change(event.secret);
        break;
      case 'chase':
        if (event.phase === 'caught') this.shake = 1;
        break;
      case 'foe':
        if (event.phase === 'parried' || event.phase === 'hit' || event.phase === 'down') this.shake = Math.max(this.shake, 0.6);
        break;
      case 'shield':
        if (event.lost) this.shake = Math.max(this.shake, 0.5);
        break;
      case 'echo':
        this.dark?.call();
        G.uEcho.value.set(this.v.x, this.v.y, this.v.z, 0);
        G.uEchoPower.value = 1;
        this.shout = 1;
        this.flash2.fire(this.v, '#2f6a70', 3.4, 0.5);
        break;
      case 'dash':
        this.sparks.burst({ position: this.v, count: 16, colors: this.trail.colors, spread: 6, size: 0.3, life: 0.55 }, G.uTime.value);
        break;
      case 'crash':
        this.shake = 1;
        break;
      case 'sting':
        this.shake = 0.6;
        break;
      case 'smash':
        this.shake = 0.35;
        break;
      case 'ring':
        this.speedBlur = Math.max(this.speedBlur, 0.75);
        break;
      case 'turbo':
        if (event.on) {
          this.flash2.fire(this.v, '#5a4a28', 4.5, 0.6);
          this.sparks.burst({ position: this.v, count: 60, colors: this.trail.colors, spread: 14, size: 0.3, life: 0.9, shape: this.trail.shape, power: 1.1 }, G.uTime.value);
          this.shake = 0.3;
        }
        break;
      case 'answer':
        if (event.correct && event.last) this.flashLight = this.options.gentle ? 0.05 : 0.16;
        if (!event.correct) this.shake = 0.45;
        this.jiskra.react(event.correct);
        break;
      case 'fall':
        if (event.landed) this.shake = Math.max(this.shake, 0.5);
        break;
      case 'cue':
        if (flight.way === 0) this.scenery.cue(event.cue, flight);
        break;
      case 'learn':
        this.sparks.burst({ position: this.v, count: 24, colors: ['#ffe27a', '#ffffff'], spread: 7, size: 0.6, life: 1.2, shape: 1 }, G.uTime.value);
        break;
      default:
        break;
    }
  }

  /** From the level into a passage or back: behind a curtain of light everything changes at once. */
  private change(secret: number): void {
    const { flight, iris } = this;
    if (flight.way === this.way) return;
    this.dark?.lift();
    this.burrows[this.way - 1]?.leave();
    this.way = flight.way;
    const burrow = this.burrows[this.way - 1];
    burrow?.enter();
    this.scenery.group.visible = !burrow;
    iris.fire((burrow ?? (this.burrows[secret] as Burrow)).theme);
    // The camera goes on as if nothing had happened, and nothing leaves a trail from world to world.
    this.snap = true;
    this.dodge.x = this.dodge.y = 0;
    G.uEchoPower.value = 0;
  }

  /** The passage behind a door that comes nearer is built bit by bit. */
  private prepare(): void {
    const { flight } = this;
    if (this.way > 0 || this.burrows.length === 0) return;
    const { entities } = flight;
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      if (e.s > flight.s + 330) return;
      if (e.kind === 'door' && e.alive) {
        this.burrows[e.secret]?.build();
        return;
      }
    }
  }

  /** `alpha` is the part of a simulation step that has passed since the last one. */
  update(dt: number, alpha: number): void {
    const { flight, stage, frame } = this;
    this.prepare();
    const c = flight.challenge;
    const gentle = this.options.gentle ? 0.35 : 1;
    const sx = flight.x + flight.vx * STEP * alpha;
    const sy = flight.y + flight.vy * STEP * alpha;
    const s = flight.s + (flight.speed + 30 * flight.dash * flight.dash) * STEP * alpha;

    // The hero.
    const lunge = flight.lunge;
    place(this.hero.root, flight.path, s + lunge, sx, sy, true);
    this.shout = Math.max(0, this.shout - dt * 2.2);
    const pose = this.pose;
    pose.speed = flight.turbo > 0 ? 2 : flight.boost > 0 ? 1.4 : THREE.MathUtils.clamp(flight.speed / 23, 0, 1.2);
    pose.steerX = flight.steerX;
    pose.steerY = flight.steerY;
    pose.dash = flight.dash;
    pose.turbo = THREE.MathUtils.damp(pose.turbo, flight.turbo > 0 ? 1 : 0, 8, dt);
    pose.hurt = flight.hurt;
    pose.joy = flight.joy;
    pose.shout = this.shout;
    pose.calm = this.focus;
    this.hero.setShells(stage.quality.shells);
    this.hero.update(dt, pose);
    this.hero.root.getWorldPosition(this.v);
    G.uHeroPos.value.copy(this.v);

    // Trails.
    if (this.snap) for (const r of [...this.tips, ...this.comet]) r.reset();
    for (let i = 0; i < 2; i++) {
      this.hero.wingTip(i, this.w);
      const tip = this.tips[i] as Ribbon;
      tip.push(this.w);
      tip.power = Math.min(0.35, Math.abs(flight.steerX) * 0.22) + pose.turbo * 0.4 + flight.dash * 0.5;
      const comet = this.comet[i] as Ribbon;
      comet.push(this.w.lerp(this.v, 0.82));
      comet.power = pose.turbo * 0.6 + flight.dash * 0.6;
    }
    this.trailClock += dt * (flight.speed / 23) * (1 + pose.turbo * 3);
    const path = flight.path.frame(s, frame);
    this.speeds.set(path.tx, path.ty, path.tz).multiplyScalar(flight.speed * 0.35);
    while (this.trailClock > 0.045) {
      this.trailClock -= 0.045;
      this.w.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.4 - 0.1, -0.7).applyQuaternion(this.hero.root.quaternion).add(this.v);
      this.sparks.burst({ position: this.w, count: 1, velocity: this.speeds, colors: this.trail.colors, spread: 1.1, size: this.trail.shape === 0 ? 0.2 : 0.3, life: 0.9, shape: this.trail.shape, power: 1.2 }, G.uTime.value);
    }

    // Jiskra flies next to the hero and lights the way.
    this.jiskra.update(dt, this.v, this.hero.root.quaternion, c ? 1 : 0, stage.camera);

    // Camera. In flight: behind and above, following softly. During a task: placed so that the
    // actors stand between the card and the hero.
    const thinking = c !== null && c.phase !== 'done';
    // The flight goes on from the lantern that was struck. Camera and swarm stay behind and catch up.
    this.behind = THREE.MathUtils.damp(this.behind + flight.struck - this.struck, 0, 5, dt);
    this.struck = flight.struck;
    this.actors.behind = this.behind;
    this.focus = THREE.MathUtils.damp(this.focus, thinking ? 1 : 0, 3.2, dt);
    G.uFocus.value = this.focus * 0.9;
    if (thinking !== this.wasThinking) {
      this.wasThinking = thinking;
      this.ease = 1;
    }
    this.ease = Math.max(0, this.ease - dt / 1.3);
    const { rig } = this;
    const { aspect } = stage.camera;
    const want = this.wanted;
    want.shift = 0;
    if (c && thinking) {
      want.fov = 52;
      want.x = sx * 0.5;
      want.lookX = sx * 0.32;
      const slope = Math.tan(THREE.MathUtils.degToRad(want.fov / 2));
      const edge = this.edge ?? cardEdge(c.task, aspect);
      const { top, bottom } = this.extent(c);
      // Tall groups of answers need a camera farther back: under them there has to be room for the hero.
      const room = (top - bottom) / (slope * (edge + 0.82 - CLEAR)) - c.distance;
      want.back = Math.max(c.task.mechanic === 'hunt' ? 11.5 : 10, Math.min(room, 14));
      want.reach = c.distance;
      const far = want.back + c.distance;
      // Where the answers end in the picture (-1 = lower edge), and the place for the hero below them.
      const under = edge - (top - bottom) / (far * slope);
      const place = THREE.MathUtils.clamp(CLEAR - under, 0.6, 0.82);
      const { height } = flight.path.frame(s, frame);
      const y = ((edge + place) * slope - top / far + HOVER / want.back) / (1 / want.back - 1 / far);
      want.y = THREE.MathUtils.clamp(y, 1 - height, height + 1.6);
      want.lookY = top - edge * slope * far;
      if (sideCard(c.task, aspect) || (this.aside && c.task.mechanic !== 'lock')) want.shift = sideShift(c.task);
      else if (this.cover && (bottom - want.lookY) / (far * slope) < this.cover.top) want.shift = this.stepAside(c, this.cover, far * slope * aspect, want.back * slope * aspect);
    } else {
      want.fov = 60 + pose.turbo * 17 * gentle + (flight.boost > 0 ? 9 * gentle : 0) + flight.dash * 5 * gentle;
      want.back = 6.6 + pose.turbo * 1.6 + (flight.boost > 0 ? 0.7 : 0);
      want.reach = 13;
      want.x = sx * 0.74;
      want.y = sy * 0.7 + 1.75;
      want.lookX = sx * 0.84;
      want.lookY = sy * 0.8 + 0.2;
    }
    // Never so high that the hero leaves the picture at the bottom.
    const slope = Math.tan(THREE.MathUtils.degToRad(want.fov / 2));
    const lowest = want.back * ((want.lookY - want.y) / (want.back + want.reach) - (thinking ? 0.88 : 0.64) * slope);
    const sink = Math.max(0, lowest - (sy - want.y));
    want.y -= sink;
    want.lookY -= sink;
    const quick = 1 - Math.exp(-dt * (6 - 3.6 * this.ease));
    const slow = 1 - Math.exp(-dt * 3.4);
    for (const key of ['x', 'y', 'lookX', 'lookY'] as const) rig[key] += (want[key] - rig[key]) * (this.first || this.snap ? 1 : quick);
    for (const key of ['back', 'reach', 'fov', 'shift'] as const) rig[key] += (want[key] - rig[key]) * (this.first ? 1 : slow);
    this.snap = false;
    this.roll = THREE.MathUtils.damp(this.roll, -flight.steerX * 0.09 * gentle, 4, dt);
    this.intro = Math.max(0, this.intro - dt / 3.4);
    const k = this.intro * this.intro * (3 - 2 * this.intro);
    const { eye } = this;
    eye.x = rig.x * (1 - k) + Math.sin(k * Math.PI) * 6.5;
    eye.y = rig.y - k * 1.2;
    const from = s - this.behind - rig.back + k * 13.5;
    this.duck(dt, from, s, flight.now + alpha * STEP * flight.pace);
    const { x: cx, y: cy } = eye;
    flight.path.frame(from, frame);
    this.position.set(frame.px + frame.rx * cx + frame.ux * cy, frame.py + frame.ry * cx + frame.uy * cy, frame.pz + frame.rz * cx + frame.uz * cy);
    flight.path.frame(s - this.behind + rig.reach - k * 13, frame);
    const lx = rig.lookX * (1 - k) + sx * k;
    const ly = rig.lookY;
    this.look.set(frame.px + frame.rx * lx + frame.ux * ly, frame.py + frame.ry * lx + frame.uy * ly, frame.pz + frame.rz * lx + frame.uz * ly);
    this.shake = Math.max(0, this.shake - dt * 2.3);
    // What follows close behind makes everything tremble a little.
    const j = (this.shake * this.shake * 0.35 + this.chase.power * 0.045) * gentle;
    const t = G.uTime.value;
    const camera = stage.camera;
    camera.position.copy(this.position).add(this.w.set(Math.sin(t * 47) * j, Math.sin(t * 53 + 1) * j, Math.sin(t * 41 + 2) * j));
    camera.up.copy(this.up).applyAxisAngle(this.w.subVectors(this.look, this.position).normalize(), this.roll);
    camera.lookAt(this.look);
    camera.fov = rig.fov;
    if (rig.shift > 0.001) camera.setViewOffset(1000, 1000 / aspect, -rig.shift * 1000, 0, 1000, 1000 / aspect);
    else if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Echo wave.
    if (G.uEchoPower.value > 0) {
      const e = G.uEcho.value;
      e.w = Math.max(0, flight.echoAge >= 0 ? flight.echoAge * 62 : e.w + dt * 62);
      G.uEchoPower.value = Math.max(0, G.uEchoPower.value - dt * 0.34);
    }
    if (c?.task.mechanic === 'hunt' && c.revealed && G.uEchoPower.value < 0.34 && flight.echoAge < 0) {
      G.uEcho.value.set(this.v.x, this.v.y, this.v.z, 0);
      G.uEchoPower.value = 0.85;
    }

    this.actors.update(dt, alpha, camera);
    this.actors.hazards.clear(from, eye.x, eye.y);
    this.aura.update(dt, this.hero.root, camera);
    this.chase.update(dt, this.v, camera);
    this.foes.update(dt, flight, camera, c !== null && (this.aside || sideCard(c.task, camera.aspect)), alpha);
    this.rival.update(dt, flight, alpha);
    this.debris.update(t);
    this.blobs.update(t);
    this.flash.update(dt);
    this.flash2.update(dt);
    this.iris.update(dt, camera, this.v);
    this.dark?.lift();
    const burrow = this.burrows[this.way - 1];
    if (burrow) burrow.update(dt, flight, camera);
    else this.scenery.update(dt, flight, camera);
    this.dark?.lower(dt, flight, this.v, this.focus);
    stage.lamps.update(this.v);

    // Picture.
    const post = stage.post.settings;
    const fast = pose.turbo * 0.95 + (flight.boost > 0 ? 0.55 : 0) + flight.dash * 0.35;
    this.speedBlur = THREE.MathUtils.damp(this.speedBlur, fast * gentle, 6, dt);
    post.speed = this.speedBlur;
    this.flashLight = Math.max(0, this.flashLight - dt * 0.7);
    post.flash = this.flashLight;
    if (this.first) {
      this.first = false;
      for (const r of [...this.tips, ...this.comet]) r.reset();
    }
  }

  /** Through a wall the camera follows the hero closely: high above him it would not hit the opening. */
  private duck(dt: number, from: number, hero: number, now: number): void {
    const { flight, eye, dodge, doorways } = this;
    const { entities } = flight;
    let { x, y } = eye;
    let urgent = false;
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      const ahead = e.s - from;
      if (ahead > DUCK.before) break;
      if (e.kind !== 'wall' || !e.alive || ahead < -DUCK.after) continue;
      const { x: wx, y: wy } = placeAt(e, now, this.spot);
      // Once he is through he may go wherever he likes.
      const through = e.s <= hero;
      let hole = through ? doorways.get(e.id) : undefined;
      let k = ahead > 0 ? 1 - THREE.MathUtils.smoothstep(ahead, DUCK.front, DUCK.before) : 1 - THREE.MathUtils.smoothstep(-ahead, DUCK.back, DUCK.after);
      if (!hole) {
        let least = Infinity;
        for (const one of e.holes) {
          const gap = gapOf(one, flight.x - wx, flight.y - wy);
          if (gap < least) [least, hole] = [gap, one];
        }
        if (!hole) continue;
        doorways.set(e.id, hole);
        // Who is not on his way into an opening will burst the wall.
        if (!through) k *= 1 - THREE.MathUtils.smoothstep(least, 0.2, 1.6);
      }
      if (ahead > -DUCK.back && k > 0) urgent = true;
      const dx = x - wx - hole.x;
      const dy = y - wy - hole.y;
      const w = Math.max(0.05, hole.w - DUCK.room);
      const h = Math.max(0.05, hole.h - DUCK.room);
      const share = hole.round ? 1 / Math.max(1, Math.hypot(dx / w, dy / h)) : 0;
      x += ((hole.round ? dx * share : THREE.MathUtils.clamp(dx, -w, w)) - dx) * k;
      y += ((hole.round ? dy * share : THREE.MathUtils.clamp(dy, -h, h)) - dy) * k;
    }
    const far = Math.hypot(x - eye.x - dodge.x, y - eye.y - dodge.y);
    const step = far > 1e-4 ? Math.min(1, ((urgent ? DUCK.to : DUCK.fro) * dt) / far) : 1;
    dodge.x += (x - eye.x - dodge.x) * step;
    dodge.y += (y - eye.y - dodge.y) * step;
    eye.x += dodge.x;
    eye.y += dodge.y;
  }
  /** How far the picture is moved to the right now, as a part of its width. */
  get shift(): number {
    return this.rig.shift;
  }

  /** Heights between which the actors of a task are: from the highest hat to the lowest writing. */
  private extent(c: Challenge): { top: number; bottom: number } {
    const high = c.options.reduce((max, o) => Math.max(max, o.y), -10);
    const low = c.options.reduce((min, o) => Math.min(min, o.y), 10);
    switch (c.task.mechanic) {
      case 'pick':
        return { top: high + 5.3, bottom: low - 1.4 };
      case 'gates':
      case 'tunnel':
        return { top: high + 5, bottom: low - 2.8 };
      case 'chain':
        return { top: high + 2, bottom: low - 1.4 };
      case 'hunt':
        return { top: 7.6, bottom: low - 1.1 };
      case 'lock':
        return { top: 8.4, bottom: 0 };
    }
  }

  /**
   * How far the picture moves to the right so that an explanation covers no answer, as a part of its
   * width. `far` and `near` are half the width of the picture at the answers and at the hero.
   */
  private stepAside(c: Challenge, cover: Cover, far: number, near: number): number {
    const wide = HALF[c.task.mechanic];
    let left = Infinity;
    let right = -Infinity;
    for (const o of c.options) {
      if (o.gone) continue;
      left = Math.min(left, o.x);
      right = Math.max(right, o.x);
    }
    if (left > right) return 0;
    const { x, lookX, back, reach } = this.wanted;
    const hero = (this.flight.x - x - ((lookX - x) * back) / (back + reach)) / near;
    const needed = cover.right + 0.03 - (left - wide - lookX) / far;
    const room = Math.min(0.97 - (right + wide - lookX) / far, 0.8 - hero, 0.24);
    return Math.max(0, Math.min(needed, room)) / 2;
  }

  render(): void {
    const { stage } = this;
    this.scene.updateMatrixWorld();
    stage.renderer.setClearColor(this.background, 1);
    if (this.way > 0) {
      stage.post.render(this.scene, stage.camera);
      return;
    }
    if (stage.quality.shadows && !this.options.dark) {
      this.v.copy(G.uHeroPos.value);
      flightAhead.set(0, 0, 0);
      stage.camera.getWorldDirection(flightAhead);
      stage.shadow.render(stage.renderer, this.scene, this.v.addScaledVector(flightAhead, 52));
    }
    this.scenery.before?.(stage.renderer, this.scene, stage.camera);
    stage.post.render(this.scene, stage.camera);
  }

  dispose(): void {
    this.dark?.dispose();
    for (const burrow of this.burrows) burrow.dispose();
    this.scenery.dispose();
    this.actors.dispose();
    this.aura.dispose();
    this.chase.dispose();
    this.foes.dispose();
    this.rival.dispose();
    this.iris.dispose();
    this.debris.dispose();
    this.blobs.dispose();
    freeGeometry(this.scene);
    this.stage.shadow.clear();
    this.stage.lamps.clear();
    const post = this.stage.post.settings;
    post.speed = post.flash = post.dof = 0;
    this.stage.camera.clearViewOffset();
    G.uFocus.value = 0;
    G.uEchoPower.value = 0;
  }
}
const flightAhead = new THREE.Vector3();

/** Frees everything that does not belong to the loaded models. */
export function freeGeometry(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry } = node as THREE.Mesh;
    if (geometry && !geometry.userData.shared) geometry.dispose();
  });
}
