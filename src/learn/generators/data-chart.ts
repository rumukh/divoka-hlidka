/** data.chart: reading column charts and tables, comparing and adding what they say. */

import { NOUNS, count, many, num, past, times, words } from '../czech';
import type { Noun } from '../czech';
import { countEn, manyEn, timesEn, wordsEn } from '../english';
import type { ChartFigure, Explanation, Generator, PickTask, Rng, TableFigure, Text, Tier, TunnelTask } from '../types';
import { BATS, CHILDREN, GATHERERS, POST, atPost, did, didBoth } from './cast';
import type { Person } from './cast';
import { capital, chance, farApart, keyOf, optionCount, pose, range, say, shuffleOptions, slip, sum, t, verdict, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'data.chart' as const;

export const chart: Generator = (tier, mechanic, rng, wish) => {
  const post = atPost(wish);
  if (mechanic === 'pick' && chance(rng, tier === 1 ? 0.45 : 0.25)) return who(tier, rng, post);
  if (mechanic === 'tunnel' && chance(rng, tier === 2 ? 0.3 : 0.6)) return tier === 3 ? examClaim(rng, post) : whoClaim(tier, rng, post);
  return pose(SKILL, tier, mechanic, rng, problem(tier, rng, post));
};

type Ask = (rng: Rng, post: boolean) => Problem;

const problem = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1
    ? weighted<Ask>(rng, [[(r, p) => value(1, r, p), 5], [cell, 2]])(rng, post)
    : tier === 2
      ? weighted<Ask>(rng, [[(r, p) => value(2, r, p), 2], [difference, 5], [catchUp, 1], [bothNights, 2]])(rng, post)
      : weighted<Ask>(rng, [[everyone, 3], [pair, 2], [howManyTimes, 3], [columnSum, 2], [twoPairs, 1]])(rng, post);

// ---------------------------------------------------------------------------------------------
// What the columns stand for, and all the sentences about them
// ---------------------------------------------------------------------------------------------

type Pair = readonly [string, string];

interface Topic {
  id: string;
  noun: Noun;
  /** Label of the value axis. */
  unit: Pair;
  labels: Pair[];
  /** The names can stand on lanterns as answers to "Kdo…?" */
  who: boolean;
  /** "Vlnka", "v lese": the column in a hint. */
  short: Pair[];
  value: (i: number) => Pair;
  is: (i: number, n: number) => Pair;
  most: (fewest: boolean) => Pair;
  isMost: (i: number, fewest: boolean) => Pair;
  exactly: (n: number) => Pair;
  more: (i: number, j: number) => Pair;
  isMore: (i: number, j: number, n: number) => Pair;
  both: (i: number, j: number) => Pair;
  isBoth: (i: number, j: number, n: number) => Pair;
  all: () => Pair;
  isAll: (n: number) => Pair;
  times: (i: number, j: number) => Pair;
  isTimes: (i: number, j: number, n: number) => Pair;
  isHalf: (i: number) => Pair;
  sameTogether: (i: number, j: number, k: number) => Pair;
  /** "Kolik komárů musí Vlnka ještě chytit, aby jich měla stejně jako Rezek?" Only for people. */
  needs?: (i: number, j: number) => Pair;
}

interface Deed {
  id: string;
  noun: Noun;
  done: string;
  to: string;
  en: string;
  enPast: string;
  people: readonly Person[];
}
const DEEDS: readonly Deed[] = [
  { id: 'komáři', noun: NOUNS.mosquito, done: 'chytil', to: 'chytit', en: 'catch', enPast: 'caught', people: BATS },
  { id: 'kaštany', noun: NOUNS.chestnut, done: 'nasbíral', to: 'nasbírat', en: 'collect', enPast: 'collected', people: CHILDREN },
  { id: 'hvězdy', noun: NOUNS.star, done: 'napočítal', to: 'napočítat', en: 'count', enPast: 'counted', people: CHILDREN },
];
const POST_DEEDS: readonly Deed[] = [
  { id: 'oříšky', noun: NOUNS.nut, done: 'nasbíral', to: 'nasbírat', en: 'gather', enPast: 'gathered', people: GATHERERS },
  { id: 'dopisy', noun: NOUNS.letter, done: 'roznesl', to: 'roznést', en: 'deliver', enPast: 'delivered', people: POST },
  { id: 'známky', noun: NOUNS.stamp, done: 'nalepil', to: 'nalepit', en: 'stick on', enPast: 'stuck on', people: CHILDREN },
];

/** Bats catch mosquitoes, children collect chestnuts or count stars; at the post office there are nuts, letters and stamps. */
function people(rng: Rng, howMany: number, post: boolean): Topic {
  const { id, noun, done, to, en, enPast, people: group } = rng.pick<Deed>(post ? POST_DEEDS : DEEDS);
  let chosen: Person[];
  // At least one of them is male, so "všichni" is right.
  do chosen = rng.shuffle<Person>(group).slice(0, howMany);
  while (chosen.every((each) => each.female));
  const p = (i: number): Person => chosen[i] as Person;
  const [things, thingsEn] = [many(noun), manyEn(noun)];
  return {
    id,
    noun,
    unit: [`počet ${things}`, thingsEn],
    labels: chosen.map(({ name }): Pair => [name, name]),
    who: true,
    short: chosen.map(({ name }): Pair => [name, name]),
    value: (i) => [`Kolik ${things} ${did(p(i), done)} ${p(i).name}?`, `How many ${thingsEn} did ${p(i).name} ${en}?`],
    is: (i, n) => [`${p(i).name} ${did(p(i), done)} ${count(n, noun, 'acc')}.`, `${p(i).name} ${enPast} ${countEn(n, noun)}.`],
    most: (fewest) => [`Kdo ${done} ${fewest ? 'nejméně' : 'nejvíce'} ${things}?`, `Who ${enPast} the ${fewest ? 'fewest' : 'most'} ${thingsEn}?`],
    isMost: (i, fewest) => [`${fewest ? 'Nejméně' : 'Nejvíce'} ${things} ${did(p(i), done)} ${p(i).name}.`, `${p(i).name} ${enPast} the ${fewest ? 'fewest' : 'most'} ${thingsEn}.`],
    exactly: (n) => [`Kdo ${done} přesně ${count(n, noun, 'acc')}?`, `Who ${enPast} exactly ${countEn(n, noun)}?`],
    more: (i, j) => [`O kolik více ${things} ${did(p(i), done)} ${p(i).name} než ${p(j).name}?`, `How many more ${thingsEn} did ${p(i).name} ${en} than ${p(j).name}?`],
    isMore: (i, j, n) => [`${p(i).name} ${did(p(i), done)} o ${count(n, noun, 'acc')} více než ${p(j).name}.`, `${p(i).name} ${enPast} ${num(n)} more ${noun.en[n === 1 ? 0 : 1]} than ${p(j).name}.`],
    both: (i, j) => [`Kolik ${things} ${didBoth(p(i), p(j), done)} ${p(i).name} a ${p(j).name} dohromady?`, `How many ${thingsEn} did ${p(i).name} and ${p(j).name} ${en} together?`],
    isBoth: (i, j, n) => [`${p(i).name} a ${p(j).name} ${didBoth(p(i), p(j), done)} dohromady ${count(n, noun, 'acc')}.`, `${p(i).name} and ${p(j).name} ${enPast} ${countEn(n, noun)} together.`],
    all: () => [`Kolik ${things} ${done}i všichni dohromady?`, `How many ${thingsEn} did they all ${en} together?`],
    isAll: (n) => [`Všichni dohromady ${done}i ${count(n, noun, 'acc')}.`, `Together they ${enPast} ${countEn(n, noun)}.`],
    times: (i, j) => [`Kolikrát více ${things} ${did(p(i), done)} ${p(i).name} než ${p(j).name}?`, `How many times as many ${thingsEn} did ${p(i).name} ${en} as ${p(j).name}?`],
    isTimes: (i, j, n) => [`${p(i).name} ${did(p(i), done)} ${times(n)} více ${things} než ${p(j).name}.`, `${p(i).name} ${enPast} ${timesEn(n)} as many ${thingsEn} as ${p(j).name}.`],
    isHalf: (i) => [`Polovinu všech ${things} ${did(p(i), done)} ${p(i).name}.`, `${p(i).name} ${enPast} half of all the ${thingsEn}.`],
    sameTogether: (i, j, k) => [`${p(i).name} a ${p(j).name} ${didBoth(p(i), p(j), done)} dohromady stejně ${things} jako ${p(k).name}.`, `${p(i).name} and ${p(j).name} together ${enPast} as many ${thingsEn} as ${p(k).name}.`],
    needs: (i, j) => [`Kolik ${things} musí ${p(i).name} ještě ${to}, aby jich ${did(p(i), 'měl')} stejně jako ${p(j).name}?`, `How many more ${thingsEn} must ${p(i).name} ${en} to have as many as ${p(j).name}?`],
  };
}

interface Spot {
  label: Pair;
  at: Pair;
}
const PLACES: readonly Spot[] = [
  { label: ['les', 'forest'], at: ['v lese', 'in the forest'] },
  { label: ['louka', 'meadow'], at: ['na louce', 'in the meadow'] },
  { label: ['rybník', 'pond'], at: ['u rybníka', 'by the pond'] },
  { label: ['most', 'bridge'], at: ['na mostě', 'on the bridge'] },
  { label: ['sad', 'orchard'], at: ['v sadu', 'in the orchard'] },
];
const POST_PLACES: readonly Spot[] = [
  { label: ['pošta', 'post'], at: ['na poště', 'at the post office'] },
  { label: ['nádraží', 'station'], at: ['na nádraží', 'at the station'] },
  { label: ['škola', 'school'], at: ['ve škole', 'at the school'] },
  { label: ['most', 'bridge'], at: ['na mostě', 'on the bridge'] },
  { label: ['mlýn', 'mill'], at: ['ve mlýně', 'in the mill'] },
];

const DAYS: readonly Spot[] = [
  { label: ['pondělí', 'Mon'], at: ['v pondělí', 'on Monday'] },
  { label: ['úterý', 'Tue'], at: ['v úterý', 'on Tuesday'] },
  { label: ['středa', 'Wed'], at: ['ve středu', 'on Wednesday'] },
  { label: ['čtvrtek', 'Thu'], at: ['ve čtvrtek', 'on Thursday'] },
  { label: ['pátek', 'Fri'], at: ['v pátek', 'on Friday'] },
];

/** Fireflies in different places, paper lanterns on different evenings, or lights at the post office and around it. */
function places(rng: Rng, howMany: number, post: boolean): Topic {
  const days = chance(rng, 0.5);
  const noun: Noun = post ? NOUNS.light : days ? NOUNS.lampion : NOUNS.firefly;
  const chosen = days ? DAYS.slice(0, howMany) : rng.shuffle<Spot>(post ? POST_PLACES : PLACES).slice(0, howMany);
  const at = (i: number): string => (chosen[i] as Spot).at[0];
  const atEn = (i: number): string => (chosen[i] as Spot).at[1];
  const [things, thingsEn] = [many(noun), manyEn(noun)];
  const shone = (n: number): string => past(n, noun, 'svítil');
  return {
    id: post ? 'světla' : days ? 'lampiony' : 'světlušky',
    noun,
    unit: [`počet ${things}`, thingsEn],
    labels: chosen.map(({ label }): Pair => label),
    who: false,
    short: chosen.map(({ at: [cs, en] }): Pair => [cs, en]),
    value: (i) => [`Kolik ${things} svítilo ${at(i)}?`, `How many ${thingsEn} were shining ${atEn(i)}?`],
    is: (i, n) => [`${capital(at(i))} ${shone(n)} ${count(n, noun)}.`, `${capital(atEn(i))} ${countEn(n, noun)} ${n === 1 ? 'was' : 'were'} shining.`],
    most: (fewest) => [days ? `Kdy svítilo ${fewest ? 'nejméně' : 'nejvíce'} ${things}?` : `Kde svítilo ${fewest ? 'nejméně' : 'nejvíce'} ${things}?`, `${days ? 'When' : 'Where'} were the ${fewest ? 'fewest' : 'most'} ${thingsEn} shining?`],
    isMost: (i, fewest) => [`${fewest ? 'Nejméně' : 'Nejvíce'} ${things} svítilo ${at(i)}.`, `The ${fewest ? 'fewest' : 'most'} ${thingsEn} were shining ${atEn(i)}.`],
    exactly: (n) => [`${days ? 'Kdy' : 'Kde'} ${shone(n)} přesně ${count(n, noun)}?`, `${days ? 'When' : 'Where'} were exactly ${countEn(n, noun)} shining?`],
    more: (i, j) => [`O kolik více ${things} svítilo ${at(i)} než ${at(j)}?`, `How many more ${thingsEn} were shining ${atEn(i)} than ${atEn(j)}?`],
    isMore: (i, j, n) => [`${capital(at(i))} svítilo o ${count(n, noun, 'acc')} více než ${at(j)}.`, `${num(n)} more ${noun.en[n === 1 ? 0 : 1]} ${n === 1 ? 'was' : 'were'} shining ${atEn(i)} than ${atEn(j)}.`],
    both: (i, j) => [`Kolik ${things} svítilo ${at(i)} a ${at(j)} dohromady?`, `How many ${thingsEn} were shining ${atEn(i)} and ${atEn(j)} together?`],
    isBoth: (i, j, n) => [`${capital(at(i))} a ${at(j)} ${shone(n)} dohromady ${count(n, noun)}.`, `${capital(atEn(i))} and ${atEn(j)} ${countEn(n, noun)} were shining together.`],
    all: () => [days ? `Kolik ${things} svítilo za všechny dny dohromady?` : `Kolik ${things} svítilo na všech místech dohromady?`, `How many ${thingsEn} were shining ${days ? 'on all the days' : 'in all the places'} together?`],
    isAll: (n) => [`Dohromady ${shone(n)} ${count(n, noun)}.`, `${countEn(n, noun)} were shining altogether.`],
    times: (i, j) => [`Kolikrát více ${things} svítilo ${at(i)} než ${at(j)}?`, `How many times as many ${thingsEn} were shining ${atEn(i)} as ${atEn(j)}?`],
    isTimes: (i, j, n) => [`${capital(at(i))} svítilo ${times(n)} více ${things} než ${at(j)}.`, `${capital(timesEn(n))} as many ${thingsEn} were shining ${atEn(i)} as ${atEn(j)}.`],
    isHalf: (i) => [`${capital(at(i))} svítila polovina všech ${things}.`, `Half of all the ${thingsEn} were shining ${atEn(i)}.`],
    sameTogether: (i, j, k) => [`${capital(at(i))} a ${at(j)} svítilo dohromady stejně ${things} jako ${at(k)}.`, `${capital(atEn(i))} and ${atEn(j)} together there were as many ${thingsEn} as ${atEn(k)}.`],
  };
}

const topic = (rng: Rng, howMany: number, post: boolean): Topic => (chance(rng, 0.65) || howMany > 4 ? people(rng, Math.min(howMany, 4), post) : places(rng, howMany, post));

// ---------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------

interface Data {
  step: number;
  values: number[];
}

const distinct = (values: readonly number[]): boolean => new Set(values).size === values.length;

/** Tier 1: every column ends on a line. Higher tiers: some end halfway between two lines. */
function data(rng: Rng, tier: Tier, howMany: number): Data {
  const [step, unit, most] = tier === 1 ? rng.pick([[1, 1, 9], [2, 2, 9], [5, 5, 8], [10, 10, 8]] as const) : rng.pick([[2, 1, 19], [10, 5, 15], [10, 5, 17], [20, 10, 14], [4, 2, 17]] as const);
  for (;;) {
    const values = range(1, howMany).map(() => unit * rng.int(tier === 1 && unit > 1 ? 1 : 2, most));
    if (distinct(values) && (tier === 1 || values.some((v) => v % step !== 0)) && Math.max(...values) >= 3 * step) return { step, values };
  }
}

const drawChart = (topic: Topic, { step, values }: Data): ChartFigure => ({
  kind: 'chart',
  unit: t(...topic.unit),
  step,
  bars: values.map((v, i) => ({ label: t(...(topic.labels[i] as Pair)), value: v })),
});

const dataKey = (topic: Topic, { values }: Data): string => `${topic.id} ${topic.labels.map(([cs], i) => `${cs} ${values[i]}`).join(', ')}`;

/** Where a column ends: "na čáře 15", "uprostřed mezi 10 a 20". */
function ends(v: number, step: number): Pair {
  if (v % step === 0) return [`na čáře ${num(v)}`, `on the line ${num(v)}`];
  const low = v - (v % step);
  return [`přesně uprostřed mezi ${num(low)} a ${num(low + step)}`, `exactly halfway between ${num(low)} and ${num(low + step)}`];
}

const at = (topic: Topic, i: number): Pair => topic.short[i] as Pair;
const label = (topic: Topic, i: number): Pair => topic.labels[i] as Pair;

/** "Vlnka 15, Rezek 20" */
const readings = (topic: Topic, values: readonly number[], which: readonly number[], lang: 0 | 1): string => which.map((i) => `${at(topic, i)[lang]} ${num(values[i] as number)}`).join(', ');

const nextTo = (answer: number, step: number): (Slip | false)[] => [
  slip(answer + step, `Skoro, jen je tu o ${num(step)} více.`, `Almost, just ${num(step)} too many.`),
  answer > step && slip(answer - step, `Skoro, jen je tu o ${num(step)} méně.`, `Almost, just ${num(step)} too few.`),
];

// ---------------------------------------------------------------------------------------------
// Reading one value
// ---------------------------------------------------------------------------------------------

function value(tier: 1 | 2, rng: Rng, post: boolean): Problem {
  const howMany = rng.int(3, 4);
  const about = topic(rng, howMany, post);
  const set = data(rng, tier, howMany);
  const { step, values } = set;
  const between = range(0, howMany - 1).filter((i) => (values[i] as number) % step !== 0);
  const i = tier === 2 ? rng.pick(between) : rng.int(0, howMany - 1);
  const answer = values[i] as number;
  const low = answer - (answer % step);
  const name = label(about, i);
  return {
    key: `hodnota ${i}: ${dataKey(about, set)}`,
    prompt: t(...about.value(i)),
    figure: drawChart(about, set),
    claim: (n) => t(...about.is(i, n)),
    answer,
    slips: [
      ...(answer % step === 0
        ? [
            step > 1 && slip(answer / step, `To je počet čar. Od čáry k čáře je to ale ${step}.`, `That is the number of lines. But from line to line it is ${step}.`),
            ...nextTo(answer, step),
          ]
        : [
            low > 0 && slip(low, 'Sloupec končí až nad touhle čárou.', 'The column ends above this line.'),
            slip(low + step, 'Sloupec k téhle čáře ještě nedosáhne.', 'The column does not quite reach this line.'),
          ]),
      ...values.map((v, j) => j !== i && slip(v, `Tohle číslo patří ke sloupci „${label(about, j)[0]}“.`, `This number belongs to the column “${label(about, j)[1]}”.`)),
    ],
    hints: [
      say(`Najdi sloupec „${name[0]}“. Kam až sahá?`, `Find the column “${name[1]}”. How high does it reach?`),
      answer % step === 0
        ? say(`Veď prst od vrcholu sloupce doleva k číslům. Od čáry k čáře je to ${step}.`, `Move your finger from the top of the column to the numbers on the left. From line to line it is ${step}.`)
        : say(`Sloupec končí ${ends(answer, step)[0]}.`, `The column ends ${ends(answer, step)[1]}.`),
    ],
    solution: say(`Sloupec „${name[0]}“ končí ${answer % step === 0 ? ends(answer, step)[0] : `mezi ${num(low)} a ${num(low + step)}, tedy na ${num(answer)}`}.`, `The column “${name[1]}” ends ${answer % step === 0 ? ends(answer, step)[1] : `between ${num(low)} and ${num(low + step)}, that is at ${num(answer)}`}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// "Kdo…?" with names on the lanterns
// ---------------------------------------------------------------------------------------------

function who(tier: Tier, rng: Rng, post: boolean): PickTask {
  const howMany = rng.int(3, 4);
  const about = people(rng, howMany, post);
  const set = data(rng, tier, howMany);
  const { step, values } = set;
  const order = range(0, howMany - 1).sort((a, b) => (values[b] as number) - (values[a] as number));
  const kind = tier === 1 ? rng.pick(['most', 'fewest', 'exactly', 'exactly'] as const) : rng.pick(['second', 'exactly', 'exactly'] as const);
  const right = kind === 'most' ? (order[0] as number) : kind === 'fewest' ? (order[howMany - 1] as number) : kind === 'second' ? (order[1] as number) : rng.pick(tier === 1 ? order : order.filter((i) => (values[i] as number) % step !== 0));
  const answer = values[right] as number;
  const others = rng.shuffle(range(0, howMany - 1).filter((i) => i !== right)).slice(0, optionCount(tier, rng) - 1);
  const [prompt, promptEn] = kind === 'second' ? (['Kdo má druhý nejvyšší sloupec?', 'Who has the second highest column?'] as const) : kind === 'exactly' ? about.exactly(answer) : about.most(kind === 'fewest');
  const why = (i: number): Text => {
    const v = values[i] as number;
    const name = label(about, i)[0];
    if (kind === 'exactly') return t(`${name} má ${num(v)}, ne ${num(answer)}.`, `${name} has ${num(v)}, not ${num(answer)}.`);
    if (kind === 'second') return v > answer ? t(`${name} má sloupec úplně nejvyšší.`, `${name} has the very highest column.`) : t(`Více než ${name} mají aspoň dva další.`, `At least two others have more than ${name}.`);
    return kind === 'most' ? t(`${name} má ${num(v)}. Někdo má ještě více.`, `${name} has ${num(v)}. Someone has even more.`) : t(`${name} má ${num(v)}. Někdo má ještě méně.`, `${name} has ${num(v)}. Someone has even fewer.`);
  };
  const hints: Explanation[] =
    kind === 'exactly'
      ? [
          say(`Najdi na boku číslo ${num(answer)}${answer % step === 0 ? '' : ', i když tam není napsané'}. Který sloupec končí právě tam?`, `Find ${num(answer)} on the side${answer % step === 0 ? '' : ', even though it is not written there'}. Which column ends exactly there?`),
          say(`Hledaný sloupec končí ${ends(answer, step)[0]}.`, `The column you want ends ${ends(answer, step)[1]}.`),
        ]
      : kind === 'second'
        ? [say('Najdi nejvyšší sloupec a v duchu ho schovej.', 'Find the highest column and hide it in your mind.'), say('Který ze zbylých sloupců je teď nejvyšší?', 'Which of the remaining columns is the highest now?')]
        : [
            say(`Porovnej výšku sloupců. ${kind === 'most' ? 'Nejvíce znamená nejvyšší' : 'Nejméně znamená nejnižší'}.`, `Compare the heights of the columns. ${kind === 'most' ? 'Most means highest' : 'Fewest means lowest'}.`),
            say('Polož v duchu pravítko vodorovně na sloupce.', 'In your mind, lay a ruler flat across the columns.'),
          ];
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `${kind}: ${dataKey(about, set)}`),
    prompt: t(prompt, promptEn),
    figure: drawChart(about, set),
    ...shuffleOptions(
      rng,
      { label: label(about, right)[0] },
      others.map((i) => ({ label: label(about, i)[0], why: why(i) })),
    ),
    hints,
    solution: kind === 'second' ? say(`Druhý nejvyšší sloupec má ${label(about, right)[0]}: ${num(answer)}.`, `${label(about, right)[1]} has the second highest column: ${num(answer)}.`) : say(...(kind === 'exactly' ? about.is(right, answer) : about.isMost(right, kind === 'fewest'))),
  };
}

/** "Nejvíce komárů chytila Vlnka." */
function whoClaim(tier: 1 | 2, rng: Rng, post: boolean): TunnelTask {
  const howMany = rng.int(3, 4);
  const about = topic(rng, howMany, post);
  const set = data(rng, tier, howMany);
  const { values } = set;
  const truth = chance(rng, 0.5);
  const fewest = chance(rng, 0.45);
  const order = range(0, howMany - 1).sort((a, b) => ((values[b] as number) - (values[a] as number)) * (fewest ? -1 : 1));
  const [first, second] = order as [number, number];
  const third = order[order.length - 1] as number;
  if (tier === 1) {
    const shown = truth ? first : chance(rng, 0.7) ? second : third;
    return claimTask(tier, `${fewest ? 'nejméně' : 'nejvíce'} ${shown}`, about, set, about.isMost(shown, fewest), truth, [
      say(`Který sloupec je ${fewest ? 'nejnižší' : 'nejvyšší'}?`, `Which column is the ${fewest ? 'lowest' : 'highest'}?`),
      say('Porovnej ho se sloupcem z věty.', 'Compare it with the column in the sentence.'),
    ], say(...about.isMost(first, fewest)));
  }
  // Tier 2: "Vlnka chytila více než Rezek a Šiška."
  const [a, b] = rng.shuffle([first, second, third]).slice(0, 2) as [number, number];
  const [high, low] = (values[a] as number) > (values[b] as number) ? [a, b] : [b, a];
  const difference = (values[high] as number) - (values[low] as number);
  const other = difference + rng.pick([-1, 1]) * (difference > set.step ? set.step : set.step / 2);
  const shown = truth || other <= 0 ? difference : other;
  return claimTask(tier, `rozdíl ${high} ${low} ${shown}`, about, set, about.isMore(high, low, shown), shown === difference, [
    say('Přečti oba sloupce, o kterých je řeč.', 'Read both columns the sentence talks about.'),
    say(`${capital(at(about, high)[0])} ${values[high]}, ${at(about, low)[0]} ${values[low]}. Jaký je mezi nimi rozdíl?`, `${capital(at(about, high)[1])} ${values[high]}, ${at(about, low)[1]} ${values[low]}. What is the difference?`),
  ], say(`${values[high]} − ${values[low]} = ${difference}.`, `${values[high]} − ${values[low]} = ${difference}.`));
}

function claimTask(tier: Tier, key: string, about: Topic, set: Data, text: Pair, truth: boolean, hints: Explanation[], solution: Explanation): TunnelTask {
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, `${key}: ${dataKey(about, set)}`),
    prompt: t(...text),
    figure: drawChart(about, set),
    truth,
    hints,
    solution: verdict(solution, truth),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 2: how many more
// ---------------------------------------------------------------------------------------------

/** Two different columns, the higher one first. */
function twoColumns(rng: Rng, values: readonly number[]): [number, number] {
  const [a, b] = rng.shuffle(range(0, values.length - 1)) as [number, number];
  return (values[a] as number) > (values[b] as number) ? [a, b] : [b, a];
}

function difference(rng: Rng, post: boolean): Problem {
  const howMany = rng.int(3, 4);
  const about = topic(rng, howMany, post);
  const set = data(rng, 2, howMany);
  const { step, values } = set;
  const [i, j] = twoColumns(rng, values);
  const [a, b] = [values[i] as number, values[j] as number];
  const answer = a - b;
  const unit = step / 2;
  return {
    key: `o kolik ${i} ${j}: ${dataKey(about, set)}`,
    prompt: t(...about.more(i, j)),
    figure: drawChart(about, set),
    claim: (n) => t(...about.isMore(i, j, n)),
    answer,
    slips: differenceSlips(answer, a, b, step),
    near: [unit, -unit, step, -step],
    hints: [
      say('Přečti oba sloupce, na které se úloha ptá.', 'Read both columns the question asks about.'),
      say(`${capital(at(about, i)[0])} ${a}, ${at(about, j)[0]} ${b}. Jaký je mezi nimi rozdíl?`, `${capital(at(about, i)[1])} ${a}, ${at(about, j)[1]} ${b}. What is the difference?`),
    ],
    solution: say(`${a} − ${b} = ${answer}.`, `${a} − ${b} = ${answer}.`),
  };
}

const differenceSlips = (answer: number, a: number, b: number, step: number): Problem['slips'] => [
  slip(a + b, 'To je dohromady. Hledáš rozdíl.', 'That is both together. You are looking for the difference.'),
  slip(answer + step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
  answer > step / 2 && slip(answer - step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
  slip(a, 'To je jen vyšší sloupec. Porovnej ho s tím druhým.', 'That is only the higher column. Compare it with the other one.'),
  slip(b, 'To je jen nižší sloupec. Kolik mu chybí k tomu vyššímu?', 'That is only the lower column. How much is it short of the higher one?'),
];

/** The same difference asked the other way: how many are still missing? */
function catchUp(rng: Rng, post: boolean): Problem {
  const about = people(rng, rng.int(3, 4), post);
  const set = data(rng, 2, about.labels.length);
  const { step, values } = set;
  const [i, j] = twoColumns(rng, values);
  const [a, b] = [values[i] as number, values[j] as number];
  const answer = a - b;
  const [high, low] = [label(about, i)[0], label(about, j)[0]];
  return {
    key: `kolik chybí ${j} ${i}: ${dataKey(about, set)}`,
    prompt: t(...(about.needs as NonNullable<Topic['needs']>)(j, i)),
    figure: drawChart(about, set),
    claim: (n) => t(...about.isMore(i, j, n)),
    answer,
    slips: differenceSlips(answer, a, b, step),
    near: [step / 2, -step / 2, step, -step],
    hints: [
      say(`Kolik má ${low} a kolik ${high}?`, `How many does ${low} have, and how many ${high}?`),
      say(`Kolik chybí od ${b} do ${a}?`, `How much is missing from ${b} to ${a}?`),
    ],
    solution: say(`${a} − ${b} = ${answer}.`, `${a} − ${b} = ${answer}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tables: two nights
// ---------------------------------------------------------------------------------------------

/** The two columns: nights for bats and stars, days for everything else. */
interface Span {
  head: readonly [Pair, Pair];
  /** "první noc", "druhou noc" */
  when: readonly [Pair, Pair];
  /** "To je první noc." */
  name: readonly [Pair, Pair];
  both: Pair;
  /** "To jsou obě noci dohromady." */
  whole: Pair;
}

const NIGHTS: Span = {
  head: [['1. noc', 'night 1'], ['2. noc', 'night 2']],
  when: [['první noc', 'on the first night'], ['druhou noc', 'on the second night']],
  name: [['první noc', 'the first night'], ['druhá noc', 'the second night']],
  both: ['za obě noci', 'on both nights together'],
  whole: ['To jsou obě noci dohromady.', 'That is both nights together.'],
};
const TWO_DAYS: Span = {
  head: [['1. den', 'day 1'], ['2. den', 'day 2']],
  when: [['první den', 'on the first day'], ['druhý den', 'on the second day']],
  name: [['první den', 'the first day'], ['druhý den', 'the second day']],
  both: ['za oba dny', 'on both days together'],
  whole: ['To jsou oba dny dohromady.', 'That is both days together.'],
};

interface Nights {
  about: Topic;
  span: Span;
  /** nights[i] are the two values of one row. */
  nights: [number, number][];
  figure: TableFigure;
  key: string;
}

function table(rng: Rng, unit: number, most: number, post: boolean): Nights {
  const about = people(rng, 3, post);
  const span = post || about.id === 'kaštany' ? TWO_DAYS : NIGHTS;
  for (;;) {
    const nights = range(0, 2).map((): [number, number] => [unit * rng.int(1, most), unit * rng.int(1, most)]);
    const sums = nights.map(([a, b]) => a + b);
    if (!distinct(nights.flat()) || !distinct(sums)) continue;
    return {
      about,
      span,
      nights,
      figure: {
        kind: 'table',
        head: [t(capital(about.noun.nom[1]), capital(manyEn(about.noun))), t(...span.head[0]), t(...span.head[1])],
        rows: nights.map(([a, b], i) => [label(about, i)[0], num(a), num(b)]),
      },
      key: `${about.id} ${nights.map(([a, b], i) => `${label(about, i)[0]} ${a}/${b}`).join(', ')}`,
    };
  }
}

/** Tier 1: find the row and the column. */
function cell(rng: Rng, post: boolean): Problem {
  const { about, span, nights, figure, key } = table(rng, 1, 20, post);
  const i = rng.int(0, 2);
  const night = rng.int(0, 1) as 0 | 1;
  const answer = (nights[i] as [number, number])[night] as number;
  const name = label(about, i)[0];
  const [ask, askEn] = about.value(i);
  const [when, whenEn] = span.when[night];
  const wrong = span.name[night === 0 ? 1 : 0];
  const [head, headEn] = span.head[night];
  const other = (i + 1) % 3;
  return {
    key: `políčko ${i}/${night}: ${key}`,
    prompt: t(`${ask.slice(0, -1)} ${when}?`, `${askEn.slice(0, -1)} ${whenEn}?`),
    figure,
    claim: (n) => {
      const [is, isEn] = about.is(i, n);
      return t(`${is.slice(0, -1)} ${when}.`, `${isEn.slice(0, -1)} ${whenEn}.`);
    },
    answer,
    slips: [
      slip((nights[i] as [number, number])[1 - night] as number, `To je ${wrong[0]}. Podívej se do vedlejšího sloupce.`, `That is ${wrong[1]}. Look in the next column.`),
      slip((nights[other] as [number, number])[night] as number, `To je řádek „${label(about, other)[0]}“.`, `That is the row “${label(about, other)[1]}”.`),
      slip((nights[(i + 2) % 3] as [number, number])[night] as number, `To je řádek „${label(about, (i + 2) % 3)[0]}“.`, `That is the row “${label(about, (i + 2) % 3)[1]}”.`),
      slip(sum(nights[i] as [number, number]), ...span.whole),
    ],
    hints: [
      say(`Najdi řádek „${name}“.`, `Find the row “${name}”.`),
      say(`V řádku „${name}“ se podívej do sloupce „${head}“.`, `In the row “${name}”, look in the column “${headEn}”.`),
    ],
    solution: say(`Řádek „${name}“, sloupec „${head}“: ${num(answer)}.`, `Row “${name}”, column “${headEn}”: ${num(answer)}.`),
  };
}

/** Tier 2: one row, both nights. */
function bothNights(rng: Rng, post: boolean): Problem {
  const { about, span, nights, figure, key } = table(rng, rng.pick([1, 1, 5]), 15, post);
  const i = rng.int(0, 2);
  const [a, b] = nights[i] as [number, number];
  const answer = a + b;
  const name = label(about, i)[0];
  const [ask, askEn] = about.value(i);
  return {
    key: `obě noci ${i}: ${key}`,
    prompt: t(`${ask.slice(0, -1)} ${span.both[0]}?`, `${askEn.slice(0, -1)} ${span.both[1]}?`),
    figure,
    claim: (n) => {
      const [is, isEn] = about.is(i, n);
      return t(`${is.slice(0, -1)} ${span.both[0]}.`, `${isEn.slice(0, -1)} ${span.both[1]}.`);
    },
    answer,
    slips: [
      slip(b, `To je jen ${span.name[1][0]}.`, `That is only ${span.name[1][1]}.`),
      slip(a, `To je jen ${span.name[0][0]}.`, `That is only ${span.name[0][1]}.`),
      farApart(a, b) && slip(Math.abs(a - b), `To je rozdíl. ${capital(span.both[0])} se sčítá.`, 'That is the difference. Add them instead.'),
      slip(sum(nights[(i + 1) % 3] as [number, number]), `Tolik má ${label(about, (i + 1) % 3)[0]}.`, `That is what ${label(about, (i + 1) % 3)[1]} has.`),
      ...nextTo(answer, 1),
    ],
    hints: [say(`Najdi řádek „${name}“. Která dvě čísla v něm jsou?`, `Find the row “${name}”. Which two numbers are in it?`), say(`${capital(span.when[0][0])} ${a}, ${span.when[1][0]} ${b}. Kolik je to dohromady?`, `${capital(span.when[0][1])} ${a}, ${span.when[1][1]} ${b}. How many is that together?`)],
    solution: say(`${a} + ${b} = ${answer}.`, `${a} + ${b} = ${answer}.`),
  };
}

/** Tier 3: a whole column of the table. */
function columnSum(rng: Rng, post: boolean): Problem {
  const { about, span, nights, figure, key } = table(rng, rng.pick([1, 5, 10]), 12, post);
  const night = rng.int(0, 1) as 0 | 1;
  const column = nights.map((row) => row[night] as number);
  const answer = sum(column);
  const [ask, askEn] = about.all();
  const [when, whenEn] = span.when[night];
  const wrong = span.name[night === 0 ? 1 : 0];
  const [head, headEn] = span.head[night];
  return {
    key: `sloupec ${night}: ${key}`,
    prompt: t(`${ask.slice(0, -1)} ${when}?`, `${askEn.slice(0, -1)} ${whenEn}?`),
    figure,
    claim: (n) => {
      const [is, isEn] = about.isAll(n);
      return t(`${capital(when)} ${is.charAt(0).toLowerCase()}${is.slice(1)}`, `${isEn.slice(0, -1)} ${whenEn}.`);
    },
    answer,
    slips: [
      slip(sum(nights.map((row) => row[1 - night] as number)), `To je ${wrong[0]}.`, `That is ${wrong[1]}.`),
      slip(answer - (column[2] as number), 'Poslední řádek tu chybí.', 'The last row is missing.'),
      slip(sum(nights.flat()), ...span.whole),
      ...nextTo(answer, 10),
    ],
    hints: [say(`Zajímá tě jen sloupec „${head}“.`, `Only the column “${headEn}” matters.`), say(`Sečti ${column[0]}, ${column[1]} a ${column[2]}.`, `Add ${column[0]}, ${column[1]} and ${column[2]}.`)],
    solution: say(`${column.join(' + ')} = ${answer}.`, `${column.join(' + ')} = ${answer}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: together, how many times, and claims like in the exam
// ---------------------------------------------------------------------------------------------

function everyone(rng: Rng, post: boolean): Problem {
  const howMany = rng.int(3, 4);
  const about = topic(rng, howMany, post);
  let set = data(rng, 3, howMany);
  while (sum(set.values) > 200) set = data(rng, 3, howMany);
  const { values, step } = set;
  const answer = sum(values);
  const least = Math.min(...values);
  return {
    key: `všichni: ${dataKey(about, set)}`,
    prompt: t(...about.all()),
    figure: drawChart(about, set),
    claim: (n) => t(...about.isAll(n)),
    answer,
    near: [step / 2, -step / 2, step, -step, 2 * step, -2 * step],
    slips: [
      slip(answer - least, 'Jeden sloupec tu chybí.', 'One column is missing.'),
      ...nextTo(answer, 10),
      slip(answer + step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
      slip(answer - step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
      slip(Math.max(...values), 'To je jen nejvyšší sloupec.', 'That is only the highest column.'),
    ],
    hints: [
      say('Přečti sloupce jeden po druhém a čísla si řekni nahlas.', 'Read the columns one by one and say the numbers aloud.'),
      say(`${capital(readings(about, values, range(0, howMany - 1), 0))}. Sečti je tak, aby se ti dobře počítalo.`, `${capital(readings(about, values, range(0, howMany - 1), 1))}. Add them in whatever order is easiest.`),
    ],
    solution: say(`${values.join(' + ')} = ${answer}.`, `${values.join(' + ')} = ${answer}.`),
  };
}

function pair(rng: Rng, post: boolean): Problem {
  const howMany = 4;
  const about = topic(rng, howMany, post);
  const set = data(rng, 3, howMany);
  const { values, step } = set;
  const [i, j] = twoColumns(rng, values);
  const [a, b] = [values[i] as number, values[j] as number];
  const answer = a + b;
  return {
    key: `dva ${i} ${j}: ${dataKey(about, set)}`,
    prompt: t(...about.both(i, j)),
    figure: drawChart(about, set),
    claim: (n) => t(...about.isBoth(i, j, n)),
    answer,
    near: [step / 2, -step / 2, step, -step, 2 * step, -2 * step],
    slips: [
      farApart(a, b) && slip(a - b, 'To je rozdíl. Hledáš, kolik je to dohromady.', 'That is the difference. You are looking for both together.'),
      slip(answer + step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
      slip(answer - step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
      slip(a, 'To je jen jeden sloupec.', 'That is only one column.'),
      ...nextTo(answer, 10),
    ],
    hints: [
      say('Které dva sloupce potřebuješ? Přečti je.', 'Which two columns do you need? Read them.'),
      say(`${capital(at(about, i)[0])} ${a}, ${at(about, j)[0]} ${b}. Kolik je to dohromady?`, `${capital(at(about, i)[1])} ${a}, ${at(about, j)[1]} ${b}. How many is that together?`),
    ],
    solution: say(`${a} + ${b} = ${answer}.`, `${a} + ${b} = ${answer}.`),
  };
}

/** Data in which one column is a multiple of another. */
function multiples(rng: Rng, howMany: number): { set: Data; i: number; j: number; factor: number } {
  for (;;) {
    const set = data(rng, rng.pick([1, 3] as const), howMany);
    const [i, j] = twoColumns(rng, set.values);
    const small = set.values[j] as number;
    const factor = rng.pick([2, 3, 3, 4, 5]);
    if (small * factor > set.step * 10) continue;
    set.values[i] = small * factor;
    if (distinct(set.values) && small > 1) return { set, i, j, factor };
  }
}

function howManyTimes(rng: Rng, post: boolean): Problem {
  const howMany = rng.int(3, 4);
  const about = topic(rng, howMany, post);
  const { set, i, j, factor } = multiples(rng, howMany);
  const [a, b] = [set.values[i] as number, set.values[j] as number];
  return {
    key: `kolikrát ${i} ${j}: ${dataKey(about, set)}`,
    prompt: t(...about.times(i, j)),
    figure: drawChart(about, set),
    claim: (n) => t(...about.isTimes(i, j, n)),
    answer: factor,
    near: [1, -1, 2, 3],
    min: 2,
    max: 40,
    slips: [
      slip(a - b, 'To je „o kolik“. Otázka zní „kolikrát“.', 'That is “how many more”. The question asks “how many times”.'),
      slip(factor + 1, `Zkouška: ${factor + 1} · ${b} = ${(factor + 1) * b}. Sloupec ale ukazuje ${a}.`, `Check it: ${factor + 1} · ${b} = ${(factor + 1) * b}. But the column shows ${a}.`),
      factor > 2 && slip(factor - 1, `Zkouška: ${factor - 1} · ${b} = ${(factor - 1) * b}. Sloupec ale ukazuje ${a}.`, `Check it: ${factor - 1} · ${b} = ${(factor - 1) * b}. But the column shows ${a}.`),
      slip(factor + 2, `Zkouška: ${factor + 2} · ${b} = ${(factor + 2) * b}. Sloupec ale ukazuje ${a}.`, `Check it: ${factor + 2} · ${b} = ${(factor + 2) * b}. But the column shows ${a}.`),
      slip(a + b, 'To je dohromady. Otázka zní „kolikrát“.', 'That is both together. The question asks “how many times”.'),
    ],
    hints: [
      say('Přečti oba sloupce. Kolikrát se nižší vejde do vyššího?', 'Read both columns. How many times does the lower one fit into the higher one?'),
      say(`${capital(at(about, i)[0])} ${a}, ${at(about, j)[0]} ${b}. Kolik je ${a} : ${b}?`, `${capital(at(about, i)[1])} ${a}, ${at(about, j)[1]} ${b}. What is ${a} : ${b}?`),
    ],
    solution: say(`${a} : ${b} = ${factor}, tedy ${times(factor)}.`, `${a} : ${b} = ${factor}, so ${timesEn(factor)}.`),
  };
}

/** Two against two. */
function twoPairs(rng: Rng, post: boolean): Problem {
  const about = people(rng, 4, post);
  for (;;) {
    const set = data(rng, 3, 4);
    const { values, step } = set;
    const [a, b, c, d] = values as [number, number, number, number];
    const answer = a + b - c - d;
    if (answer <= 0 || a + b > 120) continue;
    const name = (i: number): string => label(about, i)[0];
    const [left, right] = [a + b, c + d];
    return {
      key: `dvojice: ${dataKey(about, set)}`,
      story: t(`Soutěží dvě dvojice: ${name(0)} a ${name(1)} proti dvojici ${name(2)} a ${name(3)}.`, `Two pairs compete: ${name(0)} and ${name(1)} against ${name(2)} and ${name(3)}.`),
      prompt: t(`O kolik ${many(about.noun)} má první dvojice více?`, `How many more ${manyEn(about.noun)} does the first pair have?`),
      figure: drawChart(about, set),
      claim: (n) => t(`První dvojice má o ${count(n, about.noun, 'acc')} více.`, `The first pair has ${num(n)} more ${about.noun.en[n === 1 ? 0 : 1]}.`),
      answer,
      slips: [
        slip(left, 'Tolik má první dvojice. Porovnej ji s druhou.', 'That is what the first pair has. Compare it with the second.'),
        slip(left + right, 'To jsou všichni čtyři dohromady.', 'That is all four together.'),
        slip(right, 'Tolik má druhá dvojice.', 'That is what the second pair has.'),
        slip(answer + step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
        slip(answer - step / 2, 'Skoro. Některý sloupec končí mezi čarami, přečti ho ještě jednou.', 'Almost. One column ends between two lines, read it once more.'),
        slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      ],
      hints: [
        say('Kolik má každá dvojice dohromady?', 'How many does each pair have together?'),
        say(`První dvojice: ${a} + ${b}. Druhá dvojice: ${c} + ${d}. Porovnej je.`, `First pair: ${a} + ${b}. Second pair: ${c} + ${d}. Compare them.`),
      ],
      solution: say(`${a} + ${b} = ${left}, ${c} + ${d} = ${right} a ${left} − ${right} = ${answer}.`, `${a} + ${b} = ${left}, ${c} + ${d} = ${right} and ${left} − ${right} = ${answer}.`),
    };
  }
}

/** True or false, as in the exam: half of all, twice as many, two together as many as a third. */
function examClaim(rng: Rng, post: boolean): TunnelTask {
  const truth = chance(rng, 0.5);
  const kind = rng.pick(['times', 'half', 'same'] as const);
  if (kind === 'times') {
    const howMany = rng.int(3, 4);
    const about = topic(rng, howMany, post);
    const { set, i, j, factor } = multiples(rng, howMany);
    const [a, b] = [set.values[i] as number, set.values[j] as number];
    const shown = truth ? factor : factor === 2 ? 3 : factor + rng.pick([-1, 1]);
    return claimTask(3, `kolikrát ${i} ${j} ${shown}`, about, set, about.isTimes(i, j, shown), truth, [
      say('Přečti oba sloupce. Kolikrát se nižší vejde do vyššího?', 'Read both columns. How many times does the lower one fit into the higher one?'),
      say(`${capital(at(about, i)[0])} ${a}, ${at(about, j)[0]} ${b}. Kolik je ${words(shown, 'nom')} krát ${b}?`, `${capital(at(about, i)[1])} ${a}, ${at(about, j)[1]} ${b}. What is ${wordsEn(shown)} times ${b}?`),
    ], say(`${factor} · ${b} = ${a}, takže je to ${times(factor)} více.`, `${factor} · ${b} = ${a}, so it is ${timesEn(factor)} as many.`));
  }
  for (;;) {
    const about = topic(rng, 3 + (kind === 'half' ? rng.int(0, 1) : 1), post);
    const set = data(rng, rng.pick([1, 3] as const), about.labels.length);
    const { values, step } = set;
    const target = rng.int(0, values.length - 1);
    const others = range(0, values.length - 1).filter((i) => i !== target);
    const parts = kind === 'half' ? others : rng.shuffle(others).slice(0, 2).sort((x, y) => x - y);
    const together = sum(parts.map((i) => values[i] as number));
    values[target] = truth ? together : together + rng.pick([-1, 1]) * step * rng.int(1, 2);
    const own = values[target] as number;
    if (own <= 0 || own > step * 10 || !distinct(values)) continue;
    if (kind === 'half') {
      return claimTask(3, `polovina ${target}`, about, set, about.isHalf(target), truth, [
        say(`Kolik je to dohromady bez sloupce „${label(about, target)[0]}“?`, `How many are there without the column “${label(about, target)[1]}”?`),
        say(`Ostatní sloupce: ${parts.map((i) => values[i]).join(' + ')}. Je to stejně jako ${own}?`, `The other columns: ${parts.map((i) => values[i]).join(' + ')}. Is that the same as ${own}?`),
      ], say(
        `Ostatní mají ${parts.map((i) => values[i]).join(' + ')} = ${together}, sloupec „${label(about, target)[0]}“ ${own}.`,
        `The others make ${parts.map((i) => values[i]).join(' + ')} = ${together}, the column “${label(about, target)[1]}” ${own}.`,
      ));
    }
    const [i, j] = parts as [number, number];
    return claimTask(3, `stejně ${i} ${j} ${target}`, about, set, about.sameTogether(i, j, target), truth, [
      say('Které dva sloupce máš sečíst? A s kterým je porovnáš?', 'Which two columns do you have to add? And which one do you compare them with?'),
      say(`Kolik je ${values[i]} + ${values[j]}? Je to stejně jako ${own}?`, `What is ${values[i]} + ${values[j]}? Is it the same as ${own}?`),
    ], say(
      `${values[i]} + ${values[j]} = ${together}, třetí sloupec má ${own}.`,
      `${values[i]} + ${values[j]} = ${together}, the third column has ${own}.`,
    ));
  }
}
