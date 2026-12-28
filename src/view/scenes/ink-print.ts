import * as THREE from 'three';

import { Random } from '../../core/rng';
import { untitled } from '../labels';
import { surface } from '../surface';

/**
 * Everything that is written and printed along the river of ink: the newspaper from which the boats are folded, the
 * page on the raft, exercise books, mirror writing on blotting paper, chalk on slates, the scales of rulers and the
 * blue flowers of the porcelain. All of it is drawn here, on canvases. The texture coordinates of all things that
 * carry a print count from the top, as those of `Mesher` do.
 */

const TAU = Math.PI * 2;
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";
const HAND = "'Segoe Script', 'Bradley Hand', 'Snell Roundhand', 'Baloo 2 Variable', cursive";
const ROUND = "'Baloo 2 Variable', 'Trebuchet MS', sans-serif";
const BLUE = '#26389c';

type Pen = CanvasRenderingContext2D;

function canvas(wide: number, tall: number, fill: string): Pen {
  const c = document.createElement('canvas');
  c.width = wide;
  c.height = tall;
  const pen = c.getContext('2d') as Pen;
  pen.fillStyle = fill;
  pen.fillRect(0, 0, wide, tall);
  pen.lineCap = pen.lineJoin = 'round';
  return pen;
}

/** Text as large as it can be in the room there is. */
function fitted(pen: Pen, text: string, x: number, y: number, wide: number, most: number, font: string, style = 'bold'): void {
  pen.font = `${style} ${most}px ${font}`;
  const size = most * Math.min(1, wide / pen.measureText(text).width);
  pen.font = `${style} ${size}px ${font}`;
  pen.fillText(text, x, y);
}

/** Words in a column, line after line, until it is full or there are no more. Returns the word that comes next. */
function column(pen: Pen, words: readonly string[], x: number, y: number, wide: number, bottom: number, size: number, first = 0): number {
  pen.font = `${size}px ${SERIF}`;
  pen.textAlign = 'left';
  let at = first;
  for (let line = y; line < bottom && at < words.length; line += size * 1.22) {
    let text = '';
    while (at < words.length && pen.measureText(`${text} ${words[at] as string}`).width < wide) text += `${text ? ' ' : ''}${words[at++] as string}`;
    pen.fillText(text, x, line);
  }
  return at;
}

function star(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  for (let i = 0; i < 10; i++) {
    const [a, w] = [-Math.PI / 2 + (i / 10) * TAU, i % 2 ? r * 0.42 : r];
    pen.lineTo(x + Math.cos(a) * w, y + Math.sin(a) * w);
  }
  pen.closePath();
  pen.fill();
}

function moon(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.arc(x, y, r, 0.35 * Math.PI, 1.65 * Math.PI);
  pen.arc(x + r * 0.42, y, r * 0.78, 1.56 * Math.PI, 0.44 * Math.PI, true);
  pen.closePath();
  pen.fill();
}

/** A bat with open wings. */
function bat(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  for (const side of [-1, 1]) {
    pen.moveTo(x, y + r * 0.4);
    pen.quadraticCurveTo(x + side * r * 0.26, y + r * 0.05, x + side * r * 0.46, y + r * 0.26);
    pen.quadraticCurveTo(x + side * r * 0.62, y, x + side * r * 0.86, y + r * 0.24);
    pen.quadraticCurveTo(x + side * r * 0.84, y, x + side * r, y - r * 0.32);
    pen.quadraticCurveTo(x + side * r * 0.5, y - r * 0.54, x + side * r * 0.12, y - r * 0.2);
    pen.lineTo(x + side * r * 0.17, y - r * 0.48);
    pen.lineTo(x, y - r * 0.26);
  }
  pen.fill();
}

/** Drops of ink that somebody has spilt. */
function blots(pen: Pen, rng: Random, count: number, wide: number, tall: number, most: number): void {
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [rng.range(0, wide), rng.range(0, tall), rng.range(0.2, 1) ** 2 * most];
    pen.beginPath();
    const [a0, n] = [rng.range(0, TAU), 11];
    for (let k = 0; k <= n; k++) {
      const a = a0 + (k / n) * TAU;
      const w = r * (k % n ? rng.range(0.82, 1.14) : 1);
      pen.lineTo(x + Math.cos(a) * w, y + Math.sin(a) * w);
    }
    pen.fill();
    for (let k = 0; k < 4; k++) {
      const [a, d] = [rng.range(0, TAU), r * rng.range(1.2, 1.9)];
      pen.beginPath();
      pen.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * rng.range(0.06, 0.18), 0, TAU);
      pen.fill();
    }
  }
}

// ------------------------------------------------------------------------- surfaces with a print

/** Polished metal mirrors a pale sky and a warm horizon that are not there, or else it would be as dark as the river. Needs `power`. */
export const GLSL_POLISH = /* glsl */ `vec3 shiny = reflect(normalize(vW - cameraPosition), N);
  lit += color * power * (vec3(1.0, 1.05, 1.2) * smoothstep(0.05, 0.75, shiny.y) + vec3(1.3, 0.85, 0.5) * smoothstep(0.38, 0.0, abs(shiny.y + 0.08)) + 0.22);
  lit = mix(lit, vec3(1.6), uFlash);`;
/** Things are printed on one side only: from behind, writing would be the wrong way round. */
export const UNPRINTED = 'vec3(0.86, 0.79, 0.66)';

