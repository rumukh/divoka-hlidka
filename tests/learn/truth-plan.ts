/** The second opinion for timetables, calendars, price lists and postage, from the Czech text and the table alone. */

import type { TableFigure, Text } from '../../src/learn/types';
import { answer, numbers, plain } from './truth';
import type { Read, Truth } from './truth';

const cell = (value: Text | string | undefined): string => plain(typeof value === 'string' ? value : (value?.cs ?? ''));
const rowsOf = ({ rows }: TableFigure): string[][] => rows.map((row) => row.map(cell));
/** "do Borku" means the row "Borek", "2 známky" the row "známka". */
const like = (rows: readonly string[][], word: string): string[] => {
  const found = rows.filter(([name]) => (name as string).slice(0, 3).toLowerCase() === word.slice(0, 3).toLowerCase());
  if (found.length !== 1) throw new Error(`${found.length} rows for "${word}"`);
  return found[0] as string[];
};

// ---------------------------------------------------------------------------------------------
// Times
// ---------------------------------------------------------------------------------------------

const TIME = /\d{1,2}:\d{2}/g;
const moment = (time: string): number => {
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return hour * 60 + minute;
};
const digital = (minutes: number): string => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
const timesIn = (text: string): number[] => (text.match(TIME) ?? []).map(moment);

const WEEK = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];
const MONTHS: readonly (readonly [string, string, number])[] = [
  ['leden', 'ledna', 31], ['únor', 'února', 28], ['březen', 'března', 31], ['duben', 'dubna', 30], ['květen', 'května', 31], ['červen', 'června', 30],
  ['červenec', 'července', 31], ['srpen', 'srpna', 31], ['září', 'září', 30], ['říjen', 'října', 31], ['listopad', 'listopadu', 30], ['prosinec', 'prosince', 31],
];
const ORDER = ['první', 'druh', 'třetí', 'čtvrt'];
const orderOf = (text: string): number => ORDER.findIndex((stem) => text.toLowerCase().includes(stem));

/** So many days of the year are over when a month begins; the year of a story begins in September. */
function daysBefore(month: string): number {
  const at = MONTHS.findIndex(([, gen]) => gen === month);
  return MONTHS.slice(0, at).reduce((sum, [, , days]) => sum + days, 0) + (at < 8 ? 365 : 0);
}
/** Every date of a text, counted in days. */
const dates = (text: string): number[] =>
  [...text.matchAll(/(\d+)\. (\p{L}+)/gu)].flatMap(([, day, month]) => (MONTHS.some(([, gen]) => gen === month) ? [daysBefore(month as string) + Number(day)] : []));

/** "2 týdny a 3 dny" in seconds */
const SECONDS: readonly (readonly [RegExp, number])[] = [[/^týd/, 7 * 86_400], [/^(den|dn|dní)/, 86_400], [/^hod/, 3600], [/^min/, 60], [/^sek/, 1]];
const unitOf = (word: string): number => (SECONDS.find(([stem]) => stem.test(word)) as readonly [RegExp, number])[1];
const lasts = (text: string): number => [...text.matchAll(/(\d+) ((?:týd|den|dn|hod|min|sek)\p{L}*)/gu)].reduce((sum, [, n, word]) => sum + Number(n) * unitOf(word as string), 0);

export function planned(read: Read): Truth {
  const { story, prompt, figure, claim } = read;
  if (figure?.kind !== 'table') return withoutTable(read);
  const rows = rowsOf(figure);
  const head = figure.head.map(cell);
  if (figure.dense) return onPage(read, rows, head);
  const said = timesIn(prompt).at(-1);
  if (head[2] === 'Kolej') {
    if (/^Kam jede/.test(prompt)) return rows.find(([, time]) => prompt.includes(` ${time}?`))?.[0] as string;
    const to = /do (\p{L}+)/u.exec(prompt)?.[1] as string;
    const [name, time, track] = like(rows, to) as [string, string, string];
    if (/kolej/.test(prompt)) return answer(read, Number(track));
    if (/^Vlak ve? /.test(prompt)) return said === moment(time) && name.startsWith(to.slice(0, 3));
    return claim ? said === moment(time) : time;
  }
  if (head[1] === '1. vlak') {
    const time = like(rows, /z (\p{L}+)/iu.exec(prompt)?.[1] as string)[orderOf(prompt) + 1] as string;
    return claim ? said === moment(time) : time;
  }
  if (head[1] === 'Vlak jede') {
    const [from, to] = [/z (\p{L}+)/iu, /do (\p{L}+)/u].map((pattern) => moment(like(rows, pattern.exec(prompt)?.[1] as string)[1] as string)) as [number, number];
    return answer(read, to - from);
  }
  if (head[0] === 'Den') return atThePost(read, rows);
  // Buses: with a walk before them, or without.
  const [first, second] = timesIn(story) as [number, number?];
  const walk = Number(/se jde (\d+) minut/.exec(story)?.[1] ?? 0);
  const comes = second ?? first;
  const bus = rows.find(([, leaves]) => moment(leaves as string) >= comes + walk) as [string, string, string?];
  if (moment(bus[1]) === comes + walk) throw new Error('a bus that leaves in the same minute');
  if (/první autobus, který se dá stihnout, jede \d+ min|^Za kolik minut po příjezdu|čekat/i.test(prompt)) return answer(read, moment(bus[1]) - comes);
  if (/nejrychlejší cesta/i.test(prompt)) return answer(read, moment(bus[2] as string) - first);
  const time = /nejdřív dojet/.test(prompt) ? (bus[2] as string) : bus[1];
  return claim ? said === moment(time) : time;
}

