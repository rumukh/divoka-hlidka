import * as THREE from 'three';

import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';
import { GLSL_HOLES, holeUniform } from './openings';

/** Round soft clouds: flat cards that look at the camera and are shaded like balls. */

export interface Puff {
  p: THREE.Vector3;
  size: number;
}

export interface PuffLook {
  dark: THREE.ColorRepresentation;
  light: THREE.ColorRepresentation;
  /** Colour of the light from inside. */
  glow?: THREE.ColorRepresentation;
}

export function puffMaterial(look: PuffLook, holes = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: holes ? { WALL: 1, EDGE: '0.22' } : { EDGE: '0.7' },
    uniforms: {
      ...shared(),
      uDark: { value: new THREE.Color(look.dark) },
      uLight: { value: new THREE.Color(look.light) },
      uGlow: { value: new THREE.Color(look.glow ?? '#000000') },
      uHoles: holeUniform(),
      uBurst: { value: new THREE.Vector4(0, 0, -1, 1) },
      /** How strongly it flickers inside (0 in calm mode). */
      uSpark: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace; varying vec2 vP, vHere; varying vec3 vC; varying float vS, vR; uniform float uTime; uniform vec4 uBurst;
      void main() {
        vP = position.xy; vR = aPlace.w; vS = fract(aPlace.x * 0.173 + aPlace.z * 0.091 + aPlace.y * 0.237);
        vec3 p = aPlace.xyz + vec3(sin(uTime * 0.2 + vS * 20.0), sin(uTime * 0.27 + vS * 9.0), 0.0) * 0.06 * aPlace.w;
        float size = aPlace.w;
        #ifdef WALL
          // Blown apart from where the hero went through.
          float t = max(uBurst.z, 0.0);
          vec2 off = aPlace.xy - uBurst.xy;
          float hit = exp(-dot(off, off) * 0.012);
          p += vec3(off / (length(off) + 1.0) * 13.0, -14.0) * hit * t; size *= 1.0 + 0.8 * hit * t;
        #endif
        vHere = p.xy + position.xy * size;
        vC = (modelMatrix * vec4(p, 1.0)).xyz;
        vec4 m = viewMatrix * vec4(vC, 1.0);
        m.xy += position.xy * size * vec2(1.12, 0.96) * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP, vHere; varying vec3 vC; varying float vS, vR;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_HOLES}
      uniform vec3 uDark, uLight, uGlow; uniform vec4 uBurst; uniform float uSpark;
      void main() {
        float r = length(vP);
        if (r > 1.0) discard;
        vec2 q = vP * 0.24 + vS * 7.0;
        float n = texture2D(uNoise, q + uTime * 0.005).r * 0.6 + texture2D(uNoise, q * 2.5 - uTime * 0.008).g * 0.4;
        float body = 1.0 - r + (n - 0.5) * 0.85;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        vec2 e = vP + (vec2(n, texture2D(uNoise, q.yx * 1.3).r) - 0.5) * 0.7;
        vec3 N = normalize(right * e.x + up * e.y + back * sqrt(max(1.0 - dot(e, e), 0.02)));
        vec3 p = vC + (right * vP.x + up * vP.y) * vR;
        vec3 ray = p - cameraPosition; float d = length(ray); vec3 dir = ray / d;
        float light = dot(N, uMoonDir) * 0.5 + 0.5;
        #ifdef WALL
          // One large cloud, not many balls: its light and shade belong to the whole.
          float big = texture2D(uNoise, vHere * 0.021 + uTime * 0.004).r, mid = texture2D(uNoise, vHere * 0.06 - uTime * 0.006).g;
          vec3 c = mix(uDark, uLight, smoothstep(0.15, 0.95, big * 0.62 + mid * 0.3 + light * 0.14 + N.y * 0.1 + vHere.y * 0.018)) * (0.55 + 0.5 * n + 0.3 * mid);
        #else
          vec3 c = mix(uDark, uLight, smoothstep(0.1, 0.95, light * 0.5 + N.y * 0.25 + n * 0.3 + 0.08)) * (0.6 + 0.65 * n);
        #endif
        float toMoon = max(dot(dir, uMoonDir), 0.0);
        c += uMoonColor * (pow(toMoon, 5.0) * 0.8 + 0.14) * mix(0.35, 1.0, smoothstep(0.75, 0.2, body)) * EDGE;
        c += lampLight(p, N) * 0.12 + sparkLight(p, N) * 0.4;
        // The card is round: its edge must never be seen.
        float a = smoothstep(0.08, 0.62, body) * smoothstep(1.0, 0.74, r) * 0.94;
        #ifdef WALL
          float gap = gapAt(vHere) + (n - 0.5) * 0.5;
          a *= smoothstep(-0.12, 0.4, gap);
          c += uGlow * (exp(-max(gap, 0.0) * 1.1) * 0.95 + exp(-max(gap, 0.0) * 0.3) * 0.22) * (0.6 + 0.8 * n);
          // Now and then lightning runs through the inside.
          float beat = max(0.0, sin(uTime * 2.1 + vS * 6.0)) * max(0.0, sin(uTime * 7.3 + vS * 19.0));
          c += vec3(0.62, 0.55, 1.5) * beat * uSpark * (0.3 + 0.7 * n) * smoothstep(0.25, 0.8, vS);
          a *= 1.0 - smoothstep(0.35, 1.1, uBurst.z);
          a *= smoothstep(1.0, 8.0, d);
        #else
          a *= smoothstep(5.0, 17.0, d);
        #endif
        c = mix(c, hazeColor(dir), hazeAmount(cameraPosition, dir, d) * 0.7);
        gl_FragColor = vec4(c + echoLight(p, N) * 0.3, a);
      }`,
  });
}

/** A geometry with one card for each cloud, in the given order (far ones first). */
export function puffGeometry(count: number, puffs: readonly Puff[] = []): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  puffs.forEach(({ p, size }, i) => place.setXYZW(i, p.x, p.y, p.z, size));
  g.setAttribute('aPlace', place);
  g.instanceCount = puffs.length;
  return g;
}
