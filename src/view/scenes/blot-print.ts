import * as THREE from 'three';

import { Random } from '../../core/rng';
import { surface } from '../surface';

/**
 * Everything that is printed, written, stamped or spilled in the den of Captain Kaňka. All of it is drawn here, on
 * canvases. Pictures that lie on walls carry a height in their fourth channel, so that light catches every fold.
 */

const TAU = Math.PI * 2;
/** The letters of the game; whoever has no such font gets another round one. */
export const ROUND = "'Baloo 2 Variable', 'Baloo 2', 'Trebuchet MS', sans-serif";
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";

export type Pen = CanvasRenderingContext2D;

export function canvas(wide: number, tall: number, fill = ''): Pen {
  const c = document.createElement('canvas');
  c.width = wide;
  c.height = tall;
  const pen = c.getContext('2d', { willReadFrequently: true }) as Pen;
  if (fill) {
    pen.fillStyle = fill;
    pen.fillRect(0, 0, wide, tall);
  }
  return pen;
}

const INK = '#1a2478';
const INKS = ['#1a2478', '#1a2478', '#232048', '#4a2466', '#12325e', '#5a1c34'] as const;
/** Old paper of every kind: letters, packing paper, newspapers, blotting paper. */
const PAPERS = ['#f0e2bc', '#e8d6a8', '#f6ebcc', '#dcc48e', '#efe0c0', '#e2d2b0', '#cfdce4', '#eec8bc', '#d8c39a', '#f4e8d0'] as const;

// -------------------------------------------------------------------------------- small motives

/** A line of handwriting that nobody can read: ups, downs and loops. */
export function scrawl(pen: Pen, x: number, y: number, long: number, size: number, rng: Random): void {
  pen.beginPath();
  let at = x;
  while (at < x + long - size * 1.4) {
    const end = Math.min(x + long, at + size * rng.range(1.6, 5.5));
    pen.moveTo(at, y);
    while (at < end) {
      const step = size * rng.range(0.34, 0.6);
      const up = rng.chance(0.2) ? size * rng.range(1.1, 1.5) : rng.chance(0.12) ? -size * rng.range(0.5, 0.9) : size * rng.range(0.35, 0.62);
      pen.bezierCurveTo(at + step * 0.1, y - up, at + step * 1.1, y - up * 1.05, at + step * 0.55, y - size * 0.04);
      pen.quadraticCurveTo(at + step * 0.7, y + size * 0.08, at + step, y - size * 0.02);
      at += step;
    }
    at = end + size * rng.range(0.4, 0.7);
  }
  pen.stroke();
}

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

/** A bat with open wings, seen from the front. */
export function bat(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.moveTo(x, y - r * 0.27);
  pen.lineTo(x + r * 0.18, y - r * 0.48);
  pen.lineTo(x + r * 0.13, y - r * 0.2);
  pen.quadraticCurveTo(x + r * 0.5, y - r * 0.54, x + r, y - r * 0.3);
  pen.quadraticCurveTo(x + r * 0.84, y, x + r * 0.86, y + r * 0.24);
  pen.quadraticCurveTo(x + r * 0.62, y, x + r * 0.46, y + r * 0.26);
  pen.quadraticCurveTo(x + r * 0.26, y + r * 0.06, x, y + r * 0.44);
  pen.quadraticCurveTo(x - r * 0.26, y + r * 0.06, x - r * 0.46, y + r * 0.26);
  pen.quadraticCurveTo(x - r * 0.62, y, x - r * 0.86, y + r * 0.24);
  pen.quadraticCurveTo(x - r * 0.84, y, x - r, y - r * 0.3);
  pen.quadraticCurveTo(x - r * 0.5, y - r * 0.54, x - r * 0.13, y - r * 0.2);
  pen.lineTo(x - r * 0.18, y - r * 0.48);
  pen.closePath();
  pen.fill();
}

function crown(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  for (const [a, b] of [[-0.8, 0.5], [-0.95, -0.42], [-0.48, 0.02], [0, -0.72], [0.48, 0.02], [0.95, -0.42], [0.8, 0.5]] as const) pen.lineTo(x + a * r, y + b * r);
  pen.closePath();
  pen.fill();
  for (const [a, b] of [[-0.95, -0.52], [0, -0.82], [0.95, -0.52]] as const) {
    pen.beginPath();
    pen.arc(x + a * r, y + b * r, r * 0.13, 0, TAU);
    pen.fill();
  }
  pen.fillRect(x - r * 0.8, y + r * 0.6, r * 1.6, r * 0.18);
}

/** An ink pot with a quill in it. */
function pot(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.roundRect(x - r * 0.62, y - r * 0.1, r * 1.24, r * 0.86, r * 0.24);
  pen.fill();
  pen.beginPath();
  pen.roundRect(x - r * 0.34, y - r * 0.34, r * 0.68, r * 0.2, r * 0.06);
  pen.fill();
  pen.beginPath();
  pen.moveTo(x - r * 0.04, y - r * 0.38);
  pen.quadraticCurveTo(x + r * 0.05, y - r * 0.92, x + r * 0.74, y - r * 1.02);
  pen.quadraticCurveTo(x + r * 0.62, y - r * 0.44, x + r * 0.1, y - r * 0.38);
  pen.closePath();
  pen.fill();
}

