import * as THREE from 'three';

import { Random } from '../../core/rng';
import { bat, crescent, leaf, type Line, moved, star, turned } from './paper-shapes';

/**
 * What is printed on the papers: dots, stripes, exercise books, music, folk flowers, bark drawn with a
 * pencil. Everything is drawn here, on small canvases that repeat without a seam. The colour of the paper
 * itself comes from the sheets, so that one drawing does for papers of every colour.
 */

export const PRINTS = ['plain', 'dots', 'stripes', 'slant', 'checks', 'squares', 'ruled', 'music', 'words', 'stars', 'folk', 'waves', 'hemp', 'grain', 'birch', 'board', 'scales', 'veins', 'hatch', 'moons', 'plan'] as const;
export type Print = (typeof PRINTS)[number];

const SIZE = 512;
/** Units covered by one repeat of a print. */
export const REPEAT = 8;
const TAU = Math.PI * 2;
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";

type Pen = CanvasRenderingContext2D;

export function sheet(wide: number, tall: number, fill: string): Pen {
  const c = document.createElement('canvas');
  c.width = wide;
  c.height = tall;
  const pen = c.getContext('2d', { willReadFrequently: true }) as Pen;
  pen.fillStyle = fill;
  pen.fillRect(0, 0, wide, tall);
  pen.lineCap = pen.lineJoin = 'round';
  return pen;
}

/** A line of the scissors as a path on a canvas, `k` pixels for a unit, upright. */
export function trace(pen: Pen, line: Line, x: number, y: number, k: number): void {
  pen.beginPath();
  line.forEach(([a, b], i) => (i === 0 ? pen.moveTo(x + a * k, y - b * k) : pen.lineTo(x + a * k, y - b * k)));
  pen.closePath();
}

/** Draws something at a place and, where it runs over an edge, on the other side as well. */
function around(x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  for (const dx of [0, SIZE, -SIZE]) for (const dy of [0, SIZE, -SIZE]) if (x + dx > -r && x + dx < SIZE + r && y + dy > -r && y + dy < SIZE + r) draw(x + dx, y + dy);
}

/** `ink` darkens or tints the paper (#808080 = nothing), `paint` lays opaque white on it. */
type Drawing = (ink: Pen, paint: Pen, rng: Random) => void;

const TALE = 'Byl jednou jeden papír a ten si přál být stromem, protože kdysi dávno jím byl. A tak se složil, jednou, dvakrát, potřetí, a potom už jen čekal, až kolem poletí někdo, kdo umí číst i potmě.';

