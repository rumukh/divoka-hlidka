import * as THREE from 'three';

import type { Assets } from '../assets';
import { Mesher, type Point, tones } from '../mesher';

/**
 * Those who live in the mushroom grove: snails that carry lanterns, and mice that sleep curled up. They
 * are built once and then used like all other models. Their front looks along Z, their feet are at 0.
 */

const TAU = Math.PI * 2;

/** A model of several parts, each with the material that its name stands for. */
function model(parts: Readonly<Record<string, Mesher>>): THREE.Object3D {
  const root = new THREE.Group();
  for (const [name, mesher] of Object.entries(parts)) {
    const material = new THREE.MeshBasicMaterial();
    material.name = name;
    const geometry = mesher.geometry();
    geometry.userData.shared = true;
    root.add(new THREE.Mesh(geometry, material));
  }
  return root;
}

function snail(shell: readonly string[], skin: string): THREE.Object3D {
  const body = new Mesher();
  const light = new Mesher();
  const eyes = new Mesher();
  const [soft, pale] = tones(skin, '#ffe9dc') as [THREE.Color, THREE.Color];
  const rings = tones(...shell);
  // The foot, and the neck with the head.
  body.tube([[0, 0.12, -1.5], [0, 0.17, -0.9], [0, 0.2, 0], [0, 0.24, 0.7], [0, 0.45, 1.1], [0, 0.82, 1.32], [0, 1.02, 1.5]], (t) => 0.06 + 0.26 * Math.sin(Math.min(1, t * 1.25 + 0.05) * Math.PI * 0.62), 10, (t) => (t > 0.75 ? pale : soft));
  body.ball(0, 1.05, 1.54, [0.27, 0.24, 0.3], pale, 10, 7);
  for (const side of [-1, 1]) {
    const tip: Point = [side * 0.32, 1.72, 1.72];
    body.tube([[side * 0.12, 1.16, 1.6], [side * 0.22, 1.45, 1.68], tip], 0.045, 6, pale);
    eyes.ball(tip[0], tip[1] + 0.04, tip[2] + 0.02, 0.115, new THREE.Color('#1a1030'), 8, 6);
    light.ball(tip[0] + 0.03, tip[1] + 0.09, tip[2] + 0.11, 0.032, new THREE.Color('#ffffff'), 5, 4);
  }
  // The shell: a tube that winds outwards.
  const spiral: Point[] = [];
  const turns = 2.6;
  for (let i = 0; i <= 46; i++) {
    const t = i / 46;
    const a = Math.PI * 0.62 - (1 - t) * turns * TAU;
    const r = 0.06 + 0.78 * t ** 1.5;
    spiral.push([(1 - t) * 0.2, 1.02 + Math.sin(a) * r, -0.35 + Math.cos(a) * r]);
  }
  body.tube(spiral, (t) => 0.06 + 0.5 * t ** 1.35, 11, (t) => rings[Math.floor(t * 23) % rings.length] as THREE.Color);
  // A lantern on a little stick behind the shell.
  body.tube([[0, 1.5, -0.75], [0, 2.5, -0.9], [0, 2.85, -0.45], [0, 2.7, -0.12]], 0.05, 6, new THREE.Color('#8a6248'));
  body.lathe([0, 2.66, -0.12], [0, -1, 0], [[0, 0.02], [0.03, 0.16], [0.1, 0.2]], 8, new THREE.Color('#c9963c'));
  light.lathe([0, 2.56, -0.12], [0, -1, 0], [[0, 0.1], [0.08, 0.2], [0.26, 0.23], [0.42, 0.13], [0.46, 0.02]], 9, new THREE.Color('#ffc860'));
  return model({ skin: body, glow: light, eye: eyes });
}

function mouse(fur: string, belly: string): THREE.Object3D {
  const body = new Mesher();
  const skin = new Mesher();
  const [back, front, pink, dark, white] = tones(fur, belly, '#ffb4b8', '#3a2430', '#fff6ee') as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  // Curled up: the body is a ring with the head on the tail.
  const ring: Point[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = -0.4 + (i / 16) * TAU * 0.74;
    ring.push([Math.cos(a) * 0.62, 0.46 + 0.05 * Math.sin((i / 16) * Math.PI), Math.sin(a) * 0.62]);
  }
  body.tube(ring, (t) => 0.2 + 0.36 * Math.sin((0.1 + 0.8 * t) * Math.PI) ** 0.8, 12, (t) => (t > 0.86 ? front : back));
  body.ball(0.05, 0.6, 0.1, [0.42, 0.36, 0.42], back, 10, 7);
  // The head rests in front.
  body.ball(0.5, 0.44, 0.62, [0.42, 0.36, 0.44], back, 12, 8);
  body.ball(0.62, 0.34, 0.92, [0.2, 0.17, 0.26], front, 9, 6);
  skin.ball(0.68, 0.36, 1.17, 0.062, pink, 7, 5);
  for (const [x, z] of [[0.2, 0.5], [0.84, 0.42]] as const) {
    body.lathe([x, 0.76, z], [x < 0.5 ? -0.35 : 0.35, 1, 0.1], [[-0.06, 0.04], [0, 0.26], [0.05, 0.27], [0.07, 0.02]], 10, back);
    skin.lathe([x + (x < 0.5 ? 0.02 : -0.02), 0.78, z + 0.05], [x < 0.5 ? -0.2 : 0.2, 0.35, 1], [[0, 0.02], [0.01, 0.17], [0.05, 0.18], [0.06, 0.02]], 10, pink);
  }
  // Closed eyes, whiskers, and the tail around everything.
  for (const [x, turn] of [[0.38, -0.35], [0.82, 0.35]] as const) skin.tube([[x - 0.09, 0.53, 0.97 - Math.abs(turn) * 0.2], [x, 0.49, 1.0 - Math.abs(turn) * 0.1], [x + 0.09, 0.53, 0.97 - Math.abs(turn) * 0.2]], 0.022, 5, dark);
  for (const side of [-1, 1]) for (const k of [0, 1]) skin.tube([[0.64 + side * 0.12, 0.36 + k * 0.05, 1.06], [0.64 + side * 0.5, 0.42 + k * 0.14, 1.02]], 0.011, 4, white);
  const tail: Point[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = 0.2 - (i / 18) * TAU * 0.8;
    tail.push([Math.cos(a) * (1.06 - 0.1 * (i / 18)), 0.12, Math.sin(a) * (1.06 - 0.1 * (i / 18))]);
  }
  skin.tube(tail, (t) => 0.085 - 0.06 * t, 6, pink);
  return model({ cloth: body, skin });
}

/** Names of the models; `settle` has to come first. */
export const SNAILS = ['grove_snail_a', 'grove_snail_b'] as const;
export const MICE = ['grove_mouse_a', 'grove_mouse_b'] as const;

/** Makes the inhabitants known to the game, once. */
export function settle(assets: Assets): void {
  if (assets.has(SNAILS[0])) return;
  assets.register(SNAILS[0], snail(['#ffb454', '#e07a3a', '#ffd48a'], '#d8a0c8'));
  assets.register(SNAILS[1], snail(['#7fd8e8', '#4a8ad0', '#c8f4ff'], '#c8a8e0'));
  assets.register(MICE[0], mouse('#b88a68', '#f4e0cc'));
  assets.register(MICE[1], mouse('#9a94a8', '#f0ecf4'));
}
