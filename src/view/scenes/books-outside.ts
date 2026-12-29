import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import type { Point, Tone } from '../mesher';
import { tones } from '../mesher';
import { ribbon, type RibbonPart } from '../scenery';
import { washedLetters } from './books-print';
import { postLamp, type Site, type Span } from './books-rooms';
import { finished } from './books-things';
import { BRASS } from './clock-kit';
import { type Bench, block, build, circle, forge, GOLD, plate } from './town-kit';

/** Outside the library: the hill in front of its great window, and the meadow behind it, down which the ink runs. */

const TAU = Math.PI * 2;
const PLASTER = tones('#dba865', '#c08a4c', '#f0cc92');
const CREAM = new THREE.Color('#f2dfbf');
const COLUMNS = [-460, -330, -240, -180, -140, -110, -86, -66, -50, -38, -28, -20, -13, -6, 0, 6, 13, 20, 28, 38, 50, 66, 86, 110, 140, 180, 240, 330, 460];
const TREES = ['spruce_lod', 'spruce_lod', 'spruce_lod', 'birch_lod', 'oak_lod', 'linden_lod'] as const;
/** So far from the way stand real trees, and behind them only outlines. */
const REAL = 150;

/** Heights of the models of the trees, and how far their crowns reach. */
const sizes = new Map<string, { tall: number; reach: number }>();
function sizeOf(site: Site, model: string): { tall: number; reach: number } {
  let size = sizes.get(model);
  if (!size) {
    const box = new THREE.Box3();
    for (const { geometry, matrix } of site.assets.parts(model)) {
      geometry.computeBoundingBox();
      box.union((geometry.boundingBox as THREE.Box3).clone().applyMatrix4(matrix));
    }
    sizes.set(model, (size = { tall: box.max.y, reach: Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z)) }));
  }
  return size;
}

const earth = new THREE.Color();
const other = new THREE.Color();
/** Grass at night, rock where it is steep. */
const meadow = (x: number, _y: number, z: number, slope: number): THREE.Color => {
  const n = fbm(x * 0.03, 0, z * 0.03, 3) * 0.5 + 0.5;
  earth.set('#46784c').lerp(other.set('#7f9a56'), n);
  earth.lerp(other.set('#6a6050'), smooth(0.6, 0.85, fbm(x * 0.05 + 9, 0, z * 0.05, 2) * 0.5 + 0.5) * 0.5);
  return earth.lerp(other.set('#7c7894'), smooth(0.22, 0.46, slope));
};

/** Puts something at a height in the world. */
const stood = (site: Site, s: number, x: number, y: number, turn = 0, scale = 1): THREE.Matrix4 => site.place(s, x, y - site.point(s, 0, 0).y, turn, scale);
const spot = (site: Site, s: number, x: number, y: number): THREE.Vector3 => site.point(s, x, 0).setY(y);

/** Trees on the ground from `from` to `to`; near the way their tops stay below it. `ground`: height in the world. */
function forest(site: Site, from: number, to: number, ground: (s: number, x: number) => number, free: (s: number, x: number) => boolean, step = 9): void {
  const { rng } = site;
  for (let s = from; s < to; s += step) {
    for (const side of [-1, 1]) {
      for (const far of [rng.range(4, 26), rng.range(24, 60), rng.range(52, 120), rng.range(110, 230), rng.range(200, 380)]) {
        const x = side * far;
        const at = s + rng.range(0, step);
        if (!free(at, x) || (fbm(at * 0.013, 3, x * 0.013, 2) < -0.1 && far > 24)) continue;
        const model = rng.pick(TREES);
        const shade = rng.range(0.85, 1.25);
        const y = ground(at, x);
        let size = rng.range(1.7, 2.9);
        // Not higher than eight below the way, wherever a crown reaches over to it.
        const { tall, reach } = sizeOf(site, model);
        if (far < Math.max(30, 14 + reach * size)) size = Math.min(size, (site.path.frame(Math.max(0, at)).py - 8.5 - y) / tall);
        if (size < 0.8) continue;
        // All of them dark, so that the lit window is the brightest thing in the night; the outlines are half lost in the haze.
        const outline = Math.hypot(far, Math.max(0, -at, at - site.path.length)) > REAL;
        const color = outline ? new THREE.Color(0.12, 0.17, 0.28) : new THREE.Color(0.42, 0.54, 0.6);
        site.put(outline ? 'spruce_far' : model, at, stood(site, at, x, y - 0.8, rng.range(0, 6), outline ? size * 0.62 : size), { wide: true, color: color.multiplyScalar(shade) });
      }
    }
  }
}

// ---------------------------------------------------------------------------- the light

