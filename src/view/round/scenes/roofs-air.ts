import * as THREE from 'three';

import type { Draft } from '../../../round/round';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../../globals';

/** Warm smoke of a chimney (or steam of a boat) that carries her up: soft puffs in the light of the fire. It comes and goes with its draft. */
export function billows(draft: Draft, steam: boolean): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const tall = draft.high - draft.low + 5;
  const count = Math.round(20 + tall * 1.3);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => [(i + 0.5) / count, (i * 0.618) % 1]).flat()), 2));
  g.instanceCount = count;
  const { period = 1, on = 2, phase = 0 } = draft.cycle ?? {};
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...shared(),
      uBox: { value: new THREE.Vector3(Math.min(draft.halfX, draft.halfS), tall, tall / Math.max(6, draft.lift)) },
      uCycle: { value: new THREE.Vector3(period, on, phase) },
      uNow: { value: 0 },
      uFire: { value: new THREE.Color(steam ? '#ffe6cc' : '#ff9a52') },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 aPuff; uniform vec3 uBox, uCycle; uniform float uNow;
      varying vec2 vP; varying float vT, vS, vA; varying vec3 vW;
      ${GLSL_SHARED}
      void main() {
        float t = fract(uNow / uBox.z + aPuff.x);
        // A puff is only there if the chimney was puffing when it came out.
        float born = uNow - t * uBox.z;
        float open = step(fract(born / uCycle.x + uCycle.z) * uCycle.x, uCycle.y);
        vT = t; vS = aPuff.y; vP = position.xy;
        float a = aPuff.y * 6.2831853 + t * 3.0;
        float r = (0.12 + 0.5 * t) * uBox.x;
        vec3 c = (modelMatrix * vec4(cos(a) * r, t * uBox.y, sin(a) * r, 1.0)).xyz;
        vec4 m = viewMatrix * vec4(c, 1.0);
        vA = open * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.55, t) * smoothstep(4.0, 15.0, -m.z);
        m.xy += position.xy * (1.3 + t * 3.1);
        vW = c;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vT, vS, vA; varying vec3 vW; uniform vec3 uFire;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        float r = length(vP);
        float n = texture2D(uNoise, vP * 0.23 + vec2(vS, vS * 3.0 - uTime * 0.03)).r;
        float a = smoothstep(1.0, 0.2, r + (n - 0.5) * 1.1) * vA * 0.27;
        if (a < 0.004) discard;
        vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
        vec3 c = uAmbientTop * 0.95 + uMoonColor * (0.22 + 0.3 * vP.y) + uFire * (0.95 * (1.0 - vT) * (1.0 - vT) * (0.8 - 0.4 * vP.y));
        c = mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d));
        gl_FragColor = vec4(c, a);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 36;
  mesh.userData.own = true;
  return mesh;
}
