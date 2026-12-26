import * as THREE from 'three';

import { emptyFrame, type FlightPath, type Frame } from '../core/path';
import type { Flight } from '../game/flight';
import type { Challenge, Entity, FlightEvent, Option } from '../game/types';
import type { Lang, Text } from '../learn/types';
import { STRINGS } from '../ui/strings';
import type { Assets } from './assets';
import type { Flash, Sparks } from './effects';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { figureLabel, label, lampMaterial, signMaterial } from './labels';
import { gearMaterial } from './gear';
import { materialName, surface } from './surface';

/**
 * Everything the hero meets: stars, swarms, rings, moonstones, obstacles, and the actors of the
 * challenges (captains with lanterns, swarms with lanterns, gates, the number lock).
 */

/** The words over the two tunnels. */
const SIGNS: Record<string, Text> = { ANO: STRINGS.yes, NE: STRINGS.no };

const frame: Frame = emptyFrame();
const UP = new THREE.Vector3(0, 1, 0);

/** Places an object in path space, looking at the player (or along the flight). */
export function place(object: THREE.Object3D, path: FlightPath, s: number, x: number, y: number, forward = false): void {
  path.frame(s, frame);
  object.position.set(frame.px + frame.rx * x + frame.ux * y, frame.py + frame.ry * x + frame.uy * y, frame.pz + frame.rz * x + frame.uz * y);
  const k = forward ? -1 : 1;
  basis.makeBasis(tmpA.set(frame.rx * k, frame.ry * k, frame.rz * k), tmpB.set(frame.ux, frame.uy, frame.uz), tmpC.set(-frame.tx * k, -frame.ty * k, -frame.tz * k));
  object.quaternion.setFromRotationMatrix(basis);
}
const basis = new THREE.Matrix4();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

let film: THREE.ShaderMaterial | null = null;
/** Insect wings: shimmering, veined, beating too fast to see clearly. */
export function filmMaterial(): THREE.ShaderMaterial {
  film ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW, vN; varying vec2 vT;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          float seed = instanceMatrix[3].x + instanceMatrix[3].z;
        #else
          float seed = modelMatrix[3].x;
        #endif
        float a = sin(uTime * 62.0 + seed * 3.0) * 0.62;
        float x = abs(p.x);
        p.y += x * sin(a);
        p.x *= cos(a);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p;
        vW = w.xyz; vN = mat3(modelMatrix) * n; vT = uv;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        float f = pow(1.0 - abs(dot(N, V)), 1.5);
        float along = abs(fract(vT.y * 5.0 + vT.x * 0.7) - 0.5), cross1 = abs(fract(vT.x * 5.0 - vT.y * 0.8) - 0.5);
        float vein = smoothstep(0.09, 0.02, along) + smoothstep(0.07, 0.02, cross1) * 0.7;
        float rim = smoothstep(0.1, 0.0, min(vT.y, 1.0 - vT.y));
        vec3 sheen = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + f * 5.0 + vT.x * 3.0);
        vec3 c = mix(vec3(0.45, 0.55, 1.0), sheen, 0.45) * (0.12 + 0.3 * f + 0.2 * vein + 0.24 * rim);
        c *= 0.6 + 0.9 * max(dot(-V, uMoonDir), 0.0) + 0.5 * length(lampLight(vW, N));
        float d = distance(vW, cameraPosition);
        gl_FragColor = vec4(c * exp(-d * 0.012), 1.0);
      }`,
  });
  return film;
}

/** Material of an actor part: insects' wings and lantern globes have their own. */
function actorMaterial(name: string, lamp?: THREE.Material): THREE.Material {
  if (name === 'film') return filmMaterial();
  if (name === 'lamp') return lamp ?? surface('glow');
  return gearMaterial(name, 'actor');
}

function dressActor(root: THREE.Object3D, lamp?: THREE.Material): THREE.Object3D {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.material = actorMaterial(materialName(node.material), lamp);
      node.frustumCulled = false;
    }
  });
  return root;
}

// ------------------------------------------------------------------------------- stardust

class Dust {
  readonly group = new THREE.Group();
  private readonly attribute: THREE.InstancedBufferAttribute;
  private readonly index = new Map<number, number>();

  constructor(assets: Assets, path: FlightPath, entities: readonly Entity[]) {
    const all = entities.filter((e) => e.kind === 'dust');
    const data = new Float32Array(Math.max(1, all.length) * 4);
    const p = { x: 0, y: 0, z: 0 };
    all.forEach((e, i) => {
      path.point(e.s, e.x, e.y, p);
      data.set([p.x, p.y, p.z, 1], i * 4);
      this.index.set(e.id, i);
    });
    this.attribute = new THREE.InstancedBufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const source = (assets.parts('star')[0] as { geometry: THREE.BufferGeometry }).geometry;
    const star = new THREE.InstancedBufferGeometry();
    star.index = source.index;
    for (const name of ['position', 'normal', 'color']) star.setAttribute(name, source.getAttribute(name));
    star.setAttribute('aPlace', this.attribute);
    star.instanceCount = all.length;
    const vertex = /* glsl */ `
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
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`;
    const mesh = new THREE.Mesh(
      star,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        vertexShader: vertex,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vC;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          void main() {
            vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
            float f = max(dot(N, V), 0.0);
            vec3 c = vC * (0.75 + 0.65 * f) + vec3(1.0, 0.9, 0.6) * pow(f, 14.0) * 1.2 + vec3(1.0, 0.75, 0.3) * pow(1.0 - f, 3.0) * 0.8;
            float d = distance(vW, cameraPosition);
            c = mix(c, hazeColor(-V), hazeAmount(cameraPosition, -V, d) * 0.6);
            gl_FragColor = vec4(c * 1.15 + echoLight(vW, N) * 0.4, 1.0);
          }`,
      }),
    );
    mesh.frustumCulled = false;
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute('aPlace', this.attribute);
    quad.instanceCount = all.length;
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
            vA = (0.75 + 0.25 * sin(a * 1.7)) * exp(-distance(aPlace.xyz, cameraPosition) * 0.014);
            vec4 m = viewMatrix * vec4(aPlace.xyz, 1.0);
            m.xy += position.xy * 1.5 * aPlace.w;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `varying vec2 vP; varying float vA; void main() { float r = length(vP); gl_FragColor = vec4(vec3(1.0, 0.66, 0.22) * pow(max(1.0 - r, 0.0), 2.4) * 0.6 * vA, 1.0); }`,
      }),
    );
    halo.frustumCulled = false;
    halo.renderOrder = 39;
    this.group.add(mesh, halo);
  }

  update(path: FlightPath, e: Entity): void {
    const i = this.index.get(e.id);
    if (i === undefined) return;
    if (!e.alive) this.attribute.setW(i, 0);
    else {
      const p = { x: 0, y: 0, z: 0 };
      path.point(e.s, e.x, e.y, p);
      this.attribute.setXYZW(i, p.x, p.y, p.z, 1);
    }
    this.attribute.needsUpdate = true;
  }
}