/** Rays that burst out of a window, seen from the front. `uPower` = how strongly. */
function rays(size: number, color: string): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 2, size * 2),
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uColor: { value: new THREE.Color(color) }, uPower: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vP; varying vec3 vM; void main() { vP = uv * 2.0 - 1.0; vec4 m = modelViewMatrix * vec4(position, 1.0); vM = m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vM; uniform vec3 uColor; uniform float uPower, uTime; uniform sampler2D uNoise;
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x);
          float ray = texture2D(uNoise, vec2(a * 0.9 + uTime * 0.006, 0.3 + uTime * 0.01)).g * 0.7 + texture2D(uNoise, vec2(a * 2.1 - uTime * 0.011, 0.7)).r * 0.5;
          float light = pow(max(1.0 - r, 0.0), 1.7) * (0.3 + 1.5 * smoothstep(0.42, 0.8, ray)) + exp(-r * r * 26.0) * 0.5;
          // From near by the hall itself is seen.
          gl_FragColor = vec4(uColor * light * uPower * smoothstep(70.0, 260.0, length(vM)), 1.0);
        }`,
    }),
  );
  mesh.renderOrder = 36;
  mesh.userData.own = true;
  return mesh;
}

/** The light that fills the window while the hall behind it is still too far away to be drawn. */
function veil(wide: number, tall: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(wide, tall),
    new THREE.ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 vP; varying vec3 vM; void main() { vP = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vM = m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vM; uniform float uTime; uniform sampler2D uNoise;
        void main() {
          float n = texture2D(uNoise, vP * 0.4 + uTime * 0.01).r;
          vec3 c = mix(vec3(1.3, 0.62, 0.2), vec3(1.7, 1.18, 0.6), smoothstep(0.0, 0.8, vP.y + (n - 0.5) * 0.5));
          gl_FragColor = vec4(c, smoothstep(150.0, 262.0, length(vM)) * 0.96);
        }`,
    }),
  );
  mesh.renderOrder = 20;
  mesh.userData.own = true;
  return mesh;
}

/** What one sees through the mouth of the cave: blue light far inside. */
const mouth = (bench: Bench): void => {
  const m = bench('glow');
  const [far, near] = tones('#2f8ad0', '#060a24') as [Tone, Tone];
  const n = 28;
  const middle = m.vertex(-2, -2, 0, 0, 0, 1, 0, 0, far, 0.42);
  for (const [r0, r1, l0, l1] of [[0, 9, 0.42, 0.12], [9, 19, 0.12, 0.02]] as const) {
    const at = (r: number, i: number, light: number): number => m.vertex(-2 * (1 - r / 19) + Math.cos((i / n) * TAU) * r, -2 * (1 - r / 19) + Math.sin((i / n) * TAU) * r, 0, 0, 0, 1, 0, 0, far.clone().lerp(near, r / 19), light);
    const [inner, outer] = [Array.from({ length: n }, (_, i) => (r0 === 0 ? middle : at(r0, i, l0))), Array.from({ length: n }, (_, i) => at(r1, i, l1))];
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      m.triangle(inner[i] as number, outer[i] as number, outer[k] as number);
      if (r0 > 0) m.triangle(inner[i] as number, outer[k] as number, inner[k] as number);
    }
  }
};

/** The cave of the bats, which the hero has just left, and the houses that hang around it on the rock. */
function caveOf(site: Site, level: number, ground: (s: number, x: number) => number): void {
  const { rng } = site;
  /** Place at which the slope is as high as `y` above the way. */
  const slope = (x: number, y: number): number => {
    let s = -44;
    while (s > -110 && ground(s, x) < level + y) s -= 1;
    return s;
  };
  const s = -67;
  const dark = finished(build(mouth));
  dark.applyMatrix4(site.place(s, 0, 1));
  site.stand(dark, s, 10, 200);
  const stone = new THREE.Color('#8f8ab8');
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * TAU + 0.1;
    const [x, y] = [Math.cos(a) * 21, 1 + Math.sin(a) * 19];
    site.put((['rock_d', 'rock_c', 'rock_d', 'rock_b'] as const)[i % 4] as string, 0, site.place(s - 1 + rng.range(-1, 2), x, y - 6, rng.range(0, 6), rng.range(4.4, 6.4) * (i % 4 === 3 ? 1.7 : 1)), { wide: true, color: stone });
  }
  for (const [x, model, size] of [[-9, 'stalactite_a', 1.1], [-3.4, 'stalactite_b', 0.8], [3, 'stalactite_a', 0.9], [9.4, 'stalactite_b', 1]] as const) site.put(model, 0, site.place(s + 2, x, 17.5 - Math.abs(x) * 0.35, x, size), { wide: true, color: stone });
  for (const [x, y, model, size] of [[-13, -15, 'crystal_c', 1], [12, -15.4, 'crystal_b', 1.5], [16.5, -10, 'crystal_a', 1.6], [-19, -9, 'crystal_b', 1.1], [18, 14, 'crystal_a', 1.5]] as const) {
    site.put(model, 0, site.place(s + 5, x, y, x), { wide: true });
    site.halo(site.point(s + 7, x, y + 4 * size), 9 * size, '#5fd8ff', 0.5);
  }
  site.lamp(site.point(s + 9, 0, -3), '#4ab8ff', 46, 1.5, 0, 0);
  const arm = forge(site.assets, 'bathouse_arm', (bench) => {
    bench('wood').beam([0, 0.5, -12], [0, 0.9, 1.6], 1.1, 1.2, new THREE.Color('#7a5a44'), 0.2);
    bench('wood').beam([0, -4.4, -11], [0, 0.3, -2.4], 0.8, 0.8, new THREE.Color('#6a4c3a'), 0.16);
  });
  for (const [i, [x, y, model, turn]] of ([[-31, 12, 'bathouse_a', 0.3], [31, 18, 'bathouse_b', -0.4], [-43, -4, 'bathouse_c', 0.5], [44, -2, 'bathouse_a', -0.6], [9, 35, 'bathouse_c', -0.1], [-15, 31, 'bathouse_b', 0.2], [-56, 19, 'bathouse_b', 0.6]] as const).entries()) {
    const at = slope(x, y) + 8;
    site.put(arm, 0, site.place(at, x, y, 0, 1.2), { wide: true });
    site.put(model, 0, site.place(at, x, y + 0.6, turn, 2.3), { wide: true });
    site.halo(site.point(at + 4, x, y - 7), 13, '#ffb25a', 0.55);
    if (i < 5) site.lamp(site.point(at + 6, x, y - 6), '#ffae54', 34, 1.5, 0.08, 0);
  }
}

