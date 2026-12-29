import * as THREE from 'three';

import { Assets } from '../view/assets';
import { G } from '../view/globals';
import type { Post } from '../view/post';
import { Burt } from '../view/round/burt';
import { Cat } from '../view/round/cat';
import { type FoeBody, type FoeMode, Rig } from '../view/round/foes-kit';
import { Folk, type FolkMood } from '../view/round/folk';
import { lendHunters } from '../view/round/folk-hunters';
import { Machine } from '../view/round/machine';
import { Marten } from '../view/round/marten';
import { Nimrod } from '../view/round/nimrod';
import { Owl } from '../view/round/owl';
import { Pytlik } from '../view/round/pytlik';
import { MoonShadow } from '../view/surface';

/**
 * Development only: the hunters and the beasts of World 2.
 *   studio.html?show=foes                              everybody in every mode
 *   studio.html?show=foes&who=burt&mode=walk&yaw=60    one of them; at= seconds into the mode, speed=, look=, light=day, shade,
 *                                                      night, white (as on the concept sheets), dist=, ty=
 *   &frames=8&span=1                                   the same one at eight moments of a second, side by side
 *   studio.html?show=foes&together&who=nimrod,burt&mode=chase   side by side on the ground, dist= away and up= above it, as in the game
 *   studio.html?show=foes&who=machine&mode=chase&damage=2   his machine; drive=, arms=, suck=, hurt=
 *   studio.html?show=foes&who=nimrod&mood=letter&at=4   Nimrod, Pytlík or Buřt when he gets a letter: wait, greet, curious, happy, letter, sorry, sleep;
 *                                                      before= and warm=: his mood before that, and for how long
 *   studio.html?show=foes&rest=nimrod                  only the model, as it left Blender; hide=net,snare
 */

interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  post: Post;
  updates: ((dt: number) => void)[];
  q: URLSearchParams;
}

const MODES: readonly FoeMode[] = ['walk', 'look', 'notice', 'chase', 'aim', 'throw', 'search', 'dizzy', 'wait', 'fetch', 'sleep', 'pounce', 'caught'];

interface Role {
  make(assets: Assets, shells: number, q: URLSearchParams): FoeBody;
  /** Speeds of a walk and of a run, as in src/round/foes.ts. */
  walk: number;
  run: number;
  /** Space he takes: width of a cell and height of its middle. */
  wide: number;
  middle: number;
}

const ROLES: Readonly<Record<string, Role>> = {
  nimrod: { make: (a, s) => new Nimrod(a, s), walk: 3.2, run: 8.9, wide: 5.2, middle: 2.1 },
  pytlik: { make: (a, s) => new Pytlik(a, s), walk: 2.5, run: 7.4, wide: 4.8, middle: 1.75 },
  burt: { make: (a, s) => new Burt(a, s), walk: 3.8, run: 12.3, wide: 3.6, middle: 0.75 },
  marten: { make: (a, s) => new Marten(a, s), walk: 3.2, run: 12, wide: 4.6, middle: 0.9 },
  owl: { make: (a, s) => new Owl(a, s), walk: 0.8, run: 11, wide: 7.6, middle: 1.3 },
  machine: { make: driven, walk: 3, run: 6, wide: 9.5, middle: 2.9 },
  black: { make: (a, s) => new Cat(a, s, 'black'), walk: 3, run: 13, wide: 3.6, middle: 0.85 },
  ginger: { make: (a, s) => new Cat(a, s, 'ginger'), walk: 3, run: 13, wide: 3.6, middle: 0.85 },
};

/** The machine with Nimrod on it; `mode` is what he does. */
function driven(assets: Assets, shells: number, q: URLSearchParams): FoeBody {
  const machine = new Machine(assets, shells);
  const num = (name: string, fallback: number): number => Number(q.get(name) ?? fallback);
  return {
    root: machine.root,
    update: (dt, pose) => machine.update(dt, { drive: pose.speed, arms: num('arms', 1), suck: num('suck', 0), hurt: Math.max(0, num('hurt', 0) - pose.t * 2), damage: pose.t > 0 ? num('damage', 0) : Math.min(3, num('damage', 0)), driver: pose }),
    dispose: () => machine.dispose(),
  };
}

