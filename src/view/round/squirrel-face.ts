import * as THREE from 'three';

import type { FurLook } from '../../game/looks';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { GLSL_SUN, GLSL_UNIT, LEVELS } from './squirrel-fur';

/** Eyes, mouth and ears of the postwoman: what one looks at first. */

const VERTEX = /* glsl */ `
attribute vec3 color;
${GLSL_SHARED}
${GLSL_SUN}
varying vec3 vW, vN, vMask, vLocal;
varying float vSun;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = mat3(modelMatrix) * normal;
  vMask = color;
  vLocal = position;
  vSun = sunAt(w.xyz);
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

/** Large, dark and wet. Iris and pupil are drawn around the direction in which she looks. */
export function eyeMaterial(look: FurLook) {
  const uniforms = {
    ...shared(),
    uLevels: LEVELS,
    uIris: { value: new THREE.Color(look.iris) },
    uGaze: { value: new THREE.Vector3(0, 0, 1) },
    /** Half angles of iris and pupil. */
    uSize: { value: new THREE.Vector2(0.8, 0.605) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vMask, vLocal;
      varying float vSun;
      ${GLSL_SHARED}
      ${GLSL_UNIT}
      ${GLSL_ATMOSPHERE}
      uniform vec3 uIris, uGaze;
      uniform vec2 uSize;
      uniform vec4 uLevels;
      void main() {
        vec3 n = unit(vLocal);
        vec3 g = unit(uGaze);
        vec3 V = unit(cameraPosition - vW);
        vec3 N = unit(vN);
        float a = acos(clamp(dot(n, g), -1.0, 1.0));
        vec3 side = unit(cross(vec3(0.0, 1.0, 0.0), g));
        vec3 above = cross(g, side);
        float turn = atan(dot(n, above), dot(n, side));
        float iris = smoothstep(uSize.x + 0.025, uSize.x - 0.02, a);
        float pupil = smoothstep(uSize.y + 0.03, uSize.y - 0.03, a);
        float k = clamp((a - uSize.y) / (uSize.x - uSize.y), 0.0, 1.0);
        float fibres = 0.82 + 0.18 * sin(turn * 52.0 + sin(turn * 19.0) * 2.0);
        // Dark around the pupil, glowing towards the edge, and a thin dark ring outside.
        vec3 ring = uIris * mix(0.32, 1.25, smoothstep(0.0, 0.75, k)) * fibres;
        ring *= 0.62 + 0.95 * smoothstep(0.35, -0.75, dot(n, above) * 1.5);
        ring *= 1.0 - 0.72 * smoothstep(0.78, 1.0, k);
        vec3 white = mix(vec3(0.87, 0.8, 0.74), vec3(0.7, 0.53, 0.47), smoothstep(0.35, 1.2, a - uSize.x + 0.3) * 0.5);
        vec3 color = mix(white * mix(0.72, 1.0, smoothstep(0.0, 0.12, a - uSize.x)), ring, iris);
        color = mix(color, vec3(0.006, 0.004, 0.005), pupil);

        float wrap = max(dot(N, uMoonDir) * 0.5 + 0.5, 0.0);
        vec3 light = uMoonColor * wrap * wrap * uLevels.x * 0.7 * vSun + ambientLight(N) * uLevels.y + vec3(0.6, 0.57, 0.62) * uLevels.z + sparkLight(vW, N) * 0.7 + lampLight(vW, N) * 0.5;
        light /= 1.0 + 0.3 * max(light.r, max(light.g, light.b));
        vec3 lit = color * (light + 0.16);
        // Shade below the upper lid.
        lit *= mix(0.42, 1.0, smoothstep(0.92, 0.3, n.y));

        // Wet: the sky, a light in the lower half of the pupil, and two catch lights that never leave her.
        vec3 R = reflect(-V, N);
        float fresnel = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.0);
        lit += hazeColor(R) * (0.012 + 0.4 * fresnel);
        vec3 right = unit(cross(V, vec3(0.0, 1.0, 0.0)));
        vec3 top = cross(right, V);
        vec2 s = vec2(dot(N, right), dot(N, top));
        float below = smoothstep(0.62, 0.3, length((s - vec2(0.05, -0.12)) * vec2(1.0, 1.25))) * smoothstep(0.05, -0.4, s.y);
        lit += uIris * 0.05 * below * max(pupil, iris * 0.6);
        float big = smoothstep(0.185, 0.135, length((s - vec2(-0.23, 0.33)) * vec2(1.0, 0.92)));
        float small = smoothstep(0.085, 0.05, length(s - vec2(0.22, -0.22)));
        lit += vec3(1.0, 0.99, 0.97) * (big * 1.05 + small * 0.42);
        gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
      }`,
  });
  return { material, uniforms };
}
export type Eyes = ReturnType<typeof eyeMaterial>;

