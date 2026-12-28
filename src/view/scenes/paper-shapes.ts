import type { Random } from '../../core/rng';

/**
 * The lines along which everything in the paper forest is cut out: trees, hills, grass, animals. Pure
 * numbers, in units, with the foot of a figure at y = 0. All lines run counter-clockwise around the paper.
 */

export type Place = readonly [x: number, y: number];
export type Line = readonly Place[];
/** A place on a line. A third number makes a corner there; everywhere else the scissors go round. */
export type Dot = readonly [x: number, y: number, corner?: 1];

const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------- drawing

/** A closed line through places. `fine`: pieces between two of them. */
export function cut(dots: readonly Dot[], fine = 4): Place[] {
  const n = dots.length;
  const at = (i: number): Dot => dots[(i + n) % n] as Dot;
  const out: Place[] = [];
  for (let i = 0; i < n; i++) {
    const [p, q] = [at(i), at(i + 1)];
    out.push([p[0], p[1]]);
    if (p[2] && q[2]) continue;
    const [before, after] = [p[2] ? p : at(i - 1), q[2] ? q : at(i + 2)];
    for (let k = 1; k < fine; k++) {
      const t = k / fine;
      const mix = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([mix(before[0], p[0], q[0], after[0]), mix(before[1], p[1], q[1], after[1])]);
    }
  }
  return out;
}

export const moved = (line: Line, dx: number, dy: number, kx = 1, ky = kx): Place[] => {
  const out = line.map(([x, y]): Place => [x * kx + dx, y * ky + dy]);
  return kx * ky < 0 ? out.reverse() : out;
};

/** The same shape turned around (0, 0). */
export const turned = (line: Line, a: number): Place[] => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return line.map(([x, y]): Place => [x * c - y * s, x * s + y * c]);
};

/** A shape that is the same on both sides: only its right half is given, from the bottom to the top. */
export const both = (half: readonly Dot[]): Dot[] => [...half, ...half.filter(([x]) => Math.abs(x) > 1e-6).map(([x, y, c]): Dot => (c ? [-x, y, c] : [-x, y])).reverse()];

export const circle = (x: number, y: number, r: number, n = 14, squash = 1): Place[] => Array.from({ length: n }, (_, i): Place => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r * squash]);

/** Highest and widest places. */
function sizeOf(line: Line): { left: number; right: number; low: number; high: number } {
  const xs = line.map(([x]) => x);
  const ys = line.map(([, y]) => y);
  return { left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) };
}

// ------------------------------------------------------------------------------ signs

export const star = (r: number, points = 5, sharp = 0.45, x = 0, y = 0, turn = 0): Place[] =>
  Array.from({ length: points * 2 }, (_, i): Place => {
    const a = Math.PI / 2 + turn + (i / (points * 2)) * TAU;
    const w = i % 2 ? r * sharp : r;
    return [x + Math.cos(a) * w, y + Math.sin(a) * w];
  });

