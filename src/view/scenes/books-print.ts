import * as THREE from 'three';

import { Random } from '../../core/rng';
import { surface } from '../surface';

/**
 * What is painted and printed in the library: vaults and marble, carpets and covers, maps and globes, the page of the
 * Book of Nights and the letters over the shelves. Everything is drawn here, on canvases.
 */

const TAU = Math.PI * 2;
export const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";

export type Pen = CanvasRenderingContext2D;

export function canvas(wide: number, tall: number, fill = '#000'): Pen {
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
export function blossom(pen: Pen, x: number, y: number, r: number): void {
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

export function diamond(pen: Pen, x: number, y: number, r: number): void {
  pen.beginPath();
  pen.moveTo(x, y - r);
  pen.lineTo(x + r * 0.62, y);
  pen.lineTo(x, y + r);
  pen.lineTo(x - r * 0.62, y);
  pen.closePath();
  pen.fill();
}

/** Letters as large as they can be in the room there is. */
export function fitted(pen: Pen, text: string, wide: number, most: number, style = 'bold'): number {
  let size = most;
  pen.font = `${style} ${size}px ${SERIF}`;
  const w = pen.measureText(text).width;
  if (w > wide) size *= wide / w;
  pen.font = `${style} ${size}px ${SERIF}`;
  return size;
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
  /** Where nothing is painted there is nothing. */
  cut?: boolean;
}

/** A surface with a picture on it: returns the name of the copy. */
export function printed(variant: string, paint: () => HTMLCanvasElement, { tile, gilt, gold, glow = 0, name = 'cloth', fromTop = false, turn = 0, cut = false }: Print = {}): string {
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
    .replace('#ifdef INSECT_EYE', `vec4 sheet = texture2D(uPrint, vT * uPrintSize${turn ? ` - vec2(uTime * ${turn.toFixed(4)}, 0.0)` : ''});\n  vec3 ink = sheet.rgb;\n  ${cut ? 'if (sheet.a < 0.45) discard;\n  ink /= max(sheet.a, 0.45);\n  ' : ''}${ink}\n  ${shine}\n  #ifdef INSECT_EYE`);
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

/** A long carpet with medallions between two borders. It lies along the way and repeats after twice its width. */
export const carpet = (tone: string, wide: number): string =>
  printed(
    `carpet${tone}_${wide}`,
    () => {
      const [long, high] = [1024, 512];
      const shade = (k: number): string => `#${new THREE.Color(tone).multiplyScalar(k).getHexString()}`;
      const [gold, cream, deep, field] = ['#d8a040', '#f0dcaa', shade(0.3), shade(1)];
      const pen = canvas(long, high, field);
      const border = (from: number, to: number, fill: string): void => {
        pen.fillStyle = fill;
        for (const y of [from, high - to]) pen.fillRect(0, y, long, to - from);
      };
      for (const [from, to, fill] of [[0, 14, gold], [14, 24, deep], [24, 88, shade(0.5)], [88, 97, gold], [97, 106, deep]] as const) border(from, to, fill);
      for (let i = 0; i < 16; i++) {
        for (const y of [56, high - 56]) {
          pen.fillStyle = i % 2 ? gold : cream;
          if (i % 2) blossom(pen, i * 64 + 32, y, 25);
          else diamond(pen, i * 64 + 32, y, 21);
        }
      }
      const lozenge = (x: number, y: number, w: number, h: number, fill: string): void => {
        pen.fillStyle = fill;
        pen.beginPath();
        // Its edges go up in steps, as they do where it is woven.
        const steps = 5;
        for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
          for (let k = 0; k < steps; k++) {
            const i = a * b > 0 ? k : steps - 1 - k;
            const [u, v] = [1 - i / steps, (i + 1) / steps];
            const corner = [[u, i / steps], [u, v]] as const;
            for (const [p, q] of a * b > 0 ? corner : [...corner].reverse()) pen.lineTo(x + a * p * w, y + b * q * h);
          }
        }
        pen.closePath();
        pen.fill();
      };
      for (const x of [0, 512, 1024]) {
        for (const y of [106, high - 106]) {
          lozenge(x, y, 96, 62, gold);
          lozenge(x, y, 80, 48, deep);
          lozenge(x, y, 46, 26, cream);
        }
        pen.fillStyle = gold;
        blossom(pen, x, 256, 52);
      }
      for (const x of [256, 768]) {
        lozenge(x, 256, 204, 142, gold);
        lozenge(x, 256, 188, 128, deep);
        lozenge(x, 256, 158, 104, shade(0.62));
        pen.fillStyle = cream;
        if (x === 256) star(pen, x, 256, 74, 8, 0.4);
        else {
          bat(pen, x, 252, 98);
          moon(pen, x, 196, 15);
        }
      }
      // Wool: rows of knots, and paler where most people walk.
      pen.fillStyle = 'rgba(10, 4, 16, 0.16)';
      for (let y = 0; y < high; y += 4) pen.fillRect(0, y, long, 1.6);
      const worn = pen.createLinearGradient(0, 150, 0, high - 150);
      for (const [at, k] of [[0, 0], [0.5, 0.13], [1, 0]] as const) worn.addColorStop(at, `rgba(255, 236, 200, ${k})`);
      pen.fillStyle = worn;
      pen.fillRect(0, 150, long, high - 300);
      return pen.canvas;
    },
    { tile: [wide * 2, wide] },
  );

/** The sign on the last shelf of the secret corridor. */
export const waitingSign = (): string =>
  printed('waiting', () => {
    const [wide, tall] = [768, 384];
    const pen = canvas(wide, tall, '#fff4d8');
    pen.strokeStyle = pen.fillStyle = '#9a6a2c';
    for (const [inset, thick] of [[16, 9], [32, 3]] as const) {
      pen.lineWidth = thick;
      pen.strokeRect(inset, inset, wide - inset * 2, tall - inset * 2);
    }
    for (const x of [70, wide - 70]) star(pen, x, tall / 2, 22, 5, 0.45);
    pen.fillStyle = '#3a2440';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    fitted(pen, 'Tady bude stát', wide - 260, 74, 'italic bold');
    pen.fillText('Tady bude stát', wide / 2, tall * 0.35);
    fitted(pen, 'TVOJE KNIHA', wide - 220, 104);
    pen.fillText('TVOJE KNIHA', wide / 2, tall * 0.65);
    return pen.canvas;
  }, { glow: 0.35 });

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

// ------------------------------------------------------------------- the constellations

type Spot = readonly [x: number, y: number];
interface Figure {
  name: string;
  /** One stroke around the animal, from -1 to 1. For those that are the same on both sides only the right half is noted. */
  outline: readonly Spot[];
  mirrored?: boolean;
  eyes: readonly (readonly [x: number, y: number, r: number])[];
  /** Lines inside: wings, feathers, a mouth. Mirrored like the outline. */
  lines?: readonly (readonly Spot[])[];
  /** Lines between the stars: numbers of corners of the outline. */
  sticks: readonly number[];
}

const FIGURES: readonly Figure[] = [
  { name: 'Netopýr', mirrored: true, outline: [[0, 0.2], [0.07, 0.24], [0.13, 0.5], [0.2, 0.2], [0.4, 0.34], [0.72, 0.56], [1, 0.3], [0.93, 0.08], [0.94, -0.22], [0.7, -0.06], [0.52, -0.3], [0.33, -0.12], [0.16, -0.36], [0, -0.5]], eyes: [[0.07, 0.1, 0.042]], lines: [[[0.2, 0.12], [0.5, 0.36], [0.72, 0.52], [0.93, -0.18]], [[0.72, 0.52], [0.7, -0.04]], [[0.72, 0.52], [0.52, -0.26]], [[0.5, 0.36], [0.33, -0.1]], [[0.02, -0.02], [0.05, -0.05], [0.1, -0.02]]], sticks: [2, 5, 8, 10, 13] },
  { name: 'Ježek', outline: [[0.98, -0.16], [0.82, 0.0], [0.62, 0.12], [0.6, 0.4], [0.42, 0.28], [0.32, 0.56], [0.16, 0.38], [0.02, 0.64], [-0.14, 0.4], [-0.32, 0.58], [-0.42, 0.34], [-0.64, 0.44], [-0.64, 0.18], [-0.88, 0.18], [-0.82, -0.06], [-0.98, -0.2], [-0.78, -0.32], [-0.5, -0.36], [-0.48, -0.5], [-0.32, -0.52], [-0.26, -0.38], [0.3, -0.38], [0.34, -0.52], [0.5, -0.52], [0.54, -0.36], [0.82, -0.3]], eyes: [[0.7, -0.05, 0.05]], lines: [[[0.52, 0.14], [0.43, -0.12], [0.5, -0.34]], [[0.3, 0.3], [0.2, 0.02]], [[0.05, 0.36], [0, 0.06]], [[-0.22, 0.32], [-0.22, 0.02]], [[-0.46, 0.22], [-0.42, -0.04]], [[-0.62, 0.02], [-0.56, -0.16]], [[0.12, -0.02], [0.08, -0.22]], [[-0.12, -0.04], [-0.12, -0.24]], [[-0.32, -0.08], [-0.3, -0.26]], [[0.94, -0.14], [0.99, -0.17]]], sticks: [0, 5, 7, 11, 15, 19] },
  { name: 'Sova', mirrored: true, outline: [[0, 0.52], [0.2, 0.54], [0.38, 0.78], [0.42, 0.44], [0.4, 0.2], [0.54, 0], [0.56, -0.34], [0.38, -0.62], [0.16, -0.72], [0, -0.68]], eyes: [[0.17, 0.32, 0.13], [0.17, 0.32, 0.055]], lines: [[[0, 0.26], [0.07, 0.18], [0, 0.04]], [[0.4, 0.16], [0.32, -0.2], [0.4, -0.58]], [[0, -0.1], [0.1, -0.18], [0.22, -0.08]], [[0, -0.28], [0.1, -0.36], [0.24, -0.26]], [[0, -0.46], [0.1, -0.54], [0.24, -0.44]]], sticks: [2, 5, 7, 9] },
  { name: 'Kapr', outline: [[0.96, 0.02], [0.7, 0.24], [0.28, 0.36], [0.12, 0.62], [-0.2, 0.38], [-0.52, 0.14], [-0.92, 0.48], [-0.78, 0], [-0.94, -0.44], [-0.52, -0.14], [-0.14, -0.3], [-0.04, -0.52], [0.2, -0.32], [0.68, -0.22]], eyes: [[0.7, 0.08, 0.05]], lines: [[[0.5, 0.26], [0.42, 0], [0.5, -0.22]], [[0.24, 0.24], [0.14, 0.12], [0.24, 0], [0.14, -0.12], [0.22, -0.24]], [[0.02, 0.26], [-0.08, 0.13], [0.02, 0], [-0.08, -0.13], [0, -0.24]], [[-0.2, 0.22], [-0.28, 0.1], [-0.2, 0], [-0.28, -0.1], [-0.2, -0.2]], [[-0.62, 0.12], [-0.86, 0.32]], [[-0.62, -0.12], [-0.86, -0.3]], [[0.92, -0.02], [0.8, -0.08]]], sticks: [0, 3, 6, 8, 11] },
  { name: 'Liška', outline: [[1, -0.02], [0.78, 0.14], [0.74, 0.42], [0.6, 0.22], [0.48, 0.42], [0.42, 0.14], [0, 0.12], [-0.34, 0.12], [-0.56, 0.4], [-0.98, 0.5], [-0.96, 0.14], [-0.66, -0.04], [-0.48, -0.08], [-0.62, -0.48], [-0.46, -0.52], [-0.28, -0.14], [0.2, -0.14], [0.38, -0.52], [0.52, -0.48], [0.44, -0.06], [0.72, -0.12]], eyes: [[0.7, 0.05, 0.035]], lines: [[[-0.72, 0.38], [-0.76, 0.14]], [[0.5, 0.04], [0.42, -0.08]], [[0.9, -0.06], [0.76, -0.06]], [[-0.1, 0.06], [-0.18, -0.06]], [[0.14, 0.06], [0.06, -0.08]]], sticks: [0, 2, 6, 9, 11, 14] },
  { name: 'Můra', mirrored: true, outline: [[0, 0.24], [0.12, 0.34], [0.36, 0.66], [0.84, 0.72], [0.98, 0.4], [0.56, 0.02], [0.74, -0.34], [0.4, -0.62], [0.12, -0.22], [0, -0.48]], eyes: [[0.7, 0.44, 0.1], [0.7, 0.44, 0.04], [0.48, -0.32, 0.07]], lines: [[[0.04, 0.3], [0.12, 0.6], [0.3, 0.84]], [[0.1, 0.16], [0.5, 0.5]], [[0.1, 0.06], [0.7, 0.24]], [[0.1, -0.1], [0.5, -0.12]], [[0, 0.06], [0.08, 0.04]], [[0, -0.1], [0.07, -0.12]]], sticks: [3, 5, 7, 9] },
  { name: 'Kočka', outline: [[-0.44, 0.74], [-0.28, 0.54], [-0.1, 0.54], [0.06, 0.74], [0.1, 0.38], [0.04, 0.16], [0.28, 0], [0.36, -0.32], [0.62, -0.44], [0.72, -0.16], [0.58, 0.06], [0.72, 0.24], [0.94, -0.08], [0.86, -0.46], [0.5, -0.64], [-0.4, -0.64], [-0.34, -0.3], [-0.38, 0.1], [-0.5, 0.38]], eyes: [[-0.29, 0.36, 0.05], [-0.09, 0.36, 0.05]], lines: [[[-0.24, 0.26], [-0.19, 0.21], [-0.14, 0.26]], [[-0.4, 0.24], [-0.62, 0.3]], [[-0.4, 0.2], [-0.62, 0.18]], [[0.02, 0.24], [0.24, 0.3]], [[0.02, 0.2], [0.24, 0.18]], [[-0.14, -0.3], [-0.12, -0.6]], [[0.12, -0.2], [0.24, -0.6]], [[0.1, 0.0], [0.02, -0.12]]], sticks: [0, 3, 6, 9, 12, 14, 17] },
  { name: 'Zajíc', outline: [[0.66, 0.14], [0.44, 0.3], [0.5, 0.78], [0.34, 0.76], [0.26, 0.36], [0.12, 0.74], [-0.04, 0.66], [0.1, 0.26], [0.02, 0.06], [-0.4, 0.08], [-0.7, -0.1], [-0.92, -0.02], [-0.92, -0.24], [-0.76, -0.34], [-0.66, -0.58], [-0.2, -0.58], [-0.3, -0.42], [0.12, -0.36], [0.2, -0.58], [0.4, -0.58], [0.36, -0.2], [0.48, 0]], eyes: [[0.38, 0.16, 0.045]], lines: [[[-0.4, 0.04], [-0.24, -0.2], [-0.42, -0.44]], [[0.6, 0.1], [0.56, 0.06]], [[0.42, 0.42], [0.42, 0.68]], [[0.08, 0.42], [0.06, 0.62]], [[0.02, -0.06], [0.08, -0.2]]], sticks: [0, 2, 9, 11, 14, 19] },
];
/** Size of one painting, and of the animal in it. */
const SKETCH = { wide: 768, tall: 512, middle: 0.44, size: 268, flat: 0.86 };

/** Where the stars of every painting are, across it from the left and up from below, from 0 to 1. */
export const constellationStars = (): (readonly [number, number])[][] =>
  FIGURES.map(({ outline, mirrored, sticks }) =>
    (mirrored ? [1, -1] : [1]).flatMap((side) =>
      sticks.map((i): readonly [number, number] => {
        const [x, y] = outline[i] as Spot;
        return [0.5 + (side * x * SKETCH.size) / SKETCH.wide, 1 - SKETCH.middle + (y * SKETCH.size * SKETCH.flat) / SKETCH.tall];
      }),
    ),
  );

/** A soft line through points; where it turns sharply it keeps its corner. */
function stroke(pen: Pen, points: readonly Spot[], closed: boolean): void {
  const n = points.length;
  const at = (i: number): Spot => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))] as Spot;
  const tangent = (i: number): Spot => {
    const [p, q, r] = [at(i - 1), at(i), at(i + 1)];
    const [ax, ay, bx, by] = [q[0] - p[0], q[1] - p[1], r[0] - q[0], r[1] - q[1]];
    const straight = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
    const k = THREE.MathUtils.smoothstep(straight, -0.25, 0.35) / 6;
    return [(r[0] - p[0]) * k, (r[1] - p[1]) * k];
  };
  pen.beginPath();
  pen.moveTo(...at(0));
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p, q, a, b] = [at(i), at(i + 1), tangent(i), tangent(i + 1)];
    pen.bezierCurveTo(p[0] + a[0], p[1] + a[1], q[0] - b[0], q[1] - b[1], q[0], q[1]);
  }
  if (closed) pen.closePath();
}

