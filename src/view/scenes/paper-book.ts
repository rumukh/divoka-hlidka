import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Point, tones } from '../mesher';
import { surface } from '../surface';
import { boat } from './paper-fair';
import { Cutter, fold, GLSL_SEEN, type Model, paper, piece, pictured } from './paper-kit';
import type { Land } from './paper-land';
import { sheet, trace } from './paper-print';
import { hungCloud, hungStars } from './paper-props';
import { bat, circle, crescent, cut, leaf, type Line, moved, puff, SOLDIER, spruce, star } from './paper-shapes';
import { DEEP } from './paper-things';
import { Leaf } from './paper-turn';

/**
 * The beginning: a sea of ink, a beach of torn paper, and on it a closed book as large as a hill. Its clasp springs
 * open, the cover swings up and falls over to the other side, and then one leaf after another unfolds up to the
 * horizon. Everything follows the place of the hero, so it is right wherever a flight goes on.
 */

/** Half the width of the book, and how long its cover is. */
const HALF = 186;
const LONG = 178;
/** Thickness of the cover, height of the block of pages below it. */
const BOARD = 4.6;
const BLOCK = 33;
const SERIF = "Georgia, 'Noto Serif', 'Times New Roman', serif";
const TAU = Math.PI * 2;

/** The leaves that unfold behind the cover are the backs of printed sheets. */
const BACK = { tone: '#e8d8dc', side: '#c8b4cc', print: 'stars', ink: 0.3, size: 3 } as const;

const { smoothstep, smootherstep, lerp, clamp, degToRad } = THREE.MathUtils;