const DRAW: Readonly<Record<Print, Drawing>> = {
  plain: () => undefined,
  dots: (_ink, paint) => {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) around((i + (j % 2) / 2) * 64 + 16, j * 64 + 32, 20, (x, y) => (paint.beginPath(), paint.arc(x, y, 13, 0, TAU), paint.fill()));
  },
  stripes: (_ink, paint) => {
    for (let i = 0; i < 8; i++) paint.fillRect(i * 64 + 8, 0, 22, SIZE);
  },
  slant: (ink, paint) => {
    paint.lineWidth = 11;
    for (let i = -8; i < 9; i++) {
      paint.beginPath();
      paint.moveTo(i * 64, SIZE + 16);
      paint.lineTo(i * 64 + SIZE + 32, -16);
      paint.stroke();
    }
    ink.fillStyle = '#808080';
  },
  checks: (ink, paint) => {
    paint.globalAlpha = 0.34;
    for (let i = 0; i < 8; i++) {
      paint.fillRect(i * 64, 0, 32, SIZE);
      paint.fillRect(0, i * 64, SIZE, 32);
    }
    ink.fillStyle = '#808080';
  },
  plan: (_ink, paint) => {
    for (let i = 0; i < 16; i++) {
      paint.globalAlpha = i % 4 ? 0.3 : 0.75;
      paint.fillRect(i * 32 + 15, 0, i % 4 ? 2 : 3, SIZE);
      paint.fillRect(0, i * 32 + 15, SIZE, i % 4 ? 2 : 3);
    }
  },
  squares: (ink) => {
    ink.strokeStyle = '#5876b0';
    ink.lineWidth = 2.6;
    for (let i = 0; i < 16; i++) {
      ink.beginPath();
      ink.moveTo(i * 32 + 16, 0);
      ink.lineTo(i * 32 + 16, SIZE);
      ink.moveTo(0, i * 32 + 16);
      ink.lineTo(SIZE, i * 32 + 16);
      ink.stroke();
    }
  },
  ruled: (ink) => {
    ink.strokeStyle = '#5a78b4';
    ink.lineWidth = 3;
    for (let i = 0; i < 10; i++) {
      ink.beginPath();
      ink.moveTo(0, i * 51.2 + 25);
      ink.lineTo(SIZE, i * 51.2 + 25);
      ink.stroke();
    }
    ink.fillStyle = '#b84a58';
    ink.fillRect(92, 0, 4, SIZE);
  },
  music: (ink, _paint, rng) => {
    ink.fillStyle = ink.strokeStyle = '#2c2838';
    for (let j = 0; j < 4; j++) {
      const y = j * 128 + 26;
      ink.lineWidth = 2;
      for (let k = 0; k < 5; k++) ink.fillRect(0, y + k * 13, SIZE, 2);
      let last: [number, number] | null = null;
      for (let x = 30; x < SIZE - 14; x += rng.range(34, 52)) {
        const at = y + rng.int(0, 8) * 6.5 + 1;
        ink.beginPath();
        ink.ellipse(x, at, 8.5, 6, -0.35, 0, TAU);
        ink.fill();
        ink.fillRect(x + 6.4, at - 40, 2.6, 40);
        if (last && rng.chance(0.45)) {
          ink.lineWidth = 6;
          ink.beginPath();
          ink.moveTo(last[0] + 7.6, last[1] - 39);
          ink.lineTo(x + 7.6, at - 39);
          ink.stroke();
          last = null;
        } else last = [x, at];
      }
    }
  },
  words: (ink, _paint, rng) => {
    ink.fillStyle = '#322c3c';
    ink.font = `27px ${SERIF}`;
    ink.textBaseline = 'middle';
    const list = TALE.split(' ');
    let k = 0;
    for (let j = 0; j < 14; j++) {
      const y = (j + 0.5) * (SIZE / 14);
      const end = j % 5 === 4 ? SIZE * rng.range(0.4, 0.7) : SIZE - 18;
      let x = j % 5 === 0 ? 46 : 16;
      while (true) {
        const word = list[k % list.length] as string;
        const wide = ink.measureText(word).width;
        if (x + wide > end) break;
        ink.fillText(word, x, y);
        x += wide + 9;
        k++;
      }
    }
  },
  stars: (_ink, paint, rng) => {
    for (let i = 0; i < 26; i++) {
      const r = rng.chance(0.3) ? rng.range(20, 30) : rng.range(8, 14);
      around(rng.range(0, SIZE), rng.range(0, SIZE), r, (x, y) => (trace(paint, star(r, r > 16 ? 8 : 5, 0.42, 0, 0, i), x, y, 1), paint.fill()));
    }
  },
  folk: (ink, paint, rng) => {
    ink.fillStyle = '#808080';
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        const [cx, cy] = [(i + (j % 2) / 2) * 128 + 32, j * 128 + 64];
        const kind = (i + j * 3) % 3;
        around(cx, cy, 64, (x, y) => {
          if (kind === 2) {
            for (const a of [-0.7, 0, 0.7]) {
              trace(paint, turned(leaf(46, 17), a), x, y + 20, 1);
              paint.fill();
            }
            return;
          }
          const n = kind ? 6 : 8;
          for (let k = 0; k < n; k++) {
            paint.beginPath();
            paint.ellipse(x + Math.cos((k / n) * TAU) * 21, y + Math.sin((k / n) * TAU) * 21, 14, 7, (k / n) * TAU, 0, TAU);
            paint.fill();
          }
          paint.beginPath();
          paint.arc(x, y, 6.5, 0, TAU);
          paint.fill();
        });
      }
    }
    for (let i = 0; i < 40; i++) around(rng.range(0, SIZE), rng.range(0, SIZE), 5, (x, y) => (paint.beginPath(), paint.arc(x, y, 3.4, 0, TAU), paint.fill()));
  },
  waves: (_ink, paint) => {
    paint.lineWidth = 4.4;
    for (let j = 9; j >= -1; j--) {
      for (let i = -1; i < 5; i++) {
        const [x, y] = [(i + (j & 1 ? 0.5 : 0)) * 128, SIZE - j * 64 + 64];
        paint.globalCompositeOperation = 'destination-out';
        paint.beginPath();
        paint.arc(x, y, 64, 0, TAU);
        paint.fill();
        paint.globalCompositeOperation = 'source-over';
        for (const r of [61, 45, 29, 13]) {
          paint.beginPath();
          paint.arc(x, y, r, Math.PI, TAU);
          paint.stroke();
        }
      }
    }
  },
  hemp: (_ink, paint) => {
    paint.lineWidth = 3.6;
    const [w, h] = [128, 128];
    const line = (a: number, b: number, c: number, d: number): void => {
      paint.beginPath();
      paint.moveTo(a, b);
      paint.lineTo(c, d);
      paint.stroke();
    };
    for (let j = -1; j < 5; j++) {
      for (let i = -1; i < 5; i++) {
        const [x, y] = [(i + (j & 1 ? 0.5 : 0)) * w, j * h];
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU + Math.PI / 6;
          const b = a + TAU / 12;
          const [px, py] = [x + Math.cos(a) * 74, y + Math.sin(a) * 85];
          line(x, y, px, py);
          line(x + Math.cos(b) * 40, y + Math.sin(b) * 44, px, py);
          line(x + Math.cos(b) * 40, y + Math.sin(b) * 44, x, y);
        }
      }
    }
  },
  grain: (ink, _paint, rng) => {
    for (let i = 0; i < 46; i++) {
      const x = rng.range(0, SIZE);
      const wide = rng.range(4, 18);
      ink.strokeStyle = rng.chance(0.6) ? 'rgba(52, 44, 62, 0.55)' : 'rgba(190, 186, 200, 0.5)';
      ink.lineWidth = rng.range(1.4, 3.6);
      for (const dx of [0, SIZE, -SIZE]) {
        ink.beginPath();
        for (let y = 0; y <= SIZE; y += 16) ink.lineTo(x + dx + Math.sin((y / SIZE) * TAU + i) * wide + Math.sin((y / SIZE) * TAU * 3 + i * 2) * wide * 0.2, y);
        ink.stroke();
      }
    }
    ink.strokeStyle = 'rgba(44, 36, 54, 0.7)';
    for (let i = 0; i < 3; i++) {
      const [x, y] = [rng.range(0, SIZE), rng.range(0, SIZE)];
      for (const r of [8, 17, 27]) around(x, y, 40, (a, b) => (ink.beginPath(), ink.ellipse(a, b, r * 0.55, r, 0.1, 0, TAU), ink.stroke()));
    }
  },
  birch: (ink, _paint, rng) => {
    for (let i = 0; i < 40; i++) {
      const r = rng.range(12, 62);
      ink.fillStyle = `rgba(34, 28, 44, ${rng.range(0.5, 0.95)})`;
      around(rng.range(0, SIZE), rng.range(0, SIZE), 70, (x, y) => (ink.beginPath(), ink.ellipse(x, y, r, rng.range(2.5, 6), 0, 0, TAU), ink.fill()));
    }
  },
  board: (ink, _paint, rng) => {
    for (let i = 0; i < 16; i++) {
      const fade = ink.createLinearGradient(i * 32, 0, i * 32 + 32, 0);
      fade.addColorStop(0, '#686868');
      fade.addColorStop(0.4, '#929292');
      fade.addColorStop(1, '#686868');
      ink.fillStyle = fade;
      ink.fillRect(i * 32, 0, 32, SIZE);
    }
    ink.fillStyle = 'rgba(60, 52, 60, 0.35)';
    for (let i = 0; i < 260; i++) ink.fillRect(rng.range(0, SIZE), rng.range(0, SIZE), rng.range(1, 3), rng.range(3, 12));
  },
  scales: (ink) => {
    for (let j = 9; j >= -1; j--) {
      for (let i = -1; i < 9; i++) {
        const [x, y] = [(i + (j & 1 ? 0.5 : 0)) * 64, SIZE - j * 64 + 26];
        const fade = ink.createRadialGradient(x, y - 14, 4, x, y, 46);
        fade.addColorStop(0, '#b0b0b0');
        fade.addColorStop(0.75, '#7c7c7c');
        fade.addColorStop(1, '#4a4a4a');
        ink.fillStyle = fade;
        ink.beginPath();
        ink.arc(x, y - 22, 36, 0, Math.PI);
        ink.fill();
      }
    }
  },
  veins: (ink, paint, rng) => {
    ink.fillStyle = '#808080';
    paint.globalAlpha = 0.5;
    paint.lineWidth = 2.6;
    for (let i = 0; i < 15; i++) {
      const a = rng.range(0, TAU);
      const long = rng.range(46, 84);
      around(rng.range(0, SIZE), rng.range(0, SIZE), 90, (x, y) => {
        trace(paint, turned(leaf(long, long * 0.42), a), x, y, 1);
        paint.stroke();
        const [c, s] = [-Math.sin(a), Math.cos(a)];
        paint.beginPath();
        paint.moveTo(x, y);
        paint.lineTo(x + c * long * 0.9, y - s * long * 0.9);
        paint.stroke();
      });
    }
  },
  hatch: (ink, _paint, rng) => {
    ink.strokeStyle = 'rgba(48, 42, 60, 0.5)';
    ink.lineWidth = 1.8;
    for (let i = 0; i < 64; i++) {
      const x = i * 16 - SIZE;
      const sway = rng.range(-3, 3);
      ink.beginPath();
      ink.moveTo(x, SIZE);
      ink.lineTo(x + SIZE + sway, 0);
      ink.stroke();
    }
  },
  moons: (_ink, paint, rng) => {
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        const kind = (i * 3 + j) % 3;
        const line = kind === 0 ? turned(crescent(26), rng.range(-0.5, 0.5)) : kind === 1 ? star(19, 5, 0.45) : bat(74);
        around((i + (j % 2) / 2) * 128 + 32, j * 128 + 64, 44, (x, y) => (trace(paint, moved(line, 0, 0), x, y, 1), paint.fill()));
      }
    }
  },
};