/** One letter as somebody paints it who has only looked at it. `way`: 1 = upside down, 2 = in the mirror, 3 = lying on its side. */
export function crooked(pen: Pen, letter: string, x: number, y: number, size: number, turn: number, way: number, font = ROUND): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn + (way === 1 ? Math.PI : way === 3 ? Math.PI / 2 : 0));
  if (way === 2) pen.scale(-1, 1);
  pen.font = `800 ${size}px ${font}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  // In the middle, whatever it wears on its head.
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = pen.measureText(letter);
  pen.fillText(letter, 0, (up - down) / 2);
  pen.restore();
}

/** A splash: a round heart with arms and drops that have flown away. */
export function splash(pen: Pen, x: number, y: number, r: number, rng: Random, arms = 11): void {
  pen.beginPath();
  const n = 72;
  const waves = Array.from({ length: arms }, () => [rng.range(0, TAU), rng.range(0.08, 0.2), rng.range(0.25, 1.05)] as const);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    let w = 0.62 + 0.05 * Math.sin(a * 3 + r) + 0.04 * Math.sin(a * 5 - r);
    for (const [at, wide, long] of waves) {
      const d = Math.abs(((a - at + Math.PI * 3) % TAU) - Math.PI);
      w += long * 0.42 * Math.exp(-((d / wide) ** 2));
    }
    pen.lineTo(x + Math.cos(a) * r * w, y + Math.sin(a) * r * w);
  }
  pen.closePath();
  pen.fill();
  for (const [at, , long] of waves) {
    const far = r * (0.78 + long * 0.62);
    const size = r * rng.range(0.03, 0.1);
    pen.beginPath();
    pen.ellipse(x + Math.cos(at) * far, y + Math.sin(at) * far, size * 1.5, size, at, 0, TAU);
    pen.fill();
  }
}

/** A postage stamp with its teeth, and what the post has done to it. */
function postage(pen: Pen, x: number, y: number, w: number, h: number, rng: Random): void {
  const teeth = Math.max(5, Math.round(w / 5));
  pen.fillStyle = '#fff6e2';
  pen.fillRect(x, y, w, h);
  pen.fillStyle = rng.pick(['#b8343c', '#2f6a8c', '#3c7a50', '#c07a2a', '#6a4488']);
  pen.fillRect(x + w * 0.11, y + h * 0.1, w * 0.78, h * 0.8);
  pen.fillStyle = '#fff2d0';
  rng.pick([bat, crown, pot, star])(pen, x + w / 2, y + h * 0.52, w * 0.28);
  pen.fillStyle = 'rgba(80, 50, 20, 0.45)';
  for (let i = 0; i <= teeth; i++) {
    for (const [a, b] of [[x + (i / teeth) * w, y], [x + (i / teeth) * w, y + h], [x, y + (i / teeth) * h], [x + w, y + (i / teeth) * h]] as const) {
      pen.beginPath();
      pen.arc(a, b, (w / teeth) * 0.28, 0, TAU);
      pen.fill();
    }
  }
}

function postmark(pen: Pen, x: number, y: number, r: number): void {
  pen.save();
  pen.globalAlpha = 0.62;
  pen.strokeStyle = '#1c1c34';
  pen.lineWidth = r * 0.08;
  for (const k of [1, 0.66]) {
    pen.beginPath();
    pen.arc(x, y, r * k, 0, TAU);
    pen.stroke();
  }
  for (let i = -2; i <= 2; i++) {
    pen.beginPath();
    for (let k = 0; k <= 20; k++) pen.lineTo(x + r * 1.05 + k * r * 0.15, y + i * r * 0.3 + Math.sin(k * 0.9) * r * 0.08);
    pen.stroke();
  }
  pen.restore();
}

/** Sealing wax, pressed flat by somebody who took his time. */
function wax(pen: Pen, x: number, y: number, r: number, rng: Random): void {
  const rim = (k: number): void => {
    pen.beginPath();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * TAU;
      const w = r * k * (1 + 0.09 * Math.sin(a * 3 + x) + 0.06 * Math.sin(a * 7 + y));
      pen.lineTo(x + Math.cos(a) * w, y + Math.sin(a) * w);
    }
    pen.closePath();
    pen.fill();
  };
  pen.fillStyle = '#7a1420';
  rim(1.06);
  pen.fillStyle = '#c8263a';
  rim(0.96);
  pen.fillStyle = '#8c1626';
  rim(0.72);
  pen.fillStyle = '#d83c4c';
  rim(0.66);
  pen.fillStyle = '#8c1626';
  rng.pick([bat, crown, star])(pen, x, y, r * 0.44);
}

// ---------------------------------------------------------------------------- pictures with relief

/** Two canvases that are drawn at the same time: what one sees, and how high it lies (grey: 0 to 255). */
class Collage {
  readonly pen: Pen;
  readonly relief: Pen;

  constructor(
    readonly wide: number,
    readonly tall: number,
    fill: string,
    low = '#606060',
  ) {
    this.pen = canvas(wide, tall, fill);
    this.relief = canvas(wide, tall, low);
  }

  /** Draws something around a point, also where it goes on at the opposite edge: the picture repeats. */
  lay(x: number, y: number, turn: number, reach: number, draw: (pen: Pen, relief: Pen) => void): void {
    const xs = [0, ...(x < reach ? [this.wide] : x > this.wide - reach ? [-this.wide] : [])];
    const ys = [0, ...(y < reach ? [this.tall] : y > this.tall - reach ? [-this.tall] : [])];
    for (const dx of xs) {
      for (const dy of ys) {
        for (const pen of [this.pen, this.relief]) {
          pen.save();
          pen.translate(x + dx, y + dy);
          pen.rotate(turn);
        }
        draw(this.pen, this.relief);
        this.pen.restore();
        this.relief.restore();
      }
    }
  }

  /** Both in one texture; `more` adds to the height of a point (0 to 1 across the picture). */
  texture(more: (u: number, v: number) => number): THREE.DataTexture {
    const { wide, tall } = this;
    const color = this.pen.getImageData(0, 0, wide, tall).data;
    const high = this.relief.getImageData(0, 0, wide, tall).data;
    const data = new Uint8Array(wide * tall * 4);
    for (let y = 0; y < tall; y++) {
      for (let x = 0; x < wide; x++) {
        const i = (y * wide + x) * 4;
        data[i] = color[i] as number;
        data[i + 1] = color[i + 1] as number;
        data[i + 2] = color[i + 2] as number;
        data[i + 3] = Math.min(255, Math.max(0, (high[i] as number) + 255 * more(x / wide, y / tall)));
      }
    }
    const texture = new THREE.DataTexture(data, wide, tall, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  }
}

/** Creases of crumpled paper, 0 to 1. Folded again and again along lines that meet themselves at the edges of the picture. */
function creases(seed: string, folds = 5, fine = 2): (u: number, v: number) => number {
  const rng = new Random(seed);
  const lines = Array.from({ length: folds }, (_, i) => {
    const most = fine + i;
    return [rng.int(-most, most) || 1, rng.int(-most, most) || -1, rng.next(), rng.range(0.35, 0.75)] as const;
  });
  return (u, v) => {
    let h = 0;
    for (const [a, b, c, k] of lines) {
      const t = h * k + a * u + b * v + c;
      h = Math.abs((t - Math.floor(t)) * 2 - 1);
    }
    return h;
  };
}

/** A letter somebody has written; its middle is the origin. */
function drawLetter(pen: Pen, w: number, h: number, rng: Random): void {
  pen.fillStyle = rng.pick(PAPERS);
  pen.fillRect(-w / 2, -h / 2, w, h);
  const kind = rng.next();
  if (kind < 0.62) {
    if (rng.chance(0.4)) {
      // From a school notebook.
      pen.strokeStyle = 'rgba(90, 130, 190, 0.4)';
      pen.lineWidth = 1.2;
      for (let y = -h / 2 + h * 0.1; y < h / 2; y += h * 0.062) {
        pen.beginPath();
        pen.moveTo(-w / 2, y);
        pen.lineTo(w / 2, y);
        pen.stroke();
      }
      pen.strokeStyle = 'rgba(200, 60, 60, 0.5)';
      pen.beginPath();
      pen.moveTo(-w * 0.36, -h / 2);
      pen.lineTo(-w * 0.36, h / 2);
      pen.stroke();
    }
    if (rng.chance(0.3)) return;
    pen.save();
    pen.globalAlpha = 0.42;
    pen.strokeStyle = rng.pick(INKS);
    pen.lineWidth = 2.4;
    const size = h * 0.036;
    for (let y = -h * 0.34; y < h * 0.36; y += h * 0.088) scrawl(pen, -w * 0.32, y, w * (rng.chance(0.2) ? rng.range(0.2, 0.5) : 0.66), size, rng);
    pen.restore();
  } else {
    // Torn out of a book.
    pen.fillStyle = 'rgba(60, 46, 40, 0.3)';
    const first = rng.chance(0.6);
    for (let y = -h * 0.36, i = 0; y < h * 0.38; y += h * 0.056, i++) {
      let x = -w * 0.36 + (first && i < 4 ? w * 0.2 : 0);
      while (x < w * 0.34) {
        const word = Math.min(rng.range(0.04, 0.15) * w, w * 0.36 - x);
        pen.fillRect(x, y, word, h * 0.016);
        x += word + w * 0.022;
      }
    }
    if (first) {
      pen.fillStyle = rng.pick(['#a8283a', '#2f5a8c']);
      crooked(pen, rng.pick(['A', 'B', 'K', 'M', 'N', 'O', 'S', 'V', 'Z']), -w * 0.27, -h * 0.31, h * 0.15, 0, 0, SERIF);
    }
  }
}

/** The back or the front of an envelope. */
function drawEnvelope(pen: Pen, w: number, h: number, rng: Random): void {
  const air = rng.chance(0.3);
  const base = rng.pick(['#e8d6a8', '#d4b27c', '#f2e6c8', '#c8d6e0', '#e6b8a8']);
  pen.fillStyle = base;
  pen.fillRect(-w / 2, -h / 2, w, h);
  if (air) {
    const n = 22;
    for (let i = 0; i < n; i++) {
      pen.fillStyle = i % 2 ? '#c03a40' : '#33568c';
      const a = -w / 2 + (i / n) * w;
      for (const y of [-h / 2, h / 2 - h * 0.05]) pen.fillRect(a, y, (w / n) * 0.55, h * 0.05);
    }
  }
  if (rng.chance(0.5)) {
    pen.strokeStyle = 'rgba(70, 44, 20, 0.42)';
    pen.lineWidth = 2.4;
    pen.beginPath();
    pen.moveTo(-w / 2, -h / 2);
    pen.lineTo(0, h * 0.12);
    pen.lineTo(w / 2, -h / 2);
    pen.moveTo(-w / 2, h / 2);
    pen.lineTo(-w * 0.1, h * 0.02);
    pen.moveTo(w / 2, h / 2);
    pen.lineTo(w * 0.1, h * 0.02);
    pen.stroke();
    wax(pen, 0, h * 0.1, h * 0.14, rng);
  } else {
    pen.strokeStyle = rng.pick(INKS);
    pen.lineWidth = 2.6;
    for (let i = 0; i < 3; i++) scrawl(pen, -w * 0.12, h * (0.06 + i * 0.13), w * (0.5 - i * 0.1), h * 0.06, rng);
    postage(pen, w * 0.28, -h * 0.4, w * 0.15, h * 0.28, rng);
    postmark(pen, w * 0.2, -h * 0.22, h * 0.13);
  }
}

let lettersKept: THREE.DataTexture | null = null;
/** Letters and envelopes that lie about, large ones and not many, on crumpled packing paper. 40 units wide. */
export function letters(): THREE.DataTexture {
  if (lettersKept) return lettersKept;
  const size = 1024;
  const rng = new Random('letters');
  const all = new Collage(size, size, '#a8906a', '#4a4a4a');
  const place = (x: number, y: number, i: number): void => {
    const envelope = i % 4 === 1;
    const w = envelope ? rng.range(300, 350) : rng.range(230, 290);
    const h = envelope ? w * 0.64 : w * rng.range(1.25, 1.4);
    const level = rng.int(80, 140);
    all.lay(x, y, rng.range(-0.6, 0.6) + (rng.chance(0.3) ? Math.PI / 2 : 0), Math.hypot(w, h) * 0.6, (pen, relief) => {
      const own = new Random(`letter${i}`);
      pen.fillStyle = 'rgba(40, 20, 24, 0.4)';
      pen.fillRect(-w / 2 - 6, -h / 2 - 4, w + 18, h + 18);
      if (envelope) drawEnvelope(pen, w, h, own);
      else drawLetter(pen, w, h, own);
      relief.fillStyle = `rgb(${level}, ${level}, ${level})`;
      relief.fillRect(-w / 2, -h / 2, w, h);
    });
  };
  for (let j = 0, i = 0; j < 4; j++) for (let k = 0; k < 4; k++, i++) if (i % 5 !== 3) place(((k + rng.range(0.15, 0.85) + (j % 2) * 0.4) / 4) * size, ((j + rng.range(0.2, 0.8)) / 4) * size, i);
  const large = creases('large', 4, 1);
  const small = creases('small', 3, 3);
  lettersKept = all.texture((u, v) => (large(u, v) - 0.5) * 0.5 + (small(u, v) - 0.5) * 0.12);
  return lettersKept;
}

let strataKept: THREE.DataTexture | null = null;
/** What one sees where somebody has dug through a mountain of old post: its layers, from the side. 32 units wide, 26 high. */
export function strata(): THREE.DataTexture {
  if (strataKept) return strataKept;
  const [wide, tall] = [1024, 1024];
  const rng = new Random('strata');
  const all = new Collage(wide, tall, '#a08a68');
  const { pen, relief } = all;
  const bend = (x: number): number => 9 * Math.sin((x / wide) * TAU + 0.7) + 5 * Math.sin((x / wide) * TAU * 3 + 1.9);
  let y = 0;
  let k = 0;
  while (y < tall) {
    const left = tall - y;
    let high = rng.chance(0.4) ? rng.range(70, 130) : rng.range(26, 56);
    if (left - high < 30) high = left;
    const tone = new THREE.Color(rng.pick(['#b09a74', '#a48c66', '#bca884', '#98805c', '#b8a078', '#a89a86', '#b08c70']));
    const level = rng.int(70, 170);
    const band = (from: number, to: number, fill: string, on: Pen): void => {
      on.fillStyle = fill;
      on.beginPath();
      for (let x = 0; x <= wide; x += 16) on.lineTo(x, from + bend(x));
      for (let x = wide; x >= 0; x -= 16) on.lineTo(x, to + bend(x));
      on.closePath();
      on.fill();
    };
    // The bands reach over the edge of the picture at both ends, because its lines are bent.
    for (const dy of [0, -tall, tall]) {
      band(y + dy, y + high + dy, `#${tone.getHexString()}`, pen);
      band(y + dy, y + high + dy, `rgb(${level}, ${level}, ${level})`, relief);
      // Under each layer it is dark.
      band(y + dy - 2, y + dy + 5, 'rgba(40, 22, 30, 0.5)', pen);
      band(y + dy - 2, y + dy + 5, 'rgba(0, 0, 0, 0.5)', relief);
      const own = new Random(`layer${k}`);
      for (let q = 14; q < high - 6; q += own.range(9, 20)) {
        const dark = own.chance(0.6);
        pen.strokeStyle = dark ? `rgba(84, 58, 48, ${own.range(0.1, 0.26)})` : `rgba(255, 246, 220, ${own.range(0.08, 0.2)})`;
        relief.strokeStyle = dark ? 'rgba(0, 0, 0, 0.3)' : 'rgba(255, 255, 255, 0.24)';
        pen.lineWidth = relief.lineWidth = own.range(1.4, 3);
        const from = own.chance(0.5) ? 0 : own.range(0, wide);
        const to = from === 0 ? wide : from + own.range(160, 520);
        for (const on of [pen, relief]) {
          on.beginPath();
          for (let x = from; x <= to; x += 16) on.lineTo(x, y + dy + q + bend(x));
          on.stroke();
        }
      }
    }
    y += high;
    k++;
  }
  const rough = creases('rough', 4, 2);
  strataKept = all.texture((u, v) => (rough(u, v) - 0.5) * 0.24);
  return strataKept;
}

