import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity, FlightEvent } from '../../game/types';
import { place } from '../actors';
import { Boss } from '../boss';
import { Flash, Sparks } from '../effects';
import { sideCard } from '../../ui/layout';
import { G, GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';

/** Level 4: thunderclouds, floating rocks, the flying palace and the duel with Komárula. */

const storm = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#5a4aa4', ambientBottom: '#2a1648', moon: '#b8b0ff', moonPower: 1.0, hazeLow: '#3c2a78', hazeHigh: '#140c38', hazeMoon: '#6a5cc4',
  haze: 0.0034, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.16, ...over,
});
const MOODS: Record<string, Mood> = {
  rise: storm({ hazeLow: '#3a3a8c', haze: 0.0026 }),
  islets: storm(),
  approach: storm({ hazeLow: '#4a2470' }),
  duel: storm({ ambientBottom: '#4a1638', hazeLow: '#4c1f60', hazeHigh: '#1c0a34', haze: 0.003 }),
  chase: storm({ hazeLow: '#4a2470' }),
  hurricane: storm({ ambientTop: '#6a5ab8', hazeLow: '#38306e', hazeHigh: '#2a2258', haze: 0.0065 }),
  free: { ambientTop: '#5468c0', ambientBottom: '#28285c', moon: '#c8d6ff', moonPower: 1.5, hazeLow: '#3e58b0', hazeHigh: '#101c54', hazeMoon: '#8aa4e8', haze: 0.0016, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.14 },
};

/** Puffs of cloud: flat cards shaded like soft balls, sorted from far to near. */
class Clouds {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attribute: THREE.InstancedBufferAttribute;
  private readonly order: Uint32Array;
  private readonly distance: Float32Array;
  private clock = 0;

