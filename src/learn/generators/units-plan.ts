/** units.plan: timetables, opening hours and calendars, weeks and days, minutes and seconds. */

import { NOUNS, count, from as outOf, inNum, verb } from '../czech';
import type { Noun } from '../czech';
import { countEn } from '../english';
import type { BarsFigure, Explanation, Generator, Mechanic, Rng, TableFigure, Task, Text, Tier } from '../types';
import { dateAfter, dateOf, dayAt, howManyDays, untilDate, weekday, weekdayLater } from './calendar';
import type { Weekday } from './calendar';
import { CHILDREN } from './cast';
import { asked, bars, capital, chance, piece, pose, poseNamed, range, row, say, slip, someRows, t, tableOf, weighted } from './kit';
import type { Named, Problem, Slip } from './kit';

const SKILL = 'units.plan';

type Ask = (rng: Rng) => Problem | Named;

/** What can be typed in on a lock is a number, never a time or a day. */
const NUMBERS: Record<Tier, readonly (readonly [Ask, number])[]> = {
  1: [[track, 3], [weeksAndDays, 3], [minutesAndSeconds, 3], [dateOf, 3]],
  2: [[ride, 4], [wait, 3], [openHours, 2], [beforeClosing, 2], [daysAndHours, 3]],
  3: [[untilBus, 3], [wholeWay, 2], [untilDate, 3], [howManyDays, 3], [dateAfter, 3]],
};
const NAMES: Record<Tier, readonly (readonly [Ask, number])[]> = {
  1: [[departure, 3], [destination, 2], [atStop, 4], [weekday, 3]],
  2: [[arrival, 5]],
  3: [[firstBus, 3], [firstArrival, 2], [weekdayLater, 3]],
};

export const plan: Generator = (tier, mechanic, rng) => {
  const ask = weighted(rng, mechanic === 'lock' ? NUMBERS[tier] : [...NUMBERS[tier], ...NAMES[tier]]);
  return answered(tier, mechanic, rng, ask(rng));
};

const answered = (tier: Tier, mechanic: Mechanic, rng: Rng, asks: Problem | Named): Task => ('right' in asks ? poseNamed(SKILL, tier, mechanic, rng, asks) : pose(SKILL, tier, mechanic, rng, asks));

// ---------------------------------------------------------------------------------------------
// Times
// ---------------------------------------------------------------------------------------------

/** A moment is the number of minutes since midnight. */
const digital = (moment: number): string => `${Math.floor(moment / 60)}:${String(moment % 60).padStart(2, '0')}`;
/** "v 8:05", "ve 14:35" */
const at = (moment: number): string => `${inNum(Math.floor(moment / 60))} ${digital(moment)}`;

const NOT_A_HUNDRED = ['Hodina nemá 100 minut, ale 60.', 'An hour has 60 minutes, not 100.'] as const;

/** From one time to another by way of the full hours: from 8:40 to 10:17 it is 20, 60 and 17 minutes. */
function legs(from: number, to: number): number[] {
  const [first, last] = [Math.ceil(from / 60) * 60, Math.floor(to / 60) * 60];
  return first > last ? [to - from] : [first - from, last - first, to - last].filter((minutes) => minutes > 0);
}

const inMinutes = (minutes: number): string => `${minutes}\u00A0min`;
const legBars = (from: number, to: number, total: string): BarsFigure => bars(row(legs(from, to).map((minutes, i) => piece(Math.max(minutes, 9), i % 2 === 0 ? 'a' : 'b', inMinutes(minutes))), total));

/** Wrong ways to count from one time to another. */
function hurried(from: number, to: number): Slip[] {
  const length = to - from;
  const hours = Math.floor(to / 60) - Math.floor(from / 60);
  const [a, b] = [from % 60, to % 60];
  return [
    ...(hours > 0 ? [slip(length + 40 * hours, ...NOT_A_HUNDRED)] : []),
    ...(hours > 0 ? [slip(Math.abs(b - a), `Mezi ${digital(from)} a ${digital(to)} je celá hodina. Jdi přes ni.`, `There is a full hour between ${digital(from)} and ${digital(to)}. Go over it.`)] : []),
    ...[10, -10, 5, -5].map((off) => slip(length + off, `Přepočítej to ještě jednou od ${digital(from)} do ${digital(to)}.`, `Count once more from ${digital(from)} to ${digital(to)}.`)),
  ];
}

/** How to get over the full hour, and the sum. */
function overTheHour(from: number, to: number): { hints: Explanation[]; sum: string } {
  const parts = legs(from, to);
  const full = Math.ceil(from / 60) * 60;
  const [first, ...later] = parts as [number, ...number[]];
  const last = later.at(-1) ?? 0;
  if (parts.length === 1) {
    return { hints: [say(`Hledej, kolik minut je od ${digital(from)} do ${digital(to)}.`, `Find how many minutes there are from ${digital(from)} to ${digital(to)}.`)], sum: `${to % 60 || 60} − ${from % 60} = ${to - from}` };
  }
  const whole = later.length > 1 ? (later[0] as number) : 0;
  return {
    hints: [
      say(`Jdi přes celou hodinu. Kolik minut je od ${digital(from)} do ${digital(full)}?`, `Go over the full hour. How many minutes is it from ${digital(from)} to ${digital(full)}?`),
      whole > 0
        ? say(`Do ${digital(full)} je to ${first} minut, pak ${whole} a nakonec ještě ${last}.`, `Until ${digital(full)} it is ${first} minutes, then ${whole}, and ${last} more at the end.`, legBars(from, to, '?'))
        : say(`Do ${digital(full)} je to ${count(first, NOUNS.minute)} a pak ještě ${last}.`, `Until ${digital(full)} it is ${countEn(first, NOUNS.minute)}, and then ${last} more.`, legBars(from, to, '?')),
    ],
    sum: `${parts.join(' + ')} = ${to - from}`,
  };
}

