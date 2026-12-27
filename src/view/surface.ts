import * as THREE from 'three';

import { FINISHES, type Finish } from './finishes';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';

/**
 * Materials of the scenery. Models carry only material names; the names map to these shaders:
 * tiling textures from public/textures, vertex colours with baked occlusion, moonlight with soft
 * shadows, the nearest lamps, haze and the sonar wave.
 */

export interface TileSet {
  c: THREE.Texture;
  n: THREE.Texture;
  m: THREE.Texture;
  /** Units covered by one repeat. */
  size: number;
}

export interface TextureLibrary {
  tiles: Record<string, TileSet>;
  leaves: THREE.Texture;
  water: THREE.Texture;
  moon: THREE.Texture;
}

let library: TextureLibrary | null = null;

export function useTextures(textures: TextureLibrary): void {
  library = textures;
  cache.clear();
}

export function textures(): TextureLibrary {
  if (!library) throw new Error('Textures are not loaded yet');
  return library;
}

/** Highlights and depth for each kind of surface with a tiling texture. */
const TILED: Record<string, { bump: number; shine: number; moss?: number }> = {
  rock: { bump: 1.0, shine: 0.55 },
  stone: { bump: 1.0, shine: 0.35 },
  plaster: { bump: 0.6, shine: 0.12 },
  roof: { bump: 1.15, shine: 0.5 },
  wood: { bump: 0.9, shine: 0.3 },
  bark: { bump: 1.2, shine: 0.2 },
  cobble: { bump: 1.0, shine: 0.6 },
  ground: { bump: 1.0, shine: 0.2 },
};

export const GLSL_WIND = /* glsl */ `
/** Bends plants; \`h\` is the height above the root, \`root\` a world position that seeds the gusts. */
vec3 sway(vec3 w, float h, vec3 root, float leaf) {
  float gust = texture2D(uNoise, root.xz * 0.006 + uTime * 0.018 * uWind.xz).r - 0.35;
  float bend = h * h * 0.0011 * uWind.w * (0.4 + 2.2 * gust);
  w.xz += uWind.xz * bend * 3.0;
  float t = uTime * 2.1 + dot(root.xz, vec2(0.31, 0.17));
  w.xz += vec2(sin(t), cos(t * 0.8)) * h * 0.005;
  float q = uTime * 4.2 + dot(w, vec3(1.7, 1.3, 1.9));
  w += vec3(sin(q), sin(q * 1.3 + 1.0) * 0.7, cos(q * 0.9)) * leaf * 0.075 * (0.6 + gust);
  return w;
}
`;

const VERTEX = /* glsl */ `
attribute vec3 color;
${GLSL_SHARED}
varying vec3 vW, vN, vC, vLocal;
varying vec2 vT;
#ifdef MERGED
attribute float aGlow;
varying float vGlow;
#endif
#ifdef WIND
${GLSL_WIND}
uniform float uLeafy;
#endif
#ifdef BEND
uniform vec4 uBendWave;
#endif
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  vC = color;
  vT = uv;
  vLocal = position;
  #ifdef MERGED
    vGlow = aGlow;
  #endif
  #ifdef BEND
    float wave = sin(p.z * uBendWave.x + uBendWave.y) * uBendWave.z * smoothstep(8.0, -10.0, p.z);
    p.x += wave;
    p.y += uBendWave.w * p.z * p.z * 0.01;
  #endif
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vC *= instanceColor.rgb;
  #endif
  vec4 w = modelMatrix * p;
  #ifdef WIND
    #ifdef USE_INSTANCING
      vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    #else
      vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    #endif
    w.xyz = sway(w.xyz, max(w.y - root.y, 0.0), root, uLeafy);
  #endif
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const GLSL_BUMP = /* glsl */ `
/** Tangent-space normal without tangents (derivatives of position and UV). */
vec3 bump(vec3 N, vec3 p, vec2 uv, vec3 map, float strength) {
  vec3 dp1 = dFdx(p), dp2 = dFdy(p);
  vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 a = cross(dp2, N), b = cross(N, dp1);
  vec3 T = a * du1.x + b * du2.x;
  vec3 B = a * du1.y + b * du2.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
  map = map * 2.0 - 1.0;
  map.xy *= strength;
  return normalize(mat3(T * k, B * k, N) * map);
}
`;

export const GLSL_SURFACE = /* glsl */ `
struct Look { float gloss, shine, mirror, glow, through, rim, metal; };
vec3 lightSurface(vec3 color, vec3 p, vec3 N, float ao, Look f) {
  vec3 V = normalize(cameraPosition - p);
  vec3 L = uMoonDir;
  float shadow = moonShadow(p, N);
  float facing = dot(N, L);
  float soft = f.through * 0.35;
  float direct = max((facing + soft) / (1.0 + soft), 0.0) * shadow;
  vec3 light = uMoonColor * direct * 1.5 + ambientLight(N) * 1.55 * ao + lampLight(p, N) * (0.55 + 0.45 * ao) + sparkLight(p, N);
  vec3 lit = color * light * (1.0 - 0.55 * f.metal);
  vec3 H = normalize(L + V);
  vec3 tint = mix(vec3(1.0), color * 1.6, f.metal);
  lit += tint * uMoonColor * pow(max(dot(N, H), 0.0), f.gloss) * f.shine * shadow * step(0.0, facing + 0.1);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.5);
  lit += tint * hazeColor(reflect(-V, N)) * f.mirror * (0.3 + 1.4 * fresnel) * ao;
  lit += (uMoonColor * 0.55 * (0.3 + 0.7 * shadow) + uAmbientTop * 0.4) * fresnel * f.rim * ao;
  float through = pow(max(dot(-V, L), 0.0), 3.0) * 1.2 + max(-facing, 0.0) * 0.55;
  lit += color * (0.35 + color) * uMoonColor * through * f.through * (0.35 + 0.65 * shadow) * 1.35;
  lit += color * f.glow;
  return lit;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vW, vN, vC, vLocal;
