import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

import type { Assets } from '../assets';
import { furMaterial, shellGeometry } from '../fur';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { materialName } from '../surface';
import { eyeMaterial, foeMaterial } from './foes-looks';

/**
 * A body from tools/blender/folk_kit.py: one skin on bones, with fur, eyes and clothes. The bones look along the axes of the
 * model, so that turning one of them is the same as turning an ordinary object. How they move is in folk-moves.ts.
 */

/** What the model says about itself. */
interface Look {
  hair: number;
  density: number;
  iris?: string;
  /** Angles of iris and pupil. */
  wide?: number;
  pupil?: number;
  shine?: number;
  sleek?: number;
}

export interface Joint {
  readonly name: string;
  readonly node: THREE.Object3D;
  /** Where it is at rest. */
  readonly at: THREE.Vector3;
}

const ball = new THREE.SphereGeometry(1, 30, 22);
ball.userData.shared = true;
const drop = new THREE.SphereGeometry(1, 12, 9);
drop.setAttribute('color', new THREE.BufferAttribute(new Float32Array(drop.getAttribute('position').count * 3).map((_, i) => [0.62, 0.84, 1][i % 3] as number), 3));
drop.userData.shared = true;

/** Light from the side of the camera: by night it helps, by day the sun is enough. */
const KEY = new THREE.Vector3(1, 1, 1);
function adaptKey(): void {
  const sun = G.uMoonColor.value;
  const sky = G.uAmbientTop.value;
  const given = 0.55 * (0.3 * sun.r + 0.6 * sun.g + 0.1 * sun.b) + 1.25 * (0.3 * sky.r + 0.6 * sky.g + 0.1 * sky.b);
  KEY.setScalar(THREE.MathUtils.clamp(1.3 - given, 0.12, 1));
}