/** A model that does nothing. */
function still(assets: Assets, name: string, hide: readonly string[]): FoeBody {
  const eyes = { iris: '#3f2412', wide: 0.46, pupil: 0.3 };
  const coat = { shells: 16, length: 0.07, density: 90, lie: {} };
  const rig = new Rig(assets, assets.scene('hunters').getObjectByName(name) ? 'hunters' : 'beasts', name, { reach: 4, height: 4, eyes, coat });
  for (const bone of hide) rig.size(bone, 0);
  return { root: rig.root, update: () => undefined, dispose: () => rig.dispose() };
}

/** One of the hunters as somebody who gets a letter; `before` is his mood before that. */
function recipient(assets: Assets, shells: number, who: string, does: string, before: FolkMood): FoeBody {
  const folk = new Folk(assets, who as 'nimrod' | 'pytlik' | 'burt', shells);
  const mood = does === 'letter' ? 'happy' : (does as FolkMood);
  let waited = 0;
  let begun = false;
  return {
    root: folk.root,
    update: (dt, { t, gaze = HER }) => {
      // As in the game: the last right answer, and soon after it the letter.
      if (t > 0 && !begun && does === 'letter') folk.update(0, { mood, t: 0.5, gaze });
      begun ||= t > 0;
      folk.update(dt, begun ? { mood, t, gaze } : { mood: before, t: (waited += dt), gaze });
    },
    dispose: () => folk.dispose(),
  };
}
const HER = new THREE.Vector3(0, 1.4, 6);

const speedOf = (role: Role, mode: FoeMode): number => (mode === 'walk' ? role.walk : mode === 'chase' || mode === 'pounce' ? role.run : mode === 'fetch' ? role.walk * 1.5 : 0);

type Rgb = readonly [number, number, number];
interface Light {
  sun: Rgb;
  top: Rgb;
  bottom: Rgb;
  low: Rgb;
  high: Rgb;
  glow: Rgb;
  turn: number;
  up: number;
  back: readonly [string, string];
  floor: Rgb;
}

const LIGHTS: Readonly<Record<string, Light>> = {
  day: { sun: [1.95, 1.5, 0.96], top: [0.34, 0.44, 0.78], bottom: [0.26, 0.2, 0.16], low: [0.85, 0.7, 0.5], high: [0.24, 0.48, 0.92], glow: [0.55, 0.4, 0.2], turn: 58, up: 0.6, back: ['#9db4c9', '#6f86a8'], floor: [0.34, 0.26, 0.13] },
  shade: { sun: [0.12, 0.12, 0.16], top: [0.34, 0.42, 0.78], bottom: [0.2, 0.17, 0.19], low: [0.55, 0.58, 0.7], high: [0.24, 0.42, 0.8], glow: [0.1, 0.1, 0.1], turn: 58, up: 0.6, back: ['#7d93ae', '#54698f'], floor: [0.25, 0.21, 0.13] },
  night: { sun: [0.62, 0.74, 1.15], top: [0.16, 0.2, 0.5], bottom: [0.05, 0.04, 0.12], low: [0.05, 0.08, 0.24], high: [0.02, 0.03, 0.12], glow: [0.24, 0.32, 0.62], turn: 150, up: 0.6, back: ['#26357a', '#0c1236'], floor: [0.1, 0.12, 0.2] },
  white: { sun: [1.0, 0.96, 0.9], top: [0.62, 0.62, 0.64], bottom: [0.42, 0.4, 0.38], low: [0.6, 0.58, 0.56], high: [0.7, 0.7, 0.72], glow: [0.1, 0.1, 0.1], turn: -38, up: 0.9, back: ['#cfc8c0', '#b5aea6'], floor: [0.34, 0.32, 0.3] },
};

function shine(name: string): Light {
  const light = LIGHTS[name] ?? (LIGHTS.day as Light);
  const a = THREE.MathUtils.degToRad(light.turn);
  G.uMoonDir.value.set(Math.sin(a), light.up, Math.cos(a)).normalize();
  G.uMoonColor.value.setRGB(...light.sun);
  G.uAmbientTop.value.setRGB(...light.top);
  G.uAmbientBottom.value.setRGB(...light.bottom);
  G.uHazeLow.value.setRGB(...light.low);
  G.uHazeHigh.value.setRGB(...light.high);
  G.uHazeMoon.value.setRGB(...light.glow);
  G.uHaze.value.set(0, 0, 0, 0.1);
  G.uSparkPower.value = 0;
  return light;
}