varying vec2 vT;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
${GLSL_BUMP}
${GLSL_SURFACE}
uniform vec4 uFinishA;
uniform vec3 uFinishB, uTint;
uniform float uFlash;
#ifdef TILED
uniform sampler2D tC, tN, tM;
uniform vec2 uTile;
#endif
#ifdef TRIPLANAR
uniform vec3 uVein;
#endif
#ifdef GROUND
uniform sampler2D tC2, tN2, tM2, tC3, tN3, tM3;
#endif
#if defined(TRIPLANAR) || defined(GROUND)
/** Adds a texture with the weight w. What does not show is not read: that is most of the work on weak cards. */
void layer(sampler2D tc, sampler2D tm, sampler2D tn, vec2 uv, vec2 dx, vec2 dy, float w, inout vec3 c, inout vec3 m, inout vec3 n) {
  if (w <= 0.0) return;
  c += textureGrad(tc, uv, dx, dy).rgb * w;
  m += textureGrad(tm, uv, dx, dy).rgb * w;
  n += (textureGrad(tn, uv, dx, dy).rgb * 2.0 - 1.0) * w;
}
#endif
#ifdef LEAF
uniform sampler2D tLeaves;
#endif
#ifdef WINDOW
uniform float uLitPart;
#endif
#ifdef MERGED
varying float vGlow;
#endif
void main() {
  vec3 N = normalize(vN);
  Look f = Look(uFinishA.x, uFinishA.y, uFinishA.z, uFinishA.w, uFinishB.x, uFinishB.y, uFinishB.z);
  vec3 color = vC * uTint;
  float ao = 1.0;
  vec3 glowing = vec3(0.0);
  #ifdef LEAF
    vec4 leaf = texture2D(tLeaves, vT);
    // Mip levels lose coverage: win it back so that far crowns stay full.
    float level = length(fwidth(vT * 2048.0));
    float alpha = leaf.a * (1.0 + clamp(log2(max(level, 1.0)) * 0.28, 0.0, 1.6));
    if (alpha < 0.45) discard;
    color *= leaf.rgb * 2.1;
  #else
    if (!gl_FrontFacing) N = -N;
  #endif
  #ifdef TRIPLANAR
    // Cave rock: the texture is projected from three sides, so walls of any shape stay sharp.
    vec3 wt = pow(abs(N), vec3(4.0));
    wt = max(wt / dot(wt, vec3(1.0)) - 0.05, 0.0);
    wt /= dot(wt, vec3(1.0));
    vec3 at = vW * uTile.x, dx = dFdx(at), dy = dFdy(at);
    vec3 c = vec3(0.0), m = c, nx = c, ny = c, nz = c;
    layer(tC, tM, tN, at.zy, dx.zy, dy.zy, wt.x, c, m, nx);
    layer(tC, tM, tN, at.xz, dx.xz, dy.xz, wt.y, c, m, ny);
    layer(tC, tM, tN, at.xy, dx.xy, dy.xy, wt.z, c, m, nz);
    nx = vec3(nx.xy * uTile.y + N.zy * wt.x, abs(nx.z) * N.x);
    ny = vec3(ny.xy * uTile.y + N.xz * wt.y, abs(ny.z) * N.y);
    nz = vec3(nz.xy * uTile.y + N.xy * wt.z, abs(nz.z) * N.z);
    N = normalize(nx.zyx + ny.xzy + nz.xyz);
    color *= c * 2.0;
    ao *= mix(0.4, 1.0, m.r);
    f.gloss = mix(80.0, 12.0, m.g);
    f.shine *= 1.5 - m.g;
    // Veins of light in the cracks of the stone, equally thin everywhere: the distance from the middle of
    // a vein is measured in units, and the grain of the rock frays the edge.
    float v1 = fbm3(vW * 0.11 + 3.0);
    float v2 = fbm3(vW * 0.034);
    float region = smoothstep(0.48, 0.62, v2);
    float slope = length(vec2(dFdx(v1), dFdy(v1))) / max(length(vec2(length(dFdx(vW)), length(dFdy(vW)))), 1e-4);
    float off = abs(v1 - 0.47) / max(slope, 0.012);
    float grain = dot(c, vec3(0.333)) * 2.0 - m.r * 0.5;
    float vein = smoothstep(0.42, 0.06, off + grain * 0.4) * region;
    float halo = exp(-off * off * 0.5) * region;
    glowing = uVein * (vein * 1.35 + halo * 0.16) * (0.75 + 0.25 * sin(uTime * 1.3 + vW.z * 0.2));
    // Minerals that glitter as you fly past.
    vec3 cell = floor(vW * 5.0);
    float spark = hash13(cell);
    vec3 inCell = fract(vW * 5.0) - 0.5;
    float twinkle = pow(max(sin(spark * 91.0 + dot(normalize(cameraPosition - vW), hash33(cell) * 30.0)), 0.0), 24.0);
    glowing += (uVein + 0.35) * step(0.972, spark) * twinkle * smoothstep(0.45, 0.1, length(inCell)) * 1.6;
  #elif defined(GROUND)
    float patchy = texture2D(uNoise, vW.xz * 0.011).r + (texture2D(uNoise, vW.xz * 0.07).g - 0.5) * 0.3;
    float grassy = smoothstep(0.38, 0.58, patchy);
    float steep = smoothstep(0.84, 0.66, N.y);
    vec2 flat_ = vW.xz * uTile.x, wall = vec2(vW.x + vW.z, vW.y * 1.4) * 0.11;
    vec2 fx = dFdx(flat_), fy = dFdy(flat_);
    vec3 c = vec3(0.0), m = c, bumpy = c;
    layer(tC, tM, tN, flat_, fx, fy, (1.0 - grassy) * (1.0 - steep), c, m, bumpy);
    layer(tC2, tM2, tN2, flat_ * 1.31, fx * 1.31, fy * 1.31, grassy * (1.0 - steep), c, m, bumpy);
    layer(tC3, tM3, tN3, wall, dFdx(wall), dFdy(wall), steep, c, m, bumpy);
    N = normalize(vec3(bumpy.x * uTile.y, 0.0, -bumpy.y * uTile.y) + N * bumpy.z);
    color *= c * 2.0;
    ao *= mix(0.4, 1.0, m.r);
    f.gloss = 14.0;
    f.shine *= 0.4;
  #elif defined(TILED)
    // The UVs of the models count from the top (glTF), the textures from the bottom.
    vec2 up = vec2(vT.x, -vT.y), t = up * uTile.x;
    vec3 c = texture2D(tC, t).rgb;
    vec3 m = texture2D(tM, t).rgb;
    color *= c * 2.0;
    ao *= mix(0.45, 1.0, m.r);
    N = bump(N, vW, up, texture2D(tN, t).rgb, uTile.y);
    f.gloss = mix(70.0, 9.0, m.g);
    f.shine *= 1.25 - m.g;
  #endif
  #ifdef INSECT_EYE
    // glTF stores V from the top, hence 1 - v; parts without UVs keep their plain colour.
    float a = vT.x * 3.14159, pupil = (1.0 - vT.y) * 3.14159, softness = fwidth(a) + 0.01;
    float iris = 1.0 - smoothstep(pupil + 0.42 - softness, pupil + 0.42 + softness, a);
    float k = clamp((a - pupil) / 0.42, 0.0, 1.0);
    if (vT.y > 0.02 && vT.y < 0.98) {
      color = mix(vec3(1.0, 0.92, 0.8), mix(vC * 1.25, vC * 0.35, k * k), iris);
      color = mix(color, vec3(0.012, 0.004, 0.012), 1.0 - smoothstep(pupil - softness, pupil + softness, a));
    }
  #endif
  #ifdef CRYSTAL
    // Cheap depth inside the stone: a second, refracted look at some noise.
    vec3 V = normalize(cameraPosition - vW);
    vec3 inside = refract(-V, N, 0.72);
    float n1 = noise3(vLocal * 1.6 + inside * 2.4);
    float n2 = noise3(vLocal * 4.5 - inside * 3.0);
    float face = pow(1.0 - max(dot(N, V), 0.0), 2.0);
    color *= 0.55 + 0.9 * n1;
    color += vC * uTint * smoothstep(0.62, 0.95, n2) * 0.9;
    f.glow *= 0.55 + 0.9 * n1 + 0.7 * face;
  #endif
  #ifdef WINDOW
    f.glow *= uLitPart;
  #endif
  #ifdef MERGED
    f.glow = vGlow;
  #endif
  vec3 lit = lightSurface(color, vW, N, ao, f) + glowing;
  lit = mix(lit, vec3(1.6), uFlash);
  gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
}`;

const cache = new Map<string, THREE.ShaderMaterial>();

/** Exporters add ".001" to repeated names. */
export function materialName(material: THREE.Material | THREE.Material[]): string {
  const m = Array.isArray(material) ? (material[0] as THREE.Material) : material;
  return m.name.replace(/\.\d+$/, '');
}

const matte = FINISHES.cloth as Finish;

/**
 * The shared material of that name. `variant` makes an independent copy, whose uniforms (tint,
 * flash) can change without touching the others.
 */
export function surface(name: string, variant = ''): THREE.ShaderMaterial {
  const key = `${name}|${variant}`;
  const found = cache.get(key);
  if (found) return found;
  const tiled = TILED[name];
  const leaf = name === 'leaf';
  const finish = FINISHES[name] ?? matte;
  const defines: Record<string, number> = {};
  const uniforms: Record<string, THREE.IUniform> = {
    ...shared(),
    uFinishA: { value: new THREE.Vector4(finish.gloss, tiled ? tiled.shine : finish.shine, finish.mirror, finish.glow) },
    uFinishB: { value: new THREE.Vector3(finish.through, finish.rim, finish.metal) },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uFlash: { value: 0 },
  };
  if (tiled) {
    const set = textures().tiles[name] as TileSet;
    defines.TILED = 1;
    uniforms.tC = { value: set.c };
    uniforms.tN = { value: set.n };
    uniforms.tM = { value: set.m };
    uniforms.uTile = { value: new THREE.Vector2(1 / set.size, tiled.bump) };
  }
  if (name === 'rock' && variant.startsWith('cave')) {
    defines.TRIPLANAR = 1;
    uniforms.uVein = { value: new THREE.Color('#1fd1c1') };
  }
  if (name === 'ground') {
    defines.GROUND = 1;
    const { moss, rock } = textures().tiles as Record<string, TileSet>;
    uniforms.tC2 = { value: (moss as TileSet).c };
    uniforms.tN2 = { value: (moss as TileSet).n };
    uniforms.tM2 = { value: (moss as TileSet).m };
    uniforms.tC3 = { value: (rock as TileSet).c };
    uniforms.tN3 = { value: (rock as TileSet).n };
    uniforms.tM3 = { value: (rock as TileSet).m };
  }
  if (leaf) {
    defines.LEAF = 1;
    uniforms.tLeaves = { value: textures().leaves };
  }
  if (leaf || name === 'bark') {
    defines.WIND = 1;
    uniforms.uLeafy = { value: leaf ? 1 : 0 };
  }
  if (name === 'crystal') defines.CRYSTAL = 1;
  if (name === 'merged') defines.MERGED = 1;
  if (name === 'eye') defines.INSECT_EYE = 1;
  if (name === 'window') {
    defines.WINDOW = 1;
    uniforms.uLitPart = { value: 1 };
  }
  if (variant.startsWith('bend')) {
    defines.BEND = 1;
    uniforms.uBendWave = { value: new THREE.Vector4(0.2, 0, 1.2, 0) };
  }
  const material = new THREE.ShaderMaterial({
    name,
    defines,
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: leaf || ['cloth', 'petal', 'cap', 'glass', 'roof', 'wood'].includes(name) ? THREE.DoubleSide : THREE.FrontSide,
  });
  cache.set(key, material);
  return material;
}

/** Replaces the materials of a loaded model by the game's shaders. */
export function dress(root: THREE.Object3D, variant = ''): THREE.Object3D {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) node.material = surface(materialName(node.material), variant);
  });
  return root;
}

// ------------------------------------------------------------------------------- shadows

const depthCache = new Map<string, THREE.ShaderMaterial>();

function depthMaterial(name: string): THREE.ShaderMaterial {
  const wind = name === 'leaf' || name === 'bark';
  const key = name === 'leaf' ? 'leaf' : wind ? 'wind' : 'solid';
  const found = depthCache.get(key);
  if (found) return found;
  const material = new THREE.ShaderMaterial({
    defines: { ...(wind ? { WIND: 1 } : {}), ...(key === 'leaf' ? { LEAF: 1 } : {}) },
    uniforms: { ...shared(), uLeafy: { value: 0 }, tLeaves: { value: key === 'leaf' ? textures().leaves : null } },
    side: THREE.DoubleSide,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vT;
      #ifdef LEAF
      uniform sampler2D tLeaves;
      #endif
      void main() {
        #ifdef LEAF
          if (texture2D(tLeaves, vT).a < 0.4) discard;
        #endif
        gl_FragColor = vec4(1.0);
      }`,
  });
  depthCache.set(key, material);
  return material;
}

