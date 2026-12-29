import * as THREE from 'three';

import { FlightPath } from '../../core/path';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Secret } from '../../game/types';
import type { Assets } from '../assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Tone, tones } from '../mesher';
import { transform } from '../scatter';
import { type Lamps, materialName, surface } from '../surface';
import { INKS } from './ink-kit';
import { melt } from './ink-melt';
import { glassy, polish, signs } from './ink-print';
import { Ink } from './ink-river';
import { ghostly } from './ink-walls';

/**
 * The store of coloured inks behind the hidden door. burrow.ts builds the cellar with its barrels and candles; here are
 * the shelves above them, sorted by colour, a little river of everything that has leaked, and a department in which
 * there seems to be nothing at all: the invisible ink. While the hero is in there, nobody calls the scenery, so
 * whatever moves here moves in the shaders.
 */

/** The ribs of the vault stand so far apart; the shelves hang between them. */
const BAY = 14;
/** Heights of the boards above the way, and how far they are from the wall of the cellar. */
const BOARDS = [-2.5, 0.9] as const;
/** The cellar is so much wider than the way, and its floor so much lower (see `STYLES` in burrow.ts). */
const ROOM = { side: 2.6, down: 2 } as const;
/** Copies are drawn in parts of this length, and only those that are not further away than one can see in here. */
const PART = 60;
const SIGHT = 210;

/** Departments: up to where, and which inks. No inks at all: the invisible one. */
const SORTED: readonly { to: number; inks: readonly number[]; light: string }[] = [
  { to: 42, inks: [0, 1, 2, 3, 4, 5, 6, 7], light: '#ff9ac0' },
  { to: 84, inks: [1, 1, 6], light: '#4fe09a' },
  { to: 126, inks: [2, 2, 5], light: '#ffc860' },
  { to: 294, inks: [], light: '#8fa8ff' },
  { to: Infinity, inks: [0, 1, 2, 3, 4, 5, 6, 7], light: '#c8a0ff' },
];
/** Signs under the ceiling, in the order of `signs`. The last one is written with what it stands for. */
const SIGNS = [20, 48, 90, 132] as const;
/** Three who sit on the shelves and think that nobody can see them: where, on which side, and on which board. */
const HIDING = [{ s: 189, side: -1, board: 1 }, { s: 230, side: 1, board: 0 }, { s: 259, side: -1, board: 0 }] as const;

const BOTTLES = ['bottle_a', 'bottle_b', 'bottle_c', 'bottle_d'] as const;
const OAK = tones('#8a5a3c', '#a8744a', '#6e462f');

const sorted = (s: number): (typeof SORTED)[number] => SORTED.find(({ to }) => s < to) as (typeof SORTED)[number];

export class Store {
  readonly group = new THREE.Group();
  private readonly path: FlightPath;
  private readonly ink: Ink;
  private readonly lights: { at: THREE.Vector3; color: string }[] = [];
  private readonly parts: THREE.InstancedMesh[] = [];
  private placed = false;

  constructor(
    private readonly assets: Assets,
    private readonly lamps: Lamps,
    secret: Secret,
  ) {
    // Its own path from the origin: where the passage really lies is known to the flight alone.
    const path = (this.path = new FlightPath(secret.sections));
    this.group.visible = false;
    this.shelves();
    this.hidden();
    this.boards();
    this.ink = new Ink(path, {
      from: -8,
      sea: path.length + 20,
      to: path.length + 20,
      level: (s) => path.frame(s).py - path.frame(s).height - ROOM.down + 0.16,
      bank: (s, side) => 4.6 + 0.9 * Math.sin(s * 0.11 + side * 2),
      current: () => 1.4,
      swell: () => 0.25,
      dye: () => [0.9, 0.9, 0.9, 0.85],
      resolution: 0,
    });
    this.group.add(this.ink.group);
  }

  private at(s: number, x: number, y: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.path.point(s, x, y, p);
    return p;
  }

  /** Many copies of a model in parts along the way; `color` is the ink that is in a copy. */
  private copies(model: string, places: readonly { s: number; m: THREE.Matrix4; color?: Tone }[], stuff: (name: string) => THREE.Material): void {
    for (let from = -PART; from < this.path.length + PART; from += PART) {
      const near = places.filter(({ s }) => s >= from && s < from + PART);
      if (near.length === 0) continue;
      for (const { geometry, material, matrix } of this.assets.parts(model)) {
        const mesh = new THREE.InstancedMesh(geometry, stuff(materialName(material)), near.length);
        near.forEach(({ m, color }, i) => {
          mesh.setMatrixAt(i, m.clone().multiply(matrix));
          if (color) mesh.setColorAt(i, color);
        });
        mesh.computeBoundingSphere();
        this.parts.push(mesh);
        this.group.add(mesh);
      }
    }
  }

