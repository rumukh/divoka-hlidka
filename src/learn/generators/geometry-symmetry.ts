/** geometry.symmetry: two halves like in a mirror. Every picture is checked by computation. */

import type { Explanation, Generator, GridFigure, Option, PickTask, Rng, ShapeFigure, ShapeName, Text, Tier, TunnelTask } from '../types';
import { chance, keyOf, optionCount, range, say, shuffleOptions, t, unsupported, verdict } from './kit';

const SKILL = 'geometry.symmetry';

export const symmetry: Generator = (tier, mechanic, rng) => {
  if (mechanic === 'tunnel') return tunnel(tier, rng);
  if (mechanic !== 'gates') return unsupported(SKILL, mechanic);
  if (tier === 1) return chance(rng, 0.5) ? folding(rng) : mirrored(rng);
  if (tier === 2) return completed(tier, rng, 0);
  const kind = rng.next();
  return kind < 0.45 ? completed(tier, rng, 1) : kind < 0.75 ? oddOne(rng) : letters(rng);
};

// ---------------------------------------------------------------------------------------------
// Pictures made of squares
// ---------------------------------------------------------------------------------------------

export type Cell = [number, number];

const same = (a: readonly Cell[], b: readonly Cell[]): boolean => id(a) === id(b);
const id = (cells: readonly Cell[]): string => cells.map(([x, y]) => `${x},${y}`).sort().join(' ');

/** The mirror image behind a vertical line after `axis` columns. */
export const mirror = (cells: readonly Cell[], axis: number): Cell[] => cells.map(([x, y]) => [2 * axis - 1 - x, y]);

/** Does the picture stay the same when it is flipped somehow? */
function hasAxis(cells: readonly Cell[]): boolean {
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const flips: ((cell: Cell) => Cell)[] = [([x, y]) => [x0 + x1 - x, y], ([x, y]) => [x, y0 + y1 - y]];
  if (x1 - x0 === y1 - y0) flips.push(([x, y]) => [x0 + y - y0, y0 + x - x0], ([x, y]) => [x1 - (y - y0), y1 - (x - x0)]);
  return flips.some((flip) => same(cells.map(flip), cells));
}

/** A connected random picture in a box, touching the last column. */
function half(rng: Rng, width: number, height: number, size: number): Cell[] {
  for (;;) {
    const cells: Cell[] = [[width - 1, rng.int(1, height - 2)]];
    const has = (x: number, y: number): boolean => cells.some(([a, b]) => a === x && b === y);
    while (cells.length < size) {
      const [x, y] = rng.pick(cells);
      const [dx, dy] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]] as const);
      const next: Cell = [x + dx, y + dy];
      if (next[0] < 0 || next[0] >= width || next[1] < 0 || next[1] >= height || has(...next)) continue;
      cells.push(next);
    }
    const reach = Math.min(...cells.map(([x]) => x));
    const tall = new Set(cells.map(([, y]) => y)).size;
    // Lively shapes only: wide and tall enough, and with an up, a down, a left and a right.
    if (reach <= width - 3 && tall >= 3 && !hasAxis(cells)) return cells;
  }
}

/** Moves some squares to other free places of the same half; the number of squares stays. */
function moved(rng: Rng, cells: readonly Cell[], from: number, to: number, height: number, howMany: number): Cell[] {
  const taken = new Set(cells.map(([x, y]) => `${x},${y}`));
  const free = range(from, to).flatMap((x) => range(0, height - 1).map((y): Cell => [x, y])).filter(([x, y]) => !taken.has(`${x},${y}`));
  const near = free.filter(([x, y]) => cells.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) === 1));
  const added = rng.shuffle(near).slice(0, howMany);
  return [...rng.shuffle(cells).slice(howMany), ...added];
}

interface WrongHalf {
  cells: Cell[];
  why: Text;
}

const ALMOST = t('Skoro. Jeden čtvereček tu není na svém místě.', 'Almost. One square is not in its place.');
const SEVERAL = t('Některé čtverečky tu nejsou na svém místě.', 'Some squares are not in their places.');
const SHIFTED = t('Pravá půlka je jen posunutá. V zrcadle by byla obrácená.', 'The right half is only shifted. A mirror would turn it round.');
const UPSIDE = t('Pravá půlka je vzhůru nohama.', 'The right half is upside down.');
const CLOSER = t('Pravá půlka je moc blízko u čáry.', 'The right half is too close to the line.');
const FARTHER = t('Pravá půlka je moc daleko od čáry.', 'The right half is too far from the line.');