/** A waning moon, its horns to the right. */
export const crescent = (r: number, x = 0, y = 0, n = 14): Place[] => {
  const out: Place[] = [];
  const open = 0.9;
  for (let i = 0; i <= n; i++) {
    const a = open + (i / n) * (TAU - 2 * open);
    out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  const [hx, hy] = [Math.cos(open) * r, Math.sin(open) * r];
  const c = 0.42 * r;
  const inner = Math.hypot(hx - c, hy);
  const from = Math.atan2(-hy, hx - c);
  for (let i = 1; i < n; i++) {
    const a = from - (i / n) * (TAU + 2 * from);
    out.push([x + c + Math.cos(a) * inner, y + Math.sin(a) * inner]);
  }
  return out;
};

export const heart = (r: number, x = 0, y = 0): Place[] => moved(cut(both([[0, -1, 1], [0.55, -0.45], [0.98, 0.18], [0.82, 0.78], [0.42, 0.86], [0, 0.5, 1]]), 4), x, y, r);

/** A leaf that stands on its stem: `long` high and `wide` across. */
export const leaf = (long: number, wide: number, teeth = 0): Place[] => {
  const side = (s: 1 | -1): Place[] =>
    Array.from({ length: 9 + teeth * 2 }, (_, i, all = 9 + teeth * 2): Place => {
      const t = (i + 1) / (all + 1);
      const saw = teeth ? (i % 2 ? 1 : 0.84) : 1;
      return [s * wide * 0.5 * Math.sin(Math.PI * t ** 0.85) ** 0.9 * saw, long * (0.08 + 0.92 * t)];
    });
  return [[wide * 0.035, 0], ...side(1), [0, long], ...side(-1).reverse(), [-wide * 0.035, 0]];
};

/** A bat with open wings, seen from the front, `w` from wing to wing. */
export const bat = (w: number, x = 0, y = 0): Place[] =>
  moved(cut(both([[0, -0.42, 1], [0.24, -0.08], [0.46, -0.26, 1], [0.62, -0.03], [0.86, -0.24, 1], [0.86, 0.02], [1, 0.32, 1], [0.52, 0.4], [0.13, 0.2, 1], [0.18, 0.5, 1], [0, 0.29]]), 4), x, y, w / 2);

/** Drops, petals: pointed at (0, 0), round at the top. */
export const petal = (long: number, wide: number, fine = 3): Place[] => cut(both([[0, 0, 1], [wide * 0.36, long * 0.42], [wide * 0.5, long * 0.74], [wide * 0.3, long * 0.96], [0, long]]), fine);

// ------------------------------------------------------------------------------- plants

/** A crown like a cloud: round bumps with corners between them. The middle is at (0, y). */
export function puff(w: number, h: number, bumps: number, rng: Random, y = 0, deep = 0.16): Place[] {
  const dots: Dot[] = [];
  const turn = rng.range(0, 1);
  for (let i = 0; i < bumps; i++) {
    const at = (k: number, r: number): [number, number] => {
      const a = ((i + k + turn) / bumps) * TAU;
      return [(Math.cos(a) * w * r) / 2, y + (Math.sin(a) * h * r) / 2];
    };
    const large = rng.range(0.96, 1.1);
    dots.push([...at(0, 1 - deep), 1], [...at(0.22, large * 0.97)], [...at(0.5, large * 1.04)], [...at(0.78, large * 0.97)]);
  }
  return cut(dots, 2);
}

/** A cloud with a flat foot at y = 0. */
export function cloud(w: number, h: number, bumps: number, rng: Random): Place[] {
  const sizes = Array.from({ length: bumps }, () => rng.range(0.7, 1.3));
  const all = sizes.reduce((a, b) => a + b, 0);
  let run = 0;
  const edge = [0, ...sizes.map((size) => (run += size) / all)].map((t): Place => [(w / 2) * Math.cos(t * Math.PI), h * 0.8 * Math.sin(t * Math.PI) ** 0.75]);
  const dots: Dot[] = [];
  for (let i = 0; i < bumps; i++) {
    const [p, q] = [edge[i] as Place, edge[i + 1] as Place];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const bulge = (t: number, k: number): Dot => [p[0] + dx * t + dy * k, Math.max(0, p[1] + dy * t - dx * k)];
    dots.push([p[0], p[1], 1], bulge(0.18, 0.26), bulge(0.5, 0.36), bulge(0.82, 0.26));
  }
  dots.push([-w / 2, 0, 1]);
  return cut(dots, 2);
}

/** A spruce on a short trunk: tiers with drooping tips. */
export function spruce(w: number, h: number, tiers: number, trunk = 0.12, rng?: Random): Place[] {
  const dots: Dot[] = [[w * 0.055, 0, 1], [w * 0.05, h * trunk, 1]];
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const wide = (w / 2) * (1 - t) ** 0.86 * (rng?.range(0.93, 1.07) ?? 1);
    const y = h * (trunk + (1 - trunk) * t);
    const next = h * (trunk + (1 - trunk) * ((i + 1) / tiers));
    if (i === tiers - 1) dots.push([wide, y - h * 0.018, 1], [wide * 0.4, y + (next - y) * 0.36], [0, h, 1]);
    else dots.push([wide, y - h * 0.022, 1], [wide * 0.62, y + (next - y) * 0.42], [(w / 2) * (1 - (i + 1) / tiers) ** 0.86 * 0.5, next, 1]);
  }
  return cut(both(dots), 2);
}