let spillsKept: THREE.DataTexture | null = null;
/**
 * Where ink has been spilled. Every splash is a hill whose edge lies at one half, so that its border can be round and
 * wet. Red: splashes, green: what runs down from them (upwards in the picture is upwards on the wall).
 */
export function spills(): THREE.DataTexture {
  if (spillsKept) return spillsKept;
  const size = 512;
  const field = [new Float32Array(size * size), new Float32Array(size * size)] as const;
  const rng = new Random('spills');
  const drop = (into: Float32Array, x: number, y: number, r: number): void => {
    const reach = Math.ceil(r * 2.2);
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const [a, b] = [Math.round(x) + i, Math.round(y) + j];
        const d = Math.hypot(a - x, b - y) / r;
        const k = ((b % size) + size) % size * size + (((a % size) + size) % size);
        into[k] = (into[k] as number) + 0.72 * Math.exp(-(d ** 4) * 0.7) + 0.24 * Math.exp(-d * d);
      }
    }
  };
  for (let i = 0; i < 9; i++) {
    const [x, y, r] = [rng.range(0, size), rng.range(0, size), i < 3 ? rng.range(34, 46) : rng.range(14, 24)];
    drop(field[0], x, y, r);
    // Some lobes, and drops that have flown away in one direction.
    for (let k = rng.int(2, 4); k > 0; k--) { const a = rng.range(0, TAU); drop(field[0], x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, r * rng.range(0.4, 0.62)); }
    const way = rng.range(0, TAU);
    for (let k = rng.int(3, 6); k > 0; k--) { const [a, d] = [way + rng.range(-0.8, 0.8), r * rng.range(1.7, 3)]; drop(field[0], x + Math.cos(a) * d, y + Math.sin(a) * d, r * rng.range(0.1, 0.24)); }
  }
  for (let i = 0; i < 9; i++) {
    const [x, y, w, long] = [rng.range(0, size), rng.range(0, size), rng.range(4.5, 8), rng.range(50, 170)];
    drop(field[1], x, y, w * 2.6);
    for (let q = 0; q < long; q += w * 0.9) drop(field[1], x + 2 * Math.sin(q * 0.05), y - q, w * (1 - (0.35 * q) / long));
    drop(field[1], x + 2 * Math.sin(long * 0.05), y - long, w * 1.35);
  }
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.min(255, (field[0][i] as number) * 170);
    data[i * 4 + 1] = Math.min(255, (field[1][i] as number) * 170);
    data[i * 4 + 3] = 255;
  }
  spillsKept = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  spillsKept.wrapS = spillsKept.wrapT = THREE.RepeatWrapping;
  spillsKept.minFilter = THREE.LinearMipmapLinearFilter;
  spillsKept.magFilter = THREE.LinearFilter;
  spillsKept.generateMipmaps = true;
  spillsKept.anisotropy = 4;
  spillsKept.needsUpdate = true;
  return spillsKept;
}

