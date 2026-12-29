import { num } from '../learn/czech';
import type { BlocksFigure, CardsFigure, ColumnFigure, DivisionFigure, Figure, Lang, LinesFigure, PlacesFigure, PolygonFigure, ShapeName, Spot, Text } from '../learn/types';

/**
 * Draws the structured figures of the learning core as SVG: on the task card (inline, with the
 * page's fonts) and on gates and lanterns in the 3D scene (as an image). Light lines and bright
 * fills on a dark ground.
 */

const INK = '#fff6df';
const SOFT = '#9aa5e8';
const FAINT = '#4a549f';
const TONES: Record<string, string> = { a: '#5b8cff', b: '#ffab3d', muted: '#414a96', ask: '#ff5fa2' };
const FONT = "'Nunito Variable', Nunito, 'Trebuchet MS', 'Segoe UI', sans-serif";

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const r1 = (n: number): string => String(Math.round(n * 10) / 10);

function text(x: number, y: number, value: string, size = 16, more = ''): string {
  return `<text x="${r1(x)}" y="${r1(y)}" font-size="${size}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${INK}" ${more}>${esc(value)}</text>`;
}

function svg(width: number, height: number, body: string, label: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(width)} ${r1(height)}" width="${r1(width)}" height="${r1(height)}" font-family="${FONT}" role="img" aria-label="${esc(label)}">${body}</svg>`;
}

/** Outline of a named shape in a box from -1 to 1 (y down); null for shapes drawn specially. */
export function shapePath(shape: ShapeName): string {
  const poly = (points: [number, number][]): string => `M${points.map(([x, y]) => `${r3(x)} ${r3(y)}`).join('L')}Z`;
  const regular = (n: number, turn = 0): string =>
    poly(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2 + turn;
      return [Math.cos(a), Math.sin(a)];
    }));
  switch (shape) {
    case 'circle':
      return 'M0 -0.95A0.95 0.95 0 1 1 0 0.95A0.95 0.95 0 1 1 0 -0.95Z';
    case 'triangle':
      return poly([[0, -0.9], [0.95, 0.75], [-0.95, 0.75]]);
    case 'rightTriangle':
      return poly([[-0.85, -0.85], [0.9, 0.75], [-0.85, 0.75]]);
    case 'square':
      return poly([[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]);
    case 'rectangle':
      return poly([[-1, -0.55], [1, -0.55], [1, 0.55], [-1, 0.55]]);
    case 'rhombus':
      return poly([[0, -0.95], [0.7, 0], [0, 0.95], [-0.7, 0]]);
    case 'trapezoid':
      return poly([[-0.5, -0.6], [0.5, -0.6], [1, 0.65], [-1, 0.65]]);
    case 'pentagon':
      return regular(5);
    case 'hexagon':
      return regular(6, Math.PI / 6);
    case 'octagon':
      return regular(8, Math.PI / 8);
    case 'star':
      return poly(Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? 1 : 0.46;
        return [Math.cos(a) * r, Math.sin(a) * r];
      }));
    case 'heart':
      return 'M0 0.9C-1.35 -0.05 -0.95 -0.95 -0.42 -0.82C-0.15 -0.76 0 -0.55 0 -0.4C0 -0.55 0.15 -0.76 0.42 -0.82C0.95 -0.95 1.35 -0.05 0 0.9Z';
    case 'arrow':
      return poly([[0, -0.95], [0.75, -0.15], [0.3, -0.15], [0.3, 0.9], [-0.3, 0.9], [-0.3, -0.15], [-0.75, -0.15]]);
    case 'halfMoon':
      return 'M-0.25 -0.9A0.9 0.9 0 1 1 -0.25 0.9A0.95 0.95 0 0 0 -0.25 -0.9Z';
    case 'crossShape':
      return poly([[-0.32, -0.9], [0.32, -0.9], [0.32, -0.32], [0.9, -0.32], [0.9, 0.32], [0.32, 0.32], [0.32, 0.9], [-0.32, 0.9], [-0.32, 0.32], [-0.9, 0.32], [-0.9, -0.32], [-0.32, -0.32]]);
    case 'lShape':
      return poly([[-0.7, -0.9], [-0.05, -0.9], [-0.05, 0.25], [0.8, 0.25], [0.8, 0.9], [-0.7, 0.9]]);
    case 'butterfly':
      return 'M0 -0.25C0.25 -1.05 1.1 -1.0 0.95 -0.35C0.88 -0.05 0.5 0.05 0.2 0.05C0.65 0.1 0.8 0.5 0.55 0.75C0.3 0.95 0.08 0.6 0 0.3C-0.08 0.6 -0.3 0.95 -0.55 0.75C-0.8 0.5 -0.65 0.1 -0.2 0.05C-0.5 0.05 -0.88 -0.05 -0.95 -0.35C-1.1 -1.0 -0.25 -1.05 0 -0.25Z';
    case 'lopsided':
      // So crooked that nobody needs a ruler to see that its sides are not equal.
      return poly([[-0.35, -0.9], [0.9, 0], [0.8, 0.6], [-0.25, 0.75], [-0.85, -0.4]]);
  }
}

const r3 = (n: number): string => String(Math.round(n * 1000) / 1000);