function texture(pen: CanvasRenderingContext2D): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(pen.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

// --------------------------------------------------------------------------- what is printed

/** The cover from outside: red linen, golden lines, and a title in letters that are long enough to be read from the front. */
function linen(): THREE.CanvasTexture {
  const [w, h] = [2048, 980];
  const pen = sheet(w, h, '#8c2036');
  const rng = new Random('linen');
  for (let i = 0; i < 5200; i++) {
    pen.fillStyle = rng.chance(0.5) ? 'rgba(255,190,170,0.05)' : 'rgba(20,0,20,0.07)';
    if (i % 2) pen.fillRect(rng.range(0, w), 0, 1.6, h);
    else pen.fillRect(0, rng.range(0, h), w, 1.6);
  }
  const gold = pen.createLinearGradient(0, 0, w, h);
  for (const [at, tone] of [[0, '#ffe9a0'], [0.3, '#e0a83c'], [0.55, '#fff0b8'], [0.8, '#d89a34'], [1, '#ffe08a']] as const) gold.addColorStop(at, tone);
  pen.strokeStyle = pen.fillStyle = gold;
  pen.lineWidth = 13;
  pen.strokeRect(70, 70, w - 140, h - 140);
  pen.lineWidth = 5;
  pen.strokeRect(100, 100, w - 200, h - 200);
  // A tree in the middle of each side, birds of the night around it.
  const draw = (line: Line, x: number, y: number, k: number): void => (trace(pen, line, x, y, k), pen.fill());
  for (const x of [250, w - 250]) {
    draw(spruce(9, 30, 5, 0.1, rng), x, h - 190, 19);
    for (const [dx, dy, s] of [[-86, 300, 9], [92, 420, 7]] as const) draw(bat(9), x + dx, dy, s);
  }
  draw(crescent(3.2), w / 2, 200, 20);
  for (const dx of [-190, -110, 110, 190]) draw(star(1.1), w / 2 + dx, 200 + Math.abs(dx) * 0.1, 18);
  pen.textAlign = 'center';
  const long = (text: string, y: number, size: number, stretch: number, wide: number): void => {
    pen.save();
    pen.font = `bold ${size}px ${SERIF}`;
    pen.translate(w / 2, y);
    pen.scale(Math.min(1, wide / pen.measureText(text).width), stretch);
    pen.fillText(text, 0, 0);
    pen.restore();
  };
  long('PAPÍROVÝ LES', 690, 170, 2.6, 1240);
  long('kniha, která se otevírá sama', 850, 62, 1.7, 1100);
  return texture(pen);
}

/** The endpaper: moons, bats and trees in rows, and in the middle the label that says whose book this is. */
function endpaper(): THREE.CanvasTexture {
  const [w, h] = [2048, 980];
  const pen = sheet(w, h, '#1f5a68');
  const rng = new Random('endpaper');
  const motifs: readonly Line[] = [moved(spruce(5, 8, 4, 0.12), 0, -4), bat(7), crescent(2.6), star(2.2), moved(puff(5, 4.6, 7, rng, 0), 0, 0), moved(leaf(6, 3), 0, -3)];
  const colors = ['#f2dfae', '#e8a45c', '#8ed0b8', '#f0b8b0'];
  let k = 0;
  for (let j = 0; j < 10; j++) {
    for (let i = 0; i < 18; i++, k++) {
      pen.fillStyle = colors[(i * 2 + j) % colors.length] as string;
      trace(pen, motifs[(i + j * 2) % motifs.length] as Line, (i + (j % 2) * 0.5 + 0.25) * (w / 18), (j + 0.5) * (h / 10), 8.4);
      pen.fill();
    }
  }
  // The label.
  const [lw, lh] = [1000, 660];
  const [x, y] = [(w - lw) / 2, (h - lh) / 2];
  pen.fillStyle = 'rgba(10,20,40,0.35)';
  pen.fillRect(x + 14, y + 18, lw, lh);
  pen.fillStyle = '#fbf0d6';
  pen.fillRect(x, y, lw, lh);
  pen.strokeStyle = '#8c2036';
  pen.lineWidth = 10;
  pen.strokeRect(x + 26, y + 26, lw - 52, lh - 52);
  pen.lineWidth = 3;
  pen.strokeRect(x + 42, y + 42, lw - 84, lh - 84);
  pen.textAlign = 'center';
  pen.fillStyle = '#3a2838';
  pen.font = `bold 74px ${SERIF}`;
  pen.fillText('TATO KNIHA PATŘÍ:', w / 2, y + 150);
  pen.fillStyle = '#5a4468';
  pen.font = `italic 92px ${SERIF}`;
  pen.fillText('Noční knihovně', w / 2, y + 290);
  // Somebody saw that differently.
  pen.strokeStyle = pen.fillStyle = '#17204c';
  pen.lineWidth = 17;
  for (const d of [0, 22]) {
    pen.beginPath();
    pen.moveTo(w / 2 - 370, y + 270 + d);
    for (let i = 0; i <= 12; i++) pen.lineTo(w / 2 - 370 + i * 62, y + 262 + d + (i % 2 ? 11 : -9));
    pen.stroke();
  }
  // He cannot write. So he scribbles as if he could, and signs with himself.
  pen.save();
  pen.translate(w / 2 - 380, y + 440);
  pen.rotate(-0.05);
  pen.lineWidth = 13;
  pen.lineJoin = pen.lineCap = 'round';
  pen.beginPath();
  for (let i = 0; i <= 190; i++) {
    const a = (i / 190) * TAU * 8.5;
    pen.lineTo(i * 2.2 + Math.sin(a) * 30, 6 + Math.cos(a) * (36 + 22 * Math.sin(i * 0.11)));
  }
  pen.stroke();
  pen.restore();
  const [bx, by] = [w / 2 + 200, y + 416];
  trace(pen, puff(196, 186, 11, rng, 0, 0.2), bx, by, 1);
  pen.fill();
  for (const side of [-1, 1]) {
    pen.lineWidth = 10;
    pen.beginPath();
    pen.moveTo(bx + side * 30, by + 80);
    pen.lineTo(bx + side * 38, by + 122);
    pen.lineTo(bx + side * 62, by + 124);
    pen.stroke();
    pen.fillStyle = '#fbf0d6';
    pen.beginPath();
    pen.arc(bx + side * 30, by - 18, 24, 0, TAU);
    pen.fill();
    pen.fillStyle = '#17204c';
    pen.beginPath();
    pen.arc(bx + side * 30 + 7, by - 12, 10, 0, TAU);
    pen.fill();
  }
  pen.strokeStyle = '#fbf0d6';
  pen.lineWidth = 9;
  pen.beginPath();
  pen.arc(bx, by + 8, 46, 0.35, Math.PI - 0.35);
  pen.stroke();
  pen.strokeStyle = '#17204c';
  for (const [dx, dy, r] of [[404, 372, 30], [446, 424, 14], [-430, 508, 20], [-396, 546, 9]] as const) {
    trace(pen, puff(r * 2.1, r * 2, 9, rng, 0, 0.3), w / 2 + dx, y + dy, 1);
    pen.fill();
  }
  // And the library has a stamp of its own.
  pen.save();
  pen.translate(w / 2 + 196, y + 566);
  pen.rotate(-0.08);
  pen.strokeStyle = pen.fillStyle = 'rgba(200,40,56,0.86)';
  pen.lineWidth = 7;
  pen.strokeRect(-236, -44, 472, 80);
  pen.font = `bold 46px ${SERIF}`;
  pen.fillText('VRÁTIT DO ÚPLŇKU', 0, 12);
  pen.restore();
  return texture(pen);
}

/** The edges of all the pages, and what somebody has painted on them: the picture is only there while the book is closed. */
function painted(): THREE.CanvasTexture {
  const [w, h] = [2048, 184];
  const pen = sheet(w, h, '#efe0bc');
  const rng = new Random('fore-edge');
  const sky = pen.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2c3a78');
  sky.addColorStop(0.55, '#c87858');
  sky.addColorStop(1, '#f0c878');
  pen.globalAlpha = 0.86;
  pen.fillStyle = sky;
  pen.fillRect(0, 0, w, h);
  pen.fillStyle = '#ffe9b0';
  trace(pen, circle(0, 0, 21, 30), w * 0.7, 62, 1);
  pen.fill();
  for (let i = 0; i < 60; i++) pen.fillRect(rng.range(0, w), rng.range(6, 70), 3, 3);
  for (const [row, tone] of ['#7a4a78', '#3f4a80', '#1f3a5c'].entries()) {
    pen.fillStyle = tone;
    pen.beginPath();
    pen.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) pen.lineTo(x, h - 74 + row * 24 - 34 * fbm(x * 0.006 + row * 9, row, 0, 3));
    pen.lineTo(w, h);
    pen.fill();
    for (let i = 0; i < 26 + row * 14; i++) {
      const x = rng.range(0, w);
      trace(pen, spruce(26, 50, 5, 0.1, rng), x, h - 58 + row * 22 - 34 * fbm(x * 0.006 + row * 9, row, 0, 3), 0.62 + row * 0.2);
      pen.fill();
    }
  }
  pen.fillStyle = '#1a2240';
  for (const [x, y, s] of [[420, 44, 6], [500, 66, 4], [1180, 38, 5], [1720, 58, 5]] as const) (trace(pen, bat(9), x, y, s), pen.fill());
  // It is painted on a thousand edges.
  pen.globalAlpha = 1;
  for (let y = 0; y < h; y += 2) {
    pen.fillStyle = `rgba(${rng.chance(0.5) ? '255,244,214' : '40,24,40'},${rng.range(0.05, 0.26)})`;
    pen.fillRect(0, y, w, 1);
  }
  return texture(pen);
}