function backdrop(colors: readonly [string, string]): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uIn: { value: new THREE.Color(colors[0]) }, uOut: { value: new THREE.Color(colors[1]) } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: 'varying vec2 vP; uniform vec3 uIn, uOut; void main() { gl_FragColor = vec4(mix(uIn, uOut, smoothstep(0.1, 1.5, length(vP))), 1.0); }',
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** Ground that takes shadows. Lines every unit run under whoever walks, so that one sees whether his feet slide. */
function ground(color: Rgb, lines: boolean): { mesh: THREE.Mesh; run: { value: number } } {
  const run = { value: 0 };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { ...(G as unknown as Record<string, THREE.IUniform>), uTone: { value: new THREE.Color(...color) }, uRun: run, uLines: { value: lines ? 1 : 0 } },
      vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0)); }',
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        uniform vec3 uTone, uMoonColor, uAmbientTop, uMoonDir; uniform float uRun, uLines, uShadowOn; uniform sampler2D uShadowMap; uniform mat4 uShadowMatrix;
        void main() {
          vec3 c = (uShadowMatrix * vec4(vW, 1.0)).xyz * 0.5 + 0.5;
          float lit = 0.0;
          for (int i = 0; i < 16; i++) { float r = sqrt((float(i) + 0.5) / 16.0) * 5.0 / 2048.0, a = float(i) * 2.4; lit += step(c.z - 0.0006, texture2D(uShadowMap, c.xy + vec2(cos(a), sin(a)) * r).r); }
          float shadow = uShadowOn > 0.5 ? lit / 16.0 : 1.0;
          float line = smoothstep(0.03, 0.015, abs(fract(vW.z + uRun) - 0.5)) * uLines;
          vec3 tone = uTone * (1.0 - 0.45 * line);
          gl_FragColor = vec4(tone * (uMoonColor * max(uMoonDir.y, 0.0) * 1.5 * shadow + uAmbientTop * 1.55), 1.0);
        }`,
    }),
  );
  return { mesh, run };
}

/** Everybody gets the same luck, so that the pictures of a strip belong together. */
function luck(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

interface Actor {
  body: FoeBody;
  mode: FoeMode;
  speed: number;
  random: () => number;
  /** Seconds before the mode begins, and when he stops moving. */
  until: number;
  time: number;
}

/** Shows them and returns how long they have to move before the picture is taken. */
export async function stageFoes({ scene, camera, renderer, post, updates, q }: Stage): Promise<number> {
  const num = (name: string, fallback: number): number => Number(q.get(name) ?? fallback);
  const assets = new Assets();
  const rest = q.get('rest');
  const hide = q.get('hide')?.split(',') ?? [];
  const roles: Record<string, Role> = rest ? { [rest]: { make: (a) => still(a, rest, hide), walk: 0, run: 0, wide: 4.4, middle: 2 } } : ROLES;
  const who = rest ? [rest] : (q.get('who')?.split(',') ?? Object.keys(ROLES)).filter((name) => name in ROLES);
  const moods = q.get('mood')?.split(',');
  const modes = rest ? (['look'] as FoeMode[]) : ((q.get('mode')?.split(',') ?? MODES) as FoeMode[]);
  await Promise.all([assets.group('hunters'), assets.group('beasts'), moods ? assets.group('folkwoods') : null]);
  lendHunters();
  const light = shine(q.get('light') ?? 'day');
  post.settings.rays = 0;
  post.settings.vignette = 0.12;
  post.settings.bloom = 0.5;
  scene.clear();
  scene.add(backdrop(light.back));

  const frames = num('frames', 1);
  const warm = num('warm', 1.2);
  const at = num('at', 1.2);
  const span = num('span', 1);
  const cells = who.flatMap((name) => (moods ?? modes).flatMap((mode) => Array.from({ length: frames }, (_, i) => ({ name, mode, at: at + (span * i) / frames }))));
  const together = q.has('together');
  const single = together || cells.length === frames;
  const actors: Actor[] = [];
  const yaw = THREE.MathUtils.degToRad(num('yaw', 35));
  const pitch = THREE.MathUtils.degToRad(num('pitch', 8));
  const role = roles[who[0] as string] as Role;
  const wide = Math.max(...who.map((name) => (roles[name] as Role).wide));
  const cell = num('cell', wide);
  const columns = single ? cells.length : num('columns', frames > 1 ? frames : Math.ceil(Math.sqrt((cells.length * innerWidth) / innerHeight)));
  const rows = Math.ceil(cells.length / columns);
  const tall = cell * (innerHeight / rows / (innerWidth / columns));

  cells.forEach(({ name, mode: does, at: moment }, i) => {
    const { make, middle } = roles[name] as Role;
    const mode = moods ? 'look' : (does as FoeMode);
    const random = luck(4711);
    Math.random = random;
    const shells = num('shells', 22);
    const body = moods ? recipient(assets, shells, name, does, (q.get('before') ?? 'curious') as FolkMood) : make(assets, shells, q);
    const holder = new THREE.Group();
    if (single) {
      // Side by side, seen from the camera.
      const aside = (i - (columns - 1) / 2) * cell;
      if (together) holder.position.x = aside;
      else holder.position.set(Math.cos(yaw) * aside, 0, -Math.sin(yaw) * aside);
    } else {
      holder.position.set(((i % columns) - (columns - 1) / 2) * cell, ((rows - 1) / 2 - Math.floor(i / columns)) * tall, 0);
      holder.rotation.set(pitch, -yaw, 0, 'XYZ');
      body.root.position.y = -num('ty', middle);
      label(`${name} ${does}${frames > 1 ? ` ${moment.toFixed(2)}` : ''}`, i % columns, Math.floor(i / columns), columns, rows);
    }
    holder.add(body.root);
    scene.add(holder);
    actors.push({ body, mode, speed: q.has('speed') ? num('speed', 0) : speedOf(roles[name] as Role, mode), random, until: warm + moment, time: 0 });
  });

  const floor = ground(light.floor, single);
  const shadow = new MoonShadow(2048, num('shadow', Math.max(5, frames * cell * 0.6)));
  if (single) {
    scene.add(floor.mesh);
    for (const { body } of actors) shadow.add(body.root);
    const middle = new THREE.Vector3(num('tx', 0), num('ty', role.middle), num('tz', 0));
    camera.fov = num('fov', frames > 1 ? 14 : 28);
    const dist = num('dist', (frames > 1 ? (frames * cell) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.aspect : role.wide * 1.9) * 1.04);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(middle);
    if (together) {
      camera.fov = num('fov', 40);
      camera.position.set(0, num('up', 5), num('dist', 18));
      for (const { body } of actors) body.root.rotation.y = yaw;
    }
    camera.lookAt(together ? middle.set(0, 1.6, 0) : middle);
  } else {
    camera.fov = 14;
    camera.position.set(0, 0, (tall * rows) / 2 / Math.tan(THREE.MathUtils.degToRad(7)));
    camera.lookAt(0, 0, 0);
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const live = q.has('live');
  const gaze = q.has('gx') ? new THREE.Vector3(num('gx', 0), num('gy', 1), num('gz', 6)) : undefined;
  updates.push((dt) => {
    for (const actor of actors) {
      if (!live && actor.time >= actor.until) continue;
      actor.time += dt;
      Math.random = actor.random;
      const t = actor.time - warm;
      const on = t >= 0;
      // Before the mode he does what usually comes before it.
      actor.body.update(dt, { mode: on ? actor.mode : actor.speed > 0 ? actor.mode : 'look', t: Math.max(0, t), speed: actor.speed, look: num('look', 0), gaze, carry: q.has('carry') || (actor.mode === 'fetch' && !q.has('empty')) });
    }
    floor.run.value += dt * (actors[0] as Actor).speed;
    if (single) shadow.render(renderer, scene, new THREE.Vector3(0, 1, 0));
  });
  (window as unknown as { foes: Actor[] }).foes = actors;
  return warm + at + (frames > 1 ? span : 0) + 0.02;
}

function label(text: string, column: number, row: number, columns: number, rows: number): void {
  const div = document.createElement('div');
  div.textContent = text;
  div.style.cssText = `position:absolute;color:#fff;font:12px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;left:${(column / columns) * 100 + 0.4}%;top:${(row / rows) * 100 + 0.4}%`;
  document.body.append(div);
}
