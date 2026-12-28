import type { Mechanic, SkillId } from '../../learn/types';
import type { ChallengeSpec } from '../types';

/**
 * What the Night Library asks. The scripts of its flights take their tasks from here, so that the whole
 * run can be seen at one glance: nine tasks in each flight, every topic at least four times, the listed
 * words after P, S, V, Z only from the third flight on, and one page of the Kniha nocí in each flight.
 */

/** Parents can switch topics off. Then something else from Czech takes the place, asked in another way if need be. */
const OR: Partial<Record<Mechanic, readonly Mechanic[]>> = { pick: ['tunnel'], gates: ['pick', 'tunnel'], tunnel: ['pick'], hunt: ['pick', 'tunnel'] };

const ask = (mechanic: Mechanic, skill: SkillId, more: Partial<ChallengeSpec> = {}): ChallengeSpec => ({ mechanic, or: OR[mechanic] ?? [], skills: [skill], ...more });

type Nine = readonly [ChallengeSpec, ChallengeSpec, ChallengeSpec, ChallengeSpec, ChallengeSpec, ChallengeSpec, ChallengeSpec, ChallengeSpec, ChallengeSpec];

export const LIBRARY_TASKS: Readonly<Record<'books' | 'ink' | 'paper' | 'blot', Nine>> = {
  books: [
    ask('pick', 'spell.first'),
    ask('gates', 'words.family'),
    ask('tunnel', 'spell.letters'),
    // The page: two statements one after the other, and later what it is all about.
    ask('tunnel', 'read.facts'),
    ask('tunnel', 'read.facts'),
    ask('pick', 'words.meaning'),
    ask('pick', 'read.whole'),
    ask('gates', 'grammar.kinds'),
    ask('hunt', 'spell.first'),
  ],
  ink: [
    ask('pick', 'spell.letters'),
    ask('hunt', 'words.meaning'),
    ask('tunnel', 'spell.first'),
    ask('tunnel', 'read.facts'),
    ask('pick', 'read.facts'),
    ask('gates', 'grammar.kinds'),
    ask('pick', 'read.whole'),
    ask('pick', 'words.family'),
    ask('hunt', 'spell.first'),
  ],
  paper: [
    ask('pick', 'spell.second'),
    ask('gates', 'words.meaning'),
    ask('hunt', 'grammar.kinds'),
    ask('tunnel', 'read.facts'),
    ask('tunnel', 'read.facts'),
    ask('tunnel', 'words.family'),
    ask('pick', 'read.whole'),
    ask('pick', 'spell.letters'),
    ask('hunt', 'spell.second'),
  ],
  // The last four are the duel with Captain Kaňka.
  blot: [
    ask('hunt', 'spell.second'),
    ask('tunnel', 'read.facts'),
    ask('pick', 'read.facts'),
    ask('pick', 'words.family'),
    ask('pick', 'read.whole'),
    ask('gates', 'grammar.kinds', { boss: true }),
    ask('pick', 'spell.letters', { boss: true }),
    ask('tunnel', 'words.meaning', { boss: true }),
    ask('pick', 'spell.second', { boss: true, final: true }),
  ],
};

/**
 * The golden lantern in the secret passage of each flight. In their third tier some topics ask with four words side by
 * side, and a passage has room for three. That goes for all of them: when parents have switched a topic off, another
 * one takes its place.
 */
export const LIBRARY_SECRETS: Readonly<Record<'books' | 'ink' | 'paper' | 'blot', ChallengeSpec>> = {
  books: ask('pick', 'words.meaning', { gold: true, maxTier: 2 }),
  ink: ask('pick', 'spell.first', { gold: true, maxTier: 2 }),
  paper: ask('pick', 'grammar.kinds', { gold: true, maxTier: 2 }),
  blot: ask('pick', 'spell.first', { gold: true, maxTier: 2 }),
};