function icon(kind: string, x: number, y: number, size: number): string {
  const s = size / 2;
  const g = (body: string): string => `<g transform="translate(${r1(x)} ${r1(y)}) scale(${r3(s)})">${body}</g>`;
  switch (kind) {
    case 'mosquito':
      return g(
        `<path d="M-0.05 -0.1C-0.9 -0.95 -1.05 -0.35 -0.1 0ZM0.05 -0.1C0.9 -0.95 1.05 -0.35 0.1 0Z" fill="#cfd8ff" opacity="0.75"/><ellipse cy="0.3" rx="0.2" ry="0.52" fill="#ff5a6e"/><path d="M-0.19 0.12H0.19M-0.2 0.36H0.2M-0.15 0.6H0.15" stroke="#5d1a3c" stroke-width="0.1"/><circle cy="-0.28" r="0.25" fill="#a06cd5"/><circle cx="-0.1" cy="-0.34" r="0.08" fill="#fff"/><circle cx="0.1" cy="-0.34" r="0.08" fill="#fff"/><path d="M0 -0.5V-0.95" stroke="#ffd36b" stroke-width="0.09" stroke-linecap="round"/>`,
      );
    case 'firefly':
      return g(`<circle cy="0.2" r="0.72" fill="#ffe45a" opacity="0.28"/><ellipse cy="0.28" rx="0.34" ry="0.42" fill="#ffe45a"/><circle cy="-0.28" r="0.27" fill="#e58a5a"/><path d="M-0.1 -0.5L-0.25 -0.8M0.1 -0.5L0.25 -0.8" stroke="${INK}" stroke-width="0.08" stroke-linecap="round"/><path d="M-0.2 -0.05C-0.8 -0.4 -0.9 0.05 -0.25 0.1ZM0.2 -0.05C0.8 -0.4 0.9 0.05 0.25 0.1Z" fill="#dfe6ff" opacity="0.7"/>`);
    case 'star':
      return g(`<path d="${shapePath('star')}" fill="#ffd84a" stroke="#fff3b0" stroke-width="0.1" stroke-linejoin="round" transform="scale(0.9)"/>`);
    case 'frog':
      return g(`<ellipse cy="0.25" rx="0.75" ry="0.55" fill="#6cc56a"/><circle cx="-0.4" cy="-0.38" r="0.27" fill="#6cc56a"/><circle cx="0.4" cy="-0.38" r="0.27" fill="#6cc56a"/><circle cx="-0.4" cy="-0.42" r="0.15" fill="#fff"/><circle cx="0.4" cy="-0.42" r="0.15" fill="#fff"/><circle cx="-0.38" cy="-0.42" r="0.07" fill="#10152e"/><circle cx="0.38" cy="-0.42" r="0.07" fill="#10152e"/><path d="M-0.42 0.2Q0 0.58 0.42 0.2" fill="none" stroke="#1f5a34" stroke-width="0.09" stroke-linecap="round"/>`);
    case 'fish':
      return g(`<path d="M0.45 0L0.95 -0.4V0.4Z" fill="#ff9a4d"/><ellipse cx="-0.1" rx="0.68" ry="0.42" fill="#ffb45e"/><circle cx="-0.48" cy="-0.08" r="0.09" fill="#10152e"/>`);
    case 'lantern':
      return g(`<circle r="0.8" fill="#ffc45a" opacity="0.25"/><rect x="-0.42" y="-0.5" width="0.84" height="1.05" rx="0.3" fill="#ffc45a" stroke="#d9a441" stroke-width="0.1"/><path d="M-0.2 -0.5V-0.75H0.2V-0.5" fill="none" stroke="#d9a441" stroke-width="0.1"/>`);
    case 'letter':
      return g('<rect x="-0.86" y="-0.58" width="1.72" height="1.16" rx="0.14" fill="#fff4d8" stroke="#e0b35a" stroke-width="0.09"/><path d="M-0.8 -0.5L0 0.16L0.8 -0.5" fill="none" stroke="#c98a2b" stroke-width="0.11" stroke-linecap="round" stroke-linejoin="round"/><circle cy="0.14" r="0.19" fill="#d8343a"/>');
    case 'nut':
      return g('<path d="M0 0.9C-0.95 0.45 -0.78 -0.42 0 -0.42C0.78 -0.42 0.95 0.45 0 0.9Z" fill="#c47a35"/><path d="M-0.74 -0.14C-0.68 -0.78 0.68 -0.78 0.74 -0.14C0.32 0.06 -0.32 0.06 -0.74 -0.14Z" fill="#8a9a45"/><path d="M-0.3 0.34C-0.28 0.12 -0.2 0.08 -0.1 0.06" fill="none" stroke="#f0b878" stroke-width="0.12" stroke-linecap="round"/>');
    default:
      return g(`<circle r="0.8" fill="#ffd36b" stroke="#c98a1c" stroke-width="0.12"/><path d="M0 -0.4V0.4M-0.25 -0.2H0.25" stroke="#a86a10" stroke-width="0.12"/>`);
  }
}

