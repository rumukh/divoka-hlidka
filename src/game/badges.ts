import type { Text } from '../learn/types';
import { type FlightResult, inLibrary, type LevelDef, type LevelId } from './types';

/** Five badges can be earned in every flight. They need not come in the same one. */
export type BadgeId = 'sums' | 'clean' | 'hunter' | 'scout' | 'swift';

const t = (cs: string, en: string): Text => ({ cs, en });

export interface Badge {
  id: BadgeId;
  name: Text;
  text: Text;
  /** Another drawing than usual. */
  sign?: string;
  earned(level: LevelDef, r: FlightResult): boolean;
}

export const BADGES: readonly Badge[] = [
  {
    id: 'sums',
    name: t('Počtář', 'Number wizard'),
    text: t('Všechny úlohy správně hned napoprvé. Jedna se smí nepovést.', 'All tasks right at the first try. One may go wrong.'),
    earned: (_, r) => r.answers > 1 && r.answers - r.firstTry <= 1,
  },
  {
    id: 'clean',
    name: t('Bez škrábnutí', 'Not a scratch'),
    text: t('Celý let bez jediného nárazu a štípnutí.', 'The whole flight without a single crash or sting.'),
    earned: (_, r) => r.crashes + r.stings === 0,
  },
  {
    id: 'hunter',
    name: t('Lovec', 'Hunter'),
    text: t('Chyť aspoň tři komáry z každých pěti.', 'Catch at least three mosquitoes out of every five.'),
    earned: (_, r) => r.bugsTotal > 0 && r.bugs / r.bugsTotal >= 0.6,
  },
  {
    id: 'scout',
    name: t('Průzkumník', 'Explorer'),
    text: t('Tři měsíční kameny a tajná chodba v jednom letu.', 'Three moonstones and the secret passage in one flight.'),
    earned: (level, r) => r.gems >= 3 && r.secrets.length >= (level.secrets?.length ?? 0) && r.secrets.length > 0,
  },
  {
    id: 'swift',
    name: t('Rychlík', 'Express'),
    text: t('Doleť do cíle dřív než za {n} sekund. Čas na přemýšlení se nepočítá.', 'Reach the end in less than {n} seconds. Time for thinking does not count.'),
    earned: (level, r) => r.air - (r.secrets.length > 0 ? SECRET_TIME : 0) <= level.swift,
  },
];

/** The same badges in the library, where words are read and letters are found. */
const IN_LIBRARY: readonly Badge[] = BADGES.map((badge) => {
  if (badge.id === 'sums') return { ...badge, name: t('Knihomol', 'Bookworm'), sign: 'book' };
  if (badge.id === 'scout') return { ...badge, text: t('Tři zlatá písmena a tajná chodba v jednom letu.', 'Three golden letters and the secret passage in one flight.') };
  return badge;
});
export const badgesFor = (level: LevelId | 'patrol'): readonly Badge[] => (inLibrary(level) ? IN_LIBRARY : BADGES);

/** Whoever explores a secret passage is not late because of it. */
const SECRET_TIME = 26;

export const badgesOf = (level: LevelDef, result: FlightResult): BadgeId[] => BADGES.filter((b) => b.earned(level, result)).map((b) => b.id);