/** What the hill lets happen: the window can be opened. */
export interface Hill {
  ground: RibbonPart[];
  open(): void;
  /** The middle of the window. */
  window: THREE.Vector3;
}

/** How deep the ground lies below the way, and how far below the middle of the window the house stands on it. */
const FOOT = -42;
const CELLAR = 46;

/** Wooded hills under a high sky, and on the highest of them the library with its one lit window. */
export function hill(site: Site, { from, to }: Span): Hill {
  const { path } = site;
  const door = to;
  const level = site.point(from, 0, 0).y;
  const middle = site.point(door, 0, 4);
  const terrace = middle.y - CELLAR + 0.8;
  const ground = (s: number, x: number): number => {
    const a = Math.abs(x);
    let h = level + FOOT - 24 * smooth(300, 70, s) + 5 * fbm(s * 0.014, 0, x * 0.014, 3) * smooth(door - 40, door - 130, s);
    h += smooth(70, 260, a) * (34 + 30 * fbm(s * 0.007, 5, x * 0.007, 3));
    // The rock with the cave of the bats.
    const rock = smooth(-52, -78, s) * smooth(190, 60, a);
    h += rock * (92 + 22 * fbm(s * 0.03, 2, x * 0.03, 3));
    // A flat place for the house.
    const flat = smooth(door - 120, door - 60, s) * smooth(150, 100, a);
    return h + (terrace - h) * flat;
  };
  const shape = { step: 10, height: ground, tint: meadow };
  const parts = [
    ...ribbon(path, { from, to: door + 2, columns: COLUMNS, ...shape }),
    // Beside the house the land goes on.
    ...ribbon(path, { from: door + 2, to: door + 330, columns: COLUMNS.filter((x) => x <= -66), ...shape }),
    ...ribbon(path, { from: door + 2, to: door + 330, columns: COLUMNS.filter((x) => x >= 66), ...shape }),
  ];
  forest(site, -40, door - 34, ground, (s, x) => Math.abs(x) > 14 || s < door - 150, 8);
  forest(site, door - 30, door + 300, ground, (_s, x) => Math.abs(x) > 104, 16);
  forest(site, from + 10, -70, ground, (_s, x) => Math.abs(x) > 24, 14);

  caveOf(site, level, ground);

  // The house.
  const house = finished(site.assets.clone('library'));
  house.position.set(0, 0, 0);
  const holder = new THREE.Group();
  holder.applyMatrix4(site.place(door, 0, 4));
  holder.add(house);
  const leaves = [-1, 1].map((side) => {
    const leaf = finished(site.assets.clone('casement'));
    leaf.position.set(side * 17.2, 0, 7);
    leaf.scale.x = -side;
    holder.add(leaf);
    return { leaf, side };
  });
  const burst = rays(120, '#ffb45c');
  burst.position.set(0, 6, 10);
  const glow = veil(40, 50);
  glow.position.set(0, 8, -12);
  holder.add(burst, glow);
  site.stand(holder, door, 60, 1100, true);
  const at = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(site.place(door, 0, 4));
  for (const [x, y] of [[-15, 14], [15, 14], [0, -10]] as const) site.lamp(at(x, y, 22), '#ffb45c', 80, 0.62, 0, 0);
  for (const side of [-1, 1]) {
    site.lamp(at(side * 11.4, -33, 16), '#ffc36a', 32, 1.6, 0.1, 7);
    site.halo(at(side * 82, 66, 12), 30, '#ffb45c', 0.2);
  }
  // Lamps along the drive to the door.
  for (let s = door - 170, i = 0; s < door - 24; s += 24, i++) {
    for (const side of [-1, 1]) {
      const x = side * 10 + 14 * Math.sin((door - 24 - s) * 0.02) * smooth(door - 24, door - 170, s);
      const y = ground(s, x);
      site.put(postLamp(site.assets), s, stood(site, s, x, y, 0, 2.6), { wide: true });
      site.halo(spot(site, s, x, y + 6), 8, '#ffc36a', 0.9);
    }
  }

  // The window: a slit of light first, then both leaves fly open.
  let wanted = 0;
  let open = 0.05;
  let speed = 0;
  const power = (burst.material.uniforms.uPower as THREE.IUniform<number>);
  site.each(-1e3, door + 60, (t, _s, dt) => {
    // A spring that swings a little too far.
    speed += ((wanted - open) * 17 - speed * 4.6) * Math.min(dt, 0.05);
    open += speed * Math.min(dt, 0.05);
    for (const { leaf, side } of leaves) leaf.rotation.y = side * (0.07 + open * 2.05 + (wanted > 0 ? 0.02 * Math.sin(t * 1.3 + side) : 0));
    power.value = 0.14 + 1.15 * Math.max(0, open);
  });
  return { ground: parts, open: () => (wanted = 1), window: middle };
}

