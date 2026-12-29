import * as THREE from 'three';

import { GLSL_HAZE, GLSL_SHARED, shared } from '../globals';

/**
 * Steam and smoke: soft clouds that rise, spread and drift away with the wind, lit by whatever lamp is near. Whoever makes them only says where
 * they come out; they stay in the air behind something that moves.
 */

export interface Breath {
  /** Way out and speed of the steam. */
  at: THREE.Vector3;
  speed: THREE.Vector3;
  /** Size at the start and at the end, seconds until it is gone. */
  size: number;
  grow: number;
  life: number;
  /** How far it covers what is behind it, 0 to 1. */
  dense?: number;
  /** Colour in white light, and light of its own (a fire below it). */
  tone?: THREE.ColorRepresentation;
  glow?: number;
  /** How far the start and the speed vary. */
  spread?: number;
}

/** Something that breathes all the time. */
export interface Vent extends Breath {
  /** Clouds in a second, and how strong it is at the moment. */
  rate: number;
  power: number;
  /** Not thinned out by the wind of the place: it belongs to something indoors. */
  waiting: number;
}

interface Cloud {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  grow: number;
  dense: number;
  tone: THREE.Color;
  glow: number;
  seed: number;
  far: number;
}

/** Vents farther away than this rest. */
const VIEW = 170;

export class Steam {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** What blows it away, in units per second. */
  readonly wind = new THREE.Vector3(0.8, 0, 0.3);
  private readonly clouds: Cloud[] = [];
  private readonly spare: Cloud[] = [];
  private readonly vents: Vent[] = [];
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly v = new THREE.Vector3();

