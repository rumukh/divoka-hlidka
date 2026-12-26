import type { Text } from '../learn/types';
import type { Perks } from './perks';
import type { Goal } from './progress';
import type { HeroId } from './types';

/**
 * The bats of the patrol. All of them live in the Czech Republic, and each one flies in its own way.
 * The first one belongs to the player; the others join when their quest is done.
 */
export interface Bat {
  id: HeroId;
  /** null: called like the player. */
  name: string | null;
  species: Text;
  /** Empty for the one from the legend. */
  latin: string;
  /** Something true about the species. */
  fact: Text;
  /** What it does better than the others. */
  talent: Text;
  perks: Partial<Perks>;
  /** Bars on its card, 1 to 5. */
  bars: { speed: number; turns: number; echo: number; power: number };
  /** null: there from the start. */
  goal: Goal | null;
  /** The same in words. */
  quest: Text;
}

const t = (cs: string, en: string): Text => ({ cs, en });

export const CREW: readonly Bat[] = [
  {
    id: 'usak',
    name: null,
    species: t('Netopýr ušatý', 'Brown long-eared bat'),
    latin: 'Plecotus auritus',
    fact: t('Uši má skoro stejně dlouhé jako tělo. Když spí, schová si je pod křídla.', 'Its ears are almost as long as its body. When it sleeps, it tucks them under its wings.'),
    talent: t('Slyší jako nikdo jiný: echo doletí dál a komáry omráčí na delší dobu.', 'It hears like nobody else: the echo reaches farther and stuns mosquitoes for longer.'),
    perks: { echo: 1.4, stun: 1.3 },
    bars: { speed: 3, turns: 3, echo: 5, power: 2 },
    goal: null,
    quest: t('Tvůj netopýr. Je s tebou od začátku.', 'Your own bat. It has been with you from the start.'),
  },
  {
    id: 'vlnka',
    name: 'Vlnka',
    species: t('Netopýr vodní', "Daubenton's bat"),
    latin: 'Myotis daubentonii',
    fact: t('Loví těsně nad hladinou a hmyz sbírá velkýma nohama přímo z vody.', 'It hunts just above the water and picks insects off the surface with its big feet.'),
    talent: t('Hvězdný prach k ní letí z veliké dálky.', 'Stardust comes flying to her from far away.'),
    perks: { magnet: 1.8 },
    bars: { speed: 3, turns: 4, echo: 3, power: 2 },
    goal: { what: 'chapters', goal: 1 },
    quest: t('Dokonči první kapitolu.', 'Finish the first chapter.'),
  },
  {
    id: 'vrapek',
    name: 'Vrápek',
    species: t('Vrápenec malý', 'Lesser horseshoe bat'),
    latin: 'Rhinolophus hipposideros',
    fact: t('Je velký asi jako palec a váží jen pár gramů. Křik vysílá nosem ve tvaru podkovy.', 'It is about as big as your thumb and weighs only a few grams. It calls through a nose shaped like a horseshoe.'),
    talent: t('Je malý a hbitý: proletí škvírou, kde by se jiný odřel.', 'He is small and nimble: he slips through gaps where others would get scratched.'),
    perks: { body: 0.34, agility: 1.12 },
    bars: { speed: 3, turns: 5, echo: 4, power: 1 },
    goal: { what: 'secrets', goal: 3 },
    quest: t('Najdi tři tajné chodby.', 'Find three secret passages.'),
  },
  {
    id: 'rezek',
    name: 'Rezek',
    species: t('Netopýr rezavý', 'Noctule'),
    latin: 'Nyctalus noctula',
    fact: t('Patří k nejrychlejším našim netopýrům a na zimu odlétá stovky kilometrů daleko.', 'It is one of the fastest bats we have and flies hundreds of kilometres away for the winter.'),
    talent: t('Létá rychleji a turbo mu vydrží o polovinu déle.', 'He flies faster, and his turbo lasts half as long again.'),
    perks: { speed: 1.08, turbo: 1.5 },
    bars: { speed: 5, turns: 3, echo: 2, power: 3 },
    goal: { what: 'races', goal: 1 },
    quest: t('Poraz Rezka v závodě k hradu.', 'Beat Rezek in the race to the castle.'),
  },
  {
    id: 'siska',
    name: 'Šiška',
    species: t('Netopýr parkový', "Nathusius' pipistrelle"),
    latin: 'Pipistrellus nathusii',
    fact: t('Váží asi jako dvě kostky cukru, a přesto na podzim přeletí půl Evropy.', 'It weighs about as much as two lumps of sugar, and still it crosses half of Europe in autumn.'),
    talent: t('Je pořád hladová: kombo jí vydrží déle a turbo se jí rychleji dobíjí.', 'She is always hungry: her combo lasts longer and her turbo charges faster.'),
    perks: { combo: 1.7, charge: 1.5 },
    bars: { speed: 4, turns: 4, echo: 3, power: 2 },
    goal: { what: 'bugs', goal: 1500 },
    quest: t('Chyť 1 500 komárů.', 'Catch 1,500 mosquitoes.'),
  },
  {
    id: 'fousek',
    name: 'Fousek',
    species: t('Netopýr velký', 'Greater mouse-eared bat'),
    latin: 'Myotis myotis',
    fact: t('Náš největší netopýr má rozpětí křídel až 40 centimetrů. Brouky často chytá rovnou na zemi.', 'The biggest bat we have, with a wingspan of up to 40 centimetres. It often catches beetles right on the ground.'),
    talent: t('Je silný: jeden náraz mu neublíží a výpadem prorazí i kámen.', 'He is strong: one blow does not hurt him, and his dash breaks even stone.'),
    perks: { shields: 1, crush: true, agility: 0.96 },
    bars: { speed: 3, turns: 2, echo: 3, power: 5 },
    goal: { what: 'badges', goal: 25 },
    quest: t('Získej 25 odznaků.', 'Earn 25 badges.'),
  },
  {
    id: 'tlapka',
    name: 'Tlapka',
    species: t('Netopýr hvízdavý', 'Common pipistrelle'),
    latin: 'Pipistrellus pipistrellus',
    fact: t('Vejde se do krabičky od zápalek, a přitom za jednu noc sní i tři tisíce drobných mušek a komárů.', 'It fits into a matchbox, and yet it can eat three thousand tiny flies and mosquitoes in one night.'),
    talent: t('Její výpad je delší, rychleji se obnoví a kapky posílá zpátky.', 'Her dash is longer, ready again sooner, and sends drops back.'),
    perks: { dash: 1.5, dashWait: 0.6, reflect: true },
    bars: { speed: 4, turns: 4, echo: 2, power: 4 },
    goal: { what: 'stars', goal: 90 },
    quest: t('Rozsviť 90 hvězd na hvězdné mapě.', 'Light 90 stars on the star map.'),
  },
  {
    id: 'luna',
    name: 'Luna',
    species: t('Bílá netopýrka', 'The white bat'),
    latin: '',
    fact: t('O bílé netopýrce se v údolí vypráví už sto let. Bílá zvířata se opravdu rodí, ale jen velmi vzácně.', 'People in the valley have told of the white bat for a hundred years. White animals are really born, but very rarely.'),
    talent: t('Měsíční let: turbo se jí rychle nabíjí, vydrží déle a prorazí všechno, co stojí v cestě.', 'Moon flight: her turbo charges quickly, lasts longer and bursts through everything in the way.'),
    perks: { turbo: 1.4, charge: 1.4, comet: true, magnet: 1.3 },
    bars: { speed: 5, turns: 4, echo: 4, power: 5 },
    goal: { what: 'secrets', goal: 16 },
    quest: t('Najdi všech šestnáct tajných chodeb.', 'Find all sixteen secret passages.'),
  },
];

export const batOf = (id: HeroId): Bat => CREW.find((b) => b.id === id) ?? (CREW[0] as Bat);