// ---------------------------------------------------------------------- behind the house

/** The outline of an arched window, its foot at (x, y). */
const opening = (x: number, y: number, tall: number): [number, number][] => [[x - 3.4, y], [x + 3.4, y], ...Array.from({ length: 7 }, (_, k): [number, number] => [x + Math.cos((k / 6) * Math.PI) * 3.4, y + tall - 3.4 + Math.sin((k / 6) * Math.PI) * 3.4])];

/** The window itself with its frame. */
function arched(bench: Bench, x: number, y: number, tall: number, frame: Tone, lit = false): void {
  const wall = bench('plaster');
  const line = opening(x, y, tall);
  plate(bench('window'), line, 0.12, 0.1, new THREE.Color(lit ? '#ffae4a' : '#2a3f86'), 0.8);
  wall.tube([...line, line[0] as [number, number]].map(([a, b]): Point => [a, b, 0.4]), 0.62, 5, frame);
  wall.beam([x, y, 0.3], [x, y + tall, 0.3], 0.34, 0.3, frame, 0.03);
  wall.beam([x - 3.2, y + tall * 0.5, 0.3], [x + 3.2, y + tall * 0.5, 0.3], 0.34, 0.3, frame, 0.03);
}

/** A piece of the long wing behind the house, 44 long, its front to +Z. */
const wing = (site: Site): string =>
  forge(site.assets, 'library_wing', (bench) => {
    const wall = bench('plaster');
    const roof = bench('roof');
    wall.quad([[-22, -42, 0], [22, -42, 0], [22, 30, 0], [-22, 30, 0]], PLASTER[0] as Tone, [0.4, 0.4, 1, 1]);
    for (const y of [-2, 28]) block(wall, 0, y, 0.6, 44, 2.2, 2.6, CREAM, 0.3);
    roof.quad([[-22, 31, 3], [22, 31, 3], [22, 47, -10], [-22, 47, -10]], new THREE.Color('#a4584a'), [0.86, 0.86, 1.08, 1.08]);
    for (const [i, x] of [-14.6, 0, 14.6].entries()) for (const [y, tall] of [[3, 17], [-22, 14]] as const) arched(bench, x, y, tall, CREAM, (i * 3 + (y > 0 ? 1 : 0)) % 4 === 1);
    block(wall, -21, -42, 1, 3.4, 72, 2.2, CREAM, 0.3);
  });

/** The old book tower at the end of the wing: so wide is one row of its windows, and so high it is, out of any picture from near by. */
const BAY = { wide: 12, tall: 116, windows: [28, 50, 72, 94] } as const;
const OLD = tones('#9c7658', '#b8a084', '#7c7088');

