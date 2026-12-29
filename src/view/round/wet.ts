import * as THREE from 'three';

import { GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';

/**
 * Lights on wet ground: from the foot of every lamp a long streak runs towards whoever looks at it, broken by puddles and drops. It lies on the
 * ground, so that everything that stands there hides it. All streaks of a round are one call.
 */

export interface WetLight {
  at: THREE.Vector3;
  /** Height of the wet ground below it. */
  ground: number;
  color: THREE.Color;
  /** Half width of the light, and how strong it is. */
  wide: number;
}

export class Mirrors {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly lights: WetLight[] = [];
  private readonly power = { value: 1 };

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    // Wide enough for the soft edge, and with some rows, because the ground is seen from low down.
    const rows = 6;
    const position: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= rows; i++) {
      position.push(-1, i / rows, 0, 1, i / rows, 0);
      if (i < rows) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uPower: this.power },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace, aTone;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          varying vec3 vW, vL, vC; varying float vX;
          void main() {
            vL = aPlace.xyz; vX = position.x;
            float ground = aPlace.w;
            vec2 way = cameraPosition.xz - vL.xz;
            float far = max(length(way), 0.5);
            way /= far;
            float hl = max(vL.y - ground, 0.3), hc = max(cameraPosition.y - ground, 0.3);
            // The mirror point lies where both see the ground at the same angle; the streak reaches from the lamp far beyond it.
            float middle = hl / (hl + hc);
            float t = mix(middle * 0.04, mix(middle, 1.0, 0.86), position.y);
            float near = length(vec2(far * (1.0 - t), hc)) / length(vec2(far, hl + hc));
            vec2 p = vL.xz + way * far * t + vec2(-way.y, way.x) * position.x * (aTone.w * near * 2.2 + 0.02);
            vW = vec3(p.x, ground + 0.03, p.y);
            vec3 ray = vL - cameraPosition;
            float d = length(ray);
            vC = aTone.rgb * (1.0 - hazeAmount(cameraPosition, ray / d, d)) * smoothstep(190.0, 120.0, d) * smoothstep(0.0, 1.0, cameraPosition.y - ground);
            gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vL, vC; varying float vX; uniform float uPower;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          void main() {
            vec3 v = normalize(cameraPosition - vW), l = normalize(vL - vW);
            vec3 h = normalize(v + l);
            // How steep a drop would have to stand here to send the light into the eye.
            float tilt = length(h.xz) / max(h.y, 0.05);
            float calm = texture2D(uNoise, vW.xz * 0.021).r * 0.7 + texture2D(uNoise, vW.xz * 0.09).r * 0.3;
            float puddle = smoothstep(0.5, 0.6, calm);
            float rough = mix(0.34, 0.1, puddle);
            float a = exp(-tilt * tilt / (rough * rough));
            // Drops and stones break it into pieces that glitter.
            float grain = texture2D(uNoise, vW.xz * 0.36 + vec2(0.0, uTime * 0.05)).g;
            float drops = texture2D(uNoise, vW.xz * 1.3 - uTime * vec2(0.21, 0.13)).g;
            float broken = mix(smoothstep(0.38, 0.66, grain) * (0.35 + 1.5 * smoothstep(0.45, 0.75, drops)), 0.7 + 0.5 * drops, puddle);
            float x = vX + (drops - 0.5) * 0.5 * (1.0 - 0.5 * puddle);
            float across = exp(-x * x * 5.5) * smoothstep(1.0, 0.72, abs(vX));
            gl_FragColor = vec4(vC * a * broken * across * uPower * mix(1.0, 1.6, puddle), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** `power`: how bright the streak is. */
  add(at: THREE.Vector3, ground: number, color: THREE.ColorRepresentation, wide = 0.5, power = 1): void {
    this.lights.push({ at: at.clone(), ground, color: new THREE.Color(color).multiplyScalar(power), wide });
  }

  /** To be called when all lights are there. */
  build(): void {
    const { lights, mesh } = this;
    const place = new Float32Array(lights.length * 4);
    const tone = new Float32Array(lights.length * 4);
    lights.forEach(({ at, ground, color, wide }, i) => {
      place.set([at.x, at.y, at.z, ground], i * 4);
      tone.set([color.r, color.g, color.b, wide], i * 4);
    });
    mesh.geometry.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
    mesh.geometry.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 4));
    mesh.geometry.instanceCount = lights.length;
  }

  /** 0 = dry. */
  set wet(value: number) {
    this.power.value = value;
    this.mesh.visible = value > 0.02;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
