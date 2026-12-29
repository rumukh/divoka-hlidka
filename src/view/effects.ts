import * as THREE from 'three';

import { GLSL_ATMOSPHERE, GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';

/** Sparks, trails and glows. Everything additive lives here. */

const QUAD = new THREE.InstancedBufferGeometry();
QUAD.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
QUAD.setIndex([0, 1, 2, 0, 2, 3]);

function quad(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', QUAD.getAttribute('position'));
  g.setIndex(QUAD.getIndex());
  return g;
}

const GLSL_SHAPES = /* glsl */ `
float shape(vec2 p, float kind) {
  float r = length(p);
  if (kind < 0.5) return exp(-r * r * 9.0) + exp(-r * r * 60.0) * 1.5;
  if (kind < 1.5) {
    float a = atan(p.x, p.y), s = 6.2831853 / 5.0;
    a = abs(mod(a + s * 0.5, s) - s * 0.5);
    float edge = 0.42 / cos(a - 0.0) * mix(1.0, 0.46, smoothstep(0.0, s * 0.5, a));
    return smoothstep(edge + 0.05, edge - 0.03, r) + 0.35 * exp(-r * r * 6.0);
  }
  if (kind < 2.5) {
    vec2 q = p * 1.75; q.y += 0.12; q.x = abs(q.x);
    float h = q.x * q.x + q.y * q.y - 0.5;
    float f = h * h * h - q.x * q.x * q.y * q.y * q.y;
    return smoothstep(0.012, -0.012, f) + 0.25 * exp(-r * r * 6.0);
  }
  if (kind < 3.5) {
    float ring = smoothstep(0.12, 0.0, abs(r - 0.62));
    return ring * 0.8 + smoothstep(0.14, 0.05, length(p - vec2(-0.24, 0.26))) + 0.08 * step(r, 0.62);
  }
  if (kind < 4.5) {
    float a = atan(p.y, p.x), s = 6.2831853 / 6.0;
    a = mod(a + s * 0.5, s) - s * 0.5;
    vec2 q = vec2(cos(a), sin(a)) * r;
    float arm = smoothstep(0.06, 0.02, abs(q.y)) * step(q.x, 0.72);
    float twig = smoothstep(0.05, 0.02, abs(abs(q.y) - (q.x - 0.36) * 0.9)) * step(0.36, q.x) * step(q.x, 0.62);
    return arm + twig;
  }
  if (kind < 5.5) {
    float head = smoothstep(0.24, 0.18, length((p - vec2(-0.16, -0.42)) * vec2(0.85, 1.15)));
    float stem = smoothstep(0.05, 0.03, abs(p.x - 0.04)) * step(-0.42, p.y) * step(p.y, 0.6);
    float flag = smoothstep(0.08, 0.04, abs(p.y - 0.55 + (p.x - 0.04) * 0.7)) * step(0.04, p.x) * step(p.x, 0.42);
    return head + stem + flag;
  }
  // Streak along the direction of flight.
  if (kind < 6.5) return exp(-p.x * p.x * 34.0) * smoothstep(1.0, 0.1, abs(p.y)) * 1.4;
  if (kind < 7.5) {
    float wide = 0.4 * (1.0 - p.y * p.y / 0.6) * (1.0 - 0.3 * p.y);
    float leaf = smoothstep(0.05, -0.03, abs(p.x) - wide) * step(abs(p.y), 0.77);
    float vein = smoothstep(0.06, 0.01, abs(p.x)) + 0.6 * smoothstep(0.05, 0.0, abs(fract((p.y - abs(p.x) * 0.9) * 4.0) - 0.5) * 0.25);
    float stem = smoothstep(0.06, 0.03, abs(p.x - 0.12 * (p.y + 0.75))) * step(-0.98, p.y) * step(p.y, -0.6);
    return leaf * (0.95 - 0.5 * min(vein, 1.0)) + stem * 0.7;
  }
  if (kind < 8.5) {
    float x = p.x - 0.22 * p.y * p.y + 0.06;
    float up = (p.y - 0.12) / 0.8;
    float vane = smoothstep(0.04, -0.03, abs(x) - 0.25 * sqrt(max(1.0 - up * up, 0.0)) * smoothstep(-0.7, -0.2, p.y));
    float barbs = 0.8 + 0.2 * sin((p.y - abs(x) * 0.8) * 44.0);
    float quill = smoothstep(0.045, 0.015, abs(x)) * step(-0.95, p.y) * step(p.y, 0.7);
    return vane * barbs * 0.8 + quill * 0.6;
  }
  float paper = smoothstep(0.03, -0.02, max(abs(p.x) - 0.7, abs(p.y) - 0.47));
  float flap = smoothstep(0.06, 0.02, abs(p.y - 0.47 + (0.7 - abs(p.x)) * 0.75)) * step(-0.05, p.y);
  float seal = smoothstep(0.17, 0.12, length(p - vec2(0.0, -0.04)));
  return paper * (0.8 - 0.55 * max(flap, seal));
}
`;

export interface Burst {
  position: THREE.Vector3;
  count: number;
  /** Base velocity and random spread. */
  velocity?: THREE.Vector3;
  spread?: number;
  life?: number;
  size?: number;
  colors: readonly THREE.ColorRepresentation[];
  /** 0 spark, 1 star, 2 heart, 3 bubble, 4 snowflake, 5 note, 6 streak, 7 leaf, 8 feather, 9 letter. */
  shape?: number;
  gravity?: number;
  /** Start positions scattered in this radius. */
  radius?: number;
  /** Brightness. */
  power?: number;
}

/** Ring buffer of particles that live entirely in the vertex shader. */
export class Sparks {
  readonly mesh: THREE.Mesh;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly speed: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly kind: THREE.InstancedBufferAttribute;
  private next = 0;
  private readonly color = new THREE.Color();

  constructor(private readonly capacity = 3000) {
    const g = quad();
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.speed = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    for (const a of [this.place, this.speed, this.tone, this.kind]) a.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) this.place.setW(i, -100);
    g.setAttribute('aPlace', this.place);
    g.setAttribute('aSpeed', this.speed);
    g.setAttribute('aTone', this.tone);
    g.setAttribute('aKind', this.kind);
    g.instanceCount = capacity;
    const material = new THREE.ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aSpeed, aTone, aKind;
        uniform float uTime;
        varying vec2 vP; varying vec4 vTone; varying float vKind;
        void main() {
          float age = uTime - aPlace.w;
          float life = aKind.x;
          float t = age / life;
          vP = position.xy; vTone = aTone; vKind = aKind.z;
          if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float drag = 1.6;
          vec3 v = aSpeed.xyz;
          vec3 p = aPlace.xyz + v * (1.0 - exp(-drag * age)) / drag;
          p.y -= aKind.w * age * age * 0.5;
          float seed = fract(aPlace.w * 13.7 + aSpeed.w * 7.1);
          p += vec3(sin(age * 3.0 + seed * 40.0), cos(age * 2.6 + seed * 70.0), sin(age * 2.2 + seed * 90.0)) * 0.12 * age;
          float size = aKind.y * smoothstep(0.0, 0.08, t) * (1.0 - t * t);
          vTone.a = 1.0 - t;
          vec4 m = viewMatrix * vec4(p, 1.0);
          float near = smoothstep(1.5, 6.5, -m.z);
          vTone.a *= near;
          size *= 0.35 + 0.65 * near;
          vec2 q = position.xy;
          if (aKind.z > 5.5 && aKind.z < 6.5) {
            vec3 vv = (viewMatrix * vec4(v * exp(-drag * age), 0.0)).xyz;
            vec2 d = normalize(vv.xy + vec2(1e-4, 0.0));
            q = vec2(q.x * d.y + q.y * d.x * 1.0, -q.x * d.x + q.y * d.y) * vec2(1.0);
            q *= vec2(1.0);
            m.xy += (position.x * vec2(d.y, -d.x) * 0.5 + position.y * d * (1.0 + length(vv.xy) * 0.06)) * size;
          } else {
            float a = seed * 6.28 + age * (seed - 0.5) * 5.0;
            if (aKind.z < 0.5 || (aKind.z > 4.5 && aKind.z < 5.5)) a = 0.0;
            if (aKind.z > 8.5) a = sin(a) * 0.5;
            m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * q * size;
          }
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec4 vTone; varying float vKind;
        ${GLSL_SHAPES}
        void main() {
          float s = shape(vP, vKind);
          gl_FragColor = vec4(vTone.rgb * s * vTone.a, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50;
  }

  burst(options: Burst, now: number): void {
    const { position, count, velocity, spread = 4, life = 0.9, size = 0.3, colors, shape = 0, gravity = 0, radius = 0, power = 1.6 } = options;
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.capacity;
      // Random direction in a ball.
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const m = 0.35 + 0.65 * Math.random();
      const dx = Math.cos(a) * r;
      const dz = Math.sin(a) * r;
      this.place.setXYZW(k, position.x + dx * radius * Math.random(), position.y + u * radius * Math.random(), position.z + dz * radius * Math.random(), now - Math.random() * 0.02);
      this.speed.setXYZW(k, (velocity?.x ?? 0) + dx * spread * m, (velocity?.y ?? 0) + u * spread * m, (velocity?.z ?? 0) + dz * spread * m, Math.random());
      this.color.set(colors[Math.floor(Math.random() * colors.length)] as THREE.ColorRepresentation).multiplyScalar(power);
      this.tone.setXYZW(k, this.color.r, this.color.g, this.color.b, 1);
      this.kind.setXYZW(k, life * (0.6 + 0.6 * Math.random()), size * (0.6 + 0.7 * Math.random()), shape, gravity);
    }
    for (const a of [this.place, this.speed, this.tone, this.kind]) a.needsUpdate = true;
  }
}

/** A light band that follows a point (wing tips, turbo). */
export class Ribbon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly points: THREE.Vector3[];
  private readonly position: THREE.BufferAttribute;
  private readonly before: THREE.BufferAttribute;
  private readonly uniforms;
  private started = false;

  constructor(
    private readonly length = 26,
    width = 0.12,
    color: THREE.ColorRepresentation = '#ffffff',
  ) {
    this.points = Array.from({ length }, () => new THREE.Vector3());
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(length * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.before = new THREE.BufferAttribute(new Float32Array(length * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    const side = new Float32Array(length * 2 * 2);
    const index: number[] = [];
    for (let i = 0; i < length; i++) {
      side[i * 4] = 1;
      side[i * 4 + 2] = -1;
      side[i * 4 + 1] = side[i * 4 + 3] = i / (length - 1);
      if (i < length - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', this.position);
    g.setAttribute('aBefore', this.before);
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 2));
    g.setIndex(index);
    this.uniforms = { ...shared(), uWidth: { value: width }, uColor: { value: new THREE.Color(color) }, uPower: { value: 1 } };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aBefore; attribute vec2 aSide;
        uniform float uWidth;
        varying vec2 vS; varying float vNear;
        void main() {
          vS = aSide;
          vec4 a = viewMatrix * vec4(position, 1.0);
          vNear = smoothstep(2.0, 7.5, -a.z);
          vec4 b = viewMatrix * vec4(aBefore, 1.0);
          // The direction on the screen, without dividing by a depth that is zero beside the camera.
          vec2 d = a.xy * max(-b.z, 0.5) - b.xy * max(-a.z, 0.5);
          float l = length(d);
          d = l > 1e-5 ? d / l : vec2(1.0, 0.0);
          a.xy += vec2(-d.y, d.x) * aSide.x * uWidth * (1.0 - aSide.y * 0.85);
          gl_Position = projectionMatrix * a;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vS; varying float vNear; uniform vec3 uColor; uniform float uPower;
        void main() {
          // Never below zero: at smoothed edges vS.x is a little more than 1, and light would be taken away.
          float across = max(1.0 - vS.x * vS.x, 0.0) * vNear;
          float along = pow(max(1.0 - vS.y, 0.0), 1.7);
          gl_FragColor = vec4(uColor * uPower * across * along, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 45;
  }

  set power(value: number) {
    this.uniforms.uPower.value = value;
    this.mesh.visible = value > 0.01;
  }

  set color(value: THREE.ColorRepresentation) {
    this.uniforms.uColor.value.set(value);
  }

  reset(): void {
    this.started = false;
  }

  push(p: THREE.Vector3): void {
    if (!this.started) {
      for (const q of this.points) q.copy(p);
      this.started = true;
    }
    for (let i = this.length - 1; i > 0; i--) (this.points[i] as THREE.Vector3).copy(this.points[i - 1] as THREE.Vector3);
    (this.points[0] as THREE.Vector3).copy(p);
    for (let i = 0; i < this.length; i++) {
      const a = this.points[i] as THREE.Vector3;
      const b = i > 0 ? (this.points[i - 1] as THREE.Vector3) : a.clone().add(a).sub(this.points[1] as THREE.Vector3);
      this.position.setXYZ(i * 2, a.x, a.y, a.z);
      this.position.setXYZ(i * 2 + 1, a.x, a.y, a.z);
      this.before.setXYZ(i * 2, b.x, b.y, b.z);
      this.before.setXYZ(i * 2 + 1, b.x, b.y, b.z);
    }
    this.position.needsUpdate = this.before.needsUpdate = true;
  }
}

export interface Glow {
  position: THREE.Vector3;
  size: number;
  color: THREE.Color;
  /** Wandering radius (fireflies); 0 = fixed. */
  roam?: number;
  /** Blinking, 0 to 1. */
  blink?: number;
}

/** Soft halos around lamps and crystals, and fireflies that wander and blink. */
export function glowField(glows: readonly Glow[], sharp = 0): THREE.Mesh {
  const g = quad();
  const place = new Float32Array(glows.length * 4);
  const tone = new Float32Array(glows.length * 4);
  const move = new Float32Array(glows.length * 2);
  const box = new THREE.Box3();
  glows.forEach((glow, i) => {
    place.set([glow.position.x, glow.position.y, glow.position.z, glow.size], i * 4);
    tone.set([glow.color.r, glow.color.g, glow.color.b, i * 1.618], i * 4);
    move.set([glow.roam ?? 0, glow.blink ?? 0], i * 2);
    box.expandByPoint(glow.position);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 4));
  g.setAttribute('aMove', new THREE.InstancedBufferAttribute(move, 2));
  g.instanceCount = glows.length;
  g.boundingSphere = new THREE.Sphere();
  box.getBoundingSphere(g.boundingSphere);
  g.boundingSphere.radius += 20;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uSharp: { value: sharp } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace, aTone; attribute vec2 aMove;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      varying vec2 vP; varying vec3 vC;
      void main() {
        vP = position.xy;
        float s = aTone.w;
        vec3 p = aPlace.xyz;
        float t = uTime * 0.55 + s * 9.0;
        p += aMove.x * vec3(sin(t) + sin(t * 2.3 + s), 0.5 * sin(t * 1.4 + s * 3.0), cos(t * 0.8 + s) + cos(t * 1.9));
        float blink = 1.0 - aMove.y * (0.5 + 0.5 * sin(uTime * (1.3 + fract(s * 3.3)) * 1.7 + s * 20.0));
        float d = distance(p, cameraPosition);
        vec3 dir = (p - cameraPosition) / max(d, 1e-3);
        vC = aTone.rgb * blink * (1.0 - hazeAmount(cameraPosition, dir, d));
        vC *= smoothstep(1.2, 5.0, d);
        vec4 m = viewMatrix * vec4(p, 1.0);
        m.xy += position.xy * aPlace.w;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vC; uniform float uSharp;
      void main() {
        float r = length(vP);
        float soft = pow(max(1.0 - r, 0.0), 2.6) * 0.55;
        float core = exp(-r * r * 90.0) * 5.0;
        gl_FragColor = vec4(vC * mix(soft, core + soft * 0.6, uSharp), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 40;
  return mesh;
}

/** Tiny motes drifting through the air around the camera. */
export function motes(count: number, color: THREE.ColorRepresentation, size = 0.05, span = 44): THREE.Mesh {
  const g = quad();
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uSpan: { value: span } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uSize, uSpan; varying vec2 vP; varying float vA;
      void main() {
        vP = position.xy;
        vec3 drift = vec3(sin(uTime * 0.21 + aSeed.w * 30.0), -0.35 + 0.2 * sin(uTime * 0.3 + aSeed.x * 20.0), cos(uTime * 0.17 + aSeed.y * 30.0)) * uTime * 0.06;
        vec3 p = fract(aSeed.xyz + drift * 0.12 - cameraPosition / uSpan) - 0.5;
        p = p * uSpan + cameraPosition;
        float d = distance(p, cameraPosition);
        vA = smoothstep(uSpan * 0.5, uSpan * 0.2, d) * smoothstep(1.0, 4.0, d) * (0.4 + 0.6 * sin(uTime * (0.6 + aSeed.w * 2.0) + aSeed.x * 40.0));
        vec4 m = viewMatrix * vec4(p, 1.0);
        m.xy += position.xy * uSize * (0.5 + aSeed.w);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vA; uniform vec3 uColor;
      void main() { float r = length(vP); gl_FragColor = vec4(uColor * max(vA, 0.0) * pow(max(1.0 - r, 0.0), 2.0), 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 41;
  return mesh;
}

/** Glittering light at a point that always faces the camera: strikes, echo, moon freed. */
export class Flash {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private age = 9;
  private life = 0.5;
  private readonly uniforms;

  constructor() {
    this.uniforms = { ...shared(), uT: { value: 1 }, uColor: { value: new THREE.Color() }, uSpin: { value: 0 } };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * m; }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; uniform float uT, uSpin; uniform vec3 uColor;
          ${GLSL_NOISE}
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x) + uSpin;
            float ring = smoothstep(0.09, 0.0, abs(r - uT * 0.92)) * (1.0 - uT);
            float rays = pow(0.5 + 0.5 * sin(a * 9.0 + sin(a * 4.0) * 2.0), 3.0) * exp(-r * 3.4) * (1.0 - uT);
            float core = exp(-r * r * (10.0 + 40.0 * uT)) * (1.0 - uT) * 2.2;
            gl_FragColor = vec4(uColor * (ring * 0.9 + rays * 1.4 + core), 1.0);
          }`,
      }),
    );
    this.mesh.visible = false;
    this.mesh.renderOrder = 60;
    this.mesh.frustumCulled = false;
  }

  fire(position: THREE.Vector3, color: THREE.ColorRepresentation, size = 6, life = 0.55): void {
    this.mesh.position.copy(position);
    this.mesh.scale.setScalar(size);
    this.uniforms.uColor.value.set(color);
    this.uniforms.uSpin.value = Math.random() * 6;
    this.age = 0;
    this.life = life;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    this.age += dt;
    this.uniforms.uT.value = Math.min(1, this.age / this.life);
    if (this.age >= this.life) this.mesh.visible = false;
  }
}

export interface Pieces {
  position: THREE.Vector3;
  count: number;
  colors: readonly THREE.ColorRepresentation[];
  /** Base velocity and random spread. */
  velocity?: THREE.Vector3;
  spread?: number;
  size?: number;
  /** Longer than wide by this factor: splinters. Far below 1 they are flat, and thinner than SHEET they flutter down like paper. */
  long?: number;
  radius?: number;
  life?: number;
}

/** Pieces as thin as this are paper: the air carries them. */
const SHEET = 0.12;

/** Solid pieces that fly, turn and fall when something bursts. They live in the vertex shader, like the sparks. */
export class Debris {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly fly: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly turn: THREE.InstancedBufferAttribute;
  private readonly color = new THREE.Color();
  private next = 0;
  private until = 0;

  /** `round`: smooth, shining drops of something thick instead of broken pieces. */
  constructor(private readonly capacity = 260, round = false) {
    const solid = new THREE.IcosahedronGeometry(1, round ? 2 : 0);
    const g = new THREE.InstancedBufferGeometry();
    const place = solid.getAttribute('position') as THREE.BufferAttribute;
    // Uneven, so that nobody takes them for balls.
    for (let i = 0; i < place.count && !round; i++) {
      const k = 0.72 + 0.42 * Math.abs(Math.sin(place.getX(i) * 7.1 + place.getY(i) * 3.3 + place.getZ(i) * 5.7));
      place.setXYZ(i, place.getX(i) * k, place.getY(i) * k, place.getZ(i) * k * 0.7);
    }
    if (!round) solid.computeVertexNormals();
    g.setAttribute('position', place);
    // On a ball the way out from its middle is the normal.
    g.setAttribute('normal', round ? place : solid.getAttribute('normal'));
    const attribute = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.from = attribute();
    this.fly = attribute();
    this.tone = attribute();
    this.turn = attribute();
    for (let i = 0; i < capacity; i++) this.from.setW(i, -100);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aFly', this.fly);
    g.setAttribute('aTone', this.tone);
    g.setAttribute('aTurn', this.turn);
    g.instanceCount = capacity;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aFly, aTone, aTurn;
          varying vec3 vW, vN, vC;
          ${GLSL_SHARED}
          vec3 turned(vec3 v, vec3 axis, float a) { return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - cos(a)); }
          void main() {
            float age = uTime - aFrom.w, t = age / aFly.w;
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec3 axis = normalize(vec3(aTurn.x - 0.5, aTurn.y - 0.5, fract(aTurn.x * 7.0 + aTurn.y * 3.0) - 0.5) + 1e-3);
            float a = aTurn.z * 6.28 + age * (3.0 + 9.0 * aTurn.y);
            float size = aTone.w * (1.0 - smoothstep(0.6, 1.0, t));
            vec3 q = position * vec3(1.0, aTurn.w, 1.0), n = aTurn.w < 0.5 ? normalize(normal / vec3(1.0, aTurn.w, 1.0)) : normal;
            float sheet = 1.0 - step(${SHEET.toFixed(2)}, aTurn.w);
            // A scrap of paper is not even: it curls.
            q.y += sheet * (0.32 * q.x * q.x - 0.12);
            vec3 p = turned(q * size, axis, a);
            vN = turned(n, axis, a);
            p += aFrom.xyz + aFly.xyz * (1.0 - exp(-1.1 * age)) / 1.1;
            p.y -= mix(11.0, 2.6, sheet) * age * age;
            p.xz += sheet * min(age, 1.0) * 0.55 * vec2(sin(age * 5.0 + aTurn.z * 40.0), cos(age * 4.2 + aTurn.x * 40.0));
            vW = p; vC = aTone.rgb;
            vec4 m = viewMatrix * vec4(p, 1.0);
            // Nothing may fly right into the camera.
            if (-m.z < 1.4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vC;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          void main() {
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
            vec3 light = uMoonColor * max(dot(N, uMoonDir), 0.0) * 1.2 + ambientLight(N) * 1.7 + sparkLight(vW, N) + lampLight(vW, N) * 0.7 + vec3(0.26, 0.25, 0.34) * (0.4 + 0.6 * max(dot(N, V), 0.0));
            vec3 c = vC * light;${round ? `
            // Wet: a window mirrored in it, and light around the edge.
            c += vec3(0.9, 0.92, 1.0) * pow(max(dot(N, normalize(V + vec3(-0.35, 0.75, 0.1))), 0.0), 60.0) + (vC + 0.12) * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0) * 0.9;` : ''}
            gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  burst(options: Pieces, now: number): void {
    const { position, count, colors, velocity, spread = 9, size = 0.3, long = 1, radius = 1, life = 1.5 } = options;
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.capacity;
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const [dx, dy, dz] = [Math.cos(a) * r, u, Math.sin(a) * r];
      const far = radius * (0.3 + 0.7 * Math.random());
      const m = spread * (0.35 + 0.65 * Math.random());
      const ahead = 0.35 + 0.75 * Math.random();
      this.from.setXYZW(k, position.x + dx * far, position.y + dy * far, position.z + dz * far, now - Math.random() * 0.02);
      this.fly.setXYZW(k, (velocity?.x ?? 0) * ahead + dx * m, (velocity?.y ?? 0) * ahead + dy * m + spread * 0.25, (velocity?.z ?? 0) * ahead + dz * m, life * (0.6 + 0.6 * Math.random()));
      this.color.set(colors[Math.floor(Math.random() * colors.length)] as THREE.ColorRepresentation).multiplyScalar(0.7 + Math.random() * 0.5);
      this.tone.setXYZW(k, this.color.r, this.color.g, this.color.b, size * (0.45 + 0.9 * Math.random()));
      this.turn.setXYZW(k, Math.random(), Math.random(), Math.random(), long * (0.7 + 0.6 * Math.random()));
    }
    for (const attribute of [this.from, this.fly, this.tone, this.turn]) attribute.needsUpdate = true;
    this.until = Math.max(this.until, now + life * 1.3);
    this.mesh.visible = true;
  }

  update(now: number): void {
    if (this.mesh.visible && now > this.until) this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.material.dispose();
  }
}