function atThePost(read: Read, rows: readonly string[][]): Truth {
  const { story, prompt } = read;
  const day = /(?:v|ve) (pondělí|středu|pátek|sobotu)/i.exec(`${story} ${prompt}`)?.[1] as string;
  const [open, close] = timesIn(like(rows, day)[1] as string) as [number, number];
  if (/zavírá/.test(prompt)) return answer(read, close - (timesIn(story)[0] as number));
  return answer(read, (close - open) / 60);
}

/** A page of a calendar: whole, with the right number of days, and one after the other. */
function onPage(read: Read, rows: readonly string[][], head: readonly string[]): Truth {
  const { story, prompt, claim } = read;
  if (head.join(' ') !== 'Po Út St Čt Pá So Ne') throw new Error('another week');
  const cells = rows.flat();
  const start = cells.indexOf('1');
  const days = cells.filter((day) => day !== '');
  const [, , length] = MONTHS.find(([nom]) => story.endsWith(` ${nom}.`)) as (typeof MONTHS)[number];
  if (days.length !== length || days.some((day, i) => cells.indexOf(day) !== start + i || Number(day) !== i + 1)) throw new Error('not a page of this month');
  const weekday = WEEK.findIndex((name) => prompt.includes(name));
  if (orderOf(prompt) >= 0) {
    const all = days.filter((_, i) => (start + i) % 7 === weekday);
    return answer(read, Number(all[orderOf(prompt)]));
  }
  const at = cells.indexOf(String(numbers(prompt)[0])) % 7;
  return claim ? weekday === at : (WEEK[at] as string);
}

function withoutTable(read: Read): Truth {
  const { story, prompt, claim } = read;
  for (const [, name, days] of story.matchAll(/(\p{L}+) má (\d+) dní/gu)) {
    if (MONTHS.find(([nom]) => nom === (name as string).toLowerCase())?.[2] !== Number(days)) throw new Error(`${name} has not ${days} days`);
  }
  if (/vyjíždí/.test(story)) {
    const arrives = digital((timesIn(story)[0] as number) + Number(/(\d+) minut/.exec(story)?.[1]));
    return claim ? prompt.includes(` ${arrives}.`) : arrives;
  }
  if (/každý den od/.test(story)) {
    const [from, to] = dates(story) as [number, number];
    if (!/první i poslední/.test(story)) throw new Error('do both ends count?');
    return answer(read, to - from + 1);
  }
  if (/^Dnes je \p{L}+ \d/u.test(story)) {
    const [today, later] = [dates(story)[0], dates(prompt)[0]] as [number, number];
    const name = WEEK[(WEEK.findIndex((each) => story.includes(each)) + later - today) % 7] as string;
    return claim ? prompt.endsWith(` ${name}.`) : name;
  }
  if (/^Dnes je/.test(story)) {
    const wait = /Za (\d+) (?:dny|dní) přijede/.exec(story);
    if (wait) {
      const month = /(?:Kolikátého|\d+\.) (\p{L}+)/u.exec(prompt)?.[1] as string;
      return answer(read, (dates(story)[0] as number) + Number(wait[1]) - daysBefore(month));
    }
    const [today, later] = dates(`${story} ${prompt}`) as [number, number];
    return answer(read, later - today, numbers(prompt).at(-1));
  }
  // Weeks and days, minutes and seconds
  if (story !== '') {
    if (claim) return lasts(story) === lasts(prompt);
    return lasts(story) / unitOf(/^Kolik (\p{L}+)/u.exec(prompt)?.[1] as string);
  }
  if (claim) {
    const [left, right] = prompt.split(/ (?:má|mají|je|jsou) /) as [string, string];
    return lasts(left) === lasts(right);
  }
  return lasts(prompt) / unitOf(/^Kolik (\p{L}+)/u.exec(prompt)?.[1] as string);
}

