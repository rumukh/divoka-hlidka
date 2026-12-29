/** geometry.shapes: names of shapes, their corners and sides, equal sides and right angles. */

import { NOUNS, count, words } from '../czech';
import { countEn, wordsEn } from '../english';
import type { Explanation, Generator, PickTask, Rng, ShapeFigure, ShapeName, Text, Tier, TunnelTask } from '../types';
import { inWorld } from './cast';
import { capital, chance, keyOf, optionCount, range, say, shuffleOptions, t, unsupported, verdict, weighted } from './kit';

const SKILL = 'geometry.shapes';

export const shapes: Generator = (tier, mechanic, rng, wish) => {
  if (mechanic === 'gates') return inWorld(wish, gates(tier, rng));
  if (mechanic === 'tunnel') return tunnel(tier, rng);
  return unsupported(SKILL, mechanic);
};

/** What a child can find out about a shape by looking, counting and comparing. */
interface Traits {
  cs: string;
  en: string;
  /** Number of sides and of corners; 0 for round shapes. */
  sides: number;
  /** All sides have the same length. */
  equal: boolean;
  /** Number of right angles. */
  right: number;
  /** "Tohle je …": how it differs from what it may be taken for. */
  about: readonly [string, string];
  /** Turns that suit it. */
  turns: readonly number[];
}

export const TRAITS: Partial<Record<ShapeName, Traits>> = {
  circle: { cs: 'kruh', en: 'circle', sides: 0, equal: false, right: 0, turns: [0], about: ['Tohle je kruh. Nemá žádný roh.', 'This is a circle. It has no corners.'] },
  triangle: { cs: 'trojúhelník', en: 'triangle', sides: 3, equal: true, right: 0, turns: [0, 180, 90, 20, 340], about: ['Tohle je trojúhelník. Má jen tři rohy.', 'This is a triangle. It has only three corners.'] },
  rightTriangle: { cs: 'trojúhelník', en: 'triangle', sides: 3, equal: false, right: 1, turns: [0, 90, 180, 270, 45, 200], about: ['Tohle je trojúhelník. Má jen tři rohy.', 'This is a triangle. It has only three corners.'] },
  square: { cs: 'čtverec', en: 'square', sides: 4, equal: true, right: 4, turns: [0], about: ['Tohle je čtverec. Všechny strany má stejně dlouhé.', 'This is a square. All its sides are equally long.'] },
  rectangle: { cs: 'obdélník', en: 'rectangle', sides: 4, equal: false, right: 4, turns: [0, 90], about: ['Tohle je obdélník. Dvě strany má delší a dvě kratší.', 'This is a rectangle. Two of its sides are longer and two are shorter.'] },
  rhombus: { cs: 'kosočtverec', en: 'rhombus', sides: 4, equal: true, right: 0, turns: [0, 90], about: ['Tohle je kosočtverec. Vypadá jako zmáčknutý čtverec.', 'This is a rhombus. It looks like a squashed square.'] },
  trapezoid: { cs: 'lichoběžník', en: 'trapezium', sides: 4, equal: false, right: 0, turns: [0, 180, 90, 270], about: ['Tohle je lichoběžník. Na jednom konci je užší.', 'This is a trapezium. It is narrower at one end.'] },
  pentagon: { cs: 'pětiúhelník', en: 'pentagon', sides: 5, equal: true, right: 0, turns: [0, 180, 36, 15], about: ['Tohle je pětiúhelník. Má pět rohů.', 'This is a pentagon. It has five corners.'] },
  hexagon: { cs: 'šestiúhelník', en: 'hexagon', sides: 6, equal: true, right: 0, turns: [0, 30, 15], about: ['Tohle je šestiúhelník. Má šest rohů.', 'This is a hexagon. It has six corners.'] },
  octagon: { cs: 'osmiúhelník', en: 'octagon', sides: 8, equal: true, right: 0, turns: [0, 22], about: ['Tohle je osmiúhelník. Má osm rohů.', 'This is an octagon. It has eight corners.'] },
  lopsided: { cs: 'pětiúhelník', en: 'pentagon', sides: 5, equal: false, right: 0, turns: [0, 90, 180], about: ['Tohle je křivý pětiúhelník.', 'This is a crooked pentagon.'] },
  lShape: { cs: 'šestiúhelník', en: 'hexagon', sides: 6, equal: false, right: 5, turns: [0, 90, 180, 270], about: ['Tohle je tvar písmene L.', 'This is the shape of the letter L.'] },
  arrow: { cs: 'šipka', en: 'arrow', sides: 7, equal: false, right: 0, turns: [0, 90, 180, 270], about: ['Tohle je šipka.', 'This is an arrow.'] },
  crossShape: { cs: 'kříž', en: 'cross', sides: 12, equal: false, right: 0, turns: [0, 45], about: ['Tohle je kříž.', 'This is a cross.'] },
  star: { cs: 'hvězda', en: 'star', sides: 10, equal: true, right: 0, turns: [0], about: ['Tohle je hvězda.', 'This is a star.'] },
  heart: { cs: 'srdce', en: 'heart', sides: 0, equal: false, right: 0, turns: [0], about: ['Tohle je srdce.', 'This is a heart.'] },
  halfMoon: { cs: 'srpek měsíce', en: 'crescent moon', sides: 0, equal: false, right: 0, turns: [0], about: ['Tohle je srpek měsíce.', 'This is a crescent moon.'] },
};