/** Brass and steel in this copy of the materials are polished; lacquer, wax and glass have their own finish. Returns the name of the copy. */
export function polish(variant = 'ink'): string {
  for (const [name, power] of [['gold', 0.62], ['metal', 0.5]] as const) {
    const material = surface(name, variant);
    if (material.userData.polished) continue;
    material.userData.polished = true;
    material.fragmentShader = material.fragmentShader.replace('lit = mix(lit, vec3(1.6), uFlash);', `float power = ${power.toFixed(2)};\n  ${GLSL_POLISH}`);
    material.needsUpdate = true;
  }
  finish('skin', variant, 70, 0.9, 0.16, 0.1);
  // Sealing wax is smooth and deep red. It lets some light in, but it is no lamp.
  finish('cap', variant, 46, 0.8, 0.14, 0.05);
  const wax = surface('cap', variant).uniforms as { uFinishB: THREE.IUniform<THREE.Vector3>; uTint: THREE.IUniform<THREE.Color> };
  wax.uFinishB.value.x = 0.2;
  wax.uTint.value.setRGB(0.78, 0.5, 0.5);
  // And the thick glass of the largest bottle is rather dark.
  finish('crystal', variant, 120, 2, 0.6, 0.2);
  return variant;
}
/** A letter that lives in the sea: wet all over. */
function living(name: string, glow: number, through: number, tint: readonly [number, number, number]): string {
  const variant = polish(name);
  finish('cap', variant, 80, 1.5, 0.34, glow);
  const { uFinishB, uTint } = surface('cap', variant).uniforms as { uFinishB: THREE.IUniform<THREE.Vector3>; uTint: THREE.IUniform<THREE.Color> };
  uFinishB.value.x = through;
  uTint.value.setRGB(...tint);
  return variant;
}
/** The small ones are pale and have a soft light in them; the largest one is as blue as the depth it comes from. */
export const lively = (): string => living('ink-letters', 0.42, 0.7, [1, 1, 1]);
export const leviathan = (): string => living('ink-whale', 0.1, 0.25, [0.42, 0.5, 0.86]);

