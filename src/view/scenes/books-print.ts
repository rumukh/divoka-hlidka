import * as THREE from 'three';

import { Random } from '../../core/rng';
import { surface } from '../surface';

/**
 * What is printed and gilded in the library: the backs of the books, the letters over the shelves.
 * Everything is drawn here, on canvases. The backs hold no colours but masks, so that the same few
 * drawings do for thousands of books of every colour.
 */

const TAU = Math.PI * 2;
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";

type Pen = CanvasRenderingContext2D;

function canvas(wide: number, tall: number, fill = '#000'): Pen {
  const c = document.createElement('canvas');
  c.width = wide;
  c.height = tall;
  const pen = c.getContext('2d', { willReadFrequently: true }) as Pen;
  pen.fillStyle = fill;
  pen.fillRect(0, 0, wide, tall);
  return pen;
}

// ------------------------------------------------------------------------- small ornaments

export function star(pen: Pen, x: number, y: number, r: number, points = 5, sharp = 0.42): void {
  pen.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i / (points * 2)) * TAU;
    const w = i % 2 ? r * sharp : r;
    pen.lineTo(x + Math.cos(a) * w, y + Math.sin(a) * w);
  }
  pen.closePath();
  pen.fill();
}

export function moon(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.arc(x, y, r, 0.35 * Math.PI, 1.65 * Math.PI);
  pen.arc(x + r * 0.42, y, r * 0.78, 1.56 * Math.PI, 0.44 * Math.PI, true);
  pen.closePath();
  pen.fill();
}

/** A bat with open wings, seen from the front. */
export function bat(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.moveTo(x - r * 0.12, y - r * 0.2);
  pen.lineTo(x - r * 0.17, y - r * 0.46);
  pen.lineTo(x, y - r * 0.27);
  pen.lineTo(x + r * 0.17, y - r * 0.46);
  pen.lineTo(x + r * 0.12, y - r * 0.2);
  pen.quadraticCurveTo(x + r * 0.5, y - r * 0.52, x + r, y - r * 0.3);
  pen.quadraticCurveTo(x + r * 0.84, y, x + r * 0.86, y + r * 0.24);
  pen.quadraticCurveTo(x + r * 0.62, y + r * 0.02, x + r * 0.46, y + r * 0.26);
  pen.quadraticCurveTo(x + r * 0.26, y + r * 0.06, x, y + r * 0.42);
  pen.quadraticCurveTo(x - r * 0.26, y + r * 0.06, x - r * 0.46, y + r * 0.26);
  pen.quadraticCurveTo(x - r * 0.62, y + r * 0.02, x - r * 0.86, y + r * 0.24);
  pen.quadraticCurveTo(x - r * 0.84, y, x - r, y - r * 0.3);
  pen.quadraticCurveTo(x - r * 0.5, y - r * 0.52, x - r * 0.12, y - r * 0.2);
  pen.closePath();
  pen.fill();
}

/** Four leaves around a point. */
function blossom(pen: Pen, x: number, y: number, r: number): void {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    pen.beginPath();
    pen.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.46, r * 0.2, a, 0, TAU);
    pen.fill();
  }
  pen.beginPath();
  pen.arc(x, y, r * 0.17, 0, TAU);
  pen.fill();
}

function diamond(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.moveTo(x, y - r);
  pen.lineTo(x + r * 0.62, y);
  pen.lineTo(x, y + r);
  pen.lineTo(x - r * 0.62, y);
  pen.closePath();
  pen.fill();
}

const ORNAMENTS = [star, moon, bat, blossom, diamond] as const;

// ------------------------------------------------------------------------ backs of the books

/** Titles for slim books, along the back from the bottom to the top as Czech books have it. */
const SLIM = [
  'Pohádky na dobrou noc', 'Netopýři a jejich uši', 'Dějiny tmy', 'Atlas mlhy', 'Kuchařka pro ježky', 'Zpěvník pro cvrčky', 'Jak usnout ve dne', 'Hvězdy po paměti',
  'Sto druhů ticha', 'Kam chodí stíny', 'Sova radí', 'Měsíc a jeho nálady', 'Létání potmě', 'Proč komár píská', 'Pravidla půlnoci', 'Třináctá komnata',
] as const;
/** Titles for thick books, written across. */
const THICK = [
  ['Slovník', 'netopýří', 'řeči'], ['Herbář', 'snů'], ['Tisíc', 'a jeden', 'polštář'], ['Velká', 'kniha', 'zívání'],
  ['Mapy', 'Měsíčního', 'údolí'], ['Nauka', 'o tichém', 'křídle'], ['Příběh', 'jedné', 'svíčky'], ['Draci', 'a draky'],
] as const;
const NUMBERS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] as const;

const SHEET = { wide: 1024, tall: 2048 };

/** Letters as large as they can be in the room there is. */
function fitted(pen: Pen, text: string, wide: number, most: number, style = 'bold'): number {
  let size = most;
  pen.font = `${style} ${size}px ${SERIF}`;
  const w = pen.measureText(text).width;
  if (w > wide) size *= wide / w;
  pen.font = `${style} ${size}px ${SERIF}`;
  return size;
}

/**
 * All backs on one sheet: two rows of eight slim ones, two rows of four thick ones. Red = gold leaf,
 * green = a label of another colour, blue = height (the bands that stand out), alpha = grain and wear.
 */