// --------------------------------------------------------------------------------- swarms

const MAX_BUGS = 72;

class Swarm {
  readonly group = new THREE.Group();
  private readonly meshes: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private count = 0;

  constructor(assets: Assets, model: string, private readonly scale: number) {
    for (const part of assets.parts(model)) {
      const mesh = new THREE.InstancedMesh(part.geometry, actorMaterial(materialName(part.material)), MAX_BUGS);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.meshes.push({ mesh, matrix: part.matrix });
      this.group.add(mesh);
    }
  }

  begin(): void {
    this.count = 0;
  }

  add(position: THREE.Vector3, rotation: THREE.Quaternion, scale = 1): void {
    if (this.count >= MAX_BUGS) return;
    matrix.compose(position, rotation, size.setScalar(this.scale * scale));
    for (const { mesh, matrix: local } of this.meshes) mesh.setMatrixAt(this.count, product.multiplyMatrices(matrix, local));
    this.count++;
  }

  end(): void {
    for (const { mesh } of this.meshes) {
      mesh.count = this.count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
const matrix = new THREE.Matrix4();
const product = new THREE.Matrix4();
const size = new THREE.Vector3();
const holder = new THREE.Object3D();

// ------------------------------------------------------------------------------- lanterns

type LanternState = 'lit' | 'free' | 'dead' | 'dark';

/** A lantern with a number or a short text, alone or carried by an insect. */
class Lantern {
  readonly group = new THREE.Group();
  private readonly lamp = lampMaterial();
  private readonly sign: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly halo: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private state: LanternState = 'lit';
  private light = 1;
  private grey = 0;
  private sharp = 1;
  private readonly normal = new THREE.Vector3();

  constructor(assets: Assets) {
    const model = dressActor(assets.clone('lantern_number'), this.lamp);
    model.position.set(0, 0, 0);
    this.group.add(model);
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), signMaterial());
    this.sign.renderOrder = 30;
    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uColor: { value: new THREE.Color('#ffb24a') }, uAlpha: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vP; uniform vec3 uColor; uniform float uAlpha; void main() { float r = length(vP); gl_FragColor = vec4(uColor * pow(max(1.0 - r, 0.0), 2.2) * uAlpha, 1.0); }`,
      }),
    );
    this.halo.renderOrder = 20;
    this.group.add(this.sign, this.halo);
  }

  set(option: Option, lang: Lang, dark: boolean): void {
    const long = option.label.length > 3 || (option.label.length === 0 && !!option.figure);
    const made = option.figure && option.label.length === 0 ? figureLabel(option.figure, lang) : label(option.label, long ? 'plate' : 'lantern');
    const material = this.sign.material;
    (material.uniforms.tMap as THREE.IUniform).value = made.texture;
    const height = long ? 1.32 : 1.55;
    this.sign.scale.set(height * made.aspect, height, 1);
    this.state = dark ? 'dark' : 'lit';
    this.light = dark ? 0.1 : 1;
    this.grey = 0;
    this.sharp = dark ? 0 : 1;
  }

  turn(state: LanternState): void {
    this.state = state;
  }

  update(dt: number, camera: THREE.Camera, target: boolean): void {
    const wanted = { lit: target ? 1.16 : 0.92, free: 2.6, dead: 0.25, dark: 0.12 }[this.state];
    this.light = THREE.MathUtils.damp(this.light, wanted, 9, dt);
    this.grey = THREE.MathUtils.damp(this.grey, this.state === 'dead' ? 1 : 0, 8, dt);
    this.sharp = THREE.MathUtils.damp(this.sharp, this.state === 'dark' || this.state === 'free' ? 0 : 1, 8, dt);
    const u = this.lamp.uniforms as Record<string, THREE.IUniform>;
    (u.uLight as THREE.IUniform).value = this.light;
    (u.uGrey as THREE.IUniform).value = this.grey;
    if (this.state === 'free') (u.uHeart as THREE.IUniform<THREE.Color>).value.lerp(MOONLIGHT, Math.min(1, dt * 8));
    else (u.uHeart as THREE.IUniform<THREE.Color>).value.lerp(CANDLE, Math.min(1, dt * 8));
    const s = this.sign.material.uniforms as Record<string, THREE.IUniform>;
    (s.uAlpha as THREE.IUniform).value = this.sharp;
    (s.uGrey as THREE.IUniform).value = this.grey;
    const h = this.halo.material.uniforms as Record<string, THREE.IUniform>;
    (h.uAlpha as THREE.IUniform).value = this.light * 0.34 * (1 - this.grey);
    // The writing always faces the camera and lies in front of the globe.
    this.group.updateWorldMatrix(true, false);
    this.group.getWorldQuaternion(quaternion).invert();
    this.sign.quaternion.copy(quaternion).multiply(camera.quaternion);
    this.halo.quaternion.copy(this.sign.quaternion);
    this.group.localToWorld(this.normal.set(0, -1.22, 0));
    this.normal.subVectors(camera.position, this.normal).normalize().applyQuaternion(quaternion);
    this.sign.position.set(0, -1.22, 0).addScaledVector(this.normal, 1.0);
    this.halo.position.set(0, -1.22, 0).addScaledVector(this.normal, -0.6);
    this.halo.scale.setScalar(2.7);
  }

  centre(out: THREE.Vector3): THREE.Vector3 {
    return this.group.localToWorld(out.set(0, -1.22, 0));
  }
}
const quaternion = new THREE.Quaternion();
const MOONLIGHT = new THREE.Color('#e4f1ff');
const CANDLE = new THREE.Color('#fff0b8');

/** One answer that can be struck: how it looks is up to the subclass. */
abstract class Target {
  readonly root = new THREE.Group();
  /** Seconds since it was struck, or -1. */
  protected gone = -1;
  protected good = false;
  busy = false;
  /** Smaller than 1 where many have to stand side by side. */
  size = 1;
  protected readonly random = Math.random() * 10;

  abstract show(option: Option, lang: Lang, hidden: boolean): void;
  abstract animate(dt: number, t: number, camera: THREE.Camera, target: boolean, solved: boolean): void;
  abstract heart(out: THREE.Vector3): THREE.Vector3;

  struck(good: boolean): void {
    this.gone = 0;
    this.good = good;
  }

  /** Others leave when the challenge is over. */
  leave(): void {
    if (this.gone < 0) {
      this.gone = 0;
      this.good = false;
    }
  }
}

class Captain extends Target {
  private static turn = 0;
  private readonly bodies: THREE.Object3D[] = [];
  private readonly lantern: Lantern;
  private readonly holder = new THREE.Group();
  private head: THREE.Object3D | undefined;
  private belly: THREE.Object3D | undefined;
  private readonly drift = new THREE.Vector3();
  private laugh = 0;

  constructor(assets: Assets) {
    super();
    for (const tag of ['a', 'b', 'c']) {
      const body = dressActor(assets.clone(`captain_${tag}`));
      body.position.set(0, 0, 0);
      body.visible = false;
      this.bodies.push(body);
      this.holder.add(body);
    }
    this.lantern = new Lantern(assets);
    this.lantern.group.position.set(0, -0.52, 0.66);
    this.lantern.group.scale.setScalar(0.98);
    this.holder.add(this.lantern.group);
    this.holder.scale.setScalar(1.42);
    this.root.add(this.holder);
  }

  show(option: Option, lang: Lang): void {
    const k = Captain.turn++ % 3;
    this.bodies.forEach((b, i) => (b.visible = i === k));
    const tag = 'abc'[k] as string;
    const body = this.bodies[k] as THREE.Object3D;
    this.head = body.getObjectByName(`captain_${tag}_head`);
    this.belly = body.getObjectByName(`captain_${tag}_belly`);
    this.lantern.set(option, lang, false);
    this.lantern.group.visible = true;
    this.gone = -1;
    this.laugh = 0;
    this.drift.set(0, 0, 0);
    this.holder.rotation.set(0, 0, 0);
    this.holder.position.set(0, 0, 0);
    this.root.visible = true;
  }

  override struck(good: boolean): void {
    super.struck(good);
    this.lantern.turn(good ? 'free' : 'dead');
    if (!good) this.laugh = 1;
    this.drift.set((Math.random() - 0.5) * 14, 9 + Math.random() * 5, -10);
  }

  taunt(): void {
    this.laugh = 1;
  }

  heart(out: THREE.Vector3): THREE.Vector3 {
    return this.lantern.centre(out);
  }

  animate(dt: number, t: number, camera: THREE.Camera, target: boolean, solved: boolean): void {
    const q = t + this.random;
    this.laugh = Math.max(0, this.laugh - dt * 0.8);
    const jolly = Math.sin(t * 24) * this.laugh;
    this.holder.position.set(Math.sin(q * 1.3) * 0.22, 2.72 + Math.sin(q * 2.1) * 0.28 + Math.abs(jolly) * 0.2, 0);
    this.holder.rotation.z = Math.sin(q * 1.1) * 0.07;
    this.holder.rotation.x = 0.05 + (target ? 0.08 : 0);
    if (this.head) this.head.rotation.set(jolly * 0.16 - (target ? 0.1 : 0), Math.sin(q * 0.7) * 0.3, Math.sin(q * 0.9) * 0.08);
    if (this.belly) this.belly.rotation.x = Math.sin(q * 3.1) * 0.07 + jolly * 0.1;
    this.lantern.group.rotation.set(Math.sin(q * 1.9) * 0.08, 0, Math.sin(q * 1.6) * 0.1);
    const grow = target ? 1.1 : 1;
    this.holder.scale.setScalar(THREE.MathUtils.damp(this.holder.scale.x, 1.42 * grow, 10, dt));
    this.lantern.update(dt, camera, target || solved);
    if (this.gone >= 0) {
      this.gone += dt;
      const g = this.gone;
      if (this.good) {
        this.lantern.group.visible = g < 0.12;
        this.holder.rotation.z += g * 9;
        this.holder.position.addScaledVector(this.drift, g * g * 1.6 + g * 0.4);
      } else {
        const wait = Math.max(0, g - 0.75);
        this.holder.position.addScaledVector(this.drift, wait * wait * 2.2);
        this.holder.rotation.z += wait * 2;
      }
      if (g > 2.2) this.root.visible = false;
    }
  }
}

/** A single mosquito (or nobody, for sequences) with a smaller lantern. */
class Carrier extends Target {
  readonly lantern: Lantern;
  private readonly bug: THREE.Object3D | null;
  private readonly holder = new THREE.Group();
  hidden = false;

  constructor(assets: Assets, withBug: boolean, private readonly scale: number) {
    super();
    this.lantern = new Lantern(assets);
    this.holder.add(this.lantern.group);
    this.bug = withBug ? dressActor(assets.clone('mosquito')) : null;
    if (this.bug) {
      this.bug.position.set(0, 0.42, 0.1);
      this.bug.scale.setScalar(2.1);
      this.holder.add(this.bug);
    }
    this.holder.scale.setScalar(scale);
    this.root.add(this.holder);
  }

  show(option: Option, lang: Lang, hidden: boolean): void {
    this.lantern.set(option, lang, hidden);
    this.hidden = hidden;
    this.gone = -1;
    this.lantern.group.visible = true;
    this.root.visible = true;
    this.holder.position.set(0, 0, 0);
    this.holder.rotation.set(0, 0, 0);
  }

  reveal(): void {
    this.hidden = false;
    if (this.gone < 0) this.lantern.turn('lit');
  }

  override struck(good: boolean): void {
    super.struck(good);
    this.lantern.turn(good ? 'free' : 'dead');
  }

  heart(out: THREE.Vector3): THREE.Vector3 {
    return this.lantern.centre(out);
  }

  animate(dt: number, t: number, camera: THREE.Camera, target: boolean, solved: boolean): void {
    const q = t * 1.1 + this.random;
    this.holder.position.set(Math.sin(q * 1.4) * 0.25, 1.22 * this.scale + Math.sin(q * 2.2) * 0.22, 0);
    this.holder.rotation.z = Math.sin(q * 1.7) * 0.1;
    this.holder.scale.setScalar(THREE.MathUtils.damp(this.holder.scale.x, this.scale * (target ? 1.16 : 1), 11, dt));
    this.lantern.update(dt, camera, target || solved);
    if (this.gone >= 0) {
      this.gone += dt;
      if (this.good) {
        this.holder.scale.setScalar(Math.max(0.001, this.scale * (1 + this.gone * 2) * (1 - this.gone / 0.22)));
        if (this.gone > 0.22) this.root.visible = false;
      } else {
        const w = Math.max(0, this.gone - 0.35);
        this.holder.position.y += w * w * (this.bug ? 14 : -16);
        this.holder.rotation.z += w * 3;
        if (this.gone > 1.6) this.root.visible = false;
      }
    }
  }
}

/** A gate with a shimmering skin that shows the answer. */
class Gate extends Target {
  private readonly skin: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private readonly model: THREE.Object3D;
  private open = 0;
  private shake = 0;

  constructor(assets: Assets) {
    super();
    this.model = dressActor(assets.clone('gate'));
    this.model.position.set(0, 0, 0);
    this.root.add(this.model);
    this.skin = new THREE.Mesh(
      new THREE.CircleGeometry(3.42, 64),
      new THREE.ShaderMaterial({
        uniforms: {
          ...shared(),
          tMap: { value: null },
          uAspect: { value: 1 },
          uOpen: { value: 0 },
          uTarget: { value: 0 },
          uTone: { value: new THREE.Color('#3f6bff') },
          uGrey: { value: 0 },
          uFill: { value: 0.8 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW; void main() { vP = position.xy / 3.42; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          uniform sampler2D tMap; uniform float uAspect, uOpen, uTarget, uGrey, uFill; uniform vec3 uTone;
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x);
            float swirl = texture2D(uNoise, vec2(a / 6.2831 * 2.0 + r * 0.5 - uTime * 0.03, r * 0.4 - uTime * 0.06)).r;
            float waves = 0.5 + 0.5 * sin(r * 26.0 - uTime * 4.0 + swirl * 6.0);
            vec3 deep = vec3(0.035, 0.045, 0.16);
            vec3 c = mix(deep, uTone * 0.55, smoothstep(0.35, 1.0, r) * (0.55 + 0.45 * swirl));
            c += uTone * waves * smoothstep(0.55, 1.0, r) * (0.3 + 0.5 * uTarget);
            c += uTone * smoothstep(0.88, 1.0, r) * (0.8 + 1.6 * uTarget);
            vec2 t = vP / uFill; t.x /= uAspect;
            vec2 q = t * 0.5 + 0.5;
            vec4 s = (abs(t.x) < 1.0 && abs(t.y) < 1.0) ? texture2D(tMap, q) : vec4(0.0);
            c = mix(c, s.rgb * (1.02 + 0.2 * uTarget), s.a);
            c = mix(c, vec3(dot(c, vec3(0.33))) * 0.35, uGrey);
            float hole = smoothstep(uOpen * 1.25 - 0.12, uOpen * 1.25, r + (swirl - 0.5) * 0.25 * step(0.001, uOpen));
            float edge = smoothstep(0.14, 0.0, abs(r - uOpen * 1.2)) * step(0.001, uOpen);
            gl_FragColor = vec4(c + uTone * edge * 3.0, mix(0.9, 0.96, s.a) * max(hole, edge));
          }`,
      }),
    );
    this.skin.renderOrder = 25;
    this.root.add(this.skin);
  }

  show(option: Option, lang: Lang): void {
    const u = this.skin.material.uniforms as Record<string, THREE.IUniform>;
    const made = option.figure ? figureLabel(option.figure, lang) : label(SIGNS[option.label]?.[lang] ?? option.label, 'gate');
    (u.tMap as THREE.IUniform).value = made.texture;
    const wide = made.aspect > 1.05;
    (u.uAspect as THREE.IUniform).value = made.aspect;
    (u.uFill as THREE.IUniform).value = option.figure ? 0.78 : wide ? Math.min(0.52, 0.9 / made.aspect) : 0.5;
    (u.uTone as THREE.IUniform<THREE.Color>).value.set(option.label === 'ANO' ? '#27d8b0' : option.label === 'NE' ? '#c05cff' : '#4f7dff');
    (u.uGrey as THREE.IUniform).value = 0;
    this.open = 0;
    this.gone = -1;
    this.shake = 0;
    this.root.scale.setScalar(this.size);
    this.root.visible = true;
  }

  override struck(good: boolean): void {
    super.struck(good);
    if (!good) this.shake = 1;
  }

  heart(out: THREE.Vector3): THREE.Vector3 {
    return this.root.localToWorld(out.set(0, 0, 0));
  }

  animate(dt: number, t: number, _camera: THREE.Camera, target: boolean, solved: boolean): void {
    const u = this.skin.material.uniforms as Record<string, THREE.IUniform>;
    const live = this.gone < 0;
    (u.uTarget as THREE.IUniform).value = THREE.MathUtils.damp((u.uTarget as THREE.IUniform).value as number, live && (target || solved) ? 1 : 0, 9, dt);
    if (this.gone >= 0) {
      this.gone += dt;
      if (this.good) this.open = Math.min(1, this.open + dt * 3.2);
      else (u.uGrey as THREE.IUniform).value = Math.min(1, this.gone * 3);
    }
    (u.uOpen as THREE.IUniform).value = this.open;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const wobble = Math.sin(t * 38) * this.shake * 0.12;
    const s = THREE.MathUtils.damp(this.root.scale.z, (live && target ? 1.07 : 1) * this.size, 9, dt);
    this.root.scale.set(s + wobble, s - wobble, s);
    this.skin.position.z = Math.sin(t * 30) * this.shake * 0.5;
  }
}