/** The same for bottles full of ink: a light seems to burn in every one of them. */
export function glassy(name = 'ink-bottles'): string {
  const variant = polish(name);
  finish('crystal', variant, 110, 1.9, 0.6, 0.6);
  return variant;
}
const finish = (name: string, variant: string, ...values: [gloss: number, shine: number, mirror: number, glow: number]): void => void (surface(name, variant).uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.set(...values);

const pictures = new Map<string, THREE.CanvasTexture>();

interface Print {
  /** The picture is so large, in units, and repeats. Without it the texture coordinates run from 0 to 1. */
  tile?: readonly [number, number];
  /** Light of its own, so that writing can be read at night. */
  glow?: number;
  /** How sharply it shines: for glazed things. */
  shine?: readonly [gloss: number, shine: number, mirror: number];
  /** The material that is copied. With two of them a model can carry two pictures. */
  name?: 'cloth' | 'petal';
}

/** Paper (or whatever else) with a picture on it: returns the name of the copy of the material. */
function printed(variant: string, paint: () => HTMLCanvasElement, { tile, glow = 0, shine, name = 'cloth' }: Print = {}): string {
  const material = surface(name, polish(variant));
  if (material.uniforms.uPrint) return variant;
  const key = `${name}|${variant}`;
  let picture = pictures.get(key);
  if (!picture) {
    picture = new THREE.CanvasTexture(paint());
    picture.colorSpace = THREE.SRGBColorSpace;
    if (tile) picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
    picture.anisotropy = 8;
    picture.flipY = false;
    pictures.set(key, picture);
  }
  material.uniforms.uPrint = { value: picture };
  material.uniforms.uPrintSize = { value: new THREE.Vector2(...(tile ? [1 / tile[0], 1 / tile[1]] : [1, 1])) };
  const finish = (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value;
  if (shine) finish.set(...shine, glow);
  else finish.w = glow;
  material.fragmentShader = material.fragmentShader
    .replace('void main() {', 'uniform sampler2D uPrint; uniform vec2 uPrintSize;\nvoid main() {')
    .replace('#ifdef INSECT_EYE', `color *= gl_FrontFacing ? texture2D(uPrint, vT * uPrintSize).rgb : ${UNPRINTED};\n  #ifdef INSECT_EYE`);
  material.needsUpdate = true;
  return variant;
}

// -------------------------------------------------------------------------------- newspaper

const NEWS = ['Dnes v noci se v Noční knihovně převrhl velký kalamář.', 'Nikdo se nezranil, jen tři komáři jsou celí modří.', 'Inkoust teče po schodech dolů a nechce přestat.', 'Sova říká, že to do rána uschne.', 'Netopýři radí létat raději výš.', 'Papírové lodičky vyplouvají podle jízdního řádu.', 'Kdo najde ztracené písmeno, ať ho vrátí do knihy.'];
/** The news from one of the sentences on, again and again. */
const told = (first: number): string[] => Array.from({ length: 14 }, (_, i) => NEWS[(first + i) % NEWS.length] as string).join(' ').split(' ');

/** The newspaper of the valley (`cloth`). The upper third holds its name and the news of the night. */
const news = (): string =>
  printed(
    'ink-boats',
    () => {
      const size = 1024;
      const pen = canvas(size, size, '#f4ead2');
      const rng = new Random('news');
      pen.fillStyle = 'rgba(160, 120, 70, 0.10)';
      for (let i = 0; i < 60; i++) pen.fillRect(rng.range(0, size), rng.range(0, size), rng.range(30, 200), rng.range(2, 30));
      pen.fillStyle = pen.strokeStyle = '#2b2838';
      pen.textAlign = 'center';
      pen.textBaseline = 'alphabetic';
      fitted(pen, 'NOČNÍ LISTY', size / 2, 122, size - 90, 150, SERIF, '900');
      pen.lineWidth = 5;
      pen.strokeRect(30, 142, size - 60, 1);
      pen.font = `italic 27px ${SERIF}`;
      pen.fillText('vychází vždy, když vyjde Měsíc  ·  cena: dvě mouchy', size / 2, 176);
      pen.lineWidth = 2;
      pen.strokeRect(30, 190, size - 60, 1);
      fitted(pen, 'Kalamář se převrhl!', size / 2, 290, size - 90, 112, SERIF);
      const gap = (size - 60) / 3;
      const from = 34;
      column(pen, told(0), from, 345, gap - 26, 660, 21);
      column(pen, told(3), from + gap * 2, 345, gap - 26, 620, 21);
      // A photograph taken at night.
      const [px, py, pw, ph] = [from + gap - 8, 326, gap - 10, 292];
      pen.fillStyle = '#34344e';
      pen.fillRect(px, py, pw, ph);
      pen.fillStyle = '#efe6d0';
      moon(pen, px + pw * 0.72, py + ph * 0.3, 40);
      bat(pen, px + pw * 0.38, py + ph * 0.5, 84);
      for (let i = 0; i < 16; i++) star(pen, px + rng.range(14, pw - 14), py + rng.range(12, ph * 0.8), rng.range(3, 7));
      pen.fillStyle = '#2b2838';
      column(pen, told(4), from + gap, 652, gap - 26, 676, 21);
      pen.textAlign = 'center';
      fitted(pen, 'Počasí: mokro a modro', from + gap * 0.48, 716, gap - 30, 44, SERIF);
      column(pen, told(2), from, 750, gap - 26, 990, 21);
      pen.textAlign = 'center';
      fitted(pen, 'Kdo viděl písmeno Ř?', from + gap * 1.46, 764, gap - 44, 44, SERIF);
      column(pen, told(6), from + gap, 800, gap - 26, 990, 21);
      pen.lineWidth = 4;
      pen.strokeRect(from + gap * 2 + 2, 652, gap - 34, 330);
      pen.textAlign = 'center';
      const middle = from + gap * 2.45;
      fitted(pen, 'ZTRATILA SE ČÁRKA', middle, 706, gap - 66, 40, SERIF);
      pen.font = `italic 28px ${SERIF}`;
      pen.fillText('Kdo ji najde,', middle, 760);
      pen.fillText('dostane tečku.', middle, 796);
      pen.font = `900 210px ${SERIF}`;
      pen.fillText('´', middle, 1010);
      return pen.canvas;
    },
    { glow: 0.16 },
  );

// ------------------------------------------------------------------------------------ pages

const PAPER = { wide: 1024, tall: 1448 } as const;
/** What stands on the page as long as nobody has opened the book. */
const TALE = { title: 'Kniha nocí', text: ['Byla jednou jedna noc a ta noc měla svou knihu.', 'Kdo ji uměl číst, ten se nikdy neztratil.', 'Hvězdy v ní svítily jako tečky za větou a Měsíc byl veliké zlaté O.'] };

/** Breaks words into lines. */
function wrap(pen: Pen, words: readonly string[], wide: (line: number) => number): string[] {
  const lines: string[] = [];
  let at = 0;
  while (at < words.length) {
    let text = words[at++] as string;
    while (at < words.length && pen.measureText(`${text} ${words[at] as string}`).width < wide(lines.length)) text += ` ${words[at++] as string}`;
    lines.push(text);
  }
  return lines;
}

/** A page of the Book of Nights: a picture, its title (blots as long as it is missing), a golden initial, and the text as large as it can be. */
function drawPage(pen: Pen, title: string | null, text: readonly string[]): void {
  const { wide: W, tall: H } = PAPER;
  pen.fillStyle = '#fdf3da';
  pen.fillRect(0, 0, W, H);
  const edge = pen.createRadialGradient(W / 2, H / 2, W * 0.42, W / 2, H / 2, W);
  edge.addColorStop(0, 'rgba(210, 160, 90, 0)');
  edge.addColorStop(1, 'rgba(190, 130, 60, 0.42)');
  pen.fillStyle = edge;
  pen.fillRect(0, 0, W, H);
  pen.strokeStyle = '#c08a34';
  pen.lineWidth = 7;
  pen.strokeRect(44, 44, W - 88, H - 88);
  pen.lineWidth = 2;
  pen.strokeRect(58, 58, W - 116, H - 116);
  // The picture at the top: a hill, a sleeping house, the moon.
  const [x0, y0, w, h] = [104, 100, W - 208, 330];
  const night = pen.createLinearGradient(0, y0, 0, y0 + h);
  night.addColorStop(0, '#1b2566');
  night.addColorStop(1, '#5a57b0');
  pen.save();
  pen.beginPath();
  pen.roundRect(x0, y0, w, h, 26);
  pen.clip();
  pen.fillStyle = night;
  pen.fillRect(x0, y0, w, h);
  const rng = new Random('page');
  pen.fillStyle = '#ffe9a8';
  for (let i = 0; i < 34; i++) star(pen, x0 + rng.range(10, w - 10), y0 + rng.range(8, h * 0.62), rng.range(4, 11));
  pen.beginPath();
  pen.arc(x0 + w * 0.8, y0 + h * 0.33, 56, 0, TAU);
  pen.fill();
  pen.fillStyle = '#141c44';
  bat(pen, x0 + w * 0.36, y0 + h * 0.36, 88);
  for (const [cx, r, tone] of [[0.2, 0.62, '#2c4a72'], [0.8, 0.7, '#27406a'], [0.5, 0.56, '#335a78']] as const) {
    pen.fillStyle = tone;
    pen.beginPath();
    pen.ellipse(x0 + w * cx, y0 + h * 1.18, w * r, h * 0.5, 0, 0, TAU);
    pen.fill();
  }
  pen.fillStyle = '#7a3a4a';
  pen.beginPath();
  pen.moveTo(x0 + w * 0.43, y0 + h * 0.74);
  pen.lineTo(x0 + w * 0.5, y0 + h * 0.56);
  pen.lineTo(x0 + w * 0.57, y0 + h * 0.74);
  pen.fill();
  pen.fillStyle = '#e8d2b0';
  pen.fillRect(x0 + w * 0.445, y0 + h * 0.74, w * 0.11, h * 0.14);
  pen.fillStyle = '#ffc45a';
  pen.fillRect(x0 + w * 0.487, y0 + h * 0.78, w * 0.026, h * 0.055);
  pen.restore();
  pen.strokeStyle = '#c08a34';
  pen.lineWidth = 5;
  pen.beginPath();
  pen.roundRect(x0, y0, w, h, 26);
  pen.stroke();
  pen.fillStyle = '#7c1f2e';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  if (title === null) untitled(pen, W / 2, 516, 78);
  else fitted(pen, title, W / 2, 512, W - 240, 72, SERIF);
  // The initial takes its letter, and whatever stands before it, out of the first word.
  const words = text.join(' ').split(' ');
  const first = words[0] as string;
  const letter = /^[^\p{L}]*\p{L}/u.exec(first)?.[0] ?? first;
  const rest = [first.slice(letter.length), ...words.slice(1)];
  const [left, wide, top, low] = [104, W - 208, 560, H - 108];
  let size = 58;
  let lines: string[] = [];
  const beside = (line: number): boolean => line * size * 1.24 < 150;
  do {
    size -= 2;
    pen.font = `${size}px ${SERIF}`;
    lines = wrap(pen, rest, (line) => (beside(line) ? wide - 190 : wide));
  } while (top + lines.length * size * 1.24 > low && size > 22);
  pen.fillStyle = '#b03044';
  pen.beginPath();
  pen.roundRect(left, top, 168, 160, 18);
  pen.fill();
  pen.fillStyle = '#ffe2a0';
  pen.textBaseline = 'middle';
  fitted(pen, letter, left + 84, top + 87, 140, 142, SERIF, '900');
  pen.textAlign = 'left';
  pen.textBaseline = 'alphabetic';
  pen.fillStyle = '#33283c';
  pen.font = `${size}px ${SERIF}`;
  lines.forEach((line, i) => pen.fillText(line, left + (beside(i) ? 190 : 0), top + size * (0.86 + 1.24 * i)));
}

let paper: Pen | null = null;
export const page = (): string =>
  printed(
    'ink-page',
    () => {
      paper = canvas(PAPER.wide, PAPER.tall, '#fdf3da');
      drawPage(paper, TALE.title, TALE.text);
      return paper.canvas;
    },
    { glow: 0.12 },
  );

/** Puts another text on the page: the one that has to be read in the task. */
export function rewrite(title: string | null, text: readonly string[]): void {
  const variant = page();
  const picture = (surface('cloth', variant).uniforms.uPrint as THREE.IUniform<THREE.CanvasTexture>).value;
  if (!paper) return;
  drawPage(paper, title, text);
  picture.needsUpdate = true;
}

const EXERCISE = ['Ema má mísu.', 'Máma má Emu.', 'aaa  ááá  ččč', 'Ota má auto.', 'řeka  řeka  řeka', 'Míša píše sám.', 'žžž  šššš  uuu', 'V noci je tma.'] as const;

/** Sheets out of an exercise book, with the red line at the side and a star from the teacher. */
export const sheets = (): string =>
  printed(
    'ink-sheets',
    () => {
      const size = 1024;
      const pen = canvas(size, size, '#fbf6e8');
      pen.lineWidth = 2;
      for (let i = 0; i < EXERCISE.length; i++) {
        const y = ((i + 0.72) / EXERCISE.length) * size;
        for (const [d, tone] of [[0, '#6f8ce0'], [-44, '#a8bcf0'], [-88, '#c8d4f6']] as const) {
          pen.strokeStyle = tone;
          pen.beginPath();
          pen.moveTo(0, y + d);
          pen.lineTo(size, y + d);
          pen.stroke();
        }
      }
      pen.strokeStyle = '#e06a6a';
      pen.lineWidth = 4;
      pen.beginPath();
      pen.moveTo(100, 0);
      pen.lineTo(100, size);
      pen.stroke();
      pen.fillStyle = BLUE;
      pen.textAlign = 'left';
      pen.textBaseline = 'alphabetic';
      EXERCISE.forEach((text, i) => fitted(pen, text, 126, ((i + 0.72) / EXERCISE.length) * size, size - 170, 92, HAND, 'normal'));
      pen.fillStyle = '#d8343c';
      star(pen, size - 120, 130, 62);
      return pen.canvas;
    },
    { glow: 0.1 },
  );

/** What a blotter has drunk: letters and signs the other way round, and pale. Never whole words: nobody shall learn them like that. */
export const mirrored = (): string =>
  printed(
    'ink-mirrored',
    () => {
      const size = 1024;
      const pen = canvas(size, size, '#f3b4a8');
      const rng = new Random('blotter');
      for (let i = 0; i < 2600; i++) {
        pen.fillStyle = rng.chance(0.5) ? 'rgba(255, 226, 214, 0.35)' : 'rgba(196, 96, 96, 0.18)';
        pen.fillRect(rng.range(0, size), rng.range(0, size), rng.range(2, 14), 2);
      }
      pen.save();
      pen.translate(size, 0);
      pen.scale(-1, 1);
      pen.fillStyle = pen.strokeStyle = 'rgba(46, 52, 168, 0.72)';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.lineWidth = 9;
      ['a', 'ř', '*', 'E', '~', 'K', 'č', '(', 'g', '*', 'B', '2', '~', 'S', 'ě', 'R', '?', 'k', '(', 'F', '~', 'J', '5', 'ž', '*'].forEach((sign, i) => {
        const [x, y] = [((i % 5) + 0.5) * (size / 5) + rng.range(-16, 16), (Math.floor(i / 5) + 0.5) * (size / 5) + rng.range(-14, 14)];
        if (sign === '*') star(pen, x, y, 44);
        else if (sign === '(') moon(pen, x, y, 44);
        else if (sign === '~') {
          // A row of loops, as everybody has to draw them before the first letter.
          pen.beginPath();
          for (let k = 0; k <= 48; k++) pen.lineTo(x - 78 + k * 2.6 + 26 * Math.sin((k / 48) * TAU * 3), y - 30 * Math.cos((k / 48) * TAU * 3));
          pen.stroke();
        } else {
          pen.font = `150px ${HAND}`;
          pen.fillText(sign, x, y);
        }
      });
      pen.restore();
      pen.fillStyle = 'rgba(40, 44, 150, 0.6)';
      blots(pen, rng, 7, size, size, 46);
      return pen.canvas;
    },
    { tile: [12, 12], glow: 0.12 },
  );

/** Squared paper on which somebody has played battleships (`petal`). It makes good sails. */
const squared = (): string =>
  printed(
    'ink-boats',
    () => {
      const [size, cell] = [512, 32];
      const pen = canvas(size, size, '#fbfaf0');
      pen.strokeStyle = '#8fb0e8';
      pen.lineWidth = 2;
      for (let i = 0; i <= size; i += cell) {
        pen.strokeRect(i, -4, 0.1, size + 8);
        pen.strokeRect(-4, i, size + 8, 0.1);
      }
      const rng = new Random('ships');
      pen.strokeStyle = BLUE;
      pen.lineWidth = 6;
      for (const [x, y, w, h] of [[3, 3, 4, 1], [10, 4, 1, 3], [4, 8, 2, 1], [9, 11, 3, 1], [3, 12, 1, 2]] as const) pen.strokeRect(x * cell, y * cell, w * cell, h * cell);
      for (let i = 0; i < 26; i++) {
        const [x, y] = [(rng.int(2, 14) + 0.5) * cell, (rng.int(2, 14) + 0.5) * cell];
        pen.strokeStyle = rng.chance(0.4) ? '#d8343c' : BLUE;
        pen.lineWidth = 5;
        pen.beginPath();
        pen.moveTo(x - 9, y - 9);
        pen.lineTo(x + 9, y + 9);
        pen.moveTo(x + 9, y - 9);
        pen.lineTo(x - 9, y + 9);
        pen.stroke();
      }
      return pen.canvas;
    },
    { glow: 0.2, name: 'petal' },
  );

/** Graph paper on which somebody has drawn with compasses and a ruler (`cloth`). */
export const graph = (): string =>
  printed(
    'ink-graph',
    () => {
      const [size, cell] = [1024, 32];
      const pen = canvas(size, size, '#f4f8ee');
      for (const [step, wide, tone] of [[cell / 4, 1, 'rgba(110, 190, 170, 0.35)'], [cell, 2, 'rgba(70, 160, 150, 0.55)'], [cell * 5, 4, 'rgba(50, 130, 140, 0.6)']] as const) {
        pen.strokeStyle = tone;
        pen.lineWidth = wide;
        pen.beginPath();
        for (let i = 0; i <= size; i += step) {
          pen.moveTo(i, 0);
          pen.lineTo(i, size);
          pen.moveTo(0, i);
          pen.lineTo(size, i);
        }
        pen.stroke();
      }
      pen.strokeStyle = BLUE;
      pen.lineWidth = 7;
      const [x, y, r] = [430, 470, 288];
      pen.beginPath();
      pen.arc(x, y, r, 0, TAU);
      pen.moveTo(x + r / 2, y);
      pen.arc(x, y, r / 2, 0, TAU);
      pen.stroke();
      pen.strokeStyle = '#d8343c';
      pen.beginPath();
      for (let i = 0; i <= 3; i++) pen.lineTo(x + Math.cos(-Math.PI / 2 + (i / 3) * TAU) * r, y + Math.sin(-Math.PI / 2 + (i / 3) * TAU) * r);
      pen.stroke();
      pen.strokeStyle = '#33283c';
      pen.lineWidth = 5;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + r, y);
      pen.stroke();
      pen.fillStyle = '#33283c';
      pen.beginPath();
      pen.arc(x, y, 11, 0, TAU);
      pen.fill();
      pen.textAlign = 'left';
      pen.textBaseline = 'alphabetic';
      pen.font = `64px ${HAND}`;
      pen.fillText('r = 9 cm', x + 60, y - 22);
      pen.fillText('S', x - 60, y + 56);
      pen.fillText('kružnice k', 560, 920);
      return pen.canvas;
    },
    { glow: 0.12 },
  );

/** What boats are made of: newspaper, and squared paper for the sails. */
export function boats(): string {
  news();
  return squared();
}

/** Many thin leaves, seen from the side (`petal`). */
const leaves = (variant = 'ink-books'): string =>
  printed(
    variant,
    () => {
      const pen = canvas(256, 512, '#f6ead0');
      const rng = new Random('leaves');
      for (let y = 0; y < 512; y += 3) {
        const k = rng.range(0, 1) ** 2;
        pen.fillStyle = `rgba(120, 84, 58, ${(0.1 + 0.45 * k).toFixed(2)})`;
        pen.fillRect(0, y, 256, rng.chance(0.2) ? 2 : 1);
        // Leaves stick out here and there and throw a shadow.
        if (rng.chance(0.3)) {
          pen.fillStyle = 'rgba(80, 52, 60, 0.35)';
          pen.fillRect(rng.range(-60, 200), y + 1, rng.range(30, 150), 1);
        }
      }
      return pen.canvas;
    },
    { tile: [9, 9], glow: 0.06, name: 'petal' },
  );

/** Reams of paper seen from the side, bundle upon bundle: the white cliffs on the other shore (`cloth`). */
export const cliffs = (): string =>
  printed(
    'ink-cliffs',
    () => {
      const size = 512;
      const pen = canvas(size, size, '#fbf4e4');
      const rng = new Random('cliffs');
      for (let y = 0; y < size; ) {
        const tall = rng.range(5, 24);
        pen.fillStyle = rng.pick(['#fffaf0', '#fffaf0', '#f0e6d0', '#dfd9ec']);
        pen.fillRect(0, y, size, tall);
        for (let q = y + 5; q < y + tall; q += 4) {
          pen.fillStyle = 'rgba(120, 96, 120, 0.2)';
          pen.fillRect(0, q, size, 1);
        }
        // Every bundle lies in the shadow of the one above it, and some leaves stick out.
        pen.fillStyle = 'rgba(74, 62, 116, 0.6)';
        pen.fillRect(0, y, size, rng.range(1.5, 3.5));
        if (rng.chance(0.6)) {
          const [x, wide] = [rng.range(-60, size), rng.range(40, 170)];
          pen.fillStyle = '#ffffff';
          pen.fillRect(x, y + 2, wide, 3);
          pen.fillStyle = 'rgba(66, 54, 108, 0.55)';
          pen.fillRect(x + 4, y + 5, wide, 3);
        }
        y += tall;
      }
      return pen.canvas;
    },
    { tile: [24, 24], glow: 0.08 },
  );

// ------------------------------------------------------------------------------------ books

/** Titles on the backs of books that lie on one another. */
const TITLES = [
  ['Velká kniha kaněk', '#7c1f2e'], ['O třech tečkách', '#2f5a4c'], ['Dějiny inkoustu', '#2b3f80'], ['Pravopis pro netopýry', '#8a5a2c'],
  ['Jak psát potmě', '#4f3270'], ['Slabikář', '#a8442e'], ['Papír a jeho přátelé', '#256070'], ['Básně do tmy', '#33334a'],
] as const;
export const BOOKS = TITLES.length;
/** A back is drawn for books that are so many times longer than thick, and here it is nothing but leather. */
export const BACK = { long: 5.5, plain: 0.02 } as const;

/** The backs of `BOOKS` books, one below the other (`cloth`). */
const backs = (): string =>
  printed(
    'ink-books',
    () => {
      const [W, row] = [1536, 192];
      // The picture is wider than the books are: writing is drawn as much wider.
      const wide = W / row / BACK.long;
      const across = (x: number, y: number, draw: () => void): void => {
        pen.save();
        pen.translate(x, y);
        pen.scale(wide, 1);
        draw();
        pen.restore();
      };
      const pen = canvas(W, row * BOOKS, '#000');
      const rng = new Random('ink-backs');
      TITLES.forEach(([title, tone], i) => {
        const y = i * row;
        pen.save();
        pen.beginPath();
        pen.rect(0, y, W, row);
        pen.clip();
        pen.fillStyle = tone;
        pen.fillRect(0, y, W, row);
        for (let k = 0; k < 160; k++) {
          pen.fillStyle = rng.chance(0.5) ? 'rgba(255, 230, 190, 0.05)' : 'rgba(0, 0, 0, 0.08)';
          pen.fillRect(rng.range(0, W), y + rng.range(0, row), rng.range(20, 220), rng.range(1, 6));
        }
        // Bands under the leather, with a golden line on either side.
        for (const at of [0.06, 0.2, 0.8, 0.94]) {
          const x = at * W;
          const band = pen.createLinearGradient(x - 16, 0, x + 16, 0);
          band.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
          band.addColorStop(0.45, 'rgba(255, 235, 200, 0.32)');
          band.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
          pen.fillStyle = band;
          pen.fillRect(x - 16, y, 32, row);
          pen.fillStyle = '#e8b858';
          pen.fillRect(x - 26, y, 5, row);
          pen.fillRect(x + 21, y, 5, row);
        }
        pen.fillStyle = '#ffd98a';
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        across(W / 2, y + row * 0.53, () => fitted(pen, title, 0, 0, (W * 0.55) / wide, 120, SERIF, i % 2 ? 'italic bold' : 'bold'));
        for (const at of [0.13, 0.87]) {
          across(at * W, y + row / 2, () => (i % 3 === 0 ? star(pen, 0, 0, 46) : i % 3 === 1 ? moon(pen, 0, 0, 42) : bat(pen, 0, 0, 58)));
        }
        pen.restore();
      });
      return pen.canvas;
    },
    { glow: 0.12 },
  );

/** What books are made of: their backs, and the leaves between the covers. */
export function books(): string {
  backs();
  return leaves();
}

/** The label of a matchbox. */
export const matches = (): string =>
  printed(
    'ink-matches',
    () => {
      const [W, H] = [512, 256];
      const pen = canvas(W, H, '#e8b23c');
      pen.fillStyle = '#b52a30';
      pen.beginPath();
      pen.roundRect(14, 14, W - 28, H - 28, 20);
      pen.fill();
      pen.strokeStyle = '#ffe2a0';
      pen.lineWidth = 5;
      pen.beginPath();
      pen.roundRect(26, 26, W - 52, H - 52, 14);
      pen.stroke();
      pen.fillStyle = '#ffe2a0';
      pen.beginPath();
      pen.arc(W / 2, 104, 58, 0, TAU);
      pen.fill();
      pen.fillStyle = '#2a1c3c';
      bat(pen, W / 2, 104, 74);
      pen.fillStyle = '#ffe2a0';
      pen.textAlign = 'center';
      pen.textBaseline = 'alphabetic';
      fitted(pen, 'ZÁPALKY', W / 2, 216, 300, 54, SERIF, '900');
      for (const x of [74, W - 74]) star(pen, x, 104, 24);
      return pen.canvas;
    },
    { glow: 0.14 },
  );

/** Covers of the largest books: title, colour, and what is on them in gold. */
const COVERS = [
  ['Za devatero horami', '#7a2436', 'mountains'], ['Hory a doly', '#24604e', 'mountains'], ['Kam chodí Měsíc', '#28407e', 'moon'], ['Noční pohádky', '#5a2f74', 'bat'],
  ['Atlas hvězd', '#1f4d68', 'star'], ['O zatoulané čárce', '#94402c', 'comma'], ['Velká kniha ticha', '#3a3a5e', 'moon'], ['Létání pro začátečníky', '#8a5a24', 'bat'],
] as const;

/**
 * Covers of books, four in a row and two rows (`cloth`), and the leaves between them (`petal`). A cover lies on its side:
 * U runs from the back of the book to its edge, V along the back.
 */
export function covers(): string {
  printed(
    'ink-covers',
    () => {
      const [W, H] = [512, 720];
      const pen = canvas(W * 4, H * 2, '#000');
      const rng = new Random('covers');
      const gold = '#f0c060';
      COVERS.forEach(([title, tone, kind], i) => {
        pen.save();
        pen.translate((i % 4) * W, Math.floor(i / 4) * H);
        pen.beginPath();
        pen.rect(0, 0, W, H);
        pen.clip();
        pen.fillStyle = tone;
        pen.fillRect(0, 0, W, H);
        for (let k = 0; k < 240; k++) {
          pen.fillStyle = rng.chance(0.5) ? 'rgba(255, 230, 200, 0.045)' : 'rgba(0, 0, 0, 0.07)';
          pen.fillRect(rng.range(-40, W), rng.range(0, H), rng.range(20, 160), rng.range(2, 12));
        }
        pen.fillStyle = 'rgba(0, 0, 0, 0.28)';
        pen.fillRect(0, 0, 34, H);
        pen.strokeStyle = pen.fillStyle = gold;
        pen.lineWidth = 9;
        pen.strokeRect(64, 34, W - 98, H - 68);
        pen.lineWidth = 3;
        pen.strokeRect(80, 50, W - 130, H - 100);
        for (const x of [98, W - 52]) for (const y of [68, H - 68]) star(pen, x, y, 17);
        const [cx, cy] = [W / 2 + 14, H * 0.4];
        pen.lineWidth = 7;
        pen.beginPath();
        pen.arc(cx, cy, 124, 0, TAU);
        pen.stroke();
        if (kind === 'moon') moon(pen, cx, cy, 84);
        else if (kind === 'bat') bat(pen, cx, cy, 104);
        else if (kind === 'star') star(pen, cx, cy, 92);
        else if (kind === 'comma') {
          pen.font = `900 380px ${SERIF}`;
          pen.textAlign = 'center';
          pen.textBaseline = 'alphabetic';
          pen.fillText(',', cx, cy + 30);
        } else
          for (const [x, r] of [[-52, 66], [40, 90], [-4, 48]] as const) {
            pen.beginPath();
            pen.moveTo(cx + x - r, cy + 64);
            pen.lineTo(cx + x, cy + 64 - r * 1.5);
            pen.lineTo(cx + x + r, cy + 64);
            pen.closePath();
            pen.fillStyle = tone;
            pen.fill();
            pen.stroke();
            pen.fillStyle = gold;
          }
        pen.fillStyle = gold;
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        const words = title.split(' ');
        const cut = Math.ceil(words.length / 2);
        [words.slice(0, cut), words.slice(cut)].forEach((line, k) => fitted(pen, line.join(' '), cx, H * (0.68 + 0.11 * k), W - 170, 74, SERIF));
        pen.restore();
      });
      return pen.canvas;
    },
    { glow: 0.1 },
  );
  return leaves('ink-covers');
}
export const COVER = { count: COVERS.length, columns: 4, rows: 2 } as const;

/** Slates on which children have drawn with chalk. */
export const slate = (): string =>
  printed(
    'ink-slate',
    () => {
      const [W, H] = [1024, 512];
      const pen = canvas(W, H, '#454c66');
      const rng = new Random('slate');
      for (let i = 0; i < 500; i++) {
        pen.fillStyle = rng.chance(0.5) ? 'rgba(190, 200, 230, 0.07)' : 'rgba(10, 12, 30, 0.12)';
        pen.fillRect(rng.range(-50, W), rng.range(0, H), rng.range(30, 300), rng.range(1, 5));
      }
      pen.strokeStyle = pen.fillStyle = 'rgba(244, 246, 255, 0.86)';
      pen.lineWidth = 9;
      pen.textBaseline = 'alphabetic';
      pen.textAlign = 'left';
      fitted(pen, 'a á b c č d ď', 60, 170, 520, 150, HAND, 'normal');
      fitted(pen, 'psi štěkají', 90, 420, 440, 120, HAND, 'normal');
      // A house, a cat and the sun.
      pen.strokeRect(690, 250, 150, 130);
      pen.beginPath();
      pen.moveTo(670, 256);
      pen.lineTo(765, 160);
      pen.lineTo(860, 256);
      pen.stroke();
      pen.strokeRect(742, 310, 46, 70);
      pen.strokeStyle = '#ffd76a';
      pen.beginPath();
      pen.arc(920, 110, 40, 0, TAU);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        pen.moveTo(920 + Math.cos(a) * 56, 110 + Math.sin(a) * 56);
        pen.lineTo(920 + Math.cos(a) * 82, 110 + Math.sin(a) * 82);
      }
      pen.stroke();
      return pen.canvas;
    },
    { tile: [34, 17], glow: 0.08 },
  );