// ------------------------------------------------------------------------------------ rubber stamps

/** What the stamps of the den print, in the order of the picture. */
export const MARKS = { bat: 0, crown: 1, pot: 2, a: 3, star: 4, k: 5, blot: 6, eye: 7 } as const;
export const MARK_COLUMNS = 4;
export const MARK_ROWS = 2;
const MARK = 256;

let marksKept: THREE.CanvasTexture | null = null;
/** The faces of the rubber stamps: white where there is ink, in circles with a rim. */
export function marks(): THREE.CanvasTexture {
  if (marksKept) return marksKept;
  const pen = canvas(MARK * MARK_COLUMNS, MARK * MARK_ROWS, '#000');
  const draw: readonly ((x: number, y: number, r: number) => void)[] = [
    (x, y, r) => bat(pen, x, y + r * 0.02, r * 0.74),
    (x, y, r) => crown(pen, x, y + r * 0.06, r * 0.56),
    (x, y, r) => pot(pen, x, y + r * 0.12, r * 0.64),
    // Upside down, of course.
    (x, y, r) => crooked(pen, 'A', x, y, r * 1.35, 0.16, 1),
    (x, y, r) => star(pen, x, y, r * 0.62),
    (x, y, r) => crooked(pen, 'K', x, y, r * 1.3, -0.12, 2),
    (x, y, r) => splash(pen, x, y, r * 0.56, new Random('mark'), 9),
    (x, y, r) => {
      pen.beginPath();
      pen.ellipse(x, y, r * 0.62, r * 0.36, 0, 0, TAU);
      pen.fill();
      pen.fillStyle = '#000';
      pen.beginPath();
      pen.arc(x, y, r * 0.22, 0, TAU);
      pen.fill();
      pen.fillStyle = '#fff';
    },
  ];
  draw.forEach((mark, i) => {
    const [x, y, r] = [((i % MARK_COLUMNS) + 0.5) * MARK, (Math.floor(i / MARK_COLUMNS) + 0.5) * MARK, MARK * 0.44];
    pen.strokeStyle = pen.fillStyle = '#fff';
    pen.lineWidth = r * 0.075;
    pen.beginPath();
    pen.arc(x, y, r * 0.95, 0, TAU);
    pen.stroke();
    pen.lineWidth = r * 0.03;
    pen.beginPath();
    pen.arc(x, y, r * 0.83, 0, TAU);
    pen.stroke();
    mark(x, y, r);
  });
  // The rubber is old: it does not print everywhere.
  const rng = new Random('worn');
  pen.fillStyle = 'rgba(0, 0, 0, 0.55)';
  for (let i = 0; i < 900; i++) pen.fillRect(rng.range(0, MARK * MARK_COLUMNS), rng.range(0, MARK * MARK_ROWS), rng.range(1, 4), rng.range(1, 4));
  marksKept = new THREE.CanvasTexture(pen.canvas);
  marksKept.anisotropy = 8;
  return marksKept;
}

