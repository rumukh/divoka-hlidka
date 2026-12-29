/** geometry.lines: segments, half-lines and lines, how two lines lie to each other, kinds of triangles, parts of a circle. */

import { glue } from '../czech';
import type { Explanation, Generator, LinesFigure, Option, PolygonFigure, Rng, Spot, Text, Tier } from '../types';
import { triangle } from './geometry-perimeter';
import { chance, offer, say, state, t, unsupported, weighted } from './kit';
import type { Choice, Statement } from './kit';

const SKILL = 'geometry.lines';

export const lines: Generator = (tier, mechanic, rng) => {
  if (mechanic === 'gates') return offer(SKILL, tier, mechanic, rng, choice(tier, rng));
  if (mechanic === 'tunnel') return state(SKILL, tier, statement(tier, rng));
  return unsupported(SKILL, mechanic);
};

const choice = (tier: Tier, rng: Rng): Choice =>
  weighted<(rng: Rng) => Choice>(
    rng,
    tier === 1
      ? [[whichIs, 4], [whichHas, 3], [whichStart, 3], [whereIsPoint, 4]]
      : tier === 2
        ? [[whichPair, 5], [whichTwoOfThree, 5], [whereTheyMeet, 2]]
        : [[whichSides, 5], [whichRight, 3], [whichPart, 3], [whichWidth, 3]],
  )(rng);

const statement = (tier: Tier, rng: Rng): Statement =>
  weighted<(rng: Rng) => Statement>(
    rng,
    tier === 1
      ? [[isIt, 4], [startsIn, 2], [liesOn, 4]]
      : tier === 2
        ? [[lieSo, 6], [meetIn, 2]]
        : [[isTriangle, 3], [isRight, 2], [isPart, 3], [isWide, 3]],
  )(rng);

/** A picture as an answer. */
const door = (figure: LinesFigure | PolygonFigure, why?: Text): Option => ({ label: '', figure, ...(why ? { why } : {}) });

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

type Line = LinesFigure['lines'][number];

const round = (n: number): number => Math.round(n * 100) / 100;

/** The place that lies so far from another one in the given direction; degrees run clockwise from the right. */
const towards = ([x, y]: Spot, degrees: number, distance: number): Spot => {
  const angle = (degrees * Math.PI) / 180;
  return [round(x + Math.cos(angle) * distance), round(y + Math.sin(angle) * distance)];
};

const aroundMiddle = (rng: Rng): Spot => [rng.int(46, 54), rng.int(46, 54)];
const anyTurn = (rng: Rng): number => rng.int(0, 71) * 5;
/** Tells two pictures of the same kind apart. */
const whereabouts = ({ lines: [first] }: LinesFigure): string => (first as Line).a.join(' ');

type Letters = readonly [string, string];
const LETTERS: readonly Letters[] = [['A', 'B'], ['C', 'D'], ['E', 'F'], ['K', 'L'], ['M', 'N'], ['P', 'R'], ['X', 'Y']];
const otherLetters = (rng: Rng, letters: Letters): Letters => rng.pick(LETTERS.filter(([first]) => !letters.includes(first)));

// ---------------------------------------------------------------------------------------------
// Tier 1: a segment, a half-line, a line
// ---------------------------------------------------------------------------------------------

type Type = Line['type'];

interface About {
  cs: string;
  en: string;
  rule: Text;
  /** Says what a picture shows. */
  shows: (letters: Letters) => Text;
}

const ABOUT: Record<Type, About> = {
  segment: {
    cs: 'úsečka',
    en: 'segment',
    rule: t('Úsečka má dva konce, takže se dá celá změřit.', 'A segment has two ends, so all of it can be measured.'),
    shows: ([a, b]) => t(`Tohle je úsečka. Začíná v bodě ${a} a končí v bodě ${b}.`, `This is a segment. It begins at ${a} and ends at ${b}.`),
  },
  ray: {
    cs: 'polopřímka',
    en: 'half-line',
    rule: t('Polopřímka má začátek, ale nemá konec. Jde pořád dál.', 'A half-line has a beginning, but no end. It goes on and on.'),
    shows: ([a, b]) => t(`Tohle je polopřímka. Začíná v bodě ${a} a za bodem ${b} jde pořád dál.`, `This is a half-line. It begins at ${a} and goes on and on behind ${b}.`),
  },
  line: {
    cs: 'přímka',
    en: 'line',
    rule: t('Přímka nemá začátek ani konec. Jde pořád dál na obě strany.', 'A line has no beginning and no end. It goes on in both directions.'),
    shows: () => t('Tohle je přímka. Jde pořád dál na obě strany.', 'This is a line. It goes on in both directions.'),
  },
};
const TYPES: readonly Type[] = ['segment', 'ray', 'line'];
/** How far the two points lie from the middle of the sheet. */
const REACH: Record<Type, readonly [number, number]> = { segment: [28, 28], ray: [28, 4], line: [16, 16] };

function stroke(rng: Rng, type: Type, [first, second]: Letters): LinesFigure {
  const [middle, turn] = [aroundMiddle(rng), anyTurn(rng)];
  const [back, front] = REACH[type];
  const [a, b] = [towards(middle, turn + 180, back), towards(middle, turn, front)];
  return { kind: 'lines', lines: [{ type, a, b }], points: [{ at: a, name: first }, { at: b, name: second }] };
}

const others = (rng: Rng, type: Type, letters: Letters): Option[] =>
  rng.shuffle(TYPES.filter((each) => each !== type)).map((each) => door(stroke(rng, each, letters), ABOUT[each].shows(letters)));

const EDGE = 'Co dojde až k okraji, to pokračuje dál.';
const EDGE_EN = 'What reaches the edge goes on.';