// ------------------------------------------------------------------------- rulers and china

/** So many centimetres are on a ruler, and it is so long in units. */
export const RULER = { count: 30, long: 34, wide: 2.9 } as const;

/** The scale of a ruler. It lies along U; the ticks stand on its lower edge. */
export const scale = (): string =>
  printed(
    'ink-scale',
    () => {
      const [W, H] = [2048, 176];
      const pen = canvas(W, H, '#f0c874');
      const rng = new Random('ruler');
      for (let i = 0; i < 130; i++) {
        pen.fillStyle = rng.chance(0.5) ? 'rgba(255, 240, 200, 0.2)' : 'rgba(150, 90, 30, 0.13)';
        pen.fillRect(rng.range(-100, W), rng.range(0, H), rng.range(120, 700), rng.range(1, 4));
      }
      pen.fillStyle = '#3a2438';
      const step = W / RULER.count;
      for (let i = 0; i < RULER.count * 10; i++) {
        const long = i % 10 === 0 ? 74 : i % 5 === 0 ? 54 : 34;
        pen.fillRect((i / 10) * step + step / 2 - 1.5, H - long, i % 5 ? 2.4 : 4.5, long);
      }
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      // Small enough to leave a gap between two numbers of two digits.
      pen.font = `bold 44px ${ROUND}`;
      for (let i = 0; i < RULER.count; i++) pen.fillText(`${i}`, (i + 0.5) * step, H * 0.33);
      return pen.canvas;
    },
    { tile: [RULER.long, RULER.wide], glow: 0.14 },
  );