/** Shadow of the moon around the hero. Casters are registered by the scenery. */
export class MoonShadow {
  readonly casters = new Set<THREE.Mesh>();
  private readonly target: THREE.WebGLRenderTarget;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  private readonly basis = new THREE.Matrix4();
  private readonly centre = new THREE.Vector3();

  constructor(
    private readonly size = 2048,
    private readonly half = 85,
  ) {
    const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    this.target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.camera.left = this.camera.bottom = -half;
    this.camera.right = this.camera.top = half;
    this.camera.updateProjectionMatrix();
    G.uShadowMap.value = depth;
    G.uShadowTexel.value = 1 / size;
  }

  add(root: THREE.Object3D): void {
    root.traverse((node) => {
      if (node instanceof THREE.Mesh && !['window', 'glow', 'film'].includes(materialName(node.material))) this.casters.add(node);
    });
  }

  clear(): void {
    this.casters.clear();
  }

  /**
   * Compiles whatever shadows can be drawn with. The scene itself never uses these shaders, so without
   * this the flight would stumble at its first tree.
   */
  async warm(renderer: THREE.WebGLRenderer): Promise<void> {
    const scene = new THREE.Scene();
    const shape = new THREE.PlaneGeometry();
    const copies: THREE.InstancedMesh[] = [];
    for (const name of ['leaf', 'bark', 'solid']) {
      const material = depthMaterial(name);
      scene.add(new THREE.Mesh(shape, material));
      for (const tinted of [false, true]) {
        const mesh = new THREE.InstancedMesh(shape, material, 1);
        if (tinted) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
        copies.push(mesh);
        scene.add(mesh);
      }
    }
    await renderer.compileAsync(scene, this.camera);
    for (const mesh of copies) mesh.dispose();
    shape.dispose();
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, focus: THREE.Vector3): void {
    if (this.casters.size === 0) {
      G.uShadowOn.value = 0;
      return;
    }
    // Move the map in whole texels, otherwise the shadow edges crawl.
    const dir = G.uMoonDir.value;
    this.basis.lookAt(new THREE.Vector3(), dir.clone().negate(), new THREE.Vector3(0, 1, 0));
    const inverse = this.basis.clone().invert();
    const texel = (this.half * 2) / this.size;
    this.centre.copy(focus).applyMatrix4(inverse);
    this.centre.x = Math.round(this.centre.x / texel) * texel;
    this.centre.y = Math.round(this.centre.y / texel) * texel;
    this.centre.applyMatrix4(this.basis);
    this.camera.position.copy(this.centre).addScaledVector(dir, 260);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.centre);
    this.camera.updateMatrixWorld();
    (G.uShadowMatrix.value as THREE.Matrix4).multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);

    const hidden: THREE.Object3D[] = [];
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    scene.traverseVisible((node) => {
      if (node === scene) return;
      const drawable = node as THREE.Mesh;
      if (!(drawable.isMesh || (node as THREE.Points).isPoints || (node as THREE.Line).isLine)) return;
      if (this.casters.has(drawable)) swapped.push([drawable, drawable.material]);
      else hidden.push(node);
    });
    // Layers would also hide children, so invisible things are switched off by an empty mask.
    const masks = hidden.map((node) => node.layers.mask);
    for (const node of hidden) node.layers.mask = 0;
    const counts = new Map<THREE.InstancedMesh, number>();
    for (const [mesh, material] of swapped) {
      mesh.material = depthMaterial(materialName(material));
      // Long runs of copies: only the first ones lie inside the map.
      if (mesh instanceof THREE.InstancedMesh && mesh.userData.shade !== undefined) {
        counts.set(mesh, mesh.count);
        mesh.count = mesh.userData.shade as number;
      }
    }
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    for (const [mesh, material] of swapped) mesh.material = material;
    for (const [mesh, count] of counts) mesh.count = count;
    hidden.forEach((node, i) => (node.layers.mask = masks[i] as number));
    G.uShadowOn.value = 1;
  }

  dispose(): void {
    this.target.dispose();
    G.uShadowOn.value = 0;
    this.casters.clear();
  }
}

