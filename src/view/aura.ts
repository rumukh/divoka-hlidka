import * as THREE from 'three';

import { emptyFrame, type Frame } from '../core/path';
import type { Flight } from '../game/flight';
import type { ChapterId, Entity, FlightEvent } from '../game/types';
import type { Sparks } from './effects';
import { G, GLSL_NOISE, GLSL_SHARED, shared } from './globals';

/** What happens around the hero: the bubble of a shield, light for daring moments, the wind that carries him. */

const RINGS = 4;
/** Rings of light stay small and short, because what lies ahead matters more: the largest part of the picture's width, and seconds. */
const WIDEST = 0.24;
const RING_LIFE = 0.35;

/** The bubble of a shield, and a bead of light for each one that is left. */
export class Bubble {
  readonly group = new THREE.Group();
  private readonly bubble: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly beads: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** How much of it is there, and how far it has burst. */
  private whole: number;
  private burst = 0;

  constructor(
    private shown: number,
    private readonly wide = 1.8,
  ) {
    this.whole = shown > 0 ? 1 : 0;
    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 28),
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uWhole: { value: 0 }, uBurst: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `varying vec3 vW, vN, vL; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * (viewMatrix * w); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vL;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          uniform float uWhole, uBurst;
          void main() {
            vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
            float f = 1.0 - clamp(dot(N, V), 0.0, 1.0);
            // A soap bubble: almost nothing in the middle, colours at the edge.
            float n = noise3(vL * 2.2 + vec3(uTime * 0.35, uTime * 0.22, 0.0));
            vec3 film = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + f * 7.0 + n * 3.0 + uTime * 0.4);
            vec3 c = mix(vec3(0.35, 0.75, 1.0), film, 0.45) * (pow(f, 3.2) * 0.62 + pow(f, 9.0) * 0.8);
            float glint = pow(max(dot(N, normalize(V + vec3(-0.5, 0.75, 0.0))), 0.0), 60.0);
            c += vec3(1.0) * glint * 0.4;
            // It bursts in patches.
            float hole = noise3(vL * 3.4 + 9.0);
            float there = smoothstep(uBurst * 1.15 - 0.15, uBurst * 1.15, hole);
            float torn = smoothstep(0.16, 0.0, abs(hole - uBurst * 1.15 + 0.07)) * step(0.01, uBurst);
            gl_FragColor = vec4((c * there + vec3(0.8, 1.0, 1.1) * torn * f * 1.6) * uWhole * (1.0 - uBurst * uBurst), 1.0);
          }`,
      }),
    );
    this.bubble.renderOrder = 46;
    this.bubble.frustumCulled = false;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 2, 3, 4, 5]), 1));
    g.instanceCount = 0;
    this.beads = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uCount: { value: 1 }, uWide: { value: 1.8 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aSeed; uniform float uTime, uCount, uWide; varying vec2 vP;
          void main() {
            vP = position.xy;
            float a = uTime * 1.5 + aSeed / uCount * 6.2831853;
            vec4 m = modelViewMatrix * vec4(cos(a) * uWide, sin(a * 1.0 + 0.6) * uWide * 0.42, sin(a) * uWide * 0.8, 1.0);
            m.xy += position.xy * 0.3;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `varying vec2 vP; void main() { float r = length(vP); gl_FragColor = vec4(vec3(0.6, 0.92, 1.0) * (exp(-r * r * 60.0) * 2.0 + pow(max(1.0 - r, 0.0), 2.5) * 0.6), 1.0); }`,
      }),
    );
    this.beads.frustumCulled = false;
    this.beads.renderOrder = 47;
    this.group.add(this.bubble, this.beads);
  }

  /** One has been used up. */
  lose(left: number): void {
    this.shown = left;
    this.burst = 0.001;
  }

  /** There is a new one. */
  gain(left: number): void {
    this.shown = left;
    this.whole = 0;
    this.burst = 0;
  }

  update(dt: number, hero: THREE.Object3D): void {
    const { bubble, beads } = this;
    this.whole = THREE.MathUtils.damp(this.whole, 1, 5, dt);
    if (this.burst > 0) {
      this.burst = Math.min(1, this.burst + dt * 3.6);
      if (this.burst >= 1) {
        this.burst = 0;
        this.whole = 0;
      }
    }
    const here = this.shown > 0 || this.burst > 0;
    // In front of a task it makes room for the answers.
    const calm = 1 - 0.6 * G.uFocus.value;
    bubble.visible = here && this.whole > 0.02;
    beads.visible = this.shown > 0;
    const size = this.wide * (0.75 + 0.25 * this.whole) * (1 + this.burst * 0.35) * (1 + 0.02 * Math.sin(G.uTime.value * 3));
    bubble.position.copy(hero.position);
    bubble.scale.set(size * 1.12, size * 0.92, size);
    beads.position.copy(hero.position);
    beads.quaternion.copy(hero.quaternion);
    (bubble.material.uniforms.uWhole as THREE.IUniform).value = this.whole * calm;
    (bubble.material.uniforms.uBurst as THREE.IUniform).value = this.burst;
    beads.geometry.instanceCount = Math.min(6, this.shown);
    (beads.material.uniforms.uCount as THREE.IUniform).value = Math.max(1, this.shown);
  }
}