function drawBacks(): THREE.DataTexture {
  const { wide: W, tall: H } = SHEET;
  const gold = canvas(W, H);
  const label = canvas(W, H);
  const relief = canvas(W, H, '#808080');
  const rng = new Random('backs');
  for (const pen of [gold, label]) {
    pen.fillStyle = pen.strokeStyle = '#fff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
  }
  const back = (x: number, y: number, w: number, h: number, n: number, thick: boolean): void => {
    const cx = x + w / 2;
    // The bands under the leather, and the lines of gold beside them.
    const bands = thick ? [0.13, 0.4, 0.64, 0.86] : ([[0.1, 0.78, 0.9], [0.14, 0.86], [0.09, 0.3, 0.7, 0.91], [0.12, 0.74]][n % 4] as number[]);
    for (const b of bands) {
      const at = y + b * h;
      const half = thick ? 13 : 9;
      const fade = relief.createLinearGradient(0, at - half, 0, at + half);
      fade.addColorStop(0, '#808080');
      fade.addColorStop(0.28, '#e8e8e8');
      fade.addColorStop(0.72, '#e8e8e8');
      fade.addColorStop(1, '#808080');
      relief.fillStyle = fade;
      relief.fillRect(x, at - half, w, half * 2);
      for (const side of [-1, 1]) {
        gold.fillRect(x, at + side * (half + 5) - 2, w, 4);
        if (n % 3 === 0) gold.fillRect(x, at + side * (half + 13) - 1, w, 2);
      }
    }
    gold.fillRect(x, y + 6, w, n % 2 ? 9 : 5);
    gold.fillRect(x, y + h - 14, w, n % 2 ? 9 : 5);
    // The leather is folded in at both ends.
    for (const at of [y, y + h - 12]) {
      relief.fillStyle = '#b8b8b8';
      relief.fillRect(x, at, w, 12);
    }
    const ornament = ORNAMENTS[(n * 3 + (thick ? 2 : 0)) % ORNAMENTS.length] as (pen: Pen, x: number, y: number, r: number) => void;
    if (thick) {
      const lines = THICK[n] as readonly string[];
      const [top, low] = [y + 0.155 * h, y + 0.375 * h];
      if (n % 2 === 0) {
        label.fillRect(x + 8, top, w - 16, low - top);
        relief.fillStyle = '#969696';
        relief.fillRect(x + 8, top, w - 16, low - top);
        gold.lineWidth = 3;
        gold.strokeRect(x + 14, top + 6, w - 28, low - top - 12);
      }
      const room = (low - top - 18) / lines.length;
      lines.forEach((line, i) => {
        fitted(gold, line, w - 44, Math.min(48, room * 1.02), n % 3 === 1 ? 'italic bold' : 'bold');
        gold.fillText(line, cx, top + 11 + room * (i + 0.5));
      });
      ornament(gold, cx, y + 0.52 * h, 46);
      gold.font = `bold 38px ${SERIF}`;
      gold.fillText(NUMBERS[n % NUMBERS.length] as string, cx, y + 0.75 * h);
      ornament(gold, cx, y + 0.935 * h, 14);
      return;
    }
    const [from, to] = [bands[0] as number, bands.find((b) => b > 0.5) as number];
    const [top, low] = [y + from * h + 20, y + to * h - 20];
    const long = low - top;
    const labelled = n % 3 === 1;
    if (labelled) {
      label.fillRect(x + 10, top + 4, w - 20, long - 8);
      relief.fillStyle = '#969696';
      relief.fillRect(x + 10, top + 4, w - 20, long - 8);
      gold.lineWidth = 2.5;
      gold.strokeRect(x + 17, top + 11, w - 34, long - 22);
    }
    gold.save();
    gold.translate(cx + 2, (top + low) / 2);
    gold.rotate(-Math.PI / 2);
    fitted(gold, SLIM[n] as string, long - 44, labelled ? 52 : 62, n % 4 === 2 ? 'italic bold' : 'bold');
    gold.fillText(SLIM[n] as string, 0, 0);
    gold.restore();
    ornament(gold, cx, y + (to + 0.94) * 0.5 * h, 22);
  };
  for (let n = 0; n < 16; n++) back((n % 8) * 128, (n >> 3) * 512, 128, 512, n, false);
  for (let n = 0; n < 8; n++) back((n % 4) * 256, 1024 + (n >> 2) * 512, 256, 512, n, true);
  // Everything into the four channels, with the grain of old leather.
  const data = new Uint8Array(W * H * 4);
  const [g, l, r] = [gold, label, relief].map((pen) => pen.getImageData(0, 0, W, H).data) as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
  const grain = new Float32Array(64 * 64).map(() => rng.next());
  const soft = (x: number, y: number): number => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy];
    const at = (a: number, b: number): number => grain[(b & 63) * 64 + (a & 63)] as number;
    return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const cell = y < 1024 ? 128 : 256;
      const u = (x % cell) / cell;
      const v = (y % 512) / 512;
      const fine = soft(x * 0.31, y * 0.31) * 0.6 + soft(x * 0.07, y * 0.05) * 0.4;
      // Worn pale at the edges and the ends, darker where hands have held it.
      const worn = Math.max(0, Math.abs(u - 0.5) * 2 - 0.86) * 2.4 + Math.max(0, Math.abs(v - 0.5) * 2 - 0.93) * 4;
      data[i] = (g[i] as number) * (0.72 + 0.28 * fine);
      data[i + 1] = l[i] as number;
      data[i + 2] = Math.min(255, (r[i] as number) + (g[i] as number) * -0.1 + (fine - 0.5) * 26);
      data[i + 3] = 255 * Math.min(1, Math.max(0, 0.36 + fine * 0.28 + worn * 0.3));
    }
  }
  const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

