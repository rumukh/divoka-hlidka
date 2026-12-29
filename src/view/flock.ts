import * as THREE from 'three';

import type { FlightPath } from '../core/path';
import type { Flight } from '../game/flight';
import type { Entity } from '../game/types';
import type { Assets } from './assets';
import { Ribbon, type Sparks } from './effects';
import { actorMaterial, filmMaterial } from './film';
import { gearMaterial } from './gear';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';
import { place } from './place';
import { materialName } from './surface';

/** Stardust and mosquitoes: many small things, drawn with a handful of calls. Only what is near is in them. */

// ------------------------------------------------------------------------------- stardust

const STARS = 220;

export class Dust {
  readonly group = new THREE.Group();
  private readonly attribute = new THREE.InstancedBufferAttribute(new Float32Array(STARS * 4), 4);
  private readonly parts: THREE.InstancedBufferGeometry[] = [];
  private count = 0;

  constructor(assets: Assets) {
    this.attribute.setUsage(THREE.DynamicDrawUsage);
    const source = (assets.parts('star')[0] as { geometry: THREE.BufferGeometry }).geometry;
    const star = new THREE.InstancedBufferGeometry();
    star.index = source.index;
    for (const name of ['position', 'normal', 'color']) star.setAttribute(name, source.getAttribute(name));
    star.setAttribute('aPlace', this.attribute);
    const mesh = new THREE.Mesh(
      star,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        vertexShader: /* glsl */ `
          attribute vec4 aPlace; attribute vec3 color; uniform float uTime;
          varying vec3 vW, vN, vC;
          void main() {
            float a = uTime * 2.6 + dot(aPlace.xyz, vec3(0.13, 0.0, 0.17));
            mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
            vec3 p = position * 1.12, n = normal;
            p.xz = r * p.xz; n.xz = r * n.xz;
            p = p * aPlace.w + aPlace.xyz;
            p.y += sin(a * 0.9) * 0.16;
            vW = p; vN = n; vC = color;
            gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vC;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          void main() {
            vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
            float f = max(dot(N, V), 0.0);
            vec3 c = vC * (0.75 + 0.65 * f) + vec3(1.0, 0.9, 0.6) * pow(f, 14.0) * 1.2 + vec3(1.0, 0.75, 0.3) * pow(max(1.0 - f, 0.0), 3.0) * 0.8;
            float d = distance(vW, cameraPosition);
            c = mix(c, hazeColor(-V), hazeAmount(cameraPosition, -V, d) * 0.6);
            gl_FragColor = vec4(c * mix(0.5, 1.15, smoothstep(2.5, 8.0, d)) + echoLight(vW, N) * 0.4, 1.0);
          }`,
      }),
    );
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute('aPlace', this.attribute);
    const halo = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace; uniform float uTime; varying vec2 vP; varying float vA;
          void main() {
            vP = position.xy;
            float a = uTime * 2.6 + dot(aPlace.xyz, vec3(0.13, 0.0, 0.17));
            // Close to the camera the halo would fill the picture.
            float d = distance(aPlace.xyz, cameraPosition);
            vA = (0.75 + 0.25 * sin(a * 1.7)) * exp(-d * 0.014) * max(1.0, aPlace.w * aPlace.w) * smoothstep(3.0, 8.0, d);
            vec4 m = viewMatrix * vec4(aPlace.xyz, 1.0);
            m.xy += position.xy * 1.5 * aPlace.w;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `varying vec2 vP; varying float vA; void main() { float r = length(vP); gl_FragColor = vec4(vec3(1.0, 0.66, 0.22) * pow(max(1.0 - r, 0.0), 2.4) * 0.6 * vA, 1.0); }`,
      }),
    );
    halo.renderOrder = 39;
    for (const m of [mesh, halo]) {
      m.frustumCulled = false;
      m.geometry.instanceCount = 0;
      this.parts.push(m.geometry);
      this.group.add(m);
    }
  }

  begin(): void {
    this.count = 0;
  }

  /** Stars that are being pulled in shine more, and lose a few sparks on the way. */
  add(path: FlightPath, e: Entity, size: number, sparks: Sparks, dt: number): void {
    if (this.count >= STARS) return;
    path.point(e.s, e.x, e.y, at);
    this.attribute.setXYZW(this.count++, at.x, at.y, at.z, size * (e.pulled ? 1.22 : 1));
    if (e.pulled && Math.random() < dt * 34) sparks.burst({ position: at, count: 1, colors: ['#ffe9a0', '#ffc04a'], spread: 0.5, size: 0.3, life: 0.34, power: 1.3 }, G.uTime.value);
  }

  end(): void {
    for (const g of this.parts) g.instanceCount = this.count;
    this.attribute.clearUpdateRanges();
    this.attribute.addUpdateRange(0, Math.max(1, this.count) * 4);
    this.attribute.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) mesh.material.dispose();
  }
}
const at = new THREE.Vector3();

