/** What the tasks about nouns, verbs and sentences have in common. */

import type { Count } from '../post-words';
import type { Option, Rng, Text } from '../types';
import { shuffleOptions } from './kit';

export interface Choice {
  options: Option[];
  correct: number;
}

/** "číslo množné", "v množném čísle", "čísla množného" */
export const NUMBER: Record<Count, { name: string; in: string; of: string; en: string }> = {
  one: { name: 'jednotné', in: 'jednotném', of: 'jednotného', en: 'singular' },
  many: { name: 'množné', in: 'množném', of: 'množného', en: 'plural' },
};
export const otherNumber = (number: Count): Count => (number === 'one' ? 'many' : 'one');

/** A sentence without the stars around its marked word. */
export const unmarked = (sentence: string): string => sentence.replace(/\*/g, '');

/** Answers that have an order of their own, such as the three persons, always stand in it. */
export const inOrder = <T>(all: readonly T[], right: T, label: (item: T) => string, why: (item: T) => Text): Choice => ({
  options: all.map((item) => (item === right ? { label: label(item) } : { label: label(item), why: why(item) })),
  correct: all.indexOf(right),
});

const LETTERS = ['A', 'B', 'C', 'D'];

/** Long answers stand on the card, and the lanterns carry only their letters. */
export function lettered(rng: Rng, right: Text, wrong: readonly { text: Text; why: Text }[]): Choice {
  const { options, correct } = shuffleOptions(rng, { label: '', text: right }, wrong.map((each) => ({ label: '', ...each })));
  return { options: options.map((option, i) => ({ ...option, label: LETTERS[i] as string })), correct };
}

/**
 * Two wrong answers that differ from the right one in one or two of its features. When each of them differs in a
 * single one, the right answer has most in common with the others; so that must not always be the case.
 */
export function twoSlips<T extends object>(rng: Rng, right: T, slips: readonly [Partial<T>, Partial<T>]): T[] {
  const [first, second] = slips;
  const both = { ...first, ...second };
  return rng.pick([[first, second], [first, both], [second, both]]).map((slip) => ({ ...right, ...slip }));
}

/** The first of the words that wait to come back for which there is something to ask. */
export function comesBack<T>(items: readonly string[] | undefined, find: (item: string) => T | undefined): T | undefined {
  for (const item of items ?? []) {
    const found = find(item);
    if (found !== undefined) return found;
  }
  return undefined;
}