let backs: THREE.DataTexture | null = null;

const list = (colors: readonly string[]): string =>
  colors
    .map((c) => new THREE.Color(c))
    .map(({ r, g, b }) => `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`)
    .join(', ');

/** Leather, linen and paper: what books were bound in. */
const COVERS = ['#9c2a34', '#b8443a', '#7a2434', '#35694e', '#48805a', '#2a5248', '#32548c', '#426aa6', '#2b3c70', '#b98234', '#cc9a48', '#94603a', '#74492f', '#643f7c', '#dcc89e', '#337a80'];
const LABELS = ['#2a1c22', '#7c1f2a', '#1f3a34', '#1e2c52', '#d8c08c', '#4a2c1c'];

/** What a vertex of a book is: the back of a slim or a thick one, its cover, or the paper between. */
export const PART = { slim: 0, thick: 0.25, cover: 0.5, paper: 1 } as const;

/**
 * The surface of books. A vertex carries light, number and part of its book instead of a colour. The
 * colour of the binding and the drawing on its back follow from the number and from the place of the row,
 * so no two rows look the same. `blank`: books in which nothing has been written yet.
 */
export function bookSurface(blank = false): string {
  const variant = blank ? 'blank' : 'books';
  const material = surface('cloth', variant);
  if (material.uniforms.uBacks) return variant;
  backs ??= drawBacks();
  material.uniforms.uBacks = { value: backs };
  material.vertexShader = material.vertexShader
    .replace(
      'void main() {',
      `varying vec4 vBook;
varying vec3 vShade;
const vec3 COVERS[16] = vec3[16](${list(COVERS)});
float chance(float n) { return fract(sin(n) * 43758.5453); }
void main() {`,
    )
    .replace(
      'vC = color;',
      `#ifdef USE_INSTANCING
    vec3 site = floor(instanceMatrix[3].xyz * 2.0 + 0.5);
  #else
    vec3 site = vec3(0.0);
  #endif
  float number = dot(site, vec3(0.129898, 0.78233, 0.37719)) + color.g * 71.3;
  float pick = chance(number);
  float cell = chance(number + 3.7);
  vShade = vec3(color.r);
  #ifdef USE_INSTANCING_COLOR
    vShade *= instanceColor.rgb;
  #endif
  vC = ${blank ? 'mix(vec3(0.62, 0.66, 0.86), vec3(0.86, 0.8, 0.72), pick)' : 'COVERS[int(pick * 15.99)] * (0.8 + 0.42 * chance(number + 9.1))'} * color.r;
  if (color.b > 0.8) vC = vec3(0.78, 0.68, 0.5) * color.r;
  vec2 place = vec2(0.02 + 0.96 * uv.x, 0.99 - 0.98 * uv.y);
  vBook.xy = color.b < 0.2
    ? (vec2(mod(floor(cell * 16.0), 8.0), floor(cell * 1.999)) + place) * vec2(0.125, 0.25)
    : (vec2(mod(floor(cell * 8.0), 4.0), 2.0 + floor(cell * 1.999)) + place) * 0.25;
  vBook.z = color.b;
  vBook.w = pick;`,
    );
  material.fragmentShader = material.fragmentShader
    .replace(
      'void main() {',
      `varying vec4 vBook;
varying vec3 vShade;
uniform sampler2D uBacks;
const vec3 LABELS[6] = vec3[6](${list(LABELS)});
void main() {`,
    )
    .replace(
      '#ifdef INSECT_EYE',
      `if (vBook.z < 0.4) {
    vec4 mark = texture2D(uBacks, vBook.xy);
    ${
      blank
        ? 'mark.rg = vec2(0.0);'
        : `vec3 tag = LABELS[int(fract(vBook.w * 57.31) * 5.99)] * vShade;
    color = mix(color, tag, mark.g);`
    }
    color *= 0.4 + 1.2 * mark.a;
    vec2 e = vec2(1.6 / ${SHEET.wide}.0, 1.6 / ${SHEET.tall}.0);
    vec2 slope = vec2(texture2D(uBacks, vBook.xy + vec2(e.x, 0.0)).b - texture2D(uBacks, vBook.xy - vec2(e.x, 0.0)).b, texture2D(uBacks, vBook.xy + vec2(0.0, e.y)).b - texture2D(uBacks, vBook.xy - vec2(0.0, e.y)).b);
    N = bump(N, vW, vBook.xy * vec2(1.0, 2.0), vec3(0.5 - slope * 0.75, 1.0), 1.0);
    color = mix(color, vec3(0.98, 0.66, 0.24) * vShade, mark.r);
    f = Look(mix(18.0, 60.0, mark.r), mix(0.22, 1.7, mark.r), 0.42 * mark.r, ${blank ? '0.32' : '0.05 * mark.r'}, 0.0, 0.3, 0.6 * mark.r);
  } else if (vBook.z > 0.8) {
    // Many thin leaves.
    color *= 0.74 + 0.4 * texture2D(uNoise, vec2(vT.x * 0.9, vT.y * 0.02)).g;
  }
  #ifdef INSECT_EYE`,
    );
  material.needsUpdate = true;
  return variant;
}