/** The bodies for new answers, never one for two of them: first those that are free, then the ones that have been leaving for longest. */
export function lend<T>(pool: readonly T[], leaving: ReadonlySet<T>, visible: (body: T) => boolean): T[] {
  const busy = [...leaving].filter((body) => pool.includes(body) && visible(body));
  return [...pool.filter((body) => !busy.includes(body)), ...busy];
}

// ------------------------------------------------------------------------------ the whole

export interface ActorHooks {
  /** Model of an obstacle; the scenery decides. Unit: path space size of the entity. */
  obstacle(e: Entity): THREE.Object3D | null;
  sparks: Sparks;
  flash: Flash;
  lang(): Lang;
}

export class Actors {
  readonly group = new THREE.Group();
  private readonly dust: Dust;
  private readonly bugs: Swarm;
  private readonly armored: Swarm;
  private readonly things = new Map<number, { e: Entity; object: THREE.Object3D; age: number }>();
  private readonly captains: Captain[] = [];
  private readonly carriers: Carrier[] = [];
  private readonly lanterns: Carrier[] = [];
  private readonly gates: Gate[] = [];
  private readonly door: THREE.Object3D;
  private readonly doorParts: { left: THREE.Object3D; right: THREE.Object3D; lock: THREE.Object3D };
  private doorOpen = -1;
  private doorS = 0;
  /** Targets of the running challenge, in option order. */
  private active: Target[] = [];
  private readonly leaving = new Set<Target>();
  private readonly spots = new Map<Target, { s: number; x: number; y: number }>();
  private readonly reticle: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly beams: { from: THREE.Vector3; t: number }[] = [];
  private shownChallenge = 0;
  private shownRow = -1;
  private approach = 0;
  /** How far a swarm that flies along is behind its place after a strike (see `Show`). */
  behind = 0;
  private readonly p = new THREE.Vector3();