// ---------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------

interface Place {
  name: string;
  /** "do Dubiny", "z Dubiny" */
  gen: string;
}
const PLACES: readonly Place[] = [
  { name: 'Dubina', gen: 'Dubiny' },
  { name: 'Habřina', gen: 'Habřiny' },
  { name: 'Lípa', gen: 'Lípy' },
  { name: 'Jedlová', gen: 'Jedlové' },
  { name: 'Borek', gen: 'Borku' },
  { name: 'Javor', gen: 'Javoru' },
  { name: 'Paseka', gen: 'Paseky' },
  { name: 'Hůrka', gen: 'Hůrky' },
];

interface Departure {
  place: Place;
  moment: number;
  track: number;
}

/** The board at the station: where the trains go, when, and from which track. */
function board(rng: Rng): { trains: Departure[]; figure: TableFigure } {
  const tracks = rng.shuffle(range(1, 6));
  let moment = rng.int(6, 9) * 60 + 5 * rng.int(0, 11);
  const trains = rng.shuffle(PLACES).slice(0, 4).map((place, i) => {
    const train = { place, moment, track: tracks[i] as number };
    moment += 5 * rng.int(9, 40);
    return train;
  });
  return {
    trains,
    figure: tableOf([['Kam', 'To'], ['Odjezd', 'Departs'], ['Kolej', 'Track']], trains.map(({ place, moment: when, track: from }) => [place.name, digital(when), String(from)])),
  };
}

const lookFor = (what: string, whatEn: string, column: string, columnEn: string, picture: TableFigure): Explanation[] => [
  say(`Najdi v tabulce řádek, kde je ${what}.`, `Find the row with ${whatEn} in the table.`),
  say(`Tohle je ten řádek. Teď se podívej do sloupce ${column}.`, `This is the row. Now look into the column ${columnEn}.`, picture),
];

function departure(rng: Rng): Named {
  const { trains, figure } = board(rng);
  const i = rng.int(0, 3);
  const { place, moment } = trains[i] as Departure;
  const others = trains.filter((_, k) => k !== i);
  return {
    key: `odjezd ${place.name} ${digital(moment)}`,
    prompt: t(`V kolik hodin jede vlak do ${place.gen}?`, `At what time does the train to ${place.name} leave?`),
    claim: (time) => t(`Vlak do ${place.gen} jede ${inNum(parseInt(time, 10))} ${time}.`, `The train to ${place.name} leaves at ${time}.`),
    figure,
    right: digital(moment),
    wrong: rng.shuffle(others).map((other) => ({ label: digital(other.moment), why: t(`V tuhle dobu jede vlak do ${other.place.gen}.`, `That is when the train to ${other.place.name} leaves.`) })),
    hints: lookFor(place.name, place.name, 'Odjezd', 'Departs', someRows(figure, [i])),
    solution: say(`Vlak do ${place.gen} jede ${at(moment)}.`, `The train to ${place.name} leaves at ${digital(moment)}.`, someRows(figure, [i])),
  };
}

function destination(rng: Rng): Named {
  const { trains, figure } = board(rng);
  const i = rng.int(0, 3);
  const { place, moment } = trains[i] as Departure;
  const byName = (label: string): Departure => trains.find((train) => train.place.name === label) as Departure;
  return {
    key: `kam ${digital(moment)} ${place.name}`,
    prompt: t(`Kam jede vlak ${at(moment)}?`, `Where does the train at ${digital(moment)} go?`),
    claim: (label) => t(`Vlak ${at(moment)} jede do ${byName(label).place.gen}.`, `The train at ${digital(moment)} goes to ${label}.`),
    figure,
    right: place.name,
    wrong: rng.shuffle(trains.filter((_, k) => k !== i)).map((other) => ({ label: other.place.name, why: t(`Vlak do ${other.place.gen} jede ${at(other.moment)}.`, `The train to ${other.place.name} leaves at ${digital(other.moment)}.`) })),
    hints: lookFor(digital(moment), digital(moment), 'Kam', 'To', someRows(figure, [i])),
    solution: say(`${capital(at(moment))} jede vlak do ${place.gen}.`, `At ${digital(moment)} the train goes to ${place.name}.`, someRows(figure, [i])),
  };
}

function track(rng: Rng): Problem {
  const { trains, figure } = board(rng);
  const i = rng.int(0, 3);
  const { place, moment, track: answer } = trains[i] as Departure;
  return {
    key: `kolej ${place.name} ${answer} ${digital(moment)}`,
    prompt: t(`Ze které koleje jede vlak do ${place.gen}?`, `From which track does the train to ${place.name} leave?`),
    claim: (n) => t(`Vlak do ${place.gen} jede z koleje ${n}.`, `The train to ${place.name} leaves from track ${n}.`),
    figure,
    answer,
    near: [],
    slips: trains.filter((_, k) => k !== i).map((other) => slip(other.track, `Z koleje ${other.track} jede vlak do ${other.place.gen}.`, `Track ${other.track} is for the train to ${other.place.name}.`)),
    hints: lookFor(place.name, place.name, 'Kolej', 'Track', someRows(figure, [i])),
    solution: say(`Vlak do ${place.gen} jede z koleje ${answer}.`, `The train to ${place.name} leaves from track ${answer}.`, someRows(figure, [i])),
  };
}

const TRAINS = [['první', 'first'], ['druhý', 'second'], ['třetí', 'third']] as const;