const bay = (site: Site): string =>
  forge(site.assets, 'library_bay', (bench) => {
    const wall = bench('plaster');
    const stone = bench('stone');
    const [dull, trim, rock] = OLD as [Tone, Tone, Tone];
    const w = BAY.wide / 2;
    wall.quad([[-w, 19, 0], [w, 19, 0], [w, BAY.tall, 0], [-w, BAY.tall, 0]], dull, [0.5, 0.5, 0.95, 0.95]);
    // A foot of large blocks. Their joints go on from one bay to the next.
    for (let row = 0; row < 5; row++) {
      for (const [x, wide] of row % 2 ? [[-4.5, 3], [0, 6], [4.5, 3]] as const : [[-3, 6], [3, 6]] as const) block(stone, x, -6 + row * 5.2, 0.3, wide - 0.16, 5.04, 1.6, rock, 0.24, row * 3 + x);
    }
    for (const y of [19.6, 45.4, 89.4]) block(wall, 0, y, 0.6, BAY.wide, 1.9, 2.2, trim, 0.24);
    block(wall, -w, 21.5, 0.4, 2.1, 90, 1.5, trim, 0.2);
    for (const y of BAY.windows) arched(bench, 0, y, 15, trim);
    for (const [y, tall, deep] of [[111, 2.4, 3.4], [113.4, 2.6, 5.4], [116, 5.2, 1.6]] as const) block(wall, 0, y, 0.6, BAY.wide, tall, deep, trim, 0.24);
    stone.lathe([-w, 121, 0.6], [0, 1, 0], [[0, 1.1], [0.8, 0.7], [1.4, 1.5], [3, 1.9], [4.2, 1.1], [5, 0.3]], 9, rock);
  });

/** A window in which somebody is still reading, to be put over a dark one. */
const reader = (site: Site): string => forge(site.assets, 'library_reader', (bench) => plate(bench('window'), opening(0, 0, 15).map(([x, y]) => [x * 0.94, y * 0.98 + 0.1]), 0.26, 0.04, new THREE.Color('#ffae4a'), 0.95));

/** The round stairs at the corner of the tower, under a helmet of green copper like those of the front. The lit windows climb with the steps. */
function turret(r: number): THREE.Object3D {
  return finished(
    build((bench) => {
      const [dull, trim, rock] = OLD as [Tone, Tone, Tone];
      const wall = bench('plaster');
      const gold = bench('gold');
      wall.lathe([0, 19, 0], [0, 1, 0], [[0, r], [102, r]], 22, (t) => dull.clone().multiplyScalar(0.5 + 0.45 * t));
      bench('stone').lathe([0, -8, 0], [0, 1, 0], [[0, r + 1.3], [25, r + 1.1], [27, r + 0.6], [28, r]], 22, rock);
      for (const y of [45.4, 89.4, 118]) wall.lathe([0, y, 0], [0, 1, 0], [[0, r], [0.3, r + 1], [1.7, r + 1.2], [2.2, r]], 22, trim);
      const helmet = [[1.08, 0], [1.14, 0.03], [0.92, 0.09], [0.86, 0.13], [1.02, 0.2], [1.16, 0.3], [1.12, 0.4], [0.86, 0.5], [0.5, 0.59], [0.34, 0.66], [0.42, 0.72], [0.24, 0.8], [0.1, 0.9], [0.04, 1]] as const;
      const [deep, green] = tones('#2f6f66', '#6cb8a2') as [Tone, Tone];
      bench('skin').lathe([0, 120, 0], [0, 1, 0], helmet.map(([w, t]) => [t * 38, w * (r + 0.6)] as const), 24, (t) => deep.clone().lerp(green, t), (_t, a) => 1 + 0.04 * Math.cos(a * 8));
      gold.ball(0, 158.6, 0, 1.5, GOLD[1] as Tone, 10, 8);
      gold.tube([[0, 159, 0], [0, 167, 0]], (t) => 0.34 - 0.26 * t, 6, GOLD[1] as Tone);
      for (let i = 0; i < 8; i++) {
        const [a, y] = [0.85 - i * 0.36, 30 + i * 10.6];
        const at = (side: number, up: number, out: number): Point => [Math.sin(a) * (r + out) + Math.cos(a) * side, y + up, Math.cos(a) * (r + out) - Math.sin(a) * side];
        bench('window').quad([at(-1.4, 0, 0.12), at(1.4, 0, 0.12), at(1.4, 6, 0.12), at(-1.4, 6, 0.12)], new THREE.Color(i % 3 === 2 ? '#2a3f86' : '#ffae4a'), 0.9);
        wall.tube([at(-1.5, 0, 0.3), at(1.5, 0, 0.3), at(1.5, 6, 0.3), at(-1.5, 6, 0.3), at(-1.5, 0, 0.3)], 0.36, 5, trim);
      }
    }),
  );
}

// ------------------------------------------------------------------------------- the ink

/** What the two materials of the brook share: place across and along it in units and half its width, and how far the ink has come. */
const brookMaterial = (head: THREE.IUniform<number>, more: Record<string, THREE.IUniform>, fragment: string, options: THREE.ShaderMaterialParameters): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHead: head, ...more },
    side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 aPlace; varying vec3 vW, vP; void main() { vP = aPlace; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }',
    fragmentShader: `varying vec3 vW, vP; uniform float uHead;\n${GLSL_SHARED}\n${GLSL_ATMOSPHERE}\n${fragment}`,
    ...options,
  });

