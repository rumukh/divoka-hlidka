import * as THREE from 'three';

import { Random } from '../../core/rng';
import { surface } from '../surface';
import { bat, blossom, canvas, diamond, fitted, moon, type Pen, SERIF, star } from './books-print';

/**
 * The backs of the books: titles, golden lines and ornaments. The one picture that all of them share holds no colours
 * but masks, so that the same few drawings do for thousands of books of every colour.
 */

const ORNAMENTS = [star, moon, bat, blossom, diamond] as const;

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
  vC = ${blank ? 'mix(vec3(0.34, 0.46, 0.95), vec3(0.8, 0.68, 0.9), pick * pick)' : 'COVERS[int(pick * 15.99)] * (0.8 + 0.42 * chance(number + 9.1))'} * color.r;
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
        ? `mark.rg = vec2(0.0);
    // They wake when somebody comes near, and waves of light run away from her along the shelves.
    float off = distance(vW, uHeroPos);
    float wake = 0.16 + 0.42 * exp(-off * off * 0.006) + 0.75 * pow(0.5 + 0.5 * sin(off * 0.17 - uTime * 2.6 + vBook.w * 0.9), 5.0) * exp(-off * 0.011);`
        : `vec3 tag = LABELS[int(fract(vBook.w * 57.31) * 5.99)] * vShade;
    color = mix(color, tag, mark.g);`
    }
    color *= 0.4 + 1.2 * mark.a;
    vec2 e = vec2(1.6 / ${SHEET.wide}.0, 1.6 / ${SHEET.tall}.0);
    vec2 slope = vec2(texture2D(uBacks, vBook.xy + vec2(e.x, 0.0)).b - texture2D(uBacks, vBook.xy - vec2(e.x, 0.0)).b, texture2D(uBacks, vBook.xy + vec2(0.0, e.y)).b - texture2D(uBacks, vBook.xy - vec2(0.0, e.y)).b);
    N = bump(N, vW, vBook.xy * vec2(1.0, 2.0), vec3(0.5 - slope * 0.75, 1.0), 1.0);
    color = mix(color, vec3(0.98, 0.66, 0.24) * vShade, mark.r);
    f = Look(mix(18.0, 60.0, mark.r), mix(0.22, 1.7, mark.r), 0.42 * mark.r, ${blank ? 'wake' : '0.05 * mark.r'}, 0.0, 0.3, 0.6 * mark.r);
  } else if (vBook.z > 0.8) {
    // Many thin leaves.
    color *= 0.74 + 0.4 * texture2D(uNoise, vec2(vT.x * 0.9, vT.y * 0.02)).g;
  }
  #ifdef INSECT_EYE`,
    );
  material.needsUpdate = true;
  return variant;
}