const of = (shape: ShapeName): Traits => TRAITS[shape] as Traits;

const draw = (shape: ShapeName, rotate = 0): ShapeFigure => ({ kind: 'shape', shape, ...(rotate ? { rotate } : {}) });

/** The sides or corners counted one by one. The numbers are spread evenly, which does not suit a right triangle. */
const counted = (shape: ShapeName, rotate = 0): ShapeFigure => ({
  ...draw(shape, rotate),
  ...(shape === 'rightTriangle' ? {} : { sides: range(1, of(shape).sides).map(String) }),
});

const turned = (rng: Rng, shape: ShapeName, extra: readonly number[] = []): ShapeFigure => draw(shape, rng.pick([...of(shape).turns, ...extra]));

interface Question {
  key: string;
  prompt: Text;
  right: ShapeFigure;
  wrong: { figure: ShapeFigure; why: Text }[];
  hints: Explanation[];
  solution: Explanation;
}

function gates(tier: Tier, rng: Rng): PickTask {
  const question = (tier === 1 ? names : tier === 2 ? counting : properties)(rng, optionCount(tier, rng) - 1);
  return {
    skill: SKILL,
    tier,
    mechanic: 'gates',
    key: keyOf(SKILL, `${question.key}: ${[question.right, ...question.wrong.map((w) => w.figure)].map((f) => f.shape).sort().join(' ')}`),
    prompt: question.prompt,
    ...shuffleOptions(
      rng,
      { label: '', figure: question.right },
      question.wrong.map(({ figure, why }) => ({ label: '', figure, why })),
    ),
    hints: question.hints,
    solution: question.solution,
  };
}

/** Takes `howMany` of the shapes, always different kinds. */
const some = (rng: Rng, from: readonly ShapeName[], howMany: number): ShapeName[] => rng.shuffle(from).slice(0, howMany);

const about = (shape: ShapeName): Text => t(...of(shape).about);

const COUNT_LIKE_THIS = (): ShapeFigure => counted('square');

const RIGHT_ANGLE = ['Pravý úhel vypadá jako roh listu papíru.', 'A right angle looks like the corner of a sheet of paper.'] as const;

// ---------------------------------------------------------------------------------------------
// Tier 1: names
// ---------------------------------------------------------------------------------------------

const NAME_HINTS: Partial<Record<ShapeName, readonly [readonly [string, string], readonly [string, string]]>> = {
  circle: [
    ['Kruh je kulatý jako měsíc v úplňku.', 'A circle is round like the full moon.'],
    ['Nemá žádný roh ani rovnou stranu.', 'It has no corner and no straight side.'],
  ],
  triangle: [
    ['Kolik rohů má trojúhelník? Prozradí ti to jeho jméno.', 'How many corners does a triangle have? Its name tells you.'],
    ['Spočítej rohy na každé bráně. Hledáš tři.', 'Count the corners on every gate. You need three.'],
  ],
  square: [
    ['Čtverec má čtyři strany. Jak jsou dlouhé?', 'A square has four sides. How long are they?'],
    ['Všechny čtyři strany jsou stejně dlouhé a rohy jsou jako u listu papíru.', 'All four sides are equally long and the corners are like those of a sheet of paper.'],
  ],
  rectangle: [
    ['Obdélník má tvar jako dveře nebo sešit.', 'A rectangle has the shape of a door or an exercise book.'],
    ['Má čtyři rohy jako list papíru. Dvě strany jsou delší a dvě kratší.', 'It has four corners like a sheet of paper. Two sides are longer and two are shorter.'],
  ],
};

