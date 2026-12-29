import * as THREE from 'three';

import { fbm, noise3, smooth } from '../core/noise';
import { emptyFrame, type FlightPath, type Frame } from '../core/path';
import { Random } from '../core/rng';
import type { Flight } from '../game/flight';
import type { Entity, Secret, Section } from '../game/types';
import type { Assets } from './assets';
import { type Glow, glowField } from './effects';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { Mesher, type Tone, tones } from './mesher';
import { cracks, STUFF } from './openings';
import { GLSL_NET, Pool, poolMaterial } from './pool';
import type { Post } from './post';
import { type Puff, puffGeometry, puffMaterial } from './puffs';
import { blendMood, type Mood } from './scenery';
import { Scatter, transform, transformAlong } from './scatter';
import type { Sky, SkyLook } from './sky';
import { dress, type Lamps, surface } from './surface';
import { slab } from './wall-kit';

/**
 * Secret passages: the doors that lead into them, the change from one world to the other, and the tunnels
 * themselves, each in its own theme. A tunnel is built bit by bit while the hero comes near its door.
 */

export type Theme = Secret['theme'];

/** Dark and bright colour of the light of a theme. */
const LIGHT: Readonly<Record<Theme, readonly [string, string]>> = {
  crystal: ['#9a4cff', '#ffb0f8'],
  grotto: ['#0fa8e8', '#a8fff0'],
  cellar: ['#ff8a2a', '#ffe6a8'],
  cloud: ['#7a9cff', '#f4f8ff'],
};

// ---------------------------------------------------------------------------------- door

const DOOR = 3.1;
let whirl: THREE.ShaderMaterial | null = null;