// ----------------------------------------------------------------------------- pictures

const pictures = new Map<string, THREE.CanvasTexture>();

interface Print {
  /** The picture is so large, in units, and repeats. Without it the texture coordinates run from 0 to 1. */
  tile?: readonly [number, number];
  /** Whatever is golden in the picture shines like gold. */
  gilt?: boolean;
  /** The picture is only the pattern of a gilding, white on black, and the thing keeps its own colour. */
  gold?: boolean;
  glow?: number;
  /** The material that is copied. */
  name?: string;
  /** The texture coordinates count from the top, as those of the models do. */
  fromTop?: boolean;
  /** The picture wanders sideways, so many times around in a second. */
  turn?: number;
}

/** A surface with a picture on it: returns the name of the copy. */
export function printed(variant: string, paint: () => HTMLCanvasElement, { tile, gilt, gold, glow = 0, name = 'cloth', fromTop = false, turn = 0 }: Print = {}): string {
  const material = surface(name, variant);
  if (material.uniforms.uPrint) return variant;
  let picture = pictures.get(variant);
  if (!picture) {
    picture = new THREE.CanvasTexture(paint());
    picture.colorSpace = gold ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    picture.wrapS = tile || turn ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    picture.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    picture.anisotropy = 8;
    picture.flipY = !fromTop;
    pictures.set(variant, picture);
  }
  material.uniforms.uPrint = { value: picture };
  material.uniforms.uPrintSize = { value: new THREE.Vector2(...(tile ? [1 / tile[0], 1 / tile[1]] : [1, 1])) };
  (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = glow;
  const ink = gold ? 'color = mix(color, vec3(0.98, 0.66, 0.24) * (0.4 + 0.6 * max(max(vC.r, vC.g), vC.b)), ink.r);\n  float gilt = ink.r;' : `color *= ink;${gilt ? '\n  float gilt = smoothstep(0.12, 0.42, ink.r - ink.b);' : ''}`;
  const shine = gold || gilt ? 'f = Look(mix(f.gloss, 56.0, gilt), mix(f.shine, 1.5, gilt), 0.45 * gilt, f.glow + 0.12 * gilt, f.through, f.rim, 0.55 * gilt);' : '';
  material.fragmentShader = material.fragmentShader
    .replace('void main() {', 'uniform sampler2D uPrint; uniform vec2 uPrintSize;\nvoid main() {')
    .replace('#ifdef INSECT_EYE', `vec3 ink = texture2D(uPrint, vT * uPrintSize${turn ? ` - vec2(uTime * ${turn.toFixed(4)}, 0.0)` : ''}).rgb;\n  ${ink}\n  ${shine}\n  #ifdef INSECT_EYE`);
  material.needsUpdate = true;
  return variant;
}

/** The night sky as it is painted on vaults: golden stars on deep blue. */
export const heaven = (): string => {
  const name = printed(
    'heaven',
    () => {
      const size = 1024;
      const rng = new Random('heaven');
      const pen = canvas(size, size, '#1b2f6e');
      // Old paint is never even.
      for (let i = 0; i < 90; i++) {
        const [x, y, r] = [rng.range(0, size), rng.range(0, size), rng.range(60, 190)];
        for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]] as const) {
          const fade = pen.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          const tone = rng.pick(['34, 66, 140', '20, 34, 88', '46, 58, 132', '24, 74, 128']);
          fade.addColorStop(0, `rgba(${tone}, 0.5)`);
          fade.addColorStop(1, `rgba(${tone}, 0)`);
          pen.fillStyle = fade;
          pen.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
        }
      }
      for (let i = 0; i < 150; i++) {
        const r = rng.chance(0.2) ? rng.range(18, 30) : rng.range(5, 12);
        const [x, y] = [rng.range(r, size - r), rng.range(r, size - r)];
        pen.fillStyle = rng.chance(0.8) ? '#f0b84a' : '#ffe2a0';
        star(pen, x, y, r, r > 14 ? 8 : 5, r > 14 ? 0.36 : 0.45);
      }
      pen.fillStyle = '#f0b84a';
      moon(pen, 700, 300, 58);
      bat(pen, 260, 640, 84);
      return pen.canvas;
    },
    { tile: [84, 84], gilt: true },
  );
  surface('cloth', name).side = THREE.FrontSide;
  return name;
};