  constructor(
    private readonly puffs: readonly { p: THREE.Vector3; size: number; seed: number }[],
    private readonly visible = 520,
  ) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attribute = new THREE.InstancedBufferAttribute(new Float32Array(Math.min(puffs.length, 900) * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('aPlace', this.attribute);
    this.order = new Uint32Array(puffs.length);
    this.distance = new Float32Array(puffs.length);
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared(), uFlashAt: { value: new THREE.Vector3() }, uFlash: { value: 0 }, uLight: { value: new THREE.Color('#8a7ae0') }, uDark: { value: new THREE.Color('#1d1244') }, uOpen: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace; varying vec2 vP; varying vec3 vC; varying float vS, vR; uniform float uTime;
        void main() {
          vP = position.xy; vC = aPlace.xyz; vR = aPlace.w; vS = fract(aPlace.x * 0.173 + aPlace.z * 0.091 + aPlace.y * 0.037);
          vec4 m = viewMatrix * vec4(aPlace.xyz + vec3(sin(uTime * 0.1 + vS * 20.0), sin(uTime * 0.13 + vS * 9.0) * 0.6, 0.0) * 1.5, 1.0);
          m.xy += position.xy * aPlace.w * vec2(1.12, 0.92);
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC; varying float vS, vR;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_HAZE}
        uniform vec3 uFlashAt, uLight, uDark; uniform float uFlash, uOpen;
        void main() {
          float r = length(vP);
          if (r > 1.0) discard;
          vec2 q = vP * 0.23 + vS * 7.0;
          float n = texture2D(uNoise, q + uTime * 0.0035).r * 0.62 + texture2D(uNoise, q * 2.6 - uTime * 0.006).g * 0.38;
          float body = 1.0 - r + (n - 0.5) * 0.95;
          float a = smoothstep(0.1, 0.52, body);
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec2 e = vP + (vec2(n, texture2D(uNoise, q.yx * 1.3).r) - 0.5) * 0.7;
          vec3 N = normalize(right * e.x + up * e.y + back * sqrt(max(1.0 - dot(e, e), 0.02)));
          vec3 p = vC + (right * vP.x + up * vP.y) * vR;
          vec3 ray = p - cameraPosition;
          float d = length(ray);
          vec3 dir = ray / d;
          float light = dot(N, uMoonDir) * 0.5 + 0.5;
          // Neighbouring puffs have to melt into one cloud, so each shows only a hint of its round shape.
          vec3 c = mix(uDark, uLight, smoothstep(0.05, 0.95, light * 0.4 + N.y * 0.28 + n * 0.25 + 0.16));
          c *= 0.55 + 0.75 * n;
          // Silver lining towards the moon.
          float toMoon = max(dot(dir, uMoonDir), 0.0);
          c += uMoonColor * (pow(toMoon, 5.0) * 0.85 + 0.12) * mix(0.35, 1.0, smoothstep(0.75, 0.2, body)) * 0.6;
          float near = exp(-distance(p, uFlashAt) * 0.012);
          c += vec3(0.75, 0.7, 1.25) * uFlash * near * (0.6 + n);
          c += sparkLight0(p) * 0.4;
          c = mix(c, hazeColor(dir), hazeAmount(cameraPosition, dir, d) * 0.85);
          a *= smoothstep(7.0, 34.0, d) * (1.0 - 0.75 * uOpen);
          gl_FragColor = vec4(c, a * 0.93);
        }`.replace('uniform vec3 uFlashAt', 'vec3 sparkLight0(vec3 p) { vec3 l = uSparkPos - p; return uSparkColor * uSparkPower / (1.0 + 0.1 * dot(l, l)); }\n        uniform vec3 uFlashAt'),
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
  }

  flash(at: THREE.Vector3, power: number): void {
    const u = this.mesh.material.uniforms as Record<string, THREE.IUniform>;
    (u.uFlashAt as THREE.IUniform<THREE.Vector3>).value.copy(at);
    (u.uFlash as THREE.IUniform).value = power;
  }

  set open(value: number) {
    (this.mesh.material.uniforms.uOpen as THREE.IUniform).value = value;
  }

  colors(light: THREE.Color, dark: THREE.Color, k: number): void {
    const u = this.mesh.material.uniforms as Record<string, THREE.IUniform>;
    (u.uLight as THREE.IUniform<THREE.Color>).value.lerp(light, k);
    (u.uDark as THREE.IUniform<THREE.Color>).value.lerp(dark, k);
  }

  update(dt: number, camera: THREE.Camera): void {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 0.12;
    const forward = camera.getWorldDirection(tmp);
    let n = 0;
    for (let i = 0; i < this.puffs.length; i++) {
      const { p, size } = this.puffs[i] as { p: THREE.Vector3; size: number };
      const z = (p.x - camera.position.x) * forward.x + (p.y - camera.position.y) * forward.y + (p.z - camera.position.z) * forward.z;
      if (z < -size || z > this.visible) continue;
      this.distance[i] = z;
      this.order[n++] = i;
    }
    const list = this.order.subarray(0, n).sort((a, b) => (this.distance[b] as number) - (this.distance[a] as number));
    const count = Math.min(n, this.attribute.count);
    const start = n - count;
    for (let k = 0; k < count; k++) {
      const { p, size } = this.puffs[list[start + k] as number] as { p: THREE.Vector3; size: number };
      this.attribute.setXYZW(k, p.x, p.y, p.z, size);
    }
    this.attribute.needsUpdate = true;
    this.mesh.geometry.instanceCount = count;
  }
}
const tmp = new THREE.Vector3();

/** A jagged bolt, drawn as a chain of glowing cards. */
class Lightning {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly at = new THREE.Vector3();
  power = 0;
  private readonly position = new THREE.BufferAttribute(new Float32Array(44 * 2 * 3), 3);
  private readonly side = new THREE.BufferAttribute(new Float32Array(44 * 2 * 4), 4);

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.position);
    g.setAttribute('aSide', this.side);
    const index: number[] = [];
    for (let i = 0; i < 43; i++) if (i !== 27) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uPower: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `attribute vec4 aSide; varying float vX; void main() { vX = aSide.w; vec4 a = viewMatrix * vec4(position, 1.0); vec4 b = viewMatrix * vec4(position + aSide.xyz, 1.0); vec2 d = normalize(b.xy - a.xy + vec2(1e-5, 0.0)); a.xy += vec2(-d.y, d.x) * aSide.w * 5.0; gl_Position = projectionMatrix * a; }`,
        fragmentShader: /* glsl */ `varying float vX; uniform float uPower; void main() { float x = abs(vX); gl_FragColor = vec4((vec3(3.2) * smoothstep(0.13, 0.05, x) + vec3(0.55, 0.45, 1.4) * pow(1.0 - x, 3.0)) * uPower, 1.0); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 16;
    this.mesh.visible = false;
  }

  strike(top: THREE.Vector3, bottom: THREE.Vector3): void {
    const points: THREE.Vector3[] = [];
    const jag = (a: THREE.Vector3, b: THREE.Vector3, n: number, wild: number): void => {
      const side = new THREE.Vector3((Math.random() - 0.5) * wild, 0, (Math.random() - 0.5) * wild);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        side.x += (Math.random() - 0.5) * wild;
        side.z += (Math.random() - 0.5) * wild;
        points.push(a.clone().lerp(b, t).addScaledVector(side, Math.sin(t * Math.PI)));
      }
    };
    jag(top, bottom, 28, 15);
    const fork = points[11] as THREE.Vector3;
    jag(fork, fork.clone().add(new THREE.Vector3((Math.random() - 0.5) * 70, -42, (Math.random() - 0.5) * 70)), 16, 9);
    points.forEach((p, i) => {
      const next = points[Math.min(points.length - 1, i + 1)] as THREE.Vector3;
      const d = i === points.length - 1 ? p.clone().sub(points[i - 1] as THREE.Vector3) : next.clone().sub(p);
      const wide = i < 28 ? 1 : 0.55;
      for (const [k, w] of [[0, -1], [1, 1]] as const) {
        this.position.setXYZ(i * 2 + k, p.x, p.y, p.z);
        this.side.setXYZW(i * 2 + k, d.x, d.y, d.z, w * wide);
      }
    });
    this.position.needsUpdate = this.side.needsUpdate = true;
    this.at.copy(top).lerp(bottom, 0.4);
    this.power = 1;
    this.mesh.visible = true;
  }

  update(dt: number): number {
    this.power = Math.max(0, this.power - dt * 2.3);
    const flicker = this.power > 0 ? this.power * (0.55 + 0.45 * Math.sin(this.power * 60)) : 0;
    (this.mesh.material.uniforms.uPower as THREE.IUniform).value = flicker * (this.power > 0.35 ? 1.5 : 0.3);
    this.mesh.visible = this.power > 0.02;
    return flicker;
  }
}

export class StormScenery extends LevelScenery {
  private readonly clouds: Clouds;
  private readonly bolt = new Lightning();
  private readonly palace: THREE.Object3D;
  private readonly propellers: THREE.Object3D[] = [];
  private readonly boss: Boss;
  private readonly sparks = new Sparks(1500);
  private readonly flash = new Flash();
  private readonly funnel: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly swarm: { mesh: THREE.InstancedMesh[]; matrices: THREE.Matrix4[] };
  private readonly hurricane: { from: number; to: number };
  private palaceAhead = 520;
  private palaceX = -60;
  private palaceY = 24;
  private fled = -1;
  private nextBolt = 3;
  private won = false;
  private free = 0;
  private readonly light = new THREE.Color();
  private readonly dark = new THREE.Color();