/** A slim tree like a flame. */
export const poplar = (w: number, h: number, trunk = 0.1): Place[] => cut(both([[w * 0.09, 0, 1], [w * 0.08, h * trunk, 1], [w * 0.36, h * (trunk + 0.05)], [w * 0.5, h * 0.34], [w * 0.44, h * 0.62], [w * 0.22, h * 0.87], [0, h, 1]]), 4);

/** A trunk that grows wider at its foot, with stumps of branches; `h` high. */
export function trunk(r: number, h: number, rng: Random): Place[] {
  const dots: Dot[] = [[r * 1.7, 0, 1], [r * 1.12, h * 0.035], [r * 0.98, h * 0.12]];
  const add = (side: 1 | -1): Dot[] => {
    const list: Dot[] = [];
    for (let y = h * 0.24; y < h * 0.86; y += h * rng.range(0.16, 0.24)) list.push([side * r * rng.range(0.86, 1.05), y]);
    return list;
  };
  const left = add(-1);
  return cut([...dots, ...add(1), [r * 0.8, h, 1], [-r * 0.8, h, 1], ...left.reverse(), ...dots.map(([x, y, c]): Dot => (c ? [-x, y, c] : [-x, y])).reverse()], 3);
}

/** A row of grass from x0 to x1, its blades between `low` and `high`. */
export function grass(x0: number, x1: number, low: number, high: number, gap: number, rng: Random): Place[] {
  const out: Place[] = [[x0, 0], [x1, 0]];
  let x = x1;
  while (x > x0 + gap * 0.6) {
    const wide = Math.min(x - x0, gap * rng.range(0.7, 1.35));
    const tall = rng.range(low, high);
    const lean = rng.range(-0.8, 0.8) * wide;
    const foot = low * 0.32;
    out.push([x, foot], [x - wide * 0.2 + lean * 0.35, foot + (tall - foot) * 0.55], [x - wide * 0.5 + lean, tall], [x - wide * 0.62 + lean * 0.3, foot + (tall - foot) * 0.5]);
    x -= wide;
  }
  out.push([x0, low * 0.32]);
  return out;
}

/** What can stand on the ridge of a hill. Every sign goes from right to left, its foot on the ridge. */
export type Feature = 'spruce' | 'tree' | 'house' | 'church' | 'fence' | 'mill' | 'tent' | 'post';