// --------------------------------------------------------------------------------- swarms

type Dye = (color: THREE.Color, material: string) => void;

/** Copies of one insect. A dye gives the same model other colours. */
class Swarm {
  readonly group = new THREE.Group();
  /** The point of the needle, in the size in which the insect is drawn. */
  readonly tip = new THREE.Vector3(0, 0, -Infinity);
  private readonly meshes: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private count = 0;

  constructor(
    assets: Assets,
    model: string,
    private readonly scale: number,
    private readonly most: number,
    dye?: { tone: Dye; material?: string },
  ) {
    for (const part of assets.parts(model)) {
      const name = materialName(part.material);
      let { geometry } = part;
      const place = geometry.getAttribute('position');
      for (let i = 0; i < place.count; i++) {
        point.fromBufferAttribute(place, i).applyMatrix4(part.matrix);
        if (point.z > this.tip.z) this.tip.copy(point);
      }
      if (dye && name !== 'film') {
        const source = geometry.getAttribute('color') as THREE.BufferAttribute;
        const color = new THREE.BufferAttribute(new Float32Array(source.count * 3), 3);
        for (let i = 0; i < source.count; i++) {
          tone.setRGB(source.getX(i), source.getY(i), source.getZ(i));
          dye.tone(tone, name);
          color.setXYZ(i, tone.r, tone.g, tone.b);
        }
        const copy = new THREE.BufferGeometry();
        copy.index = geometry.index;
        for (const key of Object.keys(geometry.attributes)) copy.setAttribute(key, geometry.getAttribute(key));
        copy.setAttribute('color', color);
        geometry = copy;
      }
      const material = name === 'film' ? filmMaterial() : dye?.material && name !== 'eye' ? gearMaterial(dye.material, 'actor') : actorMaterial(name);
      const mesh = new THREE.InstancedMesh(geometry, material, most);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.meshes.push({ mesh, matrix: part.matrix });
      this.group.add(mesh);
    }
    this.tip.multiplyScalar(scale);
  }

  begin(): void {
    this.count = 0;
  }

  add(position: THREE.Vector3, rotation: THREE.Quaternion, scale = 1): void {
    if (this.count >= this.most) return;
    matrix.compose(position, rotation, size.setScalar(this.scale * scale));
    for (const { mesh, matrix: local } of this.meshes) mesh.setMatrixAt(this.count, product.multiplyMatrices(matrix, local));
    this.count++;
  }

  end(): void {
    this.group.visible = this.count > 0;
    for (const { mesh } of this.meshes) {
      mesh.count = this.count;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, Math.max(1, this.count) * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const { mesh } of this.meshes) mesh.dispose();
  }
}
const tone = new THREE.Color();
const point = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const product = new THREE.Matrix4();
const size = new THREE.Vector3();
const holder = new THREE.Object3D();

const BULBS = 24;
/** Shooters spit at this distance, and swell for so many seconds before (see src/game/flight.ts). */
const RANGE = [20, 66] as const;
const SWELL = 0.4;