/** "Na kterém obrázku je úsečka KL?" */
function whichIs(rng: Rng): Choice {
  const [type, letters] = [rng.pick(TYPES), rng.pick(LETTERS)];
  const { cs, en, rule, shows } = ABOUT[type];
  const named = chance(rng, 0.5) ? ` ${letters.join('')}` : '';
  const right = stroke(rng, type, letters);
  return {
    key: `${cs} ${letters.join('')}`,
    prompt: t(`Na kterém obrázku je ${cs}${named}?`, `Which picture shows ${named ? 'the' : 'a'} ${en}${named}?`),
    right: door(right),
    wrong: others(rng, type, letters),
    hints: [{ text: rule }, say(`Tohle je jiná ${cs}. ${EDGE}`, `This is another ${en}. ${EDGE_EN}`, stroke(rng, type, otherLetters(rng, letters)))],
    solution: { text: shows(letters), figure: right },
  };
}

const ENDS: Record<Type, readonly Text[]> = {
  segment: [t('Která čára má začátek i konec?', 'Which of them has a beginning and an end?'), t('Která čára se dá celá změřit?', 'Which of them can be measured from end to end?')],
  ray: [t('Která čára má začátek, ale nemá konec?', 'Which of them has a beginning, but no end?'), t('Která čára jde dál jen na jednu stranu?', 'Which of them goes on in one direction only?')],
  line: [t('Která čára nemá začátek ani konec?', 'Which of them has no beginning and no end?'), t('Která čára jde dál na obě strany?', 'Which of them goes on in both directions?')],
};

function whichHas(rng: Rng): Choice {
  const [type, letters, at] = [rng.pick(TYPES), rng.pick(LETTERS), rng.int(0, 1)];
  const { cs, en, shows } = ABOUT[type];
  const right = stroke(rng, type, letters);
  return {
    key: `konce ${cs} ${at} ${letters.join('')}`,
    prompt: ENDS[type][at] as Text,
    right: door(right),
    wrong: others(rng, type, letters),
    hints: [
      say(`Podívej se na oba konce. ${EDGE}`, `Look at both ends. ${EDGE_EN}`),
      say(`Taková čára se jmenuje ${cs}. Tady je jiná ${cs}.`, `Its name is ${en}. Here is another one.`, stroke(rng, type, otherLetters(rng, letters))),
    ],
    solution: { text: shows(letters), figure: right },
  };
}

const FIRST_LETTER = say('První písmeno říká, kde polopřímka začíná.', 'The first letter tells where a half-line begins.');

function whichStart(rng: Rng): Choice {
  const [a, b] = rng.shuffle(rng.pick(LETTERS)) as [string, string];
  const [c, d] = otherLetters(rng, [a, b]);
  const right = stroke(rng, 'ray', [a, b]);
  return {
    key: `začátek ${a}${b}`,
    prompt: t(`Na kterém obrázku je polopřímka ${a}${b}?`, `Which picture shows the half-line ${a}${b}?`),
    right: door(right),
    wrong: [
      door(stroke(rng, 'ray', [b, a]), t(`Tahle polopřímka začíná v bodě ${b}, takže je to polopřímka ${b}${a}.`, `This half-line begins at ${b}, so it is the half-line ${b}${a}.`)),
      ...others(rng, 'ray', [a, b]),
    ],
    hints: [
      FIRST_LETTER,
      say(`Tohle je polopřímka ${c}${d}. Začíná v bodě ${c} a jde přes bod ${d} dál.`, `This is the half-line ${c}${d}. It begins at ${c} and goes on through ${d}.`, stroke(rng, 'ray', [c, d])),
    ],
    solution: { text: ABOUT.ray.shows([a, b]), figure: right },
  };
}

type Place = 'on' | 'beyond' | 'aside';
type Bounded = 'segment' | 'ray';

/** A segment or a half-line AB, and a point C on it, in its direction but outside, or beside it. */
function withPoint(rng: Rng, type: Bounded, place: Place, [first, second, third]: readonly [string, string, string] = ['A', 'B', 'C']): LinesFigure {
  const [middle, turn] = [aroundMiddle(rng), anyTurn(rng)];
  const [back, front, inside, outside] = type === 'segment' ? [26, 15, rng.int(-9, -2), 36] : [12, 6, 28, -32];
  const on = towards(middle, turn, inside);
  const at = place === 'on' ? on : place === 'beyond' ? towards(middle, turn, outside) : towards(on, turn + rng.pick([80, 280]), rng.int(17, 24));
  const [a, b] = [towards(middle, turn + 180, back), towards(middle, turn, front)];
  return { kind: 'lines', lines: [{ type, a, b }], points: [{ at: a, name: first }, { at: b, name: second }, { at, name: third }] };
}

/** What is said about a point on a segment and on a half-line. */
const BOUNDED: Record<Bounded, { on: readonly [string, string]; off: Text; follow: Explanation; sample: Text }> = {
  segment: {
    on: ['na úsečce AB', 'on the segment AB'],
    off: t('Úsečka končí v bodě B. Bod C je až za ním, takže na ní neleží.', 'The segment ends at B. The point C is behind it, so it is not on the segment.'),
    follow: say('Přejeď prstem od bodu A k bodu B. Potkáš cestou bod C?', 'Move your finger from A to B. Do you meet C on the way?'),
    sample: t('Tady bod M na úsečce KL neleží. Je až za jejím koncem.', 'Here the point M does not lie on the segment KL. It is behind its end.'),
  },
  ray: {
    on: ['na polopřímce AB', 'on the half-line AB'],
    off: t('Polopřímka začíná v bodě A. Bod C je na druhé straně, takže na ní neleží.', 'The half-line begins at A. The point C is on the other side, so it is not on the half-line.'),
    follow: say('Přejeď prstem od bodu A přes bod B dál. Potkáš bod C?', 'Move your finger from A through B and on. Do you meet C?'),
    sample: t('Tady bod M na polopřímce KL neleží. Je před jejím začátkem.', 'Here the point M does not lie on the half-line KL. It is before its beginning.'),
  },
};
const ASIDE = t('Bod C leží vedle čáry.', 'The point C lies beside the line.');