// --------------------------------------------------------------------------------- lamps

export interface Lamp {
  position: THREE.Vector3;
  color: THREE.Color;
  /** Distance at which the light has faded. */
  radius: number;
  /** Flicker amount, 0 to 1. */
  flicker?: number;
}

/** Many lamps in the scenery, of which the shaders get the ones nearest to the hero. */
export class Lamps {
  private readonly all: Lamp[] = [];

  add(lamp: Lamp): Lamp {
    this.all.push(lamp);
    return lamp;
  }

  clear(): void {
    this.all.length = 0;
    for (const p of G.uLampPos.value) p.set(0, -9999, 0, 1);
  }

  /** The nearest lamps and one more, nearest first. Kept, because this runs for every picture. */
  private readonly near = Array.from({ length: G.uLampPos.value.length + 1 }, (): { lamp: Lamp | null; d: number } => ({ lamp: null, d: Infinity }));

  update(focus: THREE.Vector3): void {
    const { near } = this;
    const count = near.length - 1;
    const last = (): { lamp: Lamp | null; d: number } => near[count] as { lamp: Lamp | null; d: number };
    for (const item of near) {
      item.lamp = null;
      item.d = Infinity;
    }
    for (const lamp of this.all) {
      const d = lamp.position.distanceTo(focus) / (0.6 + lamp.radius * 0.02);
      if (d >= last().d) continue;
      const item = last();
      let i = count;
      for (; i > 0 && (near[i - 1] as { d: number }).d > d; i--) near[i] = near[i - 1] as { lamp: Lamp | null; d: number };
      near[i] = item;
      item.lamp = lamp;
      item.d = d;
    }
    // The farthest one fades to zero just before it is replaced.
    const limit = last().d;
    for (let i = 0; i < count; i++) {
      const position = G.uLampPos.value[i] as THREE.Vector4;
      const color = G.uLampColor.value[i] as THREE.Color;
      const { lamp, d } = near[i] as { lamp: Lamp | null; d: number };
      if (!lamp) {
        position.set(0, -9999, 0, 1);
        color.setRGB(0, 0, 0);
        continue;
      }
      const fade = limit === Infinity ? 1 : THREE.MathUtils.smoothstep(limit - d, 0, limit * 0.22);
      const t = G.uTime.value;
      const flicker = lamp.flicker ? 1 - lamp.flicker * (0.5 + 0.5 * Math.sin(t * 9 + lamp.position.x) * Math.sin(t * 5.3 + lamp.position.z)) : 1;
      position.set(lamp.position.x, lamp.position.y, lamp.position.z, lamp.radius);
      color.copy(lamp.color).multiplyScalar(fade * flicker);
    }
  }
}