// ----------------------------------------------------------------------------- letters that fly

/** The capital letters come first, because the great A at the end is made of all of them. */
export const GLYPHS = 'AÁBCČDĎEÉĚFGHIÍJKLMNŇOÓPRŘSŠTŤUÚŮVYÝZŽaábcčdeéěghiíjklmnoprřsštuůvyýzž';
export const GLYPH_COLUMNS = 12;
export const GLYPH_ROWS = 6;
const GLYPH = 96;

let glyphsKept: THREE.CanvasTexture | null = null;
/** All letters. Red: the letter, green: the light around it. */
export function glyphs(): THREE.CanvasTexture {
  if (glyphsKept) return glyphsKept;
  const pen = canvas(GLYPH * GLYPH_COLUMNS, GLYPH * GLYPH_ROWS, '#000');
  pen.globalCompositeOperation = 'lighter';
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.font = `800 ${GLYPH * 0.72}px ${ROUND}`;
  [...GLYPHS].forEach((glyph, i) => {
    const [x, y] = [((i % GLYPH_COLUMNS) + 0.5) * GLYPH, (Math.floor(i / GLYPH_COLUMNS) + 0.5) * GLYPH];
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = pen.measureText(glyph);
    const base = y + (up - down) / 2;
    pen.save();
    pen.beginPath();
    pen.rect(x - GLYPH / 2, y - GLYPH / 2, GLYPH, GLYPH);
    pen.clip();
    pen.fillStyle = '#f00';
    pen.fillText(glyph, x, base);
    // Only the shadow of a letter outside of the picture falls into it.
    pen.shadowColor = '#0f0';
    pen.shadowBlur = GLYPH * 0.16;
    pen.shadowOffsetX = pen.canvas.width * 2;
    pen.fillText(glyph, x - pen.canvas.width * 2, base);
    pen.restore();
  });
  glyphsKept = new THREE.CanvasTexture(pen.canvas);
  glyphsKept.anisotropy = 4;
  return glyphsKept;
}