const lookAlong = (rng: Rng, type: Bounded): Explanation[] => [BOUNDED[type].follow, { text: BOUNDED[type].sample, figure: withPoint(rng, type, 'beyond', ['K', 'L', 'M']) }];

function whereIsPoint(rng: Rng): Choice {
  const type = rng.pick(['segment', 'ray'] as const);
  const { on: [cs, en], off } = BOUNDED[type];
  const right = withPoint(rng, type, 'on');
  return {
    key: `bod ${type} ${whereabouts(right)}`,
    prompt: t(`Na kterém obrázku leží bod C ${cs}?`, `In which picture does the point C lie ${en}?`),
    right: door(right),
    wrong: [door(withPoint(rng, type, 'beyond'), off), door(withPoint(rng, type, 'aside'), ASIDE)],
    hints: lookAlong(rng, type),
    solution: say(`Čára prochází bodem C, takže bod C leží ${cs}.`, `The line runs through C, so the point C lies ${en}.`, right),
  };
}

/** "Na obrázku je polopřímka." */
function isIt(rng: Rng): Statement {
  const [type, letters, truth] = [rng.pick(TYPES), rng.pick(LETTERS), chance(rng, 0.5)];
  const said = truth ? type : rng.pick(TYPES.filter((each) => each !== type));
  const named = chance(rng, 0.4) ? ` ${letters.join('')}` : '';
  const figure = stroke(rng, type, letters);
  return {
    key: `je to ${said}, ${type} ${letters.join('')}`,
    prompt: t(`Na obrázku je ${ABOUT[said].cs}${named}.`, `The picture shows ${named ? 'the' : 'a'} ${ABOUT[said].en}${named}.`),
    figure,
    truth,
    hints: [{ text: ABOUT[said].rule }, say(`Podívej se na oba konce. ${EDGE}`, `Look at both ends. ${EDGE_EN}`)],
    solution: { text: ABOUT[type].shows(letters), figure },
  };
}

function startsIn(rng: Rng): Statement {
  const [a, b] = rng.shuffle(rng.pick(LETTERS)) as [string, string];
  const truth = chance(rng, 0.5);
  const said = truth ? `${a}${b}` : `${b}${a}`;
  const figure = stroke(rng, 'ray', [a, b]);
  return {
    key: `začíná ${said} ${truth}`,
    prompt: t(`Na obrázku je polopřímka ${said}.`, `The picture shows the half-line ${said}.`),
    figure,
    truth,
    hints: [FIRST_LETTER, say(`${EDGE} Ve kterém bodě tedy tahle polopřímka začíná?`, `${EDGE_EN} So at which point does this half-line begin?`)],
    solution: say(`Polopřímka začíná v bodě ${a}, takže je to polopřímka ${a}${b}.`, `The half-line begins at ${a}, so it is the half-line ${a}${b}.`, figure),
  };
}

