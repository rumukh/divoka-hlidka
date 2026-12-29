import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import type { Section } from '../../game/types';
import type { Sparks } from '../effects';
import { shared } from '../globals';
import { transform } from '../scatter';
import type { SceneryContext } from '../scenery';
import { surface } from '../surface';
import { Copies } from './copies';
import type { Hall } from './palace';
import { Cow } from './stracena';

/** Who lives in the palace: dancing guests, trumpeters, mirrors; and who comes by at the end. */

/** A part of the way with its place on it. */
export interface Run {
  zone: string;
  from: number;
  to: number;
  section: Section;
}

export interface Player {
  s: number;
  /** Where the music comes out. */
  x: number;
  place: THREE.Matrix4;
}

/** Colours of the stolen lights. */
export const LIGHTS = ['#ffb860', '#ff7a9c', '#7fd8ff', '#b98cff', '#8cf0b0'] as const;

const PI = Math.PI;
const helper = new THREE.Object3D();
const matrix = new THREE.Matrix4();
const other = new THREE.Matrix4();
const v = new THREE.Vector3();
const w = new THREE.Vector3();

/** The light in a cage that is in the way. */
export function lampGlow(color: string): THREE.ShaderMaterial {
  const material = surface('glow', `cage${color}`);
  (material.uniforms.uTint as THREE.IUniform<THREE.Color>).value.set(color).multiplyScalar(1.1);
  return material;
}

let glass: THREE.ShaderMaterial | null = null;