function names(rng: Rng, howMany: number): Question {
  const kind = weighted(rng, [['name', 7], ['not', 2], ['round', 1]] as const);
  if (kind === 'not') {
    const other = rng.pick(['square', 'trapezoid', 'rhombus', 'rectangle', 'pentagon', 'circle'] as const);
    return {
      key: 'není trojúhelník',
      prompt: t('Na které bráně není trojúhelník?', 'Which gate does not show a triangle?'),
      right: turned(rng, other),
      wrong: [
        { figure: draw('triangle', rng.pick([0, 180, 90, 20])), why: t('Tohle je trojúhelník. Má tři rohy.', 'This is a triangle. It has three corners.') },
        { figure: draw('rightTriangle', rng.pick([0, 90, 180, 270])), why: t('I tohle je trojúhelník, jen má jiný tvar.', 'This is a triangle too, it just looks different.') },
      ],
      hints: [
        say('Trojúhelník může být otočený i protáhlý. Pořád má tři rohy.', 'A triangle can be turned or stretched. It always has three corners.', draw('rightTriangle', 45)),
        say('Spočítej rohy na každé bráně.', 'Count the corners on every gate.'),
      ],
      solution: say(`Tohle není trojúhelník, ale ${of(other).cs}.`, `This is not a triangle but a ${of(other).en}.`, draw(other)),
    };
  }
  if (kind === 'round') {
    const wrong = some(rng, ['octagon', 'square', 'rhombus', 'hexagon', 'star', 'pentagon'], howMany);
    return {
      key: 'žádný roh',
      prompt: t('Který tvar nemá žádný roh?', 'Which shape has no corners?'),
      right: draw('circle'),
      wrong: wrong.map((shape) => ({ figure: turned(rng, shape), why: t(`${capital(of(shape).cs)} má rohy. Zkus je spočítat.`, `The ${of(shape).en} has corners. Try to count them.`) })),
      hints: [
        say('Představ si, že tvar hladíš po okraji. Kde tě nic nepíchne?', 'Imagine stroking the edge of each shape. Which one does not prick you?'),
        say('Tvar bez rohů je celý kulatý.', 'A shape without corners is round all over.'),
      ],
      solution: say('Kruh nemá žádný roh.', 'A circle has no corners.', draw('circle')),
    };
  }
  const target = rng.pick(['circle', 'triangle', 'square', 'square', 'rectangle', 'rectangle'] as const);
  const alike: Record<typeof target, readonly ShapeName[]> = {
    circle: ['octagon', 'heart', 'halfMoon', 'hexagon', 'square'],
    triangle: ['trapezoid', 'rhombus', 'square', 'pentagon', 'star'],
    square: ['rectangle', 'rhombus', 'trapezoid', 'pentagon', 'triangle'],
    rectangle: ['square', 'trapezoid', 'rhombus', 'triangle', 'hexagon'],
  };
  const shown: ShapeName = target === 'triangle' && chance(rng, 0.5) ? 'rightTriangle' : target;
  return {
    key: of(target).cs,
    prompt: t(`Na které bráně je ${of(target).cs}?`, `Which gate shows a ${of(target).en}?`),
    right: turned(rng, shown),
    wrong: some(rng, alike[target], howMany).map((shape) => ({ figure: turned(rng, shape), why: about(shape) })),
    hints: (NAME_HINTS[target] as readonly (readonly [string, string])[]).map((hint) => say(...hint)),
    solution: say(...NAMED[target], draw(shown)),
  };
}

const NAMED: Record<'circle' | 'triangle' | 'square' | 'rectangle', readonly [string, string]> = {
  circle: ['Tohle je kruh. Je celý kulatý.', 'This is a circle. It is round all over.'],
  triangle: ['Tohle je trojúhelník. Má tři rohy a tři strany.', 'This is a triangle. It has three corners and three sides.'],
  square: ['Tohle je čtverec. Má čtyři stejně dlouhé strany.', 'This is a square. It has four equally long sides.'],
  rectangle: ['Tohle je obdélník. Dvě strany má delší a dvě kratší.', 'This is a rectangle. Two of its sides are longer and two are shorter.'],
};

// ---------------------------------------------------------------------------------------------
// Tier 2: corners and sides
// ---------------------------------------------------------------------------------------------

/** Shapes with a given number of sides that are easy to count. */
const WITH_SIDES: Record<number, readonly ShapeName[]> = {
  3: ['triangle', 'rightTriangle'],
  4: ['square', 'rectangle', 'rhombus', 'trapezoid'],
  5: ['pentagon', 'lopsided'],
  6: ['hexagon'],
  8: ['octagon'],
};
const POLYGON: Record<number, readonly [string, string]> = {
  4: ['čtyřúhelník', 'quadrilateral'],
  5: ['pětiúhelník', 'pentagon'],
  6: ['šestiúhelník', 'hexagon'],
  8: ['osmiúhelník', 'octagon'],
};

const sidesOf = (n: number): string => count(n, NOUNS.side);
const cornersOf = (n: number): string => count(n, NOUNS.vertex);

