import * as THREE from 'three';

import { shared } from '../globals';

/**
 * Between two places: the picture is covered by airmail paper, and a postage stamp with a jagged edge opens around her. What changes behind it
 * has changed at once.
 */

/** Seconds: covered, and opening. */
const HOLD = 0.12;
const OPEN = 0.75;

export class Curtain {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = { ...shared(), uOpen: { value: 1 }, uCentre: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uPaper: { value: new THREE.Color('#f3e4c2') }, uBright: { value: 1 } };
  private age = 9;
  private readonly p = new THREE.Vector3();

  constructor(gentle: boolean) {
    this.uniforms.uBright.value = gentle ? 0.32 : 0.55;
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
          varying vec2 vP; uniform float uOpen, uAspect, uBright; uniform vec2 uCentre; uniform vec3 uPaper; uniform sampler2D uNoise;
          void main() {
            vec2 p = (vP - uCentre) * vec2(uAspect, 1.0);
            float a = (1.0 - uOpen) * 0.5;
            p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
            // A stamp: a little taller than wide, with holes along its edge.
            vec2 half_ = vec2(0.86, 1.0) * uOpen * 2.9;
            vec2 q = abs(p) - half_;
            float d = max(q.x, q.y);
            float along = q.x > q.y ? p.y : p.x;
            float tooth = 0.11;
            float hole = length(vec2(mod(along + tooth * 0.5, tooth) - tooth * 0.5, d)) - tooth * 0.3;
            float out_ = max(d, -hole);
            float soft = 0.004;
            float cover = uOpen < 0.001 ? 1.0 : smoothstep(-soft, soft, out_);
            // The stripes of an airmail letter run along the opening.
            float stripe = fract((p.x + p.y) * 1.6);
            float edge = smoothstep(0.34, 0.33, d) * smoothstep(0.1, 0.11, d);
            vec3 c = uPaper * (0.9 + 0.16 * texture2D(uNoise, vP * vec2(uAspect, 1.0) * 1.3).g);
            vec3 mark = stripe < 0.28 ? vec3(0.9, 0.24, 0.03) : stripe > 0.5 && stripe < 0.78 ? vec3(0.02, 0.07, 0.34) : c;
            c = mix(c, mark, edge);
            c *= 1.0 - 0.35 * smoothstep(0.09, 0.0, d);
            gl_FragColor = vec4(c * uBright, cover);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 200;
    this.mesh.visible = false;
  }

  fire(): void {
    this.age = 0;
    this.mesh.visible = true;
  }

  /** `hero`: where the stamp opens. */
  update(dt: number, camera: THREE.PerspectiveCamera, hero: THREE.Vector3): void {
    if (!this.mesh.visible) return;
    this.age += dt;
    const t = THREE.MathUtils.clamp((this.age - HOLD) / OPEN, 0, 1);
    this.uniforms.uOpen.value = t * t * (1.6 * t * (1 - t) + t);
    this.p.copy(hero).project(camera);
    this.uniforms.uCentre.value.set(THREE.MathUtils.clamp(this.p.x, -0.5, 0.5), THREE.MathUtils.clamp(this.p.y, -0.5, 0.5));
    this.uniforms.uAspect.value = camera.aspect;
    if (t >= 1) this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
