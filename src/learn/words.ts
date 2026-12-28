/**
 * The Czech words and sentences of the game (content/words.json). They are material that was chosen and
 * checked, not calculated: `tools/czech` builds the file and checks it with a dictionary.
 */

import data from '../../content/words.json';

/** What decides about a letter. The first three are i and y after b, l, m, p, s, v, z. */
export type Rule = 'listed' | 'prefix' | 'other' | 'hard' | 'soft' | 'heard' | 'start' | 'ring' | 'plain' | 'pair' | 'hook';

/** A word with a letter missing. */
export interface Gap {
  /** The word with `_` in place of the letter. */
  w: string;
  /** The letter; "ch" counts as one. */
  l: string;
  rule: Rule;
  /** The consonant before the gap. */
  after?: string;
  /** The word of the school rhyme that explains the y. */
  head?: string;
  /** For pairs and ě: what children write instead. */
  no?: string[];
  /** For pairs: a word in which the letter can be heard. */
  test?: string;
  /** Good for the start. */
  basic?: boolean;
  /** Another letter makes a word as well: asked only in a sentence. */
  twin?: boolean;
  /** Some quite different letter fits as well (místo, město): asked only with letters to choose from. */
  loose?: boolean;
  /** The sentence around it, with the same gap. */
  s?: string;
}

export interface Family {
  word: string;
  /** Relatives, with the root marked: "pra*les*". */
  kin: string[];
  /** Words that only look like it. */
  like: string[];
  /** Words that only belong to the same place. */
  far: string[];
}

export interface Triple {
  word: string;
  right: string;
  wrong: string[];
}

export interface Group {
  name: string;
  /** Not one general word, but "words about the weather". */
  loose?: boolean;
  /** Fits behind "chytej" and behind "patří mezi". */
  catch: string;
  en: string;
  members: string[];
  /** Words that only seem to belong. */
  near: string[];
  /** Words of other groups that belong here as well: a cherry is a fruit and a tree. */
  also?: string[];
}

export type Kind = 'noun' | 'adj' | 'pron' | 'num' | 'verb' | 'adv' | 'prep' | 'conj' | 'interj';

interface Words {
  /** The school rhymes, by their consonant. */
  rows: Record<string, string[]>;
  spelled: Gap[];
  sentences: Gap[];
  families: Family[];
  opposites: Triple[];
  same: Triple[];
  groups: Group[];
  /** Words with the same root, by their class. */
  roots: Partial<Record<Kind, string>>[];
  /** Those of them that are asked only beside their relatives, because alone they can be of another class. */
  together: string[];
  kinds: Record<Kind, string[]>;
  /** Sentences with one marked word, and its class there. */
  marked: { s: string; kind: Kind }[];
}

export const WORDS = data as unknown as Words;

/** The whole word. */
export const full = ({ w, l }: Gap): string => w.replace('_', l);

/** The whole sentence. */
export const whole = ({ s = '', l }: Gap): string => s.replace('_', l);

/** Three words of nine letters just fit on three lanterns side by side. */
export const LANTERN = 9;
export const fits = (word: string): boolean => word.length <= LANTERN;
