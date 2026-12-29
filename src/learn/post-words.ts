/**
 * Words and sentences for what world 2 teaches in Czech (content/post-words.json): capital letters, nouns, verbs and sentences.
 * Like those of the Night Library they were chosen and checked, not calculated: see `tools/czech`.
 */

import data from '../../content/post-words.json';
import type { Tier } from './types';

/** What a word is whose first letter is missing. Names of these kinds have a capital letter… */
export type BigKind = 'person' | 'animal' | 'name' | 'town' | 'words' | 'street' | 'square' | 'bridge' | 'river' | 'water' | 'hills' | 'land' | 'part' | 'space' | 'people' | 'owner' | 'feast';
/** …and these words a small one. */
export type SmallKind = 'plain' | 'common' | 'adj' | 'kin' | 'day' | 'month' | 'time' | 'speech' | 'thing' | 'ground';
export type NameKind = BigKind | SmallKind;

/** A word that is asked alone: `_` stands for its first letter. */
export interface Name {
  w: string;
  l: string;
  kind: NameKind;
  tier: Tier;
}

/** A sentence with two gaps. */
export interface Pair {
  s: string;
  l: [string, string];
  kinds: [NameKind, NameKind];
  tier: Tier;
}

export type NounGender = 'm' | 'f' | 'n';
export type Count = 'one' | 'many';
export type CaseNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** A noun in all its cases, from the 1st to the 7th. */
export interface NounForms {
  w: string;
  /** Masculine nouns are living beings (ma) or things (mi). */
  g: 'ma' | 'mi' | 'f' | 'n';
  /** One asks "who", not "what". */
  who: boolean;
  /** "se sovou", "ke stromu": the longer preposition. */
  se?: true;
  ke?: true;
  sg: string[];
  pl: string[];
  /** Cases in which a form is right as well, though the table has another one: "v lesu". */
  also?: [form: string, kase: CaseNumber][];
}

/** A sentence with one marked noun. */
export interface MarkedNoun {
  s: string;
  kase: CaseNumber;
  number: Count;
  g: NounGender;
  who: boolean;
}

export type Time = 'past' | 'now' | 'later';
export type Person = 1 | 2 | 3;

/** A sentence with one marked verb, which may have two words. */
export type MarkedVerb = { s: string; inf?: never; person: Person; number: Count; time: Time } | { s: string; inf: true };

export type SentenceKind = 'tell' | 'ask' | 'order' | 'wish';

interface PostWords {
  capitals: { names: Name[]; pairs: Pair[] };
  nouns: {
    genders: Record<NounGender, string[]>;
    /** One noun of each gender, from the same place: kohout, slepice, kuřátko. */
    trios: [string, string, string][];
    forms: NounForms[];
    inSentences: MarkedNoun[];
  };
  verbs: {
    times: Record<Time, string>[];
    /** Six forms from "já" to "oni". */
    persons: { inf: string; forms: string[] }[];
    tenses: { s: string; time: Time }[];
    inSentences: MarkedVerb[];
    twoWords: Record<'past' | 'later', string[]>;
    infinitives: string[];
    /** Words that only end like an infinitive. */
    like: string[];
  };
  sentences: {
    kinds: { s: string; kind: SentenceKind }[];
    /** The verbs are marked; `n` is their number, and that of the clauses. */
    clauses: { s: string; n: 1 | 2 | 3 }[];
    /** `_` is the conjunction. */
    joins: { s: string; right: string; wrong: string[] }[];
    /** Every `_` is a place where a comma may be needed. */
    commas: { s: string; at: boolean[] }[];
  };
}

export const POST = data as unknown as PostWords;

export const isBig = (letter: string): boolean => letter !== letter.toLowerCase();

/** The sentence or the word with its letters. */
export const filled = (text: string, letters: readonly string[]): string => letters.reduce((left, letter) => left.replace('_', letter), text);

/** The words of a sentence that have a gap. */
export const gapped = (sentence: string): string[] => sentence.match(/\p{L}*_\p{L}*/gu) ?? [];

/** What stands between the stars. */
export const marked = (sentence: string): string => /\*(.+?)\*/.exec(sentence)?.[1] ?? '';

/** Every word with a missing first letter, and how it sounds. */
export const CAPITALS_SPOKEN: readonly (readonly [string, string])[] = [
  ...POST.capitals.names.map(({ w, l }) => [w, filled(w, [l])] as const),
  ...POST.capitals.pairs.flatMap(({ s, l }) => gapped(s).map((w, i) => [w, filled(w, [l[i] as string])] as const)),
];