function clockFace(cx: number, cy: number, radius: number, hour: number, minute: number): string {
  let out = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#1a2060" stroke="#ffd36b" stroke-width="4"/>`;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const inner = radius - (i % 5 === 0 ? 10 : 6);
    out += `<line x1="${r1(cx + Math.sin(a) * inner)}" y1="${r1(cy - Math.cos(a) * inner)}" x2="${r1(cx + Math.sin(a) * (radius - 3))}" y2="${r1(cy - Math.cos(a) * (radius - 3))}" stroke="${i % 5 === 0 ? INK : SOFT}" stroke-width="${i % 5 === 0 ? 2.6 : 1}"/>`;
  }
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    out += text(cx + Math.sin(a) * (radius - 20), cy - Math.cos(a) * (radius - 20), String(i), radius * 0.2);
  }
  const hand = (turn: number, length: number, width: number, color: string): string => {
    const a = turn * Math.PI * 2;
    return `<line x1="${r1(cx - Math.sin(a) * 6)}" y1="${r1(cy + Math.cos(a) * 6)}" x2="${r1(cx + Math.sin(a) * length)}" y2="${r1(cy - Math.cos(a) * length)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
  };
  out += hand(((hour % 12) + minute / 60) / 12, radius * 0.48, 6.5, '#ffab3d');
  out += hand(minute / 60, radius * 0.74, 4, '#7fd8ff');
  return `${out}<circle cx="${cx}" cy="${cy}" r="5" fill="#fff"/>`;
}

// ---------------------------------------------------------------------------------------------
// What stands in an exercise book: places, columns, shapes with lengths, lines
// ---------------------------------------------------------------------------------------------

const PAPER = '#1b2162';
const GLOW = 'fill="#ffab3d" fill-opacity="0.24" stroke="#ffab3d" stroke-width="2.5"';
const PINK = 'style="fill:#ff9ac8"';

/** A digit, or the dashed box of one that is missing. */
function digit(x: number, y: number, value: string, size: number): string {
  if (value === ' ') return '';
  if (value !== '□') return text(x, y, value, size, value === '?' ? PINK : '');
  const w = size * 0.74;
  return `<rect x="${r1(x - w / 2)}" y="${r1(y - size * 0.44)}" width="${r1(w)}" height="${r1(size * 0.84)}" rx="5" fill="${TONES.ask}" fill-opacity="0.2" stroke="${TONES.ask}" stroke-width="2.5" stroke-dasharray="5 3.5"/>`;
}

/** Names of the places above their columns, from the ones up, as Czech schools shorten them. */
const PLACE_NAMES: Record<Lang, readonly string[]> = { cs: ['J', 'D', 'S', 'T', 'DT', 'ST'], en: ['O', 'T', 'H', 'Th', 'TTh', 'HTh'] };

function places({ rows, mark }: PlacesFigure, lang: Lang): string {
  const c = 44;
  const count = Math.max(...rows.map((row) => row.length));
  const bottom = 34 + rows.length * 42;
  let out = '';
  for (let place = 0; place < count; place++) {
    const x = 5 + (count - 1 - place) * c;
    const box = (y: number, h: number, fill: string): string => `<rect x="${x}" y="${y}" width="${c}" height="${h}" fill="${fill}" stroke="${FAINT}" stroke-width="1.5"/>`;
    out += box(5, 29, '#343d96') + text(x + c / 2, 20.5, PLACE_NAMES[lang][place] ?? '', 17);
    rows.forEach((row, i) => (out += box(34 + i * 42, 42, PAPER) + digit(x + c / 2, 56 + i * 42, row[row.length - 1 - place] ?? ' ', 29)));
  }
  // Thousands are a group of their own.
  if (count > 3) out += `<line x1="${5 + (count - 3) * c}" x2="${5 + (count - 3) * c}" y1="5" y2="${bottom}" stroke="${SOFT}" stroke-width="3.5"/>`;
  if (mark !== undefined) out += `<rect x="${5 + (count - 1 - mark) * c}" y="4" width="${c}" height="${bottom - 3}" rx="7" ${GLOW}/>`;
  return svg(count * c + 10, bottom + 5, out, rows.join('; '));
}

function cards({ cards }: CardsFigure): string {
  const tilt = [-4, 3, -2, 5, -3, 2];
  const all = cards.map((value, i) => `<g transform="translate(${32 + i * 58} 41) rotate(${tilt[i % tilt.length]})"><rect x="-23" y="-31" width="46" height="62" rx="9" fill="#fff4d8" stroke="#e0b35a" stroke-width="2.5"/>${text(0, 2, value, 38, 'style="fill:#1b1147"')}</g>`);
  return svg(cards.length * 58 + 6, 82, all.join(''), cards.join(', '));
}

/** Hundreds at the left in rows of three, tens beside them, ones below the tens. */
function blocks({ hundreds, tens, ones }: BlocksFigure): string {
  const side = 50;
  const cut = (x: number, y: number, w: number, h: number, across: number, down: number, fill: string): string => {
    const lines = [...Array.from({ length: across - 1 }, (_, i) => `M${r1(x + ((i + 1) * w) / across)} ${y}v${h}`), ...Array.from({ length: down - 1 }, (_, i) => `M${x} ${r1(y + ((i + 1) * h) / down)}h${w}`)].join('');
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}" stroke="${INK}" stroke-width="1.6"/>${lines ? `<path d="${lines}" stroke="#10164a" stroke-width="0.9" opacity="0.75"/>` : ''}`;
  };
  let out = '';
  for (let i = 0; i < hundreds; i++) out += cut(6 + (i % 3) * (side + 7), 6 + Math.floor(i / 3) * (side + 7), side, side, 10, 10, TONES.a as string);
  const x = 6 + Math.min(3, hundreds) * (side + 7) + (hundreds > 0 ? 8 : 0);
  for (let i = 0; i < tens; i++) out += cut(x + i * 17, 6, 11, side, 1, 10, TONES.b as string);
  for (let i = 0; i < ones; i++) out += cut(x + (i % 5) * 17, side + 14 + Math.floor(i / 5) * 17, 11, 11, 1, 1, '#ff7ab0');
  const wide = Math.max(x + tens * 17, x + Math.min(5, ones) * 17, x);
  const tall = Math.max(6 + Math.ceil(hundreds / 3) * (side + 7), 6 + side, ones > 0 ? side + 14 + Math.ceil(ones / 5) * 17 : 0);
  return svg(wide + 2, tall + 2, out, 'number');
}