/** Three trains that stop at the same places. */
function atStop(rng: Rng): Named {
  const places = rng.shuffle(PLACES).slice(0, 4);
  const way = places.map((_, i) => (i === 0 ? 0 : rng.int(8, 25))).map((_, i, all) => all.slice(0, i + 1).reduce((a, b) => a + b));
  let start = rng.int(6, 8) * 60 + rng.int(2, 50);
  const starts = TRAINS.map(() => {
    const moment = start;
    start += rng.int(110, 260);
    return moment;
  });
  const [i, k] = [rng.int(0, 3), rng.int(0, 2)];
  const time = (stop: number, train: number): string => digital((starts[train] as number) + (way[stop] as number));
  const place = places[i] as Place;
  const [cs, en] = TRAINS[k] as (typeof TRAINS)[number];
  const figure = tableOf([['Zastávka', 'Stop'], ['1. vlak', 'Train 1'], ['2. vlak', 'Train 2'], ['3. vlak', 'Train 3']], places.map(({ name: stop }, stopAt) => [stop, ...TRAINS.map((_, train) => time(stopAt, train))]));
  const otherTrains = rng.shuffle([0, 1, 2].filter((each) => each !== k)).map((each) => {
    const [other, otherEn] = TRAINS[each] as (typeof TRAINS)[number];
    return { label: time(i, each), why: t(`V tuhle dobu jede z ${place.gen} ${other} vlak.`, `That is when the ${otherEn} train leaves ${place.name}.`) };
  });
  const elsewhere = rng.pick([0, 1, 2, 3].filter((each) => each !== i));
  const other = places[elsewhere] as Place;
  const beside = { label: time(elsewhere, k), why: t(`${capital(cs)} vlak je v tuhle dobu na zastávce ${other.name}.`, `At that time the ${en} train is at ${other.name}.`) };
  return {
    key: `zastávka ${place.name} ${cs} ${time(i, k)}`,
    prompt: t(`V kolik hodin jede z ${place.gen} ${cs} vlak?`, `At what time does the ${en} train leave ${place.name}?`),
    claim: (when) => t(`Z ${place.gen} jede ${cs} vlak ${inNum(parseInt(when, 10))} ${when}.`, `The ${en} train leaves ${place.name} at ${when}.`),
    figure,
    right: time(i, k),
    wrong: [otherTrains[0] as Named['wrong'][number], beside, otherTrains[1] as Named['wrong'][number]],
    hints: lookFor(place.name, place.name, `${k + 1}. vlak`, `Train ${k + 1}`, someRows(figure, [i])),
    solution: say(`Z ${place.gen} jede ${cs} vlak ${inNum(parseInt(time(i, k), 10))} ${time(i, k)}.`, `The ${en} train leaves ${place.name} at ${time(i, k)}.`, someRows(figure, [i])),
  };
}

// ---------------------------------------------------------------------------------------------
// Tiers 1 and 2: from one unit to another
// ---------------------------------------------------------------------------------------------

interface Pair {
  big: Noun;
  small: Noun;
  size: number;
  /** What children take it for. */
  mistaken: readonly (readonly [number, string, string])[];
  rule: readonly [string, string];
  /** The thing that takes so long; the time is put in with its accusative. */
  stories: readonly ((time: string, timeEn: string) => Text)[];
}

const WEEKS: Pair = {
  big: NOUNS.week,
  small: NOUNS.day,
  size: 7,
  mistaken: [[5, 'Týden má 7 dní. Počítá se i sobota a neděle.', 'A week has 7 days. Saturday and Sunday count, too.'], [10, 'Týden nemá 10 dní, ale 7.', 'A week has 7 days, not 10.']],
  rule: ['Týden má 7 dní.', 'A week has 7 days.'],
  stories: [
    (time, timeEn) => t(`Výstava známek trvá ${time}.`, `The exhibition of stamps lasts ${timeEn}.`),
    (time, timeEn) => t(`Balík z ciziny putoval ${time}.`, `A parcel from abroad was on its way for ${timeEn}.`),
  ],
};
const MINUTES: Pair = {
  big: NOUNS.minute,
  small: NOUNS.second,
  size: 60,
  mistaken: [[100, 'Minuta nemá 100 sekund, ale 60.', 'A minute has 60 seconds, not 100.'], [10, 'Minuta má 60 sekund.', 'A minute has 60 seconds.']],
  rule: ['Minuta má 60 sekund.', 'A minute has 60 seconds.'],
  stories: [
    (time, timeEn) => t(`Kabinka lanovky jede nahoru ${time}.`, `The cabin of the cable car goes up for ${timeEn}.`),
    (time, timeEn) => t(`Buřt hledal šišku ${time}.`, `Buřt was looking for a cone for ${timeEn}.`),
  ],
};
const DAYS: Pair = {
  big: NOUNS.day,
  small: NOUNS.hour,
  size: 24,
  mistaken: [[12, 'Den má 24 hodin. Počítá se i noc.', 'A day has 24 hours. The night counts, too.'], [10, 'Den má 24 hodin.', 'A day has 24 hours.']],
  rule: ['Celý den má 24 hodin.', 'A whole day has 24 hours.'],
  stories: [
    (time, timeEn) => t(`Poštovní vlak jel do hor ${time}.`, `The mail train took ${timeEn} to the mountains.`),
    (time, timeEn) => t(`Venku sněžilo bez přestávky ${time}.`, `It snowed outside without a break for ${timeEn}.`),
  ],
};

function weeksAndDays(rng: Rng): Problem {
  return converted(rng, WEEKS, rng.int(2, 8), rng.int(1, 6));
}
function minutesAndSeconds(rng: Rng): Problem {
  return converted(rng, MINUTES, rng.int(2, 5), 5 * rng.int(1, 11));
}
function daysAndHours(rng: Rng): Problem {
  return converted(rng, DAYS, rng.int(2, 4), rng.int(2, 15));
}