/** Thin rings of light around somebody. */
export class Rings {
  readonly group = new THREE.Group();
  private readonly rings: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; age: number; share: number }[] = [];
  /** How much has been celebrated just now: the next light is fainter then. */
  private joy = 0;

  constructor(private readonly gentle: boolean) {
    const disc = new THREE.PlaneGeometry(2, 2);
    for (let i = 0; i < RINGS; i++) {
      const mesh = new THREE.Mesh(
        disc,
        new THREE.ShaderMaterial({
          uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color() } },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: /* glsl */ `
            varying vec2 vP; uniform float uT; uniform vec3 uColor;
            void main() {
              float r = length(vP), k = 1.0 - uT, at = 0.35 + 0.6 * (1.0 - k * k);
              float line = smoothstep(0.008 + 0.022 * k, 0.0, abs(r - at)), soft = exp(-abs(r - at) * 22.0) * 0.32;
              gl_FragColor = vec4(uColor * (line + soft) * k * smoothstep(1.0, 0.94, r), 1.0);
            }`,
        }),
      );
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 48;
      this.rings.push({ mesh, age: 9, share: WIDEST });
      this.group.add(mesh);
    }
  }

  /** Each ring with its size (1 = the largest). Returns how strong they are. */
  celebrate(...list: readonly (readonly [color: string, size: number])[]): number {
    const power = 1 / (1 + 1.5 * this.joy);
    this.joy += 1;
    for (const [color, size] of list) {
      const ring = this.rings.reduce((a, b) => (b.age > a.age ? b : a));
      ring.age = 0;
      ring.share = WIDEST * size;
      (ring.mesh.material.uniforms.uColor as THREE.IUniform<THREE.Color>).value.set(color).multiplyScalar(power * (this.gentle ? 0.5 : 0.85));
      ring.mesh.visible = true;
    }
    return power;
  }

  update(dt: number, at: THREE.Vector3, camera: THREE.PerspectiveCamera): void {
    this.joy *= Math.exp(-dt / 1.4);
    // Width of the picture there.
    const across = 2 * camera.position.distanceTo(at) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    for (const ring of this.rings) {
      ring.age += dt;
      if (!ring.mesh.visible) continue;
      const t = Math.min(1, ring.age / RING_LIFE);
      (ring.mesh.material.uniforms.uT as THREE.IUniform).value = t;
      ring.mesh.scale.setScalar((across * ring.share) / 2);
      // It moves along: left behind it would hit the camera.
      ring.mesh.position.copy(at);
      ring.mesh.quaternion.copy(camera.quaternion);
      if (t >= 1) ring.mesh.visible = false;
    }
  }
}

export class Aura {
  readonly group = new THREE.Group();
  private readonly bubble: Bubble;
  private readonly rings: Rings;
  private readonly wind: Wind;
  private readonly frame: Frame = emptyFrame();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();

  constructor(
    private readonly flight: Flight,
    private readonly sparks: Sparks,
    gentle: boolean,
    amount: number,
  ) {
    this.bubble = new Bubble(flight.shields);
    this.rings = new Rings(gentle);
    this.wind = new Wind(flight.level.chapter, amount);
    this.group.add(...this.bubble.group.children, ...this.rings.group.children, this.wind.mesh);
  }