function counting(rng: Rng, howMany: number): Question {
  const kind = weighted(rng, [['name', 3], ['sides', 3], ['corners', 3], ['most', 3], ['not', 2], ['more', 3]] as const);
  const numbers = [3, 4, 5, 6, 8];
  const wrongNumbers = (n: number): number[] =>
    rng.shuffle(numbers.filter((m) => m !== n)).sort((a, b) => Math.abs(a - n) - Math.abs(b - n)).slice(0, 3);
  const take = (n: number): ShapeName => rng.pick(WITH_SIDES[n] as readonly ShapeName[]);
  const countHint = say('Počítej strany dokola, jednu po druhé. Čtverec má 4.', 'Count the sides one by one, going round. A square has 4.', COUNT_LIKE_THIS());

  if (kind === 'not') {
    const other = rng.pick(['triangle', 'rightTriangle', 'pentagon', 'lopsided', 'hexagon'] as const);
    const four = some(rng, WITH_SIDES[4] as readonly ShapeName[], howMany);
    return {
      key: 'není čtyřúhelník',
      prompt: t('Který tvar není čtyřúhelník?', 'Which shape is not a quadrilateral?'),
      right: turned(rng, other),
      wrong: four.map((shape) => ({ figure: turned(rng, shape), why: t('Tenhle tvar má čtyři strany, takže je to čtyřúhelník.', 'This shape has four sides, so it is a quadrilateral.') })),
      hints: [
        say('Čtyřúhelník má čtyři strany a čtyři vrcholy. Může být i šikmý.', 'A quadrilateral has four sides and four corners. It can be slanted too.', draw('trapezoid', 90)),
        say('Spočítej strany každého tvaru. Jeden nemá čtyři.', 'Count the sides of every shape. One does not have four.'),
      ],
      solution: say(`Tenhle tvar má ${sidesOf(of(other).sides)}, takže to není čtyřúhelník.`, `This shape has ${countEn(of(other).sides, NOUNS.side)}, so it is not a quadrilateral.`, counted(other)),
    };
  }

  if (kind === 'most') {
    const most = chance(rng, 0.5);
    const byCorners = chance(rng, 0.5);
    const chosen = rng.shuffle(numbers).slice(0, howMany + 1).sort((a, b) => a - b);
    const n = (most ? chosen[chosen.length - 1] : chosen[0]) as number;
    const right = take(n);
    const what = byCorners ? ['vrcholů', 'corners'] : ['stran', 'sides'];
    const amount = byCorners ? cornersOf : sidesOf;
    const noun = byCorners ? NOUNS.vertex : NOUNS.side;
    return {
      key: `${most ? 'nejvíce' : 'nejméně'} ${what[0]}`,
      prompt: t(`Který tvar má ${most ? 'nejvíce' : 'nejméně'} ${what[0]}?`, `Which shape has the ${most ? 'most' : 'fewest'} ${what[1]}?`),
      right: turned(rng, right),
      wrong: chosen.filter((m) => m !== n).map((m) => ({
        figure: turned(rng, take(m)),
        why: t(`Tenhle tvar má ${amount(m)}. Některý jich má ${most ? 'více' : 'méně'}.`, `This shape has ${countEn(m, noun)}. Another one has ${most ? 'more' : 'fewer'}.`),
      })),
      hints: [
        byCorners ? say('Vrchol je roh tvaru. Čtverec má 4.', 'The corners are where two sides meet. A square has 4.', COUNT_LIKE_THIS()) : countHint,
        say('Spočítej je na každé bráně a čísla porovnej.', 'Count them on every gate and compare the numbers.'),
      ],
      solution: say(`Tenhle tvar má ${amount(n)}, a to je ${most ? 'nejvíce' : 'nejméně'}.`, `This shape has ${countEn(n, noun)}, and that is the ${most ? 'most' : 'fewest'}.`, counted(right)),
    };
  }

  const n = rng.pick(kind === 'name' ? [4, 5, 5, 6, 6, 8] : kind === 'more' ? [4, 5, 6] : [3, 4, 5, 5, 6, 6, 8]);
  const right = take(n);
  const others = wrongNumbers(n).slice(0, howMany);
  const byCorners = kind === 'corners';
  const amount = byCorners ? cornersOf : sidesOf;
  const noun = byCorners ? NOUNS.vertex : NOUNS.side;
  const wrong = others.map((m) => ({
    figure: turned(rng, take(m)),
    why: t(`Tenhle tvar má ${amount(m)}. Zkus je spočítat.`, `This shape has ${countEn(m, noun)}. Try to count them.`),
  }));
  const solved = say(`Tenhle tvar má ${amount(n)}.`, `This shape has ${countEn(n, noun)}.`, counted(right));

  if (kind === 'name') {
    const [cs, en] = POLYGON[n] as readonly [string, string];
    return {
      key: `${cs}`,
      prompt: t(`Na které bráně je ${cs}?`, `Which gate shows ${en === 'octagon' ? 'an' : 'a'} ${en}?`),
      right: turned(rng, right),
      wrong,
      hints: [
        say('Počet stran je schovaný ve jméně tvaru.', 'The number of sides is hidden in the name of the shape.'),
        countHint,
      ],
      solution: say(`${capital(cs)} má ${sidesOf(n)} a ${cornersOf(n)}.`, `A${en === 'octagon' ? 'n' : ''} ${en} has ${countEn(n, NOUNS.side)} and ${countEn(n, NOUNS.vertex)}.`, counted(right)),
    };
  }
  if (kind === 'more') {
    const base = n === 6 ? 4 : n - 1;
    const more = n - base;
    const [than, thanEn] = base === 3 ? ['trojúhelník', 'a triangle'] : base === 4 ? ['čtverec', 'a square'] : ['pětiúhelník', 'a pentagon'];
    return {
      key: `o ${more} více než ${than}`,
      prompt: t(
        `Který tvar má o ${more === 1 ? 'jednu stranu' : 'dvě strany'} více než ${than}?`,
        `Which shape has ${more === 1 ? 'one side' : 'two sides'} more than ${thanEn}?`,
      ),
      right: turned(rng, right),
      wrong,
      hints: [
        say(`Kolik stran má ${than}?`, `How many sides does ${thanEn} have?`, draw(base === 3 ? 'triangle' : base === 4 ? 'square' : 'pentagon')),
        say(`${capital(than)} má ${sidesOf(base)}. Kolik je o ${words(more, 'acc', 'f')} více?`, `${capital(thanEn)} has ${countEn(base, NOUNS.side)}. How many is ${wordsEn(more)} more?`),
      ],
      solution: say(`${base} + ${more} = ${n}. Tenhle tvar má ${sidesOf(n)}.`, `${base} + ${more} = ${n}. This shape has ${countEn(n, NOUNS.side)}.`, counted(right)),
    };
  }
  return {
    key: `${n} ${byCorners ? 'vrcholů' : 'stran'}`,
    prompt: t(`Který tvar má ${amount(n)}?`, `Which shape has ${countEn(n, noun)}?`),
    right: turned(rng, right),
    wrong,
    hints: [
      byCorners ? say('Vrchol je roh tvaru. Čtverec má 4.', 'The corners are where two sides meet. A square has 4.', COUNT_LIKE_THIS()) : countHint,
      say('Začni v jednom rohu a obejdi celý tvar dokola.', 'Start at one corner and go all the way round.'),
    ],
    solution: solved,
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: equal sides, right angles, turned shapes
// ---------------------------------------------------------------------------------------------

interface Property {
  key: string;
  prompt: readonly [string, string];
  right: readonly ShapeName[];
  wrong: readonly ShapeName[];
  /** The look-alike that always stands among the options. */
  twin?: ShapeName;
  /** Why a shape does not fit. */
  why: (shape: ShapeName) => readonly [string, string];
  hints: readonly (readonly [string, string, ShapeFigure?])[];
  solution: readonly [string, string];
}

const rightAngles = (shape: ShapeName): readonly [string, string] => {
  const n = of(shape).right;
  return n === 0
    ? ['Tenhle tvar nemá žádný pravý úhel.', 'This shape has no right angle.']
    : n === 1
      ? ['Tenhle tvar má jen jeden pravý úhel.', 'This shape has only one right angle.']
      : [`Tenhle tvar má ${words(n)} ${n < 5 ? 'pravé úhly' : 'pravých úhlů'}.`, `This shape has ${wordsEn(n)} right angles.`];
};
const equalSides = (shape: ShapeName): readonly [string, string] =>
  of(shape).equal
    ? ['Tenhle tvar má všechny strany stejně dlouhé.', 'All sides of this shape are equally long.']
    : ['Tenhle tvar nemá všechny strany stejně dlouhé.', 'The sides of this shape are not all equally long.'];

const PROPERTIES: readonly Property[] = [
  {
    key: 'čtverec pootočený',
    prompt: ['Na které bráně je čtverec? Pozor, je pootočený.', 'Which gate shows a square? Careful, it is turned.'],
    right: ['square'],
    wrong: ['rhombus', 'rectangle', 'trapezoid'],
    twin: 'rhombus',
    why: (shape) => (shape === 'rhombus' ? ['Strany má stejné, ale rohy ne. Tohle je kosočtverec.', 'Its sides are equal, but not its corners. This is a rhombus.'] : of(shape).about),
    hints: [
      ['Představ si, že tvary narovnáš. Který bude čtverec?', 'Imagine setting the shapes straight. Which one will be a square?'],
      ['Čtverec má stejně dlouhé strany a k tomu čtyři pravé úhly.', 'A square has equally long sides and four right angles as well.', draw('square')],
    ],
    solution: ['Tohle je čtverec. Pootočením se nezmění.', 'This is a square. Turning does not change it.'],
  },
  {
    key: 'stejné strany, žádný pravý úhel',
    prompt: ['Který tvar má čtyři stejně dlouhé strany, ale žádný pravý úhel?', 'Which shape has four equally long sides but no right angle?'],
    right: ['rhombus'],
    wrong: ['square', 'rectangle', 'trapezoid'],
    twin: 'square',
    why: (shape) => (shape === 'square' ? ['Strany má stejné, ale má i pravé úhly.', 'Its sides are equal, but it has right angles too.'] : equalSides(shape)),
    hints: [
      [...RIGHT_ANGLE, draw('square')],
      ['Najdi tvary se čtyřmi stejnými stranami. Který z nich vypadá zmáčknutě?', 'Find the shapes with four equal sides. Which of them looks squashed?'],
    ],
    solution: ['Tohle je kosočtverec. Strany má stejné, pravý úhel nemá.', 'This is a rhombus. Its sides are equal and it has no right angle.'],
  },
  {
    key: 'čtyři pravé úhly, různé strany',
    prompt: ['Který tvar má čtyři pravé úhly, ale strany nemá všechny stejné?', 'Which shape has four right angles, but its sides are not all equal?'],
    right: ['rectangle'],
    wrong: ['square', 'rhombus', 'trapezoid', 'rightTriangle'],
    twin: 'square',
    why: (shape) => (shape === 'square' ? ['Pravé úhly má, ale strany má všechny stejné.', 'It has right angles, but its sides are all equal.'] : rightAngles(shape)),
    hints: [
      [...RIGHT_ANGLE, draw('square', 20)],
      ['Najdi tvary se čtyřmi pravými úhly. Který z nich je protáhlý?', 'Find the shapes with four right angles. Which of them is long?'],
    ],
    solution: ['Tohle je obdélník. Má čtyři pravé úhly a dvě strany delší.', 'This is a rectangle. It has four right angles and two longer sides.'],
  },
  {
    key: 'jeden pravý úhel',
    prompt: ['Který tvar má jen jeden pravý úhel?', 'Which shape has just one right angle?'],
    right: ['rightTriangle'],
    wrong: ['triangle', 'rectangle', 'rhombus', 'square', 'trapezoid'],
    why: rightAngles,
    hints: [
      [...RIGHT_ANGLE, draw('square')],
      ['Přikládej roh papíru ke každému rohu. Kde sedne jen jednou?', 'Hold the corner of a sheet of paper to every corner. Where does it fit just once?'],
    ],
    solution: ['Tenhle trojúhelník má jeden pravý úhel.', 'This triangle has one right angle.'],
  },
  {
    key: 'žádný pravý úhel',
    prompt: ['Který tvar nemá žádný pravý úhel?', 'Which shape has no right angle?'],
    right: ['rhombus', 'trapezoid', 'triangle', 'pentagon', 'hexagon'],
    wrong: ['square', 'rectangle', 'rightTriangle'],
    why: rightAngles,
    hints: [
      [...RIGHT_ANGLE, draw('square', 20)],
      ['Přikládej roh papíru ke každému rohu. Kde nesedne ani jednou?', 'Hold the corner of a sheet of paper to every corner. Where does it never fit?'],
    ],
    solution: ['Do žádného rohu tohoto tvaru papír přesně nesedne.', 'The paper does not fit exactly into any corner of this shape.'],
  },
  {
    key: 'všechny strany stejné',
    prompt: ['Který tvar má všechny strany stejně dlouhé?', 'Which shape has sides that are all equally long?'],
    right: ['square', 'rhombus', 'triangle', 'hexagon', 'pentagon'],
    wrong: ['rectangle', 'trapezoid', 'rightTriangle', 'lopsided'],
    why: equalSides,
    hints: [
      ['Najdi na každé bráně nejdelší stranu. Je tam i nějaká kratší?', 'Find the longest side on every gate. Is there a shorter one too?'],
      ['Představ si, že strany přeměříš provázkem. Kde stačí jedna délka?', 'Imagine measuring the sides with a string. Where is one length enough?'],
    ],
    solution: ['Tenhle tvar má všechny strany stejně dlouhé.', 'All sides of this shape are equally long.'],
  },
];

function properties(rng: Rng, howMany: number): Question {
  if (chance(rng, 0.2)) return manyCorners(rng);
  const property = rng.pick(PROPERTIES);
  const right = rng.pick(property.right);
  const tilt = (shape: ShapeName): ShapeFigure =>
    shape === 'square'
      ? draw(shape, rng.pick([45, 30, 20, 60]))
      : shape === 'rectangle'
        ? draw(shape, rng.pick([0, 90, 30, 45, 150]))
        : turned(rng, shape, [15, 30]);
  const { twin } = property;
  const chosen = [...(twin ? [twin] : []), ...rng.shuffle(property.wrong.filter((shape) => shape !== twin))];
  return {
    key: property.key,
    prompt: t(...property.prompt),
    right: tilt(right),
    wrong: chosen.slice(0, howMany).map((shape) => ({ figure: tilt(shape), why: t(...property.why(shape)) })),
    hints: property.hints.map(([cs, en, figure]) => say(cs, en, figure)),
    solution: say(...property.solution, draw(right)),
  };
}

/** Corners of shapes with a bend. */
function manyCorners(rng: Rng): Question {
  const all = ['lShape', 'arrow', 'hexagon', 'pentagon', 'lopsided', 'octagon', 'crossShape'] as const;
  const right = rng.pick(['lShape', 'lShape', 'arrow'] as const);
  const n = of(right).sides;
  const wrong = some(rng, all.filter((shape) => of(shape).sides !== n), 2);
  return {
    key: `${n} vrcholů`,
    prompt: t(`Který tvar má ${cornersOf(n)}?`, `Which shape has ${countEn(n, NOUNS.vertex)}?`),
    right: turned(rng, right),
    wrong: wrong.map((shape) => ({
      figure: turned(rng, shape),
      why: t(`Tenhle tvar má ${cornersOf(of(shape).sides)}. Zkus je spočítat.`, `This shape has ${countEn(of(shape).sides, NOUNS.vertex)}. Try to count them.`),
    })),
    hints: [
      say('Vrchol je každý roh, i ten, který míří dovnitř.', 'Every corner counts, even one that points inwards.'),
      say('Začni v jednom rohu a obejdi celý tvar dokola.', 'Start at one corner and go all the way round.'),
    ],
    solution: say(`Tenhle tvar má ${cornersOf(n)}.`, `This shape has ${countEn(n, NOUNS.vertex)}.`, draw(right)),
  };
}

// ---------------------------------------------------------------------------------------------
// Tunnels: a picture and a statement about it
// ---------------------------------------------------------------------------------------------

interface Claim {
  key: string;
  figure: ShapeFigure;
  text: readonly [string, string];
  truth: boolean;
  hints: Explanation[];
  solution: Explanation;
}

function tunnel(tier: Tier, rng: Rng): TunnelTask {
  const claim = (tier === 1 ? claimName : tier === 2 ? claimNumber : claimProperty)(rng, chance(rng, 0.5));
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, `${claim.key} (${claim.figure.shape})`),
    prompt: t(...claim.text),
    figure: claim.figure,
    truth: claim.truth,
    hints: claim.hints,
    solution: verdict(claim.solution, claim.truth),
  };
}

