import { from, plural, typo } from '../learn/czech';
import type { Text } from '../learn/types';
import { lang, number } from './strings';

/** Longer texts from the lists of the game, and words that go with numbers. */

/** A sentence as it should be set: in Czech no line ends with a lonely "v" or "a". */
export const prose = (text: Text): string => (lang() === 'cs' ? typo(text.cs) : text.en);

/** "2 ze 3", "4 z 5". */
export const outOf = (n: number, all: number): string => `${number(n)}\u00a0${lang() === 'cs' ? from(all) : 'of'} ${number(all)}`;

type Counted = readonly [cs: readonly [one: string, few: string, many: string], en: readonly [one: string, many: string]];

/** Things that are counted, as they are after "máš" or "chybí". */
const THINGS = {
  stone: [['měsíční kámen', 'měsíční kameny', 'měsíčních kamenů'], ['moonstone', 'moonstones']],
  solved: [['vyřešenou úlohu', 'vyřešené úlohy', 'vyřešených úloh'], ['solved task', 'solved tasks']],
} as const satisfies Record<string, Counted>;

/** "1 měsíční kámen", "5 měsíčních kamenů". */
export function many(n: number, thing: keyof typeof THINGS): string {
  const [cs, en] = THINGS[thing];
  return `${number(n)}\u00a0${lang() === 'cs' ? cs[plural(n)] : en[n === 1 ? 0 : 1]}`;
}