  /** `hero`: where he is. `find`: entities by their numbers. */
  handle(event: FlightEvent, hero: THREE.Vector3, find: (id: number) => Entity | undefined): void {
    const { flight, sparks } = this;
    const now = G.uTime.value;
    const f = flight.path.frame(flight.s, this.frame);
    let power = 1;
    switch (event.type) {
      case 'shield':
        if (event.lost) {
          this.bubble.lose(event.left);
          sparks.burst({ position: hero, count: 26, colors: ['#bfe8ff', '#ffffff', '#ffd0f4'], velocity: this.v.set(f.tx, f.ty, f.tz).multiplyScalar(flight.speed), spread: 9, size: 0.4, life: 0.7, radius: 1.7, shape: 3, power: 1.1 }, now);
        } else {
          this.bubble.gain(event.left);
          this.rings.celebrate(['#8fd8ff', 1]);
        }
        break;
      case 'near': {
        // A streak and sparks on the side of whatever was so close.
        const e = find(event.id);
        let dx = e ? e.x - flight.x : 1;
        let dy = e && e.kind !== 'post' && e.kind !== 'fall' ? e.y - flight.y : 0;
        if (e?.kind === 'beam') dx = 0;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l;
        dy /= l;
        this.w.copy(hero).addScaledVector(this.v.set(f.rx, f.ry, f.rz), dx * 1.1).addScaledVector(this.v.set(f.ux, f.uy, f.uz), dy * 0.9);
        const back = this.v.set(f.tx, f.ty, f.tz).multiplyScalar(flight.speed * 0.35);
        sparks.burst({ position: this.w, count: 7, colors: ['#ffffff', '#ffe9b0'], velocity: back, spread: 3.6, size: 0.85, life: 0.36, shape: 6, radius: 1.1, power: 0.75 }, now);
        sparks.burst({ position: this.w, count: 9, colors: ['#ffd36b', '#ffffff', '#ff9a5a'], velocity: back, spread: 7, size: 0.26, life: 0.5, power: 1.3 }, now);
        break;
      }
      case 'pass':
        this.rings.celebrate(['#ffe6a8', 0.85]);
        sparks.burst({ position: hero, count: 12, colors: ['#fff0c0', '#ffffff'], velocity: this.v.set(f.tx, f.ty, f.tz).multiplyScalar(flight.speed * 0.7), spread: 8, size: 0.26, life: 0.5, radius: 1.4 }, now);
        break;
      case 'formation':
        // A whole swarm: rings of light and a few stars.
        power = this.rings.celebrate(['#ffb0e0', 1], ['#ffe08a', 0.7]);
        sparks.burst({ position: hero, count: Math.round(6 + 12 * power), colors: ['#ffe27a', '#ffffff', '#ff9ad8', '#9fe8ff'], velocity: this.v.set(f.tx, f.ty, f.tz).multiplyScalar(flight.speed * 0.9), spread: 12, size: 0.32, life: 0.6, shape: 1 }, now);
        break;
      case 'gold':
        if (!event.caught) break;
        power = this.rings.celebrate(['#ffd24a', 1]);
        sparks.burst({ position: hero, count: Math.round(10 + 18 * power), colors: ['#ffd24a', '#fff2b8', '#ffffff'], velocity: this.v.set(f.tx, f.ty, f.tz).multiplyScalar(flight.speed * 0.9), spread: 13, size: 0.36, life: 0.8, shape: 1 }, now);
        break;
      default:
        break;
    }
  }

  update(dt: number, hero: THREE.Object3D, camera: THREE.PerspectiveCamera): void {
    const { flight } = this;
    this.bubble.update(dt, hero);
    this.rings.update(dt, hero.position, camera);
    const f = flight.path.frame(flight.s, this.frame);
    this.v.set(f.rx, f.ry, f.rz).multiplyScalar(flight.wind.x).addScaledVector(this.w.set(f.ux, f.uy, f.uz), flight.wind.y);
    this.wind.update(dt, this.v);
  }

  dispose(): void {
    for (const node of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      node.geometry.dispose();
      node.material.dispose();
    }
  }
}