/** What a shape is easily mistaken for. A square is a special rectangle, so that pair is left out. */
const MISTAKEN: readonly (readonly [ShapeName, 'circle' | 'triangle' | 'square' | 'rectangle'])[] = [
  ['rectangle', 'square'],
  ['rhombus', 'square'],
  ['trapezoid', 'square'],
  ['pentagon', 'square'],
  ['trapezoid', 'rectangle'],
  ['rhombus', 'rectangle'],
  ['hexagon', 'rectangle'],
  ['trapezoid', 'triangle'],
  ['rhombus', 'triangle'],
  ['pentagon', 'triangle'],
  ['octagon', 'circle'],
  ['hexagon', 'circle'],
  ['halfMoon', 'circle'],
];

function claimName(rng: Rng, truth: boolean): Claim {
  const [shape, name] = truth
    ? rng.pick([
        ['circle', 'circle'], ['triangle', 'triangle'], ['rightTriangle', 'triangle'], ['rightTriangle', 'triangle'],
        ['square', 'square'], ['square', 'square'], ['rectangle', 'rectangle'], ['rectangle', 'rectangle'],
      ] as const)
    : rng.pick(MISTAKEN);
  const hints = (NAME_HINTS[name] as readonly (readonly [string, string])[]).map((hint) => say(...hint));
  if (name === 'triangle') hints[1] = say('Spočítej rohy na obrázku.', 'Count the corners in the picture.');
  return {
    key: `je to ${of(name).cs}`,
    figure: turned(rng, shape),
    text: [`Na obrázku je ${of(name).cs}.`, `The picture shows a ${of(name).en}.`],
    truth,
    hints,
    solution: truth ? say(...NAMED[name]) : say(...of(shape).about),
  };
}