// ---------------------------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------------------------

const NOTES: readonly (readonly [string, number])[] = [['padesátikorunou', 50], ['stokorunou', 100], ['dvoustovkou', 200], ['pětistovkou', 500]];
const cost = (text: string | undefined): number => numbers(text ?? '')[0] as number;

/** "3 pohlednice a známku" with the prices of a list */
function bill(rows: readonly string[][], list: string): number {
  return list.split(' a ').reduce((sum, part) => {
    const [, n = '1', thing] = /^(?:(\d+) )?(\p{L}+)$/u.exec(part) as RegExpExecArray;
    return sum + Number(n) * cost(like(rows, thing as string)[1]);
  }, 0);
}

/** The first line that is enough for a weight. */
const postage = (rows: readonly string[][], weight: number): number => cost(rows.find(([limit]) => weight <= cost(limit))?.[1]);

export function priced(read: Read): Truth {
  const { story, prompt, figure, claim } = read;
  if (figure?.kind !== 'table') throw new Error('no price list');
  const rows = rowsOf(figure);
  const head = figure.head.map(cell);
  const prices = rows.map(([, value]) => cost(value));
  if (story === '') {
    const [, dear, cheap] = (/je (\p{L}+) dražší než (\p{L}+)\?/u.exec(prompt) ?? /^(\p{L}+) je dražší o [^.]* než (\p{L}+)\./u.exec(prompt)) as RegExpExecArray;
    return answer(read, cost(like(rows, dear as string)[1]) - cost(like(rows, cheap as string)[1]));
  }
  if (head[0] === 'Stánek') {
    const wanted = (/stánku (.*)\.$/.exec(story) as RegExpExecArray)[1] as string;
    const totals = rows.map((row) => bill([[head[1] as string, row[1] as string], [head[2] as string, row[2] as string]], wanted));
    const best = rows[totals.indexOf(Math.min(...totals))]?.[0] as string;
    if (totals.filter((total) => total === Math.min(...totals)).length !== 1) throw new Error('two stalls are the cheapest');
    return claim ? prompt.endsWith(` ${best}.`) : best;
  }
  if (head[0] === 'Dopis' || head[0] === 'Balík') {
    const weights = [...story.matchAll(/(\d+) (?:g|kg)/g)].map(([, n]) => Number(n));
    if (/ušetří/.test(prompt)) return answer(read, Math.abs(2 * postage(rows, weights[0] as number) - postage(rows, 2 * (weights[0] as number))));
    const pieces = /přiš(?:ly|lo) (\d+)/.exec(story);
    return answer(read, weights.reduce((sum, weight) => sum + postage(rows, weight), 0) * Number(pieces?.[1] ?? 1));
  }
  if (/^Jízdenka/.test(head[0] as string)) {
    const rides = /(\d+)krát/.exec(story);
    if (rides) return answer(read, Math.abs(Number(rides[1]) * (prices[0] as number) - (prices[1] as number)));
    const all = bill(rows, (/jd(?:e|ou) (.*?)\./.exec(story) as RegExpExecArray)[1]?.replace(/děti|dětí/, 'dítě') as string);
    return answer(read, /ušetří/.test(prompt) ? all - (prices[2] as number) : all);
  }
  if (/ušetří/.test(prompt)) return answer(read, Math.abs((numbers(story)[0] as number) * (prices[0] as number) - (prices[1] as number)));
  if (/za jednu věc/.test(story)) {
    const fits = rows.filter(([, value]) => cost(value) === 100 - (numbers(story)[0] as number));
    if (fits.length !== 1) throw new Error(`${fits.length} things for this price`);
    return claim ? prompt.endsWith(` ${fits[0]?.[0]}.`) : (fits[0]?.[0] as string);
  }
  const most = /Chce za ně jen (\p{L}+)|co nejvíc (\p{L}+)/u.exec(story);
  if (most) {
    const each = cost(like(rows, (most[1] ?? most[2]) as string)[1]);
    const money = numbers(story)[0] as number;
    return answer(read, /zbud(?:e|ou)/i.test(prompt) ? money % each : Math.floor(money / each));
  }
  const total = bill(rows, (/kupuje (.*?)(?: a platí.*|\. Platí.*|\.)$/.exec(story) as RegExpExecArray)[1] as string);
  const note = NOTES.find(([name]) => new RegExp(`(?<!\\p{L})${name}`, 'u').test(story));
  return answer(read, note ? note[1] - total : total);
}