export const GLSL_GLYPH = /* glsl */ `
uniform sampler2D tGlyphs;
/** Letter number n at p (-1 to 1): the letter itself, and the light around it. */
vec2 glyph(float n, vec2 p) {
  vec2 cell = vec2(mod(n, ${GLYPH_COLUMNS.toFixed(1)}), floor(n / ${GLYPH_COLUMNS.toFixed(1)}));
  return texture2D(tGlyphs, vec2(cell.x + 0.5 + p.x * 0.5, ${GLYPH_ROWS.toFixed(1)} - cell.y - 0.5 + p.y * 0.5) / vec2(${GLYPH_COLUMNS.toFixed(1)}, ${GLYPH_ROWS.toFixed(1)})).rg;
}`;

// ------------------------------------------------------------------------- pictures on the things

const pictures = new Map<string, THREE.Texture>();

interface Print {
  /** The material that is copied. */
  name?: string;
  /** The picture is so large, in units, and repeats. Without it the texture coordinates run from 0 to 1. */
  tile?: readonly [number, number];
  /** Its own light. */
  glow?: number;
  /** The texture coordinates count from the top, as those of the models do. */
  fromTop?: boolean;
  /** Where it is dark, it shines like fresh ink. */
  wet?: boolean;
  /** The picture has a height in its fourth channel; this strong. */
  relief?: number;
}