/** The drop that grows on the nose of a shooter; and the shine around a golden mosquito. */
class Bulbs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attribute = new THREE.InstancedBufferAttribute(new Float32Array(BULBS * 4), 4);
  private readonly heat = new THREE.InstancedBufferAttribute(new Float32Array(BULBS), 1);
  private count = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attribute.setUsage(THREE.DynamicDrawUsage);
    this.heat.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPlace', this.attribute);
    g.setAttribute('aHeat', this.heat);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace; attribute float aHeat; varying vec2 vP; varying float vHeat; varying vec3 vW;
          void main() {
            vP = position.xy * 3.0; vHeat = aHeat; vW = aPlace.xyz;
            vec4 m = viewMatrix * vec4(aPlace.xyz, 1.0);
            float size = max(aPlace.w, -m.z * 0.0045);
            m.xy += position.xy * 3.0 * size;
            gl_Position = projectionMatrix * m;
            // As deep as the front of a ball, so that the needle does not stick out of it.
            vec4 front = projectionMatrix * (m + vec4(0.0, 0.0, size + 0.3, 0.0));
            gl_Position.z = front.z / front.w * gl_Position.w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying float vHeat; varying vec3 vW; uniform float uTime;
          void main() {
            float r = length(vP), d = distance(vW, cameraPosition);
            vec3 c; float a = 0.0;
            if (vHeat < 0.0) {
              // Gold: rays that turn slowly.
              float q = atan(vP.y, vP.x);
              float rays = 0.6 + 0.4 * sin(q * 8.0 + uTime * 1.7) * sin(q * 5.0 - uTime * 1.1);
              c = vec3(1.0, 0.72, 0.2) * pow(max(1.0 - r / 3.0, 0.0), 2.4) * rays * 0.9;
            } else {
              float glow = pow(max(1.0 - r / 3.0, 0.0), 2.5) * (0.35 + 1.1 * vHeat);
              c = vec3(0.85, 0.09, 0.1) * glow;
              float body = smoothstep(1.0, 0.9, r);
              if (r < 1.0) {
                vec3 inner = mix(vec3(0.82, 0.13, 0.03), vec3(0.5, 0.015, 0.05), r * r) * (0.8 + 0.4 * vHeat) * (0.8 + 0.4 * vP.y);
                inner += vec3(0.9, 0.75, 0.7) * smoothstep(0.36, 0.1, length(vP - vec2(-0.34, 0.4)));
                c = mix(c, inner, body);
              }
              a = body * 0.92;
            }
            gl_FragColor = vec4(c, a) * smoothstep(1.0, 5.0, d) * exp(-d * 0.004);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 38;
  }

  begin(): void {
    this.count = 0;
  }

  add(p: THREE.Vector3, radius: number, heat: number): void {
    if (this.count >= BULBS) return;
    this.attribute.setXYZW(this.count, p.x, p.y, p.z, radius);
    this.heat.setX(this.count++, heat);
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.attribute.needsUpdate = this.heat.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** From here on insects are seen; they grow softly out of the distance. */
const VIEW = 132;

/** All mosquitoes: ordinary ones, those with helmets, shooters, and the golden one. */
export class Flock {
  readonly group = new THREE.Group();
  private readonly swarms: Record<'plain' | 'armored' | 'gun' | 'gold', Swarm>;
  private readonly bulbs = new Bulbs();
  private readonly trail = new Ribbon(22, 0.34, '#ffc64a');
  private readonly p = new THREE.Vector3();
  private golden = -1;

  constructor(
    assets: Assets,
    private readonly sparks: Sparks,
  ) {
    // Shooters are green, with a red drop on the nose: nobody else looks like that.
    const green = new THREE.Color('#3fb890');
    const gold = new THREE.Color('#ffc23a');
    const pale = new THREE.Color('#fff0b0');
    this.swarms = {
      plain: new Swarm(assets, 'mosquito', 2.0, 96),
      armored: new Swarm(assets, 'mosquito_armored', 2.15, 48),
      gun: new Swarm(assets, 'mosquito', 2.25, 32, {
        tone: (c, name) => {
          if (name === 'eye') return;
          const light = (c.r + c.g + c.b) / 3;
          c.copy(green).multiplyScalar(0.35 + light * 1.5);
        },
      }),
      gold: new Swarm(assets, 'mosquito', 2.5, 4, {
        material: 'gold',
        tone: (c, name) => {
          if (name === 'eye') return;
          const light = Math.min(1, (c.r + c.g + c.b) / 1.6);
          c.copy(gold).multiplyScalar(0.55 + light * 0.6).lerp(pale, light * light * 0.4);
        },
      }),
    };
    for (const swarm of Object.values(this.swarms)) this.group.add(swarm.group);
    this.trail.power = 0;
    this.group.add(this.bulbs.mesh, this.trail.mesh);
  }

  begin(): void {
    for (const swarm of Object.values(this.swarms)) swarm.begin();
    this.bulbs.begin();
  }

  add(flight: Flight, e: Entity, t: number, dt: number): void {
    const ahead = e.s - flight.s;
    if (!e.alive || ahead > VIEW) return;
    place(holder, flight.path, e.s, e.x, e.y);
    if (e.stunned > 0) {
      holder.rotateZ(Math.sin(t * 5 + e.phase) * 0.6 + t * 2.4);
      holder.position.y -= 0.3;
    } else {
      holder.rotateY(Math.sin(t * 1.9 + e.phase) * 0.35 * (e.gun ? 0.3 : 1));
      holder.rotateZ(Math.sin(t * 2.7 + e.phase) * 0.18);
    }
    const near = THREE.MathUtils.clamp((VIEW - ahead) / 25, 0.001, 1);
    if (e.gold) {
      if (this.golden !== e.id) {
        this.golden = e.id;
        this.trail.reset();
      }
      this.swarms.gold.add(holder.position, holder.quaternion, near * (1 + 0.05 * Math.sin(t * 7)));
      this.bulbs.add(holder.position, 1.5 * near, -1);
      this.trail.push(holder.position);
      this.trail.power = 0.85 * near;
      if (Math.random() < dt * 26) this.sparks.burst({ position: holder.position, count: 1, colors: ['#ffe27a', '#ffffff', '#ffc23a'], spread: 2.4, size: 0.46, life: 0.9, radius: 1.2, shape: 1 }, t);
      return;
    }
    if (e.gun) {
      const aims = e.stunned <= 0 && !flight.challenge && ahead > RANGE[0] && ahead < RANGE[1];
      const k = aims && e.reload < SWELL ? 1 - Math.max(0, e.reload) / SWELL : 0;
      this.swarms.gun.add(holder.position, holder.quaternion, near * (1 + 0.32 * k * k));
      if (e.stunned <= 0) {
        const r = 0.3 + 0.04 * Math.sin(t * 6 + e.phase) + 0.34 * k * k;
        this.p.copy(this.swarms.gun.tip).multiplyScalar(1 + 0.32 * k * k);
        this.p.z += r * 0.4;
        this.p.multiplyScalar(near).applyQuaternion(holder.quaternion).add(holder.position);
        this.bulbs.add(this.p, near * r, k);
      }
      return;
    }
    (e.armored ? this.swarms.armored : this.swarms.plain).add(holder.position, holder.quaternion, near);
  }

  end(golden: boolean): void {
    for (const swarm of Object.values(this.swarms)) swarm.end();
    this.bulbs.end();
    if (!golden) {
      this.trail.power = 0;
      this.golden = -1;
    }
  }

  dispose(): void {
    for (const swarm of Object.values(this.swarms)) swarm.dispose();
    this.bulbs.dispose();
    this.trail.mesh.material.dispose();
  }
}
