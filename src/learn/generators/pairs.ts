/**
 * Situations in which two amounts are compared: two characters who catch or own something, or two
 * places where something shines, sleeps or sits. `compare.*` asks its questions through this
 * interface, so every situation works with every question.
 */

import { NOUNS, count, many, times } from '../czech';
import type { Noun } from '../czech';
import { countEn, manyEn, thanOrAs, timesAsMany } from '../english';
import type { Rng, Text } from '../types';
import { BATS, CHILDREN, FROGS, GATHERERS, POST, did, didBoth, twoOf } from './cast';
import type { Person } from './cast';
import { capital, t } from './kit';

export type Side = 0 | 1;

/** "o 5 více", "třikrát méně". */
export interface Relation {
  text: Text;
  /** "5 more than", "three times as many as". */
  link: 'than' | 'as';
}

export const byAmount = (n: number, fewer: boolean): Relation => ({
  text: t(`o ${n} ${fewer ? 'méně' : 'více'}`, `${n} ${fewer ? 'fewer' : 'more'}`),
  link: 'than',
});

export const byTimes = (factor: number, fewer: boolean): Relation => ({
  text: t(`${times(factor)} ${fewer ? 'méně' : 'více'}`, timesAsMany(factor, fewer)),
  link: thanOrAs(factor, fewer),
});

export interface Pair {
  /** Names the situation in task keys. */
  id: string;
  /** Labels of the two rows in a diagram. */
  labels: [Text, Text];
  /** "Rezek chytil 12 komárů." Also serves as the statement for tunnels. */
  state(side: Side, n: number): Text;
  /** "Vlnka jich chytila o 5 více." */
  relative(side: Side, relation: Relation): Text;
  /** "To je o 5 více než Rezek." */
  than(side: Side, relation: Relation): Text;
  /** "Kolik komárů chytila Vlnka?" */
  ask(side: Side): Text;
  /** "Kolik komárů chytili dohromady?" */
  askBoth: Text;
  claimBoth(n: number): Text;
  /** "Rezek a Vlnka chytili dohromady 28 komárů." */
  bothHave(n: number): Text;
  /** "O kolik komárů více chytila Vlnka než Rezek?" */
  askAmount(side: Side, fewer: boolean): Text;
  claimAmount(side: Side, n: number, fewer: boolean): Text;
  /** "Kolikrát více komárů chytila Vlnka než Rezek?" */
  askTimes(side: Side, fewer: boolean): Text;
  claimTimes(side: Side, factor: number, fewer: boolean): Text;
  /** "Kdo jich má více: Vlnka, nebo Rezek?" */
  whichMore: Text;
  /** "Více jich má Vlnka." */
  moreIs(side: Side): Text;
  /** "Nejdřív zjisti, kolik komárů chytila Vlnka." */
  findFirst(side: Side): Text;
}

const other = (side: Side): Side => (side === 0 ? 1 : 0);
const more = (fewer: boolean): string => (fewer ? 'méně' : 'více');

// ---------------------------------------------------------------------------------------------
// Two characters
// ---------------------------------------------------------------------------------------------

interface Deed {
  /** Masculine past tense, or the present "má". */
  cs: string;
  /** English past or present, and the form after "did" or "does". */
  en: string;
  base: string;
  present?: boolean;
}

const CATCH: Deed = { cs: 'chytil', en: 'caught', base: 'catch' };
const GATHER: Deed = { cs: 'nasbíral', en: 'collected', base: 'collect' };
const DELIVER: Deed = { cs: 'roznesl', en: 'delivered', base: 'deliver' };
const HAVE: Deed = { cs: 'má', en: 'has', base: 'have', present: true };