/** Polished marble with veins of gold. It is white: the thing itself gives the colour. */
export const marble = (): string =>
  printed(
    'marble',
    () => {
      const size = 512;
      const rng = new Random('marble');
      const pen = canvas(size, size, '#d8d4d0');
      for (let i = 0; i < 60; i++) {
        const [x, y, r] = [rng.range(0, size), rng.range(0, size), rng.range(30, 110)];
        for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]] as const) {
          const fade = pen.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          const tone = rng.chance(0.5) ? '255, 250, 244' : '176, 168, 176';
          fade.addColorStop(0, `rgba(${tone}, 0.4)`);
          fade.addColorStop(1, `rgba(${tone}, 0)`);
          pen.fillStyle = fade;
          pen.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
        }
      }
      pen.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const golden = i % 3 === 0;
        pen.strokeStyle = golden ? 'rgba(214, 160, 70, 0.8)' : 'rgba(250, 246, 240, 0.75)';
        let [x, y] = [rng.range(0, size), rng.range(0, size)];
        let a = rng.range(0.5, 1.2);
        for (let k = 0; k < 26; k++) {
          const [u, v] = [x + Math.cos(a) * 17, y + Math.sin(a) * 17];
          pen.lineWidth = rng.range(0.6, golden ? 3 : 4.4);
          for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]] as const) {
            pen.beginPath();
            pen.moveTo(x + dx, y + dy);
            pen.lineTo(u + dx, v + dy);
            pen.stroke();
          }
          [x, y] = [((u % size) + size) % size, ((v % size) + size) % size];
          a += rng.range(-0.5, 0.5);
        }
      }
      return pen.canvas;
    },
    { name: 'skin', tile: [26, 26], gilt: true },
  );

/** The gilding of a large cover: a frame with leaves in its corners and a picture in the middle. */
export const gilding = (): string =>
  printed(
    'gilding',
    () => {
      const [wide, tall] = [512, 512];
      const pen = canvas(wide, tall);
      pen.strokeStyle = pen.fillStyle = '#fff';
      for (const [inset, thick] of [[26, 9], [44, 3], [92, 4]] as const) {
        pen.lineWidth = thick;
        pen.strokeRect(inset, inset, wide - inset * 2, tall - inset * 2);
      }
      for (const [x, y] of [[92, 92], [wide - 92, 92], [92, tall - 92], [wide - 92, tall - 92]] as const) blossom(pen, x, y, 34);
      for (let i = 0; i < 12; i++) diamond(pen, 68 + (i / 11) * (wide - 136), 68, 9);
      for (let i = 0; i < 12; i++) diamond(pen, 68 + (i / 11) * (wide - 136), tall - 68, 9);
      pen.lineWidth = 7;
      pen.beginPath();
      pen.arc(256, 256, 104, 0, TAU);
      pen.stroke();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        star(pen, 256 + Math.cos(a) * 126, 256 + Math.sin(a) * 126, i % 2 ? 7 : 12);
      }
      bat(pen, 256, 250, 84);
      moon(pen, 256, 184, 17);
      return pen.canvas;
    },
    { name: 'skin', gold: true },
  );

// ------------------------------------------------------------------------------- maps

/** A blot-shaped piece of land around a point; `rough` = how ragged its coast is. */
function land(pen: Pen, rng: Random, x: number, y: number, wide: number, tall: number, rough = 0.3): void {
  const n = 26;
  const waves = Array.from({ length: 4 }, (_, k) => [rng.range(0, TAU), (rough * rng.range(0.6, 1.2)) / (k + 1.4)] as const);
  pen.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const r = 1 + waves.reduce((sum, [phase, size], k) => sum + size * Math.sin(a * (k + 2) + phase), 0);
    pen.lineTo(x + Math.cos(a) * wide * r, y + Math.sin(a) * tall * r);
  }
  pen.closePath();
}

const PARCHMENT = '#ecd8a4';

function parchment(size: readonly [number, number], rng: Random, base = PARCHMENT): Pen {
  const [w, h] = size;
  const pen = canvas(w, h, base);
  for (let i = 0; i < 70; i++) {
    const [x, y, r] = [rng.range(0, w), rng.range(0, h), rng.range(30, 160)];
    const fade = pen.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng.pick(['176, 128, 62', '255, 240, 200', '150, 100, 50', '255, 244, 214']);
    fade.addColorStop(0, `rgba(${tone}, 0.16)`);
    fade.addColorStop(1, `rgba(${tone}, 0)`);
    pen.fillStyle = fade;
    pen.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return pen;
}

/** A rose of the winds with sixteen points. */
function rose(pen: Pen, x: number, y: number, r: number, light = '#e8b04a', dark = '#7a3428'): void {
  for (const [count, size, turn] of [[8, 0.62, Math.PI / 8], [4, 0.8, Math.PI / 4], [4, 1, 0]] as const) {
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * TAU - Math.PI / 2;
      for (const [side, tone] of [[-1, light], [1, dark]] as const) {
        pen.fillStyle = tone;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x + Math.cos(a + side * 0.36) * r * 0.24, y + Math.sin(a + side * 0.36) * r * 0.24);
        pen.lineTo(x + Math.cos(a) * r * size, y + Math.sin(a) * r * size);
        pen.closePath();
        pen.fill();
      }
    }
  }
  pen.strokeStyle = dark;
  pen.lineWidth = r * 0.03;
  pen.beginPath();
  pen.arc(x, y, r * 0.5, 0, TAU);
  pen.stroke();
}