/** Second halves as children really draw them, all different from the mirror image. */
function wrongHalves(rng: Rng, left: readonly Cell[], axis: number, height: number, gap: number, coarse: boolean): WrongHalf[] {
  const right = mirror(left, axis);
  const ys = left.map(([, y]) => y);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const start = Math.min(...left.map(([x]) => x));
  const first = Math.min(...right.map(([x]) => x));
  const all: WrongHalf[] = [
    { cells: left.map(([x, y]): Cell => [x - start + first, y]), why: SHIFTED },
    { cells: right.map(([x, y]): Cell => [x, top + bottom - y]), why: UPSIDE },
    coarse
      ? { cells: moved(rng, right, axis, axis * 2 - 1, height, 2), why: SEVERAL }
      : { cells: moved(rng, right, axis + gap, axis * 2 - 1, height, 1), why: ALMOST },
    ...(gap > 0 ? [{ cells: right.map(([x, y]): Cell => [x - gap, y]), why: CLOSER }] : []),
    ...(gap > 0 && right.every(([x]) => x + 1 < axis * 2) ? [{ cells: right.map(([x, y]): Cell => [x + 1, y]), why: FARTHER }] : []),
  ];
  const seen = new Set([id(right)]);
  return rng.shuffle(all).filter(({ cells }) => {
    const inside = cells.every(([x, y]) => x >= axis && x < axis * 2 && y >= 0 && y < height);
    const fresh = !seen.has(id(cells));
    seen.add(id(cells));
    return inside && fresh;
  });
}

const picture = (axis: number, height: number, left: readonly Cell[], right: readonly Cell[], twoTones: boolean): GridFigure => ({
  kind: 'grid',
  width: axis * 2,
  height,
  cells: twoTones ? [...left] : sorted([...left, ...right]),
  ...(twoTones ? { second: [...right] } : {}),
  axis,
});

/** Cuts off rows that are empty in all the pictures: on a gate they should be as large as possible. */
function cropped(...pictures: GridFigure[]): GridFigure[] {
  const rows = pictures.flatMap(({ cells, second = [] }) => [...cells, ...second].map(([, y]) => y));
  const top = Math.min(...rows);
  const lift = (cells: readonly Cell[]): Cell[] => cells.map(([x, y]) => [x, y - top]);
  return pictures.map((each) => ({
    ...each,
    height: Math.max(...rows) - top + 1,
    cells: lift(each.cells),
    ...(each.second ? { second: lift(each.second) } : {}),
  }));
}

const sorted = (cells: Cell[]): Cell[] => cells.sort(([a, b], [c, d]) => b - d || a - c);

/** A left half, its mirror image and wrong second halves. */
function draft(rng: Rng, tier: Tier, gap: number): { axis: number; height: number; left: Cell[]; right: Cell[]; wrong: WrongHalf[]; key: string } {
  for (;;) {
    const reach = tier === 1 ? 3 : tier === 2 ? rng.int(3, 4) : 4 - gap + rng.int(0, 1);
    const axis = Math.min(5, reach + gap);
    const height = tier === 1 ? rng.int(4, 5) : rng.int(5, 6);
    const size = tier === 1 ? rng.int(5, 6) : rng.int(6, 8);
    const left = sorted(half(rng, axis - gap, height, size));
    const wrong = wrongHalves(rng, left, axis, height, gap, tier === 1);
    if (wrong.length >= 3) return { axis, height, left, right: sorted(mirror(left, axis)), wrong, key: id(left) };
  }
}

// ---------------------------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------------------------

const EXAMPLE: ShapeFigure = { kind: 'shape', shape: 'butterfly', axis: true };
const FOLD = (): Explanation =>
  say('Představ si, že obrázek podle čáry přehneš. Překryjí se obě půlky?', 'Imagine folding the picture along the line. Do both halves match?', EXAMPLE);
const TWINS = (): Explanation =>
  say('Každý čtvereček má na druhé straně dvojče. Je stejně vysoko a stejně daleko od čáry.', 'Every square has a twin on the other side, equally high and equally far from the line.');

// ---------------------------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------------------------

function gates(tier: Tier, rng: Rng, key: string, prompt: Text, right: Option, wrong: Option[], hints: Explanation[], solution: Explanation): PickTask {
  return { skill: SKILL, tier, mechanic: 'gates', key: keyOf(SKILL, key), prompt, ...shuffleOptions(rng, right, wrong), hints, solution };
}

/** Shapes that stay the same when folded along their upright middle line, and shapes that do not. */
export const FOLDS: readonly ShapeName[] = ['butterfly', 'heart', 'star', 'triangle', 'trapezoid', 'arrow', 'crossShape', 'pentagon', 'rhombus', 'hexagon'];
export const NEVER_FOLDS: readonly ShapeName[] = ['lShape', 'lopsided', 'rightTriangle', 'halfMoon'];

const withAxis = (shape: ShapeName, rotate = 0): ShapeFigure => ({ kind: 'shape', shape, axis: true, ...(rotate ? { rotate } : {}) });