/** A mirror for halls: the room on the other side is only hinted at, but whoever flies past sees himself. */
export function mirrorGlass(): THREE.ShaderMaterial {
  return (glass ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vP;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz; vP = position.xy; vN = mat3(modelMatrix) * mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0);
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vP; uniform vec3 uHazeLow, uHazeHigh, uSparkPos, uSparkColor, uHeroPos;
      void main() {
        vec3 N = normalize(vN), dir = normalize(vW - cameraPosition), r = reflect(dir, N);
        // Floor, wall and a row of lights, blurred.
        vec3 c = mix(uHazeLow * 1.5, uHazeHigh * 1.9, smoothstep(-0.3, 0.4, r.y));
        c += vec3(1.0, 0.72, 0.42) * smoothstep(0.93, 1.0, sin(atan(r.x, r.z) * 9.0)) * smoothstep(0.12, 0.0, abs(r.y - 0.16)) * 1.4;
        c += vec3(0.7, 0.75, 1.0) * smoothstep(0.35, 0.0, abs(fract((vP.x + vP.y * 0.7) * 0.16 + dot(dir, N) * 1.7) - 0.5) - 0.06) * 0.22;
        vec3 image = normalize(uHeroPos - 2.0 * dot(uHeroPos - vW, N) * N - cameraPosition);
        c = mix(c, vec3(0.55, 0.28, 0.2), smoothstep(0.9965, 0.9988, dot(image, dir)) * 0.85);
        vec3 lamp = normalize(uSparkPos - 2.0 * dot(uSparkPos - vW, N) * N - cameraPosition);
        c += uSparkColor * pow(max(dot(lamp, dir), 0.0), 900.0) * 2.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
}

/** The guests of the ball waltz in pairs along the walls, others applaud on the balconies; trumpeters play on the roofs. */
export class Ball {
  readonly group: THREE.Group;
  private readonly guests: Copies;
  private readonly pairs: { s: number; x: number; y: number; phase: number }[] = [];
  private readonly fans: { s: number; place: THREE.Matrix4; phase: number }[] = [];

  constructor(
    private readonly c: SceneryContext,
    halls: readonly { hall: Hall; zone: string }[],
    private readonly players: readonly Player[],
  ) {
    const { path } = c;
    for (const { hall, zone } of halls) {
      if (zone !== 'ballroom') continue;
      let k = 0;
      for (let s = hall.from + 20; s < hall.to - 12; s += 13, k++) this.pairs.push({ s, x: (k % 2 ? 1 : -1) * (hall.wide - 7), y: hall.floor + 2.7, phase: k * 1.7 });
      hall.niches.forEach(({ s, side }, i) => {
        if (i % 2 === 0) return;
        for (const d of [-2, 1.4]) {
          path.point(s + d, side * (hall.wide - 2.6), 5, v);
          this.fans.push({ s, place: transform(v.x, v.y, v.z, -path.heading(s) - (side * PI) / 2 + d * 0.2, 2, -0.5), phase: i + d });
        }
      });
    }
    this.guests = Copies.actors(c.assets, 'mosquito', Math.min(26, this.pairs.length * 2 + this.fans.length + players.length));
    this.group = this.guests.group;
  }

  update(t: number, dt: number, flight: Flight, sparks: Sparks): void {
    const { s } = flight;
    const { path } = this.c;
    const { guests } = this;
    guests.begin();
    for (const pair of this.pairs) {
      if (pair.s < s - 14 || pair.s > s + 120) continue;
      // Three beats: one step down, two up; and always round and round.
      const beat = t * 2.6 + pair.phase;
      path.point(pair.s + Math.sin(t * 0.35 + pair.phase) * 4, pair.x, pair.y + 0.3 * Math.abs(Math.sin(beat * 1.5)), v);
      for (const half of [0, PI]) {
        const a = beat * 0.7 + half;
        helper.position.set(v.x + Math.sin(a) * 1.15, v.y, v.z + Math.cos(a) * 1.15);
        helper.rotation.set(-0.95, a + PI, 0.12 * Math.sin(beat * 1.5), 'YXZ');
        helper.scale.setScalar(2.4);
        helper.updateMatrix();
        guests.add(helper.matrix);
      }
    }
    for (const fan of this.fans) if (fan.s > s - 12 && fan.s < s + 95) guests.add(matrix.copy(fan.place).multiply(other.makeTranslation(0, 0.12 * Math.abs(Math.sin(t * 6 + fan.phase)), 0)));
    for (const player of this.players) {
      if (player.s < s - 12 || player.s > s + 170) continue;
      guests.add(player.place);
      if (player.s < s || player.s > s + 100 || Math.random() > dt * 3) continue;
      path.point(player.s - 5, player.x + (Math.random() - 0.5) * 2, -1, v);
      sparks.burst({ position: v, count: 1, colors: ['#ffd36b', '#ff9ac8', '#8fd8ff'], velocity: w.set(0, 5, 0), spread: 2, size: 1.3, life: 1.5, shape: 5, power: 1 }, t);
    }
    guests.end();
  }

  dispose(): void {
    this.guests.dispose();
  }
}

/** The meadows that the hurricane had torn out fly home. On one of them stands somebody we know. */
export class Homecoming {
  readonly group = new THREE.Group();
  private readonly isles: { root: THREE.Group; x: number; ahead: number; late: number; sink: number }[] = [];
  private readonly cow: Cow | null = null;
  private t = -1;

  constructor(
    private readonly c: SceneryContext,
    model: (name: string) => THREE.Object3D,
    wanted: boolean,
  ) {
    this.group.visible = false;
    if (!wanted || !c.assets.has('isle_lone')) return;
    for (const [name, x, ahead, late, sink, size] of [['isle_grove', 27, 66, 0, 2.2, 0.8], ['isle_farm', -44, 104, 0.6, 3.6, 1.1], ['isle_mill', 50, 120, 1.8, 3.4, 1.1], ['isle_grove', -30, 90, 3, 4, 0.9], ['isle_lone', 34, 84, 3.6, 3.8, 1], ['isle_falls', -70, 150, 0, 3, 1.2]] as const) {
      const root = new THREE.Group();
      root.add(model(name));
      if (name === 'isle_grove' || name === 'isle_lone') {
        const tree = model('linden_lod');
        tree.position.set(-3, 0.6, -3.4);
        tree.scale.setScalar(name === 'isle_lone' ? 0.45 : 0.62);
        root.add(tree);
      }
      root.scale.setScalar(size);
      root.traverse((node) => (node.frustumCulled = false));
      this.group.add(root);
      this.isles.push({ root, x, ahead, late, sink });
    }
    this.cow = new Cow(c.assets, 1.25);
    this.cow.root.position.set(1.6, 0.9, 4);
    this.cow.root.rotation.y = -0.5;
    this.isles[0]?.root.add(this.cow.root);
  }

  start(): void {
    this.t = 0;
    this.group.visible = this.isles.length > 0;
    this.c.sound('moo', { gain: 0.8, delay: 1.2 });
  }

  update(dt: number, t: number, flight: Flight, camera: THREE.Camera): void {
    if (this.t < 0) return;
    this.t += dt;
    const { path } = this.c;
    for (const { root, x, ahead, late, sink } of this.isles) {
      const age = this.t - late;
      root.visible = age > 0 && age < 15;
      if (!root.visible) continue;
      // Down from above, for a while beside the hero, then farther down towards the valley.
      const s = Math.min(flight.s + ahead - 1.6 * age, path.length + 60);
      path.point(s, x + Math.sin(t * 0.5 + x) * 0.8, 26 * Math.exp(-age * 0.9) - 5 - sink * 0.16 * age * age, root.position);
      root.rotation.set(0.04 * Math.sin(t * 0.7 + x), -path.heading(flight.s) + 0.3 * Math.sin(x), 0.05 * Math.sin(t * 0.6 + x));
    }
    this.cow?.update(t, dt, camera.position);
  }
}