// ------------------------------------------------------------------------------ the workshop

/** A flat rectangle with a picture. Local axes: `u` to the right, `v` upwards in the picture. */
function plate(drawing: THREE.Texture, corners: readonly [Point, Point, Point, Point], wide: number, tall: number, glow = 0): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const [a, b, , d] = corners;
  const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 0, 0].flatMap(() => n.toArray()), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
  g.setAttribute('aSheet', new THREE.Float32BufferAttribute([0, 0, 0, 0].flatMap(() => [0, 0, 0, glow]), 4));
  g.setAttribute('aFold', new THREE.Float32BufferAttribute(new Float32Array(16), 4));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(g, pictured('book', drawing, wide, tall));
  mesh.userData.own = true;
  return mesh;
}

const solid = (mesher: Mesher, name: string): THREE.Mesh => {
  const mesh = new THREE.Mesh(mesher.geometry(), surface(name, 'book'));
  mesh.userData.own = true;
  return mesh;
};
const [RED, DARK, GOLD, LEATHER, CREAM] = tones('#8c2036', '#4a1024', '#ffc85a', '#6a3428', '#f0e2c0') as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color];

/** The strap with its golden hasp, hanging down from the origin. */
function strap(): THREE.Group {
  const [skin, gold] = [new Mesher(), new Mesher()];
  skin.beam([0, 0.4, 0], [0, -17, 0], 20, 0.9, LEATHER, 0.3);
  for (const x of [-8.6, 8.6]) for (let y = -1.5; y > -17; y -= 2) skin.beam([x, y, 0.5], [x, y - 1.1, 0.5], 0.4, 0.2, CREAM, 0.05);
  // The hasp has the shape of a shield, with a bat on it.
  const cutter = new Cutter(true);
  cutter.cut(cut([[-12, -13, 1], [12, -13, 1], [12.4, -19], [9, -25], [0, -29.4, 1], [-9, -25], [-12.4, -19]]), { tone: '#ffcf62', print: 'folk', ink: 0.2, size: 1.4, at: [0, 0, 0.9], thick: 1.4, glow: 0.12, edge: '#fff0b0', margin: 0.7 });
  cutter.cut(moved(bat(15), 0, -18.6), { tone: '#6a3a1c', at: [0, 0, 1.75], thick: 0.4 });
  cutter.cut(circle(0, -24.4, 1.3, 12), { tone: '#2a1418', at: [0, 0, 1.75], thick: 0.3 });
  const shield = new THREE.Mesh(cutter.geometry(), paper('book'));
  shield.userData.own = true;
  gold.beam([-11, -0.6, 0], [11, -0.6, 0], 1.9, 1.9, GOLD, 0.4);
  return new THREE.Group().add(solid(skin, 'cloth'), solid(gold, 'gold'), shield);
}