/** Tier 1: which shape can be folded along the line? */
function folding(rng: Rng): PickTask {
  const right = rng.pick(FOLDS);
  const wrong = rng.shuffle(NEVER_FOLDS).slice(0, 2);
  return gates(
    1,
    rng,
    `${right}, ne ${wrong.slice().sort().join(' ')}`,
    t('Který tvar je souměrný podle čáry?', 'Which shape is symmetrical about the line?'),
    { label: '', figure: withAxis(right) },
    wrong.map((shape) => ({ label: '', figure: withAxis(shape), why: t('Když ho podle čáry přehneš, půlky se nepřekryjí.', 'When you fold it along the line, the halves do not match.') })),
    [
      say('Souměrný tvar má obě půlky stejné, jako motýl křídla.', 'A symmetrical shape has two matching halves, like the wings of a butterfly.', right === 'butterfly' ? withAxis('heart') : EXAMPLE),
      say('Přehni si v duchu každý tvar podle čáry. Který se přesně překryje?', 'In your mind, fold every shape along the line. Which one matches exactly?'),
    ],
    say('Tady se obě půlky přesně překryjí.', 'Here both halves match exactly.', withAxis(right)),
  );
}

/** Tier 1: which picture of squares has two matching halves? */
function mirrored(rng: Rng): PickTask {
  const { axis, height, left, right, wrong, key } = draft(rng, 1, 0);
  const chosen = wrong.slice(0, 2);
  const [good, ...bad] = cropped(...[right, ...chosen.map(({ cells }) => cells)].map((cells) => picture(axis, height, left, cells, false))) as [GridFigure, ...GridFigure[]];
  return gates(
    1,
    rng,
    `mřížka ${key}`,
    t('Který obrázek je souměrný podle čáry?', 'Which picture is symmetrical about the line?'),
    { label: '', figure: good },
    chosen.map(({ why }, i) => ({ label: '', figure: bad[i] as GridFigure, why })),
    [FOLD(), TWINS()],
    say('Obě půlky jsou stejné jako v zrcadle.', 'Both halves are the same, like in a mirror.', good),
  );
}

/** Tiers 2 and 3: which second half completes the picture? With a gap the distance matters too. */
function completed(tier: Tier, rng: Rng, gap: number): PickTask {
  const { axis, height, left, right, wrong, key } = draft(rng, tier, gap);
  // The wrong distance is the point of the task, so it always stands among the options.
  const chosen = (gap === 0 ? wrong : [...wrong.filter(({ why }) => why === CLOSER), ...wrong.filter(({ why }) => why !== CLOSER)]).slice(0, optionCount(tier, rng) - 1);
  const [good, ...bad] = cropped(...[right, ...chosen.map(({ cells }) => cells)].map((cells) => picture(axis, height, left, cells, true))) as [GridFigure, ...GridFigure[]];
  return gates(
    tier,
    rng,
    `druhá půlka${gap ? ' s mezerou' : ''} ${key}`,
    t('Kde je druhá půlka dokreslená jako v zrcadle?', 'Where is the second half drawn like in a mirror?'),
    { label: '', figure: good },
    chosen.map(({ why }, i) => ({ label: '', figure: bad[i] as GridFigure, why })),
    [
      say('Čára je zrcadlo. Co je u ní vlevo blízko, musí být blízko i vpravo.', 'The line is a mirror. What is close to it on the left must be close on the right too.', EXAMPLE),
      TWINS(),
    ],
    say('Každý čtvereček tu má své dvojče.', 'Every square has its twin here.', good),
  );
}

/** Tier 3: one picture has no mirror image in itself, and no line is drawn. */
function oddOne(rng: Rng): PickTask {
  const howMany = optionCount(3, rng);
  const plain = ({ axis: _, ...figure }: GridFigure): GridFigure => cropped(figure)[0] as GridFigure;
  const good = range(1, howMany - 1).map(() => draft(rng, 2, 0));
  let odd = draft(rng, 2, 0);
  let cells = sorted([...odd.left, ...moved(rng, odd.right, odd.axis, odd.axis * 2 - 1, odd.height, 1)]);
  while (hasAxis(cells)) {
    odd = draft(rng, 2, 0);
    cells = sorted([...odd.left, ...moved(rng, odd.right, odd.axis, odd.axis * 2 - 1, odd.height, 1)]);
  }
  const shown = cropped({ kind: 'grid', width: odd.axis * 2, height: odd.height, cells })[0] as GridFigure;
  return gates(
    3,
    rng,
    `nesouměrný ${id(cells)}`,
    t('Který obrázek není souměrný?', 'Which picture is not symmetrical?'),
    { label: '', figure: shown },
    good.map(({ axis, height, left, right }) => ({
      label: '',
      figure: plain(picture(axis, height, left, right, false)),
      why: t('Tenhle obrázek souměrný je. Zkus ho v duchu přehnout napůl.', 'This picture is symmetrical. Try folding it in half in your mind.'),
    })),
    [
      say('Najdi v každém obrázku prostředek a představ si tam svislou čáru.', 'Find the middle of each picture and imagine an upright line there.', EXAMPLE),
      say('Porovnávej řádek po řádku. Kde má levá půlka něco jiného než pravá?', 'Compare row by row. Where does the left half differ from the right half?'),
    ],
    say('Tady se půlky po přehnutí nepřekryjí.', 'Here the halves do not match when folded.', { ...shown, axis: odd.axis }),
  );
}