/** "Kolik dní mají 3 týdny?", "Kolik dní je 2 týdny a 3 dny?", "Kolik týdnů je 28 dní?" */
function converted(rng: Rng, pair: Pair, howMany: number, rest: number): Problem {
  const { big, small, size, mistaken, rule, stories } = pair;
  const kind = weighted(rng, [['whole', 3], ['mixed', 3], ['back', 2]] as const);
  if (kind === 'back') return backTo(pair, howMany);
  const mixed = kind === 'mixed';
  const units = mixed && howMany > 3 ? howMany - 2 : howMany;
  const extra = mixed ? rest : 0;
  const answer = units * size + extra;
  const [time, timeEn] = [`${count(units, big, 'acc')}${mixed ? ` a ${count(extra, small, 'acc')}` : ''}`, `${countEn(units, big)}${mixed ? ` and ${countEn(extra, small)}` : ''}`];
  const told = chance(rng, 0.5) ? rng.pick(stories)(time, timeEn) : undefined;
  const subject = `${count(units, big)}${mixed ? ` a ${count(extra, small)}` : ''}`;
  const has = mixed ? 'je' : verb(units, 'má', 'mají');
  const product = `${units} · ${size}`;
  return {
    key: `${subject} v menších`,
    ...(told
      ? {
          story: told,
          prompt: t(`Kolik ${small.nom[2]} to je?`, `How many ${small.en[1]} is that?`),
          claim: (n: number) => t(`${verb(n, 'Je', 'Jsou')} to ${count(n, small)}.`, `That is ${countEn(n, small)}.`),
        }
      : {
          prompt: t(`Kolik ${small.nom[2]} ${has} ${subject}?`, `How many ${small.en[1]} are there in ${timeEn}?`),
          claim: (n: number) => t(`${capital(subject)} ${has} ${count(n, small)}.`, `There are ${countEn(n, small)} in ${timeEn}.`),
        }),
    answer,
    near: [],
    slips: [
      ...mistaken.map(([wrong, cs, en]) => slip(units * wrong + extra, cs, en)),
      mixed ? slip(units * size, `Ještě přidej ${count(extra, small, 'acc')}.`, `Add the ${countEn(extra, small)}.`) : slip((units - 1) * size, `Tolik ${verb(units - 1, 'má', 'mají')} jen ${count(units - 1, big)}.`, `That is only ${countEn(units - 1, big)}.`),
      slip(answer + size, `Tady je o ${big.acc[0]} více.`, `That is one ${big.en[0]} too many.`),
      mixed ? slip(units + extra, `${rule[0]} Nejdřív převeď celou první část.`, `${rule[1]} First turn the first part into ${small.en[1]}.`) : slip(units + size, 'Tady se násobí, ne sčítá.', 'You have to multiply here, not add.'),
      slip(answer - size, `Tady je o ${big.acc[0]} méně.`, `That is one ${big.en[0]} too few.`),
    ],
    hints: [
      say(`${rule[0]} Kolik jich ${verb(units, 'má', 'mají')} ${count(units, big)}?`, `${rule[1]} How many are there in ${countEn(units, big)}?`, bars(row(range(1, units).map(() => piece(size)).concat(mixed ? [piece(Math.max(extra, size / 4), 'b', String(extra))] : []), '?'))),
      mixed ? say(`${product} = ${units * size}. K tomu přidej ${count(extra, small, 'acc')}.`, `${product} = ${units * size}. Add ${countEn(extra, small)}.`) : say(`Vypočítej ${product}.`, `Work out ${product}.`),
    ],
    solution: mixed ? say(`${product} = ${units * size} a ${units * size} + ${extra} = ${answer}.`, `${product} = ${units * size} and ${units * size} + ${extra} = ${answer}.`) : say(`${rule[0]} ${product} = ${answer}.`, `${rule[1]} ${product} = ${answer}.`),
  };
}