function petal(pen: Pen, x: number, y: number, a: number, long: number, wide: number): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (u: number, v: number): [number, number] => [x + c * u - s * v, y + s * u + c * v];
  pen.beginPath();
  pen.moveTo(x, y);
  pen.bezierCurveTo(...at(long * 0.3, wide), ...at(long * 0.75, wide * 0.8), ...at(long, 0));
  pen.bezierCurveTo(...at(long * 0.75, -wide * 0.8), ...at(long * 0.3, -wide), x, y);
  pen.fill();
}

/** White porcelain with the blue flowers that are on every good Czech cup. */
export const china = (): string =>
  printed(
    'ink-china',
    () => {
      const [W, H] = [2048, 1024];
      const pen = canvas(W, H, '#fbfbf6');
      const [deep, soft, pale] = ['#1c3aa8', '#4668d0', '#9db4f0'];
      const stem = (points: readonly number[], wide: number): void => {
        pen.strokeStyle = deep;
        pen.lineWidth = wide;
        pen.beginPath();
        pen.moveTo(points[0] as number, points[1] as number);
        for (let i = 2; i < points.length; i += 4) pen.quadraticCurveTo(points[i] as number, points[i + 1] as number, points[i + 2] as number, points[i + 3] as number);
        pen.stroke();
      };
      const flower = (x: number, y: number, r: number): void => {
        for (const [n, k, tone] of [[9, 1, soft], [9, 0.7, deep], [6, 0.42, pale]] as const) {
          pen.fillStyle = tone;
          for (let i = 0; i < n; i++) petal(pen, x, y, ((i + (k < 1 ? 0.5 : 0)) / n) * TAU, r * k, r * k * 0.3);
        }
        pen.fillStyle = '#fbfbf6';
        pen.beginPath();
        pen.arc(x, y, r * 0.17, 0, TAU);
        pen.fill();
        pen.fillStyle = deep;
        pen.beginPath();
        pen.arc(x, y, r * 0.09, 0, TAU);
        pen.fill();
      };
      const onion = (x: number, y: number, r: number): void => {
        pen.fillStyle = pale;
        pen.strokeStyle = deep;
        pen.lineWidth = r * 0.09;
        pen.beginPath();
        pen.moveTo(x, y - r * 1.25);
        pen.bezierCurveTo(x + r * 0.25, y - r * 0.8, x + r, y - r * 0.6, x + r * 0.86, y + r * 0.2);
        pen.bezierCurveTo(x + r * 0.7, y + r * 0.85, x - r * 0.7, y + r * 0.85, x - r * 0.86, y + r * 0.2);
        pen.bezierCurveTo(x - r, y - r * 0.6, x - r * 0.25, y - r * 0.8, x, y - r * 1.25);
        pen.fill();
        pen.stroke();
        for (const k of [-0.42, 0, 0.42]) stem([x, y - r * 0.95, x + k * r * 1.5, y - r * 0.2, x + k * r * 0.9, y + r * 0.55], r * 0.06);
        pen.fillStyle = soft;
        for (const s of [-1, 1]) petal(pen, x, y + r * 0.6, Math.PI / 2 - s * 0.95, r * 0.95, r * 0.24);
      };
      const leaf = (x: number, y: number, a: number, long: number): void => {
        pen.fillStyle = soft;
        petal(pen, x, y, a, long, long * 0.26);
        pen.strokeStyle = deep;
        pen.lineWidth = 3.4;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x + Math.cos(a) * long * 0.86, y + Math.sin(a) * long * 0.86);
        pen.stroke();
      };
      // Bands above and below.
      for (const [y, side] of [[70, 1], [H - 60, -1]] as const) {
        pen.fillStyle = deep;
        pen.fillRect(0, y - 6, W, 12);
        pen.fillRect(0, y - side * 26 - 3, W, 6);
        for (let i = 0; i < 32; i++) {
          const x = ((i + 0.5) / 32) * W;
          pen.fillStyle = i % 2 ? soft : deep;
          petal(pen, x, y, (side * Math.PI) / 2, 58, 22);
          pen.beginPath();
          pen.arc(x + W / 64, y + side * 24, 8, 0, TAU);
          pen.fill();
        }
      }
      for (let i = 0; i < 4; i++) {
        const x = (i + 0.5) * (W / 4);
        stem([x, 860, x - 120, 700, x + 10, 560, x + 90, 440, x, 330], 11);
        stem([x + 4, 640, x + 130, 600, x + 180, 480], 8);
        stem([x - 30, 700, x - 170, 660, x - 200, 520], 8);
        stem([x + 20, 480, x - 100, 420, x - 130, 300], 7);
        leaf(x - 56, 742, 2.6, 118);
        leaf(x + 24, 700, -0.1, 124);
        leaf(x + 44, 470, -0.5, 104);
        leaf(x - 24, 560, 3.6, 110);
        leaf(x + 150, 560, 0.5, 84);
        leaf(x - 160, 640, 2.5, 80);
        flower(x + 4, 300, 122);
        onion(x + 186, 420, 66);
        onion(x - 206, 452, 60);
        flower(x - 132, 268, 54);
        flower(x, 858, 72);
      }
      return pen.canvas;
    },
    { shine: [90, 1.3, 0.42], glow: 0.24 },
  );