/** Ink that runs. It is the ink of the next flight: black in the depth, and ultramarine and violet wherever light gets into it. */
const inkMaterial = (head: THREE.IUniform<number>): THREE.ShaderMaterial =>
  brookMaterial(
    head,
    { tLetters: { value: washedLetters() } },
    /* glsl */ `
      uniform sampler2D tLetters;
      void main() {
        float across = abs(vP.x) / vP.z;
        float edge = texture2D(uNoise, vec2(vP.x * 0.045, vP.y * 0.021)).g;
        float tongue = uHead - vP.y - 26.0 * across * across + (edge - 0.5) * 18.0;
        if (tongue < 0.0 || across > 0.8 + 0.32 * edge) discard;
        // Over the steps of the door it falls.
        float fall = 1.0 - smoothstep(0.5, 0.9, abs(normalize(cross(dFdx(vW), dFdy(vW))).y));
        vec2 q = vec2(vP.x * 0.1, vP.y * 0.034 - uTime * 0.26);
        float a = texture2D(uNoise, q * 0.35).r, b = texture2D(uNoise, q * 1.1 + a * 0.3).g;
        vec3 N = normalize(vec3((a - 0.5) * 0.7, 1.0, (b - 0.5) * 0.7)), V = normalize(cameraPosition - vW), R = reflect(-V, N);
        float streak = smoothstep(0.4, 0.66, texture2D(uNoise, vec2(vP.x * 0.09 + a * 0.12, vP.y * 0.011 - uTime * 0.17)).g);
        vec3 c = vec3(0.006, 0.008, 0.045) + vec3(0.02, 0.07, 1.0) * (0.16 + 0.8 * streak) + vec3(0.34, 0.05, 0.85) * smoothstep(0.45, 0.95, across) * 0.7;
        c += hazeColor(R) * 0.14 + uMoonColor * pow(max(dot(R, uMoonDir), 0.0), 36.0) * 1.1;
        // Bright at its rim, at its head and where it falls.
        c += vec3(0.5, 0.46, 1.5) * (smoothstep(0.1, 0.0, 0.8 + 0.32 * edge - across) * 0.55 + smoothstep(14.0, 0.0, tongue) * 0.9 + fall * (0.35 + 0.5 * b));
        // The letters rock a little as they swim along.
        vec2 swim = vec2((vP.x + 0.5 * sin(vP.y * 0.21 + uTime * 1.3)) / 20.0 + 0.5, (vP.y - uTime * 9.0) / 40.0);
        float letter = texture2D(tLetters, swim).r * (1.0 - fall) * smoothstep(0.86, 0.7, across);
        c = mix(c, vec3(1.25, 0.98, 0.52), letter * smoothstep(2.0, 12.0, tongue));
        vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
        gl_FragColor = vec4(mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d) * 0.6), 1.0);
      }`,
    {},
  );

/** So much wider than the brook is the light that it throws on its banks. */
const SHINE = 2.9;
const shineMaterial = (head: THREE.IUniform<number>): THREE.ShaderMaterial =>
  brookMaterial(
    head,
    {},
    /* glsl */ `
      void main() {
        float off = max(1.0 - abs(vP.x) / (vP.z * ${SHINE.toFixed(1)}), 0.0);
        float n = texture2D(uNoise, vec2(vP.x * 0.016, vP.y * 0.008 - uTime * 0.06)).r;
        vec3 ray = vW - cameraPosition; float d = length(ray);
        gl_FragColor = vec4(vec3(0.09, 0.07, 0.5) * off * off * (0.5 + n) * smoothstep(0.0, 40.0, uHead - vP.y) * (1.0 - hazeAmount(cameraPosition, ray / d, d)), 1.0);
      }`,
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending },
  );

export interface Meadow {
  ground: RibbonPart[];
  /** The ink begins to run. */
  spill(): void;
}

/** The book tower, with the back door at its foot. `base`: its corner nearest to the way; the side with the door looks to +Z, the other one along the way. */
function tower(site: Site, base: THREE.Matrix4, s: number): void {
  const at = (x: number, y: number, z: number, turn = 0): THREE.Matrix4 => base.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
  const [front, side] = [(k: number, y = 0): THREE.Matrix4 => at((k + 0.5) * BAY.wide, y, 0), (k: number, y = 0): THREE.Matrix4 => at(0, y, -(k + 0.5) * BAY.wide, -Math.PI / 2)];
  for (let k = 0; k < 8; k++) site.put(bay(site), s, front(k), { wide: true });
  for (let k = 0; k < 6; k++) site.put(bay(site), s, side(k), { wide: true });
  // Only a few cannot sleep.
  for (const [wall, k, row] of [[front, 1, 1], [front, 2, 3], [front, 3, 0], [front, 5, 2], [side, 1, 2], [side, 3, 0], [side, 4, 3]] as const) {
    const place = wall(k, BAY.windows[row]);
    site.put(reader(site), s, place, { wide: true });
    site.halo(new THREE.Vector3(0, 8, 2).applyMatrix4(place), 17, '#ffb45c', 0.4);
  }
  const stairs = turret(8);
  stairs.applyMatrix4(base);
  site.stand(stairs, s, 40, 640, true);
}