/** A little umbrella as they stand in a glass of lemonade. */
const parasol = (assets: Assets, k: number): Model =>
  fold(assets, `parasol_${k}`, (c) => {
    const [one, two] = ([['#ff6a5c', '#fff0d0'], ['#4ab8c0', '#ffe08a'], ['#ffb03c', '#ff7ab0']] as const)[k % 3] as readonly [string, string];
    const n = 14;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const at = (t: number, r: number, y: number): Point => [Math.sin(t) * r + y * 0.16, y, Math.cos(t) * r];
      c.facet([at(a, 6, 7.6 - (i % 2) * 0.5), at(b, 6, 7.6 - ((i + 1) % 2) * 0.5), at(0, 0, 10.6)], { tone: i % 2 ? one : two, print: 'folk', ink: 0.3, size: 0.6, thin: 0.8, light: i % 2 ? 0.86 : 1.08 });
    }
    for (const a of [0, Math.PI / 2]) c.cut([[-0.16, 0], [0.16, 0], [1.9, 11.6], [1.6, 11.6]], { tone: '#d8a868', leaf: a, thick: 0.2 });
  });

const towel = (assets: Assets, k: number): Model =>
  fold(assets, `towel_${k}`, (c) => {
    c.lay([[-2, -4], [2, -4], [2, 4], [-2, 4]], { tone: (['#ffd268', '#8ad4e8', '#ff9ac0'] as const)[k % 3] as string, print: 'stripes', ink: 0.9, size: 0.5, y: 0.1 });
    // A soldier of the captain has fallen asleep on it.
    if (k === 0) c.lay(moved(SOLDIER, 0, -0.6, 1.2), { tone: '#d8424c', y: 0.2 }).lay(moved(circle(0, 0, 0.7, 9), 0, 1.4), { tone: '#fff4d8', y: 0.26 });
  });

/** A crab folded from one sheet. */
const crab = (assets: Assets): Model =>
  fold(assets, 'crab', (c) => {
    const o = { tone: '#ff7a4c', print: 'dots', ink: 0.35, size: 0.4, thin: 0.3 } as const;
    c.facet([[-1.7, 0.9, 0.2], [0, 0.5, 1.2], [1.7, 0.9, 0.2], [0, 1.7, -0.2]], { ...o, light: [0.9, 1.05, 0.95, 1.12] });
    c.facet([[-1.7, 0.9, 0.2], [0, 1.7, -0.2], [1.7, 0.9, 0.2], [0, 0.7, -1.2]], { ...o, light: 0.8 });
    for (const side of [-1, 1]) {
      c.cut(moved(crescent(0.8), side * 2.5, 1.9, side), { ...o, at: [0, 0, 0.5] });
      c.facet([[side * 1.4, 0.9, 0.3], [side * 2.4, 1.2, 0.5], [side * 2.5, 1.5, 0.5], [side * 1.4, 1.2, 0.3]], o);
      for (const z of [0.4, 0, -0.4]) c.facet([[side * 1.3, 0.8, z], [side * 2.2, 0, z * 1.8], [side * 2.4, 0, z * 1.8], [side * 1.5, 0.95, z]], o);
      c.cut(circle(side * 0.5, 2, 0.3, 8), { tone: '#fff8e0', at: [0, 0, 0.2], thick: 0.08 });
      c.cut(circle(side * 0.46, 2, 0.14, 7), { tone: '#2a1c30', at: [0, 0, 0.28], thick: 0.04 });
    }
  });

/** Paper that somebody has crumpled up and thrown away. */
const crumple = (assets: Assets, k: number): Model =>
  fold(assets, `crumple_${k}`, (c) => {
    const [w, n] = c.fine ? [15, 9] : [9, 6];
    const points: Point[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) {
      const [a, b] = [(i / (w - 1)) * Math.PI * 2, (j / (n - 1)) * Math.PI];
      const r = 1.6 * (1 + 0.5 * fbm(Math.cos(a) * Math.sin(b) * 2.6 + k * 7, Math.cos(b) * 2.6, Math.sin(a) * Math.sin(b) * 2.6, 2));
      points.push([Math.sin(b) * Math.cos(a) * r, 1.4 - Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r]);
    }
    c.sheet(points, w, { tone: '#fbf2de', print: (['words', 'squares', 'music'] as const)[k % 3], ink: 0.7, size: 0.7, light: (i, j) => 0.78 + 0.34 * Math.abs(Math.sin(i * 2.3 + j * 1.7)) });
  });