  /** Where the board on one side of a bay is. */
  private board(bay: number, side: number, board: number): { x: number; y: number } {
    const y = BOARDS[board] as number;
    // The vault leans inwards higher up.
    return { x: side * (this.path.frame(bay).width + ROOM.side - (y > 0 ? 1.35 : 0.95)), y };
  }

  private shelves(): void {
    const { path } = this;
    const rng = new Random('store');
    const wood = new Mesher();
    const full = new Map<string, { s: number; m: THREE.Matrix4; color: Tone }[]>();
    const unseen = new Map<string, { s: number; m: THREE.Matrix4 }[]>();
    for (let bay = 0; bay < path.length; bay += BAY) {
      const { inks, light } = sorted(bay + BAY / 2);
      for (const side of [-1, 1]) {
        BOARDS.forEach((_, board) => {
          const { x, y } = this.board(bay, side, board);
          const [p, q] = [this.at(bay + 2.7, x, y), this.at(bay + 13.2, x, y)];
          wood.beam([p.x, p.y, p.z], [q.x, q.y, q.z], 0.22, 1.7, OAK[1] as Tone, 0.05, bay);
          for (const s of [bay + 4, bay + 11.8]) {
            const [a, b] = [this.at(s, x + side * 0.7, y - 1.1), this.at(s, x - side * 0.6, y - 0.1)];
            wood.beam([a.x, a.y, a.z], [b.x, b.y, b.z], 0.2, 0.2, OAK[2] as Tone, 0.03);
          }
          for (let s = bay + 3.7; s < bay + 12.6; ) {
            const kind = rng.pick(BOTTLES);
            const size = kind === 'bottle_d' ? rng.range(0.3, 0.36) : rng.range(0.4, 0.5);
            s += size * 2;
            if (s + size * 2 > bay + 13.1) break;
            if (HIDING.some((one) => one.side === side && one.board === board && Math.abs(one.s - s) < 3.8)) continue;
            const at = this.at(s, x, y + 0.11);
            const m = transform(at.x, at.y, at.z, -path.heading(s) - (side * Math.PI) / 2 + rng.range(-0.4, 0.4), size);
            if (inks.length > 0) put(full, kind, { s, m, color: INKS[rng.pick(inks)] as Tone });
            else put(unseen, kind, { s, m });
            s += size * 2 + rng.range(0.05, 0.5);
          }
        });
        if ((bay / BAY + (side > 0 ? 1 : 0)) % 2 === 0) this.lights.push({ at: this.at(bay + 8, side * (path.frame(bay).width + ROOM.side - 3), 0.6), color: light });
      }
    }
    const boards = new THREE.Mesh(wood.geometry(), surface('wood'));
    boards.userData.own = true;
    // Nobody calls anything in here, but the boards are always drawn: they decide what the next picture needs.
    boards.onBeforeRender = (_renderer, _scene, { matrixWorld }) => {
      const eye = v.setFromMatrixPosition(matrixWorld).sub(this.group.position);
      for (const mesh of this.parts) {
        const { center, radius } = mesh.boundingSphere as THREE.Sphere;
        mesh.visible = center.distanceTo(eye) < radius + SIGHT;
      }
    };
    this.group.add(boards);
    const variant = glassy();
    for (const [kind, places] of full) this.copies(melt(this.assets, kind, variant), places, (name) => surface(name, variant));
    for (const [kind, places] of unseen) this.copies(kind, places, ghostly);
  }

