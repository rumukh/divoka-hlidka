import * as THREE from 'three';

import type { FolkId } from '../round/types';
import { Assets } from '../view/assets';
import { gearMaterial } from '../view/gear';
import { G } from '../view/globals';
import type { Post } from '../view/post';
import { Folk, folkGroup, type FolkMood } from '../view/round/folk';
import { Krikla } from '../view/round/krikla';
import { GOLDEN, type RoundMood } from '../view/round/scenery';
import { blendMood } from '../view/scenery';

/**
 * Development only: the folk of World 2 side by side, in the light of the day or of the night. See studio.ts. For portraits:
 * `tall` = height of the cut-out, `lift` = how far it is above the ground, or `close` = only the heads, all of one size.
 */

interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  post: Post;
  updates: ((dt: number) => void)[];
  q: URLSearchParams;
}

interface Light extends RoundMood {
  back: [string, string];
  floor: string;
}

/**
 * The light of the rounds. `day`: the sun shines from the side onto those who wait. In `golden`, the light of the first
 * mornings, it stands behind them, and they are in their own shade. At night a lamp stands at the door.
 */
const LIGHTS: Record<'day' | 'golden' | 'snow' | 'night', Light> = {
  day: { ...GOLDEN, sun: [118, 36], back: ['#b9c6cf', '#7f94a8'], floor: '#8d7f62' },
  golden: { ...GOLDEN, back: ['#e6cda6', '#8fb0cc'], floor: '#8d7f62' },
  snow: { ...GOLDEN, ambientTop: '#a4c8ff', ambientBottom: '#8a9cc8', moon: '#ffeccc', moonPower: 1.35, hazeLow: '#cfe2fb', hazeHigh: '#7fb4f0', hazeMoon: '#e8d8b8', exposure: 0.84, sun: [128, 34], back: ['#b4cfec', '#6f9fd8'], floor: '#b8cbe6' },
  night: { ...GOLDEN, ambientTop: '#33479a', ambientBottom: '#141537', moon: '#a9c2ff', moonPower: 1.15, hazeLow: '#1f3278', hazeHigh: '#0c1440', hazeMoon: '#4a64b0', exposure: 1.08, sun: [30, 40], back: ['#26357a', '#0c1236'], floor: '#3a4270' },
};

function shine(name: keyof typeof LIGHTS, turn: number | null, post: Post): Light {
  const light = LIGHTS[name];
  blendMood(light, 1, post);
  Object.assign(post.settings, light.grade);
  const [right, up] = [turn ?? light.sun[0], light.sun[1]].map(THREE.MathUtils.degToRad) as [number, number];
  G.uMoonDir.value.set(Math.sin(right) * Math.cos(up), Math.sin(up), -Math.cos(right) * Math.cos(up)).normalize();
  G.uHaze.value.set(0, 0, 0, 0.1);
  if (name === 'night') {
    (G.uLampPos.value[0] as THREE.Vector4).set(3.2, 3.4, 3.4, 14);
    (G.uLampColor.value[0] as THREE.Color).setRGB(1.5, 0.85, 0.36);
  }
  return light;
}

