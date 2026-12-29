import * as THREE from 'three';

import { gearMaterial } from './gear';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';
import { materialName, surface } from './surface';

/** Materials of the actors: insects, lanterns, rings, stones. */
let film: THREE.ShaderMaterial | null = null;
/** Insect wings: shimmering, veined, beating too fast to see clearly. */
export function filmMaterial(): THREE.ShaderMaterial {
  film ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW, vN; varying vec2 vT;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          float seed = instanceMatrix[3].x + instanceMatrix[3].z;
        #else
          float seed = modelMatrix[3].x;
        #endif
        float a = sin(uTime * 62.0 + seed * 3.0) * 0.62;
        float x = abs(p.x);
        p.y += x * sin(a);
        p.x *= cos(a);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p;
        vW = w.xyz; vN = mat3(modelMatrix) * n; vT = uv;
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        float f = pow(max(1.0 - abs(dot(N, V)), 0.0), 1.5);
        float along = abs(fract(vT.y * 5.0 + vT.x * 0.7) - 0.5), cross1 = abs(fract(vT.x * 5.0 - vT.y * 0.8) - 0.5);
        float vein = smoothstep(0.09, 0.02, along) + smoothstep(0.07, 0.02, cross1) * 0.7;
        float rim = smoothstep(0.1, 0.0, min(vT.y, 1.0 - vT.y));
        vec3 sheen = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + f * 5.0 + vT.x * 3.0);
        vec3 c = mix(vec3(0.45, 0.55, 1.0), sheen, 0.45) * (0.12 + 0.3 * f + 0.2 * vein + 0.24 * rim);
        c *= 0.6 + 0.9 * max(dot(-V, uMoonDir), 0.0) + 0.5 * length(lampLight(vW, N));
        float d = distance(vW, cameraPosition);
        gl_FragColor = vec4(c * exp(-d * 0.012), 1.0);
      }`,
  });
  return film;
}

/** Material of an actor part: insects' wings and lantern globes have their own. */
export function actorMaterial(name: string, lamp?: THREE.Material): THREE.Material {
  if (name === 'film') return filmMaterial();
  if (name === 'lamp') return lamp ?? surface('glow');
  return gearMaterial(name, 'actor');
}

export function dressActor(root: THREE.Object3D, lamp?: THREE.Material): THREE.Object3D {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.material = actorMaterial(materialName(node.material), lamp);
      node.frustumCulled = false;
    }
  });
  return root;
}