  constructor(context: SceneryContext) {
    super(context, 60, 460, 460);
    const { path, assets, quality } = context;
    const rng = new Random('storm');
    this.hurricane = { from: this.zoneStart('hurricane'), to: this.zoneStart('last') };

    const puffs: { p: THREE.Vector3; size: number; seed: number }[] = [];
    const end = path.length + 420;
    const add = (s: number, x: number, y: number, size: number): void => {
      const p = this.at(Math.min(s, path.length), x, y);
      if (s > path.length) p.addScaledVector(new THREE.Vector3(this.frame.tx, 0, this.frame.tz), s - path.length);
      puffs.push({ p, size, seed: rng.next() });
    };
    // A sea of clouds below, towers on both sides, a few veils above.
    const amount = Math.max(0.55, Math.min(1.15, quality.density));
    for (let i = 0; i < end * 0.34 * amount; i++) {
      const s = rng.range(-60, end);
      const x = rng.range(-1, 1) * 170;
      add(s, x, -30 - rng.next() * 18 + Math.abs(x) * 0.08 + 7 * fbm(s * 0.01, x * 0.01, 1, 2), rng.range(18, 36));
    }
    for (let i = 0; i < end * 0.022 * amount; i++) {
      const s = rng.range(0, end);
      const side = rng.chance(0.5) ? 1 : -1;
      const x = side * rng.range(52, 165);
      const tall = rng.range(18, 78);
      const n = Math.round(6 + tall / 6);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const w = 24 * (1 - t * 0.55);
        add(s + rng.range(-w, w), x + rng.range(-w, w), -26 + t * tall + rng.range(-4, 4), rng.range(12, 24) * (1 - t * 0.3));
      }
    }
    for (let i = 0; i < end * 0.012 * amount; i++) add(rng.range(0, end), rng.range(-150, 150), rng.range(44, 86), rng.range(18, 34));
    this.clouds = new Clouds(puffs);
    this.group.add(this.clouds.mesh, this.bolt.mesh);