let made: THREE.DataArrayTexture | null = null;

/** All prints, one above the other: rgb = what the colour of the paper is multiplied with (0.5 = nothing), alpha = white paint. */
export function prints(): THREE.DataArrayTexture {
  if (made) return made;
  const data = new Uint8Array(SIZE * SIZE * 4 * PRINTS.length);
  PRINTS.forEach((name, layer) => {
    const ink = sheet(SIZE, SIZE, '#808080');
    const paint = sheet(SIZE, SIZE, 'rgba(0, 0, 0, 0)');
    paint.clearRect(0, 0, SIZE, SIZE);
    paint.fillStyle = paint.strokeStyle = '#fff';
    DRAW[name](ink, paint, new Random(`print ${name}`));
    const [a, b] = [ink, paint].map((pen) => pen.getImageData(0, 0, SIZE, SIZE).data) as [Uint8ClampedArray, Uint8ClampedArray];
    // The first row of a canvas is its upper edge, that of a texture its lower one.
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const from = ((SIZE - 1 - y) * SIZE + x) * 4;
        const to = (layer * SIZE * SIZE + y * SIZE + x) * 4;
        data[to] = a[from] as number;
        data[to + 1] = a[from + 1] as number;
        data[to + 2] = a[from + 2] as number;
        data[to + 3] = b[from + 3] as number;
      }
    }
  });
  made = new THREE.DataArrayTexture(data, SIZE, SIZE, PRINTS.length);
  made.format = THREE.RGBAFormat;
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.magFilter = THREE.LinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 8;
  made.needsUpdate = true;
  return made;
}