/** Eight animals of the night as an old master would have painted them on a vault, each with its name on a ribbon. Two in a row, four rows. */
export const constellations = (): string =>
  printed(
    'constellations',
    () => {
      const { wide: w, tall: h, middle, size, flat } = SKETCH;
      const c = document.createElement('canvas');
      c.width = w * 2;
      c.height = h * 4;
      const pen = c.getContext('2d') as Pen;
      pen.lineCap = pen.lineJoin = 'round';
      const rng = new Random('constellations');
      FIGURES.forEach((figure, k) => {
        const [ox, oy] = [(k % 2) * w + w / 2, Math.floor(k / 2) * h + h * middle];
        const put = ([x, y]: Spot, side = 1): Spot => [ox + x * size * side, oy - y * size * flat];
        const right = figure.outline.map((q) => put(q));
        const line = figure.mirrored ? [...right, ...figure.outline.slice(1, -1).reverse().map((q) => put(q, -1))] : right;
        const sides = figure.mirrored ? [1, -1] : [1];
        // The body: moonlight from the left, a warm glimmer from below.
        pen.save();
        stroke(pen, line, true);
        pen.clip();
        const body = pen.createLinearGradient(ox - size, oy - size * 0.7, ox + size, oy + size * 0.7);
        body.addColorStop(0, '#a9c6ff');
        body.addColorStop(0.45, '#6f8ee0');
        body.addColorStop(1, '#6a5cc0');
        pen.fillStyle = body;
        pen.fillRect(ox - w / 2, oy - h / 2, w, h);
        // Brush strokes, as fur or scales.
        for (let i = 0; i < 620; i++) {
          const [x, y] = [ox + rng.range(-size, size), oy + rng.range(-size * 0.75, size * 0.75)];
          const long = rng.range(10, 30);
          const a = 0.5 + rng.range(-0.3, 0.3) + (x - ox) * 0.0016;
          pen.strokeStyle = rng.pick(['rgba(222, 234, 255, 0.34)', 'rgba(62, 74, 168, 0.3)', 'rgba(150, 178, 255, 0.4)', 'rgba(255, 214, 160, 0.16)']);
          pen.lineWidth = rng.range(2, 6);
          pen.beginPath();
          pen.moveTo(x, y);
          pen.quadraticCurveTo(x + Math.cos(a) * long * 0.5 + 3, y + Math.sin(a) * long * 0.5 - 3, x + Math.cos(a) * long, y + Math.sin(a) * long);
          pen.stroke();
        }
        // Darker towards the edge, so that it looks round.
        pen.strokeStyle = 'rgba(40, 44, 130, 0.34)';
        pen.lineWidth = 34;
        stroke(pen, line, true);
        pen.stroke();
        pen.restore();
        pen.strokeStyle = '#f2ba4c';
        pen.lineWidth = 5;
        for (const side of sides) for (const inner of figure.lines ?? []) {
          stroke(pen, inner.map((q) => put(q, side)), false);
          pen.stroke();
        }
        for (const side of sides) for (const [x, y, r] of figure.eyes) {
          const [u, v] = put([x, y], side);
          pen.fillStyle = r > 0.08 ? '#ffe9b4' : '#fff6da';
          pen.beginPath();
          pen.arc(u, v, r * size, 0, TAU);
          pen.fill();
          pen.lineWidth = 5;
          pen.stroke();
          pen.fillStyle = '#27204e';
          pen.beginPath();
          pen.arc(u, v, r * size * 0.5, 0, TAU);
          if (r < 0.08) pen.fill();
        }
        pen.lineWidth = 9;
        stroke(pen, line, true);
        pen.stroke();
        pen.strokeStyle = '#fff0c0';
        pen.lineWidth = 2.5;
        stroke(pen, line, true);
        pen.stroke();
        // The stars and the lines between them.
        const marks = figure.sticks.map((i) => put(figure.outline[i] as Spot));
        const all = figure.mirrored ? [...marks, ...figure.sticks.slice().reverse().map((i) => put(figure.outline[i] as Spot, -1))] : marks;
        pen.strokeStyle = '#ffe6a4';
        pen.lineWidth = 3.5;
        pen.setLineDash([4, 13]);
        pen.beginPath();
        for (const [x, y] of all) pen.lineTo(x, y);
        pen.closePath();
        pen.stroke();
        pen.setLineDash([]);
        for (const [i, [x, y]] of all.entries()) {
          pen.fillStyle = '#ffc95c';
          star(pen, x, y, i % 2 ? 23 : 31, 8, 0.36);
          pen.fillStyle = '#fffbe6';
          star(pen, x, y, i % 2 ? 11 : 15, 8, 0.45);
        }
        // The ribbon.
        const [ry, half] = [Math.floor(k / 2) * h + h - 58, 168];
        for (const side of [-1, 1]) {
          pen.fillStyle = '#c79a58';
          pen.beginPath();
          for (const [a, b] of [[half - 34, 2], [half + 62, 14], [half + 34, 36], [half + 62, 62], [half - 34, 48]] as const) pen.lineTo(ox + side * a, ry - 24 + b);
          pen.fill();
        }
        pen.fillStyle = '#f0dcaa';
        pen.fillRect(ox - half, ry - 34, half * 2, 60);
        pen.strokeStyle = '#a8702c';
        pen.lineWidth = 4;
        pen.strokeRect(ox - half, ry - 34, half * 2, 60);
        label(pen, figure.name, ox, ry - 2, 46, '#5a2420');
      });
      return c;
    },
    { gilt: true, glow: 0.3, cut: true },
  );