  constructor(private readonly most = 620) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const lane = (size: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.place = lane(4);
    this.look = lane(4);
    this.tone = lane(3);
    g.setAttribute('aPlace', this.place);
    g.setAttribute('aLook', this.look);
    g.setAttribute('aTone', this.tone);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace, aLook; attribute vec3 aTone;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          varying vec2 vP; varying vec4 vLook; varying vec3 vC, vUp; varying vec4 vHaze;
          void main() {
            vP = position.xy; vLook = aLook;
            vec3 p = aPlace.xyz, ray = p - cameraPosition;
            float d = length(ray);
            ray /= d;
            // Lamps shine through it, therefore they count from every side.
            vec3 lamps = vec3(0.0);
            for (int i = 0; i < 8; i++) {
              float k = clamp(1.0 - distance(uLampPos[i].xyz, p) / (uLampPos[i].w * 1.25 + aPlace.w), 0.0, 1.0);
              lamps += uLampColor[i] * k * k;
            }
            vC = aTone * (uAmbientTop * 1.5 + uMoonColor * 0.5 + lamps * 1.3);
            vUp = aTone * (uAmbientBottom * 1.2 + lamps * 0.7) + vec3(1.3, 0.5, 0.16) * aLook.z;
            float haze = hazeAmount(cameraPosition, ray, d);
            vHaze = vec4(hazeColor(ray), haze * 0.8);
            vLook.y *= smoothstep(1.2, 6.5, d);
            vec4 m = viewMatrix * vec4(p, 1.0);
            float a = aLook.x * 6.28 + aLook.w * 0.35;
            m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aPlace.w;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec4 vLook; varying vec3 vC, vUp; varying vec4 vHaze;
          uniform sampler2D uNoise; uniform float uTime;
          void main() {
            float r = length(vP);
            if (r > 1.0 || vLook.y < 0.004) discard;
            vec2 q = vP * 0.2 + vLook.x * 7.0;
            float n = texture2D(uNoise, q + vLook.w * 0.02).r * 0.62 + texture2D(uNoise, q * 2.7 - vLook.w * 0.03).g * 0.38;
            float body = 1.0 - r + (n - 0.5) * 1.1;
            float a = smoothstep(0.05, 0.8, body) * smoothstep(1.0, 0.6, r) * vLook.y;
            // Lighter on top and where it is thick.
            vec3 c = mix(vUp, vC, clamp(0.55 + 0.35 * vP.y + (n - 0.5) * 1.5, 0.0, 1.0)) * (0.72 + 0.6 * n);
            gl_FragColor = vec4(mix(c, vHaze.rgb, vHaze.a), a);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 38;
  }

  /** One cloud. */
  puff({ at, speed, size, grow, life, dense = 0.5, tone = '#ffffff', glow = 0, spread = 0.3 }: Breath): void {
    if (this.clouds.length >= this.most) return;
    const cloud = this.spare.pop() ?? { at: new THREE.Vector3(), speed: new THREE.Vector3(), age: 0, life: 1, size: 1, grow: 1, dense: 1, tone: new THREE.Color(), glow: 0, seed: 0, far: 0 };
    const near = (): number => (Math.random() * 2 - 1) * spread;
    cloud.at.set(at.x + near() * size, at.y + near() * size, at.z + near() * size);
    const fast = speed.length() * spread + 0.25;
    cloud.speed.set(speed.x + near() * fast, speed.y + near() * fast, speed.z + near() * fast);
    Object.assign(cloud, { age: 0, life: life * (0.75 + 0.5 * Math.random()), size: size * (0.8 + 0.4 * Math.random()), grow: grow * (0.75 + 0.5 * Math.random()), dense, glow, seed: Math.random() });
    cloud.tone.set(tone);
    this.clouds.push(cloud);
  }

  /** Something that breathes by itself from now on. Its place, speed and power can be changed at any time. */
  vent(o: Breath & { rate: number; power?: number }): Vent {
    const vent: Vent = { ...o, power: o.power ?? 1, waiting: Math.random() };
    this.vents.push(vent);
    return vent;
  }

  update(dt: number, camera: THREE.Camera): void {
    const { clouds, vents, v, wind, place, look, tone } = this;
    for (const vent of vents) {
      if (vent.power <= 0.02 || vent.at.distanceToSquared(camera.position) > VIEW * VIEW) continue;
      vent.waiting += dt * vent.rate * vent.power;
      for (; vent.waiting > 1; vent.waiting--) this.puff(vent);
    }
    for (let i = clouds.length - 1; i >= 0; i--) {
      const cloud = clouds[i] as Cloud;
      cloud.age += dt;
      if (cloud.age > cloud.life) {
        this.spare.push(cloud);
        clouds[i] = clouds[clouds.length - 1] as Cloud;
        clouds.pop();
        continue;
      }
      // It shoots out, slows down, and then goes with the wind.
      cloud.speed.lerp(v.copy(wind).setY(0.9), 1 - Math.exp(-dt * 1.5));
      cloud.at.addScaledVector(cloud.speed, dt);
      cloud.far = cloud.at.distanceToSquared(camera.position);
    }
    clouds.sort((a, b) => b.far - a.far);
    clouds.forEach((cloud, i) => {
      const t = cloud.age / cloud.life;
      const size = cloud.size + (cloud.grow - cloud.size) * (1 - (1 - t) ** 2);
      place.setXYZW(i, cloud.at.x, cloud.at.y, cloud.at.z, size);
      look.setXYZW(i, cloud.seed, cloud.dense * Math.min(1, t * 9) * (1 - t) ** 1.2, cloud.glow * (1 - t) ** 3, cloud.age);
      tone.setXYZ(i, cloud.tone.r, cloud.tone.g, cloud.tone.b);
    });
    for (const lane of [place, look, tone]) {
      lane.clearUpdateRanges();
      lane.addUpdateRange(0, clouds.length * lane.itemSize);
      lane.needsUpdate = true;
    }
    this.mesh.geometry.instanceCount = clouds.length;
    this.mesh.visible = clouds.length > 0;
  }

  /** Everything in the air is gone: after a jump to another place. */
  clear(): void {
    this.spare.push(...this.clouds.splice(0));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