function feature(kind: Feature, size: number): Place[] {
  const s = size;
  switch (kind) {
    case 'spruce':
      return [[0.06, 0], [0.06, 0.12], [0.42, 0.1], [0.2, 0.42], [0.32, 0.4], [0.13, 0.7], [0.2, 0.68], [0, 1.1], [-0.2, 0.68], [-0.13, 0.7], [-0.32, 0.4], [-0.2, 0.42], [-0.42, 0.1], [-0.06, 0.12], [-0.06, 0]].map(([x, y]): Place => [(x as number) * s, (y as number) * s]);
    case 'tree':
      return [[0.05, 0], [0.045, 0.3], [0.3, 0.32], [0.42, 0.52], [0.36, 0.76], [0.2, 0.93], [0, 1], [-0.2, 0.93], [-0.38, 0.76], [-0.42, 0.52], [-0.28, 0.32], [-0.045, 0.3], [-0.05, 0]].map(([x, y]): Place => [(x as number) * s, (y as number) * s]);
    case 'house':
      return [[0.5, 0], [0.5, 0.45], [0.62, 0.42], [0.3, 0.74], [0.3, 0.98], [0.16, 0.98], [0.16, 0.86], [0, 1], [-0.62, 0.42], [-0.5, 0.45], [-0.5, 0]].map(([x, y]): Place => [(x as number) * s, (y as number) * s]);
    case 'church':
      return [[0.8, 0], [0.8, 0.5], [0.45, 0.85], [0.16, 0.85], [0.16, 1.15], [0.24, 1.22], [0.12, 1.42], [0.03, 1.55], [0.03, 1.85], [-0.03, 1.85], [-0.03, 1.55], [-0.12, 1.42], [-0.24, 1.22], [-0.16, 1.15], [-0.16, 0]].map(([x, y]): Place => [(x as number) * s, (y as number) * s]);
    case 'mill':
      return [[0.3, 0], [0.2, 0.62], [0.68, 1.02], [0.6, 1.12], [0.1, 0.8], [0.34, 1.36], [0.22, 1.4], [0, 0.86], [-0.46, 1.2], [-0.54, 1.1], [-0.12, 0.76], [-0.66, 0.5], [-0.6, 0.4], [-0.16, 0.62], [-0.3, 0]].map(([x, y]): Place => [(x as number) * s, (y as number) * s]);
    case 'tent':
      return [[0.6, 0], [0.56, 0.42], [0.68, 0.46], [0.3, 0.7], [0.03, 1], [0.03, 1.2], [0.24, 1.12], [0.03, 1.05], [-0.03, 1], [-0.3, 0.7], [-0.68, 0.46], [-0.56, 0.42], [-0.6, 0]].map(([x, y]): Place => [(x as number) * s, (y as number) * s]);
    case 'fence': {
      const out: Place[] = [];
      for (let i = 0; i < 6; i++) {
        const x = (0.9 - i * 0.36) * s;
        out.push([x, 0.18 * s], [x, 0.5 * s], [x - 0.07 * s, 0.6 * s], [x - 0.14 * s, 0.5 * s], [x - 0.14 * s, 0.18 * s]);
      }
      return [[0.9 * s, 0], ...out, [-1.04 * s, 0]];
    }
    case 'post':
      return [[0.05, 0], [0.05, 0.7], [0.4, 0.74], [0.4, 0.94], [-0.3, 0.98], [-0.05, 1.12], [-0.05, 0]].map(([x, y]): Place => [(x as number) * s, (y as number) * s]);
  }
}

/** A hill from x0 to x1 whose ridge follows `top`, with houses and trees cut out of the same sheet. */
export function hill(x0: number, x1: number, top: (x: number) => number, features: readonly { x: number; kind: Feature; size: number }[] = [], step = 4): Place[] {
  const out: Place[] = [[x0, 0], [x1, 0]];
  const signs = features
    .map(({ x, kind, size }) => {
      const line = feature(kind, size);
      const { left, right } = sizeOf(line);
      const y = Math.min(top(x + right * 0.8), top(x + left * 0.8), top(x)) - 0.05;
      return { line: line.map(([a, b]): Place => [a + x, b + y]), from: x + right, to: x + left };
    })
    .sort((a, b) => b.from - a.from);
  let k = 0;
  let x = x1;
  while (x > x0) {
    const sign = signs[k];
    if (sign && sign.from > x - step) {
      // Two of them that would stand in one another: only the first.
      if (sign.from <= x && sign.to > x0) {
        out.push([sign.from, top(sign.from)], ...sign.line);
        x = sign.to;
      }
      k++;
      continue;
    }
    out.push([x, top(x)]);
    x -= step;
  }
  out.push([x0, top(x0)]);
  return out;
}

// ------------------------------------------------------------------------------ animals

