import type { Figure, Lang, ShapeName, Text } from '../learn/types';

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
      const w = 420;
      const left = 24;
      const top = figure.jumps?.length ? 58 : 40;
      const at = (v: number): number => left + ((v - figure.from) / (figure.to - figure.from)) * (w - left * 2);
      let out = `<path d="M6 ${top}H${w - 6}m-9 -6l9 6l-9 6" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
      for (let v = figure.from; v <= figure.to + 1e-9; v += figure.step) {
        const label = figure.labels.includes(v);
        out += `<line x1="${r1(at(v))}" x2="${r1(at(v))}" y1="${top - (label ? 11 : 7)}" y2="${top + (label ? 11 : 7)}" stroke="${label ? INK : SOFT}" stroke-width="${label ? 3 : 2}"/>`;
        if (label) out += text(at(v), top + 26, String(v), 17);
      }
      if (figure.mark !== undefined) {
        const x = at(figure.mark);
        out += `<path d="M${r1(x)} ${top - 9}l-8 -13h16z" fill="#ff5fa2"/>${text(x, top - 32, figure.markLabel ?? '?', 20, 'style="fill:#ff9ac8"')}`;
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
      const widths = figure.head.map((_, i) => Math.max(56, ...rows.map((row) => (row[i] ?? '').length * 9 + 22)));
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
  }
}
