/**
 * Development only: shows models in the game's own light and shaders.
 *   studio.html?show=hero&bat=vlnka&yaw=20&pitch=5&dist=4&t=1.2&fur=lilac&wings=stars&hat=bow&phase=1
 *   studio.html?show=crew&yaw=180                     all bats side by side (hat=, neck=, fur= for all of them)
 *   studio.html?show=hats&bat=rezek&yaw=30            one bat with every hat, or show=necks, furs, wings
 *   studio.html?portrait=1&bat=luna                   head and shoulders before a night-blue ground
 *   studio.html?show=bodec&mode=attack&at=0.4&dist=16 a boss (splouch, kudla, komarula, kanka), 0.4 s into a mode:
 *                                                     wait, attack, aim, charge, guard, hurt, beaten
 *                                                     (hits=2, lives=4, breath: before a volley)
 *   studio.html?show=folk&who=razitko,jezek&mood=wait,greet&yaw=0,35&at=1.2&light=day
 *                                                     those who get letters in World 2: everybody in every mood from every
 *                                                     side, `at` seconds into the mood (light=night, dist= for one alone)
 *   studio.html?show=mail&only=mail_letter,mail_box_log&light=sun&yaw=20
 *                                                     all things of the post in World 2, or only some (light=golden,
 *                                                     sun, shade, dusk, night, snow; snowy: with the snow of the winter on them)
 *   studio.html?show=answers&mechanic=pick&aim=1&do=wrong&at=0.8&season=autumn&light=shade
 *                                                     a task at a stop, `t` seconds after its beginning, or `at` seconds after an
 *                                                     answer (do=right, wrong). skill=, tier=, seed=: another task of the
 *                                                     generators; long: the one with the longest words; gold, lang=en, bare: no
 *                                                     field where the card lies; season=town, winter
 *   studio.html?show=treats&run&t=3                  nuts, letters, stamps, cones: before her, or while she takes them
 *                                                     (throw=1: a cone after a second; s=: where she stands; season=, light=)
 *   studio.html?show=traps&row=covers&x=-8.4&s=16    traps, or row=switches, covers: she stands there, runs into it (run) or
 *                                                     throws a cone (throw=1)
 *   studio.html?show=foes&who=burt&mode=walk          the hunters and beasts of World 2, see foes-stage.ts
 *   studio.html?show=squirrel&who=zrzka&mode=run&speed=1&hat=beret&bag=basket&neck=bow&fur=honey&light=sun&yaw=30
 *                                                     the postwoman of World 2 or a colleague; `game=1`: as the camera of the
 *                                                     game sees her; light=sun, plain, shade, noon, dusk, moon. Poses: speed,
 *                                                     rise, steer, climbx, climby, land, toss, express, joy, hurt, hide, calm,
 *                                                     and gx, gy, gz: the place where she looks
 *   studio.html?show=squirrel-modes                   all her ways to move at once
 *   studio.html?show=squirrel-series&mode=run         eight moments, `step` seconds apart; course=jump, course=glide: from the
 *                                                     run through the air to the landing
 *   studio.html?show=squirrel-crew                    she and her colleagues; -hats, -bags, -necks, -furs: the wardrobe
 *   studio.html?show=krikla&state=fly,perch,task,point,alarm,joy,sorry&at=3&yaw=0,180&light=day
 *                                                     the jay beside somebody who runs or stands, seen from the front (0) or
 *                                                     from behind (180); `game=1` for one of them as the player sees her
 * Poses of the bats: speed, sx, sy, dash, turbo, joy, hurt, shout, calm. `live` keeps it moving.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { Flight } from '../game/flight';
import { DEFAULT_LOOK, FURS, type HeroLook, LOOK_ITEMS, WINGS } from '../game/looks';
import type { Foe, FoeId, HeroId } from '../game/types';
import { COLLEAGUE_LOOKS, POST_FURS, POST_LOOKS, type PostLook, type PostSlot } from '../round/looks';
import { Assets } from '../view/assets';
import { BUILDS } from '../view/bats';
import { Flash, Sparks } from '../view/effects';
import { Foes } from '../view/foes';
import { G, makeNoiseTexture } from '../view/globals';
import { ECHO_FUR, Hero, type HeroPose, IDLE_POSE } from '../view/hero';
import { Post } from '../view/post';
import { type ColleagueId, Squirrel, type SquirrelMode, type SquirrelPose, STANDING } from '../view/round/squirrel';
import { Sky } from '../view/sky';
import { FixedTasks } from './fixed-tasks';
import { stageFoes } from './foes-stage';
import { stageFolk, stageKrikla } from './folk-stage';
import { mailSheet, stageAnswers, stageTraps, stageTreats } from './mail-stage';

const q = new URLSearchParams(location.search);

/**
 * How each bat sits for its portrait. `rear`: the body is upright, by so many degrees; `lean`: tilted to
 * one side; the rest as in the address.
 */