/** All of them look to the right. */
export const FOX = cut([
  [-1.2, 1.3], [-2.5, 1.35], [-3.6, 0.9], [-5.4, 0.7], [-7.4, 1.5], [-8.9, 3, 1], [-7.6, 3.6], [-5.6, 3.7], [-3.9, 3.1], [-2.6, 2.9],
  [-1.7, 3.2], [0.2, 3], [1.9, 3.2], [2.9, 3.9], [3, 5.3, 1], [3.7, 4.5], [4.1, 5.35, 1], [4.6, 4.15], [5.4, 3.45], [6.5, 2.95, 1], [5.6, 2.5], [4.6, 2.35], [3.9, 1.7], [2.7, 1.25], [1, 1.2],
].map((d) => d as unknown as Dot).reverse());
export const FOX_LEG = cut([[-0.45, 0, 1], [0.1, 0, 1], [0.12, -1.1], [0.52, -2.2], [0.75, -2.35, 1], [0.05, -2.4, 1], [-0.25, -1.3]].map((d) => d as unknown as Dot).reverse());

export const DEER = cut([
  [-3.4, 3.6], [-4.1, 4.5], [-4.7, 5.2, 1], [-3.9, 5.3], [-3.2, 5.6], [-1.4, 5.5], [0.8, 5.4], [2, 5.9], [2.9, 7.4], [3.2, 8.5], [2.6, 9.2, 1], [3.5, 9.05], [3.55, 9.6], [2.5, 10.8], [2, 12.4, 1], [2.9, 11.1], [3.05, 11.9], [2.9, 13.3, 1], [3.6, 11.6], [4.4, 12.6, 1], [4, 10.9], [4.05, 9.5], [4.9, 9.2], [6, 8.3], [6.1, 7.85], [5.2, 7.7], [4.4, 7.6], [4, 6.4], [3.5, 4.6], [2.3, 3.6], [0, 3.3], [-2, 3.2],
].map((d) => d as unknown as Dot).reverse());
export const DEER_LEG = cut([[-0.55, 0, 1], [0.5, 0, 1], [0.32, -1.7], [0.2, -3.4], [0.42, -4, 1], [-0.22, -4, 1], [-0.1, -2.2], [-0.36, -1.4]].map((d) => d as unknown as Dot).reverse());

export const HEDGEHOG = cut([
  [-2.6, 0, 1], [2.1, 0, 1], [3.2, 0.42], [4, 0.72], [4.2, 1.05], [3.3, 1.42], [2.7, 1.9, 1], [2.75, 2.5, 1], [2.1, 2.3, 1], [1.95, 3.05, 1], [1.2, 2.75, 1], [0.8, 3.55, 1], [0.1, 3.05, 1], [-0.5, 3.75, 1], [-1, 3, 1], [-1.8, 3.5, 1], [-2, 2.7, 1], [-2.9, 2.9, 1], [-2.75, 2.1, 1], [-3.6, 2, 1], [-3.1, 1.35, 1], [-3.8, 0.95, 1], [-3.1, 0.6, 1],
]);

export const SNAIL = cut([[-3.4, 0, 1], [2.6, 0, 1], [3.3, 0.5], [3.4, 1.6], [3.9, 2.9, 1], [3.6, 2.95, 1], [3.15, 1.9], [2.8, 2.9, 1], [2.5, 2.85, 1], [2.55, 1.6], [2, 1.05, 1], [1.7, 1.9], [0.6, 3.1], [-0.8, 3.3], [-2, 2.4], [-2.1, 1.1, 1], [-2.7, 0.55]]);

/** An owl that sits on a branch at y = 0, seen from the front. */
export const OWL = cut(both([[0.5, 0, 1], [0.9, 0.25], [1.18, 1], [1.12, 1.8], [0.98, 2.3], [0.98, 2.95, 1], [0.5, 2.66], [0, 2.6]]), 4);