// -------------------------------------------------------------------- the store of coloured inks

const SIGNS = ['SKLAD INKOUSTŮ', 'ZELENÝ', 'ZLATÝ', 'NEVIDITELNÝ'] as const;
let painted: THREE.CanvasTexture | null = null;

/** The signs of the store, one above the other: white on black, so that each can have the light it needs. */
export function signs(): THREE.CanvasTexture {
  if (painted) return painted;
  const [wide, tall] = [1024, 256];
  const pen = canvas(wide, tall * SIGNS.length, '#000');
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  SIGNS.forEach((name, i) => {
    const y = (i + 0.5) * tall;
    pen.strokeStyle = pen.fillStyle = '#fff';
    pen.lineWidth = 5;
    pen.beginPath();
    pen.roundRect(26, y - tall / 2 + 24, wide - 52, tall - 48, 34);
    pen.stroke();
    fitted(pen, name, wide / 2, y + 10, 700, 136, ROUND, '800');
    // A drop on each side.
    for (const x of [104, wide - 104]) {
      pen.beginPath();
      pen.moveTo(x, y - 56);
      pen.bezierCurveTo(x + 10, y - 26, x + 38, y - 2, x + 38, y + 22);
      pen.arc(x, y + 22, 38, 0, Math.PI);
      pen.bezierCurveTo(x - 38, y - 2, x - 10, y - 26, x, y - 56);
      pen.fill();
    }
  });
  painted = new THREE.CanvasTexture(pen.canvas);
  painted.flipY = false;
  painted.anisotropy = 8;
  return painted;
}