/** A surface with a picture on it: returns the name of the copy. */
export function printed(variant: string, paint: () => HTMLCanvasElement | THREE.Texture, { name = 'cloth', tile, glow = 0, fromTop = false, wet = false, relief = 0 }: Print = {}): string {
  const material = surface(name, variant);
  if (material.uniforms.uPrint) return variant;
  let picture = pictures.get(variant);
  if (!picture) {
    const made = paint();
    if (made instanceof THREE.Texture) picture = made;
    else {
      picture = new THREE.CanvasTexture(made);
      picture.colorSpace = THREE.SRGBColorSpace;
      picture.wrapS = picture.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      picture.anisotropy = 8;
      picture.flipY = !fromTop;
    }
    pictures.set(variant, picture);
  }
  material.uniforms.uPrint = { value: picture };
  material.uniforms.uPrintSize = { value: new THREE.Vector2(...(tile ? [1 / tile[0], 1 / tile[1]] : [1, 1])) };
  (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = glow;
  material.fragmentShader = material.fragmentShader
    .replace('void main() {', 'uniform sampler2D uPrint; uniform vec2 uPrintSize;\nvoid main() {')
    .replace(
      '#ifdef INSECT_EYE',
      `vec2 on = vT * uPrintSize;
  vec4 print = texture2D(uPrint, on);
  color *= print.rgb;
  ${wet ? 'float ink = smoothstep(0.14, 0.02, print.r); f.gloss = mix(f.gloss, 90.0, ink); f.shine = mix(f.shine, 1.4, ink); f.mirror = max(f.mirror, 0.5 * ink);' : ''}
  ${relief > 0 ? `vec2 e = vec2(1.0 / 1024.0);
  N = bump(N, vW, on, vec3(0.5 - vec2(texture2D(uPrint, on + vec2(e.x, 0.0)).a - texture2D(uPrint, on - vec2(e.x, 0.0)).a, texture2D(uPrint, on + vec2(0.0, e.y)).a - texture2D(uPrint, on - vec2(0.0, e.y)).a) * ${relief.toFixed(2)}, 1.0), 1.0);` : ''}
  #ifdef INSECT_EYE`,
    );
  material.needsUpdate = true;
  return variant;
}

/** Crumpled letters as the surface of a thing. */
export const post = (): string => printed('den-post', letters, { tile: [34, 34], relief: 2.2 });

/** How the words on the signs lie: which letters stand on their heads (1), look into the mirror (2) or have fallen over (3). */
const SIGNS: Readonly<Record<string, readonly number[]>> = {
  POŠTA: [0, 2, 0, 0, 1],
  RAZÍTKA: [2, 0, 0, 0, 1, 2, 0],
  LOŽNICE: [0, 0, 2, 1, 0, 2, 0],
  VOSK: [1, 0, 2, 0],
  POZOR: [0, 0, 2, 0, 2],
  SPÍŽ: [2, 0, 0, 1],
  INKOUST: [0, 2, 0, 0, 1, 0, 0],
  KAPITÁN: [2, 0, 1, 0, 0, 0, 2],
  KAŇKA: [0, 1, 0, 2, 0],
  TICHO: [0, 0, 2, 0, 0],
  MŇAM: [0, 2, 1, 0],
  ŠKOLA: [2, 0, 0, 1, 1],
};
export type Word = keyof typeof SIGNS;

/** A board with one word, as Captain Kaňka has copied it: every letter is right, only not the way it lies. */
export const sign = (word: Word, tone: 'wood' | 'blue' | 'red' = 'wood'): string =>
  printed(
    `sign-${word}-${tone}`,
    () => {
      const letters_ = [...word];
      const ways = SIGNS[word] as readonly number[];
      const [w, h] = [112 * letters_.length + 60, 200];
      const rng = new Random(word);
      const [ground, paint] = { wood: ['#c89a62', '#1c1a4a'], blue: ['#27457c', '#f6ead0'], red: ['#a42c34', '#f8e8c8'] }[tone] as [string, string];
      const pen = canvas(w, h, ground);
      if (tone === 'wood') {
        pen.strokeStyle = 'rgba(90, 50, 24, 0.4)';
        for (let i = 0; i < 40; i++) {
          const y = rng.range(0, h);
          pen.lineWidth = rng.range(1, 3);
          pen.beginPath();
          pen.moveTo(0, y);
          pen.bezierCurveTo(w * 0.3, y + rng.range(-9, 9), w * 0.6, y + rng.range(-9, 9), w, y + rng.range(-5, 5));
          pen.stroke();
        }
      } else {
        pen.strokeStyle = paint;
        pen.lineWidth = 7;
        pen.strokeRect(13, 13, w - 26, h - 26);
      }
      pen.fillStyle = paint;
      letters_.forEach((letter, i) => {
        const [x, y] = [30 + 112 * (i + 0.5), h / 2 + rng.range(-9, 9)];
        crooked(pen, letter, x, y, 148 + rng.range(-10, 14), rng.range(-0.16, 0.16), ways[i] ?? 0);
        // The brush was too full.
        if (rng.chance(0.45)) {
          const long = rng.range(20, 58);
          pen.fillRect(x + rng.range(-26, 26), y + 40, 6, long);
        }
      });
      splash(pen, w - 40, h - 34, 20, rng, 7);
      return pen.canvas;
    },
    { wet: true },
  );

const QUILTS = ['#c8465a', '#e8b04c', '#4f8a9c', '#efe0c0', '#7a5aa0', '#d8785a', '#5a9a78', '#e89aa8'] as const;

/** Patchwork: no two pieces are alike, and somebody has sewn all of them by hand. */
export const quilt = (): string =>
  printed(
    'quilt',
    () => {
      const size = 1024;
      const n = 6;
      const cell = size / n;
      const rng = new Random('quilt');
      const pen = canvas(size, size, '#efe0c0');
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const [x, y] = [i * cell, j * cell];
          const ground = rng.pick(QUILTS);
          const mark = rng.pick(QUILTS.filter((c) => c !== ground));
          pen.fillStyle = ground;
          pen.fillRect(x, y, cell, cell);
          pen.fillStyle = pen.strokeStyle = mark;
          const kind = rng.int(0, 5);
          pen.save();
          pen.beginPath();
          pen.rect(x, y, cell, cell);
          pen.clip();
          if (kind === 0) for (let k = 0; k < 9; k++) pen.fillRect(x + k * (cell / 4.5), y, cell / 9, cell);
          else if (kind === 1) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) {
            pen.beginPath();
            pen.arc(x + (a + 0.5 + (b % 2) * 0.5) * (cell / 5), y + (b + 0.5) * (cell / 5), cell * 0.05, 0, TAU);
            pen.fill();
          } else if (kind === 2) star(pen, x + cell / 2, y + cell / 2, cell * 0.36);
          else if (kind === 3) bat(pen, x + cell / 2, y + cell / 2, cell * 0.36);
          else if (kind === 4) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
            if ((a + b) % 2) pen.fillRect(x + a * (cell / 4), y + b * (cell / 4), cell / 4, cell / 4);
          } else {
            pen.lineWidth = cell * 0.05;
            for (const r of [0.38, 0.24, 0.1]) {
              pen.beginPath();
              pen.arc(x + cell / 2, y + cell / 2, cell * r, 0, TAU);
              pen.stroke();
            }
          }
          pen.restore();
          // The seams.
          pen.strokeStyle = 'rgba(60, 24, 40, 0.4)';
          pen.lineWidth = 5;
          pen.strokeRect(x, y, cell, cell);
          pen.strokeStyle = 'rgba(255, 248, 226, 0.9)';
          pen.lineWidth = 3;
          pen.setLineDash([11, 9]);
          pen.strokeRect(x + 9, y + 9, cell - 18, cell - 18);
          pen.setLineDash([]);
        }
      }
      return pen.canvas;
    },
    { tile: [36, 36] },
  );

