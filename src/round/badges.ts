import type { Text } from '../learn/types';
import type { RoundDef, RoundResult } from './types';

/** Five badges can be earned in every round. They need not come in the same one. */
export type PostBadgeId = 'scholar' | 'unseen' | 'letters' | 'explorer' | 'express';

const t = (cs: string, en: string): Text => ({ cs, en });

export interface PostBadge {
  id: PostBadgeId;
  name: Text;
  text: Text;
  earned(round: RoundDef, r: RoundResult): boolean;
}

/** Whoever explores a hollow is not late because of it. */
const HOLLOW_TIME = 30;

export const POST_BADGES: readonly PostBadge[] = [
  {
    id: 'scholar',
    name: t('Počtář a písmák', 'Numbers and letters'),
    text: t('Všechny úlohy správně hned napoprvé. Jedna se smí nepovést.', 'All tasks right at the first try. One may go wrong.'),
    earned: (_, r) => r.answers > 1 && r.answers - r.firstTry <= 1,
  },
  {
    id: 'unseen',
    name: t('Neviditelná pošta', 'Invisible mail'),
    text: t('Celá obchůzka bez jediné sítě, a lovci tě smí zahlédnout nejvýš jednou.', 'The whole round without a single net, and the hunters may spot you once at most.'),
    earned: (_, r) => r.caught === 0 && r.seen <= 1,
  },
  {
    id: 'letters',
    name: t('Nic se neztratilo', 'Nothing is lost'),
    text: t('Najdi všechny dopisy, i ty schované.', 'Find all letters, the hidden ones too.'),
    earned: (_, r) => r.lettersAll > 0 && r.letters >= r.lettersAll,
  },
  {
    id: 'explorer',
    name: t('Hledači známek', 'Stamp hunters'),
    text: t('Tři vzácné známky a tajná dutina v jedné obchůzce.', 'Three rare stamps and the secret hollow in one round.'),
    earned: (round, r) => r.found.length >= 3 && r.secrets.length >= (round.secrets?.length ?? 0) && r.secrets.length > 0,
  },
  {
    id: 'express',
    name: t('Expres', 'Express'),
    text: t('Doruč všechno dřív než za {n} sekund. Čas na přemýšlení se nepočítá.', 'Deliver everything in less than {n} seconds. Time for thinking does not count.'),
    earned: (round, r) => r.air - (r.secrets.length > 0 ? HOLLOW_TIME : 0) <= expressTime(round),
  },
];

/** A child needs longer than the careful runner by whom `swift` was measured. */
export const expressTime = (round: RoundDef): number => Math.round((round.swift * 1.35) / 5) * 5;

export const postBadgesOf = (round: RoundDef, result: RoundResult): PostBadgeId[] => POST_BADGES.filter((b) => b.earned(round, result)).map((b) => b.id);
