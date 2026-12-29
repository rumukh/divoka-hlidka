import * as THREE from 'three';

import { G } from './globals';

/**
 * The picture after the scene: HDR scene target with multisampling, bloom, moon rays, soft depth of
 * field, speed blur, colour grading. Everything is drawn with one full-screen triangle.
 */

export interface PostSettings {
  bloom: number;
  rays: number;
  /** Radial blur and colour fringe at high speed, 0 to 1. */
  speed: number;
  /** Depth of field: focus distance and strength (0 = off). */
  focus: number;
  dof: number;
  /** Colour grading. */
  exposure: number;
  saturation: number;
  contrast: number;
  lift: THREE.Color;
  gain: THREE.Color;
  vignette: number;
  /** White flash and fade to black, 0 to 1. */
  flash: number;
  fade: number;
}

export function defaultPost(): PostSettings {
  return {
    bloom: 0.75,
    rays: 0.5,
    speed: 0,
    focus: 8,
    dof: 0,
    exposure: 1,
    saturation: 1.12,
    contrast: 1.04,
    lift: new THREE.Color(0.0, 0.0, 0.012),
    gain: new THREE.Color(1, 1, 1),
    vignette: 0.32,
    flash: 0,
    fade: 0,
  };
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

function pass(fragment: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: fragment,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending,
    transparent: blending !== THREE.NoBlending,
    toneMapped: false,
  });
}

const LEVELS = 6;