    this.islands(rng);
    this.palace = this.model('palace');
    this.palace.traverse((n) => {
      n.frustumCulled = false;
    });
    for (const name of ['palace_prop_a', 'palace_prop_b']) {
      const p = this.palace.getObjectByName(name);
      if (p) this.propellers.push(p);
    }
    this.group.add(this.palace);

    this.boss = new Boss(assets, this.sparks, this.flash);
    this.group.add(this.boss.root, this.sparks.mesh, this.flash.mesh);
    this.funnel = this.makeFunnel();
    this.group.add(this.funnel);
    this.swarm = this.makeSwarm();
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#0a0628', middle: '#2c1c62', horizon: '#5c3a96', milky: '#a07bff', auroraA: '#7dffc8', auroraB: '#8a6bff', aurora: 0.05, stars: 0.75, clouds: 0.85, moonSize: 0.13 });
    this.moonAt(this.zoneStart('last') + 160, 8, 17);
    blendMood(MOODS.rise as Mood, 1, context.post);
  }

  private islands(rng: Random): void {
    const { path } = this.c;
    const calm = (zone: string): boolean => ['duel', 'last', 'hurricane'].includes(zone);
    for (let s = 90; s < path.length; s += 34) {
      const zone = this.zone(s);
      const side = rng.chance(0.5) ? 1 : -1;
      const x = side * rng.range(calm(zone) ? 46 : 27, 88);
      const y = rng.range(-20, 22);
      const p = this.at(s, x, y);
      const scale = rng.range(0.8, 1.5);
      this.scatter.add(rng.pick(['islet_a', 'islet_b', 'islet_c']), s, transform(p.x, p.y, p.z, rng.range(0, 6.3), scale));
      if (rng.chance(0.5)) this.lamp(p.clone().add(new THREE.Vector3(0, 5 * scale, 0)), rng.pick(['#ff5a8a', '#b56bff', '#ff8a4a']), 34, 1.1, 0.2, 7);
      if (rng.chance(0.28)) {
        const q = this.at(s + 12, side * rng.range(16, 30), rng.range(16, 30));
        this.scatter.add('chain', s, transform(q.x, q.y, q.z, rng.range(0, 6), rng.range(1, 1.7)));
      }
    }
    // Banners show the way to the palace.
    for (let s = this.zoneStart('approach'); s < this.zoneStart('duel'); s += 46) {
      for (const side of [-1, 1]) {
        const p = this.at(s, side * 19, 11);
        this.scatter.add('banner', s, transform(p.x, p.y, p.z, -path.heading(s) + side * 0.3, 1.5));
      }
    }
  }

