import * as THREE from 'three';

import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, LAMP_COUNT, shared } from './globals';
import { textures } from './surface';

/**
 * Clear water in a dark grotto. It follows the passage up and down, so there is no true mirror image: one
 * looks through it at the light that plays on its bottom, and every lamp leaves a long glitter on the waves.
 */

/** The dancing net of light that waves throw on whatever is near water. */
export const GLSL_NET = /* glsl */ `
float net(vec2 p) {
  vec2 bend = vec2(texture2D(uNoise, p * 0.31 + uTime * 0.021).r, texture2D(uNoise, p * 0.31 - uTime * 0.017 + 0.5).r) * 1.5;
  float a = texture2D(uNoise, p * 0.52 + bend * 0.32 + vec2(uTime * 0.03, 0.0)).b;
  float b = texture2D(uNoise, p * 0.47 - bend * 0.3 - vec2(0.0, uTime * 0.026)).b;
  return pow(max(a, 0.0), 3.0) + pow(max(b, 0.0), 3.0);
}
`;

const RINGS = 6;
let water: THREE.ShaderMaterial | null = null;
const rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -100, 0));

export function poolMaterial(): THREE.ShaderMaterial {
  water ??= new THREE.ShaderMaterial({
    uniforms: { ...shared(), tNormal: { value: textures().water }, uRings: { value: rings } },
    vertexShader: /* glsl */ `
      attribute float aDepth; varying vec3 vW; varying float vDepth;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vDepth = aDepth; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying float vDepth;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${GLSL_NET}
      uniform sampler2D tNormal; uniform vec4 uRings[${RINGS}];
      void main() {
        vec3 ray = vW - cameraPosition;
        float dist = length(ray);
        vec3 V = -ray / dist;
        vec2 uv = vW.xz * 0.085;
        vec3 n1 = texture2D(tNormal, uv + vec2(uTime * 0.019, uTime * 0.012)).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(tNormal, uv * 2.6 - vec2(uTime * 0.026, -uTime * 0.015)).xyz * 2.0 - 1.0;
        vec2 slope = (n1.xy * 0.62 + n2.xy * 0.38) * 0.34;
        float crest = 0.0;
        for (int i = 0; i < ${RINGS}; i++) {
          float age = uTime - uRings[i].z;
          if (age < 0.0 || age > 2.6) continue;
          vec2 d = vW.xz - uRings[i].xy;
          float r = length(d), front = age * 3.4, far = abs(r - front);
          float ring = sin((r - front) * 4.6) * exp(-far * 1.5) * exp(-age * 1.3) * uRings[i].w;
          slope += d / max(r, 0.05) * ring * 0.9;
          crest += smoothstep(0.22, 0.0, far) * exp(-age * 1.9) * uRings[i].w;
        }
        vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
        float fresnel = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
        // The bottom, bent by the waves. Deep water swallows the light on it.
        float deep = clamp(vDepth * 0.42, 0.1, 3.4);
        vec3 down = refract(-V, N, 0.75);
        vec2 foot = vW.xz + down.xz / max(-down.y, 0.35) * deep;
        float stones = texture2D(uNoise, foot * 0.075).r * 0.65 + texture2D(uNoise, foot * 0.23).g * 0.35;
        vec3 c = mix(vec3(0.05, 0.36, 0.42), vec3(0.006, 0.085, 0.2), smoothstep(0.08, 1.9, deep)) * (0.45 + 0.95 * stones);
        c += vec3(0.12, 0.95, 0.9) * smoothstep(0.42, 1.25, net(foot * 0.12)) * exp(-deep * 0.42) * 0.62;
        c *= 0.55 + 1.1 * length(uAmbientTop);
        // The walls in the waves, as far as they are lit.
        vec3 R = reflect(-V, N);
        R.y = max(abs(R.y), 0.04);
        vec3 hit = vW + R * min(8.0 / R.y, 34.0);
        vec3 mirror = vec3(0.16, 0.42, 0.62) * (uAmbientTop * 0.9 + lampLight(hit, -R) * 0.8) * (0.55 + 0.9 * texture2D(uNoise, hit.xz * 0.045).r);
        mirror += vec3(0.1, 0.55, 0.62) * smoothstep(0.4, 1.2, net(hit.xz * 0.13)) * 0.5;
        c = mix(c, mirror, fresnel);
        for (int i = 0; i < ${LAMP_COUNT}; i++) {
          vec3 l = uLampPos[i].xyz - vW;
          float d = length(l), shine = max(dot(R, l / d), 0.0);
          c += uLampColor[i] * (pow(shine, 90.0) * 0.9 + pow(shine, 700.0) * 4.0) * clamp(1.6 - d / uLampPos[i].w, 0.0, 1.0);
        }
        c += uSparkColor * uSparkPower * pow(max(dot(R, normalize(uSparkPos - vW)), 0.0), 160.0) * 0.7;
        // A thin bright seam where it laps at the stones, here and there, and on the rings of falling drops.
        float lap = vDepth + (n1.x + n2.y) * 0.3 + 0.18 * sin(uTime * 1.4 + (vW.x + vW.z) * 0.7);
        float seam = smoothstep(0.55, 0.05, lap) * smoothstep(0.3, 0.62, texture2D(uNoise, vW.xz * 0.07 + uTime * 0.01).r);
        c = mix(c, vec3(0.62, 1.0, 0.95) * (0.3 + 0.8 * length(uAmbientTop)), clamp(seam * 0.42 + crest * 0.55, 0.0, 0.8));
        gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
      }`,
  });
  return water;
}

export class Pool {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private turn = 0;

  /** `geometry` lies in world space; its attribute `aDepth` holds the depth of the water. */
  constructor(geometry: THREE.BufferGeometry) {
    this.mesh = new THREE.Mesh(geometry, poolMaterial());
    for (const ring of rings) ring.z = -100;
  }

  /** A drop falls in. */
  drop(x: number, z: number, power: number): void {
    (rings[this.turn++ % RINGS] as THREE.Vector4).set(x, z, G.uTime.value, power);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