/** The slope behind the library, from where the way leaves the dome. */
export function behind(site: Site, { from, to }: Span): Meadow {
  const { path, rng } = site;
  const level = site.point(from + 30, 0, 0).y;
  // The tower stands across at the end of the wing, a little askew. Its plan is measured from the corner that is nearest to the way:
  // to the right along the side that she flies towards, and out of it.
  const corner = { s: from + 326, x: 30, turn: -0.2 };
  const [sin, cos] = [Math.sin(corner.turn), Math.cos(corner.turn)];
  const plan = (right: number, out: number): readonly [number, number] => [corner.s + right * sin - out * cos, corner.x + right * cos + out * sin];
  /** The back door, in the middle between the round stairs and the wing. */
  const door = { right: 24.5, out: 6, size: 1.2 };
  const gate = { s: plan(door.right, door.out)[0], x: plan(door.right, door.out)[1] };
  // The course of the brook: out of the door, across in front of the way and in long bends down to the horizon.
  const bends = [[-27, 45], [-40, 32], [-42, 15], [-31, 0], [-9, -10], [27, -14], [67, -6], [113, 11], [163, 17], [217, -4], [273, -26], [339, -10], [413, 12], [503, -10], [623, -4]] as const;
  const course = new THREE.CatmullRomCurve3([plan(door.right, door.out + 14), ...bends.map(([s, x]) => [gate.s + s, x] as const)].map(([s, x]) => new THREE.Vector3(s, x, 0))).getSpacedPoints(140);
  /** How far a place lies from the brook. */
  const off = (s: number, x: number): number => (s < gate.s - 80 ? 99 : Math.sqrt(course.reduce((least, q) => Math.min(least, (q.x - s) ** 2 + (q.y - x) ** 2), 1e4)));
  const terrace = level - 50;
  const ground = (s: number, x: number): number => {
    const a = Math.abs(x);
    let h = level - 50 - 40 * smooth(from + 160, to + 400, s) + 5 * fbm(s * 0.012, 0, x * 0.013, 3);
    h += smooth(70, 300, a) * (26 + 44 * fbm(s * 0.006, 4, x * 0.006, 3)) + smooth(to + 160, to + 620, s) * 52;
    // The house stands on a terrace, and the brook has dug itself a bed.
    h += (terrace - h) * smooth(gate.s + 150, gate.s + 100, s) * smooth(gate.s - 130, gate.s - 75, s) * smooth(0, 24, x);
    return h - 3.2 * smooth(22, 9, off(s, x));
  };
  const parts = ribbon(path, { from: from + 30, to: to + 640, step: 9, columns: COLUMNS.flatMap((x, i) => (i > 0 && Math.abs(x) < 70 ? [((COLUMNS[i - 1] as number) + x) / 2, x] : [x])), height: ground, tint: meadow });
  // Nothing grows where the tower stands.
  forest(site, from + 60, to + 330, ground, (s, x) => (x < 0 || s > gate.s + 110) && off(s, x) > 26 && Math.abs(x) > 16, 8.5);

  // The last piece of the wing ends inside the tower.
  for (let s = from + 62, k = 0; s < corner.s + 4; s += 44, k++) site.put(wing(site), s, site.place(s, 72, -20, -Math.PI / 2 - 0.02 * k), { wide: true, cast: true });
  tower(site, site.place(corner.s, corner.x, terrace - level, corner.turn), corner.s);

  const porch = finished(site.assets.clone('postern'));
  porch.position.set(0, 0, 0);
  const holder = new THREE.Group();
  holder.applyMatrix4(site.place(gate.s, gate.x, terrace - level + 1.5, corner.turn, door.size));
  holder.add(porch);
  site.stand(holder, gate.s, 24, 640, true);
  const lit = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(holder.matrix);
  for (const side of [-1, 1]) site.lamp(lit(side * 7.6, 12.6, 5), '#ffb861', 24, 1.3, 0.12, 7);
  // The strongest light comes from the ink.
  site.lamp(lit(0, 4, 9), '#5a58ff', 46, 2.2, 0.1, 0);
  site.lamp(spot(site, gate.s - 38, 26, terrace + 7), '#5a58ff', 48, 1.6, 0.1, 0);
  site.halo(lit(0, 7, 2), 24, '#4a3cff', 0.9);

  // The brook: over the steps first, then along its course. Where it lies on the steps its height is given.
  const steps = [[0, 2.45], [4.3, 2.4], [4.5, 1.5], [7.4, 1.45], [7.6, 0.6], [10.6, 0.55]].map(([d, y]) => new THREE.Vector3(...plan(door.right, door.out + (d as number)), terrace + (y as number)));
  const line = [...steps, ...course];
  const rows: { q: THREE.Vector3; run: number; wide: number; high: number; across: (k: number) => readonly [number, number] }[] = [];
  line.forEach((q, j) => {
    const [before, after] = [line[Math.max(0, j - 1)] as THREE.Vector3, line[Math.min(line.length - 1, j + 1)] as THREE.Vector3];
    const [ds, dx] = [after.x - before.x, after.y - before.y];
    const l = Math.hypot(ds, dx) || 1;
    const run = (rows[j - 1]?.run ?? 0) + (j > 0 ? Math.hypot(q.x - before.x, q.y - before.y) : 0);
    const wide = 4.6 + 1.2 * smooth(18, 6, run) + 5 * smooth(20, 120, run);
    const across = (k: number): readonly [number, number] => [q.x - (dx / l) * wide * k, q.y + (ds / l) * wide * k];
    // It lies level from bank to bank.
    const high = j < steps.length ? q.z : Math.max(ground(q.x, q.y), ground(...across(-0.7)), ground(...across(0.7))) + 0.9;
    rows.push({ q, run, wide, high, across });
  });
  const long = (rows.at(-1) as (typeof rows)[number]).run;
  const flow = (material: THREE.ShaderMaterial, reach: number, cells: number, height: (high: number, s: number, x: number) => number): void => {
    const [position, place, index]: [number[], number[], number[]] = [[], [], []];
    rows.forEach(({ run, wide, high, across }, j) => {
      for (let i = 0; i <= cells; i++) {
        const k = ((i / cells) * 2 - 1) * reach;
        const [s, x] = across(k);
        const p = spot(site, s, x, height(high, s, x));
        position.push(p.x, p.y, p.z);
        place.push(k * wide, run, wide);
        const q = j * (cells + 1) + i;
        if (i < cells && j + 1 < rows.length) index.push(q, q + 1, q + cells + 1, q + 1, q + cells + 2, q + cells + 1);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aPlace', new THREE.Float32BufferAttribute(place, 3));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.own = true;
    site.stand(mesh, gate.s, 700, 700);
  };
  const head: THREE.IUniform<number> = { value: 0 };
  flow(inkMaterial(head), 1, 6, (high) => high);
  flow(shineMaterial(head), SHINE, 10, (high, s, x) => Math.max(high, ground(s, x)) + 1.6);
  let flowing = false;
  site.each(from - 80, 1e6, (_t, _s, dt) => {
    if (flowing) head.value = Math.min(long + 60, head.value + dt * (34 + head.value * 0.36));
  });
  // Mist in the hollows and lights of the valley far away.
  const mist = Array.from({ length: 46 }, () => {
    const [s, x] = [rng.range(from + 120, to + 420), rng.range(-150, 150)];
    return { position: spot(site, s, x, ground(s, x) + rng.range(3, 9)), size: rng.range(24, 50) };
  });
  site.mist(mist, '#8f9ff0', 0.3);
  for (let i = 0; i < 46; i++) {
    const [s, x] = [rng.range(to + 330, to + 520), rng.range(-170, 90)];
    site.halo(spot(site, s, x, ground(s, x) + rng.range(4, 12)), rng.range(4, 8), rng.pick(['#ffb25a', '#ffd48a', '#ff9a4a']), 0.75);
  }
  return { ground: parts, spill: () => (flowing = true) };
}

/** The little round window high in the dome: its golden frame around the way. */
export function roundWindow(r: number): THREE.Object3D {
  const frame = finished(
    build((bench) => {
      const gold = bench('gold');
      const wood = bench('wood');
      wood.tube(circle(0, 0, r + 1.6, 44), 2.2, 9, new THREE.Color('#946648'), { closed: true });
      gold.tube(circle(0, 0, r + 0.1, 44, 1.6), 0.42, 6, GOLD[1] as Tone, { closed: true });
      gold.tube(circle(0, 0, r + 3.6, 44, 1), 0.55, 6, BRASS[1] as Tone, { closed: true });
      // Twelve stars around it.
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const [x, y] = [Math.cos(a) * (r + 6.4), Math.sin(a) * (r + 6.4)];
        plate(gold, Array.from({ length: 10 }, (_, k): [number, number] => { const b = (k / 10) * TAU + a; const w = k % 2 ? 0.8 : 1.9; return [x + Math.cos(b) * w, y + Math.sin(b) * w]; }), 1.2, 0.4, GOLD[i % 2] as Tone);
      }
    }),
  );
  return frame;
}
