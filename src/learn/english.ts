/** The little English grammar that the parents' translation needs. */

import { NBSP, num } from './czech';
import type { Noun } from './czech';

/** "1 mosquito", "5 mosquitoes". */
export function countEn(n: number, thing: Noun): string {
  return num(n) + NBSP + thing.en[n === 1 ? 0 : 1];
}

/** The plural after "how many". */
export const manyEn = (thing: Noun): string => thing.en[1];

const WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve',
];

const TEENS = ['thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Any number below a million: "two hundred and five thousand and thirty". */
export function numberEn(n: number): string {
  if (n < 13) return WORDS[n] as string;
  if (n < 20) return TEENS[n - 13] as string;
  const [size, name] = n < 100 ? [10, ''] : n < 1000 ? [100, ' hundred'] : [1000, ' thousand'];
  const [front, rest] = [Math.floor(n / size), n % size];
  const start = size === 10 ? (TENS[front - 2] as string) : numberEn(front) + name;
  if (rest === 0) return start;
  return start + (size === 10 ? '-' : size === 1000 && rest >= 100 ? ', ' : ' and ') + numberEn(rest);
}

/** Small numbers in words, larger ones in digits. */
export const wordsEn = (n: number): string => WORDS[n] ?? num(n);

/** "twice", "three times". */
export const timesEn = (n: number): string =>
  n === 1 ? 'once' : n === 2 ? 'twice' : `${wordsEn(n)} times`;

const PARTS: Record<number, string> = {
  2: 'half',
  3: 'third',
  4: 'quarter',
  5: 'fifth',
  6: 'sixth',
  7: 'seventh',
  8: 'eighth',
  9: 'ninth',
  10: 'tenth',
};

/** "half", "third", "quarter". */
export function fractionEn(parts: number): string {
  const name = PARTS[parts];
  if (!name) throw new Error(`no name for 1/${parts}`);
  return name;
}

/** "a half", "a third", "an eighth". */
export const aFractionEn = (parts: number): string =>
  `${parts === 8 ? 'an' : 'a'} ${fractionEn(parts)}`;

/** "one third", "two thirds". */
export const fractionOfEn = (filled: number, parts: number): string =>
  `${wordsEn(filled)} ${fractionEn(parts)}${filled === 1 ? '' : 's'}`;

/** "three times as many", "a third as many". */
export function timesAsMany(factor: number, fewer: boolean): string {
  if (!fewer) return `${timesEn(factor)} as many`;
  if (!PARTS[factor]) return `${num(factor)} times fewer`;
  return `${factor === 2 ? 'half' : aFractionEn(factor)} as many`;
}

/** "three times as many as", "a third as many as", but "24 times fewer than". */
export const thanOrAs = (factor: number, fewer: boolean): 'than' | 'as' => (fewer && !PARTS[factor] ? 'than' : 'as');

const SINGULAR: Record<string, string> = { are: 'is', were: 'was', go: 'goes', fly: 'flies' };

/** "5 frogs are asleep", "1 frog is asleep": the verb is the first word. */
export function doesEn(n: number, doing: string): string {
  if (n !== 1) return doing;
  const [verb = '', ...rest] = doing.split(' ');
  return [SINGULAR[verb] ?? `${verb}s`, ...rest].join(' ');
}

const ORDINALS = [
  '', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'eleventh', 'twelfth',
];

/** "fifth". */
export const ordinalEn = (n: number): string => ORDINALS[n] ?? `${num(n)}th`;