/** What is carried stands small above the digit to which it is added: on top, in a subtraction at the lower number. */
function column({ sign, rows, result, carry = '', mark }: ColumnFigure): string {
  const c = 27;
  const count = Math.max(...rows.map((row) => row.length), (result ?? '').length, carry.length, (mark ?? 0) + 1);
  const right = 38 + count * c;
  const at = (place: number): number => right - (place + 0.5) * c;
  const digits = (value: string, y: number, size = 31, more = ''): string =>
    [...value].reverse().map((each, place) => (more && each !== ' ' ? text(at(place), y, each, size, more) : digit(at(place), y, each, size))).join('');
  const last = rows.length - 1;
  const carriedAt = sign === '−' ? last : 0;
  let y = 6;
  let out = '';
  rows.forEach((row, i) => {
    if (carry.trim() && i === carriedAt) {
      out += digits(carry, y + 9, 16, 'style="fill:#ffc56b"');
      y += 17;
    }
    out += digits(row, y + 19);
    if (i === last) out += text(18, y + 18, sign, sign === '·' ? 48 : 28);
    y += 37;
  });
  out += `<line x1="7" x2="${right + 5}" y1="${y + 1}" y2="${y + 1}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  out += digits(result ?? '', y + 24);
  const glow = mark === undefined ? '' : `<rect x="${r1(at(mark) - c / 2 + 1)}" y="3" width="${c - 2}" height="${y + 40}" rx="8" ${GLOW}/>`;
  return svg(right + 12, y + 46, glow + out, `${rows.join(` ${sign} `)} = ${result ?? '?'}`);
}

function division({ dividend, divisor, quotient = '?', steps = [], mark }: DivisionFigure): string {
  const c = 20;
  const head = `${dividend} : ${divisor} = ${quotient}`;
  let out = mark === undefined ? '' : `<rect x="6" y="6" width="${mark * c}" height="36" rx="8" ${GLOW}/>`;
  let x = 6;
  for (const each of head) {
    const w = each === ' ' ? 9 : c;
    out += digit(x + w / 2, 25, each, 30);
    x += w;
  }
  steps.forEach(({ text: value, end }, i) => [...value].forEach((each, k) => (out += digit(6 + (end - value.length + 1.5 + k) * c, 61 + i * 34, each, 30))));
  return svg(x + 6, 48 + steps.length * 34, out, head);
}

/** Where a polygon and its lengths stand in the picture. The tests look whether anything lies on top of anything else. */
export function polygonLayout({ corners, sides }: PolygonFigure): { points: [number, number][]; labels: { x: number; y: number; w: number; h: number; value: string; side: number }[]; width: number; height: number } {
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  // The lengths of a triangle have to be read on a door, too.
  const k = Math.min((corners.length === 3 ? 150 : 200) / (Math.max(...xs) - left), 132 / (Math.max(...ys) - top));
  const points = corners.map(([x, y]): [number, number] => [(x - left) * k, (y - top) * k]);
  const labels = sides.flatMap((value, side) => {
    if (value === '') return [];
    const [ax, ay] = points[side] as [number, number];
    const [bx, by] = points[(side + 1) % points.length] as [number, number];
    const length = Math.hypot(bx - ax, by - ay);
    // Outwards, because the corners run clockwise.
    const [nx, ny] = [(by - ay) / length, (ax - bx) / length];
    // An m is wider than a digit.
    const [w, h] = [[...value].reduce((wide, each) => wide + (each === 'm' ? 17 : 10), 2), 19];
    const far = (Math.abs(nx) * w + Math.abs(ny) * h) / 2 + 6;
    return [{ x: (ax + bx) / 2 + nx * far, y: (ay + by) / 2 + ny * far, w, h, value, side }];
  });
  const all = [...points, ...labels.flatMap(({ x, y, w, h }): [number, number][] => [[x - w / 2, y - h / 2], [x + w / 2, y + h / 2]])];
  const [dx, dy] = [5 - Math.min(...all.map(([x]) => x)), 5 - Math.min(...all.map(([, y]) => y))];
  return {
    points: points.map(([x, y]) => [x + dx, y + dy]),
    labels: labels.map((each) => ({ ...each, x: each.x + dx, y: each.y + dy })),
    width: Math.max(...all.map(([x]) => x)) + dx + 5,
    height: Math.max(...all.map(([, y]) => y)) + dy + 5,
  };
}

/** A right angle the way it is marked at school: an arc with a dot in it. */
function rightAngle(x: number, y: number, from: number, radius: number): string {
  const spot = (degrees: number, r: number): string => `${r1(x + Math.cos((degrees * Math.PI) / 180) * r)} ${r1(y + Math.sin((degrees * Math.PI) / 180) * r)}`;
  const [cx, cy] = spot(from + 45, radius * 0.56).split(' ');
  return `<path d="M${spot(from, radius)}A${radius} ${radius} 0 0 1 ${spot(from + 90, radius)}" fill="none" stroke="#7dffc8" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="3.2" fill="#7dffc8"/>`;
}

function polygon(figure: PolygonFigure): string {
  const { points, labels, width, height } = polygonLayout(figure);
  const at = (i: number): [number, number] => points[(i + points.length) % points.length] as [number, number];
  let out = `<path d="M${points.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z" fill="#5b8cff" fill-opacity="0.32" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>`;
  for (const i of figure.mark ?? []) out += `<line x1="${r1(at(i)[0])}" y1="${r1(at(i)[1])}" x2="${r1(at(i + 1)[0])}" y2="${r1(at(i + 1)[1])}" stroke="#ffd84a" stroke-width="5.5" stroke-linecap="round"/>`;
  for (const i of figure.right ?? []) {
    const [[x, y], [nx, ny]] = [at(i), at(i + 1)];
    out += rightAngle(x, y, (Math.atan2(ny - y, nx - x) * 180) / Math.PI, 19);
  }
  for (const { x, y, value } of labels) out += text(x, y + 0.5, value, 19, value.startsWith('?') ? PINK : '');
  return svg(width, height, out, 'shape');
}

/** Where a straight line that comes from `a` and passes `b` leaves the sheet. */
function edge([ax, ay]: Spot, [bx, by]: Spot): Spot {
  const [dx, dy] = [bx - ax, by - ay];
  const reach = (from: number, step: number): number => (step > 0 ? (98 - from) / step : step < 0 ? (2 - from) / step : Infinity);
  const k = Math.min(reach(ax, dx), reach(ay, dy));
  return [ax + dx * k, ay + dy * k];
}

const distance = ([ax, ay]: Spot, [bx, by]: Spot): number => Math.hypot(bx - ax, by - ay);
/** How far a place is from the stretch between two others. */
function away(from: Spot, a: Spot, b: Spot): number {
  const k = Math.min(1, Math.max(0, ((from[0] - a[0]) * (b[0] - a[0]) + (from[1] - a[1]) * (b[1] - a[1])) / distance(a, b) ** 2));
  return distance(from, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
}

/** Half of the width of a length such as "12 cm"; a single letter counts as a point. */
const halfWidth = (value: string): number => (value.length > 1 ? value.length * 2.3 : 0);

/** Everything on the sheet of 100 by 100, with room for the letters. The tests look whether they can be read. */
export function linesLayout({ lines, points = [], circles = [] }: LinesFigure): { strokes: [Spot, Spot][]; letters: { at: Spot; value: string }[]; marks: { at: Spot; along?: Spot }[] } {
  const strokes = lines.map(({ type, a, b }): [Spot, Spot] => [type === 'line' ? edge(b, a) : a, type === 'segment' ? b : edge(a, b)]);
  const letters: { at: Spot; value: string }[] = [];
  /** The place with the most room around it. The name of a line keeps away from the other lines above all. */
  const put = (value: string, places: readonly Spot[], own?: number, home?: Spot): void => {
    const clear = (spot: Spot): number =>
      Math.min(
        own === undefined ? 9 : 16,
        ...strokes.flatMap(([a, b], i) => (i === own ? [] : [away(spot, a, b)])),
        ...circles.map(({ center, radius }) => Math.abs(distance(spot, center) - radius)),
        ...letters.map(({ at }) => distance(spot, at) - 4),
        ...points.map(({ at }) => distance(spot, at) - (at === home ? 0 : 5)),
        ...spot.flatMap((v) => [v - 2, 98 - v]),
      );
    const room = ([x, y]: Spot): number => Math.min(...[-halfWidth(value), 0, halfWidth(value)].map((dx) => clear([x + dx, y])));
    letters.push({ value, at: places.reduce((best, spot) => (room(spot) > room(best) + 0.2 ? spot : best)) });
  };
  /** On both sides of a stroke, so far from its end. */
  const beside = ([x, y]: Spot, [a, b]: [Spot, Spot], along: number, far = 9): Spot[] => {
    const [ux, uy] = [(b[0] - a[0]) / distance(a, b), (b[1] - a[1]) / distance(a, b)];
    const up = ux < 0 || (ux === 0 && uy > 0) ? -1 : 1;
    return [up, -up].map((side): Spot => [x - ux * along + uy * side * far, y - uy * along - ux * side * far]);
  };
  const nameOf = (value: string, [a, b]: [Spot, Spot]): Spot[] => {
    if (value.length === 1) return [9, 17, 25, 33].flatMap((along) => [...beside(b, [a, b], along, 7.5), ...beside(a, [b, a], along, 7.5)]);
    const length = distance(a, b);
    return [0.5, 0.35, 0.65].flatMap((part) => beside(b, [a, b], length * part, (Math.abs(b[1] - a[1]) * halfWidth(value) + Math.abs(b[0] - a[0]) * 5) / length + 2.5));
  };
  const marks = points.map(({ at }) => {
    const on = strokes.find(([a, b]) => away(at, a, b) < 0.5);
    return on ? { at, along: [on[1][0] - on[0][0], on[1][1] - on[0][1]] as Spot } : { at };
  });
  points.forEach(({ at, name }) => {
    const on = strokes.find(([a, b]) => away(at, a, b) < 0.5);
    const around: Spot[] = [[8, -8], [-8, -8], [8, 8], [-8, 8], [0, -10], [0, 10], [10, 0], [-10, 0]].map(([x, y]) => [at[0] + (x as number), at[1] + (y as number)]);
    put(name, on ? [...beside(at, on, 0), ...around] : around, undefined, at);
  });
  lines.forEach(({ name }, i) => {
    if (name) put(name, nameOf(name, strokes[i] as [Spot, Spot]), i);
  });
  return { strokes, letters, marks };
}

function sheet(figure: LinesFigure): string {
  const { strokes, letters, marks } = linesLayout(figure);
  const s = (n: number): string => r1(n * 2);
  let out = `<rect x="2" y="2" width="196" height="196" rx="10" fill="#171d58" stroke="${FAINT}" stroke-width="2.5"/>`;
  for (const { center, radius } of figure.circles ?? []) out += `<circle cx="${s(center[0])}" cy="${s(center[1])}" r="${s(radius)}" fill="#5b8cff" fill-opacity="0.16" stroke="${INK}" stroke-width="4"/>`;
  strokes.forEach(([a, b], i) => {
    const { tone } = figure.lines[i] as LinesFigure['lines'][number];
    out += `<line x1="${s(a[0])}" y1="${s(a[1])}" x2="${s(b[0])}" y2="${s(b[1])}" stroke="${tone ? (tone === 'a' ? '#7fd8ff' : TONES.b) : INK}" stroke-width="4.6" stroke-linecap="${figure.lines[i]?.type === 'segment' ? 'round' : 'butt'}"/>`;
  });
  for (const { at: [x, y], from } of figure.right ?? []) out += rightAngle(x * 2, y * 2, from, 24);
  for (const { at: [x, y], along } of marks) {
    if (along) {
      const k = 7 / Math.hypot(...along);
      out += `<path d="M${r1(x * 2 - along[1] * k)} ${r1(y * 2 + along[0] * k)}L${r1(x * 2 + along[1] * k)} ${r1(y * 2 - along[0] * k)}" stroke="#ffd84a" stroke-width="4" stroke-linecap="round"/>`;
    } else out += `<path d="M${r1(x * 2 - 6)} ${r1(y * 2 - 6)}l12 12m0 -12l-12 12" stroke="#ffd84a" stroke-width="4" stroke-linecap="round"/>`;
  }
  for (const { at, value } of letters) out += text(at[0] * 2, at[1] * 2, value, value.length > 2 ? 18 : 22);
  return svg(200, 200, out, 'lines');
}

export function figureSvg(figure: Figure, lang: Lang): string {
  const t = (value: Text): string => value[lang];
  switch (figure.kind) {
    case 'bars': {
      const scale = 330 / Math.max(...figure.rows.map((row) => row.segments.reduce((sum, s) => sum + s.size, 0)));
      const labelWidth = figure.rows.some((row) => row.label) ? Math.max(...figure.rows.map((row) => (row.label ? t(row.label).length * 9.5 + 14 : 0))) : 0;
      let y = 8;
      let out = '';
      for (const row of figure.rows) {
        const total = row.segments.reduce((sum, s) => sum + s.size, 0) * scale;
        if (row.total) {
          out += `<path d="M${labelWidth + 2} ${y + 22}v-7h${r1(total - 4)}v7" fill="none" stroke="${SOFT}" stroke-width="2.5"/>`;
          out += text(labelWidth + total / 2, y + 6, row.total, 18);
          y += 26;
        }
        if (row.label) out += `<text x="${labelWidth - 12}" y="${y + 18}" font-size="16" font-weight="700" text-anchor="end" dominant-baseline="central" fill="${INK}">${esc(t(row.label))}</text>`;
        let x = labelWidth;
        for (const segment of row.segments) {
          const w = segment.size * scale;
          const ask = segment.tone === 'ask';
          out += `<rect x="${r1(x + 1.5)}" y="${y}" width="${r1(Math.max(4, w - 3))}" height="36" rx="8" fill="${TONES[segment.tone ?? 'a']}" ${ask ? `fill-opacity="0.28" stroke="${TONES.ask}" stroke-width="2.5" stroke-dasharray="6 5"` : ''}/>`;
          if (segment.label) out += text(x + w / 2, y + 18.5, segment.label, Math.min(19, Math.max(11, (w - 4) / Math.max(1, segment.label.length * 0.6))));
          x += w;
        }
        y += 46;
      }
      return svg(labelWidth + 338, y, out, 'bars');
    }
    case 'dots': {
      const size = figure.groups.reduce((a, b) => a + b, 0) > 24 ? 21 : 27;
      const pad = figure.boxed ? 9 : 4;
      let x = 6;
      let y = 6;
      let line = 0;
      let width = 0;
      const total = figure.groups.reduce((a, b) => a + b, 0);
      const crossedFrom = total - (figure.crossed ?? 0);
      let k = 0;
      let out = '';
      for (const count of figure.groups) {
        const cols = Math.min(5, Math.max(1, count));
        const rows = Math.max(1, Math.ceil(count / 5));
        const w = cols * size + pad * 2;
        const h = rows * size + pad * 2;
        if (x + w > 390 && x > 6) {
          x = 6;
          y += line + 10;
          line = 0;
        }
        if (figure.boxed) out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#232a72" stroke="${FAINT}" stroke-width="2"/>`;
        for (let i = 0; i < count; i++) {
          const cx = x + pad + (i % 5) * size + size / 2;
          const cy = y + pad + Math.floor(i / 5) * size + size / 2;
          out += icon(figure.icon, cx, cy, size - 3);
          if (k >= crossedFrom) out += `<path d="M${r1(cx - size * 0.38)} ${r1(cy - size * 0.38)}l${r1(size * 0.76)} ${r1(size * 0.76)}m0 ${r1(-size * 0.76)}l${r1(-size * 0.76)} ${r1(size * 0.76)}" stroke="#ff4b5c" stroke-width="3.6" stroke-linecap="round"/>`;
          k++;
        }
        x += w + 12;
        width = Math.max(width, x - 12);
        line = Math.max(line, h);
      }
      return svg(width + 6, y + line + 6, out, `${total}`);
    }
    case 'numberline': {
      const w = figure.narrow ? 290 : 420;
      // Long numbers must not be cut off at the ends.
      const left = 24 + 5 * Math.max(0, num(figure.to).length - 5);
      const top = figure.jumps?.length ? 58 : 40;
      const at = (v: number): number => left + ((v - figure.from) / (figure.to - figure.from)) * (w - left * 2);
      let out = `<path d="M6 ${top}H${w - 6}m-9 -6l9 6l-9 6" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
      for (let v = figure.from; v <= figure.to + 1e-9; v += figure.step) {
        const label = figure.labels.includes(v);
        out += `<line x1="${r1(at(v))}" x2="${r1(at(v))}" y1="${top - (label ? 11 : 7)}" y2="${top + (label ? 11 : 7)}" stroke="${label ? INK : SOFT}" stroke-width="${label ? 3 : 2}"/>`;
        if (label) out += text(at(v), top + 26, num(v), 17);
      }
      if (figure.mark !== undefined) {
        const x = at(figure.mark);
        out += `<path d="M${r1(x)} ${top - 9}l-8 -13h16z" fill="#ff5fa2"/>${text(x, top - 32, figure.markLabel ?? '?', 20, 'style="fill:#ff9ac8"')}`;
      }
      if (figure.spot !== undefined) {
        const x = at(figure.spot);
        out += `<path d="M${r1(x)} ${top - 3}l-8 -14h16z" fill="#ff5fa2"/>${text(Math.min(w - 30, Math.max(30, x)), top - 28, num(figure.spot), 20, PINK)}`;
      }
      for (const jump of figure.jumps ?? []) {
        const a = at(jump.from);
        const b = at(jump.to);
        const high = top - 16 - Math.min(26, Math.abs(b - a) * 0.4);
        out += `<path d="M${r1(a)} ${top - 9}Q${r1((a + b) / 2)} ${r1(high - 12)} ${r1(b)} ${top - 9}" fill="none" stroke="#7dffc8" stroke-width="2.8"/><path d="M${r1(b)} ${top - 7}l${b > a ? '-9 -6' : '9 -6'}l${b > a ? '3 9' : '-3 9'}z" fill="#7dffc8"/>`;
        if (jump.label) out += text((a + b) / 2, high - 9, jump.label, 15, 'style="fill:#b9ffe0"');
      }
      return svg(w, top + 42, out, 'number line');
    }
    case 'clock': {
      const r = 66;
      let out = clockFace(r + 6, r + 6, r, figure.hour, figure.minute);
      if (!figure.to) return svg(r * 2 + 12, r * 2 + 12, out, 'clock');
      out += `<path d="M${r * 2 + 20} ${r + 6}h34m-10 -9l10 9l-10 9" fill="none" stroke="#7dffc8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
      out += clockFace(r * 3 + 68, r + 6, r, figure.to.hour, figure.to.minute);
      return svg(r * 4 + 74, r * 2 + 12, out, 'clocks');
    }
    case 'grid': {
      const c = Math.min(28, Math.floor(300 / Math.max(figure.width, figure.height * 1.35)));
      const o = 8;
      let out = `<rect x="${o}" y="${o}" width="${figure.width * c}" height="${figure.height * c}" fill="#171d58"/>`;
      const cell = (x: number, y: number, color: string): string => `<rect x="${o + x * c}" y="${o + y * c}" width="${c}" height="${c}" fill="${color}"/>`;
      for (const [x, y] of figure.cells) out += cell(x, y, '#5b8cff');
      for (const [x, y] of figure.second ?? []) out += cell(x, y, '#ffab3d');
      for (const h of figure.halves ?? []) {
        const x0 = o + h.x * c;
        const y0 = o + h.y * c;
        const corners = { tl: [0, 0, c, 0, 0, c], tr: [0, 0, c, 0, c, c], bl: [0, 0, 0, c, c, c], br: [c, 0, c, c, 0, c] }[h.corner] as number[];
        out += `<path d="M${x0 + (corners[0] as number)} ${y0 + (corners[1] as number)}L${x0 + (corners[2] as number)} ${y0 + (corners[3] as number)}L${x0 + (corners[4] as number)} ${y0 + (corners[5] as number)}Z" fill="#5b8cff"/>`;
      }
      for (let i = 0; i <= figure.width; i++) out += `<line x1="${o + i * c}" x2="${o + i * c}" y1="${o}" y2="${o + figure.height * c}" stroke="#7f8bdb" stroke-width="1" opacity="0.75"/>`;
      for (let i = 0; i <= figure.height; i++) out += `<line y1="${o + i * c}" y2="${o + i * c}" x1="${o}" x2="${o + figure.width * c}" stroke="#7f8bdb" stroke-width="1" opacity="0.75"/>`;
      if (figure.outline) {
        const has = new Set(figure.cells.map(([x, y]) => `${x},${y}`));
        for (const [x, y] of figure.cells) {
          const x0 = o + x * c;
          const y0 = o + y * c;
          const edge = (dx: number, dy: number, x1: number, y1: number, x2: number, y2: number): void => {
            if (!has.has(`${x + dx},${y + dy}`)) out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffd84a" stroke-width="4.5" stroke-linecap="round"/><circle cx="${x1}" cy="${y1}" r="3.4" fill="#fff"/><circle cx="${x2}" cy="${y2}" r="3.4" fill="#fff"/>`;
          };
          edge(0, -1, x0, y0, x0 + c, y0);
          edge(0, 1, x0, y0 + c, x0 + c, y0 + c);
          edge(-1, 0, x0, y0, x0, y0 + c);
          edge(1, 0, x0 + c, y0, x0 + c, y0 + c);
        }
      }
      if (figure.axis !== undefined) out += `<line x1="${o + figure.axis * c}" x2="${o + figure.axis * c}" y1="1" y2="${o * 2 + figure.height * c - 1}" stroke="#ff7ad9" stroke-width="3" stroke-dasharray="7 5"/>`;
      return svg(figure.width * c + o * 2, figure.height * c + o * 2, out, 'grid');
    }
    case 'shape': {
      const s = 52;
      const turn = figure.rotate ?? 0;
      let out = `<g transform="translate(75 75) rotate(${turn})"><path d="${shapePath(figure.shape)}" transform="scale(${s})" fill="#5b8cff" fill-opacity="0.85" stroke="${INK}" stroke-width="${3.4 / s}" stroke-linejoin="round"/>`;
      if (figure.axis) out += `<line y1="-70" y2="70" stroke="#ff7ad9" stroke-width="3" stroke-dasharray="7 5"/>`;
      out += '</g>';
      (figure.sides ?? []).forEach((side, i, all) => {
        const a = (i / all.length) * Math.PI * 2 + (turn * Math.PI) / 180;
        out += text(75 + Math.sin(a) * 63, 75 - Math.cos(a) * 63, side, 14);
      });
      return svg(150, 150, out, figure.shape);
    }
    case 'cubes': {
      const h = figure.heights;
      const rows = h.length;
      const cols = Math.max(...h.map((row) => row.length));
      const a = 30;
      const dx = a * 0.866;
      const dy = a * 0.5;
      const top = Math.max(...h.flat());
      const ox = rows * dx + 6;
      const oy = top * a + 8;
      let out = '';
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const height = (h[y] as number[])[x] ?? 0;
          for (let z = 0; z < height; z++) {
            const px = ox + (x - y) * dx;
            const py = oy + (x + y) * dy - z * a;
            out += `<g stroke="#10164a" stroke-width="1.8" stroke-linejoin="round"><path d="M${r1(px)} ${r1(py - a)}l${r1(dx)} ${dy}l${r1(-dx)} ${dy}l${r1(-dx)} ${-dy}z" fill="#ffd98a"/><path d="M${r1(px - dx)} ${r1(py - a + dy)}l${r1(dx)} ${dy}v${a}l${r1(-dx)} ${-dy}z" fill="#e8973d"/><path d="M${r1(px + dx)} ${r1(py - a + dy)}l${r1(-dx)} ${dy}v${a}l${r1(dx)} ${-dy}z" fill="#b5622a"/></g>`;
          }
        }
      }
      return svg((rows + cols) * dx + 12, oy + (rows + cols) * dy + 6, out, 'cubes');
    }
    case 'fraction': {
      const { parts, filled, uneven } = figure;
      let out = '';
      if (figure.form === 'circle') {
        const r = 56;
        const widths = Array.from({ length: parts }, (_, i) => (uneven ? 0.5 + ((i * 7) % 5) * 0.32 : 1));
        const sum = widths.reduce((p, q) => p + q, 0);
        let angle = 0;
        widths.forEach((w, i) => {
          const next = angle + (w / sum) * Math.PI * 2;
          const large = next - angle > Math.PI ? 1 : 0;
          const end = Math.min(next, angle + Math.PI * 2 - 1e-4);
          out += `<path d="M62 62L${r1(62 + Math.sin(angle) * r)} ${r1(62 - Math.cos(angle) * r)}A${r} ${r} 0 ${large} 1 ${r1(62 + Math.sin(end) * r)} ${r1(62 - Math.cos(end) * r)}Z" fill="${i < filled ? '#ffab3d' : '#232a72'}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
          angle = next;
        });
        return svg(124, 124, out, 'fraction');
      }
      if (figure.form === 'bar') {
        const w = 190;
        const widths = Array.from({ length: parts }, (_, i) => (uneven ? 0.45 + ((i * 7) % 5) * 0.35 : 1));
        const sum = widths.reduce((p, q) => p + q, 0);
        let x = 5;
        widths.forEach((k, i) => {
          const s = (k / sum) * w;
          out += `<rect x="${r1(x)}" y="5" width="${r1(s)}" height="62" fill="${i < filled ? '#ffab3d' : '#232a72'}" stroke="${INK}" stroke-width="3"/>`;
          x += s;
        });
        return svg(w + 10, 72, out, 'fraction');
      }
      const cols = parts % 4 === 0 && parts > 4 ? 4 : parts % 3 === 0 && parts > 3 ? 3 : Math.ceil(Math.sqrt(parts));
      const rows = Math.ceil(parts / cols);
      const c = 34;
      for (let i = 0; i < parts; i++) out += `<rect x="${5 + (i % cols) * c}" y="${5 + Math.floor(i / cols) * c}" width="${c}" height="${c}" fill="${i < filled ? '#ffab3d' : '#232a72'}" stroke="${INK}" stroke-width="3"/>`;
      return svg(cols * c + 10, rows * c + 10, out, 'fraction');
    }
    case 'chart': {
      const w = Math.max(300, figure.bars.length * 72 + 60);
      const top = Math.max(...figure.bars.map((b) => b.value));
      const lines = Math.ceil(top / figure.step);
      const high = 132;
      const y = (v: number): number => 26 + high - (v / (lines * figure.step)) * high;
      let out = `<text x="6" y="11" font-size="13" font-weight="700" fill="${SOFT}">${esc(t(figure.unit))}</text>`;
      for (let i = 0; i <= lines; i++) {
        const v = i * figure.step;
        out += `<line x1="40" x2="${w - 6}" y1="${r1(y(v))}" y2="${r1(y(v))}" stroke="${i === 0 ? INK : FAINT}" stroke-width="${i === 0 ? 2.5 : 1.5}"/><text x="34" y="${r1(y(v))}" font-size="13" font-weight="700" text-anchor="end" dominant-baseline="central" fill="${INK}">${v}</text>`;
      }
      const slot = (w - 50) / figure.bars.length;
      const colors = ['#5b8cff', '#ffab3d', '#ff7ab0', '#6fd3a0', '#b48cff'];
      figure.bars.forEach((bar, i) => {
        const x = 44 + slot * i + slot * 0.2;
        out += `<rect x="${r1(x)}" y="${r1(y(bar.value))}" width="${r1(slot * 0.6)}" height="${r1(y(0) - y(bar.value))}" rx="4" fill="${colors[i % colors.length]}"/>`;
        out += text(x + slot * 0.3, 26 + high + 15, t(bar.label), 14);
      });
      return svg(w, high + 52, out, 'chart');
    }
    case 'table': {
      const rows = [figure.head.map(t), ...figure.rows.map((row) => row.map((c) => (typeof c === 'string' ? c : t(c))))];
      const [least, letter, edges] = figure.dense ? [36, 9, 12] : figure.head.length > 3 ? [50, 8.8, 15] : [56, 9, 22];
      const widths = figure.head.map((_, i) => Math.max(least, ...rows.map((row) => (row[i] ?? '').length * letter + edges)));
      const full = widths.reduce((a, b) => a + b, 0);
      let out = '';
      rows.forEach((row, j) => {
        let x = 4;
        row.forEach((value, i) => {
          const w = widths[i] as number;
          out += `<rect x="${x}" y="${4 + j * 30}" width="${w}" height="30" fill="${j === 0 ? '#343d96' : '#1b2162'}" stroke="${FAINT}" stroke-width="1.5"/>${text(x + w / 2, 19.5 + j * 30, value, 15)}`;
          x += w;
        });
      });
      return svg(full + 8, rows.length * 30 + 8, out, 'table');
    }
    case 'pattern': {
      const c = 20;
      let x = 8;
      let out = '';
      const tall = Math.max(...figure.members.flatMap((m) => m.map(([, y]) => y))) + 1;
      figure.members.forEach((member, i) => {
        const w = (Math.max(...member.map(([a]) => a)) + 1) * c;
        const low = Math.max(...member.map(([, y]) => y)) + 1;
        for (const [a, b] of member) {
          const cx = x + a * c + c / 2;
          const cy = 8 + (b + tall - low) * c + c / 2;
          out += figure.icon === 'square' ? `<rect x="${r1(cx - c / 2 + 1)}" y="${r1(cy - c / 2 + 1)}" width="${c - 2}" height="${c - 2}" rx="3" fill="#5b8cff" stroke="${INK}" stroke-width="1.5"/>` : icon(figure.icon, cx, cy, c - 1);
        }
        out += text(x + w / 2, 8 + tall * c + 14, `${i + 1}.`, 15, `style="fill:${SOFT}"`);
        x += w + 24;
      });
      if (figure.ask) {
        out += `<rect x="${x}" y="${8 + (tall * c - 44) / 2}" width="44" height="44" rx="10" fill="none" stroke="#ff5fa2" stroke-width="3" stroke-dasharray="6 5"/>${text(x + 22, 8 + (tall * c) / 2, '?', 26, 'style="fill:#ff9ac8"')}`;
        x += 68;
      }
      return svg(x - 10, tall * c + 34, out, 'pattern');
    }
    case 'expr': {
      const size = 27;
      const cw = size * 0.58;
      const longest = Math.max(...figure.lines.map((l) => l.text.length));
      const w = longest * cw + 28;
      let out = '';
      figure.lines.forEach((line, i) => {
        const y = 24 + i * 40;
        if (line.mark) {
          const [a, b] = line.mark;
          out += `<rect x="${r1(14 + a * cw - 4)}" y="${y - 18}" width="${r1((b - a) * cw + 8)}" height="35" rx="9" fill="#ffab3d" fill-opacity="0.3" stroke="#ffab3d" stroke-width="2.5"/>`;
        }
        [...line.text].forEach((ch, k) => {
          const x = 14 + (k + 0.5) * cw;
          if (ch === '□') out += `<rect x="${r1(x - 11)}" y="${y - 12}" width="22" height="23" rx="5" fill="${TONES.ask}" fill-opacity="0.2" stroke="${TONES.ask}" stroke-width="2.5" stroke-dasharray="5 3.5"/>`;
          else if (ch !== ' ' && ch !== '\u00a0') out += text(x, y, ch, size);
        });
      });
      return svg(w, figure.lines.length * 40 + 8, out, figure.lines.map((l) => l.text).join('; '));
    }
    case 'paper': {
      // On a page `paperNode` sets these lines as text that can wrap; this is the picture of them.
      const w = Math.max(...figure.lines.map((line) => line.length)) * 14 + 28;
      const lines = figure.lines.map((line, i) => {
        const parts = line.split('*').map((part, k) => `<tspan${k % 2 ? ` fill="${TONES.b}"` : ''}>${esc(part.replace(/_/g, '●'))}</tspan>`);
        return `<text x="${r1(w / 2)}" y="${24 + i * 36}" font-size="24" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${INK}">${parts.join('')}</text>`;
      });
      return svg(w, figure.lines.length * 36 + 12, lines.join(''), figure.lines.join('; ').replace(/\*/g, ''));
    }
    case 'places':
      return places(figure, lang);
    case 'cards':
      return cards(figure);
    case 'blocks':
      return blocks(figure);
    case 'column':
      return column(figure);
    case 'division':
      return division(figure);
    case 'polygon':
      return polygon(figure);
    case 'lines':
      return sheet(figure);
  }
}