export class Post {
  readonly settings = defaultPost();
  private scene: THREE.WebGLRenderTarget;
  private readonly bloom: THREE.WebGLRenderTarget[] = [];
  private readonly rays: THREE.WebGLRenderTarget[] = [];
  private blurred: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly prefilter: THREE.ShaderMaterial;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly rayMask: THREE.ShaderMaterial;
  private readonly rayBlur: THREE.ShaderMaterial;
  private readonly dofBlur: THREE.ShaderMaterial;
  private readonly final: THREE.ShaderMaterial;
  private readonly moon = new THREE.Vector3();
  private width = 1;
  private height = 1;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private samples = 4,
  ) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

    this.scene = this.makeScene(1, 1);
    this.blurred = this.target(1, 1);
    for (let i = 0; i < LEVELS; i++) this.bloom.push(this.target(1, 1));
    for (let i = 0; i < 2; i++) this.rays.push(this.target(1, 1));

    const texel = (): THREE.IUniform => ({ value: new THREE.Vector2() });
    this.prefilter = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
      // What is no number at all (a normal of length zero) must not spread over the picture.
      vec3 tap(vec2 o) { vec3 c = texture2D(tMap, vUv + o * uTexel).rgb; c = c.r + c.g + c.b >= 0.0 ? min(c, vec3(24.0)) : vec3(0.0); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); }
      void main() {
        vec3 c = (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.25;
        c /= max(1.0 - max(c.r, max(c.g, c.b)) * 0.25, 0.05);
        float l = max(c.r, max(c.g, c.b));
        float soft = clamp(l - 0.35, 0.0, 1.0);
        float w = max(soft * soft * 0.5, l - 0.85) / max(l, 1e-4);
        gl_FragColor = vec4(c * clamp(w, 0.0, 1.0), 1.0);
      }`,
      { tMap: { value: null }, uTexel: texel() },
    );
    this.down = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
      vec3 s(float x, float y) { return texture2D(tMap, vUv + vec2(x, y) * uTexel).rgb; }
      void main() {
        vec3 c = s(0.0, 0.0) * 0.125;
        c += (s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0)) * 0.125;
        c += (s(-2.0, 0.0) + s(2.0, 0.0) + s(0.0, -2.0) + s(0.0, 2.0)) * 0.0625;
        c += (s(-2.0, -2.0) + s(2.0, -2.0) + s(-2.0, 2.0) + s(2.0, 2.0)) * 0.03125;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tMap: { value: null }, uTexel: texel() },
    );
    this.up = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uGain;
      vec3 s(float x, float y) { return texture2D(tMap, vUv + vec2(x, y) * uTexel).rgb; }
      void main() {
        vec3 c = s(0.0, 0.0) * 4.0;
        c += (s(-1.0, 0.0) + s(1.0, 0.0) + s(0.0, -1.0) + s(0.0, 1.0)) * 2.0;
        c += s(-1.0, -1.0) + s(1.0, -1.0) + s(-1.0, 1.0) + s(1.0, 1.0);
        gl_FragColor = vec4(c / 16.0 * uGain, 1.0);
      }`,
      { tMap: { value: null }, uTexel: texel(), uGain: { value: 1 } },
      THREE.AdditiveBlending,
    );
    this.rayMask = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform sampler2D tDepth; uniform vec2 uMoon; uniform float uAspect;
      void main() {
        float sky = step(0.99999, texture2D(tDepth, vUv).r);
        vec2 d = (vUv - uMoon) * vec2(uAspect, 1.0);
        float glow = exp(-dot(d, d) * 9.0);
        vec3 c = min(texture2D(tMap, vUv).rgb, vec3(3.0));
        gl_FragColor = vec4(c * sky * glow, 1.0);
      }`,
      { tMap: { value: null }, tDepth: { value: null }, uMoon: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
    );
    this.rayBlur = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uMoon; uniform float uStep; uniform float uSeed;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
      void main() {
        vec2 d = (uMoon - vUv) * uStep / 14.0;
        vec2 p = vUv + d * h(gl_FragCoord.xy);
        vec3 c = vec3(0.0); float w = 1.0; float t = 0.0;
        for (int i = 0; i < 14; i++) { c += texture2D(tMap, p).rgb * w; t += w; w *= 0.955; p += d; }
        gl_FragColor = vec4(c / t, 1.0);
      }`,
      { tMap: { value: null }, uMoon: { value: new THREE.Vector2() }, uStep: { value: 1 }, uSeed: { value: 0 } },
    );
    this.dofBlur = pass(
      /* glsl */ `
      varying vec2 vUv; uniform sampler2D tMap; uniform sampler2D tDepth; uniform vec2 uTexel; uniform vec2 uClip; uniform vec2 uFocus;
      float coc(vec2 uv) {
        float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
        float d = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
        return clamp((1.0 / uFocus.x - 1.0 / d) * uFocus.x * uFocus.y, -1.0, 1.0);
      }
      void main() {
        float own = coc(vUv);
        vec3 sum = texture2D(tMap, vUv).rgb; float total = 1.0; float a = 0.0;
        for (int i = 1; i < 40; i++) {
          a += 2.39996323;
          float r = sqrt(float(i) / 40.0);
          vec2 o = vec2(cos(a), sin(a)) * r * 11.0 * uTexel;
          float c = coc(vUv + o);
          float w = smoothstep(r * 0.9 - 0.2, r * 0.9 + 0.1, max(abs(c), c > own ? abs(own) : 0.0));
          vec3 s = min(texture2D(tMap, vUv + o).rgb, vec3(9.0));
          w *= 1.0 + max(s.r, max(s.g, s.b)) * 0.35;
          sum += s * w; total += w;
        }
        gl_FragColor = vec4(sum / total, abs(own));
      }`,
      { tMap: { value: null }, tDepth: { value: null }, uTexel: texel(), uClip: { value: new THREE.Vector2() }, uFocus: { value: new THREE.Vector2() } },
    );
    this.final = pass(
      /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tMap, tBloom, tRays, tBlur;
      uniform vec2 uSize;
      uniform float uBloom, uRays, uSpeed, uDof, uExposure, uSaturation, uContrast, uVignette, uFlash, uFade, uSeed, uFocusMode;
      uniform vec3 uLift, uGain, uRayColor;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }

      // Filmic curve with a soft shoulder that keeps saturated lights colourful.
      vec3 film(vec3 x) {
        const mat3 m1 = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 m2 = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        vec3 v = m1 * x;
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return clamp(m2 * (a / b), 0.0, 1.0);
      }

      void main() {
        vec2 c = vUv - 0.5;
        float edge = dot(c, c);
        vec3 col;
        if (uSpeed > 0.01) {
          float amount = uSpeed * smoothstep(0.02, 0.45, edge) * 0.09;
          float j = h(gl_FragCoord.xy) * 0.16;
          col = vec3(0.0);
          for (int i = 0; i < 6; i++) {
            float t = (float(i) / 6.0 + j) * amount;
            vec2 q = vUv - c * t;
            float f = amount * 0.06;
            col += vec3(texture2D(tMap, q + c * f).r, texture2D(tMap, q).g, texture2D(tMap, q - c * f).b);
          }
          col /= 6.0;
        } else {
          float f = edge * 0.0035;
          col = vec3(texture2D(tMap, vUv + c * f).r, texture2D(tMap, vUv).g, texture2D(tMap, vUv - c * f).b);
        }
        if (uDof > 0.001) {
          vec4 b = texture2D(tBlur, vUv);
          col = mix(col, b.rgb, smoothstep(0.05, 0.35, b.a));
        }
        col += texture2D(tRays, vUv).rgb * uRayColor * uRays;
        col += texture2D(tBloom, vUv).rgb * uBloom;
        col *= uExposure;
        col = col * uGain + uLift;
        col = film(col);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        // Focus mode: the edges of the picture calm down, the middle stays colourful.
        float calm = uFocusMode * smoothstep(0.12, 0.42, edge);
        col = mix(vec3(l), col, uSaturation * (1.0 - 0.45 * calm));
        col = mix(vec3(0.18), col, uContrast);
        col *= 1.0 - (uVignette + 0.25 * calm) * smoothstep(0.12, 0.72, edge * 1.35);
        col = mix(col, vec3(1.0, 0.98, 0.92), uFlash);
        col *= 1.0 - uFade;
        col = clamp(col, 0.0, 1.0);
        col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
        col += (h(gl_FragCoord.xy + 7.7) - 0.5) / 160.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
      {
        tMap: { value: null },
        tBloom: { value: null },
        tRays: { value: null },
        tBlur: { value: null },
        uSize: { value: new THREE.Vector2() },
        uBloom: { value: 1 },
        uRays: { value: 1 },
        uSpeed: { value: 0 },
        uDof: { value: 0 },
        uExposure: { value: 1 },
        uSaturation: { value: 1 },
        uContrast: { value: 1 },
        uVignette: { value: 0.3 },
        uFlash: { value: 0 },
        uFade: { value: 0 },
        uSeed: { value: 0 },
        uFocusMode: G.uFocus,
        uLift: { value: this.settings.lift },
        uGain: { value: this.settings.gain },
        uRayColor: { value: new THREE.Color(0.75, 0.85, 1.2) },
      },
    );
    this.quad = new THREE.Mesh(geometry, this.final);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  private makeScene(width: number, height: number): THREE.WebGLRenderTarget {
    const depth = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
    depth.format = THREE.DepthFormat;
    return new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: this.samples,
      depthTexture: depth,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
  }

  private target(width: number, height: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
  }

  resize(width: number, height: number, samples = this.samples): void {
    this.width = Math.max(2, Math.floor(width));
    this.height = Math.max(2, Math.floor(height));
    if (samples !== this.samples) {
      this.samples = samples;
      this.scene.dispose();
      this.scene = this.makeScene(this.width, this.height);
    } else {
      this.scene.setSize(this.width, this.height);
    }
    let w = this.width;
    let h = this.height;
    for (const target of this.bloom) {
      w = Math.max(2, Math.floor(w / 2));
      h = Math.max(2, Math.floor(h / 2));
      target.setSize(w, h);
    }
    for (const target of this.rays) target.setSize(Math.max(2, this.width >> 2), Math.max(2, this.height >> 2));
    this.blurred.setSize(Math.max(2, this.width >> 1), Math.max(2, this.height >> 1));
  }

  private draw(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const { renderer, settings } = this;
    const auto = renderer.autoClear;
    renderer.setRenderTarget(this.scene);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.autoClear = false;

    const map = this.scene.texture;
    const set = (m: THREE.ShaderMaterial, name: string, value: unknown): void => {
      (m.uniforms[name] as THREE.IUniform).value = value;
    };
    const texel = (m: THREE.ShaderMaterial, t: { width: number; height: number }): void => {
      ((m.uniforms.uTexel as THREE.IUniform).value as THREE.Vector2).set(1 / t.width, 1 / t.height);
    };

    // Bloom.
    set(this.prefilter, 'tMap', map);
    texel(this.prefilter, this.scene);
    this.draw(this.prefilter, this.bloom[0] as THREE.WebGLRenderTarget);
    for (let i = 1; i < LEVELS; i++) {
      const from = this.bloom[i - 1] as THREE.WebGLRenderTarget;
      set(this.down, 'tMap', from.texture);
      texel(this.down, from);
      this.draw(this.down, this.bloom[i] as THREE.WebGLRenderTarget);
    }
    for (let i = LEVELS - 1; i > 0; i--) {
      const from = this.bloom[i] as THREE.WebGLRenderTarget;
      set(this.up, 'tMap', from.texture);
      texel(this.up, from);
      set(this.up, 'uGain', i > 3 ? 0.85 : 0.75);
      this.draw(this.up, this.bloom[i - 1] as THREE.WebGLRenderTarget);
    }

    // Rays of the moon, only while it is in front of the camera.
    this.moon.copy(G.uMoonDir.value).multiplyScalar(1000).add(camera.position).project(camera);
    const front = this.moon.z < 1;
    const offscreen = Math.max(Math.abs(this.moon.x), Math.abs(this.moon.y));
    const rays = front ? settings.rays * THREE.MathUtils.clamp(1.7 - offscreen, 0, 1) : 0;
    if (rays > 0.01) {
      const at = new THREE.Vector2(this.moon.x * 0.5 + 0.5, this.moon.y * 0.5 + 0.5);
      set(this.rayMask, 'tMap', map);
      set(this.rayMask, 'tDepth', this.scene.depthTexture);
      ((this.rayMask.uniforms.uMoon as THREE.IUniform).value as THREE.Vector2).copy(at);
      set(this.rayMask, 'uAspect', this.width / this.height);
      this.draw(this.rayMask, this.rays[0] as THREE.WebGLRenderTarget);
      ((this.rayBlur.uniforms.uMoon as THREE.IUniform).value as THREE.Vector2).copy(at);
      set(this.rayBlur, 'uSeed', (G.uTime.value * 7.13) % 10);
      for (const [step, from, to] of [
        [0.75, 0, 1],
        [0.28, 1, 0],
      ] as const) {
        set(this.rayBlur, 'tMap', (this.rays[from] as THREE.WebGLRenderTarget).texture);
        set(this.rayBlur, 'uStep', step);
        this.draw(this.rayBlur, this.rays[to] as THREE.WebGLRenderTarget);
      }
    }

    if (settings.dof > 0.001) {
      set(this.dofBlur, 'tMap', map);
      set(this.dofBlur, 'tDepth', this.scene.depthTexture);
      texel(this.dofBlur, this.blurred);
      ((this.dofBlur.uniforms.uClip as THREE.IUniform).value as THREE.Vector2).set(camera.near, camera.far);
      ((this.dofBlur.uniforms.uFocus as THREE.IUniform).value as THREE.Vector2).set(settings.focus, settings.dof);
      this.draw(this.dofBlur, this.blurred);
    }

    const f = this.final;
    set(f, 'tMap', map);
    set(f, 'tBloom', (this.bloom[0] as THREE.WebGLRenderTarget).texture);
    set(f, 'tRays', (this.rays[0] as THREE.WebGLRenderTarget).texture);
    set(f, 'tBlur', this.blurred.texture);
    set(f, 'uBloom', settings.bloom);
    // While thinking, the moon must not dazzle.
    set(f, 'uRays', rays * (1 - 0.6 * G.uFocus.value));
    set(f, 'uSpeed', settings.speed);
    set(f, 'uDof', settings.dof);
    set(f, 'uExposure', settings.exposure);
    set(f, 'uSaturation', settings.saturation);
    set(f, 'uContrast', settings.contrast);
    set(f, 'uVignette', settings.vignette);
    set(f, 'uFlash', settings.flash);
    set(f, 'uFade', settings.fade);
    set(f, 'uSeed', (G.uTime.value * 3.7) % 10);
    this.draw(f, null);
    renderer.autoClear = auto;
  }

  dispose(): void {
    for (const t of [this.scene, this.blurred, ...this.bloom, ...this.rays]) t.dispose();
    for (const m of [this.prefilter, this.down, this.up, this.rayMask, this.rayBlur, this.dofBlur, this.final]) m.dispose();
    this.quad.geometry.dispose();
  }
}