function backTo({ big, small, size, mistaken, rule }: Pair, answer: number): Problem {
  const whole = answer * size;
  const [wrong, cs, en] = mistaken[0] as Pair['mistaken'][number];
  return {
    key: `${whole} ${small.nom[2]} ve větších`,
    prompt: t(`Kolik ${big.nom[2]} je ${count(whole, small)}?`, `How many ${big.en[1]} are ${countEn(whole, small)}?`),
    claim: (n) => t(`${count(whole, small)} ${verb(n, 'je', 'jsou')} ${count(n, big)}.`, `${countEn(whole, small)} are ${countEn(n, big)}.`),
    answer,
    near: [],
    slips: [
      whole % wrong === 0 && slip(whole / wrong, cs, en),
      ...[1, -1, 2].map((off) => slip(answer + off, `Zkouška: ${count(answer + off, big)} ${verb(answer + off, 'má', 'mají')} ${count((answer + off) * size, small)}.`, `Check it: there are ${countEn((answer + off) * size, small)} in ${countEn(answer + off, big)}.`)),
      slip(whole - size, 'Tady se neodečítá. Kolikrát se tam celá část vejde?', 'You do not subtract here. How many times does a whole one fit in?'),
    ],
    hints: [
      say(`${rule[0]} Kolikrát se ${size} vejde do ${whole}?`, `${rule[1]} How many times does ${size} fit into ${whole}?`, bars(row([piece(size), asked(size * 2)], String(whole)))),
      say(`Zkus to násobením: □ · ${size} = ${whole}.`, `Try it by multiplying: □ · ${size} = ${whole}.`),
    ],
    solution: say(`${whole} : ${size} = ${answer}.`, `${whole} : ${size} = ${answer}.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 2: how long, and when
// ---------------------------------------------------------------------------------------------

/** One train and its stops. */
function ride(rng: Rng): Problem {
  const places = rng.shuffle(PLACES).slice(0, 4);
  const moments: number[] = [rng.int(6, 19) * 60 + rng.int(25, 50)];
  while (moments.length < 4) moments.push((moments.at(-1) as number) + rng.int(9, 32));
  const figure = tableOf([['Zastávka', 'Stop'], ['Vlak jede', 'Train']], places.map(({ name: stop }, i) => [stop, digital(moments[i] as number)]));
  const over = [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3]].filter(([i, k]) => Math.floor((moments[i as number] as number) / 60) < Math.floor((moments[k as number] as number) / 60) && (moments[i as number] as number) % 60 > 0 && (moments[k as number] as number) % 60 > 0) as [number, number][];
  if (over.length === 0) return ride(rng);
  const [i, k] = rng.pick(over);
  const [from, to] = [moments[i], moments[k]] as [number, number];
  const [start, end] = [places[i], places[k]] as [Place, Place];
  const { hints, sum } = overTheHour(from, to);
  const answer = to - from;
  return {
    key: `jízda ${digital(from)} ${digital(to)}`,
    prompt: t(`Kolik minut jede vlak z ${start.gen} do ${end.gen}?`, `How many minutes does the train take from ${start.name} to ${end.name}?`),
    claim: (n) => t(`Z ${start.gen} do ${end.gen} jede vlak ${count(n, NOUNS.minute, 'acc')}.`, `From ${start.name} to ${end.name} the train takes ${countEn(n, NOUNS.minute)}.`),
    figure,
    answer,
    unit: 'min',
    near: [],
    slips: hurried(from, to),
    hints: [say(`Z ${start.gen} jede vlak ${at(from)}, v ${LOCATIVE[end.name]} je ${at(to)}. Mezi tím je celá hodina.`, `The train leaves ${start.name} at ${digital(from)} and is at ${end.name} at ${digital(to)}. There is a full hour in between.`), hints[1] as Explanation],
    solution: say(`${sum}. Vlak jede ${count(answer, NOUNS.minute, 'acc')}.`, `${sum}. The train takes ${countEn(answer, NOUNS.minute)}.`, legBars(from, to, inMinutes(answer))),
  };
}
const LOCATIVE: Record<string, string> = { Dubina: 'Dubině', Habřina: 'Habřině', Lípa: 'Lípě', Jedlová: 'Jedlové', Borek: 'Borku', Javor: 'Javoru', Paseka: 'Pasece', Hůrka: 'Hůrce' };

/** When does it arrive? The minutes go over the full hour. */
function arrival(rng: Rng): Named {
  const from = rng.int(7, 18) * 60 + 5 * rng.int(4, 11);
  const length = 5 * rng.int(Math.max(3, (60 - (from % 60)) / 5 + 1), 11);
  const to = from + length;
  const [start, end] = rng.shuffle(PLACES) as [Place, Place];
  const up = chance(rng, 0.4);
  const hour = Math.floor(from / 60);
  const minutes = (from % 60) + length;
  const full = (hour + 1) * 60;
  const { hints } = overTheHour(from, to);
  return {
    key: `příjezd ${digital(from)} ${length}`,
    story: up
      ? t(`Kabinka lanovky vyjíždí ${at(from)}. Cesta nahoru trvá ${length} minut.`, `The cabin of the cable car leaves at ${digital(from)}. The way up takes ${length} minutes.`)
      : t(`Poštovní vlak vyjíždí z ${start.gen} ${at(from)}. Do ${end.gen} jede ${length} minut.`, `The mail train leaves ${start.name} at ${digital(from)}. It takes ${length} minutes to ${end.name}.`),
    prompt: up ? t('V kolik hodin bude nahoře?', 'At what time will it be at the top?') : t(`V kolik hodin přijede do ${end.gen}?`, `At what time does it arrive in ${end.name}?`),
    claim: (time) => (up ? t(`Nahoře bude ${inNum(parseInt(time, 10))} ${time}.`, `It will be at the top at ${time}.`) : t(`Do ${end.gen} přijede ${inNum(parseInt(time, 10))} ${time}.`, `It arrives in ${end.name} at ${time}.`)),
    right: digital(to),
    wrong: [
      { label: `${hour}:${minutes}`, why: t(`Hodina má jen 60 minut. Po ${hour}:59 přijde ${digital(full)}.`, `An hour has only 60 minutes. After ${hour}:59 comes ${digital(full)}.`) },
      { label: digital(to - 60), why: t('Minuty sedí, ale mezitím začala další hodina.', 'The minutes are right, but a new hour has begun.') },
      { label: digital(to + 10), why: t(`Přepočítej to: do ${digital(full)} je to ${60 - (from % 60)} minut.`, `Count again: until ${digital(full)} it is ${60 - (from % 60)} minutes.`) },
    ],
    hints: [
      hints[0] as Explanation,
      say(`Do ${digital(full)} je to ${count(60 - (from % 60), NOUNS.minute)}. Kolik minut ${outOf(length)} ${length} ještě zbývá?`, `Until ${digital(full)} it is ${countEn(60 - (from % 60), NOUNS.minute)}. How many of the ${length} minutes are left?`, bars(row([piece(60 - (from % 60), 'a', inMinutes(60 - (from % 60))), asked(to % 60)], inMinutes(length)))),
    ],
    solution: say(
      `Do ${digital(full)} je to ${count(60 - (from % 60), NOUNS.minute)} a zbývá ještě ${to % 60}. Cesta končí ${at(to)}.`,
      `Until ${digital(full)} it is ${countEn(60 - (from % 60), NOUNS.minute)}, and ${to % 60} more are left. The journey ends at ${digital(to)}.`,
      legBars(from, to, inMinutes(length)),
    ),
  };
}

/** A list of buses, and somebody who comes in between. */
function wait(rng: Rng): Problem {
  const buses: number[] = [rng.int(7, 15) * 60 + 5 * rng.int(0, 11)];
  while (buses.length < 4) buses.push((buses.at(-1) as number) + 5 * rng.int(6, 11));
  const i = rng.int(1, 3);
  const [before, next] = [buses[i - 1], buses[i]] as [number, number];
  const now = before + 5 * rng.int(1, (next - before) / 5 - 2) + 1;
  const { hints, sum } = overTheHour(now, next);
  const child = rng.pick(CHILDREN);
  const figure = tableOf([['Autobus', 'Bus'], ['Odjezd', 'Departs']], buses.map((moment, k) => [`${k + 1}.`, digital(moment)]));
  const answer = next - now;
  return {
    key: `čekání ${digital(now)} ${digital(next)}`,
    story: t(`${child.name} přijde na zastávku ${at(now)}.`, `${child.name} comes to the bus stop at ${digital(now)}.`),
    prompt: t('Kolik minut bude čekat na nejbližší autobus?', 'How many minutes is it to the next bus?'),
    claim: (n) => t(`Na nejbližší autobus bude čekat ${count(n, NOUNS.minute, 'acc')}.`, `It is ${countEn(n, NOUNS.minute)} to the next bus.`),
    figure,
    answer,
    unit: 'min',
    near: [],
    slips: [
      now - before !== answer && slip(now - before, `Autobus ${at(before)} už odjel. Hledej další.`, `The bus at ${digital(before)} has left. Look for the next one.`),
      ...hurried(now, next),
      i < 3 && slip((buses[i + 1] as number) - now, `Nejbližší autobus jede už ${at(next)}.`, `The next bus leaves at ${digital(next)}.`),
    ],
    hints: [say(`Který autobus jede nejdřív po ${digital(now)}?`, `Which bus is the first one after ${digital(now)}?`), hints.length > 1 ? (hints[1] as Explanation) : say(`Autobus jede ${at(next)}. Kolik minut to je od ${digital(now)}?`, `The bus leaves at ${digital(next)}. How many minutes is it from ${digital(now)}?`, someRows(figure, [i]))],
    solution: say(`Nejbližší autobus jede ${at(next)}. ${sum}, takže za ${count(answer, NOUNS.minute, 'acc')}.`, `The next bus leaves at ${digital(next)}. ${sum}, so in ${countEn(answer, NOUNS.minute)}.`, legBars(now, next, inMinutes(answer))),
  };
}

/** Whole hours, but not always from a full hour on. */
function hoursOfPost(rng: Rng): { days: { day: Weekday; open: number; close: number }[]; figure: TableFigure } {
  const days = [0, 2, 4, 5].map((i) => {
    const open = 60 * rng.int(7, 9) + rng.pick([0, 0, 30]);
    return { day: dayAt(i), open, close: open + 60 * (i === 5 ? rng.int(3, 4) : rng.int(7, 10)) };
  });
  return { days, figure: tableOf([['Den', 'Day'], ['Otevřeno', 'Open']], days.map(({ day, open, close }) => [t(day.name, day.en), `${digital(open)}–${digital(close)}`])) };
}

function openHours(rng: Rng): Problem {
  const { days, figure } = hoursOfPost(rng);
  const i = rng.int(0, 3);
  const { day, open, close } = days[i] as (typeof days)[number];
  const answer = (close - open) / 60;
  const [first, last] = [Math.floor(open / 60), Math.floor(close / 60)];
  return {
    key: `otevřeno ${digital(open)} ${digital(close)}`,
    story: t('Tabulka visí na dveřích pošty.', 'This table hangs on the door of the post office.'),
    prompt: t(`Kolik hodin je pošta otevřená ${day.on}?`, `How many hours is the post office open on ${day.en}?`),
    claim: (n) => t(`${capital(day.on)} je pošta otevřená ${count(n, NOUNS.hour, 'acc')}.`, `On ${day.en} the post office is open for ${countEn(n, NOUNS.hour)}.`),
    figure,
    answer,
    unit: 'h',
    near: [],
    slips: [
      slip(answer + 1, `Od ${digital(open)} do ${digital(open + 60)} je první hodina. Tady je jedna navíc.`, `From ${digital(open)} to ${digital(open + 60)} is the first hour. There is one too many here.`),
      slip(answer - 1, `Přepočítej hodiny od ${digital(open)} do ${digital(close)}.`, `Count the hours from ${digital(open)} to ${digital(close)}.`),
      last > 12 && first > last - 12 && slip(first - (last - 12), `${digital(close)} je až odpoledne, to je víc než 12.`, `${digital(close)} is in the afternoon, later than 12.`),
      slip(last, `${digital(close)} je čas, kdy pošta zavírá. Kdy otevírá?`, `${digital(close)} is when the post office closes. When does it open?`),
      ...days.filter((_, k) => k !== i).map((other) => slip((other.close - other.open) / 60, `Tolik hodin je otevřeno ${other.day.on}.`, `That is how long it is open on ${other.day.en}.`)),
    ],
    hints: [
      say(`Najdi řádek ${day.name}. Od kolika do kolika je otevřeno?`, `Find the row ${day.en}. When does it open, and when does it close?`, someRows(figure, [i])),
      say(`Kolik hodin je od ${digital(open)} do ${digital(close)}? Můžeš je odpočítat na prstech.`, `How many hours is it from ${digital(open)} to ${digital(close)}? You can count them on your fingers.`),
    ],
    solution: say(`${last} − ${first} = ${answer}. Pošta je otevřená ${count(answer, NOUNS.hour, 'acc')}.`, `${last} − ${first} = ${answer}. The post office is open for ${countEn(answer, NOUNS.hour)}.`, someRows(figure, [i])),
  };
}

function beforeClosing(rng: Rng): Problem {
  const { days, figure } = hoursOfPost(rng);
  const i = rng.int(0, 3);
  const { day, close } = days[i] as (typeof days)[number];
  const now = close - 5 * rng.int(3, 11) + 1;
  const answer = close - now;
  const { hints, sum } = overTheHour(now, close);
  const child = rng.pick(CHILDREN);
  return {
    key: `zavírá ${digital(close)} ${digital(now)}`,
    story: t(`${child.name} jde na poštu ${day.on} ${at(now)}.`, `${child.name} goes to the post office on ${day.en} at ${digital(now)}.`),
    prompt: t('Za kolik minut pošta zavírá?', 'In how many minutes does the post office close?'),
    claim: (n) => t(`Pošta zavírá za ${count(n, NOUNS.minute, 'acc')}.`, `The post office closes in ${countEn(n, NOUNS.minute)}.`),
    figure,
    answer,
    unit: 'min',
    near: [],
    slips: hurried(now, close),
    hints: [
      say(`Podívej se do tabulky, v kolik hodin pošta zavírá ${day.on}.`, `Look into the table when the post office closes on ${day.en}.`),
      hints.length > 1 ? (hints[1] as Explanation) : say(`Zavírá ${at(close)}. Kolik minut je to od ${digital(now)}?`, `It closes at ${digital(close)}. How many minutes is it from ${digital(now)}?`, someRows(figure, [i])),
    ],
    solution: say(`Pošta zavírá ${at(close)}. ${sum}.`, `The post office closes at ${digital(close)}. ${sum}.`, legBars(now, close, inMinutes(answer))),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: a connection with a change
// ---------------------------------------------------------------------------------------------

interface Connection {
  from: Place;
  via: Place;
  to: Place;
  leave: number;
  /** When the train comes in, and when one can be at the bus. */
  arrive: number;
  change: number;
  ready: number;
  buses: { leave: number; arrive: number }[];
  /** The first bus that can be caught. */
  best: number;
  figure: TableFigure;
  story: Text;
}

function connection(rng: Rng): Connection {
  const [from, via, to] = rng.shuffle(PLACES) as [Place, Place, Place];
  const arrive = rng.int(8, 16) * 60 + rng.int(20, 55);
  let leave = arrive - rng.int(26, 58);
  if (leave % 60 === 0) leave++;
  const change = rng.pick([5, 8, 10, 12]);
  const ready = arrive + change;
  const ride = rng.int(18, 42);
  // One bus leaves too early, perhaps another one even before the train comes.
  const early = arrive + rng.int(1, change - 2);
  const first = ready + rng.int(1, 14);
  const times = [...(chance(rng, 0.5) ? [arrive - rng.int(8, 20)] : []), early, first, first + rng.int(18, 30), first + rng.int(40, 55)].slice(0, 4);
  const buses = times.map((moment) => ({ leave: moment, arrive: moment + ride }));
  return {
    from,
    via,
    to,
    leave,
    arrive,
    change,
    ready,
    buses,
    best: times.indexOf(first),
    figure: tableOf([['Autobus', 'Bus'], ['Odjezd', 'Departs'], ['Příjezd', 'Arrives']], buses.map((bus, i) => [`${i + 1}.`, digital(bus.leave), digital(bus.arrive)])),
    story: t(
      `Vlak přijede do ${via.gen} ${at(arrive)}. K autobusu se jde ${change} minut. V tabulce jsou autobusy z ${via.gen} do ${to.gen}.`,
      `The train arrives in ${via.name} at ${digital(arrive)}. It takes ${change} minutes to walk to the bus. The table shows the buses from ${via.name} to ${to.name}.`,
    ),
  };
}

const changeHints = ({ arrive, change, ready, figure, best }: Connection): Explanation[] => [
  say('Nejdřív zjisti, v kolik hodin se dá být u autobusu.', 'First find out at what time one can be at the bus.'),
  say(`${digital(arrive)} a ${change} minut je ${digital(ready)}. Který autobus jede nejdřív potom?`, `${digital(arrive)} and ${change} minutes is ${digital(ready)}. Which bus is the first one after that?`, someRows(figure, [best - 1, best, best + 1])),
];

function firstBus(rng: Rng): Named {
  const it = connection(rng);
  const { arrive, ready, buses, best, figure, story } = it;
  const bus = buses[best] as Connection['buses'][number];
  return {
    key: `přestup ${digital(arrive)} ${digital(bus.leave)}`,
    story,
    prompt: t('V kolik hodin jede první autobus, který se dá stihnout?', 'When does the first bus leave that can be caught?'),
    claim: (time) => t(`První autobus, který se dá stihnout, jede ${inNum(parseInt(time, 10))} ${time}.`, `The first bus that can be caught leaves at ${time}.`),
    figure,
    right: digital(bus.leave),
    wrong: buses
      .map(({ leave }, i) => ({
        i,
        label: digital(leave),
        why:
          leave < arrive
            ? t('Tenhle autobus odjel ještě před příjezdem vlaku.', 'This bus left before the train came in.')
            : leave < ready
              ? t(`To se nedá stihnout. U autobusu se dá být až ${at(ready)}.`, `That is too early. One can be at the bus only at ${digital(ready)}.`)
              : t(`Ten se dá stihnout, ale dřív jede autobus ${at(bus.leave)}.`, `That one can be caught, but there is a bus as early as ${digital(bus.leave)}.`),
      }))
      .filter(({ i }) => i !== best)
      .sort((a, b) => Math.abs(a.i - best) - Math.abs(b.i - best))
      .map(({ label, why }) => ({ label, why })),
    hints: changeHints(it),
    solution: say(`U autobusu se dá být ${at(ready)}. Potom jede první autobus ${at(bus.leave)}.`, `One can be at the bus at ${digital(ready)}. The first bus after that leaves at ${digital(bus.leave)}.`, someRows(figure, [best])),
  };
}

function firstArrival(rng: Rng): Named {
  const it = connection(rng);
  const { arrive, ready, buses, best, figure, story, to } = it;
  const bus = buses[best] as Connection['buses'][number];
  return {
    key: `cíl ${digital(arrive)} ${digital(bus.arrive)}`,
    story,
    prompt: t(`V kolik hodin se dá nejdřív dojet do ${to.gen}?`, `What is the earliest time one can be in ${to.name}?`),
    claim: (time) => t(`Do ${to.gen} se dá nejdřív dojet ${inNum(parseInt(time, 10))} ${time}.`, `The earliest time one can be in ${to.name} is ${time}.`),
    figure,
    right: digital(bus.arrive),
    wrong: [
      { label: digital((buses[best - 1] as typeof bus).arrive), why: t(`Tenhle autobus se nedá stihnout, odjíždí už ${at((buses[best - 1] as typeof bus).leave)}.`, `This bus cannot be caught, it leaves at ${digital((buses[best - 1] as typeof bus).leave)}.`) },
      { label: digital(bus.leave), why: t('V tuhle dobu autobus teprve odjíždí. Hledej příjezd.', 'That is when the bus leaves. Look for the arrival.') },
      { label: digital((buses[best + 1] as typeof bus).arrive), why: t(`Dá se jet dřív, už autobusem ${at(bus.leave)}.`, `There is an earlier bus at ${digital(bus.leave)}.`) },
    ],
    hints: changeHints(it),
    solution: say(`U autobusu se dá být ${at(ready)}, takže jede ten ${at(bus.leave)}. Přijede ${at(bus.arrive)}.`, `One can be at the bus at ${digital(ready)}, so it is the one at ${digital(bus.leave)}. It arrives at ${digital(bus.arrive)}.`, someRows(figure, [best])),
  };
}

/** From the arrival of the train to the departure of the bus. */
function untilBus(rng: Rng): Problem {
  const it = connection(rng);
  const { arrive, change, ready, buses, best, figure, story } = it;
  const bus = buses[best] as Connection['buses'][number];
  const answer = bus.leave - arrive;
  return {
    key: `do autobusu ${digital(arrive)} ${digital(bus.leave)}`,
    story,
    prompt: t('Za kolik minut po příjezdu vlaku jede první autobus, který se dá stihnout?', 'How many minutes after the train does the first bus leave that can be caught?'),
    claim: (n) => t(`První autobus, který se dá stihnout, jede ${count(n, NOUNS.minute, 'acc')} po příjezdu vlaku.`, `The first bus that can be caught leaves ${countEn(n, NOUNS.minute)} after the train comes in.`),
    figure,
    answer,
    unit: 'min',
    near: [],
    slips: [
      slip((buses[best - 1] as typeof bus).leave - arrive, `Ten autobus se nedá stihnout. U autobusu se dá být až ${at(ready)}.`, `That bus cannot be caught. One can be there only at ${digital(ready)}.`),
      slip(bus.leave - ready, `Počítá se už od příjezdu vlaku, tedy od ${digital(arrive)}.`, `The time counts from the arrival of the train, from ${digital(arrive)}.`),
      ...hurried(arrive, bus.leave),
      slip(answer + change, 'Cesta k autobusu je v tom čase už schovaná.', 'The way to the bus is already part of that time.'),
    ],
    hints: changeHints(it),
    solution: say(`Stihne se autobus ${at(bus.leave)}. Od ${digital(arrive)} je to ${count(answer, NOUNS.minute)}.`, `The bus at ${digital(bus.leave)} can be caught. From ${digital(arrive)} that is ${countEn(answer, NOUNS.minute)}.`, legBars(arrive, bus.leave, inMinutes(answer))),
  };
}

function wholeWay(rng: Rng): Problem {
  const it = connection(rng);
  const { from, via, to, leave, arrive, change, ready, buses, best, figure } = it;
  const bus = buses[best] as Connection['buses'][number];
  const answer = bus.arrive - leave;
  const { hints, sum } = overTheHour(leave, bus.arrive);
  return {
    key: `celá cesta ${digital(leave)} ${digital(bus.arrive)}`,
    story: t(
      `Vlak z ${from.gen} vyjíždí ${at(leave)} a v ${LOCATIVE[via.name]} je ${at(arrive)}. K autobusu se jde ${change} minut. Tabulka platí pro autobusy z ${via.gen} do ${to.gen}.`,
      `The train leaves ${from.name} at ${digital(leave)} and is in ${via.name} at ${digital(arrive)}. It takes ${change} minutes to walk to the bus. The table is for the buses from ${via.name} to ${to.name}.`,
    ),
    prompt: t(`Kolik minut trvá nejrychlejší cesta z ${from.gen} do ${to.gen}?`, `How many minutes does the fastest way from ${from.name} to ${to.name} take?`),
    claim: (n) => t(`Nejrychlejší cesta z ${from.gen} do ${to.gen} trvá ${count(n, NOUNS.minute, 'acc')}.`, `The fastest way from ${from.name} to ${to.name} takes ${countEn(n, NOUNS.minute)}.`),
    figure,
    answer,
    unit: 'min',
    near: [],
    slips: [
      slip((buses[best - 1] as typeof bus).arrive - leave, `Autobus ${at((buses[best - 1] as typeof bus).leave)} se nedá stihnout.`, `The bus at ${digital((buses[best - 1] as typeof bus).leave)} cannot be caught.`),
      slip(answer - (bus.leave - arrive), 'K cestě patří i čekání mezi vlakem a autobusem.', 'The time between the train and the bus belongs to the way, too.'),
      slip(answer + 40 * (Math.floor(bus.arrive / 60) - Math.floor(leave / 60)), ...NOT_A_HUNDRED),
      ...hurried(leave, bus.arrive).slice(-4),
    ],
    hints: [
      say(`U autobusu se dá být ${at(ready)}. Který autobus se stihne a v kolik hodin přijede?`, `One can be at the bus at ${digital(ready)}. Which bus can be caught, and when does it arrive?`, someRows(figure, [best - 1, best, best + 1])),
      hints.length > 1 ? (hints[1] as Explanation) : say(`Cesta začíná ${at(leave)} a končí ${at(bus.arrive)}.`, `The journey begins at ${digital(leave)} and ends at ${digital(bus.arrive)}.`),
    ],
    solution: say(`Od ${digital(leave)} do ${digital(bus.arrive)}: ${sum}. Cesta trvá ${count(answer, NOUNS.minute, 'acc')}.`, `From ${digital(leave)} to ${digital(bus.arrive)}: ${sum}. The way takes ${countEn(answer, NOUNS.minute)}.`, legBars(leave, bus.arrive, inMinutes(answer))),
  };
}