  /** What else has been painted with invisible ink: nobody can say what is in there before he is near. */
  private hidden(): void {
    const { path } = this;
    const things = new Map<string, { s: number; m: THREE.Matrix4 }[]>();
    const add = (model: string, s: number, x: number, y: number, size: number, turn = 0, tilt = 0): void => {
      const p = this.at(s, x, y);
      put(things, model, { s, m: transform(p.x, p.y, p.z, -path.heading(s) + turn, size, 0, tilt) });
    };
    for (const [i, name] of (['letter_k', 'letter_a', 'letter_e', 'letter_b', 'letter_o', 'letter_s'] as const).entries()) add(name, 158 + i * 21, i % 2 ? 6.2 : -6.2, 5.3, 0.36, 0, i % 2 ? 0.25 : -0.25);
    add('desk_lamp', 170, -7.7, -6.6, 0.3, 0.7);
    add('desk_lamp', 238, 7.7, -6.6, 0.3, -0.7);
    add('quill_goose', 200, 7.8, -6.8, 0.2, 0, 0.18);
    add('quill_owl', 203, 7.4, -6.8, 0.19, 0, -0.1);
    add('nib', 266, -5.6, 5.9, 0.16, Math.PI / 2);
    for (const { s, side, board } of HIDING) {
      const { x, y } = this.board(s - (s % BAY), side, board);
      add('mosquito', s, x - side * 0.35, y + 1.5, 3.2, -side * 0.7);
    }
    for (const [model, places] of things) this.copies(model, places, ghostly);
  }

  /** Signs that hang from the vault. */
  private boards(): void {
    const frame = new Mesher();
    const position: number[] = [];
    const uv: number[] = [];
    const hide: number[] = [];
    const index: number[] = [];
    const [wide, tall, y] = [3.7, 0.95, 6.35];
    SIGNS.forEach((s, i) => {
      const corner = (x: number, up: number, near: number): THREE.Vector3 => this.at(s - near, x, y + up);
      const first = position.length / 3;
      for (const [x, up, u, v] of [[-wide, -tall, 0, 1], [wide, -tall, 1, 1], [wide, tall, 1, 0], [-wide, tall, 0, 0]] as const) {
        position.push(...corner(x, up, 0.16).toArray());
        uv.push(u, (i + v) / SIGNS.length);
        hide.push(i === SIGNS.length - 1 ? 1 : 0);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      const [a, b] = [corner(-wide - 0.15, 0, 0), corner(wide + 0.15, 0, 0)];
      frame.beam([a.x, a.y, a.z], [b.x, b.y, b.z], tall * 2 + 0.3, 0.24, OAK[0] as Tone, 0.06, i);
      for (const x of [-2.9, 2.9]) {
        const [p, q] = [corner(x, tall, 0), corner(x, tall + 1.6, 0)];
        frame.beam([p.x, p.y, p.z], [q.x, q.y, q.z], 0.1, 0.1, OAK[2] as Tone, 0.02);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aHide', new THREE.Float32BufferAttribute(hide, 1));
    g.setIndex(index);
    const letters = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uSigns: { value: signs() } },
        vertexShader: /* glsl */ `attribute float aHide; varying vec2 vT; varying float vHide; varying vec3 vW; void main() { vT = uv; vHide = aHide; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vT; varying float vHide; varying vec3 vW; uniform sampler2D uSigns;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          void main() {
            // The last sign seems to be empty until somebody warms it by coming near.
            float n = texture2D(uNoise, vT * vec2(1.3, 4.0)).r, near = smoothstep(34.0, 22.0, distance(vW, uHeroPos) + (n - 0.5) * 12.0), ink = texture2D(uSigns, vT).r * mix(1.0, near, vHide);
            vec3 N = normalize(cameraPosition - vW), light = ambientLight(N) * 1.4 + lampLight(vW, N) + sparkLight(vW, N) * 0.6;
            vec3 c = vec3(0.2, 0.1, 0.055) * (0.75 + 0.5 * n) * light + ink * mix(vec3(1.0, 0.84, 0.5), vec3(0.75, 0.88, 1.0), vHide) * (0.55 + 0.3 * light);
            gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
          }`,
      }),
    );
    const rest = new THREE.Mesh(frame.geometry(), surface('wood', polish()));
    letters.userData.own = rest.userData.own = true;
    this.group.add(letters, rest);
  }

  /** Puts everything to where the passage is, as soon as there is a flight, and next to the scenery, which is hidden meanwhile. */
  settle(flight: Flight, world: THREE.Object3D | null): void {
    const way = flight.ways[1];
    if (this.placed || !way || !world) return;
    this.placed = true;
    const { px, py, pz } = way.path.frame(0);
    this.group.position.set(px, py, pz);
    world.add(this.group);
    for (const { at, color } of this.lights) this.lamps.add({ position: at.add(this.group.position), color: new THREE.Color(color).multiplyScalar(0.62), radius: 21 });
  }

  show(on: boolean): void {
    this.group.visible = on;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.ink.dispose();
    this.group.traverse((node) => {
      if (node instanceof THREE.InstancedMesh) node.dispose();
      else if (node instanceof THREE.Mesh && node.userData.own) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}

const v = new THREE.Vector3();

function put<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