  private makeFunnel(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const { path } = this.c;
    const { from, to } = this.hurricane;
    const rows = Math.ceil((to - from) / 8);
    const seg = 40;
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const p = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      const s = from - 30 + ((to - from + 40) * j) / rows;
      const t = j / rows;
      const r = 25 + 34 * Math.max(0, 0.14 - t) * 7 + 30 * Math.max(0, t - 0.86) * 7;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        path.point(s, Math.cos(a) * r, Math.sin(a) * r, p);
        position.push(p.x, p.y, p.z);
        uv.push(i / seg, s - from);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i;
      index.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uLong: { value: to - from } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vT; varying vec3 vW; void main() { vT = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec2 vT; varying vec3 vW;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          uniform float uLong;
          void main() {
            float turn = vT.y * 0.0065 + uTime * 0.34;
            float a = texture2D(uNoise, vec2(vT.x * 1.0 + turn, vT.y * 0.0035)).r;
            float b = texture2D(uNoise, vec2(vT.x * 3.0 + turn * 2.0, vT.y * 0.006 + 0.3)).g;
            float c = texture2D(uNoise, vec2(vT.x * 7.0 + turn * 3.2, vT.y * 0.011)).g;
            float streak = a * 0.5 + b * 0.33 + c * 0.25;
            vec3 dark = vec3(0.09, 0.055, 0.24), light = vec3(0.62, 0.5, 1.15);
            vec3 col = mix(dark, light, smoothstep(0.42, 0.86, streak));
            col += vec3(1.0, 0.85, 1.4) * smoothstep(0.7, 0.9, streak) * 0.5;
            vec3 ray = vW - cameraPosition; float d = length(ray);
            col = mix(col, hazeColor(ray / d), hazeAmount(cameraPosition, ray / d, d));
            float ends = smoothstep(-28.0, 34.0, vT.y) * smoothstep(uLong + 8.0, uLong - 46.0, vT.y);
            gl_FragColor = vec4(col, (0.42 + 0.58 * smoothstep(0.32, 0.66, streak)) * ends * smoothstep(4.0, 20.0, d));
          }`,
      }),
    );
    mesh.renderOrder = 14;
    mesh.userData.own = true;
    return mesh;
  }

  /** Mosquitoes whirled around by the hurricane. */
  private makeSwarm(): { mesh: THREE.InstancedMesh[]; matrices: THREE.Matrix4[] } {
    const parts = this.c.assets.parts('mosquito');
    const mesh = parts.map((part) => {
      const m = new THREE.InstancedMesh(part.geometry, this.model('mosquito').getObjectsByProperty('isMesh', true).map((n) => (n as THREE.Mesh).material as THREE.Material).find((x) => x.name === part.material.name.replace(/\.\d+$/, '')) ?? part.material, 70);
      m.frustumCulled = false;
      m.visible = false;
      this.group.add(m);
      return m;
    });
    return { mesh, matrices: parts.map((p) => p.matrix) };
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    if (e.kind === 'ball') {
      const o = this.model((['islet_a', 'islet_b', 'islet_c'] as const)[e.id % 3] as string);
      const box = new THREE.Box3().setFromObject(o);
      const size = box.getSize(new THREE.Vector3());
      o.scale.setScalar((e.radius * 2.15) / Math.max(size.x, size.z));
      o.rotation.y = e.phase;
      o.position.y = e.radius * 0.55;
      holder.add(o);
      return holder;
    }
    if (e.look === 'chain') {
      const o = this.model('chain');
      const long = f.height + 12 - Math.max(e.low, -f.height - 6);
      o.scale.set(e.radius / 0.62, long / 12, e.radius / 0.62);
      o.position.y = f.height + 12;
      holder.add(o);
      return holder;
    }
    return null;
  }

  override cue(name: string, flight: Flight): void {
    if (name === 'thunder') this.strike(flight, true);
    if (name === 'boss') {
      this.boss.set('lead');
      this.c.sound('flap_big', { gain: 0.9 });
    }
    if (name === 'free') {
      this.won = true;
      this.fled = 0;
    }
  }

  private strike(flight: Flight, close: boolean): void {
    const side = Math.random() < 0.5 ? 1 : -1;
    const s = Math.min(flight.s + (close ? 90 : 160 + Math.random() * 160), this.c.path.length);
    const x = side * (close ? 34 : 60 + Math.random() * 90);
    const top = this.at(s, x, 85);
    const bottom = this.at(s, x + (Math.random() - 0.5) * 40, -44);
    this.bolt.strike(top, bottom);
    this.c.sound(close ? 'lightning' : 'thunder_a', { gain: close ? 0.8 : 0.45, delay: close ? 0.05 : 0.6, pan: side * 0.6 });
    if (close) this.c.sound('thunder_b', { gain: 0.6, delay: 0.35, pan: side * 0.4 });
  }

  override event(event: FlightEvent, flight: Flight): void {
    const c = flight.challenge;
    if (event.type === 'challenge' && event.phase === 'start' && c?.spec.boss) this.boss.set('duel');
    if (event.type === 'answer' && c?.spec.boss) {
      if (event.correct && event.last) {
        this.boss.hit(c.spec.final === true);
        this.c.sound('shield_break');
        this.c.sound('boss_hit', { delay: 0.12 });
      } else if (!event.correct) {
        this.boss.wrong();
        this.c.sound('shield_hit');
      }
    }
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const { path, sky, post } = this.c;
    const t = G.uTime.value;
    const zone = this.zone(s + 10);
    const mood = MOODS[this.won ? 'free' : zone === 'last' ? 'duel' : zone] ?? (MOODS.islets as Mood);
    blendMood(mood, 1 - Math.exp(-dt * (this.won ? 0.7 : 1)), post);
    this.free = THREE.MathUtils.damp(this.free, this.won ? 1 : 0, 0.55, dt);

    // Lightning lights the clouds from inside.
    this.nextBolt -= dt;
    if (this.nextBolt < 0 && !this.won && !this.c.gentle) {
      this.nextBolt = 5 + Math.random() * 7;
      if (!flight.challenge) this.strike(flight, false);
    }
    const flicker = this.bolt.update(dt);
    this.clouds.flash(this.bolt.at, flicker * (this.c.gentle ? 0.7 : 2.6));
    this.clouds.colors(this.light.set(this.won ? '#a4b8f4' : zone === 'duel' || zone === 'last' ? '#a05ab8' : '#8a7ae0'), this.dark.set(this.won ? '#33408c' : zone === 'duel' || zone === 'last' ? '#2a0f3c' : '#1d1244'), 1 - Math.exp(-dt));
    this.clouds.open = this.free * 0.6;
    this.clouds.update(dt, camera);

    // The palace flies in front, comes nearer and nearer, and flees at the end like a loose balloon.
    const approach = this.zoneStart('approach');
    const last = this.zoneStart('last');
    if (this.fled < 0) {
      const want = s < approach - 200 ? 560 : THREE.MathUtils.lerp(330, 165, THREE.MathUtils.clamp((s - approach) / (last - approach), 0, 1));
      this.palaceAhead = THREE.MathUtils.damp(this.palaceAhead, want, 0.8, dt);
      this.palace.visible = s > approach - 330 && !(s > this.hurricane.from + 20 && s < this.hurricane.to - 60);
      this.palaceX = -52 + Math.sin(t * 0.13) * 9;
      this.palaceY = 20 + Math.sin(t * 0.21) * 4;
      place(this.palace, path, Math.min(s + this.palaceAhead, path.length + 300), this.palaceX, this.palaceY);
      this.palace.rotateY(0.42 + Math.sin(t * 0.17) * 0.1);
      this.palace.rotateZ(Math.sin(t * 0.3) * 0.035);
      this.palace.scale.setScalar(1.05);
    } else {
      this.fled += dt;
      const q = this.fled;
      place(this.palace, path, Math.min(s + 165 + q * 34, path.length + 900), -52 + Math.sin(q * 3.1) * (18 + q * 12), 20 + q * q * 2.6 + Math.sin(q * 4.3) * 13);
      this.palace.rotateZ(Math.sin(q * 3.7) * 0.9);
      this.palace.rotateY(q * 1.6);
      this.palace.scale.setScalar(1.05 * Math.max(0.03, 1 - q / 8.5));
      this.palace.visible = q < 8.4;
      if (Math.random() < dt * 26) this.sparks.burst({ position: this.palace.position, count: 4, colors: ['#ff6f9a', '#ffd36b', '#ffffff'], spread: 16, size: 1.6, life: 1.6, radius: 10 }, t);
      if (Math.random() < dt * 2.2) {
        // Fireworks for the Wild Patrol.
        const p = this.at(Math.min(s + 90 + Math.random() * 70, path.length), (Math.random() - 0.5) * 110, 12 + Math.random() * 40);
        const colors = [['#ff6fae', '#ffd1e6'], ['#6dffc9', '#ffffff'], ['#ffc64d', '#fff3cf'], ['#7d9bff', '#ffffff']][Math.floor(Math.random() * 4)] as string[];
        this.sparks.burst({ position: p, count: 90, colors, spread: 26, size: 0.9, life: 1.9, gravity: 5, shape: Math.random() < 0.3 ? 1 : 0, power: 1.8 }, t);
        this.c.sound('star', { gain: 0.35, pan: Math.random() - 0.5 });
      }
      sky.phase = THREE.MathUtils.damp(sky.phase, 1, 0.8, dt);
    }
    for (const p of this.propellers) p.rotation.z += dt * 7;

    // The hurricane.
    const inside = s > this.hurricane.from - 260 && s < this.hurricane.to + 60;
    this.funnel.visible = inside;
    for (const m of this.swarm.mesh) m.visible = inside;
    if (inside) {
      for (let i = 0; i < 70; i++) {
        const at = this.hurricane.from + ((i * 53.7) % (this.hurricane.to - this.hurricane.from));
        const a = t * (1.1 + (i % 5) * 0.13) + i * 2.4;
        const r = 15 + (i % 7) * 1.2;
        place(helper, path, at, Math.cos(a) * r, Math.sin(a) * r);
        helper.rotateZ(a);
        helper.scale.setScalar(2.2);
        helper.updateMatrix();
        this.swarm.mesh.forEach((m, k) => m.setMatrixAt(i, out.multiplyMatrices(helper.matrix, this.swarm.matrices[k] as THREE.Matrix4)));
      }
      for (const m of this.swarm.mesh) m.instanceMatrix.needsUpdate = true;
    }

    const c = flight.challenge;
    if (zone === 'hurricane' && this.boss.state === 'lead') this.boss.set('hidden');
    this.boss.update(dt, path, s, c ? c.distance : 20, camera, c !== null && sideCard(c.task, camera.aspect));
    this.flash.update(dt);
  }
}
const helper = new THREE.Object3D();
const out = new THREE.Matrix4();