function people(who: readonly [Person, Person], thing: Noun, deed: Deed): Pair {
  const [first, second] = who;
  const one = (side: Side): string => (deed.present ? deed.cs : did(who[side], deed.cs));
  const both = deed.present ? 'mají' : didBoth(first, second, deed.cs);
  const question = deed.present ? 'does' : 'did';
  const questionBoth = deed.present ? 'do' : 'did';
  const verbBoth = deed.present ? deed.base : deed.en;
  const things = many(thing);
  const thingsEn = manyEn(thing);
  return {
    id: `${first.name}-${second.name}`,
    labels: [t(first.name, first.name), t(second.name, second.name)],
    state: (side, n) =>
      t(`${who[side].name} ${one(side)} ${count(n, thing, 'acc')}.`, `${who[side].name} ${deed.en} ${countEn(n, thing)}.`),
    relative: (side, { text }) =>
      t(`${who[side].name} jich ${one(side)} ${text.cs}.`, `${who[side].name} ${deed.en} ${text.en}.`),
    than: (side, { text, link }) =>
      t(`To je ${text.cs} než ${who[side].name}.`, `That is ${text.en} ${link} ${who[side].name}.`),
    ask: (side) =>
      t(`Kolik ${things} ${one(side)} ${who[side].name}?`, `How many ${thingsEn} ${question} ${who[side].name} ${deed.base}?`),
    askBoth: t(`Kolik ${things} ${both} dohromady?`, `How many ${thingsEn} ${questionBoth} they ${deed.base} altogether?`),
    claimBoth: (n) => t(`Dohromady ${both} ${count(n, thing, 'acc')}.`, `Together they ${verbBoth} ${countEn(n, thing)}.`),
    bothHave: (n) =>
      t(
        `${first.name} a ${second.name} ${both} dohromady ${count(n, thing, 'acc')}.`,
        `${first.name} and ${second.name} ${verbBoth} ${countEn(n, thing)} altogether.`,
      ),
    askAmount: (side, fewer) =>
      t(
        `O kolik ${things} ${more(fewer)} ${one(side)} ${who[side].name} než ${who[other(side)].name}?`,
        `How many ${fewer ? 'fewer' : 'more'} ${thingsEn} ${question} ${who[side].name} ${deed.base} than ${who[other(side)].name}?`,
      ),
    claimAmount: (side, n, fewer) =>
      t(
        `${who[side].name} ${one(side)} o ${count(n, thing, 'acc')} ${more(fewer)} než ${who[other(side)].name}.`,
        `${who[side].name} ${deed.en} ${n} ${fewer ? 'fewer' : 'more'} ${thing.en[n === 1 ? 0 : 1]} than ${who[other(side)].name}.`,
      ),
    askTimes: (side, fewer) =>
      t(
        `Kolikrát ${more(fewer)} ${things} ${one(side)} ${who[side].name} než ${who[other(side)].name}?`,
        fewer
          ? `How many times fewer ${thingsEn} ${question} ${who[side].name} ${deed.base} than ${who[other(side)].name}?`
          : `How many times as many ${thingsEn} ${question} ${who[side].name} ${deed.base} as ${who[other(side)].name}?`,
      ),
    claimTimes: (side, factor, fewer) =>
      t(
        `${who[side].name} ${one(side)} ${times(factor)} ${more(fewer)} ${things} než ${who[other(side)].name}.`,
        `${who[side].name} ${deed.en} ${timesAsMany(factor, fewer)} ${thingsEn} ${thanOrAs(factor, fewer)} ${who[other(side)].name}.`,
      ),
    whichMore: t(`Kdo jich má více: ${first.name}, nebo ${second.name}?`, `Who has more: ${first.name} or ${second.name}?`),
    moreIs: (side) => t(`Více jich má ${who[side].name}.`, `${who[side].name} has more.`),
    findFirst: (side) =>
      t(
        `Nejdřív zjisti, kolik ${things} ${one(side)} ${who[side].name}.`,
        `First find out how many ${thingsEn} ${who[side].name} ${deed.en}.`,
      ),
  };
}

// ---------------------------------------------------------------------------------------------
// Two places
// ---------------------------------------------------------------------------------------------

interface Place {
  label: Text;
  /** "nad rybníkem", "over the pond". */
  at: Text;
}

const place = (label: string, at: string, labelEn: string, atEn: string): Place => ({
  label: t(label, labelEn),
  at: t(at, atEn),
});