  constructor(
    assets: Assets,
    private readonly flight: Flight,
    private readonly hooks: ActorHooks,
  ) {
    const { path, entities } = flight;
    this.dust = new Dust(assets, path, entities);
    this.bugs = new Swarm(assets, 'mosquito', 2.0);
    this.armored = new Swarm(assets, 'mosquito_armored', 2.15);
    this.group.add(this.dust.group, this.bugs.group, this.armored.group);
    for (let i = 0; i < 4; i++) this.captains.push(new Captain(assets));
    for (let i = 0; i < 9; i++) this.carriers.push(new Carrier(assets, true, 1.02));
    for (let i = 0; i < 6; i++) this.lanterns.push(new Carrier(assets, false, 1.35));
    for (let i = 0; i < 4; i++) this.gates.push(new Gate(assets));
    for (const t of [...this.captains, ...this.carriers, ...this.lanterns, ...this.gates]) {
      t.root.visible = false;
      this.group.add(t.root);
    }
    this.door = dressActor(assets.clone('moongate'));
    this.doorParts = {
      left: this.door.getObjectByName('moongate_left') as THREE.Object3D,
      right: this.door.getObjectByName('moongate_right') as THREE.Object3D,
      lock: this.door.getObjectByName('moongate_lock') as THREE.Object3D,
    };
    this.door.visible = false;
    this.group.add(this.door);
    for (const e of entities) {
      let object: THREE.Object3D | null = null;
      if (e.kind === 'ring') object = dressActor(assets.clone('moonring'));
      else if (e.kind === 'gem') object = dressActor(assets.clone('moonstone'));
      else if (e.kind !== 'dust' && e.kind !== 'bug') object = hooks.obstacle(e);
      if (!object) continue;
      const holder = new THREE.Group();
      holder.add(object);
      place(holder, path, e.s, e.kind === 'beam' ? 0 : e.x, e.kind === 'post' || e.kind === 'fall' ? 0 : e.y);
      holder.visible = false;
      this.group.add(holder);
      this.things.set(e.id, { e, object: holder, age: 0 });
    }
    this.reticle = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uAlpha: { value: 0 }, uColor: { value: new THREE.Color('#8fffe0') } },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform float uTime, uAlpha; uniform vec3 uColor;
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x);
            float dash = smoothstep(0.1, 0.2, abs(fract(a / 6.2831 * 6.0 + uTime * 0.25) - 0.5));
            float ring = smoothstep(0.045, 0.0, abs(r - 0.86)) * dash;
            float inner = smoothstep(0.02, 0.0, abs(r - 0.78)) * 0.5;
            float tick = smoothstep(0.03, 0.0, abs(abs(vP.x) - abs(vP.y))) * step(0.9, r) * step(r, 0.99);
            gl_FragColor = vec4(uColor * (ring + inner + tick) * uAlpha * 1.5, 1.0);
          }`,
      }),
    );
    this.reticle.renderOrder = 55;
    this.reticle.frustumCulled = false;
    this.group.add(this.reticle);
  }

  /** World position of the centre of option `index`. */
  optionPosition(index: number, out: THREE.Vector3): THREE.Vector3 | null {
    const target = this.active[index];
    return target ? target.heart(out) : null;
  }

  // ------------------------------------------------------------------------- challenges

  private pool(c: Challenge): Target[] {
    switch (c.task.mechanic) {
      case 'pick':
        return this.captains;
      case 'hunt':
        return this.carriers;
      case 'chain':
        return this.lanterns;
      case 'gates':
      case 'tunnel':
        return this.gates;
      case 'lock':
        return [];
    }
  }

  private present(c: Challenge): void {
    for (const t of this.active) {
      t.leave();
      this.leaving.add(t);
    }
    const bodies = lend(this.pool(c), this.leaving, (t) => t.root.visible);
    // The rings of neighbouring gates must not cover each other.
    const [first, second] = c.options;
    const size = c.task.mechanic === 'gates' && first && second ? Math.min(1, Math.abs(second.x - first.x) / 8.4) : 1;
    this.active = c.options.map((option, i) => {
      const target = bodies[i] as Target;
      this.leaving.delete(target);
      target.size = size;
      target.show(option, this.hooks.lang(), c.task.mechanic === 'hunt' && !c.revealed);
      return target;
    });
    if (c.task.mechanic === 'lock') {
      this.doorS = c.anchor;
      this.doorOpen = -1;
      place(this.door, this.flight.path, c.anchor, 0, 0);
      this.door.visible = true;
      this.doorParts.left.position.set(0, 0, 0);
      this.doorParts.right.position.set(0, 0, 0);
    }
    this.approach = c.row > 0 ? 0.55 : 1;
  }

  handle(event: FlightEvent): void {
    const { flight, hooks } = this;
    const c = flight.challenge;
    switch (event.type) {
      case 'answer': {
        const target = this.active[event.index];
        if (target) {
          target.heart(this.p);
          target.struck(event.correct);
          if (event.correct) this.free(this.p, event.last);
          else {
            hooks.sparks.burst({ position: this.p, count: 26, colors: ['#5a5f8a', '#8088b8', '#3a3f66'], spread: 6, size: 0.6, life: 0.9, power: 0.5 }, G.uTime.value);
            hooks.flash.fire(this.p, '#6a70b8', 4, 0.35);
          }
        } else if (event.correct && c?.task.mechanic === 'lock') {
          this.doorOpen = 0;
          this.door.localToWorld(this.p.set(0, 0, 1));
          this.free(this.p, true);
        }
        break;
      }
      case 'dust':
      case 'catch': {
        const e = flight.entities.find((x) => x.id === event.id);
        if (!e) break;
        if (event.type === 'dust') this.dust.update(flight.path, e);
        flight.path.point(e.s, e.x, e.y, this.p);
        if (event.type === 'dust') hooks.sparks.burst({ position: this.p, count: 7, colors: ['#ffe9a0', '#ffc04a'], spread: 4, size: 0.24, life: 0.55 }, G.uTime.value);
        else {
          hooks.sparks.burst({ position: this.p, count: 16, colors: event.armored ? ['#ff5a5a', '#ffd36b', '#ffffff'] : ['#c79bff', '#ff8fb0', '#ffffff'], spread: 9, size: 0.2, life: 0.55, power: 0.9 }, G.uTime.value);
          hooks.sparks.burst({ position: this.p, count: 2, colors: ['#ffffff'], spread: 5, size: 0.36, life: 0.5, shape: 1, power: 0.9 }, G.uTime.value);
        }
        break;
      }
      case 'ring':
      case 'gem':
      case 'reveal':
      case 'smash':
      case 'crash':
      case 'sting': {
        const thing = this.things.get(event.id);
        const e = thing?.e ?? flight.entities.find((x) => x.id === event.id);
        if (!e) break;
        flight.path.point(e.s, e.kind === 'beam' ? flight.x : e.x, e.kind === 'post' || e.kind === 'fall' ? flight.y : e.y, this.p);
        if (event.type === 'ring') {
          hooks.sparks.burst({ position: this.p, count: 70, colors: ['#9fdcff', '#ffffff', '#ffe08a'], spread: 12, size: 0.24, life: 0.8, radius: 3.4, power: 1.1 }, G.uTime.value);
        } else if (event.type === 'gem') {
          hooks.flash.fire(this.p, '#4c5a70', 6, 0.7);
          hooks.sparks.burst({ position: this.p, count: 70, colors: ['#9fc4ff', '#ffffff', '#c9b0ff'], spread: 10, size: 0.36, life: 1.3, shape: 1 }, G.uTime.value);
        } else if (event.type === 'reveal') {
          if (thing) thing.age = 0;
          hooks.sparks.burst({ position: this.p, count: 30, colors: ['#8fffe0', '#ffffff'], spread: 5, size: 0.26, life: 0.9 }, G.uTime.value);
        } else {
          hooks.sparks.burst({ position: this.p, count: 26, colors: event.type === 'sting' ? ['#ff5a6e', '#ffd36b'] : ['#ffffff', '#b8c4ff', '#ffe08a'], spread: 9, size: 0.34, life: 0.7, shape: 1 }, G.uTime.value);
        }
        break;
      }
      case 'fall':
        if (event.landed) {
          const thing = this.things.get(event.id);
          if (thing) {
            flight.path.point(thing.e.s, thing.e.x, -flight.path.frame(thing.e.s, frame).height, this.p);
            hooks.sparks.burst({ position: this.p, count: 40, colors: ['#bfa8ff', '#7fe8ff', '#ffffff'], spread: 11, size: 0.34, life: 1, gravity: 9 }, G.uTime.value);
          }
        }
        break;
      default:
        break;
    }
  }

  /** Moonlight escapes and rises to the moon. */
  private free(at: THREE.Vector3, big: boolean): void {
    const { sparks, flash } = this.hooks;
    flash.fire(at, big ? '#a9bcd6' : '#6f7f95', big ? 9 : 5.5, big ? 0.7 : 0.45);
    sparks.burst({ position: at, count: big ? 90 : 34, colors: ['#ffffff', '#bfe0ff', '#ffe9a0'], spread: big ? 13 : 9, size: 0.36, life: big ? 1.4 : 0.8 }, G.uTime.value);
    sparks.burst({ position: at, count: big ? 26 : 8, colors: ['#ffe27a', '#ffffff'], spread: 9, size: 0.5, life: 1.2, shape: 1 }, G.uTime.value);
    if (big) this.beams.push({ from: at.clone(), t: 0 });
  }

  // ----------------------------------------------------------------------------- update

  update(dt: number, camera: THREE.Camera): void {
    const { flight } = this;
    const { path } = flight;
    const t = G.uTime.value;
    const c = flight.challenge;

    // Swarms.
    this.bugs.begin();
    this.armored.begin();
    for (const e of flight.entities) {
      if (e.s > flight.s + 125) break;
      if (e.s < flight.s - 20) continue;
      if (e.kind === 'dust') {
        if (e.pulled && e.alive) this.dust.update(path, e);
        continue;
      }
      if (e.kind === 'bug') {
        if (!e.alive) continue;
        place(holder, path, e.s, e.x, e.y);
        if (e.stunned > 0) {
          holder.rotateZ(Math.sin(t * 5 + e.phase) * 0.6 + t * 2.4);
          holder.position.y -= 0.3;
        } else {
          holder.rotateY(Math.sin(t * 1.9 + e.phase) * 0.35);
          holder.rotateZ(Math.sin(t * 2.7 + e.phase) * 0.18);
        }
        const near = THREE.MathUtils.clamp((125 - (e.s - flight.s)) / 25, 0.001, 1);
        (e.armored ? this.armored : this.bugs).add(holder.position, holder.quaternion, near);
        continue;
      }
      const thing = this.things.get(e.id);
      if (thing) this.thing(thing, dt, t);
    }
    this.bugs.end();
    this.armored.end();

    // The running challenge.
    if (c && (c.id !== this.shownChallenge || c.row !== this.shownRow)) {
      this.shownChallenge = c.id;
      this.shownRow = c.row;
      this.present(c);
    }
    if (!c && this.active.length > 0) {
      for (const target of this.active) {
        target.leave();
        this.leaving.add(target);
      }
      this.active = [];
    }
    if (c?.task.mechanic === 'hunt' && c.revealed) for (const target of this.active) if (target instanceof Carrier && target.hidden) target.reveal();
    this.approach = THREE.MathUtils.damp(this.approach, 0, 3.4, dt);
    let shown = false;
    if (c) {
      this.active.forEach((target, i) => {
        const option = c.options[i] as Option;
        if (!option.gone || !this.spots.has(target)) {
          const s = flight.s + c.distance - (c.anchor < 0 ? this.behind : 0);
          const from = c.anchor < 0 || c.row > 0 ? this.approach : 0;
          this.spots.set(target, { s: s + from * 60, x: option.x * (1 + from * 1.6), y: option.y + from * from * 16 });
        }
        const spot = this.spots.get(target) as { s: number; x: number; y: number };
        place(target.root, path, spot.s, spot.x, spot.y);
        const aimed = c.phase === 'think' && c.target === i && !option.gone;
        target.animate(dt, t, camera, aimed, c.solved && option.good);
        if (aimed) {
          shown = true;
          target.heart(this.p);
          this.reticle.position.copy(this.p);
          this.reticle.quaternion.copy(camera.quaternion);
          this.reticle.scale.setScalar(THREE.MathUtils.damp(this.reticle.scale.x, target instanceof Gate ? 4.6 : target instanceof Captain ? 2.7 : 2.1, 12, dt));
        }
      });
    }
    const alpha = this.reticle.material.uniforms.uAlpha as THREE.IUniform;
    alpha.value = THREE.MathUtils.damp(alpha.value as number, shown ? 1 : 0, 14, dt);
    this.reticle.visible = (alpha.value as number) > 0.01;
    for (const target of this.leaving) {
      if (!target.root.visible) {
        this.leaving.delete(target);
        this.spots.delete(target);
        continue;
      }
      target.animate(dt, t, camera, false, false);
      const spot = this.spots.get(target);
      if (spot && spot.s < flight.s - 25) target.root.visible = false;
    }

    // The number lock stays where it is; the leaves slide apart.
    if (this.door.visible) {
      this.doorParts.lock.rotation.y = this.doorOpen >= 0 ? this.doorOpen * 7 : Math.sin(t * 0.7) * 0.25;
      if (this.doorOpen >= 0) {
        this.doorOpen += dt;
        const k = THREE.MathUtils.smootherstep(this.doorOpen, 0.15, 1.15);
        this.doorParts.left.position.x = -k * 9.4;
        this.doorParts.right.position.x = k * 9.4;
        this.doorParts.lock.position.z = 0.95 + k * 1.5;
        this.doorParts.lock.scale.setScalar(Math.max(0.001, 1 - k));
      } else this.doorParts.lock.scale.setScalar(1);
      if (this.doorS < flight.s - 25) this.door.visible = false;
    }

    // Freed light flies up to the moon.
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const beam = this.beams[i] as { from: THREE.Vector3; t: number };
      beam.t += dt * 0.75;
      if (beam.t >= 1) {
        this.beams.splice(i, 1);
        continue;
      }
      const k = beam.t * beam.t;
      this.p.copy(beam.from).addScaledVector(G.uMoonDir.value, k * 170).addScaledVector(UP, Math.sin(beam.t * Math.PI) * 9);
      this.p.x += Math.sin(beam.t * 14) * 1.4;
      this.hooks.sparks.burst({ position: this.p, count: 3, colors: ['#ffffff', '#cfe6ff', '#fff0b8'], spread: 1.4, size: 0.75, life: 0.75 }, G.uTime.value);
    }
  }

  private thing(thing: { e: Entity; object: THREE.Object3D; age: number }, dt: number, t: number): void {
    const { e, object } = thing;
    const { flight } = this;
    if (!e.alive || e.hidden) {
      object.visible = false;
      if (e.hidden && e.alive && Math.random() < dt * 5 && e.s > flight.s) {
        // A secret glints now and then.
        flight.path.point(e.s, e.x, e.y, this.p);
        this.hooks.sparks.burst({ position: this.p, count: 1, colors: ['#8fffe0'], spread: 0.8, size: 0.5, life: 0.7, radius: 1.2, shape: 1, power: 0.9 }, G.uTime.value);
      }
      return;
    }
    object.visible = true;
    thing.age += dt;
    const inner = object.children[0] as THREE.Object3D;
    if (e.kind === 'ring') {
      inner.rotation.z = t * 0.7 + e.phase;
      const s = 1 + 0.035 * Math.sin(t * 3 + e.phase);
      inner.scale.setScalar(s);
    } else if (e.kind === 'gem') {
      inner.rotation.y = t * 1.3 + e.phase;
      inner.position.y = Math.sin(t * 1.8 + e.phase) * 0.3;
      inner.scale.setScalar(1.45 * Math.min(1, thing.age * 3) * (1 + 0.6 * Math.max(0, 0.35 - thing.age)));
    } else if (e.kind === 'fall') {
      const k = e.fallen;
      inner.position.y = (1 - k * k) * 42;
      inner.rotation.z = (1 - k) * 0.35;
      object.visible = k > 0;
    }
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (node instanceof THREE.InstancedMesh) node.dispose();
    });
  }
}