/** A round rabbit in the middle of a leap, its ears up. Its middle is at (0, 0). */
export const RABBIT = cut([
  [-2.4, -2.25, 1], [-1.3, -2.5], [0.1, -2], [1.2, -1.95], [2, -2.45], [2.7, -2.3, 1], [2.75, -1.6], [2.35, -0.9], [2.8, -0.35], [3.6, 0], [3.95, 0.6], [3.65, 1.3], [2.95, 1.85], [2.35, 2.1],
  [2.35, 3.4], [2.1, 5], [1.5, 5.8], [1, 5.2], [1, 3.6], [1.25, 2.2, 1], [0.6, 3.3], [-0.3, 4.8], [-1, 5.3], [-1.35, 4.6], [-0.75, 3.2], [0, 2.1],
  [-1, 2], [-2.2, 1.45], [-2.95, 0.4], [-3.5, 0.75], [-4.05, 0.3], [-3.85, -0.4], [-3.2, -0.6, 1], [-3.05, -1.4], [-3.2, -1.9],
]);

/**
 * Head and neck of a wolf that looks to the right, without its lower jaw. In the space of the way: its nose
 * ends a little to the right of the middle, y = 0 is the middle of the snout, everything behind x = -12 is outside.
 */
export const WOLF = cut([
  [-14.6, -1.5], [-12, -1.05], [-10.6, -1.1, 1], [-9.9, -2.1, 1], [-9.2, -1.1, 1], [-7.9, -1.1, 1], [-7.2, -1.9, 1], [-6.5, -1.1, 1], [-5.2, -1.1, 1], [-4.5, -1.9, 1], [-3.8, -1.1, 1], [-2.6, -1.1, 1], [-1.9, -1.9, 1], [-1.2, -1.1, 1], [-0.1, -1.1, 1], [0.7, -2.7, 1], [1.5, -1.05, 1],
  [2.5, -0.8], [3.4, 0], [3.7, 1.2], [3.1, 2.3], [1.7, 2.5], [0.4, 2.05], [-3, 2], [-7, 2.2], [-10, 2.45], [-12, 2.95], [-13.4, 4.9], [-14.2, 6.6], [-14.3, 9.6], [-15.3, 13.4, 1], [-17.4, 9.6], [-18.5, 7.8, 1], [-19.6, 10.2], [-21.6, 12.4, 1], [-21.9, 8.2],
  [-24, 6.6, 1], [-23.6, 5, 1], [-27, 4, 1], [-26, 2.2, 1], [-30, 0.2, 1], [-28.6, -1.6, 1], [-33, -5, 1], [-31, -6.4, 1], [-36, -13, 1], [-22, -15, 1], [-19.4, -8], [-17, -3.6],
]);
/** His lower jaw. y = 0 is its middle. */
export const WOLF_JAW = cut([
  [-20, -6], [-15, -3.9], [-10, -2.7], [-5, -2.2], [0, -1.9], [1.7, -1.3], [2.5, -0.2], [1.9, 0.8], [1.1, 0.95, 1], [0.3, 2.1, 1], [-0.5, 0.95, 1], [-1.9, 0.95, 1], [-2.6, 1.8, 1], [-3.3, 0.95, 1], [-4.6, 0.95, 1], [-5.3, 1.8, 1], [-6, 0.95, 1], [-7.3, 0.95, 1], [-8, 1.8, 1], [-8.7, 0.95, 1], [-10.4, 0.95, 1], [-11, 1.6, 1], [-11.6, 0.9, 1], [-14.6, 0.5], [-18, -0.8, 1],
]);

/** Head of a dragon with an open mouth, about 7 long. Its neck ends at the left. */
export const DRAGON = cut([
  [-2.4, -1.2, 1], [-0.4, -1.5], [1.2, -1.75], [2.7, -1.6], [3, -1.05, 1], [1.8, -0.95], [0.9, -0.55, 1], [2, -0.4], [3.3, -0.35], [3.9, 0.1], [3.8, 0.8], [3.2, 1.05], [2.4, 0.85], [1.6, 1.15], [1.15, 1.6],
  [0.95, 2.6], [0.2, 3.7, 1], [0.1, 2.5], [-0.2, 1.75, 1], [-0.7, 2.6], [-1.6, 3.3, 1], [-1.35, 2.1], [-1.2, 1.4, 1], [-2.3, 2, 1], [-2.1, 1], [-3.2, 1.1, 1], [-2.6, 0.1],
]);

