/**
 * Short texts to read, and six questions about each of them: the pages of the Kniha nocí in world 1 and the
 * letters that have lost their envelopes in world 2. The texts live in content/pages.json and
 * content/letters.json and are always Czech; the questions exist in both languages.
 */

import post from '../../content/letters.json';
import data from '../../content/pages.json';
import { typo } from './czech';
import { t } from './generators/kit';
import type { Text, Tier, WorldNumber } from './types';

export interface Answer {
  text: Text;
  /** What a child who chose this may have overlooked. */
  why: Text;
}

export interface Ask {
  skill: 'read.facts' | 'read.whole';
  /** Statements are flown through, everything else is chosen from three answers. */
  mechanic: 'tunnel' | 'pick';
  /** The statement or the question. */
  text: Text;
  /** Statements only. */
  truth?: boolean;
  /** Questions about the whole only; the first one is right. */
  answers?: [Text, Answer, Answer];
  /** Questions about a word: the word in the text, and words to put in its place. The first one is right. */
  word?: { of: string; answers: string[] };
  /** The sentences that decide it, counted from 0. Empty when the page does not say it. */
  at: number[];
  why: Text;
}

export interface Page {
  id: string;
  tier: Tier;
  title: Text;
  /** Sentence by sentence. */
  text: string[];
  asks: Ask[];
}

/** As the page stands in the file. */
interface Source {
  id: string;
  tier: number;
  title: Text;
  text: string[];
  facts: { cs: string; en: string; is: boolean; at: number[]; why: Text }[];
  word: { of: string; en: string; at: number; answers: string[] };
  whole: { cs: string; en: string; at: number[]; answers: string[][]; why: Text }[];
}

function read(from: Source): Page {
  const { of, en, at, answers } = from.word;
  const facts = from.facts.map(({ cs, en: english, is, at: where, why }): Ask => ({ skill: 'read.facts', mechanic: 'tunnel', text: t(cs, english), truth: is, at: where, why: t(why.cs, why.en) }));
  const word: Ask = {
    skill: 'read.facts',
    mechanic: 'pick',
    text: t(`Které slovo se do textu nejlépe hodí místo ${of.includes(' ') ? 'slov' : 'slova'} „${of}“?`, `Which word suits the text best instead of “${of}”?`),
    word: { of, answers },
    at: [at],
    why: t(`${of.includes(' ') ? 'Slova' : 'Slovo'} „${of}“ tu ${of.includes(' ') ? 'znamenají' : 'znamená'} totéž co „${answers[0] as string}“.`, `Here “${of}” (${en}) means the same as “${answers[0] as string}”.`),
  };
  const whole = from.whole.map(({ cs, en: english, at: where, answers: all, why }): Ask => {
    const wrong = ([a, b, c, d]: string[]): Answer => ({ text: t(a as string, b as string), why: t(c as string, d as string) });
    const [right, second, third] = all as [string[], string[], string[]];
    return { skill: 'read.whole', mechanic: 'pick', text: t(cs, english), answers: [t(right[0] as string, right[1] as string), wrong(second), wrong(third)], at: where, why: t(why.cs, why.en) };
  });
  return { id: from.id, tier: from.tier as Tier, title: t(from.title.cs, from.title.en), text: from.text.map(typo), asks: [...facts, word, ...whole] };
}

/** All pages of the Kniha nocí, the easy ones first. */
export const PAGES: readonly Page[] = (data.pages as Source[]).map(read);
/** The letters of world 2, the easy ones first. */
export const POST_PAGES: readonly Page[] = (post.pages as Source[]).map(read);
export const ALL_PAGES: readonly Page[] = [...PAGES, ...POST_PAGES];

/** What is read in a world. Each keeps to its own. */
export const pagesOf = (world: WorldNumber): readonly Page[] => (world === 2 ? POST_PAGES : PAGES);

const BY_ID = new Map(ALL_PAGES.map((page) => [page.id, page]));

export const pageOf = (id: string): Page | undefined => BY_ID.get(id);