function backdrop(colors: [string, string]): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uIn: { value: new THREE.Color(colors[0]) }, uOut: { value: new THREE.Color(colors[1]) } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: 'varying vec2 vP; uniform vec3 uIn, uOut; void main() { gl_FragColor = vec4(mix(uIn, uOut, smoothstep(0.1, 1.5, length(vP - vec2(0.0, 0.15)))), 1.0); }',
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** Ground with a soft shade under whoever stands on it. */
function floor(color: string, wide: number): THREE.Mesh {
  const geometry = new THREE.RingGeometry(0.001, 1, 48, 12);
  const place = geometry.getAttribute('position');
  const paint = new Float32Array(place.count * 3);
  const tone = new THREE.Color(color);
  for (let i = 0; i < place.count; i++) {
    const r = Math.hypot(place.getX(i), place.getY(i));
    const k = 0.42 + 0.58 * THREE.MathUtils.smoothstep(r, 0.18, 0.62);
    paint.set([tone.r * k, tone.g * k, tone.b * k], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  const mesh = new THREE.Mesh(geometry, gearMaterial('plaster'));
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.setScalar(wide);
  mesh.position.y = -0.004;
  return mesh;
}

/** Reads the address, and puts light and background in place. */
function prepare({ scene, post, q }: Stage): { list: (name: string, fallback: string) => string[]; num: (name: string, fallback: number) => number; light: Light } {
  const num = (name: string, fallback: number): number => Number(q.get(name) ?? fallback);
  scene.clear();
  const light = shine((q.get('light') ?? 'day') as keyof typeof LIGHTS, q.has('sun') ? num('sun', 0) : null, post);
  scene.add(backdrop(light.back));
  post.settings.vignette = 0.12;
  post.settings.rays = 0;
  return { list: (name, fallback) => (q.get(name) ?? fallback).split(','), num, light };
}

function label(text: string, i: number, columns: number, rows: number): void {
  const node = document.createElement('div');
  node.textContent = text;
  node.style.cssText = `position:absolute;color:#222;font:12px sans-serif;left:${((i % columns) / columns) * 100 + 0.4}%;top:${(Math.floor(i / columns) / rows) * 100 + 0.4}%`;
  document.body.append(node);
}

/** Shows them and returns how long they have to move before the picture is taken. */
export async function stageFolk(stage: Stage): Promise<number> {
  const { scene, camera, updates, q } = stage;
  const { list, num, light } = prepare(stage);

  const who = list('who', 'razitko') as FolkId[];
  const assets = new Assets();
  await Promise.all([...new Set(who.map(folkGroup))].map((group) => (group ? assets.group(group) : null)));
  const times = list('at', '1.5').map(Number);
  // `happy:3.4` is a mood with a time of its own, `glad` is joy without the letter.
  const moments = list('mood', 'wait').flatMap((entry) => {
    const [mood, own] = entry.split(':');
    return (own ? [Number(own)] : times).map((at) => ({ mood: (mood === 'glad' ? 'happy' : mood) as FolkMood, given: mood !== 'glad', at }));
  });
  const cells = who.flatMap((id) => moments.flatMap(({ mood, given, at }) => list('yaw', '25').map((yaw) => ({ id, mood, given, at, yaw: THREE.MathUtils.degToRad(Number(yaw)) }))));
  const longest = Math.max(...moments.map(({ at }) => at));

  const alone = cells.length === 1;
  const pitch = THREE.MathUtils.degToRad(num('pitch', alone ? 4 : 5));
  const eye = new THREE.Vector3();
  const folk = cells.map((cell) => ({ ...cell, body: new Folk(assets, cell.id, num('shells', 24)), holder: new THREE.Group(), gaze: new THREE.Vector3(), age: 0 }));
  const tallest = num('tall', Math.max(...folk.map(({ body }) => body.tall)) * 1.28);
  const columns = num('columns', Math.ceil(Math.sqrt((cells.length * innerWidth) / innerHeight / num('stretch', 0.95))));
  const rows = Math.ceil(cells.length / columns);
  const wide = tallest * (innerWidth / columns / (innerHeight / rows));
  const close = q.has('close');
  folk.forEach(({ id, mood, at, yaw, body, holder }, i) => {
    holder.add(body.root);
    const middle = ((rows - 1) / 2 - Math.floor(i / columns)) * tallest;
    // Portraits: all heads are equally large and in the middle of their fields.
    const face = 0.35 * body.tall + 0.5;
    if (close) holder.scale.setScalar(tallest / face);
    else holder.add(floor(light.floor, Math.min(1.2, tallest * 0.42)));
    const low = close ? (body.tall - 0.34 * face) * (tallest / face) : tallest * 0.44 + num('lift', 0);
    if (!alone) holder.position.set(((i % columns) - (columns - 1) / 2) * wide, middle - low, 0);
    holder.rotation.set(alone ? 0 : pitch, -yaw, 0);
    scene.add(holder);
    label(`${id} ${mood} ${at}`, i, columns, rows);
  });
  if (alone) {
    const middle = new THREE.Vector3(num('tx', 0), num('ty', tallest * 0.42), 0);
    camera.position.set(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(num('dist', tallest * 1.75)).add(middle);
    camera.lookAt(middle);
  } else {
    camera.fov = 12;
    camera.updateProjectionMatrix();
    camera.position.set(0, 0, (tallest * rows) / 2 / Math.tan(THREE.MathUtils.degToRad(6)));
    camera.lookAt(0, 0, 0);
  }
  updates.push((dt) => {
    for (const cell of folk) {
      cell.age += dt;
      const start = longest + 0.7 - cell.at;
      const waits = cell.age < start;
      cell.holder.updateMatrixWorld(true);
      cell.gaze.copy(q.has('ahead') ? eye.set(num('gx', 0.6), num('gy', 1), 5) : cell.holder.worldToLocal(eye.copy(camera.position)));
      cell.body.update(dt, { mood: waits ? 'wait' : cell.mood, t: waits ? cell.age : cell.age - start, given: cell.given, gaze: cell.gaze });
    }
  });
  return longest + 0.7;
}

/** Křikla with a stand-in for the heroine, who runs along or stands still. */
export async function stageKrikla(stage: Stage): Promise<number> {
  const { scene, camera, updates, q } = stage;
  const { list, num, light } = prepare(stage);
  const assets = new Assets();
  await assets.group('folkwoods');
  const times = list('at', '3').map(Number);
  const longest = Math.max(...times);
  const cells = list('state', 'fly').flatMap((state) => list('yaw', '0').flatMap((yaw) => times.map((at) => ({ state, at, yaw: THREE.MathUtils.degToRad(Number(yaw)) }))));
  const columns = num('columns', Math.min(cells.length, 6));
  const rows = Math.ceil(cells.length / columns);
  const tall = num('tall', 4.6);
  const wide = tall * (innerWidth / columns / (innerHeight / rows));
  const game = q.has('game');
  if (!game) {
    camera.fov = 12;
    camera.updateProjectionMatrix();
    camera.position.set(0, 0, (tall * rows) / 2 / Math.tan(THREE.MathUtils.degToRad(6)));
    camera.lookAt(0, 0, 0);
  }
  const lens = (): THREE.PerspectiveCamera => new THREE.PerspectiveCamera(50, game ? innerWidth / innerHeight : 1.6, 0.1, 100);
  const birds = cells.map((cell, i) => {
    const holder = new THREE.Group();
    holder.position.set(((i % columns) - (columns - 1) / 2) * wide, ((rows - 1) / 2 - Math.floor(i / columns)) * tall - tall * num('drop', 0.42), 0);
    if (game) holder.position.set(0, 0, 0);
    // She lives in a world of her own that is turned towards the camera.
    holder.rotation.y = Math.PI - cell.yaw;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.66, 6, 16), new THREE.MeshBasicMaterial({ color: light.floor }));
    const bird = new Krikla(assets, num('shells', 20));
    const world = new THREE.Group();
    world.add(bird.root, body);
    holder.add(world);
    if (!q.has('near') && !game) holder.add(floor(light.floor, 1.7));
    scene.add(holder);
    label(`${cell.state} ${cell.at}`, i, columns, rows);
    return { ...cell, bird, body, world, holder, hero: new THREE.Vector3(), eye: lens(), age: 0, done: false };
  });
  const ahead = new THREE.Vector3(0, 0, -1);
  const found = new THREE.Vector3(-1.6, 0.4, -1.8);
  updates.push((dt) => {
    for (const b of birds) {
      b.age += dt;
      const start = longest + 1.2 - b.at;
      const runs = b.state === 'fly' || b.state === 'alarm' || b.state === 'joy';
      // A runner stays where she is, and only her speed is felt: the world of the bird moves back.
      if (runs) b.hero.z -= dt * num('pace', 5);
      b.eye.position.copy(b.hero).add(new THREE.Vector3(0, 2.4, 6.4));
      b.eye.lookAt(b.hero.x, b.hero.y + 1.2, b.hero.z - 2);
      b.eye.updateMatrixWorld();
      const on = b.age > start;
      if (on && !b.done && (b.state === 'joy' || b.state === 'sorry')) {
        b.bird.react(b.state === 'joy');
        b.done = true;
      }
      b.bird.update(dt, b.hero, ahead, { task: on && (b.state === 'task' || b.state === 'sorry'), point: on && b.state === 'point' ? found : null, alarm: on && b.state === 'alarm' ? 1 : 0 }, b.eye);
      b.body.position.copy(b.hero).y += 0.65;
      if (q.has('near')) {
        // Only the bird, in the middle of her cell and seen from any side.
        b.world.position.copy(b.bird.root.position).negate().y += tall * num('drop', 0.42);
        b.body.visible = false;
      } else if (!game) b.world.position.z = -b.hero.z;
      if (game) {
        camera.position.copy(b.eye.position).applyMatrix4(b.holder.matrixWorld);
        camera.quaternion.copy(b.holder.quaternion).multiply(b.eye.quaternion);
        camera.fov = 50;
        camera.updateProjectionMatrix();
      }
    }
  });
  return longest + 1.2;
}