/** Light between the pages: curtains that stand on the first page, as high as the cover lets them. */
function glowing(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const position: number[] = [];
  const index: number[] = [];
  const n = 13;
  for (let i = 0; i < n; i++) {
    const z = 6 + (i / (n - 1)) * (LONG - 10);
    position.push(-1, 0, z, 1, 0, z, 1, 1, z, -1, 1, z);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uAngle: { value: 0 }, uPower: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uAngle;
      varying vec2 vP; varying float vRoom, vZ;
      void main() {
        vRoom = uAngle < 1.45 ? position.z * tan(uAngle) : 1e3;
        vP = vec2(position.x * ${(HALF - 4).toFixed(1)}, position.y * 120.0);
        vZ = position.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, position.z, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_SHARED}
      uniform float uPower;
      varying vec2 vP; varying float vRoom, vZ;
      void main() {
        float shafts = texture2D(uNoise, vec2(vP.x * 0.006 + vZ * 0.013, uTime * 0.02 + vZ * 0.01)).r;
        float a = exp(-vP.y * 0.075) * smoothstep(${(HALF - 4).toFixed(1)}, 120.0, abs(vP.x)) * clamp((vRoom - vP.y) * 0.16, 0.0, 1.0);
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.42) * a * uPower * (0.35 + 1.3 * shafts * shafts), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 25;
  mesh.userData.own = true;
  return mesh;
}

/** Black and smooth, with the moon in it. */
function sea(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: /* glsl */ `varying vec3 vW; ${GLSL_SEEN} void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = seen(w.xyz); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      float swell(vec2 p) { return texture2D(uNoise, p * 0.0052 + uTime * vec2(0.0035, 0.002)).r * 2.2 + texture2D(uNoise, p * 0.019 - uTime * vec2(0.004, 0.006)).r + texture2D(uNoise, p * 0.07 + uTime * 0.011).g * 0.24; }
      void main() {
        vec3 ray = vW - cameraPosition;
        float d = length(ray), e = 0.6 + d * 0.006;
        vec3 V = ray / d;
        float h = swell(vW.xz);
        vec3 N = normalize(vec3((h - swell(vW.xz + vec2(e, 0.0))) / e * 1.5, 1.0, (h - swell(vW.xz + vec2(0.0, e))) / e * 1.5));
        vec3 R = reflect(V, N);
        float fresnel = 0.06 + 0.94 * pow(1.0 - clamp(dot(N, -V), 0.0, 1.0), 5.0);
        vec3 sky = hazeColor(vec3(R.x, abs(R.y), R.z));
        float moon = max(dot(R, uMoonDir), 0.0);
        vec3 col = vec3(0.006, 0.008, 0.03) + sky * (0.1 + fresnel) + uMoonColor * (pow(moon, 340.0) * 5.0 + pow(moon, 40.0) * 0.34);
        gl_FragColor = vec4(atmosphere(col, vW, N), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1700, 900).rotateX(-Math.PI / 2), material);
  mesh.userData.own = true;
  return mesh;
}

// ---------------------------------------------------------------------------------- the book

/** One of the leaves that unfold: where its hinge is, and between which places of the hero it turns. */
interface Fold {
  hinge: number;
  from: number;
  to: number;
  leaf: Leaf | null;
}

export class Book {
  readonly group = new THREE.Group();
  private readonly cover = new THREE.Group();
  private readonly clasp: THREE.Group;
  private readonly inner: THREE.Mesh;
  private readonly fly = new THREE.Group();
  private readonly glow = glowing();
  private readonly folds: readonly Fold[];
  /** Path position of the front edge and of the hinge of the cover. */
  readonly front: number;
  readonly hinge: number;
  /** The cover begins to open when the hero is here, and has fallen when he is there. */
  private readonly opens: number;
  private readonly falls: number;

  /** `start`: where on the way the part begins that leads over the book. */
  constructor(
    private readonly land: Land,
    private readonly start: number,
  ) {
    const { path } = land;
    this.front = start + 12;
    this.hinge = this.front + LONG;
    this.opens = start - 92;
    this.falls = start + 60;
    const at = path.frame(this.hinge);
    this.group.position.set(at.px, at.py - DEEP, at.pz);
    this.group.rotation.y = -path.heading(this.hinge);
    this.beach();

    // The block of pages, its painted edge towards the hero.
    const edge = painted();
    const face = plate(edge, [[-HALF, -BLOCK, 0], [HALF, -BLOCK, 0], [HALF, 0, 0], [-HALF, 0, 0]], HALF * 2, BLOCK, 0.1);
    face.position.set(0, 0, LONG);
    const sides = new Mesher();
    for (const side of [-1, 1]) {
      const corners: [Point, Point, Point, Point] = [[side * HALF, -BLOCK, side * LONG * 0.5 + LONG * 0.5], [side * HALF, -BLOCK, LONG * 0.5 - side * LONG * 0.5], [side * HALF, 0, LONG * 0.5 - side * LONG * 0.5], [side * HALF, 0, side * LONG * 0.5 + LONG * 0.5]];
      sides.quad(corners, CREAM, 0.7);
      for (let i = 0; i < 16; i++) sides.beam([side * (HALF + 0.05), -2 * i - 1.5, 0], [side * (HALF + 0.05), -2 * i - 1.5, LONG], 0.3, 0.1, DARK, 0.02);
    }
    // The lower board.
    const board = new Mesher();
    board.beam([0, -BLOCK - 2.3, -4], [0, -BLOCK - 2.3, LONG + 5], (HALF + 5) * 2, BOARD, RED, 0.8);
    this.group.add(face, solid(sides, 'cloth'), solid(board, 'cloth'));

    // The cover, its hinge at the origin.
    const lid = new Mesher();
    lid.beam([0, BOARD / 2, -4], [0, BOARD / 2, LONG + 5], (HALF + 5) * 2, BOARD, RED, 0.9);
    const outer = plate(linen(), [[-HALF - 4, BOARD + 0.06, LONG + 4], [HALF + 4, BOARD + 0.06, LONG + 4], [HALF + 4, BOARD + 0.06, -3], [-HALF - 4, BOARD + 0.06, -3]], HALF * 2 + 8, LONG + 7, 0.2);
    const metal = new Mesher();
    for (const side of [-1, 1]) {
      // Golden corners, and nails in them.
      const [x, z] = [side * (HALF + 5.2), LONG + 5.2];
      for (const y of [BOARD + 0.3, -0.3]) {
        const ring: [Point, Point, Point, Point] = [[x, y, z], [x - side * 30, y, z], [x - side * 17, y, z - 17], [x, y, z - 30]];
        metal.quad((side > 0) === y > 1 ? [ring[1], ring[0], ring[3], ring[2]] : ring, GOLD, 1);
      }
      metal.beam([x - side * 30, BOARD / 2, z], [x, BOARD / 2, z], BOARD + 0.6, 0.5, GOLD, 0.1);
      metal.beam([x, BOARD / 2, z - 30], [x, BOARD / 2, z], 0.5, BOARD + 0.6, GOLD, 0.1);
      metal.ball(x - side * 6, BOARD + 0.5, z - 6, 1.5, GOLD, 10, 7);
    }
    this.inner = plate(endpaper(), [[-HALF, -0.12, 0.5], [HALF, -0.12, 0.5], [HALF, -0.12, LONG], [-HALF, -0.12, LONG]], HALF * 2, LONG, 0.42);
    this.clasp = strap();
    this.clasp.position.set(0, 1.4, LONG + 6.2);
    this.cover.add(solid(lid, 'cloth'), outer, solid(metal, 'gold'), this.inner, this.clasp);
    this.group.add(this.cover, this.glow);

    // The first leaf has the endpaper on one side; it goes on where the cover has fallen.
    const upper = new THREE.Mesh(this.inner.geometry, this.inner.material);
    upper.rotation.x = Math.PI;
    upper.position.set(0, 0, LONG);
    const lower = this.back();
    this.fly.add(upper, lower);
    this.fly.position.z = -LONG;
    this.fly.visible = false;
    this.group.add(this.fly);

    const second = this.hinge + LONG;
    const leaves = [1, 2].map((i): Leaf => new Leaf(path, { hinge: second + LONG * i, long: LONG, half: HALF, lift: -0.4, look: { ...BACK, light: '#ffd8a0', warm: 1.5 } }));
    for (const { mesh } of leaves) land.group.add(mesh);
    this.folds = [
      { hinge: second, from: start + 66, to: start + 100, leaf: null },
      { hinge: second + LONG, from: start + 98, to: start + 126, leaf: leaves[0] as Leaf },
      { hinge: second + LONG * 2, from: start + 124, to: start + 150, leaf: leaves[1] as Leaf },
    ];
  }

  /** The back of the first leaf looks like those of the others. */
  private back(): THREE.Mesh {
    const cutter = new Cutter(false);
    cutter.lay([[-HALF, -LONG], [HALF, -LONG], [HALF, 0], [-HALF, 0]], { tone: BACK.tone, print: BACK.print, ink: BACK.ink, size: BACK.size, y: -0.2 });
    const mesh = new THREE.Mesh(cutter.geometry(), paper('book'));
    mesh.userData.own = true;
    return mesh;
  }

  /** Torn sheets one over the other, soaked with ink where the sea begins. */
  private beach(): void {
    const { land, start } = this;
    const { assets, rng } = land;
    const water = sea();
    water.position.copy(land.spot(start - 560, 0)).setY(0);
    water.rotation.y = -land.path.heading(0);
    land.keep(water, -900, this.hinge);
    // Local axes: x to the right, ahead = path position from the front edge of the book.
    const shore = piece(assets, 'beach', 'book', (c) => {
      const torn = (at: number, k: number, wild: number): Line => {
        const line: [number, number][] = [[620, 420], [-620, 420]];
        for (let x = -620; x <= 620; x += 9) line.push([x, at + 15 * fbm(x * 0.012 + k * 7, k, 0, 3) + wild * fbm(x * 0.16, k * 3, 1, 2) - 9 * Math.cos(x * 0.011)]);
        return line;
      };
      const layers = [[-184, '#26357c', 0.5], [-168, '#5a72b4', 1.4], [-150, '#a8b4d0', 2.3], [-128, '#ecdfc4', 3.2]] as const;
      for (const [i, [at, tone, y]] of layers.entries()) {
        c.lay(torn(at - 2.6, i, 3.4), { tone: '#fbf4e4', y: y - 0.3, thin: 0.3 });
        c.lay(torn(at, i, 2), { tone, print: i === 3 ? 'words' : 'plain', ink: 0.13, size: 2.4, y });
      }
    });
    shore.position.copy(land.spot(this.front, 0)).setY(0);
    shore.rotation.y = -land.path.heading(this.front);
    land.keep(shore, -400, this.hinge + 200);
    // Waves like on a stage: rows that slide to and fro.
    const level = (s: number): number => -land.floor(s);
    for (let i = 0; i < 4; i++) {
      const s = start - 174 - i * 13;
      const row = new THREE.Group();
      for (let k = -4; k < 4; k++) {
        const wave = piece(assets, `seawave_${(i + k + 8) % 3}`, 'still', (c) => {
          const rng2 = new Random(`seawave ${(i + k + 8) % 3}`);
          const out: [number, number][] = [[0, -3], [46, -3]];
          for (let q = 5; q >= 0; q--) { const h = rng2.range(3, 4.6); const w = 46 / 6; out.push([q * w + w, 0.8], [q * w + w * 0.72, h * 0.62], [q * w + w * 0.46, h], [q * w + w * 0.2, h * 0.96], [q * w + w * 0.06, h * 0.7], [q * w + w * 0.18, h * 0.56], [q * w + w * 0.3, h * 0.62], [q * w + w * 0.16, h * 0.32]); }
          c.cut(out, { tone: ['#18225c', '#222e74', '#101848'][(i + k + 8) % 3] as string, print: 'waves', ink: 0.3, margin: 0.26, edge: '#c8d4f8' });
        });
        wave.position.x = k * 46;
        row.add(wave);
      }
      row.position.copy(land.spot(s, 0)).setY(0);
      row.rotation.y = -land.path.heading(s);
      const [x0, z0] = [row.position.x, row.position.z];
      land.keep(row, s, s, (t) => {
        const slide = Math.sin(t * 0.55 + i * 2.1) * 7;
        row.position.set(x0 + Math.cos(row.rotation.y) * slide, Math.sin(t * 1.1 + i) * 0.5, z0 - Math.sin(row.rotation.y) * slide);
      });
    }
    for (const [i, [s, x, turn]] of ([[-150, -44, 0.4], [-120, 52, -0.5], [-186, 18, 0.2], [-238, -30, -0.3], [-264, 60, 0.6]] as const).entries()) land.put(boat(assets, i % 3), start + s, x, { y: level(start + s) + 0.5, turn, scale: 2.2, tint: '#fff2dc', shade: false });
    land.put(boat(assets, 1), start - 92, -64, { y: level(start - 92) + 3.4, turn: 0.9, scale: 3, tint: '#ffe8d0', shade: false });
    for (let i = 0; i < 12; i++) {
      const [s, side] = [start - 250 + i * 34, i % 2 ? 1 : -1];
      // The cover needs this room when it swings open.
      if (s > this.front - 30) continue;
      land.put(hungCloud(assets, i % 4, 26 + (i % 3) * 9, '#8f9ad4', '#c0a8d0'), s, side * rng.range(26, 110), { y: rng.range(24, 60), kind: 'hung' });
      land.put(hungStars(assets, i % 6, '#ffe6a0'), s + 8, -side * rng.range(16, 60), { y: rng.range(26, 56), kind: 'hung' });
    }
    // Somebody has made himself comfortable here.
    for (const [i, [s, x, size]] of ([[-94, 15, 1.6], [-74, -27, 1.9], [-62, 48, 1.7], [-46, -66, 2.1], [-34, 27, 1.5], [-70, 88, 2]] as const).entries()) {
      land.put(parasol(assets, i % 3), start + s, x, { y: level(start + s) + 3.2, scale: size, turn: i * 1.3, shade: false });
      if (i % 2 === 0) land.put(towel(assets, i % 3), start + s - 5, x + 7, { y: level(start + s) + 3.25, scale: size, turn: 0.5 - i * 0.2, shade: false });
    }
    for (let i = 0; i < 16; i++) {
      const [s, x] = [start - 104 + ((i * 37) % 96), (i % 2 ? 1 : -1) * rng.range(12, 120)];
      land.put(i % 4 === 1 ? crab(assets) : crumple(assets, i % 3), s, x, { y: level(s) + 3.2, scale: rng.range(0.9, 2), turn: rng.range(-1, 1), shade: false });
    }
    // Footlights for the painted edge.
    for (const x of [-150, -92, -34, 34, 92, 150]) {
      land.light(this.front - 13, x, 34, '#ffc070', 1.5, 0);
      const p = land.spot(this.front - 12, x).setY(5);
      land.halo(this.front - 12, x, p.y - land.floor(this.front - 12), 26, '#ffb45c', 0.4);
    }
  }

  /** How far the cover is open, in radians. */
  private angle(s: number): number {
    const t = (s - this.opens) / (this.falls - this.opens);
    if (t <= 0) return 0;
    if (t < 1) return Math.PI * lerp(smootherstep(t, 0, 1.12) / 0.985, t * t, smoothstep(t, 0.72, 1));
    // It bounces when it has fallen.
    const after = (s - this.falls) / 9;
    return Math.PI - 0.075 * Math.abs(Math.sin(after * 2.6)) * Math.exp(-after * 1.1);
  }

  /** Everything into its place. Gives back how far the page can be seen, and up to where things have risen on it. */
  update(s: number, t: number): readonly [seen: number, risen: number] {
    const open = this.angle(s);
    this.cover.rotation.x = -open;
    // The clasp: it springs up, swings, and hangs from the cover from then on.
    const sprung = clamp((s - (this.start - 104)) / 26, 0, 1);
    this.clasp.rotation.x = -(sprung <= 0 ? 0.02 * Math.sin(t * 2) : 2.5 * (1 - Math.cos(sprung * 9.4) * (1 - sprung) ** 1.6)) + open * 0.35;
    this.clasp.visible = open < 2.8;
    const light = smoothstep(open, 0.02, 0.5) * (1 - smoothstep(open, 1.5, 2.9));
    this.glow.visible = light > 0.001;
    (this.glow.material.uniforms.uAngle as THREE.IUniform<number>).value = open;
    (this.glow.material.uniforms.uPower as THREE.IUniform<number>).value = light * (0.15 + 0.012 * Math.sin(t * 5));
    this.group.visible = s < this.hinge + 60;

    let seen = open > 0 ? this.hinge : this.front;
    let risen = this.front + (this.hinge - this.front) * smoothstep(open, degToRad(104), degToRad(178));
    const first = this.folds[0] as Fold;
    this.inner.visible = s < first.from;
    this.fly.visible = s >= first.from;
    for (const [i, { hinge, from, to, leaf }] of this.folds.entries()) {
      const k = clamp((s - from) / (to - from), 0, 1);
      // Quick in the middle, with a slap at the end.
      const turned = Math.PI * lerp(smoothstep(k, 0, 1.1) / 0.98, k * k, smoothstep(k, 0.7, 1));
      if (k > 0) {
        seen = hinge;
        risen = Math.max(risen, hinge - LONG + (LONG + 30) * smoothstep(k, 0.42, 1));
      }
      if (leaf) {
        // It lies on the one before from the moment that has landed, until the next one has taken the light off it.
        const next = this.folds[i + 1];
        leaf.mesh.visible = s >= from - 2 && s < (next?.to ?? to + 30);
        leaf.pose(Math.PI - turned, 0.7 * Math.sin(Math.PI * k), k > 0 && k < 1 ? 0.6 : 0);
      } else {
        this.fly.rotation.x = -turned;
        this.fly.position.y = -0.4 * smoothstep(k, 0.8, 1);
        this.fly.visible &&= s < (this.folds[1] as Fold).to;
      }
    }
    if (s > (this.folds.at(-1) as Fold).to) seen = risen = Infinity;
    return [seen, risen];
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const material = node.material as THREE.ShaderMaterial;
      if (material.name === 'picture') {
        (material.uniforms.uPicture as THREE.IUniform<THREE.Texture>).value.dispose();
        material.dispose();
      }
    });
    this.glow.material.dispose();
    for (const { leaf } of this.folds) leaf?.dispose();
  }
}
