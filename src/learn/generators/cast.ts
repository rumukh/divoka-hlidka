/** The inhabitants of Měsíční údolí and the people of the post office in world 2, and how their names bend. */

import type { DotsFigure, Rng, Task, Wish } from '../types';

export interface Person {
  name: string;
  /** bez Rezka, k Rezkovi, vidím Rezka, s Rezkem */
  gen: string;
  dat: string;
  acc: string;
  ins: string;
  female: boolean;
}

function person(forms: string, female: boolean): Person {
  const [name, gen, dat, acc, ins] = forms.split(' ') as [string, string, string, string, string];
  return { name, gen, dat, acc, ins, female };
}

export const REZEK = person('Rezek Rezka Rezkovi Rezka Rezkem', false);
export const FOUSEK = person('Fousek Fouska Fouskovi Fouska Fouskem', false);
export const VRAPEK = person('Vrápek Vrápka Vrápkovi Vrápka Vrápkem', false);
export const VLNKA = person('Vlnka Vlnky Vlnce Vlnku Vlnkou', true);
export const SISKA = person('Šiška Šišky Šišce Šišku Šiškou', true);
export const TLAPKA = person('Tlapka Tlapky Tlapce Tlapku Tlapkou', true);

export const KUNKA = person('Kuňka Kuňky Kuňce Kuňku Kuňkou', true);
export const SKOKAN = person('Skokan Skokana Skokanovi Skokana Skokanem', false);
export const JISKRA = person('Jiskra Jiskry Jiskře Jiskru Jiskrou', true);
export const BODLIK = person('Bodlík Bodlíka Bodlíkovi Bodlíka Bodlíkem', false);
export const HUKALKA = person('Hůkalka Hůkalky Hůkalce Hůkalku Hůkalkou', true);

export const KRIKLA = person('Křikla Křikly Křikle Křiklu Křiklou', true);
export const ZRZKA = person('Zrzka Zrzky Zrzce Zrzku Zrzkou', true);
export const PYTLIK = person('Pytlík Pytlíka Pytlíkovi Pytlíka Pytlíkem', false);
export const BURT = person('Buřt Buřta Buřtovi Buřta Buřtem', false);
/** The postmaster: his name looks neuter, but he is a badger with a beard. */
export const RAZITKO = person('Razítko Razítka Razítkovi Razítka Razítkem', false);

export const EMA = person('Ema Emy Emě Emu Emou', true);
export const KLARA = person('Klára Kláry Kláře Kláru Klárou', true);
export const MATEJ = person('Matěj Matěje Matějovi Matěje Matějem', false);
export const VOJTA = person('Vojta Vojty Vojtovi Vojtu Vojtou', false);

export const BATS = [REZEK, FOUSEK, VRAPEK, VLNKA, SISKA, TLAPKA] as const;
export const FROGS = [KUNKA, SKOKAN] as const;
export const CHILDREN = [EMA, KLARA, MATEJ, VOJTA] as const;
/** Who carries letters in world 2, and who gathers nuts and cones there. */
export const POST = [KRIKLA, ZRZKA, PYTLIK, BURT, RAZITKO] as const;
export const GATHERERS = [ZRZKA, KRIKLA, PYTLIK, RAZITKO] as const;

/** Does the story take place at the post office? Nobody there catches mosquitoes. */
export const atPost = (wish?: Wish): boolean => wish?.world === 2;

/** What the game looks like in world 2: round doors instead of gates in the air, and stepping stones instead of a flight. */
const ON_FOOT: readonly (readonly [RegExp, string])[] = [
  [/Na které bráně/g, 'Na kterých dveřích'],
  [/na každé bráně/g, 'na každých dveřích'],
  [/Žádná brána není rozdělená/g, 'Žádné dveře nejsou rozdělené'],
  [/Leť dál!/g, 'Skákej dál!'],
  [/Fly on!/g, 'Jump on!'],
  [/\b([Ww]hich|every|No) gate\b/g, '$1 door'],
];

/** The same task in the words of the world in which it is asked. */
export const inWorld = <T extends Task>(wish: Wish | undefined, task: T): T =>
  atPost(wish) ? (JSON.parse(ON_FOOT.reduce((text, [from, to]) => text.replace(from, to), JSON.stringify(task))) as T) : task;

/** Small things to count, in the valley and at the post office. */
export const ICONS = [['firefly', 'star', 'mosquito'], ['letter', 'star', 'nut']] as const satisfies readonly (readonly DotsFigure['icon'][])[];

/** Two different members of a group. */
export function twoOf(rng: Rng, group: readonly Person[]): [Person, Person] {
  const [a, b] = rng.shuffle(group) as [Person, Person];
  return [a, b];
}

/** Past tense of one character: `did(VLNKA, 'chytil')` is "chytila". */
export const did = (who: Person, masculine: string, stem = masculine): string =>
  who.female ? `${stem}a` : masculine;

/** Past tense of two characters: "chytili", or "chytily" when both are female. */
export const didBoth = (a: Person, b: Person, stem: string): string =>
  stem + (a.female && b.female ? 'y' : 'i');

/** "mu" or "jí". */
export const toWhom = (who: Person): string => (who.female ? 'jí' : 'mu');
export const he = (who: Person): string => (who.female ? 'she' : 'he');
export const his = (who: Person): string => (who.female ? 'her' : 'his');
export const him = (who: Person): string => (who.female ? 'her' : 'him');