/** Her open mouth: two shapes that both lie on her face, hardly open and laughing, and everything between them. */
export class Mouth {
  /** Half width and depth of the opening now. */
  readonly size = new THREE.Vector2();
  private readonly shapes: { now: THREE.BufferAttribute; ajar: THREE.BufferAttribute; wide: THREE.BufferAttribute }[] = [];
  private last = -1;

  /** A piece of it that can change, made of the same piece in both shapes. */
  piece(ajar: THREE.BufferGeometry, wide: THREE.BufferGeometry): THREE.BufferGeometry {
    const [from, to] = [ajar.getAttribute('position'), wide.getAttribute('position')] as [THREE.BufferAttribute, THREE.BufferAttribute];
    if (from.count !== to.count) throw new Error('The two shapes of the mouth do not fit together');
    const now = new THREE.Float32BufferAttribute(new Float32Array(to.count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.shapes.push({ now, ajar: from, wide: to });
    return wide.clone().setAttribute('position', now);
  }

  /** 0 = hardly open, 1 = laughing. */
  open(t: number): void {
    if (Math.abs(t - this.last) < 1e-3) return;
    this.last = t;
    this.size.set(0, 0);
    for (const { now, ajar, wide } of this.shapes) {
      for (let i = 0; i < now.count; i++) {
        const [x, y, z] = [ajar.getX(i), ajar.getY(i), ajar.getZ(i)];
        now.setXYZ(i, x + (wide.getX(i) - x) * t, y + (wide.getY(i) - y) * t, z + (wide.getZ(i) - z) * t);
        this.size.x = Math.max(this.size.x, now.getX(i));
        this.size.y = Math.max(this.size.y, -now.getY(i));
      }
      now.needsUpdate = true;
    }
  }
}

/** The bare inner side of the ears: soft skin through which the light shines. */
export function earMaterial(look: FurLook): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), uLevels: LEVELS, uSkin: { value: new THREE.Color(look.ear) }, uFur: { value: new THREE.Color(look.base) } },
    side: THREE.DoubleSide,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vMask, vLocal;
      varying float vSun;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_UNIT}
      ${GLSL_ATMOSPHERE}
      uniform vec3 uSkin, uFur;
      uniform vec4 uLevels;
      void main() {
        vec3 V = unit(cameraPosition - vW);
        vec3 N = unit(vN);
        if (dot(N, V) < 0.0) N = -N;
        vec3 L = uMoonDir;
        float down = noise3(vLocal * 210.0) * 0.5 + noise3(vLocal * 90.0) * 0.5;
        // Deeper colour where the ear goes down into the head, paler towards the rim.
        vec3 color = mix(uSkin * vec3(0.66, 0.36, 0.36), uSkin, smoothstep(0.02, 0.5, vMask.b)) * (0.9 + 0.2 * down);
        color = mix(color, mix(uSkin, uFur, 0.3), vMask.g * 0.7);
        float wrap = max(dot(N, L) * 0.6 + 0.4, 0.0);
        vec3 light = uMoonColor * wrap * wrap * uLevels.x * vSun + ambientLight(N) * uLevels.y + vec3(0.85, 0.78, 0.9) * (0.35 + 0.65 * max(dot(N, V), 0.0)) * uLevels.z + sparkLight(vW, N) + lampLight(vW, N) * 0.8;
        light /= 1.0 + 0.6 * max(max(light.r, max(light.g, light.b)) - 0.7, 0.0);
        vec3 lit = color * light * mix(0.62, 1.0, smoothstep(0.0, 0.35, vMask.b));
        float vein = smoothstep(0.05, 0.0, abs(texture2D(uNoise, vLocal.xy * vec2(1.9, 1.2)).r - 0.5));
        float through = max(dot(-N, L), 0.0) * 0.8 + pow(max(dot(-V, L), 0.0), 2.0) * 0.6;
        lit += uSkin * vec3(1.1, 0.55, 0.42) * uMoonColor * through * 0.4 * (1.0 - 0.35 * vein) * vSun;
        float rim = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 2.4);
        lit += uMoonColor * rim * 0.28 * (0.4 + down) * vSun;
        gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
      }`,
  });
}