/** Streaks and leaves that fly with the wind around the camera. Strong wind: many, long and bright. */
class Wind {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  constructor(chapter: ChapterId, amount: number) {
    const count = Math.round(260 * amount);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    this.uniforms = {
      ...shared(),
      uDrift: { value: new THREE.Vector3() },
      uBlow: { value: new THREE.Vector3(1, 0, 0) },
      uPower: { value: 0 },
      /** Leaves outside, dust in caves, scraps of cloud in the storm. */
      uLeaf: { value: new THREE.Color(chapter === 'cave' ? '#d8b8a0' : chapter === 'storm' ? '#d8ccff' : chapter === 'town' ? '#ffb070' : '#b8d870') },
      uLeaf2: { value: new THREE.Color(chapter === 'cave' ? '#a890b8' : chapter === 'storm' ? '#9a86e0' : chapter === 'town' ? '#e87a6a' : '#e0c060') },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform vec3 uDrift, uBlow; uniform float uPower, uTime;
          varying vec2 vP; varying float vA, vKind, vSeed;
          void main() {
            vP = position.xy; vSeed = aSeed.w; vKind = step(0.72, aSeed.w);
            // They fill a box in front of the camera and come back at its other side.
            float span = 40.0;
            vec3 middle = cameraPosition - vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * 17.0;
            vec3 p = fract(aSeed.xyz + uDrift * (0.7 + 0.6 * aSeed.x) / span - middle / span) - 0.5;
            p = p * span + middle;
            float d = distance(p, cameraPosition), edge = distance(p, middle);
            vec3 way = normalize(uBlow);
            vA = smoothstep(span * 0.5, span * 0.32, edge) * smoothstep(2.0, 6.0, d) * step(aSeed.z * 0.9, uPower + 0.05) * min(1.0, uPower * 1.6);
            vec4 m;
            if (vKind < 0.5) {
              // Streaks lie along the wind.
              vec3 side = normalize(cross(way, cameraPosition - p) + 1e-4);
              float bend = sin(position.x * 2.0 + uTime * 3.0 + aSeed.y * 9.0) * 0.25;
              m = viewMatrix * vec4(p + way * position.x * (1.3 + 3.4 * uPower) * (0.5 + aSeed.w) + side * (position.y * (0.035 + 0.045 * aSeed.y) + bend * 0.5), 1.0);
            } else {
              p += vec3(sin(uTime * 2.3 + aSeed.x * 40.0), cos(uTime * 2.9 + aSeed.y * 40.0), sin(uTime * 1.9 + aSeed.z * 40.0)) * 0.5;
              m = viewMatrix * vec4(p, 1.0);
              float a = uTime * (4.0 + 5.0 * aSeed.x) + aSeed.y * 9.0;
              m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * (position.xy * vec2(1.0, 0.35 + 0.5 * abs(sin(a * 1.4)))) * (0.15 + 0.17 * aSeed.y);
              vA *= 1.3;
            }
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying float vA, vKind, vSeed; uniform vec3 uLeaf, uLeaf2, uAmbientTop, uMoonColor;
          void main() {
            vec3 light = uAmbientTop * 1.4 + uMoonColor * 0.6 + 0.35;
            if (vKind < 0.5) {
              float a = max(1.0 - vP.y * vP.y, 0.0) * smoothstep(1.0, 0.1, abs(vP.x)) * vA;
              gl_FragColor = vec4(light * a * 0.7, a * 0.15);
            } else {
              float a = smoothstep(1.0, 0.75, length(vP * vec2(1.0, 1.0 + 0.9 * abs(vP.x)))) * min(vA, 1.0);
              vec3 c = mix(uLeaf, uLeaf2, fract(vSeed * 17.0)) * light * (0.8 + 0.3 * vP.y);
              gl_FragColor = vec4(c * a, a);
            }
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 43;
    this.mesh.visible = false;
  }

  /** `wind` in world space, in units per second. */
  update(dt: number, wind: THREE.Vector3): void {
    const u = this.uniforms;
    const speed = wind.length();
    u.uPower.value = THREE.MathUtils.damp(u.uPower.value, Math.min(1, speed / 9), 5, dt);
    this.mesh.visible = u.uPower.value > 0.02;
    if (speed < 0.05) return;
    u.uBlow.value.copy(wind).divideScalar(speed);
    // What flies along is faster than what is pushed.
    u.uDrift.value.addScaledVector(wind, dt * 2.6);
  }
}