const UPRIGHT = ['A', 'H', 'M', 'O', 'T', 'U', 'V', 'W', 'X', 'Y'] as const;
const ACROSS = ['B', 'C', 'D', 'E', 'K'] as const;
const NEITHER = ['F', 'G', 'J', 'L', 'N', 'P', 'R', 'S', 'Z'] as const;

/** Tier 3: capital letters. */
function letters(rng: Rng): PickTask {
  const right = rng.pick(UPRIGHT);
  const across = rng.pick(ACROSS);
  const others = rng.shuffle(NEITHER);
  const wrong = [across, ...others.slice(0, optionCount(3, rng) - 2)] as string[];
  return gates(
    3,
    rng,
    `písmeno ${right}, ne ${wrong.join('')}`,
    t('Které písmeno je souměrné podle svislé čáry?', 'Which letter is symmetrical about an upright line?'),
    { label: right },
    wrong.map((letter) => ({
      label: letter,
      why:
        letter === across
          ? t(`Písmeno ${letter} se dá přehnout jen podle vodorovné čáry.`, `The letter ${letter} can only be folded along a level line.`)
          : t(`Písmeno ${letter} nejde přehnout tak, aby se půlky překryly.`, `The letter ${letter} cannot be folded so that the halves match.`),
    })),
    [
      say('Svislá čára vede shora dolů. Představ si ji uprostřed každého písmene.', 'An upright line runs from top to bottom. Imagine it in the middle of every letter.', EXAMPLE),
      say('Je napravo totéž co nalevo, jen obráceně?', 'Is there the same on the right as on the left, just the other way round?'),
    ],
    say(`Písmeno ${right} má levou a pravou půlku stejnou.`, `The letter ${right} has matching left and right halves.`),
  );
}

// ---------------------------------------------------------------------------------------------
// Tunnels
// ---------------------------------------------------------------------------------------------

function tunnel(tier: Tier, rng: Rng): TunnelTask {
  const truth = chance(rng, 0.5);
  const base = {
    skill: SKILL as typeof SKILL,
    tier,
    mechanic: 'tunnel' as const,
    prompt: t('Obrázek je souměrný podle čáry.', 'The picture is symmetrical about the line.'),
    truth,
  };
  const yes = (figure: GridFigure | ShapeFigure): Explanation => verdict(say('Obě půlky jsou stejné jako v zrcadle.', 'Both halves are the same, like in a mirror.', figure), true);
  const no = (why: Text, figure?: GridFigure | ShapeFigure): Explanation => verdict({ text: why, ...(figure ? { figure } : {}) }, false);
  const withShape = tier === 1 ? chance(rng, 0.5) : tier === 3 && chance(rng, 0.4);
  if (withShape) {
    const shape = rng.pick(truth ? FOLDS : NEVER_FOLDS);
    const figure = withAxis(shape, tier === 3 ? rng.pick([30, 45, 60, 90, 120, 330]) : 0);
    return {
      ...base,
      key: keyOf(SKILL, `tvar ${shape} ${figure.rotate ?? 0}`),
      figure,
      hints: [
        FOLD(),
        tier === 3
          ? say('Otoč si obrázek v duchu tak, aby čára stála rovně.', 'Turn the picture in your mind until the line stands upright.')
          : say('Co je vlevo od čáry, musí být i vpravo, jen obráceně.', 'What is on the left of the line must be on the right too, just the other way round.'),
      ],
      solution: truth ? yes(withAxis(shape)) : no(t('Po přehnutí podle čáry se půlky nepřekryjí.', 'When folded along the line, the halves do not match.'), withAxis(shape)),
    };
  }
  const gap = tier === 3 ? 1 : 0;
  const { axis, height, left, right, wrong, key } = draft(rng, tier, gap);
  const bad = wrong[0] as WrongHalf;
  const shown = cropped(picture(axis, height, left, truth ? right : bad.cells, false))[0] as GridFigure;
  return {
    ...base,
    key: keyOf(SKILL, `mřížka ${key} ${truth ? 'ano' : 'ne'}`),
    figure: shown,
    hints: [FOLD(), TWINS()],
    solution: truth ? yes(shown) : no(bad.why),
  };
}