// ------------------------------------------------------------------------------------ letters

/** What swims in the sea and rides on the great wave. */
const GLYPHS = 'AÁBCČDĎEĚÉFGHIÍJKLMNŇOÓPRŘSŠTŤUŮVYÝZŽ';
/** Columns and rows of the picture of all letters. */
const LETTERS = { columns: 8, rows: 5 } as const;

/** Needs the uniform `tLetters`: see `letterPicture`. */
export const GLSL_LETTERS = /* glsl */ `
uniform sampler2D tLetters;
/** One of the letters (k from 0 to 1) at p (-1 to 1, Y up): red = the letter, green = the light around it. */
vec2 letterAt(float k, vec2 p, float level) {
  float i = floor(min(k, 0.999) * ${GLYPHS.length.toFixed(1)});
  vec2 cell = vec2(mod(i, ${LETTERS.columns.toFixed(1)}), floor(i / ${LETTERS.columns.toFixed(1)}));
  return step(max(abs(p.x), abs(p.y)), 1.0) * textureLod(tLetters, (cell + 0.5 + vec2(p.x, -p.y) * 0.5) * vec2(${(1 / LETTERS.columns).toFixed(5)}, ${(-1 / LETTERS.rows).toFixed(5)}) + vec2(0.0, 1.0), level).rg;
}
`;