function whirlMaterial(): THREE.ShaderMaterial {
  whirl ??= new THREE.ShaderMaterial({
    uniforms: { ...shared(), uOpen: { value: 0 }, uNear: { value: 0 }, uDark: { value: new THREE.Color() }, uBright: { value: new THREE.Color() } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW; void main() { vP = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      uniform float uOpen, uNear; uniform vec3 uDark, uBright;
      void main() {
        // The disc fills the inner part of the card, its light the rest.
        float r = length(vP) * 2.1 / max(uOpen, 0.001), a = atan(vP.y, vP.x) / 6.2831853;
        float d = distance(vW, cameraPosition);
        vec3 c = uBright * pow(max(1.0 - length(vP), 0.0), 3.0) * 0.5 * uOpen;
        float cover = 0.0;
        if (r < 1.12) {
          float deep = log(r + 0.03);
          float arm = a * 3.0 + deep * 0.85 - uTime * 0.32;
          float n1 = texture2D(uNoise, vec2(arm, deep * 0.35 + uTime * 0.21)).r;
          float n2 = texture2D(uNoise, vec2(arm * 2.0 + 0.4, deep * 0.8 + uTime * 0.36)).g;
          float swirl = smoothstep(0.32, 0.8, n1 * 0.65 + n2 * 0.45);
          vec3 inner = mix(uDark * 0.16, uDark * 0.95, swirl) + uBright * pow(swirl, 3.0) * 0.6;
          // Light at the far end, and stars that come flying out of it.
          inner += uBright * exp(-r * r * 7.0) * (0.9 + 0.8 * uNear);
          vec2 cell = vec2(floor((a + deep * 0.05) * 46.0), floor(deep * 5.0 + uTime * 1.9));
          float star = hash12(cell);
          vec2 f = vec2(fract((a + deep * 0.05) * 46.0), fract(deep * 5.0 + uTime * 1.9)) - 0.5;
          inner += (uBright + 0.4) * step(0.9, star) * smoothstep(0.42, 0.0, length(f)) * 1.6;
          float edge = r + (n2 - 0.5) * 0.12;
          float ring = smoothstep(0.17, 0.0, abs(edge - 0.93));
          cover = smoothstep(1.02, 0.93, edge);
          c = mix(c, inner, cover) + uBright * ring * (0.85 + 0.25 * sin(uTime * 3.0));
        }
        vec3 ray = normalize(vW - cameraPosition);
        float haze = 1.0 - 0.5 * hazeAmount(cameraPosition, ray, d);
        gl_FragColor = vec4(c * haze * (1.0 + uNear * 0.5), cover * 0.97);
      }`,
    // Light on top of what it covers.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  return whirl;
}

/** The way into a secret passage: a whirl of light in a ring of crystals; sealed ones are closed in front. */
export class Portal {
  readonly group = new THREE.Group();
  private readonly crown = new THREE.Group();
  private near = 0;
  private open = 0;
  /** Seconds since it has shut, or -1. */
  private shut = -1;

  constructor(
    readonly e: Entity,
    private readonly theme: Theme,
    cave: boolean,
  ) {
    const [dark, bright] = tones(...LIGHT[theme]) as [Tone, Tone];
    const size = DOOR * 2.1;
    const card = new THREE.PlaneGeometry(size * 2, size * 2);
    const uv = card.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 - 1, uv.getY(i) * 2 - 1);
    const material = whirlMaterial();
    const mesh = new THREE.Mesh(card, material);
    mesh.renderOrder = 23;
    mesh.onBeforeRender = () => {
      const u = material.uniforms as Record<string, THREE.IUniform>;
      (u.uDark as THREE.IUniform<THREE.Color>).value.copy(dark);
      (u.uBright as THREE.IUniform<THREE.Color>).value.copy(bright);
      (u.uNear as THREE.IUniform).value = this.near;
      (u.uOpen as THREE.IUniform).value = this.open;
      material.uniformsNeedUpdate = true;
    };
    this.group.add(mesh, this.crown);
    const rng = new Random(`door${e.id}`);
    const gems = new Mesher();
    const stones = new Mesher();
    const count = 15;
    for (let i = 0; i < count; i++) {
      const a = ((i + rng.range(-0.3, 0.3)) / count) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const r = DOOR + 0.05;
      stones.ball(cos * (r + 0.35), sin * (r + 0.35), -0.1, [rng.range(0.4, 0.75), rng.range(0.4, 0.7), 0.5], STONE[i % 2] as Tone, 7, 5);
      for (let k = 0; k < 2; k++) gems.crystal([cos * r, sin * r, 0.1 * k], [cos + rng.range(-0.5, 0.5), sin + rng.range(-0.5, 0.5), rng.range(0.1, 0.7)], rng.range(0.7, 1.7), rng.range(0.16, 0.32), 5, dark, bright, a, 0.5);
    }
    const add = (m: Mesher, stuff: THREE.Material, parent: THREE.Object3D = this.crown): void => {
      if (!m.empty) parent.add(new THREE.Mesh(m.geometry(), stuff));
    };
    add(gems, STUFF.crystal());
    add(stones, STUFF.rock(cave));
    if (e.needs === 'dash') {
      // Thin rock with light in its cracks.
      const crust = new Mesher();
      const seed = e.id;
      slab(crust, { left: -4, right: 4, bottom: -4, top: 4, w: 4, h: 4 }, seed, {
        gap: (x, y) => DOOR + 0.25 - Math.hypot(x, y) + 0.35 * (noise3(x * 0.9 + seed, y * 0.9, 1) - 0.5),
        step: 0.42,
        back: 0,
        relief: (x, y, gap) => 0.35 + 0.5 * Math.sqrt(Math.max(0, Math.min(1, gap / 3))) + fbm(x * 0.7, y * 0.7, seed, 2) * 0.3,
        tone: (x, y) => rockTone.copy(STONE[0] as Tone).lerp(STONE[1] as Tone, noise3(x * 0.8, y * 0.8, seed)),
      });
      add(crust, STUFF.rock(cave), this.group);
      const light = cracks(0, 0, DOOR + 0.2, 1.05, rng.next());
      this.group.add(light);
    } else if (e.needs === 'turbo') {
      const plug = new Mesher();
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4;
        const r = Math.sqrt(i / 17) * DOOR * 0.92;
        const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
        plug.crystal([x * 0.75, y * 0.75, -0.2], [x * 0.32, y * 0.32, 1.7], rng.range(1.5, 2.6) * (1.15 - (r / DOOR) * 0.3), rng.range(0.5, 0.8), 6, dark, bright, a, 0.35);
      }
      add(plug, STUFF.crystal(), this.group);
    }
  }

  get tone(): readonly [string, string] {
    return LIGHT[this.theme];
  }

  /** The hero has flown by, or had not the strength for a sealed one: it closes. True the first time. */
  close(): boolean {
    if (this.shut >= 0) return false;
    this.shut = 0;
    return true;
  }

  /** `age`: seconds since the echo has found it; `ahead`: distance to the hero. */
  update(dt: number, t: number, age: number, ahead: number): void {
    const k = Math.min(1, age / 0.75);
    if (this.shut >= 0) {
      this.shut += dt;
      this.group.scale.setScalar(Math.max(0.001, 1 - (this.shut / 0.22) ** 2));
      this.group.visible = this.shut < 0.22;
    }
    // It springs open a little too far and settles.
    const spring = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
    this.open = Math.max(0.001, spring) * (1 + 0.025 * Math.sin(t * 2.6));
    this.near = smooth(26, 4, ahead);
    this.crown.scale.setScalar(Math.max(0.001, Math.min(1.05, spring)));
    this.crown.rotation.z = t * 0.05;
  }
}
const STONE = tones('#8a80a8', '#5f5c88');
const rockTone = new THREE.Color();

// --------------------------------------------------------------------------- from here to there

/** Light that fills the picture for a moment and opens around the hero. */
export class Iris {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = { ...shared(), uT: { value: 1 }, uCentre: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uDark: { value: new THREE.Color() }, uBright: { value: new THREE.Color() }, uPower: { value: 1 } };
  private age = 9;
  private readonly p = new THREE.Vector3();

  constructor(private readonly gentle: boolean) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform float uT, uAspect, uPower, uTime; uniform vec2 uCentre; uniform vec3 uDark, uBright; uniform sampler2D uNoise;
          void main() {
            vec2 p = (vP - uCentre) * vec2(uAspect, 1.0);
            float r = length(p), a = atan(p.y, p.x) / 6.2831853;
            float n = texture2D(uNoise, vec2(a * 2.0 + r * 0.25 - uT * 0.5, r * 0.22 - uT * 0.7)).r;
            float n2 = texture2D(uNoise, vec2(a * 5.0 - r * 0.3 + uT, r * 0.5 - uT)).g;
            float hole = uT * uT * (3.0 - 2.0 * uT) * 3.1 - 0.35;
            float edge = r + (n - 0.5) * 0.55 - hole;
            float cover = smoothstep(-0.12, 0.3, edge);
            float ring = exp(-abs(edge) * 7.0) * (1.0 - uT);
            float rays = smoothstep(0.35, 0.85, n * 0.6 + n2 * 0.5);
            vec3 c = mix(uDark * 0.6, uBright * 1.05, 0.35 + 0.65 * rays * exp(-r * 0.4)) * uPower;
            float spark = smoothstep(0.75, 0.95, n2) * exp(-abs(edge) * 3.0) * (1.0 - uT);
            gl_FragColor = vec4(c + uBright * (ring * 1.3 + spark * 1.6) * uPower, clamp(cover + ring * 0.7 + spark, 0.0, 1.0));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 200;
    this.mesh.visible = false;
  }

  fire(theme: Theme): void {
    const [dark, bright] = LIGHT[theme];
    this.uniforms.uDark.value.set(dark);
    this.uniforms.uBright.value.set(bright);
    this.uniforms.uPower.value = this.gentle ? 0.42 : 0.8;
    this.age = 0;
    this.mesh.visible = true;
  }

  /** `hero`: where the light opens. */
  update(dt: number, camera: THREE.PerspectiveCamera, hero: THREE.Vector3): void {
    if (!this.mesh.visible) return;
    this.age += dt;
    this.uniforms.uT.value = Math.min(1, this.age / 0.85);
    this.p.copy(hero).project(camera);
    this.uniforms.uCentre.value.set(THREE.MathUtils.clamp(this.p.x, -0.6, 0.6), THREE.MathUtils.clamp(this.p.y, -0.6, 0.6));
    this.uniforms.uAspect.value = camera.aspect;
    if (this.age > 0.85) this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// ------------------------------------------------------------------------------- the light

const inside = (over: Partial<Mood>): Mood => ({ ambientTop: '#6a5aa8', ambientBottom: '#1d1a4a', moon: '#8fa8ff', moonPower: 0, hazeLow: '#3a2a6e', hazeHigh: '#3a2a6e', hazeMoon: '#000000', haze: 0.011, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.22, ...over });
const MOODS: Readonly<Record<Theme, Mood>> = {
  crystal: inside({ ambientTop: '#8a5ad0', ambientBottom: '#34206a', hazeLow: '#5a2aa8', hazeHigh: '#4a2496' }),
  grotto: inside({ ambientTop: '#2f86c4', ambientBottom: '#0c3c5c', hazeLow: '#0c5a9a', hazeHigh: '#0a3c7a', haze: 0.0105 }),
  cellar: inside({ ambientTop: '#94684c', ambientBottom: '#4c2f2a', hazeLow: '#4a2418', hazeHigh: '#38190f', haze: 0.0115, exposure: 1.16 }),
  cloud: inside({ ambientTop: '#4358ac', ambientBottom: '#262c70', moon: '#dfe8ff', moonPower: 1.25, hazeLow: '#22338a', hazeHigh: '#111954', hazeMoon: '#5670c8', haze: 0.0042, exposure: 1.1 }),
};
const CLOUD_SKY: SkyLook = { zenith: '#060a2e', middle: '#131f68', horizon: '#263c98', milky: '#b8a8ff', auroraA: '#7dffd8', auroraB: '#b48aff', aurora: 0.55, stars: 1.3, clouds: 0.25, moonSize: 0.13 };

/** Everything the light of a place consists of, to put it back exactly. */
class Memory {
  private readonly colors: [THREE.Color, THREE.Color][];
  private readonly haze = new THREE.Vector4();
  private readonly moon = new THREE.Vector3();
  private readonly clear = new THREE.Color();
  private exposure = 1;
  private sky = true;
  private readonly look: [THREE.IUniform, unknown][] = [];

  constructor(
    private readonly post: Post,
    private readonly dome: Sky,
    private readonly background: THREE.Color,
  ) {
    this.colors = [G.uAmbientTop, G.uAmbientBottom, G.uMoonColor, G.uHazeLow, G.uHazeHigh, G.uHazeMoon].map((u) => [u.value, u.value.clone()]);
  }

  keep(): void {
    for (const [now, kept] of this.colors) kept.copy(now);
    this.haze.copy(G.uHaze.value);
    this.moon.copy(G.uMoonDir.value);
    this.clear.copy(this.background);
    this.exposure = this.post.settings.exposure;
    this.sky = this.dome.mesh.visible;
    this.look.length = 0;
    for (const name of ['uZenith', 'uMiddle', 'uHorizon', 'uMilky', 'uAuroraA', 'uAuroraB', 'uAurora', 'uStars', 'uClouds', 'uMoonSize']) {
      const u = this.dome.mesh.material.uniforms[name] as THREE.IUniform;
      this.look.push([u, u.value instanceof THREE.Color ? u.value.clone() : u.value]);
    }
  }

  restore(): void {
    for (const [now, kept] of this.colors) now.copy(kept);
    G.uHaze.value.copy(this.haze);
    G.uMoonDir.value.copy(this.moon);
    this.background.copy(this.clear);
    this.post.settings.exposure = this.exposure;
    this.dome.mesh.visible = this.sky;
    for (const [u, value] of this.look) {
      if (u.value instanceof THREE.Color) u.value.copy(value as THREE.Color);
      else u.value = value;
    }
  }
}

// ------------------------------------------------------------------------------- the tunnel

export interface BurrowContext {
  assets: Assets;
  path: FlightPath;
  sections: readonly Section[];
  theme: Theme;
  lamps: Lamps;
  post: Post;
  sky: Sky;
  /** Colour behind everything. */
  background: THREE.Color;
  quality: { density: number };
}

const AROUND = 52;
const STEP = 1.5;
const CHUNK = 45;

interface Style {
  /** Room between the corridor and the rock: at the sides, above, below. */
  side: number;
  up: number;
  down: number;
  colors: readonly [string, string];
  vein: string;
}
const STYLES: Readonly<Record<Theme, Style>> = {
  crystal: { side: 3.4, up: 3.4, down: 2.6, colors: ['#a07ad0', '#5a4aa4'], vein: '#ff7af0' },
  grotto: { side: 3.6, up: 3.6, down: 2.8, colors: ['#6aa4c8', '#34649c'], vein: '#3affd8' },
  cellar: { side: 2.6, up: 3.2, down: 2.0, colors: ['#c8a088', '#94705f'], vein: '#000000' },
  cloud: { side: 5, up: 6, down: 5, colors: ['#ffffff', '#ffffff'], vein: '#000000' },
};

export class Burrow {
  readonly group = new THREE.Group();
  readonly theme: Theme;
  private readonly rng: Random;
  private readonly frame: Frame = emptyFrame();
  private readonly walls: { mesh: THREE.Mesh; start: number; end: number }[] = [];
  private readonly glows: Glow[] = [];
  private readonly scatter: Scatter;
  private readonly memory: Memory;
  private readonly length: number;
  private readonly steps: Generator<void>;
  private readonly rock: THREE.ShaderMaterial;
  private water: Pool | null = null;
  private puffs: Puffs | null = null;
  private done = false;
  active = false;

  constructor(private readonly c: BurrowContext) {
    this.theme = c.theme;
    this.rng = new Random(`burrow-${c.theme}`);
    this.length = c.path.length;
    this.group.visible = false;
    this.scatter = new Scatter(c.assets, 60, 260, 110);
    this.group.add(this.scatter.group);
    this.memory = new Memory(c.post, c.sky, c.background);
    this.rock = c.theme === 'cellar' ? surface('stone', 'burrow') : surface('rock', `cave-${c.theme}`);
    const vein = this.rock.uniforms.uVein as THREE.IUniform<THREE.Color> | undefined;
    vein?.value.set(STYLES[c.theme].vein);
    this.warm();
    this.steps = this.construct();
  }

  /** The materials have to be compiled before the flight, so there is a tiny piece of each from the start. */
  private warm(): void {
    const dot = new THREE.PlaneGeometry(0.01, 0.01);
    dot.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    // Water and clouds have no normals, and that makes another program of the same material.
    const bare = new THREE.PlaneGeometry(0.01, 0.01).deleteAttribute('normal');
    const add = (material: THREE.Material, copies = false, shape: THREE.BufferGeometry = dot): void => {
      const mesh = copies ? new THREE.InstancedMesh(shape, material, 1) : new THREE.Mesh(shape, material);
      if (mesh instanceof THREE.InstancedMesh) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
      mesh.visible = false;
      this.group.add(mesh);
    };
    if (this.theme !== 'cloud') add(this.rock);
    if (this.theme === 'grotto') {
      add(caustics());
      add(poolMaterial(), false, bare);
    }
    if (this.theme === 'cloud') add(moonlit(), false, bare);
    for (const name of this.theme === 'cellar' ? ['wood', 'metal', 'glow', 'cloth', 'stone', 'merged'] : this.theme === 'cloud' ? [] : ['rock', 'crystal', 'skin', 'cap', 'glow', 'merged']) add(surface(name), true);
  }

  /** Builds a little more. Call it once for each picture while the hero comes near. */
  build(all = false): void {
    if (this.done) return;
    do {
      if (this.steps.next().done) this.done = true;
    } while (all && !this.done);
  }

  /** The hero has gone through the door. */
  enter(): void {
    this.build(true);
    this.memory.keep();
    this.active = true;
    this.group.visible = true;
    const { post, sky, background, path } = this.c;
    blendMood(MOODS[this.theme], 1, post);
    background.copy(G.uHazeLow.value);
    sky.mesh.visible = this.theme === 'cloud';
    if (this.theme === 'cloud') {
      sky.look(CLOUD_SKY);
      const heading = path.heading(this.length * 0.5);
      G.uMoonDir.value.set(Math.sin(heading) * 0.96, 0.27, -Math.cos(heading) * 0.96).normalize();
    }
    G.uShadowOn.value = 0;
  }

  /** Everything is again as it was before. */
  leave(): void {
    this.active = false;
    this.group.visible = false;
    this.memory.restore();
  }

  update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    const { s } = flight;
    this.scatter.update(s);
    for (const wall of this.walls) wall.mesh.visible = wall.end > s - 30 && wall.start < s + 230;
    this.puffs?.update(dt, camera);
    if (this.water && Math.random() < dt * 5) {
      // Drops fall from the stalactites.
      const at = Math.min(this.length, s + 9 + Math.random() * 34);
      const f = this.c.path.frame(at, this.frame);
      const x = (Math.random() * 2 - 1) * (f.width + 1.5);
      this.water.drop(f.px + f.rx * x, f.pz + f.rz * x, 0.5 + Math.random() * 0.5);
    }
  }

  dispose(): void {
    if (this.active) this.leave();
    this.scatter.dispose();
    this.water?.dispose();
    this.group.traverse((node) => {
      if (node instanceof THREE.InstancedMesh) node.dispose();
    });
  }

  // -------------------------------------------------------------------------- construction

  private at(s: number, x: number, y: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.c.path.point(s, x, y, p);
    return p;
  }

  /** Distance from the middle to the rock in a direction (0 = right, up = 90°). */
  private wall(s: number, angle: number): number {
    const f = this.c.path.frame(s, this.frame);
    const style = STYLES[this.theme];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    // The ends are closed.
    const closed = Math.min(smooth(-9, 3, s), smooth(this.length + 26, this.length + 8, s));
    if (this.theme === 'cellar') {
      // A vault: flat floor, upright walls, a round ceiling.
      const a = f.width + style.side;
      const floor = f.height + style.down;
      const spring = f.height * 0.25;
      const rise = f.height + style.up - spring;
      let r = Math.min(a / Math.max(1e-4, Math.abs(cos)), sin < 0 ? floor / -sin : Infinity);
      if (r * sin > spring) {
        // On the ellipse above the walls.
        const [p, q] = [(cos / a) ** 2 + (sin / rise) ** 2, (-2 * spring * sin) / rise ** 2];
        r = (-q + Math.sqrt(q * q - 4 * p * ((spring / rise) ** 2 - 1))) / (2 * p);
      }
      const at = ((s % 14) + 14) % 14;
      const rib = at < 1.9 && sin > -0.55 ? 0.5 : 0;
      return (r - rib + 0.12 * fbm(cos * 4, sin * 4, s * 0.15, 2)) * Math.max(0.02, closed);
    }
    const a = f.width + style.side;
    const b = f.height + (sin > 0 ? style.up : style.down);
    let r = 1 / (Math.abs(cos / a) ** 2.5 + Math.abs(sin / b) ** 2.5) ** 0.4;
    r *= 1 + 0.2 * (0.5 + 0.9 * fbm(cos * 2.2 + s * 0.05, sin * 2.2, s * 0.024 + 9, 2));
    r += 1.0 * (0.4 + 0.8 * fbm(cos * 5 + 3, sin * 5, s * 0.09, 3));
    return Math.max(0.05, r * closed);
  }

  private *construct(): Generator<void> {
    if (this.theme === 'cloud') {
      yield* this.clouds();
      return;
    }
    for (let start = -10; start < this.length + 26; start += CHUNK) {
      yield* this.tube(start, Math.min(this.length + 26, start + CHUNK));
      yield;
    }
    this.joinNormals();
    yield;
    if (this.theme === 'crystal') yield* this.treasury();
    else if (this.theme === 'grotto') yield* this.pool();
    else yield* this.vault();
    this.scatter.build(undefined, false);
    yield;
    this.halos();
  }

  private *tube(start: number, end: number): Generator<void> {
    const { path } = this.c;
    const rows = Math.ceil((end - start) / STEP);
    const n = AROUND + 1;
    const position = new Float32Array((rows + 1) * n * 3);
    const color = new Float32Array((rows + 1) * n * 3);
    const uv = new Float32Array((rows + 1) * n * 2);
    const [one, two] = tones(...STYLES[this.theme].colors) as [Tone, Tone];
    const tone = new THREE.Color();
    const p = new THREE.Vector3();
    const cellar = this.theme === 'cellar';
    for (let j = 0; j <= rows; j++) {
      if (j % 6 === 5) yield;
      const s = start + j * STEP;
      let run = 0;
      let [lastX, lastY] = [0, 0];
      for (let i = 0; i <= AROUND; i++) {
        const angle = (i / AROUND) * Math.PI * 2 - Math.PI / 2;
        const r = this.wall(s, angle);
        const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
        if (i > 0) run += Math.hypot(x - lastX, y - lastY);
        [lastX, lastY] = [x, y];
        path.point(s, x, y, p);
        const k = j * n + i;
        position.set([p.x, p.y, p.z], k * 3);
        uv.set([s, -run], k * 2);
        const mix = noise3(p.x * 0.08, p.y * 0.08, p.z * 0.08);
        tone.copy(one).lerp(two, cellar ? mix * 0.8 : mix);
        const deep = cellar ? 0.25 * noise3(s * 0.7, run * 0.7, 1) + (((s % 14) + 14) % 14 < 1.9 ? -0.12 : 0.06) : 0.45 * smooth(-0.1, 0.6, fbm(Math.cos(angle) * 5 + 3, Math.sin(angle) * 5, s * 0.09, 3));
        // Darker in the hollows and near the floor.
        tone.multiplyScalar((1.02 - deep) * (0.82 + 0.18 * smooth(-1, 0.2, Math.sin(angle))));
        color.set([tone.r, tone.g, tone.b], k * 3);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < AROUND; i++) {
        const a = j * n + i;
        index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const normal = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let j = 0; j <= rows; j++) {
      va.fromBufferAttribute(normal, j * n).add(vb.fromBufferAttribute(normal, j * n + AROUND)).normalize();
      normal.setXYZ(j * n, va.x, va.y, va.z);
      normal.setXYZ(j * n + AROUND, va.x, va.y, va.z);
    }
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.rock);
    if (this.theme === 'grotto') {
      const light = new THREE.Mesh(g, caustics());
      light.renderOrder = 5;
      mesh.add(light);
    }
    this.walls.push({ mesh, start, end });
    this.group.add(mesh);
  }

  /** The borders between two stretches must not be seen. */
  private joinNormals(): void {
    for (let w = 1; w < this.walls.length; w++) {
      const before = (this.walls[w - 1] as { mesh: THREE.Mesh }).mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const after = (this.walls[w] as { mesh: THREE.Mesh }).mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const offset = before.count - AROUND - 1;
      for (let i = 0; i <= AROUND; i++) {
        va.fromBufferAttribute(before, offset + i).add(vb.fromBufferAttribute(after, i)).normalize();
        before.setXYZ(offset + i, va.x, va.y, va.z);
        after.setXYZ(i, va.x, va.y, va.z);
      }
    }
  }

  /** How far something may stand out from the rock at an angle. */
  private room(s: number, angle: number): number {
    const r = this.wall(s, angle);
    const f = this.c.path.frame(s, this.frame);
    const free = Math.min((f.width + 0.3) / Math.max(1e-3, Math.abs(Math.cos(angle))), (f.height + 0.3) / Math.max(1e-3, Math.abs(Math.sin(angle))));
    return Math.max(0, r - free);
  }

  private onWall(s: number, angle: number, sink = 0.25): { p: THREE.Vector3; out: THREE.Vector3 } {
    const r = this.wall(s, angle) + sink;
    const p = this.at(s, Math.cos(angle) * r, Math.sin(angle) * r);
    return { p, out: this.at(s, 0, 0).sub(p).normalize() };
  }

  /** A model that grows out of the rock, as large as the room allows. */
  private grow(model: string, tall: number, s: number, angle: number, want: number, color?: THREE.Color, upright = 0): number {
    const size = Math.min(want, (this.room(s, angle) + 0.2) / tall);
    if (size < 0.12) return 0;
    const { p, out } = this.onWall(s, angle);
    if (upright > 0) out.lerp(va.set(0, 1, 0), upright).normalize();
    this.scatter.add(model, s, transformAlong(p.x, p.y, p.z, out, this.rng.range(0, 6.3), size), color ? { color } : {});
    return size;
  }

  private lamp(p: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power: number, flicker: number, halo: number): void {
    const tone = new THREE.Color(color);
    this.c.lamps.add({ position: p, color: tone.clone().multiplyScalar(power), radius, flicker });
    if (halo > 0) this.glows.push({ position: p, size: halo, color: tone.multiplyScalar(0.7) });
  }

  private halos(): void {
    // In stretches, so that they are culled with the rest.
    const groups = new Map<number, Glow[]>();
    for (const glow of this.glows) {
      const key = Math.round(glow.position.x / 90) * 1000 + Math.round(glow.position.z / 90);
      groups.set(key, [...(groups.get(key) ?? []), glow]);
    }
    for (const list of groups.values()) this.group.add(glowField(list));
    // Tiny lights that blink on the walls: treasure everywhere.
    const stars: Glow[] = [];
    const { rng } = this;
    const palette = tones(...LIGHT[this.theme], '#ffffff', '#ffe08a');
    for (let s = 0; s < this.length; s += this.theme === 'cellar' ? 5 : 1.6) {
      const { p, out } = this.onWall(s, rng.range(0, Math.PI * 2), -0.15);
      stars.push({ position: p.addScaledVector(out, 0.1), size: rng.range(0.25, 0.7), color: (rng.pick(palette) as Tone).clone(), blink: 1 });
    }
    this.group.add(glowField(stars, 1));
  }

  private *treasury(): Generator<void> {
    const { rng } = this;
    const colors = tones('#ff6ae8', '#b46bff', '#6a9cff', '#5affe8', '#ffd06a');
    let side = 1;
    for (let s = 2; s < this.length + 14; s += 1.25) {
      const color = rng.pick(colors) as Tone;
      const angle = rng.range(0, Math.PI * 2);
      const [model, tall] = rng.pick([['crystal_a', 3], ['crystal_b', 5.5], ['crystal_c', 8.8], ['crystal_d', 1.3]] as const);
      this.grow(model, tall, s, angle, rng.range(0.45, 1.05), color.clone());
      if (rng.chance(0.4)) this.grow('crystal_d', 1.3, s + 0.5, rng.range(0, 6.3), rng.range(0.6, 1.4), (rng.pick(colors) as Tone).clone());
      if (Math.floor(s / 13) !== Math.floor((s + 1.25) / 13)) {
        side = -side;
        const a = -Math.PI / 2 + side * rng.range(0.7, 2.2);
        const main = rng.pick(colors) as Tone;
        const size = this.grow('crystal_b', 5.5, s, a, 1.1, main.clone());
        const { p, out } = this.onWall(s, a);
        this.lamp(p.addScaledVector(out, 1 + 3 * size), main, 20, 1.5, 0.1, 6);
        yield;
      }
    }
  }

  /** Where the rock comes out of the water on one side (-1 = left), across the way; `y`: height of the surface. */
  private shore(s: number, side: number, y: number): number {
    let [low, high] = [-Math.PI / 2, 0];
    for (let i = 0; i < 12; i++) {
      const middle = (low + high) / 2;
      const r = this.wall(s, side > 0 ? middle : Math.PI - middle);
      if (r * Math.sin(middle) < y) low = middle;
      else high = middle;
    }
    return side * this.wall(s, side > 0 ? high : Math.PI - high) * Math.cos(high);
  }

  private *pool(): Generator<void> {
    const { rng, c } = this;
    const { path } = c;
    // Closer together at the shores, whose line follows the rock.
    const across = [0, 0.04, 0.1, 0.22, 0.5, 0.78, 0.9, 0.96, 1];
    const cols = across.length - 1;
    const position: number[] = [];
    const depth: number[] = [];
    const index: number[] = [];
    const rows = Math.ceil((this.length + 30) / STEP);
    const p = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      if (j % 40 === 39) yield;
      const s = -8 + j * STEP;
      const f = path.frame(s, this.frame);
      const y = -(f.height + 1);
      const floor = f.py + y * f.uy;
      const [left, right] = [this.shore(s, -1, y), this.shore(s, 1, y)];
      for (let i = 0; i <= cols; i++) {
        // A little into the rock, so that no gap opens between them.
        const x = left - 0.5 + (right - left + 1) * (across[i] as number);
        path.point(s, x, 0, p);
        position.push(p.x, floor, p.z);
        depth.push(Math.max(0, Math.min(x - left, right - x) * 2));
        if (i < cols && j < rows) {
          const q = j * (cols + 1) + i;
          index.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    g.setIndex(index);
    g.computeBoundingSphere();
    this.water = new Pool(g);
    this.group.add(this.water.mesh);
    yield;
    const colors = tones('#3affd8', '#4fb0ff', '#8f8bff', '#a8fff0');
    let side = 1;
    for (let s = 2; s < this.length + 14; s += 1.7) {
      const angle = Math.PI / 2 + rng.range(-1, 1);
      const long = Math.min(rng.range(1.2, 3), this.room(s, angle) + 0.2);
      if (long > 0.8) {
        // Where the ceiling slants its broad top has to go deeper into the rock.
        const sink = 0.45 + 0.4 * long * Math.abs(angle - Math.PI / 2);
        const { p: at } = this.onWall(s, angle, sink);
        this.scatter.add('stalactite_a', s, transform(at.x, at.y, at.z, rng.range(0, 6.3), [long / 4.6, (long + sink * Math.sin(angle)) / 6.5, long / 4.6]));
      }
      const low = -Math.PI / 2 + rng.pick([-1, 1]) * rng.range(0.75, 1.35);
      if (rng.chance(0.5)) this.grow(rng.pick(['mushroom_a', 'mushroom_b', 'mushroom_c']), 5, s, low, rng.range(0.3, 0.7), (rng.pick(colors) as Tone).clone(), 0.6);
      if (rng.chance(0.35)) this.grow('crystal_d', 1.3, s, rng.range(0, 6.3), rng.range(0.7, 1.5), (rng.pick(colors) as Tone).clone());
      if (Math.floor(s / 15) !== Math.floor((s + 1.7) / 15)) {
        side = -side;
        const a = -Math.PI / 2 + side * rng.range(1.0, 1.7);
        const main = rng.pick(colors) as Tone;
        const size = this.grow('crystal_b', 5.5, s, a, 0.9, main.clone());
        const { p: at, out } = this.onWall(s, a);
        this.lamp(at.addScaledVector(out, 1 + 3 * size), main, 22, 1.35, 0.14, 6.5);
        yield;
      }
    }
  }

  private *vault(): Generator<void> {
    const { rng, c } = this;
    const { path, assets } = c;
    stock(assets);
    yield;
    const barrel = assets.has('barrel') ? 'barrel' : 'burrow_barrel';
    const own = new THREE.Box3().setFromObject(assets.get(barrel)).getSize(new THREE.Vector3());
    const size = 2.16 / Math.max(own.x, own.y);
    // They lie, whichever way the model is made, and show their round ends to the player.
    const lay = (at: number, x: number, y: number): void => {
      const p = this.at(at, x, y);
      const heading = -path.heading(at);
      this.scatter.add(barrel, at, own.x > own.y ? transform(p.x, p.y, p.z, heading + Math.PI / 2, size) : transform(p.x, p.y, p.z, heading, size, Math.PI / 2));
    };
    for (let s = 5; s < this.length + 12; s += 14) {
      const f = path.frame(s, this.frame);
      const floor = -(f.height + STYLES.cellar.down) + 0.05;
      const heading = -path.heading(s);
      for (const side of [-1, 1]) {
        const x = side * (f.width + STYLES.cellar.side - 1.15);
        const kind = rng.next();

        if (kind < 0.62) {
          const count = 2 + rng.int(0, 1);
          for (let i = 0; i < count; i++) {
            const at = s + 3 + i * 3.1;
            const y = floor + 0.95;
            lay(at, x, y);
            if (i > 0 && rng.chance(0.6)) lay(at - 1.55, x, y + 1.75);
          }
        } else {
          const p = this.at(s + 6, x, floor + 0.05);
          this.scatter.add('burrow_shelf', s + 6, transform(p.x, p.y, p.z, heading - side * (Math.PI / 2), 1));
        }
        // A bracket with candles at every other rib.
        if (Math.round(s / 14 + (side > 0 ? 0 : 1)) % 2 === 0) {
          const at = s - 4.1;
          const y = f.height * 0.18;
          const q = this.at(at, side * (f.width + STYLES.cellar.side - 0.55), y);
          this.scatter.add('burrow_candles', at, transform(q.x, q.y, q.z, heading - side * (Math.PI / 2), 1.25));
          this.lamp(q.clone().addScaledVector(this.at(at, 0, y).sub(q).normalize(), 1.1).add(va.set(0, 1.0, 0)), '#ffae5a', 20, 1.7, 0.28, 5);
        }
      }
      if (rng.chance(0.7)) {
        const y = f.height + STYLES.cellar.up;
        const p = this.at(s + 7, 0, y);
        this.scatter.add('burrow_lamp', s + 7, transform(p.x, p.y, p.z, heading, 1));
        this.lamp(p.clone().add(va.set(0, -2.1, 0)), '#ffb866', 18, 1.1, 0.2, 4);
      }
      yield;
    }
  }

  private *clouds(): Generator<void> {
    const { rng, c } = this;
    const { path } = c;
    const puffs: Puff[] = [];
    const dense = Math.max(0.6, Math.min(1.2, c.quality.density));
    for (let s = -14; s < this.length + 60; s += 5.2 / dense) {
      const f = path.frame(Math.min(s, this.length), this.frame);
      for (let k = 0; k < 4; k++) {
        // Thick below and at the sides, open to the stars above.
        const angle = -Math.PI / 2 + (rng.next() + rng.next() - 1) * (rng.chance(0.25) ? 3.1 : 2.2);
        const size = rng.range(4.5, 8);
        const r = Math.min((f.width + 1) / Math.max(1e-3, Math.abs(Math.cos(angle))), (f.height + 1) / Math.max(1e-3, Math.abs(Math.sin(angle)))) + size * rng.range(0.72, 1.35);
        const at = Math.min(s, this.length);
        const p = this.at(at, Math.cos(angle) * r, Math.sin(angle) * r);
        if (s > this.length) p.add(va.set(this.frame.tx, this.frame.ty, this.frame.tz).multiplyScalar(s - this.length));
        puffs.push({ p, size });
      }
      if (Math.round(s) % 9 === 0) yield;
    }
    // What stands in the way grows out of a small cloud.
    this.c.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'post') continue;
        const at = (path.starts[i] as number) + spawn.at;
        const { height } = path.frame(at, this.frame);
        const y = spawn.bottom === undefined ? -height - 2.4 : height + 3.6;
        for (const [dx, dz, size] of [[-1.5, 0.8, 2.6], [1.5, 0.4, 2.8], [0, -1.6, 3.2], [0.2, 1.5, 2.3]] as const) puffs.push({ p: this.at(at - dz, spawn.x + dx * spawn.radius, y), size });
      }
    });
    // A sea of cloud far below.
    for (let s = -40; s < this.length + 120; s += 16 / dense) {
      const p = this.at(Math.min(s, this.length), rng.range(-1, 1) * 80, -26 - rng.next() * 8);
      puffs.push({ p, size: rng.range(13, 24) });
    }
    this.puffs = new Puffs(puffs);
    this.group.add(this.puffs.mesh);
    yield;
    const lights = tones('#fff4c8', '#cfe0ff', '#ffd8f0');
    const glows: Glow[] = [];
    for (let s = 6; s < this.length; s += 3.4) {
      const f = path.frame(s, this.frame);
      const a = rng.range(0, Math.PI * 2);
      const r = Math.max(f.width, f.height) + rng.range(1.5, 5);
      glows.push({ position: this.at(s, Math.cos(a) * r, Math.sin(a) * r), size: rng.range(0.5, 1.3), color: (rng.pick(lights) as Tone).clone(), roam: 0.5, blink: 0.8 });
    }
    this.group.add(glowField(glows, 1));
    for (let s = 12; s < this.length; s += 26) this.c.lamps.add({ position: this.at(s, rng.range(-4, 4), 7), color: new THREE.Color('#cfdcff').multiplyScalar(0.9), radius: 24 });
  }
}
const va = new THREE.Vector3();
const vb = new THREE.Vector3();

// ------------------------------------------------------------------------ water light, clouds

let ripples: THREE.ShaderMaterial | null = null;

/** The dancing net of light that water throws on the walls above it. */
function caustics(): THREE.ShaderMaterial {
  ripples ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    vertexShader: /* glsl */ `varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${GLSL_NET}
      void main() {
        vec3 N = abs(normalize(vN));
        vec2 p = N.x > N.z ? vW.zy : vW.xy;
        if (N.y > 0.75) p = vW.xz;
        float light = smoothstep(0.35, 1.15, net(p * 0.13));
        float d = distance(vW, cameraPosition);
        gl_FragColor = vec4(vec3(0.16, 0.85, 0.95) * light * (0.42 + 0.35 * (1.0 - N.y)) * exp(-d * 0.013), 1.0);
      }`,
  });
  return ripples;
}

/** Soft round clouds in the moonlight, drawn from far to near. */
class Puffs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attribute: THREE.InstancedBufferAttribute;
  private readonly far: Float32Array;
  private readonly order: Uint32Array;
  private clock = 0;

  constructor(private readonly puffs: readonly Puff[]) {
    const g = puffGeometry(puffs.length);
    this.attribute = g.getAttribute('aPlace') as THREE.InstancedBufferAttribute;
    this.attribute.setUsage(THREE.DynamicDrawUsage);
    this.far = new Float32Array(puffs.length);
    this.order = new Uint32Array(puffs.length);
    this.mesh = new THREE.Mesh(g, moonlit());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
  }

  update(dt: number, camera: THREE.Camera): void {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 0.1;
    const ahead = camera.getWorldDirection(va);
    let n = 0;
    this.puffs.forEach(({ p, size }, i) => {
      const z = (p.x - camera.position.x) * ahead.x + (p.y - camera.position.y) * ahead.y + (p.z - camera.position.z) * ahead.z;
      if (z < -size || z > 260) return;
      this.far[i] = z;
      this.order[n++] = i;
    });
    const list = this.order.subarray(0, n).sort((a, b) => (this.far[b] as number) - (this.far[a] as number));
    list.forEach((i, k) => {
      const { p, size } = this.puffs[i] as Puff;
      this.attribute.setXYZW(k, p.x, p.y, p.z, size);
    });
    this.attribute.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
  }
}

let moonClouds: THREE.ShaderMaterial | null = null;
const moonlit = (): THREE.ShaderMaterial => (moonClouds ??= puffMaterial({ dark: '#1b2464', light: '#8ea6f0' }));
// ---------------------------------------------------------------------- things in the cellar

const OAK = tones('#a8744a', '#8a5a3a', '#c08a58');
const HOOP = tones('#6a6478', '#8a8498');
const WAX = new THREE.Color('#fff0d8');
const FLAME = new THREE.Color('#ffc466');
const GLASS = tones('#3f8a5a', '#8a3f5a', '#3f6a9a', '#a87a2a');

/** Simple models for the cellar, made once. */
function stock(assets: Assets): void {
  if (assets.has('burrow_shelf')) return;
  const model = (name: string, parts: readonly (readonly [Mesher, string])[]): void => {
    const group = new THREE.Group();
    for (const [mesher, material] of parts) {
      if (mesher.empty) continue;
      const named = new THREE.MeshBasicMaterial();
      named.name = material;
      const geometry = mesher.geometry();
      geometry.userData.shared = true;
      group.add(new THREE.Mesh(geometry, named));
    }
    assets.register(name, group);
  };
  const barrel = [new Mesher(), new Mesher()] as const;
  barrel[0].lathe([0, -1.2, 0], [0, 1, 0], [[0, 0.001], [0, 0.72], [0.05, 0.78], [0.5, 0.94], [1.2, 1.02], [1.9, 0.94], [2.35, 0.78], [2.4, 0.72], [2.32, 0.001]], 18, (_t, i) => OAK[i % 3 === 0 ? 1 : 0] as Tone, (_t, a) => 1 + 0.012 * Math.cos(a * 18));
  for (const [y, r] of [[-0.95, 0.86], [-0.5, 0.97], [0.5, 0.97], [0.95, 0.86]] as const) barrel[1].lathe([0, y, 0], [0, 1, 0], [[-0.09, r], [-0.09, r + 0.05], [0.09, r + 0.05], [0.09, r]], 18, HOOP[0] as Tone);
  model('burrow_barrel', [[barrel[0], 'wood'], [barrel[1], 'metal']]);
  const candles = [new Mesher(), new Mesher(), new Mesher()] as const;
  candles[0].tube([[0, -0.35, -0.5], [0, -0.42, -0.1], [0, -0.2, 0.3], [0, 0, 0.45]], 0.06, 6, HOOP[1] as Tone);
  candles[0].lathe([0, 0, 0.45], [0, 1, 0], [[-0.04, 0.001], [-0.02, 0.42], [0.06, 0.46], [0.02, 0.36], [0.02, 0.001]], 14, HOOP[1] as Tone);
  for (const [x, z, h] of [[-0.2, 0.45, 0.5], [0.18, 0.55, 0.36], [0.08, 0.28, 0.64]] as const) {
    candles[1].lathe([x, 0.02, z], [0, 1, 0], [[0, 0.1], [h * 0.6, 0.09], [h, 0.085], [h, 0.001]], 8, WAX);
    candles[2].lathe([x, h + 0.05, z], [0, 1, 0], [[0, 0.02], [0.07, 0.06], [0.16, 0.045], [0.32, 0.001]], 7, FLAME);
  }
  model('burrow_candles', [[candles[0], 'metal'], [candles[1], 'cloth'], [candles[2], 'glow']]);
  const lamp = [new Mesher(), new Mesher()] as const;
  lamp[0].tube([[0, 0.4, 0], [0, -1.5, 0]], 0.035, 5, HOOP[0] as Tone);
  lamp[0].lathe([0, -1.5, 0], [0, 1, 0], [[-0.85, 0.001], [-0.82, 0.34], [-0.72, 0.36], [-0.7, 0.3]], 8, HOOP[1] as Tone);
  lamp[0].lathe([0, -1.5, 0], [0, 1, 0], [[-0.12, 0.36], [-0.05, 0.38], [0.14, 0.1], [0.2, 0.001]], 8, HOOP[1] as Tone);
  lamp[1].lathe([0, -1.5, 0], [0, 1, 0], [[-0.7, 0.26], [-0.4, 0.31], [-0.12, 0.26]], 8, FLAME);
  model('burrow_lamp', [[lamp[0], 'metal'], [lamp[1], 'glow']]);
  // Shelves with bottles; the front looks along +Z.
  const shelf = [new Mesher(), new Mesher()] as const;
  const rng = new Random('shelf');
  for (const x of [-1.9, 1.9]) shelf[0].beam([x, 0, -0.6], [x, 3.7, -0.6], 0.2, 0.8, OAK[1] as Tone);
  for (const y of [0.35, 1.35, 2.35, 3.35]) {
    shelf[0].beam([-2, y, -0.6], [2, y, -0.6], 0.12, 0.86, OAK[0] as Tone);
    if (y > 3) continue;
    for (let x = -1.55; x < 1.6; x += 0.42) {
      if (rng.chance(0.2)) continue;
      const h = rng.range(0.5, 0.72);
      shelf[1].lathe([x, y + 0.06, -0.5 + rng.range(-0.1, 0.1)], [0, 1, 0], [[0, 0.001], [0, 0.15], [h * 0.6, 0.15], [h * 0.75, 0.05], [h, 0.055], [h, 0.001]], 8, rng.pick(GLASS) as Tone);
    }
  }
  model('burrow_shelf', [[shelf[0], 'wood'], [shelf[1], 'glass']]);
}

// ------------------------------------------------------------------------- things in the way

/** Obstacles of a passage in the stones of its theme; `null`: ask the scenery of the level. */
export function burrowObstacle(e: Entity, f: Frame, theme: Theme, assets: Assets): THREE.Object3D | null {
  const floor = -(f.height + 2.2);
  const holder = new THREE.Group();
  const add = (name: string): THREE.Object3D => {
    const object = dress(assets.clone(name), '');
    object.position.set(0, 0, 0);
    holder.add(object);
    return object;
  };
  if (e.kind !== 'post' && e.kind !== 'fall') return null;
  const low = e.low < -50 ? floor : e.low;
  const high = e.high > 50 ? f.height + 3.4 : e.high;
  switch (e.look) {
    case 'crystal': {
      if (!assets.has('crystal_b')) return null;
      const object = add('crystal_c');
      object.scale.set(e.radius / 1.75, (high - low) / 8.7, e.radius / 1.75);
      object.position.y = low;
      object.rotation.y = e.phase;
      const tone = LIGHT[theme][e.id % 2] as string;
      object.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || (node.material as THREE.Material).name !== 'crystal') return;
        node.material = surface('crystal', `burrow${tone}`);
        ((node.material as THREE.ShaderMaterial).uniforms.uTint as THREE.IUniform<THREE.Color>).value.set(tone);
      });
      return holder;
    }
    case 'stalagmite':
    case 'stalactite': {
      if (!assets.has('stalagmite_c')) return null;
      const down = e.look === 'stalactite';
      const object = add(down ? 'stalactite_b' : 'stalagmite_c');
      const tall = high - low;
      object.scale.set(e.radius / 1.9, tall / 11, e.radius / 1.9);
      object.position.y = down ? high : low;
      object.rotation.y = e.phase;
      return holder;
    }
    default:
      return null;
  }
}
