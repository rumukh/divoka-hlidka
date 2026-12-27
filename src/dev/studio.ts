/**
 * Development only: shows models in the game's own light and shaders.
 *   studio.html?show=hero&bat=vlnka&yaw=20&pitch=5&dist=4&t=1.2&fur=lilac&wings=stars&hat=bow&phase=1
 *   studio.html?show=crew&yaw=180                     all bats side by side (hat=, neck=, fur= for all of them)
 *   studio.html?show=hats&bat=rezek&yaw=30            one bat with every hat, or show=necks, furs, wings
 *   studio.html?portrait=1&bat=luna                   head and shoulders before a night-blue ground
 *   studio.html?show=bodec&mode=attack&at=0.4&dist=16 a boss (splouch, kudla, komarula, kanka), 0.4 s into a mode:
 *                                                     wait, attack, aim, charge, guard, hurt, beaten
 *                                                     (hits=2, lives=4, breath: before a volley)
 * Poses of the bats: speed, sx, sy, dash, turbo, joy, hurt, shout, calm. `live` keeps it moving.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { Flight } from '../game/flight';
import { DEFAULT_LOOK, FURS, type HeroLook, LOOK_ITEMS, WINGS } from '../game/looks';
import type { Foe, FoeId, HeroId } from '../game/types';
import { Assets } from '../view/assets';
import { BUILDS } from '../view/bats';
import { Flash, Sparks } from '../view/effects';
import { Foes } from '../view/foes';
import { G, makeNoiseTexture } from '../view/globals';
import { ECHO_FUR, Hero, type HeroPose, IDLE_POSE } from '../view/hero';
import { Post } from '../view/post';
import { Sky } from '../view/sky';
import { FixedTasks } from './fixed-tasks';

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
let duration = num('t', 1.2);

const gltf = await new GLTFLoader().loadAsync(q.get('model') ?? '/models/hero.glb');
gltf.scene.traverse((node) => {
  if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).userData.shared = true;
});
const shells = num('shells', 26);
const density = num('density', 64);
const make = (id: HeroId, look: HeroLook): Hero => new Hero(gltf.scene, { bat: id, look, shells, density });
const items = (slot: 'hat' | 'neck'): (string | null)[] => [null, ...LOOK_ITEMS.filter((i) => i.slot === slot).map((i) => i.id)];

if (['bodec', 'splouch', 'kudla', 'komarula', 'kanka'].includes(show)) await boss(show as FoeId);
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