function liesOn(rng: Rng): Statement {
  const [type, truth] = [rng.pick(['segment', 'ray'] as const), chance(rng, 0.5)];
  const place: Place = truth ? 'on' : rng.pick(['beyond', 'beyond', 'aside'] as const);
  const { on: [cs, en], off } = BOUNDED[type];
  const figure = withPoint(rng, type, place);
  return {
    key: `leží ${type} ${place} ${whereabouts(figure)}`,
    prompt: t(`Bod C leží ${cs}.`, `The point C lies ${en}.`),
    figure,
    truth,
    hints: lookAlong(rng, type),
    solution: { text: truth ? t('Čára prochází bodem C.', 'The line runs through C.') : place === 'beyond' ? off : ASIDE, figure },
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 2: how two lines lie
// ---------------------------------------------------------------------------------------------

/** Leaning lines meet outside the sheet and look almost parallel. */
type Lie = 'parallel' | 'crossing' | 'leaning' | 'perpendicular';

/** A line by a point on it and its direction. */
interface Course {
  through: Spot;
  turn: number;
}

/** No letters that are Czech words. */
const NAMES = [['p', 'q', 'r'], ['m', 'n', 'p'], ['e', 'f', 'g']] as const;

const ruled = (courses: readonly Course[], names: readonly string[] = []): LinesFigure => ({
  kind: 'lines',
  lines: courses.map(({ through, turn }, i) => ({ type: 'line', a: towards(through, turn + 180, 20), b: towards(through, turn, 20), ...(names[i] ? { name: names[i] } : {}) })),
});

function pair(rng: Rng, lie: Lie): [Course, Course] {
  const [middle, turn] = [aroundMiddle(rng), rng.int(0, 35) * 5];
  if (lie === 'crossing' || lie === 'perpendicular') {
    return [{ through: middle, turn }, { through: middle, turn: turn + (lie === 'perpendicular' ? 90 : rng.pick([40, 50, 60, 120, 130, 140])) }];
  }
  const half = rng.int(12, 18);
  const lean = lie === 'leaning' ? rng.pick([-8, 8]) : 0;
  return [{ through: towards(middle, turn + 90, half), turn: turn + lean }, { through: towards(middle, turn - 90, half), turn: turn - lean }];
}

/** The picture with an arc and a dot where the right angle is. */
const marked = (figure: LinesFigure, { through, turn }: Course): LinesFigure => ({ ...figure, right: [{ at: through, from: turn }] });

const LIES: Record<Lie, Text> = {
  parallel: t('Tyhle přímky jsou pořád stejně daleko od sebe. Jsou to rovnoběžky.', 'These lines keep the same distance. They are parallel.'),
  crossing: t('Tyhle přímky se protínají, ale ne do pravého úhlu.', 'These lines cross, but not at a right angle.'),
  leaning: t('Tyhle přímky se k sobě blíží. Za okrajem obrázku se protnou.', 'These lines come closer and closer. They cross outside the picture.'),
  perpendicular: t('Tyhle přímky svírají pravý úhel. Jsou to kolmice.', 'These lines make a right angle. They are perpendicular.'),
};

const PROLONG = say('Prodluž si přímky v duchu dál. Blíží se k sobě, nebo ne?', 'Draw the lines on in your mind. Do they come closer or not?');
const MARK = say('Přilož v duchu k průsečíku roh sešitu. Musí přesně sedět.', 'In your mind, put the corner of an exercise book where the lines cross. It has to fit exactly.');

/** What makes two lines parallel or perpendicular, with another example. */
function ruleOf(rng: Rng, relation: Relation): Explanation {
  if (relation === 'parallel') return say('Rovnoběžky jsou pořád stejně daleko od sebe. Nikdy se neprotnou.', 'Parallel lines keep the same distance. They never cross.', ruled(pair(rng, 'parallel')));
  if (relation === 'crossing') return say('Různoběžky se někde protnou, třeba až za okrajem obrázku.', 'Lines that are not parallel cross somewhere, perhaps outside the picture.', ruled(pair(rng, 'leaning')));
  const courses = pair(rng, 'perpendicular');
  return say('Kolmice svírají pravý úhel. Značí se obloučkem s tečkou.', 'Perpendicular lines make a right angle. It is marked with an arc and a dot.', marked(ruled(courses), courses[0]));
}

const WHICH_PAIR = {
  parallel: t('Na kterém obrázku jsou rovnoběžky?', 'Which picture shows parallel lines?'),
  crossing: t('Na kterém obrázku jsou různoběžky?', 'In which picture are the lines not parallel?'),
  perpendicular: t('Na kterém obrázku jsou kolmice?', 'Which picture shows perpendicular lines?'),
};

function whichPair(rng: Rng): Choice {
  const names = rng.pick(NAMES);
  const asked = rng.pick(['parallel', 'crossing', 'perpendicular'] as const);
  const lie: Lie = asked === 'crossing' ? rng.pick(['crossing', 'leaning', 'leaning'] as const) : asked;
  const courses = pair(rng, lie);
  const right = ruled(courses, names);
  const wrong = { parallel: ['leaning', 'crossing', 'perpendicular'], crossing: ['parallel', 'parallel'], perpendicular: ['crossing', 'crossing', 'parallel'] } as const;
  return {
    key: `${asked} ${lie} ${whereabouts(right)}`,
    prompt: WHICH_PAIR[asked],
    right: door(right),
    wrong: rng.shuffle<Lie>(wrong[asked]).map((each) => door(ruled(pair(rng, each), names), LIES[each])),
    hints: [ruleOf(rng, asked), asked === 'perpendicular' ? MARK : PROLONG],
    solution: {
      text: lie === 'crossing' ? t('Tyhle přímky se protínají. Jsou to různoběžky.', 'These lines cross, so they are not parallel.') : LIES[lie],
      figure: lie === 'perpendicular' ? marked(right, courses[0]) : right,
    },
  };
}

type Relation = 'parallel' | 'perpendicular' | 'crossing';

interface Trio {
  courses: readonly [Course, Course, Course];
  /** How the first and the second, the first and the third, the second and the third line lie. */
  lie: readonly [Relation, Relation, Relation];
}

/** Two lines that are parallel or perpendicular, and a third one across. */
function trio(rng: Rng, special: 'parallel' | 'perpendicular', square = false): Trio {
  const [middle, turn] = [aroundMiddle(rng), rng.int(0, 35) * 5];
  if (special === 'parallel') {
    const across: Relation = square ? 'perpendicular' : 'crossing';
    return {
      courses: [{ through: towards(middle, turn + 90, 15), turn }, { through: towards(middle, turn - 90, 15), turn }, { through: middle, turn: turn + (square ? 90 : rng.pick([50, 60, 120, 130])) }],
      lie: ['parallel', across, across],
    };
  }
  // The three lines cut out a triangle with a right angle.
  const corner = towards(middle, turn + 225, 20);
  return {
    courses: [{ through: corner, turn }, { through: corner, turn: turn + 90 }, { through: towards(middle, turn + 45, 9), turn: turn + 135 + rng.pick([-8, 0, 8]) }],
    lie: ['perpendicular', 'crossing', 'crossing'],
  };
}

/** Where two lines cross, with the direction of the first one. */
function meeting(one: Course, two: Course): Course {
  const [a, b] = [one.turn, two.turn].map((degrees) => (degrees * Math.PI) / 180) as [number, number];
  const [dx, dy] = [two.through[0] - one.through[0], two.through[1] - one.through[1]];
  return { through: towards(one.through, one.turn, (dx * Math.sin(b) - dy * Math.cos(b)) / Math.sin(b - a)), turn: one.turn };
}

const only = (p: string, q: string): Explanation => say(`Hledej jen přímky ${p} a ${q}. Třetí přímky si nevšímej.`, `Look for the lines ${p} and ${q} only. Do not mind the third line.`);

const RELATIONS: Record<Relation, { cs: string; en: string }> = {
  parallel: { cs: 'rovnoběžné', en: 'parallel' },
  perpendicular: { cs: 'kolmé', en: 'perpendicular' },
  crossing: { cs: 'různoběžné', en: 'not parallel' },
};

/** "Na kterém obrázku jsou rovnoběžné přímky p a q?", with a third line on every picture. */
function whichTwoOfThree(rng: Rng): Choice {
  const [p, q, r] = rng.pick(NAMES);
  const special = rng.pick(['parallel', 'perpendicular'] as const);
  const { cs, en } = RELATIONS[special];
  const { courses } = trio(rng, special);
  const right = ruled(courses, [p, q, r]);
  const wrong = (names: readonly [string, string, string]): Option => door(ruled(trio(rng, special).courses, names), t(`Tady jsou ${cs} přímky ${names[0]} a ${names[1]}.`, `Here the lines ${names[0]} and ${names[1]} are ${en}.`));
  return {
    key: `tři ${special} ${p} ${whereabouts(right)}`,
    prompt: t(`Na kterém obrázku jsou ${cs} přímky ${p} a ${q}?`, `In which picture are the lines ${p} and ${q} ${en}?`),
    right: door(right),
    wrong: [wrong([p, r, q]), wrong([q, r, p])],
    hints: [ruleOf(rng, special), only(p, q)],
    solution: say(
      special === 'parallel' ? `Přímky ${p} a ${q} jsou pořád stejně daleko od sebe. Jsou rovnoběžné.` : `Přímky ${p} a ${q} svírají pravý úhel. Jsou kolmé.`,
      special === 'parallel' ? `The lines ${p} and ${q} keep the same distance. They are parallel.` : `The lines ${p} and ${q} make a right angle. They are perpendicular.`,
      special === 'parallel' ? right : marked(right, courses[0]),
    ),
  };
}

/** "Přímky p a r jsou kolmé.", with three lines to look at. */
function lieSo(rng: Rng): Statement {
  const names = rng.shuffle(rng.pick(NAMES));
  const truth = chance(rng, 0.5);
  const { courses, lie } = weighted(rng, [
    [() => trio(rng, 'parallel'), 1],
    [() => trio(rng, 'parallel', true), 1],
    [() => trio(rng, 'perpendicular'), 1],
  ])();
  // Perpendicular lines cross, too, so nothing is said about that.
  const sentences = lie.flatMap((real, i) => (['parallel', 'perpendicular', 'crossing'] as const).filter((said) => (said === real) === truth && !(said === 'crossing' && real === 'perpendicular')).map((said) => ({ real, said, i })));
  const { real, said, i } = rng.pick(sentences);
  const [one, two] = [[0, 1], [0, 2], [1, 2]][i] as [number, number];
  const [p, q] = [names[one], names[two]].sort() as [string, string];
  const figure = ruled(courses, names);
  return {
    key: `leží ${p}${q} ${said} ${real} ${whereabouts(figure)}`,
    prompt: t(`Přímky ${p} a ${q} jsou ${RELATIONS[said].cs}.`, `The lines ${p} and ${q} are ${RELATIONS[said].en}.`),
    figure,
    truth,
    hints: [ruleOf(rng, said), only(p, q)],
    solution: say(
      `Přímky ${p} a ${q} jsou ${RELATIONS[real].cs}.`,
      `The lines ${p} and ${q} are ${RELATIONS[real].en}.`,
      real === 'perpendicular' ? marked(figure, meeting(courses[one] as Course, courses[two] as Course)) : figure,
    ),
  };
}

type Meeting = 'at' | 'first' | 'second' | 'beside';

function withMeeting(rng: Rng, names: readonly string[], where: Meeting): LinesFigure {
  const [one, two] = pair(rng, 'crossing');
  const turn = where === 'first' ? one.turn : where === 'second' ? two.turn : (one.turn + two.turn) / 2;
  return { ...ruled([one, two], names), points: [{ at: where === 'at' ? one.through : towards(one.through, turn, 24), name: 'X' }] };
}

function meetingRules(rng: Rng): Explanation[] {
  const [one, two] = pair(rng, 'crossing');
  return [
    say('Průsečík je místo, kde se dvě přímky protnou.', 'The point of intersection is the place where two lines cross.', { ...ruled([one, two]), points: [{ at: one.through, name: 'P' }] }),
    say('Průsečík leží na obou přímkách zároveň.', 'The point of intersection lies on both lines at the same time.'),
  ];
}

/** Where the point X lies: on both lines, on one or on none. */
const pointLies = (where: Meeting, [p, q]: readonly string[]): Text =>
  where === 'at'
    ? t(`Bod X leží na přímce ${p} i na přímce ${q}. Je to jejich průsečík.`, `The point X lies on the line ${p} and on the line ${q}. It is where they cross.`)
    : where === 'beside'
      ? t('Bod X tu neleží na žádné z přímek.', 'Here the point X does not lie on either line.')
      : t(`Bod X tu leží jen na přímce ${where === 'first' ? p : q}.`, `Here the point X lies only on the line ${where === 'first' ? p : q}.`);

function whereTheyMeet(rng: Rng): Choice {
  const names = rng.pick(NAMES).slice(0, 2);
  const [p, q] = names as [string, string];
  const right = withMeeting(rng, names, 'at');
  return {
    key: `průsečík ${p} ${whereabouts(right)}`,
    prompt: t(`Na kterém obrázku je bod X průsečík přímek ${p} a ${q}?`, `In which picture is X the point where the lines ${p} and ${q} cross?`),
    right: door(right),
    wrong: rng.shuffle<Meeting>(['first', 'second', 'beside']).map((where) => door(withMeeting(rng, names, where), pointLies(where, names))),
    hints: meetingRules(rng),
    solution: { text: pointLies('at', names), figure: right },
  };
}

function meetIn(rng: Rng): Statement {
  const names = rng.pick(NAMES).slice(0, 2);
  const [p, q] = names as [string, string];
  const truth = chance(rng, 0.5);
  const where: Meeting = truth ? 'at' : rng.pick(['first', 'second', 'beside'] as const);
  const figure = withMeeting(rng, names, where);
  return {
    key: `protnou ${p} ${where} ${whereabouts(figure)}`,
    prompt: t(`Bod X je průsečík přímek ${p} a ${q}.`, `X is the point where the lines ${p} and ${q} cross.`),
    figure,
    truth,
    hints: meetingRules(rng),
    solution: { text: pointLies(where, names), figure },
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: triangles
// ---------------------------------------------------------------------------------------------

type Corner = [number, number];

function rotated(corners: readonly Corner[], degrees: number): Corner[] {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return corners.map(([x, y]) => [round(x * cos - y * sin), round(x * sin + y * cos)]);
}

type Sides = 'equal' | 'two' | 'none';

/** Lengths of a triangle of the given kind that is not too flat. */
function lengths(rng: Rng, sides: Sides): [number, number, number] {
  for (;;) {
    const [a, b, c] = [rng.int(5, 12), rng.int(5, 12), rng.int(5, 12)];
    if (sides === 'equal') return [a, a, a];
    if (sides === 'two' && b !== a && b > a * 0.5 && b < a * 1.5) return rng.shuffle([a, a, b]) as [number, number, number];
    if (sides === 'none' && new Set([a, b, c]).size === 3 && Math.max(a, b, c) < 0.44 * (a + b + c)) return [a, b, c];
  }
}

const sample = (sides: readonly [number, number, number], turn = 0): PolygonFigure => ({
  kind: 'polygon',
  corners: rotated(triangle(...sides).corners, turn),
  sides: sides.map((length) => glue(`${length} cm`)),
});
const measured = (rng: Rng, sides: readonly [number, number, number]): PolygonFigure => sample(sides, rng.int(0, 11) * 30);

function aboutSides(sides: readonly number[]): Text {
  const [low, middle, high] = sides.slice().sort((a, b) => a - b) as [number, number, number];
  const other = low === middle ? high : low;
  if (low === high) return t(`Všechny tři strany měří ${low} cm. Je rovnostranný.`, `All three sides measure ${low} cm. It is equilateral.`);
  if (low === middle || middle === high) return t(`Dvě strany měří ${middle} cm a třetí ${other} cm. Je rovnoramenný.`, `Two sides measure ${middle} cm and the third one ${other} cm. It is isosceles.`);
  return t(`Strany měří ${low} cm, ${middle} cm a ${high} cm. Každá je jiná.`, `The sides measure ${low} cm, ${middle} cm and ${high} cm. They are all different.`);
}

const SIDES: Record<Sides, { which: Text; is: Text; rule: Explanation }> = {
  equal: {
    which: t('Který trojúhelník je rovnostranný?', 'Which triangle is equilateral?'),
    is: t('Trojúhelník je rovnostranný.', 'The triangle is equilateral.'),
    rule: say('Rovnostranný trojúhelník má všechny tři strany stejně dlouhé.', 'All three sides of an equilateral triangle are equally long.', { ...sample([4, 4, 4]), mark: [0, 1, 2] }),
  },
  two: {
    which: t('Který trojúhelník je rovnoramenný?', 'Which triangle is isosceles?'),
    is: t('Trojúhelník je rovnoramenný.', 'The triangle is isosceles.'),
    rule: say('Rovnoramenný trojúhelník má dvě stejně dlouhé strany. Říká se jim ramena.', 'An isosceles triangle has two sides of the same length.', { ...sample([4, 4, 3]), mark: [0, 1] }),
  },
  none: {
    which: t('Který trojúhelník má každou stranu jinak dlouhou?', 'Which triangle has three sides of different lengths?'),
    is: t('Trojúhelník má každou stranu jinak dlouhou.', 'The three sides of the triangle have different lengths.'),
    rule: say('Porovnávej strany po dvou. Žádné dvě nesmějí být stejné.', 'Compare the sides in pairs. No two may be the same.', sample([4, 3, 5])),
  },
};
const COMPARE = say('Nedívej se, jak je trojúhelník otočený. Porovnej čísla u stran.', 'Do not mind the way the triangle is turned. Compare the numbers beside its sides.');

function whichSides(rng: Rng): Choice {
  const kind = weighted(rng, [['equal', 2], ['two', 3], ['none', 2]] as const);
  const sides = lengths(rng, kind);
  const right = measured(rng, sides);
  // An equilateral triangle is isosceles, too, so it is never offered beside one.
  const wrong: Record<Sides, readonly Sides[]> = { equal: ['two', 'two', 'none'], two: ['none', 'none', 'none'], none: ['two', 'equal', 'two'] };
  return {
    key: `${kind} ${sides.slice().sort((a, b) => a - b).join(' ')}`,
    prompt: SIDES[kind].which,
    right: door(right),
    wrong: wrong[kind].map((each) => {
      const those = lengths(rng, each);
      return door(measured(rng, those), aboutSides(those));
    }),
    hints: [SIDES[kind].rule, COMPARE],
    solution: { text: aboutSides(sides), figure: right },
  };
}

function isTriangle(rng: Rng): Statement {
  const said = weighted(rng, [['equal', 2], ['two', 3], ['none', 1]] as const);
  const truth = chance(rng, 0.5);
  const real: Sides = truth ? said : said === 'equal' ? rng.pick(['two', 'none'] as const) : said === 'two' ? 'none' : 'two';
  const sides = lengths(rng, real);
  const figure = measured(rng, sides);
  return {
    key: `je ${said} ${sides.join(' ')}`,
    prompt: SIDES[said].is,
    figure,
    truth,
    hints: [SIDES[said].rule, COMPARE],
    solution: { text: aboutSides(sides), figure },
  };
}

type Widest = 'right' | 'sharp' | 'blunt';

/** A triangle by two of its angles, without lengths. The first one is the widest. */
function angled(rng: Rng, widest: Widest): PolygonFigure {
  const [first, second] = widest === 'right' ? [90, rng.int(6, 11) * 5] : widest === 'sharp' ? [rng.int(54, 64), rng.int(54, 64)] : [rng.int(112, 122), rng.int(26, 34)];
  const [a, b] = [first, second].map((degrees) => (degrees * Math.PI) / 180) as [number, number];
  const slant = (10 * Math.sin(b)) / Math.sin(a + b);
  return { kind: 'polygon', corners: rotated([[0, 0], [slant * Math.cos(a), -slant * Math.sin(a)], [10, 0]], rng.int(0, 71) * 5), sides: ['', '', ''] };
}

const RIGHT_RULE = say('Pravoúhlý trojúhelník má jeden pravý úhel. Takový má každý roh sešitu.', 'A right-angled triangle has one right angle, like every corner of an exercise book.', { kind: 'polygon', corners: [[0, 0], [7, 0], [0, 5]], sides: ['', '', ''], right: [0] });
const TRY_BOOK = say('Přilož v duchu roh sešitu ke každému vrcholu. Někde musí přesně sedět.', 'In your mind, put the corner of a book to every corner. It has to fit exactly somewhere.');
const ANGLES: Record<Widest, Text> = {
  right: t('V jednom vrcholu je pravý úhel, takže je pravoúhlý.', 'There is a right angle in one corner, so it is right-angled.'),
  sharp: t('Všechny tři úhly jsou menší než pravý.', 'All three angles are smaller than a right angle.'),
  blunt: t('Jeden úhel je větší než pravý a druhé dva jsou malé.', 'One angle is larger than a right angle, and the other two are small.'),
};

const wherePointed = ({ corners }: PolygonFigure): string => (corners[1] as Corner).join(' ');

function whichRight(rng: Rng): Choice {
  const right = angled(rng, 'right');
  return {
    key: `pravoúhlý ${wherePointed(right)}`,
    prompt: t('Který trojúhelník je pravoúhlý?', 'Which triangle is right-angled?'),
    right: door(right),
    wrong: (['blunt', 'sharp', 'blunt'] as const).map((each) => door(angled(rng, each), ANGLES[each])),
    hints: [RIGHT_RULE, TRY_BOOK],
    solution: { text: ANGLES.right, figure: { ...right, right: [0] } },
  };
}

function isRight(rng: Rng): Statement {
  const truth = chance(rng, 0.5);
  const widest: Widest = truth ? 'right' : rng.pick(['sharp', 'blunt'] as const);
  const figure = angled(rng, widest);
  return {
    key: `je pravoúhlý ${widest} ${wherePointed(figure)}`,
    prompt: t('Trojúhelník je pravoúhlý.', 'The triangle is right-angled.'),
    figure,
    truth,
    hints: [RIGHT_RULE, TRY_BOOK],
    solution: { text: ANGLES[widest], figure: truth ? { ...figure, right: [0] } : figure },
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: circles
// ---------------------------------------------------------------------------------------------

type Part = 'radius' | 'diameter' | 'chord' | 'beyond';

const MIDDLE: Spot = [50, 50];
const RADIUS = 30;
/** A larger circle has room for a length. */
const WIDE = 38;

/** The segment of a circle around the middle of the sheet. */
function spokes(part: Part, turn: number, radius = RADIUS): [Spot, Spot] {
  const at = (degrees: number): Spot => towards(MIDDLE, degrees, radius);
  if (part === 'diameter') return [at(turn + 180), at(turn)];
  if (part === 'chord') return [at(turn - 60), at(turn + 60)];
  return [MIDDLE, towards(MIDDLE, turn, part === 'radius' ? radius : radius + 13)];
}

function circle(rng: Rng, part: Part, [first, second]: Letters): LinesFigure {
  const [a, b] = spokes(part, anyTurn(rng));
  const ends = a === MIDDLE ? [{ at: b, name: first }] : [{ at: a, name: first }, { at: b, name: second }];
  return { kind: 'lines', lines: [{ type: 'segment', a, b, tone: 'b' }], circles: [{ center: MIDDLE, radius: RADIUS }], points: [{ at: MIDDLE, name: 'S' }, ...ends] };
}

const PARTS: Record<Part, (letters: Letters) => Text> = {
  radius: ([a]) => t(`Úsečka S${a} vede ze středu na kružnici. Je to poloměr.`, `The segment S${a} leads from the centre to the circle. It is a radius.`),
  diameter: ([a, b]) => t(`Úsečka ${a}${b} spojuje dva body kružnice a jde přes střed. Je to průměr.`, `The segment ${a}${b} joins two points of the circle through the centre. It is a diameter.`),
  chord: ([a, b]) => t(`Úsečka ${a}${b} neprochází středem S.`, `The segment ${a}${b} does not pass through the centre S.`),
  beyond: ([a]) => t(`Úsečka S${a} nekončí na kružnici, ale až za ní.`, `The segment S${a} does not end on the circle, but behind it.`),
};
const PART_RULES = {
  radius: { cs: 'poloměr', en: 'radius', rule: say('Poloměr vede ze středu na kružnici.', 'A radius leads from the centre to the circle.') },
  diameter: { cs: 'průměr', en: 'diameter', rule: say('Průměr spojuje dva body kružnice a jde přesně přes střed.', 'A diameter joins two points of the circle and passes exactly through the centre.') },
};
const CENTRE = say('Najdi nejdřív střed S. Kde úsečka začíná a kde končí?', 'First find the centre S. Where does the segment begin, and where does it end?');

function whichPart(rng: Rng): Choice {
  const [asked, letters] = [rng.pick(['radius', 'diameter'] as const), rng.pick(LETTERS)];
  const { cs, en, rule } = PART_RULES[asked];
  const right = circle(rng, asked, letters);
  const wrong = (['radius', 'diameter', 'chord', 'beyond'] as const).filter((each) => each !== asked);
  return {
    key: `${asked} ${letters.join('')} ${whereabouts(right)}`,
    prompt: t(`Na kterém obrázku je vyznačený ${cs}?`, `Which picture shows a ${en}?`),
    right: door(right),
    wrong: rng.shuffle(wrong).map((each) => door(circle(rng, each, letters), PARTS[each](letters))),
    hints: [rule, CENTRE],
    solution: { text: PARTS[asked](letters), figure: right },
  };
}

function isPart(rng: Rng): Statement {
  const [said, letters, truth] = [rng.pick(['radius', 'diameter'] as const), rng.pick(LETTERS), chance(rng, 0.5)];
  const { cs, en, rule } = PART_RULES[said];
  const part: Part = truth ? said : said === 'radius' ? rng.pick(['diameter', 'chord', 'beyond'] as const) : rng.pick(['radius', 'chord', 'chord'] as const);
  const name = part === 'radius' || part === 'beyond' ? `S${letters[0]}` : letters.join('');
  const figure = circle(rng, part, letters);
  return {
    key: `je ${said} ${part} ${name}`,
    prompt: t(`Úsečka ${name} je ${cs} kružnice.`, `The segment ${name} is a ${en} of the circle.`),
    figure,
    truth,
    hints: [rule, CENTRE],
    solution: { text: PARTS[part](letters), figure },
  };
}

/** A circle with the length of its radius or its diameter. */
function sized(rng: Rng, part: 'radius' | 'diameter', length: number): LinesFigure {
  const [a, b] = spokes(part, anyTurn(rng), WIDE);
  return { kind: 'lines', lines: [{ type: 'segment', a, b, tone: 'b', name: glue(`${length} cm`) }], circles: [{ center: MIDDLE, radius: WIDE }], points: [{ at: MIDDLE, name: 'S' }] };
}

const TWICE = say('Průměr se skládá ze dvou poloměrů.', 'A diameter is made of two radii.', {
  kind: 'lines',
  lines: [{ type: 'segment', a: MIDDLE, b: [20, 50], tone: 'a' }, { type: 'segment', a: MIDDLE, b: [80, 50], tone: 'b' }],
  circles: [{ center: MIDDLE, radius: RADIUS }],
  points: [{ at: MIDDLE, name: 'S' }],
});
const bothSizes = (radius: number, figure: LinesFigure): Explanation =>
  say(`Poloměr je ${radius} cm, průměr 2 · ${radius} = ${2 * radius} cm.`, `The radius is ${radius} cm, the diameter 2 · ${radius} = ${2 * radius} cm.`, figure);

function whichWidth(rng: Rng): Choice {
  const radius = rng.int(3, 9);
  const wide = chance(rng, 0.5);
  const [asked, given] = wide ? (['diameter', 'radius'] as const) : (['radius', 'diameter'] as const);
  const [length, shown] = wide ? [2 * radius, radius] : [radius, 2 * radius];
  const { cs, en } = PART_RULES[asked];
  const right = sized(rng, given, shown);
  const wrong = (part: 'radius' | 'diameter', n: number): Option => door(sized(rng, part, n), t(`Tady ${n} cm měří ${PART_RULES[part].cs}.`, `Here ${n} cm is the ${PART_RULES[part].en}.`));
  return {
    key: `kružnice ${asked} ${length}`,
    prompt: t(`Na kterém obrázku má kružnice ${cs} ${length} cm?`, `In which picture is the ${en} of the circle ${length} cm?`),
    right: door(right),
    wrong: [wrong(given, length), wrong(asked, shown), wrong(asked, wide ? 2 * length : length + 2)],
    hints: [TWICE, say('Na každém obrázku je vyznačený buď poloměr, nebo průměr. Všímej si, co z toho to je.', 'Every picture shows either a radius or a diameter. Look which one it is.')],
    solution: bothSizes(radius, right),
  };
}

function isWide(rng: Rng): Statement {
  const radius = rng.int(3, 12);
  const wide = chance(rng, 0.5);
  const truth = chance(rng, 0.5);
  const [real, shown] = wide ? [2 * radius, radius] : [radius, 2 * radius];
  const said = truth ? real : rng.pick(wide ? [radius, radius + 2, 4 * radius] : [2 * radius, 4 * radius, 2 * radius - 2]);
  const { cs, en } = PART_RULES[wide ? 'diameter' : 'radius'];
  const figure = sized(rng, wide ? 'radius' : 'diameter', shown);
  return {
    key: `kružnice ${en} ${said} ${shown}`,
    prompt: t(`${wide ? 'Průměr' : 'Poloměr'} kružnice je ${said} cm.`, `The ${en} of the circle is ${said} cm.`),
    figure,
    truth,
    hints: [TWICE, say(`Co je na obrázku vyznačené, poloměr, nebo průměr? Věta mluví o tom, jaký je ${cs}.`, `Does the picture show the radius or the diameter? The sentence is about the ${en}.`)],
    solution: bothSizes(radius, figure),
  };
}