let glyphs: THREE.CanvasTexture | null = null;
/** All letters on one picture, for `letterAt`. */
export function letterPicture(): THREE.CanvasTexture {
  if (glyphs) return glyphs;
  const cell = 128;
  const { columns, rows } = LETTERS;
  const pen = canvas(columns * cell, rows * cell, '#000');
  pen.globalCompositeOperation = 'lighter';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.font = `800 ${cell * 0.66}px ${ROUND}`;
  [...GLYPHS].forEach((glyph, i) => {
    const [x, y] = [((i % columns) + 0.5) * cell, (Math.floor(i / columns) + 0.5) * cell];
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = pen.measureText(glyph);
    const base = y + (up - down) / 2;
    pen.save();
    pen.beginPath();
    pen.rect(x - cell / 2, y - cell / 2, cell, cell);
    pen.clip();
    pen.fillStyle = '#f00';
    pen.fillText(glyph, x, base);
    // Only the shadow of a letter outside of the picture falls into it.
    pen.shadowColor = '#0f0';
    pen.shadowBlur = cell * 0.17;
    pen.shadowOffsetX = pen.canvas.width * 2;
    pen.fillText(glyph, x - pen.canvas.width * 2, base);
    pen.restore();
  });
  glyphs = new THREE.CanvasTexture(pen.canvas);
  glyphs.anisotropy = 4;
  return glyphs;
}