/** The Czech alphabet; CH is a letter of its own. */
export const ALPHABET = ['A', 'Á', 'B', 'C', 'Č', 'D', 'Ď', 'E', 'É', 'Ě', 'F', 'G', 'H', 'CH', 'I', 'Í', 'J', 'K', 'L', 'M', 'N', 'Ň', 'O', 'Ó', 'P', 'Q', 'R', 'Ř', 'S', 'Š', 'T', 'Ť', 'U', 'Ú', 'Ů', 'V', 'W', 'X', 'Y', 'Ý', 'Z', 'Ž'] as const;

let washed: THREE.CanvasTexture | null = null;
/** Letters that the ink has washed out of the books, white on black. The picture repeats in both directions and is twice as long as it is wide. */
export function washedLetters(): THREE.CanvasTexture {
  if (washed) return washed;
  const [wide, tall] = [512, 1024];
  const rng = new Random('washed');
  const pen = canvas(wide, tall);
  pen.fillStyle = '#fff';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  for (let i = 0; i < 18; i++) {
    const [x, y, turn] = [((i % 3) + rng.range(0.4, 0.6)) * (wide / 3), (Math.floor(i / 3) + rng.range(0.3, 0.7)) * (tall / 6), rng.range(-0.8, 0.8)];
    pen.font = `bold ${rng.range(104, 150)}px ${SERIF}`;
    const letter = rng.pick(ALPHABET);
    for (const up of [-tall, 0, tall]) {
      pen.save();
      pen.translate(x, y + up);
      pen.rotate(turn);
      pen.fillText(letter, 0, 0);
      pen.restore();
    }
  }
  washed = new THREE.CanvasTexture(pen.canvas);
  washed.wrapS = washed.wrapT = THREE.RepeatWrapping;
  washed.anisotropy = 8;
  return washed;
}

/** Enamel signs with one letter each, seven in a row. */
export const enamel = (): string =>
  printed(
    'enamel',
    () => {
      const cell = 144;
      const pen = canvas(cell * 7, cell * 6, '#f4ead2');
      ALPHABET.forEach((letter, i) => {
        const [x, y] = [(i % 7) * cell, Math.floor(i / 7) * cell];
        pen.fillStyle = '#f6eeda';
        pen.fillRect(x, y, cell, cell);
        pen.strokeStyle = '#23407c';
        pen.lineWidth = 9;
        pen.strokeRect(x + 12, y + 12, cell - 24, cell - 24);
        pen.lineWidth = 2.5;
        pen.strokeRect(x + 23, y + 23, cell - 46, cell - 46);
        pen.fillStyle = '#1c3468';
        pen.textAlign = 'center';
        pen.textBaseline = 'alphabetic';
        fitted(pen, letter, cell - 58, 88);
        pen.fillText(letter, x + cell / 2, y + cell - 38);
      });
      return pen.canvas;
    },
    { name: 'skin' },
  );
