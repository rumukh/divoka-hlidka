import * as THREE from 'three';

import type { Figure, Lang } from '../learn/types';
import { BLOT_PATH } from '../ui/blot';
import { figureSvg } from '../ui/figure';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';

/** Text and pictures on lanterns, gates and signs. */

const DISPLAY = "'Baloo 2 Variable', 'Baloo 2', 'Trebuchet MS', sans-serif";

/** `sign`: only the ink, for enamel plates and paper in the world itself. */
export type LabelStyle = 'lantern' | 'plate' | 'gate' | 'sign';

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

/** A blot of ink where a letter is missing, as wide as a letter. */
const GAP = 0.66;
let blot: Path2D | undefined;

/** Writes a line around the middle `x`. `draw` writes a piece of it from left to right; blots are drawn here. */
function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, draw: (piece: string, x: number) => void, ink = '#2636c4'): void {
  c.textAlign = 'left';
  let at = x - wide(c, text, size) / 2;
  for (const [i, piece] of text.split('_').entries()) {
    if (i > 0) {
      const k = (size * GAP) / 40;
      c.save();
      c.shadowBlur = 0;
      c.translate(at, y - size * 0.34 - 20 * k);
      c.scale(k, k);
      c.fillStyle = ink;
      blot ??= new Path2D(BLOT_PATH);
      c.fill(blot);
      c.restore();
      at += size * GAP;
    }
    draw(piece, at);
    at += c.measureText(piece).width;
  }
}
/** Three blots where the title of a page was, around the middle `x` on the line `y`: it is the last thing that comes back. */
export function untitled(c: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  c.save();
  c.font = `${size}px serif`;
  write(c, '_ _ _', x, y, size, () => undefined);
  c.restore();
}

const wide = (c: CanvasRenderingContext2D, text: string, size: number): number => c.measureText(text.replace(/_/g, '')).width + (text.split('_').length - 1) * size * GAP;

/** A label is drawn once and kept until the flight is over; long texts get a paper plate that is wide enough. */
export function label(text: string, style: LabelStyle): Label {
  const key = `${style}|${text}`;
  const found = cache.get(key);
  if (found) return found;
  if (cache.size > 160) clearLabels();
  // A long name on a gate, like "podstatné jméno", is read more easily in two lines.
  const lines = text.length > (style === 'gate' ? 9 : style === 'sign' ? 12 : Infinity) ? text.split(' ') : [text];
  const [probe, pc] = canvasOf(8, 8);
  void probe;
  const size = style === 'plate' ? 150 : style === 'gate' || style === 'sign' ? 190 : text.length > 2 ? 150 : 196;
  // Signs are cut to the ink: numbers fill a plate from top to bottom, words keep room for hooks above and tails below.
  const cut = style !== 'sign' ? 0 : /\p{L}/u.test(text) ? 14 : /[,;/]/.test(text) ? 32 : 48;
  const height = 256 - cut * 2 + (lines.length - 1) * size * 0.92;
  pc.font = `800 ${size}px ${DISPLAY}`;
  const inner = Math.ceil(Math.max(...lines.map((line) => wide(pc, line, size))));
  const width = style === 'plate' ? Math.max(256, inner + 74) : style === 'sign' ? inner + 24 : Math.max(256, inner + 40);
  const [canvas, c] = canvasOf(width, height);
  c.textBaseline = 'alphabetic';
  c.font = `800 ${size}px ${DISPLAY}`;
  const y = 128 - cut + size * 0.33;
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
    write(c, text, width / 2, y, size, (piece, x) => {
      c.fillStyle = '#1b1147';
      c.fillText(piece, x, y);
    });
  } else if (style === 'lantern') {
    c.lineJoin = 'round';
    c.lineWidth = 26;
    c.strokeStyle = 'rgba(255, 246, 214, 0.95)';
    write(c, text, width / 2, y, size, (piece, x) => {
      c.strokeText(piece, x, y);
      c.fillStyle = '#20104f';
      c.fillText(piece, x, y);
    });
  } else if (style === 'sign') {
    c.fillStyle = '#101c4e';
    lines.forEach((line, i) => write(c, line, width / 2, y + i * size * 0.92, size, (piece, x) => c.fillText(piece, x, y + i * size * 0.92)));
  } else {
    c.shadowColor = 'rgba(120, 220, 255, 0.9)';
    c.shadowBlur = 26;
    lines.forEach((line, i) => {
      const at = y + i * size * 0.92;
      write(c, line, width / 2, at, size, (piece, x) => {
        c.fillStyle = '#fffbe8';
        c.fillText(piece, x, at);
        c.fillText(piece, x, at);
      }, '#aebcff');
    });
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
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vL = position; gl_Position = projectionMatrix * (viewMatrix * w); }`,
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