/** Labels as they stick on jars and parcels: four of them side by side. Nobody can read what is written there. */
export const LABELS = 4;
export const labels = (): string =>
  printed(
    'labels',
    () => {
      const [w, h] = [256, 192];
      const rng = new Random('labels');
      const pen = canvas(w * LABELS, h, '#f2e4c0');
      for (let i = 0; i < LABELS; i++) {
        const x = i * w;
        pen.fillStyle = ['#f2e4c0', '#e8d2a0', '#f6ecd4', '#dce4e4'][i] as string;
        pen.fillRect(x, 0, w, h);
        pen.strokeStyle = ['#a8323c', '#2f4a7c', '#6a4a2c', '#a8323c'][i] as string;
        pen.lineWidth = 8;
        pen.strokeRect(x + 14, 14, w - 28, h - 28);
        pen.lineWidth = 2;
        pen.strokeRect(x + 24, 24, w - 48, h - 48);
        pen.fillStyle = pen.strokeStyle = INK;
        if (i === 0) crooked(pen, 'A', x + w / 2, h / 2, 120, -0.1, 1);
        else if (i === 1) {
          pen.lineWidth = 7;
          scrawl(pen, x + 44, h * 0.5, w - 88, 34, rng);
          scrawl(pen, x + 60, h * 0.74, w - 130, 22, rng);
        } else if (i === 2) splash(pen, x + w / 2, h / 2, 50, rng, 9);
        else {
          crooked(pen, 'K', x + w * 0.32, h / 2, 96, 0.1, 2);
          crooked(pen, 'Ř', x + w * 0.68, h / 2, 96, -0.1, 1);
        }
      }
      return pen.canvas;
    },
    { wet: true },
  );

/** The walls of the school that nobody knows about: the letter A, again and again. `stage` 0 to 2: he gets better. */
export const lessons = (stage: 0 | 1 | 2): string =>
  printed(
    `lessons${stage}`,
    () => {
      const size = 1024;
      const rng = new Random(`lessons${stage}`);
      const pen = canvas(size, size, '#d8c8a4');
      for (let y = 0; y < size; y += 64) {
        pen.strokeStyle = y % 128 ? 'rgba(90, 130, 190, 0.24)' : 'rgba(90, 130, 190, 0.45)';
        pen.lineWidth = 2.5;
        pen.beginPath();
        pen.moveTo(0, y);
        pen.lineTo(size, y);
        pen.stroke();
      }
      const [columns, rows] = [7, 6];
      const wild = [0.2, 0.13, 0.05][stage] as number;
      const care = [0, 0.4, 0.68][stage] as number;
      const ways = ([[0, 1, 1, 2, 3, 3], [0, 0, 0, 1, 2, 3], [0, 0, 0, 0, 0, 0, 2]] as const)[stage];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
          const [x, y] = [((i + 0.5 + (j % 2) * 0.4 + rng.range(-wild, wild)) / columns) * size, ((j + 0.5 + rng.range(-wild, wild)) / rows) * size];
          const way = rng.pick<number>(ways);
          const r = rng.range(46, 62);
          for (const dx of [0, size, -size]) for (const dy of [0, size, -size]) painted(pen, x + dx, y + dy, r, new Random(`a${stage}.${i}.${j}`), way, care);
        }
      }
      return pen.canvas;
    },
    { tile: [15, 15], glow: 0.05 },
  );

/** An A made with a thick brush by somebody who holds it in his fist. `care`: 0 = crooked, 1 = almost beautiful. */
export function painted(pen: Pen, x: number, y: number, r: number, rng: Random, way = 0, care = 0, tone = '#3448d8'): void {
  const wild = (1 - care) * 0.26;
  const off = (k = 1): number => rng.range(-wild, wild) * k;
  pen.save();
  pen.translate(x, y);
  pen.rotate(off(1.4) + (way === 1 ? Math.PI : way === 3 ? Math.PI / 2 : 0));
  if (way === 2) pen.scale(-1, 1);
  pen.strokeStyle = pen.fillStyle = tone;
  pen.lineCap = pen.lineJoin = 'round';
  const top: [number, number] = [off() * r, -r * (1 + off())];
  const left: [number, number] = [-r * (0.72 + off()), r * (0.95 + off())];
  const right: [number, number] = [r * (0.72 + off()), r * (0.95 + off())];
  const stroke = (a: readonly [number, number], b: readonly [number, number], thick: number): void => {
    pen.lineWidth = thick;
    pen.beginPath();
    pen.moveTo(...a);
    pen.quadraticCurveTo((a[0] + b[0]) / 2 + off(0.8) * r, (a[1] + b[1]) / 2 + off(0.8) * r, ...b);
    pen.stroke();
  };
  stroke(top, left, r * (0.24 + off(0.3)));
  stroke([top[0] + off(0.5) * r, top[1] + off(0.4) * r], right, r * (0.27 + off(0.3)));
  const high = 0.3 + off();
  stroke([-r * (0.42 + off(0.6)), r * high], [r * (0.44 + off(0.6)), r * (high + off(0.7))], r * 0.2);
  // It has run.
  if (care < 1 && rng.chance(0.5)) stroke([right[0], right[1]], [right[0] + off(0.2) * r, right[1] + r * rng.range(0.2, 0.7)], r * 0.09);
  if (care < 1 && rng.chance(0.3)) splash(pen, rng.range(-r, r), rng.range(-r, r), r * 0.16, rng, 6);
  pen.restore();
}