const SITTINGS: Record<HeroId, Record<string, number>> = {
  usak: { yaw: 24, dist: 4.2, ty: 0.5, rear: 38, lean: -5, gx: -0.12, gy: 0.05 },
  vlnka: { yaw: 22, dist: 3.5, ty: 0.36, rear: 40, lean: 7, gx: -0.15, gy: 0.12 },
  vrapek: { yaw: 16, dist: 3.35, ty: 0.42, rear: 48, lean: -7, speed: 0, gx: -0.1, gy: 0.02, t: 1.9 },
  rezek: { yaw: -22, dist: 3.4, ty: 0.24, tx: 0.08, rear: 34, lean: -8, gx: 0.2, gy: 0.04, t: 1.4 },
  siska: { yaw: 24, dist: 3.1, ty: 0.28, rear: 42, lean: 6, gx: 0.1, gy: 0.3 },
  fousek: { yaw: 26, dist: 4.5, ty: 0.5, rear: 36, lean: -3, gx: -0.15, gy: -0.04, t: 1.7 },
  tlapka: { yaw: -20, dist: 3.2, ty: 0.36, rear: 26, lean: 5, gx: 0.12, gy: 0.06, speed: 1.3 },
  luna: { yaw: 24, dist: 4.25, ty: 0.52, rear: 38, lean: 5, gx: 0.05, gy: 0.2, t: 1.9 },
};
const portrait = q.has('portrait');
const sitting: Record<string, number> = portrait ? { fov: 30, tz: 0.42, pitch: 2, shells: 44, density: 56, moonyaw: 205, moonup: 0.5, ...SITTINGS[(q.get('bat') ?? 'usak') as HeroId] } : {};
const num = (name: string, fallback: number): number => Number(q.get(name) ?? sitting[name] ?? fallback);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(num('fov', 40), innerWidth / innerHeight, 0.05, 3000);
G.uNoise.value = makeNoiseTexture();
const post = new Post(renderer, 4);
post.resize(innerWidth, innerHeight);

if (portrait) scene.add(backdrop());
else {
  const sky = new Sky();
  sky.phase = num('phase', 1);
  scene.add(sky.mesh);
}

