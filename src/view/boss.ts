import * as THREE from 'three';

import type { FlightPath } from '../core/path';
import type { Assets } from './assets';
import type { Flash, Sparks } from './effects';
import { filmMaterial, place } from './actors';
import { gearMaterial } from './gear';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { materialName } from './surface';

/** Hraběnka Komárula: leads the chase, hovers behind her shield, and finally spins away. */

const SIZE = 2.3;
/** She never comes nearer to the hero than this: the camera flies right behind him. */
const NEAREST = 20;

export type BossMode = 'hidden' | 'lead' | 'duel' | 'hurt' | 'beaten';

function digitsTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#000';
  c.fillRect(0, 0, 1024, 512);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const signs = '0123456789+−·:=';
  let seed = 7;
  const next = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 13; x++) {
      c.font = `800 ${44 + next() * 26}px 'Baloo 2 Variable', 'Trebuchet MS', sans-serif`;
      c.globalAlpha = 0.45 + next() * 0.55;
      c.fillText(signs[Math.floor(next() * signs.length)] as string, (x + 0.5 + (y % 2) * 0.5) * 79, (y + 0.5) * 85);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export class Boss {
  readonly root = new THREE.Group();
  private readonly model: THREE.Object3D;
  private readonly part: Record<string, THREE.Object3D | undefined> = {};
  private readonly shield: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly materials = new Set<THREE.ShaderMaterial>();
  private mode: BossMode = 'hidden';
  private t = 0;
  private flash = 0;
  private s = 0;
  /** Where the hero was one frame ago. */
  private heroS = 0;
  private x = 0;
  private y = 0;
  private shieldLevel = 0;
  private shieldWant = 0;
  private laugh = 0;
  hits = 0;

  constructor(
    assets: Assets,
    private readonly sparks: Sparks,
    private readonly burst: Flash,
  ) {
    this.model = assets.clone('komarula');
    this.model.position.set(0, 0, 0);
    this.model.traverse((n) => {
      if (!(n instanceof THREE.Mesh)) return;
      const name = materialName(n.material);
      n.material = name === 'film' ? filmMaterial() : gearMaterial(name, 'boss');
      if (n.material instanceof THREE.ShaderMaterial && n.material.uniforms.uFlash) this.materials.add(n.material);
      n.frustumCulled = false;
    });
    for (const name of ['belly', 'head', 'arm_a', 'arm_b', 'arm_c', 'arm_d']) this.part[name] = this.model.getObjectByName(`komarula_${name}`);
    this.model.scale.setScalar(SIZE);
    this.root.add(this.model);
    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(8.6, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), tDigits: { value: digitsTexture() }, uLevel: { value: 0 }, uHit: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `varying vec3 vW, vN; varying vec2 vT; varying vec3 vL; void main() { vL = position; vT = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vL; varying vec2 vT;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          ${GLSL_ATMOSPHERE}
          uniform sampler2D tDigits; uniform float uLevel, uHit;
          void main() {
            vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
            float f = pow(1.0 - abs(dot(N, V)), 2.4);
            float digits = texture2D(tDigits, vec2(vT.x * 1.0 + uTime * 0.02, vT.y)).r;
            float scan = 0.6 + 0.4 * sin(vL.y * 5.0 - uTime * 5.0);
            float n = noise3(vL * 0.9 + uTime * 0.6);
            float dissolve = smoothstep(1.0 - uLevel, 1.12 - uLevel, n + 0.06);
            float edge = smoothstep(0.1, 0.0, abs(n - (1.0 - uLevel))) * step(uLevel, 0.98);
            vec3 c = vec3(1.0, 0.25, 0.5) * f * 1.1 + vec3(1.0, 0.62, 0.35) * digits * 0.42 * scan * (gl_FrontFacing ? 1.0 : 0.35);
            c += vec3(1.0, 0.8, 0.6) * uHit * (f + 0.35);
            gl_FragColor = vec4(c * dissolve + vec3(1.0, 0.7, 0.4) * edge * 2.0 * uLevel, 1.0);
          }`,
      }),
    );
    this.shield.renderOrder = 22;
    this.shield.position.y = 0.6;
    this.root.add(this.shield);
    this.root.visible = false;
  }

  get state(): BossMode {
    return this.mode;
  }

  set(mode: BossMode): void {
    if (mode === this.mode) return;
    if (this.mode === 'hidden' && mode !== 'hidden') {
      this.y = 26;
      this.x = 0;
    }
    this.mode = mode;
    this.t = 0;
    this.shieldWant = mode === 'duel' ? 1 : 0;
    if (mode === 'duel') this.laugh = 1;
  }

  /** A task of the duel has been solved. */
  hit(last: boolean): void {
    this.hits++;
    this.flash = 1;
    this.root.getWorldPosition(at);
    this.burst.fire(at, '#8a5a6a', 14, 0.7);
    this.sparks.burst({ position: at, count: 110, colors: ['#ff7a9a', '#ffd36b', '#ffffff'], spread: 20, size: 0.6, life: 1.3, radius: 7, power: 1.2 }, G.uTime.value);
    this.set(last ? 'beaten' : 'hurt');
  }

  wrong(): void {
    this.laugh = 1;
  }

  /**
   * `distance` is how far in front of the hero the options hover. In a duel she stands beside
   * them: on the left, or on the right when the card of the task covers the left.
   */
  update(dt: number, path: FlightPath, s: number, distance: number, camera: THREE.Camera, right = false): void {
    this.root.visible = this.mode !== 'hidden';
    if (!this.root.visible) return;
    this.t += dt;
    const t = G.uTime.value;
    // She flies along with the hero, so that speed never lets her fall back into the camera. When he
    // goes on from the lantern he has struck, he is suddenly farther; she does not follow that step.
    const moved = s - this.heroS;
    this.heroS = s;
    if (moved > 0 && moved < 1 + 90 * dt) this.s += moved;
    let wantS = s + 58;
    let wantX = Math.sin(t * 0.8) * 8;
    let wantY = 4 + Math.sin(t * 1.3) * 3;
    if (this.mode === 'duel') {
      wantS = s + distance + NEAREST;
      wantX = (right ? 17.5 : -21) + Math.sin(t * 0.6) * 1.4;
      wantY = (right ? 1.6 : 3.8) + Math.sin(t * 1.1) * 0.7;
    } else if (this.mode === 'hurt') {
      wantS = s + distance + NEAREST + 26 * Math.min(1, this.t * 1.5);
      wantY = 9 - Math.sin(Math.min(1, this.t) * Math.PI) * 5;
      if (this.t > 1.7) this.set('lead');
    } else if (this.mode === 'beaten') {
      wantS = s + 46 + this.t * 26;
      wantX = Math.sin(this.t * 5) * (6 + this.t * 7);
      wantY = 9 + this.t * this.t * 6;
      if (this.t > 4.6) this.set('hidden');
      if (Math.random() < dt * 30) this.sparks.burst({ position: this.root.position, count: 3, colors: ['#ffd36b', '#b56bff', '#ff7aa0'], spread: 5, size: 0.7, life: 1.2, shape: 1 }, t);
    }
    const k = this.mode === 'beaten' ? 7 : 2.6;
    this.s = Math.max(s + NEAREST, THREE.MathUtils.damp(this.s, wantS, k, dt));
    this.x = THREE.MathUtils.damp(this.x, wantX, k, dt);
    this.y = THREE.MathUtils.damp(this.y, wantY, k, dt);
    place(this.root, path, this.s, this.x, this.y);
    // She keeps an eye on the player.
    look.copy(camera.position).sub(this.root.position);
    const yaw = Math.atan2(look.x, look.z);
    const own = euler.setFromQuaternion(this.root.quaternion, 'YXZ').y;
    this.model.rotation.set(0.1 + Math.sin(t * 1.7) * 0.05, (yaw - own) * 0.8 + (this.mode === 'lead' ? 0.35 * Math.sin(t * 0.8) : 0), Math.sin(t * 1.2) * 0.08);
    if (this.mode === 'hurt') this.model.rotation.z += Math.sin(this.t * 22) * 0.35 * Math.max(0, 1 - this.t);
    if (this.mode === 'beaten') this.model.rotation.z += this.t * 7;
    const size = this.mode === 'beaten' ? SIZE * Math.max(0.05, 1 - this.t / 4.8) : SIZE;
    this.model.scale.setScalar(size);

    this.laugh = Math.max(0, this.laugh - dt * 0.45);
    const ha = Math.sin(t * 20) * this.laugh;
    const p = this.part;
    if (p.head) p.head.rotation.set(-0.1 + ha * 0.09, Math.sin(t * 0.9) * 0.16, Math.sin(t * 1.3) * 0.07);
    if (p.belly) p.belly.rotation.set(Math.sin(t * 1.9) * 0.05 + ha * 0.04, Math.sin(t * 1.4) * 0.07, 0);
    if (p.arm_a) p.arm_a.rotation.set(0, 0, Math.sin(t * 5) * 0.2 + 0.1);
    if (p.arm_b) p.arm_b.rotation.set(Math.sin(t * 1.1) * 0.1, 0, -0.05 + Math.sin(t * 1.6) * 0.06);
    if (p.arm_c) p.arm_c.rotation.set(0, 0, Math.sin(t * 2.2) * 0.05);
    if (p.arm_d) p.arm_d.rotation.set(0, 0, -Math.sin(t * 2.2) * 0.05);

    this.flash = Math.max(0, this.flash - dt * 2.2);
    for (const m of this.materials) (m.uniforms.uFlash as THREE.IUniform).value = this.flash * 0.7;
    this.shieldLevel = THREE.MathUtils.damp(this.shieldLevel, this.shieldWant, this.shieldWant ? 3 : 5, dt);
    const u = this.shield.material.uniforms as Record<string, THREE.IUniform>;
    (u.uLevel as THREE.IUniform).value = this.shieldLevel;
    (u.uHit as THREE.IUniform).value = this.flash;
    this.shield.visible = this.shieldLevel > 0.01;
    this.shield.rotation.y = t * 0.25;
    this.shield.scale.setScalar(1 + (1 - this.shieldLevel) * 0.35 + 0.015 * Math.sin(t * 6));
  }
}
const at = new THREE.Vector3();
const look = new THREE.Vector3();
const euler = new THREE.Euler();