function claimNumber(rng: Rng, truth: boolean): Claim {
  const shape = rng.pick(['triangle', 'rectangle', 'rhombus', 'trapezoid', 'pentagon', 'pentagon', 'lopsided', 'hexagon', 'hexagon', 'octagon'] as const);
  const n = of(shape).sides;
  const near = rng.pick([3, 4, 5, 6, 7, 8].filter((m) => m !== n && Math.abs(m - n) <= (n > 6 ? 2 : 1)));
  const shown = truth ? n : near;
  const figure = turned(rng, shape);
  const kind = rng.pick(['sides', 'corners', 'name', 'more'] as const);
  const countHint = say('Počítej strany dokola, jednu po druhé. Čtverec má 4.', 'Count the sides one by one, going round. A square has 4.', COUNT_LIKE_THIS());
  const solution = say(`Tvar má ${sidesOf(n)} a ${cornersOf(n)}.`, `The shape has ${countEn(n, NOUNS.side)} and ${countEn(n, NOUNS.vertex)}.`, counted(shape));
  if (kind === 'more') {
    const more = truth === n > 4;
    // A shape with four sides has neither more nor fewer sides than a square.
    const more4 = n === 4 ? null : more;
    if (more4 !== null) {
      return {
        key: `${more4 ? 'více' : 'méně'} stran než čtverec`,
        figure,
        text: [`Tento tvar má ${more4 ? 'více' : 'méně'} stran než čtverec.`, `This shape has ${more4 ? 'more' : 'fewer'} sides than a square.`],
        truth,
        hints: [say('Kolik stran má čtverec?', 'How many sides does a square have?', draw('square')), say('Čtverec má 4 strany. Spočítej strany tvaru na obrázku.', 'A square has 4 sides. Count the sides of the shape in the picture.')],
        solution,
      };
    }
  }
  const name = POLYGON[shown];
  if (kind === 'name' && name) {
    return {
      key: `je to ${name[0]}`,
      figure,
      text: [`Tento tvar je ${name[0]}.`, `This shape is ${name[1] === 'octagon' ? 'an' : 'a'} ${name[1]}.`],
      truth,
      hints: [say('Počet stran je schovaný ve jméně tvaru.', 'The number of sides is hidden in the name of the shape.'), countHint],
      solution,
    };
  }
  const byCorners = kind === 'corners';
  return {
    key: `má ${shown} ${byCorners ? 'vrcholů' : 'stran'}`,
    figure,
    text: byCorners
      ? [`Tento tvar má ${cornersOf(shown)}.`, `This shape has ${countEn(shown, NOUNS.vertex)}.`]
      : [`Tento tvar má ${sidesOf(shown)}.`, `This shape has ${countEn(shown, NOUNS.side)}.`],
    truth,
    hints: [
      byCorners ? say('Vrchol je roh tvaru. Čtverec má 4.', 'The corners are where two sides meet. A square has 4.', COUNT_LIKE_THIS()) : countHint,
      say('Začni v jednom rohu a obejdi celý tvar dokola.', 'Start at one corner and go all the way round.'),
    ],
    solution,
  };
}

