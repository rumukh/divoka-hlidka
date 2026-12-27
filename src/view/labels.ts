import * as THREE from 'three';

import type { Figure, Lang } from '../learn/types';
import { figureSvg } from '../ui/figure';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';

/** Text and pictures on lanterns, gates and signs. */

const DISPLAY = "'Baloo 2 Variable', 'Baloo 2', 'Trebuchet MS', sans-serif";

export type LabelStyle = 'lantern' | 'plate' | 'gate';

export interface Label {
  texture: THREE.CanvasTexture;
  /** Width divided by height of the used picture. */
  aspect: number;
}

const cache = new Map<string, Label>();

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d') as CanvasRenderingContext2D];
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** Frees everything that was written. What is still on the screen is simply loaded again. */
export function clearLabels(): void {
  for (const { texture } of cache.values()) texture.dispose();
  cache.clear();
}

/** A label is drawn once and kept until the flight is over; long texts get a paper plate that is wide enough. */
export function label(text: string, style: LabelStyle): Label {
  const key = `${style}|${text}`;
  const found = cache.get(key);
  if (found) return found;
  if (cache.size > 160) clearLabels();
  const height = 256;
  const [probe, pc] = canvasOf(8, 8);
  void probe;
  const size = style === 'plate' ? 150 : style === 'gate' ? 190 : text.length > 2 ? 150 : 196;
  pc.font = `800 ${size}px ${DISPLAY}`;
  const inner = Math.ceil(pc.measureText(text).width);
  const width = style === 'plate' ? Math.max(256, inner + 74) : Math.max(256, inner + 40);
  const [canvas, c] = canvasOf(width, height);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `800 ${size}px ${DISPLAY}`;
  const y = height / 2 + size * 0.33;
  if (style === 'plate') {
    roundRect(c, 8, 26, width - 16, height - 52, 56);
    const g = c.createLinearGradient(0, 20, 0, height - 20);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(1, '#ffdf9e');
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 12;
    c.strokeStyle = '#c98a2b';
    c.stroke();
    c.fillStyle = '#1b1147';
    c.fillText(text, width / 2, y);
  } else if (style === 'lantern') {
    c.lineJoin = 'round';
    c.lineWidth = 26;
    c.strokeStyle = 'rgba(255, 246, 214, 0.95)';
    c.strokeText(text, width / 2, y);
    c.fillStyle = '#20104f';
    c.fillText(text, width / 2, y);
  } else {
    c.shadowColor = 'rgba(120, 220, 255, 0.9)';
    c.shadowBlur = 26;
    c.fillStyle = '#fffbe8';
    c.fillText(text, width / 2, y);
    c.fillText(text, width / 2, y);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  const made = { texture, aspect: width / height };
  cache.set(key, made);
  return made;
}

/** The figure appears as soon as its image is decoded. */
export function figureLabel(figure: Figure, lang: Lang): Label {
  const source = figureSvg(figure, lang);
  const key = `figure|${source}`;
  const found = cache.get(key);
  if (found) return found;
  const size = 512;
  const [canvas, c] = canvasOf(size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const image = new Image();
  image.onload = () => {
    const k = Math.min((size * 0.86) / image.width, (size * 0.86) / image.height);
    const w = image.width * k;
    const h = image.height * k;
    c.clearRect(0, 0, size, size);
    c.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
    texture.needsUpdate = true;
  };
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  const made = { texture, aspect: 1 };
  cache.set(key, made);
  return made;
}

/** A sign that shines by itself and is not swallowed by haze. */
export function signMaterial(additive = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), tMap: { value: null }, uAlpha: { value: 1 }, uLight: { value: 1 }, uGrey: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `varying vec2 vT; void main() { vT = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vT; uniform sampler2D tMap; uniform float uAlpha, uLight, uGrey;
      void main() {
        vec4 c = texture2D(tMap, vT);
        c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.33))) * 0.6, uGrey) * uLight;
        gl_FragColor = vec4(c.rgb, c.a * uAlpha);
      }`,
  });
}

/** Paper lantern: warm, brighter in the middle, with a paper grain. */
export function lampMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared(),
      uWarm: { value: new THREE.Color('#ffb648') },
      uHeart: { value: new THREE.Color('#fff0b8') },
      uLight: { value: 1 },
      uGrey: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW, vN, vL;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vL = position; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vL;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      uniform vec3 uWarm, uHeart; uniform float uLight, uGrey;
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        float facing = max(dot(N, V), 0.0);
        float paper = 0.9 + 0.12 * texture2D(uNoise, vL.xy * 0.45 + vL.z * 0.3).g;
        float folds = 0.93 + 0.07 * cos(atan(vL.x, vL.z) * 18.0);
        vec3 c = mix(uWarm * 0.55, uHeart, pow(facing, 1.3)) * paper * folds;
        c *= uLight * (0.94 + 0.06 * sin(uTime * 7.0 + vW.x));
        c = mix(c, vec3(0.13, 0.14, 0.24) * (0.5 + facing), uGrey);
        c += uMoonColor * pow(1.0 - facing, 3.0) * 0.25;
        gl_FragColor = vec4(c + echoLight(vW, N) * 0.6, 1.0);
      }`,
  });
}