/** @param verb a verb whose singular and plural are the same: svítí, spí, sedí, visí */
function places(where: readonly [Place, Place], thing: Noun, verb: string): Pair {
  const at = (side: Side): Text => where[side].at;
  const things = many(thing);
  const thingsEn = manyEn(thing);
  return {
    id: `${where[0].label.en}-${where[1].label.en}`,
    labels: [where[0].label, where[1].label],
    state: (side, n) =>
      t(
        `${capital(at(side).cs)} ${verb} ${count(n, thing)}.`,
        `There ${n === 1 ? 'is' : 'are'} ${countEn(n, thing)} ${at(side).en}.`,
      ),
    relative: (side, { text }) =>
      t(`${capital(at(side).cs)} jich ${verb} ${text.cs}.`, `${capital(at(side).en)} there are ${text.en}.`),
    than: (side, { text, link }) =>
      t(`To je ${text.cs} než ${at(side).cs}.`, `That is ${text.en} ${link} ${at(side).en}.`),
    ask: (side) => t(`Kolik ${things} ${verb} ${at(side).cs}?`, `How many ${thingsEn} are there ${at(side).en}?`),
    askBoth: t(`Kolik ${things} ${verb} dohromady?`, `How many ${thingsEn} are there altogether?`),
    claimBoth: (n) => t(`Dohromady ${verb} ${count(n, thing)}.`, `There are ${countEn(n, thing)} altogether.`),
    bothHave: (n) =>
      t(
        `${capital(at(0).cs)} a ${at(1).cs} ${verb} dohromady ${count(n, thing)}.`,
        `${capital(at(0).en)} and ${at(1).en} there are ${countEn(n, thing)} altogether.`,
      ),
    askAmount: (side, fewer) =>
      t(
        `O kolik ${things} ${more(fewer)} ${verb} ${at(side).cs} než ${at(other(side)).cs}?`,
        `How many ${fewer ? 'fewer' : 'more'} ${thingsEn} are there ${at(side).en} than ${at(other(side)).en}?`,
      ),
    claimAmount: (side, n, fewer) =>
      t(
        `${capital(at(side).cs)} ${verb} o ${count(n, thing, 'acc')} ${more(fewer)} než ${at(other(side)).cs}.`,
        `There ${n === 1 ? 'is' : 'are'} ${n} ${fewer ? 'fewer' : 'more'} ${thing.en[n === 1 ? 0 : 1]} ${at(side).en} than ${at(other(side)).en}.`,
      ),
    askTimes: (side, fewer) =>
      t(
        `Kolikrát ${more(fewer)} ${things} ${verb} ${at(side).cs} než ${at(other(side)).cs}?`,
        fewer
          ? `How many times fewer ${thingsEn} are there ${at(side).en} than ${at(other(side)).en}?`
          : `How many times as many ${thingsEn} are there ${at(side).en} as ${at(other(side)).en}?`,
      ),
    claimTimes: (side, factor, fewer) =>
      t(
        `${capital(at(side).cs)} ${verb} ${times(factor)} ${more(fewer)} ${things} než ${at(other(side)).cs}.`,
        `There are ${timesAsMany(factor, fewer)} ${thingsEn} ${at(side).en} ${thanOrAs(factor, fewer)} ${at(other(side)).en}.`,
      ),
    whichMore: t(`Kde jich je více: ${at(0).cs}, nebo ${at(1).cs}?`, `Where are there more: ${at(0).en} or ${at(1).en}?`),
    moreIs: (side) => t(`Více jich je ${at(side).cs}.`, `There are more ${at(side).en}.`),
    findFirst: (side) =>
      t(
        `Nejdřív zjisti, kolik ${things} ${verb} ${at(side).cs}.`,
        `First find out how many ${thingsEn} there are ${at(side).en}.`,
      ),
  };
}

const OUTSIDE = [
  place('rybník', 'nad rybníkem', 'pond', 'over the pond'),
  place('louka', 'nad loukou', 'meadow', 'over the meadow'),
  place('mlýn', 'u mlýna', 'mill', 'by the mill'),
  place('zahrada', 'v zahradě', 'garden', 'in the garden'),
] as const;
const HOUSES = [
  place('škola', 've škole', 'school', 'in the school'),
  place('hostinec', 'v hostinci', 'inn', 'in the inn'),
  place('radnice', 'na radnici', 'town hall', 'in the town hall'),
  place('mlýn', 've mlýně', 'mill', 'in the mill'),
] as const;
const ROOSTS = [
  place('dub', 'v dutém dubu', 'oak', 'in the hollow oak'),
  place('věž', 've věži', 'tower', 'in the tower'),
  place('jeskyně', 'v jeskyni', 'cave', 'in the cave'),
  place('půda', 'na půdě', 'attic', 'in the attic'),
] as const;
const STREETS = [
  place('Dlouhá', 'v Dlouhé ulici', 'Long St', 'in Long Street'),
  place('náměstí', 'na náměstí', 'square', 'in the square'),
  place('most', 'na mostě', 'bridge', 'on the bridge'),
] as const;
const BANKS = [
  place('rákosí', 'v rákosí', 'reeds', 'in the reeds'),
  place('břeh', 'na břehu', 'bank', 'on the bank'),
  place('lekníny', 'na leknínech', 'lilies', 'on the water lilies'),
] as const;

