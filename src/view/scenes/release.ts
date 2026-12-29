import * as THREE from 'three';

import { GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { BEHIND_ALL } from './skies';

/** The end of the story: all stolen lights fly up, the clouds open, and down in the valley the windows light up. */

const LANTERNS = 900;

/** Hundreds of lights that rise from below and go on rising. Each has the colour of its lantern. */
export class Lights {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = { ...shared(), uSince: { value: 0 }, uMiddle: { value: new THREE.Vector3() }, uAlong: { value: new THREE.Vector3(0, 0, -1) } };

  constructor(density = 1) {
    const count = Math.round(LANTERNS * Math.min(1, density));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime, uSince; uniform vec3 uMiddle, uAlong; varying vec2 vP; varying vec3 vC; varying float vA;
          void main() {
            // They live in a long box that goes with the hero, and come in again below when they have left it above.
            float long_ = 300.0, tall = 130.0;
            vec3 side = vec3(-uAlong.z, 0.0, uAlong.x);
            float speed = 7.0 + 9.0 * aSeed.w;
            float born = aSeed.z * 4.0 + aSeed.x * 1.5, age = max(uSince - born, 0.0);
            float s = fract(aSeed.x - dot(uMiddle, uAlong) / long_) * long_ - 30.0;
            float rise = age * speed + 14.0 * (1.0 - exp(-age * 2.0));
            float y = mod(rise + aSeed.y * 60.0, tall) - 58.0;
            float x = (aSeed.z * 2.0 - 1.0); x = sign(x) * (6.0 + 74.0 * pow(abs(x), 1.3));
            // Slow spirals.
            float a = uTime * (0.5 + aSeed.w) + aSeed.y * 40.0;
            vec3 p = uMiddle + uAlong * (s + 2.5 * sin(a)) + side * (x + 2.5 * cos(a)) + vec3(0.0, y, 0.0);
            vec4 m = viewMatrix * vec4(p, 1.0);
            float d = length(m.xyz);
            float first = step(rise, tall - aSeed.y * 60.0);
            vA = smoothstep(0.0, 0.6, age) * smoothstep(3.0, 14.0, d) * smoothstep(290.0, 200.0, d) * (0.65 + 0.35 * sin(uTime * (3.0 + 4.0 * aSeed.w) + aSeed.y * 50.0)) * (first > 0.5 ? 1.0 : smoothstep(-58.0, -40.0, y)) * smoothstep(tall - 58.0, tall - 80.0, y);
            float warm = fract(aSeed.w * 7.31);
            vC = warm < 0.55 ? vec3(1.0, 0.66, 0.24) : warm < 0.72 ? vec3(1.0, 0.45, 0.6) : warm < 0.88 ? vec3(0.45, 0.9, 1.0) : vec3(0.75, 0.6, 1.0);
            vP = position.xy;
            m.xy += position.xy * (0.9 + 1.5 * aSeed.w * aSeed.w) * (1.0 + 0.003 * d);
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vC; varying float vA;
          void main() { float r2 = dot(vP, vP); gl_FragColor = vec4((vC * exp(-r2 * 4.5) * 0.85 + vec3(1.0, 0.95, 0.85) * exp(-r2 * 38.0) * 1.8) * vA * step(r2, 1.0), 1.0); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
    this.mesh.visible = false;
    this.mesh.userData.own = true;
  }

  /** `since`: seconds since they are free; below 0 there are none. */
  update(since: number, middle: THREE.Vector3, along: THREE.Vector3): void {
    this.mesh.visible = since >= 0;
    if (since < 0) return;
    this.uniforms.uSince.value = since;
    this.uniforms.uMiddle.value.copy(middle);
    this.uniforms.uAlong.value.copy(along).setY(0).normalize();
  }
}

/** The valley far below: dark hills, a river that shines like silver, villages. Windows light up one after the other. */
export class Valley {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = { ...shared(), uShow: { value: 0 }, uLit: { value: 0 } };

  constructor() {
    const g = new THREE.PlaneGeometry(6400, 6400);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        ...BEHIND_ALL,
        vertexShader: /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW; uniform float uShow, uLit;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          ${GLSL_HAZE}
          float hills(vec2 p) { return texture2D(uNoise, p * 0.00042).r * 0.75 + texture2D(uNoise, p * 0.0014 + 0.3).r * 0.25; }
          void main() {
            vec2 p = vW.xz;
            vec3 ray = vW - cameraPosition; float d = length(ray); vec3 dir = ray / d;
            float e = 14.0, h = hills(p), hx = hills(p + vec2(e, 0.0)), hz = hills(p + vec2(0.0, e));
            vec3 N = normalize(vec3((h - hx) * 260.0, e, (h - hz) * 260.0));
            float lit = max(dot(N, normalize(uMoonDir + vec3(0.0, 0.15, 0.0))), 0.0);
            float wood = texture2D(uNoise, p * 0.012).g, field = smoothstep(0.42, 0.56, texture2D(uNoise, p * 0.0023 + 0.7).g);
            vec3 c = mix(vec3(0.035, 0.12, 0.12), vec3(0.12, 0.26, 0.17), field) * (0.5 + 1.5 * lit * uMoonColor) * (0.55 + 0.9 * wood);
            // The river, brightest below the moon.
            float bed = abs(texture2D(uNoise, p * vec2(0.00055, 0.00033) + 0.55).r - 0.5 + (texture2D(uNoise, p * 0.003).g - 0.5) * 0.05);
            float river = smoothstep(0.014, 0.006, bed);
            float shine = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z))), 0.0), 6.0);
            c = mix(c, vec3(0.05, 0.11, 0.24) + uMoonColor * (0.12 + 0.9 * shine), river);
            // Villages: more and more windows.
            vec2 region = floor(p / 210.0);
            vec2 centre = (region + 0.25 + 0.5 * vec2(hash12(region + 3.1), hash12(region + 9.7))) * 210.0;
            float town = exp(-dot(p - centre, p - centre) / (2600.0 + 5200.0 * hash12(region + 5.5))) * step(0.18, hash12(region + 1.7));
            float glow = 0.0;
            for (int k = 0; k < 2; k++) {
              float size = k == 0 ? 11.0 : 17.0;
              vec2 q = p / size + float(k) * 3.7, cell = floor(q);
              float a = hash12(cell), b = hash12(cell + 41.3);
              vec2 o = fract(q) - 0.25 - 0.5 * vec2(b, fract(b * 7.7));
              float on = smoothstep(a - 0.02, a + 0.02, uLit * 1.05) * step(b, town * 1.1 + 0.012);
              float r = length(o) * size;
              glow += on * (smoothstep(3.0, 1.0, r) * 2.6 + exp(-r * 0.42) * 0.8) * (0.8 + 0.2 * sin(uTime * 2.0 + a * 60.0));
            }
            c += vec3(1.0, 0.62, 0.22) * (glow * (1.0 - river) + town * uLit * 0.3);
            c = mix(c, hazeColor(dir), 1.0 - exp(-d * 0.0009));
            gl_FragColor = vec4(c, uShow * (1.0 - smoothstep(1700.0, 2900.0, d)));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -950;
    this.mesh.visible = false;
    this.mesh.userData.own = true;
  }

  /** `show`: how much of it can be seen; `lit`: how many windows are lit; `y`: its height. */
  update(show: number, lit: number, y: number, camera: THREE.Camera): void {
    this.mesh.visible = show > 0.01;
    this.uniforms.uShow.value = show;
    this.uniforms.uLit.value = lit;
    this.mesh.position.set(camera.position.x, y, camera.position.z);
  }
}