const trees = (pen: Pen, rng: Random, x: number, y: number, wide: number, tall: number, count: number): void => {
  for (let i = 0; i < count; i++) {
    const [a, b] = [x + rng.range(-wide, wide), y + rng.range(-tall, tall)];
    const s = rng.range(9, 15);
    pen.fillStyle = rng.pick(['#4f7a4a', '#3f6a48', '#6a8a4c']);
    pen.beginPath();
    pen.moveTo(a - s * 0.5, b);
    pen.lineTo(a, b - s * 1.5);
    pen.lineTo(a + s * 0.5, b);
    pen.fill();
  }
};
const hills = (pen: Pen, rng: Random, x: number, y: number, wide: number, tall: number, count: number): void => {
  for (let i = 0; i < count; i++) {
    const [a, b] = [x + rng.range(-wide, wide), y + rng.range(-tall, tall)];
    const s = rng.range(18, 34);
    pen.fillStyle = '#b08a5c';
    pen.strokeStyle = '#6a4630';
    pen.lineWidth = 2.5;
    pen.beginPath();
    pen.moveTo(a - s, b);
    pen.quadraticCurveTo(a - s * 0.3, b - s * 1.3, a, b - s * 1.4);
    pen.quadraticCurveTo(a + s * 0.4, b - s * 1.1, a + s, b);
    pen.fill();
    pen.stroke();
  }
};
const label = (pen: Pen, text: string, x: number, y: number, size: number, tone = '#4a2c20', turn = 0): void => {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.fillStyle = tone;
  pen.font = `italic bold ${size}px ${SERIF}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, 0, 0);
  pen.restore();
};

/** The three maps that hang across the way: Moon Valley, the sea of clouds, and the sky. */
const CHARTS: readonly ((pen: Pen, rng: Random, w: number, h: number) => void)[] = [
  (pen, rng, w, h) => {
    label(pen, 'Měsíční údolí', w / 2, 78, 64, '#7a2a24');
    pen.fillStyle = '#7fb0b8';
    pen.strokeStyle = '#3f6a80';
    pen.lineWidth = 5;
    land(pen, rng, w * 0.36, h * 0.55, 130, 74);
    pen.fill();
    pen.stroke();
    label(pen, 'Rybník', w * 0.36, h * 0.55, 40, '#23465c');
    pen.beginPath();
    pen.lineWidth = 12;
    pen.strokeStyle = '#7fb0b8';
    pen.moveTo(w * 0.44, h * 0.6);
    pen.bezierCurveTo(w * 0.56, h * 0.75, w * 0.62, h * 0.55, w * 0.78, h * 0.86);
    pen.stroke();
    hills(pen, rng, w * 0.18, h * 0.3, 90, 40, 9);
    trees(pen, rng, w * 0.6, h * 0.34, 90, 60, 40);
    trees(pen, rng, w * 0.2, h * 0.8, 110, 40, 34);
    label(pen, 'Les', w * 0.6, h * 0.2, 38);
    pen.fillStyle = '#b8503c';
    for (let i = 0; i < 9; i++) {
      const [x, y] = [w * 0.8 + ((i % 3) - 1) * 34, h * 0.5 + (Math.floor(i / 3) - 1) * 32];
      pen.fillRect(x - 10, y - 6, 20, 14);
      pen.beginPath();
      pen.moveTo(x - 14, y - 6);
      pen.lineTo(x, y - 21);
      pen.lineTo(x + 14, y - 6);
      pen.fill();
    }
    label(pen, 'Městečko', w * 0.8, h * 0.66, 38);
    pen.fillStyle = '#2a1c2c';
    pen.beginPath();
    pen.arc(w * 0.16, h * 0.33, 15, Math.PI, 0);
    pen.fill();
    bat(pen, w * 0.16, h * 0.2, 40);
    rose(pen, w * 0.9, h * 0.22, 66);
    // The way that somebody has flown.
    pen.setLineDash([16, 13]);
    pen.lineWidth = 6;
    pen.strokeStyle = '#c03a34';
    pen.beginPath();
    pen.moveTo(w * 0.17, h * 0.34);
    pen.bezierCurveTo(w * 0.3, h * 0.42, w * 0.5, h * 0.42, w * 0.6, h * 0.5);
    pen.bezierCurveTo(w * 0.68, h * 0.58, w * 0.7, h * 0.4, w * 0.77, h * 0.44);
    pen.stroke();
    pen.setLineDash([]);
  },
  (pen, rng, w, h) => {
    pen.fillStyle = 'rgba(96, 150, 176, 0.5)';
    pen.fillRect(34, 34, w - 68, h - 68);
    pen.strokeStyle = 'rgba(50, 90, 120, 0.5)';
    pen.lineWidth = 2.5;
    for (let y = 70; y < h - 50; y += 34) for (let x = 60; x < w - 60; x += 74) {
      pen.beginPath();
      pen.arc(x + ((y / 34) % 2) * 36, y, 14, Math.PI * 1.1, Math.PI * 1.9);
      pen.stroke();
    }
    for (const [x, y, a, b] of [[0.24, 0.4, 120, 72], [0.62, 0.32, 96, 60], [0.78, 0.68, 120, 70], [0.42, 0.76, 84, 50]] as const) {
      pen.fillStyle = '#d8c078';
      pen.strokeStyle = '#6a4630';
      pen.lineWidth = 5;
      land(pen, rng, w * x, h * y, a, b, 0.34);
      pen.fill();
      pen.stroke();
      hills(pen, rng, w * x, h * y, a * 0.5, b * 0.3, 3);
      trees(pen, rng, w * x, h * y + 20, a * 0.6, b * 0.4, 8);
    }
    label(pen, 'Moře mraků', w * 0.5, h * 0.54, 60, '#23405c');
    label(pen, 'Tady spí drak', w * 0.79, h * 0.87, 34, '#7a2a24', -0.06);
    rose(pen, w * 0.12, h * 0.8, 74);
    pen.fillStyle = '#7a2a24';
    // A little ship, and what lives under it.
    pen.beginPath();
    pen.moveTo(w * 0.44, h * 0.4);
    pen.quadraticCurveTo(w * 0.47, h * 0.47, w * 0.52, h * 0.4);
    pen.fill();
    pen.fillStyle = '#fff4d8';
    pen.beginPath();
    pen.moveTo(w * 0.478, h * 0.39);
    pen.lineTo(w * 0.478, h * 0.26);
    pen.lineTo(w * 0.52, h * 0.385);
    pen.fill();
  },
  (pen, rng, w, h) => {
    pen.fillStyle = '#26386e';
    pen.fillRect(34, 34, w - 68, h - 68);
    pen.strokeStyle = 'rgba(232, 188, 98, 0.75)';
    pen.lineWidth = 4;
    for (const r of [90, 170, 250, 330]) {
      pen.beginPath();
      pen.arc(w * 0.5, h * 0.52, r, 0, TAU);
      pen.stroke();
    }
    for (let i = 0; i < 90; i++) {
      pen.fillStyle = rng.pick(['#ffe2a0', '#f0b84a', '#ffffff']);
      star(pen, rng.range(56, w - 56), rng.range(56, h - 56), rng.range(3, 9));
    }
    pen.fillStyle = '#f0b84a';
    star(pen, w * 0.5, h * 0.52, 46, 12, 0.6);
    for (const [r, a, s, tone] of [[90, 0.6, 15, '#c86a4a'], [170, 2.4, 21, '#6ab0a8'], [250, 5.4, 27, '#d8a45a'], [330, 0.2, 19, '#a88ac8']] as const) {
      pen.fillStyle = tone;
      pen.beginPath();
      pen.arc(w * 0.5 + Math.cos(a) * r, h * 0.52 + Math.sin(a) * r, s, 0, TAU);
      pen.fill();
    }
    pen.fillStyle = '#f0b84a';
    moon(pen, w * 0.14, h * 0.26, 46);
    bat(pen, w * 0.86, h * 0.24, 62);
    label(pen, 'Obloha', w * 0.5, 74, 56, '#f0c468');
  },
];

/** One of the maps that hang across the way; the middle of the sheet is the middle of the texture. */
export const chart = (k: number): string => {
  const n = k % CHARTS.length;
  return printed(`chart${n}`, () => {
    const [w, h] = [1024, 704];
    const rng = new Random(`chart${n}`);
    const pen = parchment([w, h], rng);
    (CHARTS[n] as (typeof CHARTS)[number])(pen, rng, w, h);
    pen.strokeStyle = '#7a4a30';
    for (const [inset, thick] of [[16, 9], [32, 3]] as const) {
      pen.lineWidth = thick;
      pen.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }
    // Folded for a hundred years.
    for (const x of [0.25, 0.5, 0.75]) {
      const fade = pen.createLinearGradient(w * x - 12, 0, w * x + 12, 0);
      fade.addColorStop(0, 'rgba(80, 40, 10, 0)');
      fade.addColorStop(0.5, 'rgba(80, 40, 10, 0.3)');
      fade.addColorStop(0.56, 'rgba(255, 250, 230, 0.3)');
      fade.addColorStop(1, 'rgba(255, 250, 230, 0)');
      pen.fillStyle = fade;
      pen.fillRect(w * x - 12, 0, 24, h);
    }
    return pen.canvas;
  });
};

/** The world as it goes around a globe, and it does go around. */
export const world = (k: number): string => {
  const n = k % 3;
  return printed(
    `world${n}`,
    () => {
      const [w, h] = [1024, 512];
      const rng = new Random(`world${n}`);
      const [sea, shore, soil, green] = [['#2f6f86', '#9fd0c8', '#d8b468', '#7a9a58'], ['#c89a58', '#f0d8a0', '#7a5236', '#5a7a4c'], ['#2c3f80', '#8fa4d8', '#e0c890', '#b88ac0']][n] as [string, string, string, string];
      const pen = canvas(w, h, sea);
      pen.strokeStyle = 'rgba(255, 240, 200, 0.28)';
      pen.lineWidth = 2;
      for (let i = 0; i <= 16; i++) {
        pen.beginPath();
        pen.moveTo((i / 16) * w, 0);
        pen.lineTo((i / 16) * w, h);
        pen.moveTo(0, (i / 16) * h);
        pen.lineTo(w, (i / 16) * h);
        pen.stroke();
      }
      const places = [[0.12, 0.36, 92, 66], [0.3, 0.62, 62, 70], [0.46, 0.33, 76, 48], [0.62, 0.56, 96, 58], [0.82, 0.34, 100, 62], [0.9, 0.72, 48, 34], [0.2, 0.86, 90, 22]] as const;
      for (const [x, y, a, b] of places) {
        for (const dx of [0, x > 0.8 ? -w : w]) {
          const own = new Random(`${x}${y}${n}`);
          pen.fillStyle = shore;
          land(pen, own, x * w + dx, y * h, a * 1.16, b * 1.18, 0.36);
          pen.fill();
          const again = new Random(`${x}${y}${n}`);
          pen.fillStyle = soil;
          land(pen, again, x * w + dx, y * h, a, b, 0.36);
          pen.fill();
          pen.fillStyle = green;
          land(pen, own, x * w + dx - a * 0.2, y * h + b * 0.1, a * 0.5, b * 0.42, 0.4);
          pen.fill();
        }
        hills(pen, rng, x * w, y * h, a * 0.4, b * 0.3, 3);
      }
      return pen.canvas;
    },
    { name: 'skin', turn: 0.05 },
  );
};

/** What stands on the open page of the Book of Nights: lines too small to read, and a night with a moon. It shines. */
export const nightPage = (): string =>
  printed(
    'nightpage',
    () => {
      const [w, h] = [1024, 726];
      const rng = new Random('nightpage');
      const pen = parchment([w, h], rng, '#fff0cc');
      pen.strokeStyle = '#c89a4a';
      for (const x of [36, w / 2 + 26]) {
        pen.lineWidth = 5;
        pen.strokeRect(x, 36, w / 2 - 62, h - 72);
        pen.lineWidth = 2;
        pen.strokeRect(x + 11, 47, w / 2 - 84, h - 94);
      }
      const night = pen.createLinearGradient(0, 80, 0, 400);
      night.addColorStop(0, '#1c2658');
      night.addColorStop(1, '#5a5aa8');
      pen.fillStyle = night;
      pen.fillRect(74, 84, w / 2 - 138, 300);
      pen.fillStyle = '#ffe6a8';
      moon(pen, 340, 160, 40);
      for (let i = 0; i < 26; i++) star(pen, rng.range(90, 430), rng.range(96, 300), rng.range(3, 8));
      pen.fillStyle = '#161a38';
      land(pen, rng, 250, 400, 190, 50, 0.2);
      pen.fill();
      bat(pen, 200, 220, 60);
      pen.fillStyle = '#6a5238';
      const lines = (x: number, y0: number, y1: number, long: number): void => {
        for (let y = y0; y < y1; y += 25) {
          let at = x;
          while (at < x + long - 24) {
            const word = Math.min(rng.range(18, 66), x + long - at);
            pen.fillRect(at, y, word, 7);
            at += word + 11;
          }
        }
      };
      lines(76, 420, 640, 360);
      lines(w / 2 + 130, 100, 190, 310);
      lines(w / 2 + 66, 196, 640, 374);
      // The first letter is a picture of its own.
      pen.fillStyle = '#8c2434';
      pen.fillRect(w / 2 + 64, 96, 54, 84);
      pen.fillStyle = '#f0b84a';
      pen.font = `bold 74px ${SERIF}`;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText('N', w / 2 + 91, 140);
      return pen.canvas;
    },
    { name: 'cap', glow: 0.5, fromTop: true },
  );

/** A rose of the winds, laid into the floor of the map room. */
export const windRose = (): string =>
  printed(
    'windrose',
    () => {
      const size = 768;
      const pen = canvas(size, size, '#8a5f3c');
      const c = size / 2;
      for (const [r, tone] of [[c * 0.98, '#d8a850'], [c * 0.94, '#6a3f2c'], [c * 0.78, '#d8a850'], [c * 0.765, '#c89464']] as const) {
        pen.fillStyle = tone;
        pen.beginPath();
        pen.arc(c, c, r, 0, TAU);
        pen.fill();
      }
      rose(pen, c, c, c * 0.72, '#f0cc80', '#7a2f2a');
      pen.fillStyle = '#f4d890';
      pen.font = `bold 62px ${SERIF}`;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      // North, east, south and west, as they are called in Czech.
      for (const [letter, a] of [['S', -Math.PI / 2], ['V', 0], ['J', Math.PI / 2], ['Z', Math.PI]] as const) pen.fillText(letter, c + Math.cos(a) * c * 0.86, c + Math.sin(a) * c * 0.86);
      for (let i = 0; i < 16; i++) if (i % 4) star(pen, c + Math.cos((i / 16) * TAU) * c * 0.86, c + Math.sin((i / 16) * TAU) * c * 0.86, i % 2 ? 9 : 17);
      return pen.canvas;
    },
    { name: 'skin', gilt: true },
  );

/** Names on ribbons, one below the other: they stand under the painted constellations. */
export const names = (list: readonly string[]): string =>
  printed('names', () => {
    const [w, row] = [768, 96];
    const pen = canvas(w, row * list.length, '#1b2f6e');
    list.forEach((name, i) => {
      const y = i * row;
      pen.fillStyle = PARCHMENT;
      pen.beginPath();
      for (const [a, b] of [[20, 14], [w - 20, 14], [w - 58, row / 2], [w - 20, row - 14], [20, row - 14], [58, row / 2]] as const) pen.lineTo(a, y + b);
      pen.closePath();
      pen.fill();
      label(pen, name, w / 2, y + row / 2 + 3, 62, '#5a2420');
    });
    return pen.canvas;
  });
