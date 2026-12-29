import * as THREE from 'three';

import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { NO_MIRROR } from './scatter';
import { textures } from './surface';

/**
 * Water with a real mirror image: the scene is drawn once more from below the surface. Without
 * reflections (weaker devices) the surface mirrors only the sky.
 */

export interface WaterLook {
  deep: THREE.ColorRepresentation;
  shallow: THREE.ColorRepresentation;
  foam: THREE.ColorRepresentation;
  /** Size of the waves (UV scale) and their strength. */
  scale: number;
  waves: number;
  /** Speed of the current along the V direction. */
  flow: number;
}

export const POND_WATER: WaterLook = { deep: '#061a2c', shallow: '#1a6a5e', foam: '#cfe9ff', scale: 0.035, waves: 0.55, flow: 0.15 };

export class Water {
  /** Off while the computer is too slow for mirror images: then the water shows only the sky. */
  static mirrors = true;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly target: THREE.WebGLRenderTarget | null;
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly uniforms;
  private readonly matrix = new THREE.Matrix4();
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();
  private readonly ripples: { x: number; z: number; born: number; power: number }[] = [];

  /**
   * `geometry` lies in world space at height `level`; an optional attribute `aDepth` holds the
   * depth of the water at each vertex (for shores).
   */
  constructor(
    geometry: THREE.BufferGeometry,
    readonly level: number,
    look: WaterLook = POND_WATER,
    resolution = 1024,
  ) {
    this.target = resolution > 0 ? new THREE.WebGLRenderTarget(resolution, resolution >> 1, { type: THREE.HalfFloatType, samples: 2 }) : null;
    if (!geometry.getAttribute('aDepth')) {
      const count = geometry.getAttribute('position').count;
      geometry.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(count).fill(20), 1));
    }
    this.uniforms = {
      ...shared(),
      tMirror: { value: this.target?.texture ?? null },
      uMirror: { value: this.target ? 1 : 0 },
      uMirrorMatrix: { value: this.matrix },
      tNormal: { value: textures().water },
      uDeep: { value: new THREE.Color(look.deep) },
      uShallow: { value: new THREE.Color(look.shallow) },
      uFoam: { value: new THREE.Color(look.foam) },
      uShape: { value: new THREE.Vector3(look.scale, look.waves, look.flow) },
      uRipples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)) },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute float aDepth;
        uniform mat4 uMirrorMatrix;
        varying vec3 vW; varying vec4 vM; varying float vDepth;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz; vM = uMirrorMatrix * w; vDepth = aDepth;
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec4 vM; varying float vDepth;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        uniform sampler2D tMirror, tNormal; uniform float uMirror; uniform vec3 uDeep, uShallow, uFoam, uShape; uniform vec4 uRipples[8];
        void main() {
          vec3 ray = vW - cameraPosition;
          float dist = length(ray);
          vec3 V = -ray / dist;
          vec2 uv = vW.xz * uShape.x;
          vec2 flow = vec2(uTime * 0.012, uTime * uShape.z * 0.1);
          vec3 n1 = texture2D(tNormal, uv + flow).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(tNormal, uv * 2.7 - flow.yx * 1.7 + 0.37).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(tNormal, uv * 0.31 + flow * 0.4).xyz * 2.0 - 1.0;
          vec2 slope = (n1.xy * 0.5 + n2.xy * 0.35 + n3.xy * 0.6) * uShape.y;
          float foam = 0.0;
          for (int i = 0; i < 8; i++) {
            float age = uTime - uRipples[i].z;
            if (age < 0.0 || age > 3.0) continue;
            vec2 d = vW.xz - uRipples[i].xy;
            float r = length(d);
            float front = age * 5.5;
            float ring = sin((r - front) * 3.2) * exp(-abs(r - front) * 0.8) * uRipples[i].w * exp(-age * 1.1);
            slope += d / max(r, 0.05) * ring * 1.5;
            foam += smoothstep(0.35, 0.0, abs(r - front)) * exp(-age * 1.7) * uRipples[i].w;
          }
          float calm = exp(-dist * 0.006);
          vec3 N = normalize(vec3(slope.x * calm, 1.0, slope.y * calm));
          float facing = max(dot(N, V), 0.0);
          float fresnel = 0.045 + 0.955 * pow(1.0 - facing, 4.2);
          vec3 R = reflect(-V, N);
          R.y = abs(R.y);
          vec3 mirror = hazeColor(R) * 1.25 + uHazeMoon * pow(max(dot(R, uMoonDir), 0.0), 60.0) * 2.0;
          if (uMirror > 0.5) {
            vec2 m = vM.xy / vM.w + slope * vec2(0.09, 0.055) * calm * (0.35 + 0.65 * min(dist * 0.04, 1.0));
            mirror = texture2D(tMirror, clamp(m, 0.002, 0.998)).rgb;
          }
          float shore = smoothstep(7.0, 0.0, vDepth);
          vec3 body = mix(uDeep, uShallow, shore * 0.85 + 0.12 * n3.x);
          body *= 0.6 + 0.9 * length(ambientLight(vec3(0.0, 1.0, 0.0)));
          body += uShallow * (lampLight(vW, vec3(0.0, 1.0, 0.0)) * 0.35 + sparkLight(vW, vec3(0.0, 1.0, 0.0)) * 0.25);
          vec3 c = mix(body, mirror, fresnel);
          // The path of moonlight on the waves.
          vec3 H = normalize(uMoonDir + V);
          float glint = pow(max(dot(normalize(vec3(slope.x * 1.6, 1.0, slope.y * 1.6)), H), 0.0), 260.0);
          c += vec3(1.0, 0.95, 0.82) * glint * 5.0 * smoothstep(0.0, 0.1, uMoonDir.y) * min(length(uMoonColor), 1.0);
          // Foam: along the shore and on ripples.
          float edge = smoothstep(0.9, 0.0, vDepth + (n1.x + n2.y) * 0.5 + 0.22 * sin(uTime * 1.3 + vW.x * 0.3 + vW.z * 0.2));
          c = mix(c, uFoam * (0.25 + length(uMoonColor) * 0.24), clamp(edge * 0.55 + foam * 0.7, 0.0, 0.85));
          c = atmosphere(c, vW, N);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.layers.set(NO_MIRROR);
  }

  /** Rings on the surface around a world position. */
  ripple(x: number, z: number, power: number, now: number): void {
    this.ripples.unshift({ x, z, born: now, power });
    this.ripples.length = Math.min(this.ripples.length, 8);
    this.ripples.forEach((r, i) => (this.uniforms.uRipples.value[i] as THREE.Vector4).set(r.x, r.z, r.born, r.power));
  }

  /** Draws the mirror image. Call before the main picture. */
  mirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.uniforms.uMirror.value = this.target && Water.mirrors ? 1 : 0;
    if (!this.target || !Water.mirrors || !this.mesh.visible || camera.position.y <= this.level + 0.05) return;
    const { camera: virtual, level } = this;
    camera.updateMatrixWorld();
    // Mirror the camera at the plane y = level.
    const flip = flipMatrix.makeScale(1, -1, 1);
    flip.elements[13] = 2 * level;
    virtual.matrixAutoUpdate = false;
    virtual.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
    // Keep a right-handed view: flip the picture horizontally instead.
    virtual.matrixWorld.multiply(sideFlip);
    virtual.matrixWorld.decompose(virtual.position, virtual.quaternion, virtual.scale);
    virtual.matrixWorldInverse.copy(virtual.matrixWorld).invert();
    virtual.projectionMatrix.copy(camera.projectionMatrix);
    virtual.layers.set(0);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matrix.multiply(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse);
    // Oblique near plane: nothing below the surface gets into the picture.
    this.plane.set(new THREE.Vector3(0, 1, 0), -level + 0.05).applyMatrix4(virtual.matrixWorldInverse);
    this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const p = virtual.projectionMatrix;
    const e = p.elements as unknown as number[];
    this.q.set((Math.sign(this.clip.x) + (e[8] as number)) / (e[0] as number), (Math.sign(this.clip.y) + (e[9] as number)) / (e[5] as number), -1, (1 + (e[10] as number)) / (e[14] as number));
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    e[2] = this.clip.x;
    e[6] = this.clip.y;
    e[10] = this.clip.z + 1;
    e[14] = this.clip.w;
    virtual.projectionMatrixInverse.copy(p).invert();
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, virtual);
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    this.target?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const flipMatrix = new THREE.Matrix4();
const sideFlip = new THREE.Matrix4().makeScale(-1, 1, 1);