/** Night-blue ground of the portraits, lighter behind the head, with a few soft lights. */
function backdrop(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP;
        float spot(vec2 p, float r) { float d = length(vP - p) / r; return smoothstep(1.0, 0.82, d) * (0.55 + 0.45 * smoothstep(0.6, 1.0, d)); }
        void main() {
          vec3 c = mix(vec3(0.05, 0.085, 0.3), vec3(0.012, 0.018, 0.085), smoothstep(0.1, 1.35, length(vP - vec2(0.12, 0.18))));
          c += vec3(0.1, 0.14, 0.34) * exp(-dot(vP - vec2(0.5, 0.62), vP - vec2(0.5, 0.62)) * 2.6);
          c += vec3(0.2, 0.26, 0.5) * (spot(vec2(-0.78, 0.66), 0.09) * 0.32 + spot(vec2(-0.58, 0.86), 0.055) * 0.42 + spot(vec2(0.86, 0.12), 0.075) * 0.26 + spot(vec2(-0.9, -0.1), 0.05) * 0.24 + spot(vec2(0.72, 0.9), 0.045) * 0.4);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

const yaw = THREE.MathUtils.degToRad(num('yaw', 25));
const pitch = THREE.MathUtils.degToRad(num('pitch', 8));
const target = new THREE.Vector3(num('tx', 0), num('ty', 0.1), num('tz', 0));
const moonYaw = THREE.MathUtils.degToRad(num('moonyaw', 160));
G.uMoonDir.value.set(Math.sin(moonYaw), num('moonup', 0.35), Math.cos(moonYaw)).normalize();

const show = q.get('show') ?? 'hero';
const updates: ((dt: number) => void)[] = [];

const bat = (q.get('bat') ?? 'usak') as HeroId;
/** The look asked for in the address; otherwise every bat as nature made it. */
const lookOf = (id: HeroId, more: Partial<HeroLook> = {}): HeroLook => ({
  ...DEFAULT_LOOK,
  fur: q.get('fur') ?? (id === 'usak' ? DEFAULT_LOOK.fur : id),
  wings: q.get('wings') ?? (id === 'usak' ? DEFAULT_LOOK.wings : id),
  hat: q.get('hat'),
  neck: q.get('neck'),
  ...more,
});
const pose: HeroPose = {
  ...IDLE_POSE,
  speed: num('speed', 1),
  steerX: num('sx', 0),
  steerY: num('sy', 0),
  dash: num('dash', 0),
  turbo: num('turbo', 0),
  joy: num('joy', 0),
  hurt: num('hurt', 0),
  shout: num('shout', 0),
  calm: num('calm', 0),
};
if (portrait || q.has('gx') || q.has('gy')) pose.gaze = new THREE.Vector3(num('gx', 0), num('gy', 0), 1);
const rear = THREE.MathUtils.degToRad(num('rear', 0));
pose.nod = rear * num('nod', 0.95);
pose.turn = THREE.MathUtils.degToRad(num('turn', 0));

/** Several bats in rows, all seen from the same side. */
function sheet(heroes: readonly (readonly [name: string, hero: Hero])[]): void {
  const columns = num('columns', Math.ceil(Math.sqrt((heroes.length * innerWidth) / innerHeight / num('stretch', 1.25))));
  const rows = Math.ceil(heroes.length / columns);
  const wide = num('cell', 3.6);
  const tall = wide * ((innerHeight / rows) / (innerWidth / columns));
  camera.fov = 14;
  camera.updateProjectionMatrix();
  camera.position.set(0, 0, (tall * rows) / 2 / Math.tan(THREE.MathUtils.degToRad(7)));
  camera.lookAt(0, 0, 0);
  // The camera is far away here; that must not wash out the colours.
  G.uHaze.value.set(0, 0, 0, 0.1);
  heroes.forEach(([name, hero], i) => {
    const holder = new THREE.Group();
    holder.position.set(((i % columns) - (columns - 1) / 2) * wide, ((rows - 1) / 2 - Math.floor(i / columns)) * tall + num('ty', 0), 0);
    holder.rotation.set(pitch, -yaw, 0);
    holder.add(hero.root);
    scene.add(holder);
    updates.push((dt) => hero.update(dt, pose));
    const text = document.createElement('div');
    text.textContent = name;
    text.style.cssText = `position:absolute;color:#fff;font:14px sans-serif;left:${((i % columns) / columns) * 100 + 0.6}%;top:${(Math.floor(i / columns) / rows) * 100 + 0.8}%`;
    document.body.append(text);
  });
}

/** A boss in front of nobody, seen from any side. He looks at the player, who is where he always is. */
async function boss(who: FoeId): Promise<void> {
  const assets = new Assets();
  await Promise.all([assets.group('bugs'), assets.group('props'), ...(who === 'komarula' ? [] : [assets.group(who === 'kanka' ? 'kanka' : 'bosses')])]);
  const mode = (q.get('mode') ?? 'wait') as Foe['mode'];
  const attacks = q.has('breath') ? [{ at: 105, kind: 'aim' as const }] : [];
  const flight = new Flight(
    { id: 'storm', chapter: 'storm', name: { cs: '', en: '' }, motto: { cs: '', en: '' }, music: '', ambience: '', skills: [], par: 1, swift: 1, sections: [{ zone: '', length: 400, foe: { who, attacks } }] },
    new FixedTasks(),
    'studio',
  );
  flight.s = 100;
  // The opening shot is long over.
  flight.time = 60;
  const foe: Foe = { who, ahead: mode === 'charge' ? num('ahead', 12) : 34, x: 0, y: 0, hits: num('hits', 0), lives: num('lives', 3), mode: 'wait', t: 0 };
  flight.duel.foe = foe;
  const sparks = new Sparks(1500);
  const flash = new Flash();
  const foes = new Foes(assets, sparks, flash);
  scene.add(foes.group, sparks.mesh, flash.mesh);
  const player = new THREE.Object3D() as unknown as THREE.Camera;
  const warm = num('t', 2);
  const place = new THREE.Vector3();
  let time = 0;
  updates.push((dt) => {
    time += dt;
    if (time < warm) foe.t = time;
    else {
      if (foe.mode !== mode) {
        foe.mode = mode;
        if (mode === 'aim' || mode === 'charge') foes.handle({ type: 'foe', who, phase: 'charge' }, flight);
        if (mode === 'hurt') foes.handle({ type: 'foe', who, phase: q.has('parried') ? 'parried' : 'hit' }, flight);
        if (mode === 'beaten') foes.handle({ type: 'foe', who, phase: 'down' }, flight);
      }
      foe.t = time - warm;
    }
    const f = flight.path.frame(flight.s);
    G.uHeroPos.value.set(f.px, f.py, f.pz);
    player.position.set(f.px - f.tx * 6.6, f.py + 1.75, f.pz - f.tz * 6.6);
    foes.update(dt, flight, player, q.has('aside'));
    flash.update(dt);
    if (!foes.body) return;
    place.copy(foes.body.position).add(target);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(num('dist', 17)).add(place);
    camera.lookAt(place);
    G.uHaze.value.set(0, 0, 0, 0.1);
  });
  duration = warm + num('at', 0.5);
}
// ------------------------------------------------------------------ the postwoman of World 2

type Light = readonly [key: readonly number[], top: readonly number[], bottom: readonly number[], low: readonly number[], high: readonly number[], yaw: number, height: number];
const LIGHTS: Record<string, Light> = {
  // The golden morning of the forest, and an even light to compare her with the drawings.
  sun: [[1.5, 1.02, 0.485], [0.371, 0.539, 0.855], [0.361, 0.202, 0.091], [0.79, 0.51, 0.28], [0.29, 0.5, 0.78], 70, 0.5],
  plain: [[1.12, 1.08, 1.03], [0.52, 0.5, 0.49], [0.34, 0.31, 0.29], [0.6, 0.57, 0.55], [0.5, 0.48, 0.47], -28, 1.1],
  shade: [[0.35, 0.36, 0.5], [0.4, 0.48, 0.85], [0.2, 0.16, 0.16], [0.6, 0.62, 0.75], [0.35, 0.5, 0.9], 200, 0.9],
  noon: [[1.55, 1.5, 1.42], [0.5, 0.62, 0.95], [0.5, 0.55, 0.66], [0.8, 0.88, 1.0], [0.3, 0.55, 0.95], 35, 1.4],
  dusk: [[1.5, 0.72, 0.42], [0.3, 0.26, 0.62], [0.16, 0.1, 0.2], [1.0, 0.45, 0.3], [0.2, 0.2, 0.55], 165, 0.22],
  moon: [[0.62, 0.74, 1.15], [0.16, 0.2, 0.5], [0.05, 0.04, 0.12], [0.05, 0.08, 0.24], [0.02, 0.03, 0.12], 160, 0.35],
};

function lighten(name: string): void {
  const [key, top, bottom, low, high, yaw, height] = LIGHTS[name] ?? (LIGHTS.sun as Light);
  G.uMoonColor.value.setRGB(key[0] as number, key[1] as number, key[2] as number);
  G.uAmbientTop.value.setRGB(top[0] as number, top[1] as number, top[2] as number);
  G.uAmbientBottom.value.setRGB(bottom[0] as number, bottom[1] as number, bottom[2] as number);
  G.uHazeLow.value.setRGB(low[0] as number, low[1] as number, low[2] as number);
  G.uHazeHigh.value.setRGB(high[0] as number, high[1] as number, high[2] as number);
  G.uHaze.value.set(0, 0, 0, 0.1);
  const a = THREE.MathUtils.degToRad(num('sunyaw', yaw));
  G.uMoonDir.value.set(Math.sin(a), num('sunup', height), Math.cos(a)).normalize();
}

/** Plain ground with a soft shadow, and lines that run past below her at her speed. */
class Ground {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(night: boolean, upright = false) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.ShaderMaterial({
        uniforms: { uRun: { value: 0 }, uTone: { value: new THREE.Color(night ? '#1a2350' : '#a9a29a') }, uShade: { value: 1 }, uMark: { value: upright ? 0.6 : 1 } },
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform float uRun, uShade, uMark; uniform vec3 uTone;
          void main() {
            float line = smoothstep(0.02, 0.0, abs(fract(vP.y - uRun) - 0.5) - 0.012) + 0.4 * smoothstep(0.02, 0.0, abs(fract(vP.x + 0.5) - 0.5) - 0.006);
            float shadow = exp(-dot(vP * vec2(2.2, 1.5), vP * vec2(2.2, 1.5))) * 0.5 * uShade;
            gl_FragColor = vec4(uTone * (1.0 - 0.14 * line * uMark) * (1.0 - shadow), 1.0);
          }`,
      }),
    );
    if (upright) this.mesh.position.z = 0.35;
    else this.mesh.rotation.x = -Math.PI / 2;
    if (upright) this.mesh.rotation.y = Math.PI;
  }

  run(way: number): void {
    (this.mesh.material.uniforms.uRun as THREE.IUniform<number>).value -= way;
  }
}

function plainBackdrop(night: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; void main() { gl_FragColor = vec4(mix(${night ? 'vec3(0.02, 0.03, 0.12), vec3(0.07, 0.1, 0.32)' : 'vec3(0.36, 0.33, 0.31), vec3(0.62, 0.58, 0.54)'}, smoothstep(1.6, 0.0, length(vP))), 1.0); }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** The same chance every time, so that two pictures can be compared. */
function repeatable(seed: number): void {
  let state = seed * 7919 + 17;
  Math.random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** What the engine would tell her during a whole jump that begins after 0.4 s, and how high she is then. */
function course(name: string, t: number, pose: SquirrelPose): number {
  const [jump, rise, drop, sink] = [15.6, 36, 54, 4.1];
  const up = jump / rise;
  const top = (jump * jump) / (2 * rise);
  const s = t - 0.4;
  const air = s - up;
  const glides = name === 'glide';
  // The last moments of a glide she slows down.
  const down = glides ? top / sink : Math.sqrt((2 * top) / drop);
  pose.mode = s < 0 || air > down ? 'run' : air > 0 && glides ? 'glide' : 'air';
  pose.speed = 1;
  pose.rise = pose.mode === 'run' ? 0 : (air < 0 ? jump - rise * s : glides ? -sink * (air > down - 0.16 ? 0.15 : 1) : -drop * air) / jump;
  pose.land = air > down ? Math.max(0, 1 - (air - down) * 3.5) : 0;
  if (pose.mode === 'run') return 0;
  return air < 0 ? jump * s - (rise * s * s) / 2 : glides ? top - sink * air : top - (drop * air * air) / 2;
}

/** Everything of `?show=squirrel`. Returns after how many seconds the picture is taken. */
function squirrels(model: THREE.Object3D): number {
  repeatable(num('seed', 1));
  const light = q.get('light') ?? 'sun';
  const night = light === 'moon' || light === 'dusk';
  lighten(light);
  scene.add(plainBackdrop(night));
  const who = (q.get('who') ?? 'vlocka') as ColleagueId;
  const wornBy = (id: ColleagueId, more: Partial<PostLook> = {}): PostLook => {
    const look = { ...COLLEAGUE_LOOKS[id] };
    for (const slot of ['fur', 'hat', 'bag', 'neck'] as const) {
      const asked = q.get(slot);
      if (asked !== null) Object.assign(look, { [slot]: asked === '' ? null : asked });
    }
    return { ...look, ...more };
  };
  const poseOf = (mode: SquirrelMode, more: Partial<SquirrelPose> = {}): SquirrelPose => ({
    ...STANDING,
    mode,
    speed: num('speed', mode === 'run' || mode === 'glide' || mode === 'air' ? 1 : 0),
    rise: num('rise', mode === 'glide' ? -0.26 : 0),
    steer: num('steer', 0),
    climbX: num('climbx', 0),
    climbY: num('climby', mode === 'climb' ? 1 : 0),
    land: num('land', 0),
    toss: num('toss', 0),
    express: num('express', 0),
    joy: num('joy', 0),
    hurt: num('hurt', 0),
    hide: num('hide', 0),
    calm: num('calm', 0),
    ...(q.has('gx') || q.has('gy') ? { gaze: new THREE.Vector3(num('gx', 0), num('gy', 0.9), num('gz', 3)) } : {}),
    ...more,
  });
  const dressed = (id: ColleagueId, look: PostLook): Squirrel => new Squirrel(model, { who: id, look, shells: num('shells', 30), density: num('density', 230) });
  const mode = (q.get('mode') ?? 'stand') as SquirrelMode;
  const time = num('t', 1.2);

  const group = (squirrel: Squirrel, pose: SquirrelPose, delay = 0): THREE.Group => {
    const holder = new THREE.Group();
    const climbs = pose.mode === 'climb';
    const ground = new Ground(night, climbs);
    const flies = pose.mode === 'air' || pose.mode === 'glide';
    squirrel.root.position.y = climbs ? 0 : flies ? num('high', 0.5) : 0;
    if (!q.has('bare')) holder.add(ground.mesh);
    holder.add(squirrel.root);
    let wait = delay;
    updates.push((dt) => {
      // Those who are shown a moment earlier stop a moment earlier.
      if ((wait += dt) > time) return;
      if (q.has('course')) squirrel.root.position.y = 0.3 * course(q.get('course') as string, wait - delay, pose);
      squirrel.viewer.copy(camera.position);
      squirrel.update(dt, pose);
      if (climbs) ground.run(pose.climbY * dt * 7.6);
      else ground.run(pose.speed * dt * 11.5);
    });
    return holder;
  };

  const grid = (cells: readonly (readonly [name: string, squirrel: Squirrel, pose: SquirrelPose, delay?: number])[]): void => {
    const columns = num('columns', Math.ceil(Math.sqrt((cells.length * innerWidth) / innerHeight / num('stretch', 1))));
    const rows = Math.ceil(cells.length / columns);
    const wide = num('cell', 2.2);
    const tall = wide * (innerHeight / rows / (innerWidth / columns));
    camera.fov = 12;
    camera.updateProjectionMatrix();
    camera.position.set(0, 0, (tall * rows) / 2 / Math.tan(THREE.MathUtils.degToRad(6)));
    camera.lookAt(0, 0, 0);
    cells.forEach(([name, squirrel, pose, delay], i) => {
      const cell = group(squirrel, pose, delay);
      const turn = new THREE.Group();
      turn.rotation.set(pitch, -yaw, 0);
      turn.position.set(((i % columns) - (columns - 1) / 2) * wide, ((rows - 1) / 2 - Math.floor(i / columns)) * tall, 0);
      cell.position.y = num('ty', -0.7);
      for (const child of cell.children) if (child instanceof THREE.Mesh) child.visible = false;
      turn.add(cell);
      scene.add(turn);
      const text = document.createElement('div');
      text.textContent = name;
      text.style.cssText = `position:absolute;color:#222;font:13px sans-serif;left:${((i % columns) / columns) * 100 + 0.6}%;top:${(Math.floor(i / columns) / rows) * 100 + 0.8}%`;
      document.body.append(text);
    });
  };

  const wardrobe = (slot: PostSlot): (string | null)[] => [...(slot === 'fur' ? [] : [null]), ...POST_LOOKS.filter((item) => item.slot === slot).map((item) => item.id)];
  if (show === 'squirrel-modes') {
    const modes: [string, SquirrelMode, Partial<SquirrelPose>][] = [
      ['stand', 'stand', { speed: 0 }], ['walk', 'run', { speed: 0.2 }], ['run', 'run', { speed: 1 }], ['run, steer', 'run', { speed: 1, steer: 1 }], ['express', 'run', { speed: 1.65, express: 1 }],
      ['jump', 'air', { rise: 0.8 }], ['top', 'air', { rise: 0 }], ['fall', 'air', { rise: -1.2 }], ['land', 'stand', { land: 1 }], ['glide', 'glide', { rise: -0.26 }],
      ['glide, steer', 'glide', { rise: -0.26, steer: 1 }], ['climb', 'climb', { climbY: 1 }], ['climb, aside', 'climb', { climbY: 0, climbX: 1 }], ['hang', 'climb', { climbY: 0 }], ['ride', 'ride', { speed: 1, steer: 0.6 }],
      ['caught', 'caught', {}], ['throw', 'stand', { toss: 0.7 }], ['joy', 'stand', { joy: 1 }], ['dizzy', 'stand', { hurt: 1 }], ['hide', 'stand', { hide: 1 }],
    ];
    grid(modes.map(([name, way, more]) => [name, dressed(who, wornBy(who)), poseOf(way, more)]));
  } else if (show === 'squirrel-series') {
    const step = num('step', 0.04);
    const count = num('count', 8);
    grid(Array.from({ length: count }, (_, i) => [String(i), dressed(who, wornBy(who)), poseOf(mode), (count - 1 - i) * step]));
  } else if (show === 'squirrel-crew') {
    grid((Object.keys(COLLEAGUE_LOOKS) as ColleagueId[]).map((id) => [id, dressed(id, wornBy(id)), poseOf(mode)]));
  } else if (show === 'squirrel-furs') {
    grid(Object.keys(POST_FURS).map((id) => [id, dressed(who, wornBy(who, { fur: id })), poseOf(mode)]));
  } else if (show !== 'squirrel') {
    const slot = show.slice('squirrel-'.length, -1) as PostSlot;
    grid(wardrobe(slot).map((id) => [id ?? '', dressed(who, wornBy(who, { [slot]: id })), poseOf(mode)]));
  } else {
    const squirrel = dressed(who, wornBy(who));
    const moment = poseOf(mode);
    scene.add(group(squirrel, moment));
    const middle = new THREE.Vector3(num('tx', 0), num('ty', mode === 'glide' || mode === 'air' ? 0.9 : 0.68), num('tz', 0));
    if (q.has('game')) {
      camera.fov = 60;
      camera.updateProjectionMatrix();
      camera.position.set(0, num('high', 0) + 4.2, -8);
      camera.lookAt(0, num('high', 0) + 0.9, 1.5);
    } else {
      camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(num('dist', 3)).add(middle);
      camera.lookAt(middle);
    }
    // For measuring: tools can ask where her paws are, and draw her themselves.
    Object.assign(window, { squirrel, pose: moment, scene, camera, THREE });
  }
  return time;
}

let duration = num('t', 1.2);

const gltf = await new GLTFLoader().loadAsync(q.get('model') ?? (show.startsWith('squirrel') ? '/models/squirrel.glb' : '/models/hero.glb'));
gltf.scene.traverse((node) => {
  if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).userData.shared = true;
});
const shells = num('shells', 26);
const density = num('density', 64);
const make = (id: HeroId, look: HeroLook): Hero => new Hero(gltf.scene, { bat: id, look, shells, density });
const items = (slot: 'hat' | 'neck'): (string | null)[] => [null, ...LOOK_ITEMS.filter((i) => i.slot === slot).map((i) => i.id)];