/** A horse of a merry-go-round, galloping. The pole goes through (0, 0). */
export const HORSE = cut([
  [-2.1, -0.7], [-2.5, -1.7], [-3.6, -2.5], [-4.3, -2.2], [-4.6, -2.6, 1], [-3.7, -3.2], [-2.6, -2.9], [-1.7, -2.1], [-1.1, -1.3], [0.4, -1.45], [1.5, -1.3], [2.3, -1.9], [3.6, -2], [4.3, -2.9], [4.75, -2.75, 1], [4.3, -1.5], [3.3, -1.1], [2.5, -0.4], [2.6, 0.8], [3.2, 1.7], [4, 1.6], [4.7, 1.2], [5.1, 1.6], [4.7, 2.5], [3.9, 3.2], [3.6, 3.9, 1], [3.1, 3.3], [2.3, 3.2, 1], [2.1, 2.6, 1], [1.5, 2.5, 1], [1.5, 1.9, 1], [0.9, 1.7, 1], [0.8, 1.05], [-0.9, 0.95], [-2, 1.2], [-2.8, 1.9], [-3.9, 1.6], [-4.4, 0.4, 1], [-3.5, 0.7], [-2.9, 0.5],
]);

/** A stork on one long leg after the other; `tall` from the page to its head. */
export const stork = (tall: number): Place[] => {
  const b = tall - 5.2;
  return cut([
    [0.55, 0, 1], [0.85, 0.5, 1], [0.32, 0.6], [0.24, b * 0.5], [0.3, b - 0.1, 1], [1.4, b + 0.4], [2.1, b + 1.5], [1.7, b + 2.9], [1.85, b + 4], [2.4, b + 4.2], [5.4, b + 3.5, 1], [2.6, b + 4.85], [1.9, b + 5.2], [1.1, b + 4.9], [0.85, b + 3.8], [0.9, b + 2.6], [0.1, b + 2.2], [-1.6, b + 2.1], [-3.6, b + 1.4], [-4.4, b + 0.7, 1], [-2.6, b + 0.5], [-1, b + 0.1, 1], [-0.62, b * 0.55], [-1.5, b * 0.3], [-1.2, b * 0.26], [-0.32, b * 0.5], [-0.12, b * 0.2], [-0.2, 0, 1],
  ], 3);
};

/** A scarecrow on its pole: arms wide open, a hat with a brim; `tall` from the page to the top of the hat. */
export const scarecrow = (tall: number): Place[] => {
  const b = tall - 7;
  return cut(both([
    [0.28, 0, 1], [0.28, b - 0.2, 1], [0.75, b - 0.8, 1], [0.9, b, 1], [1.4, b - 0.7, 1], [1.5, b + 0.8], [1.15, b + 2.3], [2.6, b + 2.5, 1], [2.9, b + 1.9, 1], [3.1, b + 2.6, 1], [3.7, b + 2.6, 1], [3.1, b + 3.1, 1], [3.6, b + 3.6, 1], [1.3, b + 3.7], [0.5, b + 3.8, 1], [0.95, b + 4.4], [0.9, b + 5.2], [1.9, b + 5.2, 1], [1.9, b + 5.55, 1], [0.95, b + 5.6, 1], [0.7, b + 7], [0, b + 6.8],
  ]), 3);
};

/** A soldier of the captain, cut out as a link of a chain: his hands are at (±1.6, 0.2). Seen from the front. */
export const SOLDIER = cut(both([
  [0, -1.35, 1], [0.12, -0.95], [0.42, -0.72], [0.5, -0.3], [0.8, -0.02], [1.2, 0.02], [1.6, 0.05, 1], [1.6, 0.35, 1], [1.1, 0.34], [0.62, 0.32], [0.95, 0.55], [1.75, 1.0], [2.0, 1.5], [1.5, 1.62], [0.85, 1.2], [0.5, 0.8], [0.62, 1.15], [0.6, 1.5], [0.72, 1.6, 1], [0.6, 1.72, 1], [0.42, 2.12], [0.12, 2.3, 1], [0.1, 2.62, 1], [0, 2.7],
]), 2);