const OFFICES = [
  place('pošta', 'na poště', 'post', 'at the post office'),
  place('nádraží', 'na nádraží', 'station', 'at the station'),
  place('vlak', 've vlaku', 'train', 'on the train'),
] as const;
const TREES = [
  place('dub', 'na dubu', 'oak', 'in the oak'),
  place('buk', 'na buku', 'beech', 'in the beech'),
  place('jedle', 'na jedli', 'fir', 'in the fir tree'),
] as const;
const NESTS = [
  place('sklep', 've sklepě', 'cellar', 'in the cellar'),
  place('půda', 'na půdě', 'attic', 'in the attic'),
  place('mlýn', 've mlýně', 'mill', 'in the mill'),
] as const;

const LIT_WINDOW: Noun = { ...NOUNS.window, en: ['lit window', 'lit windows'] };

interface Situation {
  /** Largest amount that is still believable. */
  max: number;
  make: (rng: Rng) => Pair;
}

const twoPlaces = (rng: Rng, from: readonly Place[]): [Place, Place] =>
  rng.shuffle(from).slice(0, 2) as [Place, Place];

const SITUATIONS: readonly Situation[] = [
  { max: 120, make: (rng) => people(twoOf(rng, BATS), NOUNS.mosquito, CATCH) },
  { max: 120, make: (rng) => people(twoOf(rng, BATS), NOUNS.mosquito, CATCH) },
  { max: 40, make: (rng) => people(twoOf(rng, BATS), NOUNS.moth, CATCH) },
  { max: 40, make: (rng) => people(twoOf(rng, FROGS), NOUNS.fly, CATCH) },
  { max: 120, make: (rng) => people(twoOf(rng, CHILDREN), NOUNS.marble, HAVE) },
  { max: 120, make: (rng) => people(twoOf(rng, CHILDREN), NOUNS.sticker, HAVE) },
  { max: 120, make: (rng) => people(twoOf(rng, CHILDREN), NOUNS.chestnut, GATHER) },
  { max: 100, make: (rng) => places(twoPlaces(rng, OUTSIDE), NOUNS.firefly, 'svítí') },
  { max: 40, make: (rng) => places(twoPlaces(rng, HOUSES), LIT_WINDOW, 'svítí') },
  { max: 60, make: (rng) => places(twoPlaces(rng, ROOSTS), NOUNS.bat, 'spí') },
  { max: 60, make: (rng) => places(twoPlaces(rng, STREETS), NOUNS.lampion, 'visí') },
  { max: 40, make: (rng) => places(twoPlaces(rng, BANKS), NOUNS.frog, 'sedí') },
];

const AT_POST: readonly Situation[] = [
  { max: 120, make: (rng) => people(twoOf(rng, GATHERERS), NOUNS.nut, GATHER) },
  { max: 120, make: (rng) => people(twoOf(rng, POST), NOUNS.letter, DELIVER) },
  { max: 120, make: (rng) => people(twoOf(rng, CHILDREN), NOUNS.stamp, HAVE) },
  { max: 120, make: (rng) => people(twoOf(rng, CHILDREN), NOUNS.marble, HAVE) },
  { max: 120, make: (rng) => people(twoOf(rng, CHILDREN), NOUNS.cone, GATHER) },
  { max: 100, make: (rng) => places(twoPlaces(rng, OFFICES), NOUNS.parcel, 'leží') },
  { max: 60, make: (rng) => places(twoPlaces(rng, STREETS), NOUNS.light, 'svítí') },
  { max: 40, make: (rng) => people(twoOf(rng, GATHERERS), NOUNS.mushroom, GATHER) },
  { max: 40, make: (rng) => places(twoPlaces(rng, HOUSES), LIT_WINDOW, 'svítí') },
  { max: 40, make: (rng) => places(twoPlaces(rng, TREES), NOUNS.jay, 'sedí') },
  { max: 40, make: (rng) => places(twoPlaces(rng, NESTS), NOUNS.mouse, 'spí') },
];

/** A situation in which amounts up to `biggest` are believable, in the valley or at the post office. */
export const pairFor = (rng: Rng, biggest: number, post = false): Pair =>
  rng.pick((post ? AT_POST : SITUATIONS).filter(({ max }) => max >= biggest)).make(rng);
