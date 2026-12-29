/** Digits and their places: names, tables, parts. Shared by everything that works with larger numbers. */

import { NOUNS, count, num } from '../czech';
import type { Noun } from '../czech';
import { countEn } from '../english';
import type { PlacesFigure, Rng, Text } from '../types';
import { range, t } from './kit';

/** What a digit counts, from the right. */
export const PLACES: readonly Noun[] = [NOUNS.one, NOUNS.ten, NOUNS.hundred, NOUNS.thousand, NOUNS.tenThousand, NOUNS.hundredThousand];

/** "tisíců" in "na místě tisíců". Counted, they are "5 tisíc". */
const NAMES = ['jednotek', 'desítek', 'stovek', 'tisíců', 'desetitisíců', 'statisíců'];

export const placeName = (place: number): Text => ({ cs: NAMES[place] as string, en: (PLACES[place] as Noun).en[1] });

/** Digits from the right: 437 has 7, 3 and 4. */
export const digitsOf = (n: number): number[] => [...String(n)].reverse().map(Number);
export const fromDigits = (digits: readonly number[]): number => digits.reduce((sum, digit, place) => sum + digit * 10 ** place, 0);

/** A number after a pattern: `x` is a digit that is neither zero nor there yet. "x0x" may become 307. */
export function like(rng: Rng, pattern: string): number {
  const left = rng.shuffle(range(1, 9));
  return Number([...pattern].map((each) => (each === 'x' ? left.pop() : each)).join(''));
}

/** Numbers under each other in a table of places. */
export const table = (numbers: readonly (number | string)[], mark?: number): PlacesFigure => ({ kind: 'places', rows: numbers.map(String), ...(mark === undefined ? {} : { mark }) });

/** An empty table for a number of that length. */
export const emptyTable = (length: number, mark?: number): PlacesFigure => table(['□'.repeat(length)], mark);

/** 407 is made of 400 and 7. */
export const partsOf = (n: number): number[] => digitsOf(n).map((digit, place) => digit * 10 ** place).filter((part) => part > 0).reverse();
export const expanded = (n: number): string => partsOf(n).map(num).join(' + ');

const listed = (parts: readonly string[], and: string): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${and} ${parts[parts.length - 1]}`);

/** "4 stovky, 3 desítky a 7 jednotek": what one hears or counts; places without anything are left out. */
export function named(n: number, order: readonly number[] = range(0, 5).reverse()): Text {
  const digits = digitsOf(n);
  const there = order.filter((place) => (digits[place] ?? 0) > 0);
  const say = (one: (digit: number, noun: Noun) => string): string[] => there.map((place) => one(digits[place] as number, PLACES[place] as Noun));
  return t(listed(say((digit, noun) => count(digit, noun, 'acc')), 'a'), listed(say(countEn), 'and'));
}