let lens: THREE.ShaderMaterial | null = null;
/** Thin glass: spectacles and eyeshades. The colours say how much of it is seen. */
function lensMaterial(): THREE.ShaderMaterial {
  lens ??= new THREE.ShaderMaterial({
    name: 'lens',
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 color;
      varying vec3 vW, vN; varying vec4 vC;
      #include <skinning_pars_vertex>
      void main() {
        mat4 body = modelMatrix;
        #ifdef USE_SKINNING
          body = body * bindMatrixInverse * (getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y) * bindMatrix;
        #endif
        vec4 w = body * vec4(position, 1.0);
        vW = w.xyz; vN = mat3(body) * normal; vC = color;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec4 vC;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        if (dot(N, V) < 0.0) N = -N;
        float edge = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        vec3 H = normalize(uMoonDir + V);
        float spark = pow(max(dot(N, H), 0.0), 90.0);
        // Light shines through from both sides.
        vec3 light = uMoonColor * (0.4 + 0.6 * abs(dot(N, uMoonDir))) + ambientLight(N) + lampLight(vW, N) * 0.5 + vec3(0.12);
        vec3 R = reflect(-V, N);
        // Clear glass must not fog the eyes behind it: only its edge and one spark are seen.
        vec3 shine = (hazeColor(R) + uAmbientTop + 0.15) * 0.6 * edge + (uMoonColor + 0.3) * spark;
        float seen = clamp((vC.a < 0.3 ? 0.25 * vC.a : vC.a) + 0.35 * edge + spark, 0.0, 1.0);
        // Coloured glass shows its own colour, clear glass what is around it.
        shine *= mix(1.0, 0.22, vC.a);
        gl_FragColor = vec4(atmosphere((vC.rgb * light * vC.a + shine) / max(seen, 0.05), vW, N), seen);
      }`,
  });
  return lens;
}

export class Rig {
  /** In the space of the model: +Z forward, +Y up, feet on the ground. */
  readonly model: THREE.Object3D;
  private readonly joints = new Map<string, Joint>();
  private readonly own: THREE.Material[] = [];
  private readonly shells: THREE.InstancedBufferGeometry[] = [];
  private readonly furs: ReturnType<typeof furMaterial>['uniforms'][] = [];
  private readonly eyes: { node: THREE.Object3D; uniforms: ReturnType<typeof eyeMaterial>['uniforms']; tear: THREE.Mesh; side: number }[] = [];
  private readonly pupil: number;
  private readonly look: Look;

  constructor(assets: Assets, id: string, layers: number) {
    this.model = clone(assets.get(id));
    this.model.position.set(0, 0, 0);
    const look = this.model.userData as Look;
    this.look = look;
    this.pupil = look.pupil ?? 0.44;
    const skins: THREE.SkinnedMesh[] = [];
    this.model.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) skins.push(node);
      else if (node.name.startsWith(`${id}_`)) this.joints.set(node.name.slice(id.length + 1), { name: node.name.slice(id.length + 1), node, at: node.position.clone() });
    });
    for (const skin of skins) this.dress(skin, look, layers);
    for (const side of ['eye_l', 'eye_r', 'eye2_l', 'eye2_r']) this.addEye(side, look);
  }

  private dress(skin: THREE.SkinnedMesh, look: Look, layers: number): void {
    const name = materialName(skin.material);
    skin.frustumCulled = false;
    if (name === 'lens') {
      skin.material = lensMaterial();
      skin.renderOrder = 3;
      return;
    }
    if (name !== 'fur') {
      skin.material = foeMaterial(name);
      return;
    }
    const geometry = skin.geometry as THREE.BufferGeometry;
    if (!geometry.hasAttribute('comb')) geometry.setAttribute('comb', geometry.getAttribute('_comb'));
    const shell = shellGeometry(geometry, layers);
    const { material, uniforms } = furMaterial({
      look: { base: '#fff', belly: '#fff', dark: '#fff', ear: '#fff', iris: '#fff' },
      shells: layers, length: look.hair, density: look.density, shine: look.shine ?? 0.8, sleek: look.sleek ?? 0, painted: true, comb: 'each', shaded: true,
    });
    uniforms.uTint.value = KEY;
    skin.geometry = shell;
    skin.material = material;
    this.own.push(material);
    this.shells.push(shell);
    this.furs.push(uniforms);
  }

  private addEye(name: string, look: Look): void {
    const joint = this.joints.get(name);
    if (!joint) return;
    const { material, uniforms } = eyeMaterial({ iris: look.iris ?? '#8a5226', wide: look.wide ?? 0.78, pupil: this.pupil });
    const mesh = new THREE.Mesh(ball, material);
    mesh.frustumCulled = false;
    const tear = new THREE.Mesh(drop, foeMaterial('glass'));
    tear.visible = false;
    tear.frustumCulled = false;
    joint.node.add(mesh, tear);
    this.own.push(material);
    this.eyes.push({ node: joint.node, uniforms, tear, side: name.endsWith('l') ? 1 : -1 });
  }

  /** Tears of joy run down both cheeks, one after the other. */
  weep(much: number, time: number): void {
    this.eyes.forEach(({ tear, side }, i) => {
      tear.visible = much > 0.05;
      if (!tear.visible) return;
      const k = (time * 0.62 + i * 0.47) % 1;
      tear.position.set(side * (0.42 + 0.2 * k), -0.62 - 1.35 * k * k, 0.86 - 0.3 * k * k);
      tear.scale.setScalar(0.2 * much * Math.min(1, k * 6) * Math.min(1, (1 - k) * 5)).y *= 1.35;
    });
  }

  has(name: string): boolean {
    return this.joints.has(name);
  }

  joint(name: string): Joint {
    const found = this.joints.get(name);
    if (!found) throw new Error(`${this.model.name} has no ${name}`);
    return found;
  }

  /** Both eyes look at a place in the world, a little askew if it is behind them. `wide`: 1 = pupils as usual. */
  gaze(target: THREE.Vector3, wide: number): void {
    for (const { node, uniforms } of this.eyes) {
      node.worldToLocal(goal.copy(target));
      // The ball is an oval in the world; inside it everything is round again.
      goal.normalize();
      if (goal.z < FARTHEST) goal.set(goal.x, goal.y, 0).setLength(Math.sqrt(1 - FARTHEST * FARTHEST)).setZ(FARTHEST);
      for (const gaze of uniforms.uGaze.value) gaze.copy(goal);
      uniforms.uPupil.value = this.pupil * wide;
    }
  }

  /** Which way the wind of the own movement blows the hair, in the world. */
  blow(wind: THREE.Vector3): void {
    for (const uniforms of this.furs) uniforms.uBend.value.copy(wind);
  }

  /** Once for every picture, for all bodies together. */
  static light(): void {
    adaptKey();
  }

  setShells(count: number): void {
    for (const uniforms of this.furs) uniforms.uShells.value = count;
    for (const shell of this.shells) shell.instanceCount = count;
  }

  get hair(): number {
    return this.look.hair;
  }

  dispose(): void {
    this.model.removeFromParent();
    for (const shell of this.shells) shell.dispose();
    for (const material of this.own) material.dispose();
    this.model.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
    });
  }
}

const goal = new THREE.Vector3();
/** Eyes turn so far and no farther (cosine): behind that only the white would be seen. */
const FARTHEST = 0.88;