function claimProperty(rng: Rng, truth: boolean): Claim {
  const kind = rng.pick(['four', 'some', 'equal', 'square'] as const);
  const fits: Record<typeof kind, readonly [readonly ShapeName[], readonly ShapeName[]]> = {
    four: [['square', 'rectangle', 'rectangle'], ['rhombus', 'trapezoid', 'pentagon']],
    some: [['rightTriangle', 'rightTriangle', 'rectangle', 'square', 'lShape'], ['triangle', 'rhombus', 'trapezoid', 'pentagon', 'hexagon']],
    equal: [['rhombus', 'square', 'triangle', 'hexagon', 'pentagon'], ['rectangle', 'trapezoid', 'rightTriangle', 'lopsided']],
    square: [['square'], ['rhombus', 'rectangle', 'trapezoid']],
  };
  const shape = rng.pick(fits[kind][truth ? 0 : 1]);
  const figure = shape === 'square' ? draw(shape, rng.pick([45, 30, 60, 20])) : shape === 'rectangle' ? draw(shape, rng.pick([30, 45, 60, 150])) : turned(rng, shape, [15, 30]);
  const paper = say('Přilož v duchu roh papíru ke každému rohu tvaru.', 'In your mind, hold the corner of a sheet of paper to every corner of the shape.');
  if (kind === 'equal') {
    return {
      key: 'všechny strany stejné',
      figure,
      text: ['Tento tvar má všechny strany stejně dlouhé.', 'All sides of this shape are equally long.'],
      truth,
      hints: [
        say('Najdi nejdelší stranu. Je tam i nějaká kratší?', 'Find the longest side. Is there a shorter one too?'),
        say('Představ si, že strany přeměříš provázkem.', 'Imagine measuring the sides with a string.'),
      ],
      solution: say(...equalSides(shape), draw(shape)),
    };
  }
  if (kind === 'square') {
    return {
      key: 'pootočený čtverec',
      figure,
      text: ['Tento tvar je čtverec, jen je pootočený.', 'This shape is a square, it is just turned.'],
      truth,
      hints: [
        say('Představ si, že tvar narovnáš. Co z něj bude?', 'Imagine setting the shape straight. What will it be?'),
        say('Čtverec má stejně dlouhé strany a k tomu čtyři pravé úhly.', 'A square has equally long sides and four right angles as well.', draw('square')),
      ],
      solution: truth
        ? say('Strany jsou stejně dlouhé a všechny úhly pravé.', 'The sides are equally long and all angles are right angles.', draw('square'))
        : say(...(shape === 'rhombus' ? (['Strany má stejné, ale pravé úhly nemá. Je to kosočtverec.', 'Its sides are equal, but it has no right angles. It is a rhombus.'] as const) : of(shape).about), draw(shape)),
    };
  }
  return {
    key: kind === 'four' ? 'čtyři pravé úhly' : 'pravý úhel',
    figure,
    text: kind === 'four' ? ['Tento tvar má čtyři pravé úhly.', 'This shape has four right angles.'] : ['Tento tvar má aspoň jeden pravý úhel.', 'This shape has at least one right angle.'],
    truth,
    hints: [say(...RIGHT_ANGLE, draw('square')), paper],
    solution:
      shape === 'lShape'
        ? say('Písmeno L má pravých úhlů hned několik.', 'The letter L has several right angles.', draw(shape))
        : say(...rightAngles(shape), draw(shape)),
  };
}
