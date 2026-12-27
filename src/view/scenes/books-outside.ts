import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import type { Point, Tone } from '../mesher';
import { tones } from '../mesher';
import { ribbon, type RibbonPart } from '../scenery';
import { postLamp, type Site, type Span } from './books-rooms';
import { finished } from './books-things';
import { BRASS } from './clock-kit';
import { type Bench, block, build, circle, disc, forge, GOLD, plate } from './town-kit';

/** Outside the library: the hill in front of its great window, and the meadow behind it, down which the ink runs. */

const TAU = Math.PI * 2;
const PLASTER = tones('#dba865', '#c08a4c', '#f0cc92');
const CREAM = new THREE.Color('#f2dfbf');
const COLUMNS = [-460, -330, -240, -180, -140, -110, -86, -66, -50, -38, -28, -20, -13, -6, 0, 6, 13, 20, 28, 38, 50, 66, 86, 110, 140, 180, 240, 330, 460];
const TREES = ['spruce_lod', 'spruce_lod', 'spruce_lod', 'birch_lod', 'oak_lod', 'linden_lod'] as const;

/** Heights of the models of the trees. */
const heights = new Map<string, number>();
function tallOf(site: Site, model: string): number {
  let tall = heights.get(model);
  if (tall === undefined) {
    const box = new THREE.Box3();
    for (const { geometry, matrix } of site.assets.parts(model)) {
      geometry.computeBoundingBox();
      box.union((geometry.boundingBox as THREE.Box3).clone().applyMatrix4(matrix));
    }
    heights.set(model, (tall = box.max.y));
  }
  return tall;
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

/** Trees on the ground from `from` to `to`; near the way their tops stay below it. */
function forest(site: Site, from: number, to: number, ground: (s: number, x: number) => number, free: (s: number, x: number) => boolean, step = 9): void {
  const { rng } = site;
  for (let s = from; s < to; s += step) {
    for (const side of [-1, 1]) {
      for (const far of [rng.range(4, 26), rng.range(24, 60), rng.range(52, 120), rng.range(110, 230), rng.range(200, 380)]) {
        const x = side * far;
        const at = s + rng.range(0, step);
        if (!free(at, x) || (fbm(at * 0.013, 3, x * 0.013, 2) < -0.1 && far > 24)) continue;
        const model = far > 100 ? (rng.chance(0.66) ? 'spruce_far' : 'round_far') : rng.pick(TREES);
        const y = ground(at, x);
        let size = rng.range(1.7, 2.9);
        // Not higher than eight below the way.
        if (far < 30) size = Math.min(size, (-8.5 - y) / tallOf(site, model));
        if (size < 0.8) continue;
        site.put(model, at, site.place(at, x, y - 0.8, rng.range(0, 6), size), { wide: true, cast: far < 60 });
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
      vertexShader: 'varying vec2 vP; varying float vD; void main() { vP = uv * 2.0 - 1.0; vec4 m = modelViewMatrix * vec4(position, 1.0); vD = length(m.xyz); gl_Position = projectionMatrix * m; }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying float vD; uniform vec3 uColor; uniform float uPower, uTime; uniform sampler2D uNoise;
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x);
          float ray = texture2D(uNoise, vec2(a * 0.9 + uTime * 0.006, 0.3 + uTime * 0.01)).g * 0.7 + texture2D(uNoise, vec2(a * 2.1 - uTime * 0.011, 0.7)).r * 0.5;
          float light = pow(max(1.0 - r, 0.0), 1.7) * (0.3 + 1.5 * smoothstep(0.42, 0.8, ray)) + exp(-r * r * 26.0) * 0.5;
          gl_FragColor = vec4(uColor * light * uPower * smoothstep(30.0, 170.0, vD), 1.0);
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
      vertexShader: 'varying vec2 vP; varying float vD; void main() { vP = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vD = length(m.xyz); gl_Position = projectionMatrix * m; }',
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying float vD; uniform float uTime; uniform sampler2D uNoise;
        void main() {
          float n = texture2D(uNoise, vP * 0.4 + uTime * 0.01).r;
          vec3 c = mix(vec3(1.3, 0.62, 0.2), vec3(1.7, 1.18, 0.6), smoothstep(0.0, 0.8, vP.y + (n - 0.5) * 0.5));
          gl_FragColor = vec4(c, smoothstep(150.0, 262.0, vD) * 0.96);
        }`,
    }),
  );
  mesh.renderOrder = 20;
  mesh.userData.own = true;
  return mesh;
}

/** The cave of the bats in its rock, with a glimmer from inside. The hero has just left it. */
const mouth = (bench: Bench): void => {
  const rock = bench('rock');
  plate(bench('skin'), disc(0, 0, 14.4, 26), 0, 0.2, new THREE.Color('#0a0a22'));
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const r = 15.4 + 1.4 * Math.sin(i * 2.3);
    rock.ball(Math.cos(a) * r, Math.sin(a) * r, 0.5 + Math.sin(i * 1.7), [3.6 + Math.sin(i * 3.1), 3.2 + Math.cos(i * 1.9), 3.4], tones('#8a84ac', '#6a6494', '#a09ac0')[i % 3] as Tone, 7, 5);
  }
  for (const [x, y, long, lean] of [[-8, -11, 7, 0.3], [-5.4, -12.4, 5, 0.1], [7, -11.6, 8, -0.24], [10, -9.4, 5, -0.5], [9, 9.6, 6, 2.6]] as const) bench('crystal').crystal([x, y, 0.6], [lean, Math.cos(lean), 0.3], long, 1.1, 6, new THREE.Color('#2f7ad8'), new THREE.Color('#8ff0ff'), x);
};

/** What the hill lets happen: the window can be opened. */
export interface Hill {
  ground: RibbonPart[];
  open(): void;
  /** The middle of the window. */
  window: { s: number };
}

const FOOT = -42;

/** Wooded hills under a high sky, and on the highest of them the library with its one lit window. */
export function hill(site: Site, { from, to }: Span): Hill {
  const { path } = site;
  const door = to;
  const ground = (s: number, x: number): number => {
    const a = Math.abs(x);
    let h = FOOT - 24 * smooth(300, 70, s) + 5 * fbm(s * 0.014, 0, x * 0.014, 3) * smooth(door - 40, door - 130, s);
    h += smooth(70, 260, a) * (34 + 30 * fbm(s * 0.007, 5, x * 0.007, 3));
    // The rock with the cave of the bats.
    const rock = smooth(-52, -78, s) * smooth(190, 60, a);
    h += rock * (92 + 22 * fbm(s * 0.03, 2, x * 0.03, 3));
    // A flat place for the house.
    const flat = smooth(door - 120, door - 60, s) * smooth(150, 100, a);
    return h + (FOOT - h) * flat;
  };
  const shape = { step: 10, height: (s: number, x: number): number => 58 + ground(s, x), tint: meadow };
  const parts = [
    ...ribbon(path, { from, to: door + 2, columns: COLUMNS, ...shape }),
    // Beside the house the land goes on.
    ...ribbon(path, { from: door + 2, to: door + 330, columns: COLUMNS.filter((x) => x <= -66), ...shape }),
    ...ribbon(path, { from: door + 2, to: door + 330, columns: COLUMNS.filter((x) => x >= 66), ...shape }),
  ];
  forest(site, -40, door - 34, ground, (s, x) => Math.abs(x) > 14 || s < door - 150, 8);
  forest(site, door - 30, door + 300, ground, (_s, x) => Math.abs(x) > 104, 16);
  forest(site, from + 10, -70, ground, (_s, x) => Math.abs(x) > 24, 14);

  const cave = finished(build(mouth));
  cave.applyMatrix4(site.place(-52, 0, 2));
  site.stand(cave, -52, 10, 200);
  for (const [x, y, tone] of [[-8, -8, '#5fd8ff'], [8, -8, '#7fb8ff'], [0, 0, '#4a8ae8']] as const) site.halo(site.point(-48, x, y), 15, tone, 0.5);
  ([[-26, 9, 'bathouse_a', 0.3], [27, 14, 'bathouse_b', -0.4], [-33, -14, 'bathouse_c', 0.5], [35, -10, 'bathouse_a', -0.6], [12, 27, 'bathouse_b', -0.1]] as const).forEach(([x, y, model, turn]) => {
    site.put(model, 0, site.place(-54, x, y, turn, 1.9), { wide: true });
    site.halo(site.point(-50, x, y), 11, '#ffb25a', 0.7);
  });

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
  for (const [x, y] of [[-15, 14], [15, 14], [0, 28], [0, -10]] as const) site.lamp(at(x, y, 13), '#ffbe6a', 74, 1.7, 0, 0);
  site.halo(at(0, 8, 9), 58, '#ffb45c', 0.42);
  for (const side of [-1, 1]) {
    site.lamp(at(side * 11.4, -33, 16), '#ffc36a', 32, 1.6, 0.1, 7);
    site.halo(at(side * 82, 66, 12), 30, '#ffb45c', 0.2);
  }
  // Lamps along the drive to the door.
  for (let s = door - 170, i = 0; s < door - 24; s += 24, i++) {
    for (const side of [-1, 1]) {
      const x = side * 10 + 14 * Math.sin((door - 24 - s) * 0.02) * smooth(door - 24, door - 170, s);
      const y = ground(s, x);
      site.put(postLamp(site.assets), s, site.place(s, x, y, 0, 2.6), { wide: true });
      site.halo(site.point(s, x, y + 6), 8, '#ffc36a', 0.9);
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
    power.value = 0.12 + 1.25 * Math.max(0, open);
  });
  return { ground: parts, open: () => (wanted = 1), window: { s: door } };
}

// ---------------------------------------------------------------------- behind the house

/** A piece of the long wing behind the house, 44 long, its front to +Z. */
const wing = (site: Site): string =>
  forge(site.assets, 'library_wing', (bench) => {
    const wall = bench('plaster');
    const roof = bench('roof');
    const glass = bench('window');
    wall.quad([[-22, -30, 0], [22, -30, 0], [22, 30, 0], [-22, 30, 0]], PLASTER[0] as Tone, [0.5, 0.5, 1, 1]);
    for (const y of [-2, 28]) block(wall, 0, y, 0.6, 44, 2.2, 2.6, CREAM, 0.3);
    roof.quad([[-22, 31, 3], [22, 31, 3], [22, 47, -10], [-22, 47, -10]], new THREE.Color('#a4584a'), [0.86, 0.86, 1.08, 1.08]);
    for (const [i, x] of [-14.6, 0, 14.6].entries()) {
      for (const [y, tall] of [[3, 17], [-22, 14]] as const) {
        const lit = (i * 3 + (y > 0 ? 1 : 0)) % 4 === 1;
        const line: [number, number][] = [[x - 3.4, y], [x + 3.4, y], ...Array.from({ length: 7 }, (_, k): [number, number] => [x + Math.cos((k / 6) * Math.PI) * 3.4, y + tall - 3.4 + Math.sin((k / 6) * Math.PI) * 3.4])];
        plate(glass, line, 0.12, 0.1, new THREE.Color(lit ? '#ffae4a' : '#2a3f86'), 0.8);
        wall.tube([...line, line[0] as [number, number]].map(([a, b]): Point => [a, b, 0.4]), 0.62, 5, CREAM);
        wall.beam([x, y, 0.3], [x, y + tall, 0.3], 0.34, 0.3, CREAM, 0.03);
        wall.beam([x - 3.2, y + tall * 0.5, 0.3], [x + 3.2, y + tall * 0.5, 0.3], 0.34, 0.3, CREAM, 0.03);
      }
    }
    block(wall, -21, -30, 1, 3.4, 60, 2.2, CREAM, 0.3);
  });

/** Ink that runs: black, wet and shining. `uHead` = how far it has come, along the second coordinate. */
function inkMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHead: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vW; varying vec2 vP; void main() { vP = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec2 vP; uniform float uHead;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        float across = abs(vP.x * 2.0 - 1.0);
        float edge = texture2D(uNoise, vec2(vP.x * 0.7, vP.y * 0.021)).g;
        float tongue = uHead - vP.y - 26.0 * across * across + (edge - 0.5) * 18.0;
        if (tongue < 0.0 || across > 0.82 + 0.3 * edge) discard;
        vec2 q = vec2(vP.x * 1.6, vP.y * 0.034 - uTime * 0.16);
        float a = texture2D(uNoise, q * 0.35).r, b = texture2D(uNoise, q * 1.1 + a * 0.3).g;
        vec2 slope = vec2(a - 0.5, b - 0.5) * 0.7;
        vec3 N = normalize(vec3(slope.x, 1.0, slope.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N);
        float fresnel = 0.16 + 0.84 * pow(1.0 - max(dot(N, V), 0.0), 2.6);
        vec3 c = vec3(0.016, 0.012, 0.045);
        c += hazeColor(R) * fresnel * 0.75 + uMoonColor * pow(max(dot(R, uMoonDir), 0.0), 26.0) * 0.9;
        // Violet where it is thin, and foam of letters nobody can read any more.
        c += vec3(0.3, 0.16, 0.85) * (smoothstep(0.6, 0.95, across) * 0.36 + smoothstep(9.0, 0.0, tongue) * 0.8);
        c += vec3(0.5, 0.44, 1.0) * smoothstep(0.66, 0.8, b) * smoothstep(0.35, 0.6, a) * 0.42;
        vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
        gl_FragColor = vec4(mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d) * 0.8), 1.0);
      }`,
  });
}

export interface Meadow {
  ground: RibbonPart[];
  /** The ink begins to run. */
  spill(): void;
}

/** The slope behind the library. `out`: where the way leaves the dome; `level`: height of the way there. */
export function behind(site: Site, { from, to }: Span, level: number): Meadow {
  const { path, rng } = site;
  const gate = { s: from + 344, x: 38 };
  /** The bed of the brook, from the door to the horizon. */
  const bed = (s: number): number => {
    const k = s - gate.s;
    return gate.x - 5 - 44 * smooth(0, 150, k) + 26 * Math.sin(k * 0.017) * smooth(60, 200, k);
  };
  const ground = (s: number, x: number): number => {
    const a = Math.abs(x);
    let h = -50 - 34 * smooth(from + 120, to + 420, s) + 5 * fbm(s * 0.012, 0, x * 0.013, 3);
    h += smooth(70, 300, a) * (26 + 44 * fbm(s * 0.006, 4, x * 0.006, 3)) + smooth(to + 160, to + 620, s) * 46;
    // The house stands on a terrace, and the brook has dug itself a bed.
    h += (-50 - h) * smooth(gate.s + 26, gate.s - 14, s) * smooth(6, 34, x);
    if (s > gate.s - 4) h -= 3.4 * smooth(17, 7, Math.abs(x - bed(s))) * smooth(gate.s - 4, gate.s + 12, s);
    return h;
  };
  const parts = ribbon(path, { from: from + 30, to: to + 640, step: 9, columns: COLUMNS.flatMap((x, i) => (i > 0 && Math.abs(x) < 70 ? [((COLUMNS[i - 1] as number) + x) / 2, x] : [x])), height: (s, x) => level + ground(s, x), tint: meadow });
  forest(site, from + 60, to + 330, ground, (s, x) => (x < 0 || s > gate.s + 50) && Math.abs(x - bed(Math.max(s, gate.s))) > 22 && Math.abs(x) > 16, 11);

  for (let s = from + 62, k = 0; s < gate.s - 36; s += 44, k++) site.put(wing(site), s, site.place(s, 64, -20, -Math.PI / 2 - 0.02 * k), { wide: true, cast: true });
  const house = finished(site.assets.clone('postern'));
  house.position.set(0, 0, 0);
  const holder = new THREE.Group();
  holder.applyMatrix4(site.place(gate.s, gate.x, -50.6, -0.34, 1.35));
  holder.add(house);
  site.stand(holder, gate.s, 24, 640, true);
  for (const side of [-1, 1]) {
    const p = new THREE.Vector3(side * 7.6, 12.6, 5).applyMatrix4(holder.matrix);
    site.lamp(p, '#ffb861', 44, 2, 0.12, 9);
  }

  // The brook.
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const cells = 6;
  let run = 0;
  let rows = 0;
  const last = new THREE.Vector3();
  for (let s = gate.s - 3; s < to + 560; s += 5) {
    const wide = 2.8 + 5.2 * smooth(0, 70, s - gate.s);
    const middle = s < gate.s + 14 ? gate.x - 3 + (bed(s) - gate.x + 3) * smooth(gate.s - 3, gate.s + 14, s) : bed(s);
    const p = site.point(s, middle, 0);
    if (rows > 0) run += p.distanceTo(last);
    last.copy(p);
    // It lies level from bank to bank.
    const high = Math.max(ground(s, middle), ground(s, middle - wide * 0.8), ground(s, middle + wide * 0.8)) + 0.9;
    for (let i = 0; i <= cells; i++) {
      const q = site.point(s, middle + ((i / cells) * 2 - 1) * wide, high);
      position.push(q.x, q.y, q.z);
      uv.push(i / cells, run);
    }
    rows++;
  }
  for (let j = 0; j + 1 < rows; j++) for (let i = 0; i < cells; i++) {
    const q = j * (cells + 1) + i;
    index.push(q, q + 1, q + cells + 1, q + 1, q + cells + 2, q + cells + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  const material = inkMaterial();
  const brook = new THREE.Mesh(geometry, material);
  brook.userData.own = true;
  site.stand(brook, gate.s, 700, 700);
  const head = material.uniforms.uHead as THREE.IUniform<number>;
  let flowing = false;
  site.each(from - 80, 1e6, (_t, _s, dt) => {
    if (flowing) head.value = Math.min(run + 60, head.value + dt * (30 + head.value * 0.42));
  });
  // Mist in the hollows and lights of the valley far away.
  const mist = Array.from({ length: 46 }, () => {
    const [s, x] = [rng.range(from + 120, to + 420), rng.range(-150, 150)];
    return { position: site.point(s, x, ground(s, x) + rng.range(3, 9)), size: rng.range(24, 50) };
  });
  site.mist(mist, '#8f9ff0', 0.3);
  for (let i = 0; i < 46; i++) {
    const [s, x] = [rng.range(to + 330, to + 520), rng.range(-170, 90)];
    site.halo(site.point(s, x, ground(s, x) + rng.range(4, 12)), rng.range(4, 8), rng.pick(['#ffb25a', '#ffd48a', '#ff9a4a']), 0.75);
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