if (show === 'folk') duration = await stageFolk({ scene, camera, post, updates, q });
else if (show === 'krikla') duration = await stageKrikla({ scene, camera, post, updates, q });
else if (show.startsWith('squirrel')) duration = squirrels(gltf.scene);
else if (['bodec', 'splouch', 'kudla', 'komarula', 'kanka'].includes(show)) await boss(show as FoeId);
else if (show === 'mail') await mailSheet({ scene, camera, renderer, post, updates, q });
else if (show === 'answers') duration = await stageAnswers({ scene, camera, renderer, post, updates, q });
else if (show === 'treats') duration = await stageTreats({ scene, camera, renderer, post, updates, q });
else if (show === 'traps') duration = await stageTraps({ scene, camera, renderer, post, updates, q });
else if (show === 'foes') duration = await stageFoes({ scene, camera, renderer, post, updates, q });
else if (show === 'crew') sheet((Object.keys(BUILDS) as HeroId[]).map((id) => [id, make(id, lookOf(id))]));
else if (show === 'hats') sheet(items('hat').map((id) => [id ?? '', make(bat, lookOf(bat, { hat: id }))]));
else if (show === 'necks') sheet(items('neck').map((id) => [id ?? '', make(bat, lookOf(bat, { neck: id }))]));
else if (show === 'furs') sheet(Object.keys(FURS).map((id) => [id, make(bat, lookOf(bat, { fur: id }))]));
else if (show === 'wings') sheet(Object.keys(WINGS).map((id) => [id, make(bat, lookOf(bat, { wings: id }))]));
else {
  const hero = new Hero(gltf.scene, { bat, look: lookOf(bat), shells, density, ...(q.has('echo') ? { fur: ECHO_FUR, glasses: true } : {}) });
  hero.root.rotation.set(-rear, 0, THREE.MathUtils.degToRad(num('lean', 0)));
  scene.add(hero.root);
  updates.push((dt) => hero.update(dt, pose));
  // Model front is +Z: yaw 0 looks at the face.
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(num('dist', 4)).add(target);
  camera.lookAt(target);
}

const update = (dt: number): void => {
  for (const work of updates) work(dt);
  if (show === 'hero') G.uSparkPos.value.set(num('sparkx', 0.9), num('sparky', 0.9), num('sparkz', 1.1));
  else G.uSparkPos.value.set(0, 0, 40);
  G.uSparkPower.value = num('spark', 1);
  G.uHeroPos.value.set(0, 0, 0);
};

const step = 1 / 60;
for (let t = 0; t < duration; t += step) {
  G.uTime.value += step;
  update(step);
}
post.render(scene, camera);
if (q.has('live')) {
  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    G.uTime.value += dt;
    update(dt);
    post.render(scene, camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
(window as unknown as { __ready: boolean }).__ready = true;