/** The roof of a tent of a fair from its eaves at y = 0, with a flag on top. */
export const roof = (w: number, h: number): Place[] => [
  [-w / 2, 0], [w / 2, 0], [w * 0.47, h * 0.09], [w * 0.24, h * 0.36], [w * 0.09, h * 0.62], [w * 0.018, h * 0.8], [w * 0.018, h * 0.87], [w * 0.17, h * 0.94], [w * 0.018, h],
  [-w * 0.018, h], [-w * 0.018, h * 0.8], [-w * 0.09, h * 0.62], [-w * 0.24, h * 0.36], [-w * 0.47, h * 0.09],
];

/** A strip with scallops that hang down from y = 0, from x0 to x1. */
export const scallops = (x0: number, x1: number, n: number, deep: number): Place[] => {
  const out: Place[] = [[x1, 0], [x0, 0]];
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) for (const t of [0, 0.15, 0.32, 0.5, 0.68, 0.85, 1]) if (t < 1 || i === n - 1) out.push([x0 + (i + t) * w, -deep * (0.45 + 0.55 * Math.sin(Math.PI * t) ** 0.6)]);
  return out;
};

// ---------------------------------------------------------------------------- the washing

/** Clothes that hang down from a line at y = 0. */
export const SHIRT = cut(both([[1.15, -3.1, 1], [1.15, -1.5, 1], [2, -2, 1], [2.55, -1.2, 1], [1.35, 0.1, 1], [0.55, 0.15, 1], [0, -0.35]]), 3);
export const TROUSERS = cut(both([[0, -1.25, 1], [0.22, -3.3, 1], [1.2, -3.2, 1], [1.05, 0.1, 1], [0, 0.05]]), 2);
export const DRESS = cut(both([[1.7, -3, 1], [0.7, -1.3], [0.85, -0.5], [0.62, 0.15, 1], [0.4, 0.15, 1], [0, -0.45]]), 3);
export const SOCK = cut([[-0.45, 0.1, 1], [-0.45, -1.5], [-0.3, -2.3], [0.5, -2.65], [1.35, -2.5], [1.4, -1.95], [0.7, -1.6], [0.45, -1.2], [0.45, 0.1, 1]], 3);

/** Half a clothes peg around y = 0. */
export const PEG = cut([[-0.14, -0.55, 1], [0.14, -0.55, 1], [0.2, 0], [0.12, 0.42, 1], [-0.12, 0.42, 1], [-0.2, 0]], 2);

// ---------------------------------------------------------------------------- for the garden

/** A hedge that a gardener has cut into a column, `h` high and about 4 wide, with a bird on top. */
export const topiary = (h: number): Place[] =>
  cut([
    [-0.5, 0, 1], [0.5, 0, 1], [0.45, 1.5, 1], [1.7, 1.8], [2.15, 4], [1.95, h * 0.3], [2.2, h * 0.5], [2, h * 0.7], [2.1, h * 0.86], [1.4, h, 1],
    [0.8, h + 1.1], [1.9, h + 2.4, 1], [0.4, h + 2.3], [-0.6, h + 2.9], [-1, h + 3.6], [-1.8, h + 3.3], [-2.6, h + 2.9, 1], [-1.7, h + 2.5], [-1.5, h + 1.4], [-1.2, h, 1],
    [-2.1, h * 0.86], [-2, h * 0.7], [-2.2, h * 0.5], [-1.95, h * 0.3], [-2.15, 4], [-1.7, 1.8], [-0.45, 1.5, 1],
  ], 3);

/** An arrow that lies on the page and points ahead. */
export const ARROW: Line = [[-0.5, -1.6], [0.5, -1.6], [0.5, 0.2], [1.3, 0.2], [0, 1.8], [-1.3, 0.2], [-0.5, 0.2]];
