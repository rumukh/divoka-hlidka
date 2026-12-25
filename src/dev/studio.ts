/**
 * Development only: shows one model in the game's own light and shaders.
 * studio.html?show=hero&yaw=20&pitch=5&dist=4&t=1.2&fur=lilac&wings=stars&hat=bow&phase=1
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { DEFAULT_LOOK, type HeroLook } from '../game/looks';
import { G, makeNoiseTexture } from '../view/globals';
import { ECHO_FUR, Hero, IDLE_POSE } from '../view/hero';
import { Post } from '../view/post';
import { Sky } from '../view/sky';

const q = new URLSearchParams(location.search);
const num = (name: string, fallback: number): number => Number(q.get(name) ?? fallback);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(num('fov', 40), innerWidth / innerHeight, 0.05, 3000);
G.uNoise.value = makeNoiseTexture();
const sky = new Sky();
sky.phase = num('phase', 1);
scene.add(sky.mesh);
const post = new Post(renderer, 4);
post.resize(innerWidth, innerHeight);

const yaw = THREE.MathUtils.degToRad(num('yaw', 25));
const pitch = THREE.MathUtils.degToRad(num('pitch', 8));
const dist = num('dist', 4);
const target = new THREE.Vector3(num('tx', 0), num('ty', 0.1), num('tz', 0));
// Model front is +Z: yaw 0 looks at the face.
camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
camera.lookAt(target);
const moonYaw = THREE.MathUtils.degToRad(num('moonyaw', 160));
G.uMoonDir.value.set(Math.sin(moonYaw), num('moonup', 0.35), Math.cos(moonYaw)).normalize();

const loader = new GLTFLoader();
const show = q.get('show') ?? 'hero';
let update: (dt: number) => void = () => undefined;

if (show === 'hero') {
  const gltf = await loader.loadAsync('/models/hero.glb');
  const look: HeroLook = {
    ...DEFAULT_LOOK,
    fur: q.get('fur') ?? DEFAULT_LOOK.fur,
    wings: q.get('wings') ?? DEFAULT_LOOK.wings,
    hat: q.get('hat'),
    neck: q.get('neck'),
  };
  const echo = q.has('echo');
  const hero = new Hero(gltf.scene, { look, shells: num('shells', 26), ...(echo ? { fur: ECHO_FUR, glasses: true } : {}) });
  scene.add(hero.root);
  const pose = {
    ...IDLE_POSE,
    speed: num('speed', 1),
    steerX: num('sx', 0),
    steerY: num('sy', 0),
    dash: num('dash', 0),
    turbo: num('turbo', 0),
    joy: num('joy', 0),
    hurt: num('hurt', 0),
    shout: num('shout', 0),
  };
  update = (dt) => {
    hero.update(dt, pose);
    G.uSparkPos.value.set(0.9, 0.9, 1.1);
    G.uHeroPos.value.set(0, 0, 0);
  };
}

const step = 1 / 60;
for (let t = 0; t < num('t', 1.2); t += step) {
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
