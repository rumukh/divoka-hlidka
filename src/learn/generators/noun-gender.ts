/** The gender of a noun, with the help of ten, ta, to, and whether there is one of it or more. */

import { POST } from '../post-words';
import type { Count, NounForms, NounGender } from '../post-words';
import type { Explanation, HuntTask, PickTask, Rng, Text, Tier, TunnelTask } from '../types';
import { fits } from '../words';
import { NUMBER, inOrder, otherNumber } from './forms';
import { capital, chance, hunt, keyOf, say, shuffleOptions, t, verdict } from './kit';
import { paper } from './spell';

const SKILL = 'grammar.noun';
const { genders, trios, forms } = POST.nouns;

export const GENDERS: readonly NounGender[] = ['m', 'f', 'n'];

/** "mužský", "rodu mužského", "k rodu mužskému", and the word that points at such a noun. */
export const GENDER: Record<NounGender, { name: string; of: string; to: string; en: string; this: string }> = {
  m: { name: 'mužský', of: 'mužského', to: 'mužskému', en: 'masculine', this: 'ten' },
  f: { name: 'ženský', of: 'ženského', to: 'ženskému', en: 'feminine', this: 'ta' },
  n: { name: 'střední', of: 'středního', to: 'střednímu', en: 'neuter', this: 'to' },
};

// ---------------------------------------------------------------------------------------------
// Gender
// ---------------------------------------------------------------------------------------------

export const genderOf = (word: string): NounGender | undefined => GENDERS.find((g, i) => genders[g].includes(word) || trios.some((trio) => trio[i] === word));

/** A noun of any gender, now and then one from a family such as kůň, kobyla, hříbě. */
export function drawNoun(rng: Rng): string {
  const at = rng.int(0, 2);
  return chance(rng, 0.3) ? (rng.pick(trios)[at] as string) : rng.pick(genders[GENDERS[at] as NounGender]);
}

export const SAY_THIS = say('Zkus před slovo říct ten, ta, nebo to. Co zní správně?', 'Try to say “ten, ta, to” (the) in front of the word. Which one sounds right?');
const THIS_SHOWS = say('Ten patří k rodu mužskému, ta k ženskému, to ke střednímu.', '“Ten” goes with masculine nouns, “ta” with feminine and “to” with neuter ones.', paper('ten *dub*', 'ta *lípa*', 'to *poupě*'));

const withThis = (word: string): string => `${GENDER[genderOf(word) as NounGender].this} ${word}`;
const solved = (word: string): Explanation => {
  const { name, en } = GENDER[genderOf(word) as NounGender];
  return say(`Říkáme „${withThis(word)}“. Je to rod ${name}.`, `We say “${withThis(word)}”. It is ${en} (rod ${name}).`, paper(withThis(word).replace(/ (.+)$/, ' *$1*')));
};

/** What gender is the word? The three gates always stand in the same order. */
export const genderGates = (tier: Tier, word: string): PickTask => ({
  skill: SKILL,
  tier,
  mechanic: 'gates',
  key: keyOf(SKILL, word),
  item: word,
  prompt: t(`Jakého rodu je slovo „${word}“?`, `What gender is the word “${word}”?`),
  ...inOrder(GENDERS, genderOf(word) as NounGender, (g) => GENDER[g].name, (g) => t(`K rodu ${GENDER[g].to} patří „${GENDER[g].this}“. Zkus to říct před slovem „${word}“.`, `“${GENDER[g].this}” goes with ${GENDER[g].en} nouns. Try to say it in front of “${word}”.`)),
  hints: [SAY_THIS, THIS_SHOWS],
  solution: solved(word),
});

export function genderPick(tier: Tier, rng: Rng, word: string): PickTask {
  const g = genderOf(word) as NounGender;
  const base = { skill: SKILL, tier, mechanic: 'pick', item: word, solution: solved(word) } as const;
  if (chance(rng, 0.35)) {
    return {
      ...base,
      key: keyOf(SKILL, `this|${word}`),
      prompt: t(`Které slovo patří před „${word}“?`, `Which word goes in front of “${word}”?`),
      ...inOrder(GENDERS, g, (each) => GENDER[each].this, (each) => t(`Řekni si nahlas „${GENDER[each].this}“ a hned potom „${word}“. Jde to k sobě?`, `Say “${GENDER[each].this}” and then “${word}” out loud. Do they go together?`)),
      hints: [say('Řekni si nahlas všechny tři možnosti. Jedna zní správně.', 'Say all three of them out loud. One sounds right.'), say('Pomůže i věta: Kde je…? Dopověz ji.', 'A question helps, too: “Kde je…?” (where is). Finish it.', paper('Kde je ten *dub*?', 'Kde je ta *lípa*?', 'Kde je to *poupě*?'))],
    };
  }
  const trio = trios.find((each) => each.includes(word));
  const wrong = GENDERS.flatMap((each, i) => (each === g ? [] : [trio?.[i] ?? rng.pick(genders[each])]));
  return {
    ...base,
    key: keyOf(SKILL, `which|${word}`),
    prompt: t(`Které slovo je rodu ${GENDER[g].of}?`, `Which word is ${GENDER[g].en} (rod ${GENDER[g].name})?`),
    ...shuffleOptions(rng, { label: word, item: word }, wrong.map((label) => ({ label, item: label, why: t(`Říkáme „${withThis(label)}“.`, `We say “${withThis(label)}”.`) }))),
    hints: [SAY_THIS, THIS_SHOWS],
  };
}

export function genderTunnel(tier: Tier, rng: Rng, word: string): TunnelTask {
  const truth = chance(rng, 0.5);
  const g = genderOf(word) as NounGender;
  const said = GENDER[truth ? g : rng.pick(GENDERS.filter((each) => each !== g))];
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, word),
    item: word,
    prompt: t(`Slovo „${word}“ je rodu ${said.of}.`, `The word “${word}” is ${said.en} (rod ${said.name}).`),
    truth,
    hints: [SAY_THIS, THIS_SHOWS],
    solution: verdict(solved(word), truth),
  };
}

export function genderHunt(tier: Tier, rng: Rng, back: readonly string[]): HuntTask {
  const g = back[0] === undefined ? rng.pick(GENDERS) : (genderOf(back[0]) as NounGender);
  const mine = back.filter((word) => genderOf(word) === g).slice(0, 3);
  const good = [...mine, ...rng.shuffle(genders[g].filter((word) => !mine.includes(word))).slice(0, 5)];
  const { of, name, en, this: pointer } = GENDER[g];
  const task = hunt(SKILL, tier, rng, {
    key: `${g}|${good[0] as string}`,
    prompt: t(`Chytej slova rodu ${of}.`, `Catch the words that are ${en} (rod ${name}).`),
    good,
    bad: GENDERS.filter((each) => each !== g).flatMap((each) => rng.shuffle(genders[each]).slice(0, 3)),
    must: mine,
    hints: () => [say(`Říkej před každým slovem „${pointer}“. Kde to zní správně?`, `Say “${pointer}” in front of every word. Where does it sound right?`), THIS_SHOWS],
    solution: (caught) => say(`${capital(pointer)} patří ke slovům: ${caught.join(', ')}.`, `“${capital(pointer)}” goes with these words: ${caught.join(', ')}.`),
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: item.label })) };
}

// ---------------------------------------------------------------------------------------------
// Number
// ---------------------------------------------------------------------------------------------

/** "ten vlak", "ty vlaky": the pointing word shows whether there is one or more. */
export interface Phrase {
  label: string;
  number: Count;
  /** "jeden", "jednu": what one points at when there is only one. */
  one: string;
}

const POINTERS: Record<NounForms['g'], readonly [one: string, many: string, only: string]> = { ma: ['ten', 'ti', 'jednoho'], mi: ['ten', 'ty', 'jeden'], f: ['ta', 'ty', 'jednu'], n: ['to', 'ta', 'jedno'] };
const PHRASES: readonly Phrase[] = forms.flatMap(({ g, sg, pl }): Phrase[] => {
  const [one, many, only] = POINTERS[g];
  const both: Phrase[] = [{ label: `${one} ${sg[0] as string}`, number: 'one', one: only }, { label: `${many} ${pl[0] as string}`, number: 'many', one: only }];
  // "Ty" is a pronoun as well: "Ty ulice!" could be said to a single street.
  return both.filter(({ label }) => fits(label) && label !== `ty ${sg[4] as string}`);
});
export const phraseNamed = (item: string): Phrase | undefined => PHRASES.find(({ label }) => label === item);
const some = (rng: Rng, number: Count, howMany: number): Phrase[] => rng.shuffle(PHRASES.filter((phrase) => phrase.number === number)).slice(0, howMany);
export const drawPhrase = (rng: Rng): Phrase => some(rng, rng.pick(['one', 'many'] as const), 1)[0] as Phrase;

export const HOW_MANY = say('Je to jen jeden, nebo je jich víc?', 'Is it only one, or are there more?');
const NUMBER_HINTS = [HOW_MANY, say('Ten, ta, to ukazuje na jednoho. Ti, ty, ta na víc. Pozor, „ta“ umí obojí.', '“Ten, ta, to” point at one, “ti, ty, ta” at more. Careful, “ta” can do both.', paper('ta *lampa*, ty *lampy*', 'to *kolo*, ta *kola*'))];
const pointsAt = ({ label, number, one }: Phrase): Text =>
  number === 'one' ? t(`„${capital(label)}“ ukazuje jen na ${one}.`, `“${capital(label)}” points at only one.`) : t(`„${capital(label)}“ ukazuje na víc než ${one}.`, `“${capital(label)}” points at more than one.`);
const counted = (phrase: Phrase): Explanation => {
  const { cs, en } = pointsAt(phrase);
  return say(`${cs} Je to číslo ${NUMBER[phrase.number].name}.`, `${en} It is ${NUMBER[phrase.number].en} (číslo ${NUMBER[phrase.number].name}).`, paper(phrase.label));
};

export const numberPick = (tier: Tier, rng: Rng, phrase: Phrase): PickTask => ({
  skill: SKILL,
  tier,
  mechanic: 'pick',
  key: keyOf(SKILL, phrase.label),
  item: phrase.label,
  prompt: t(`Co je v ${NUMBER[phrase.number].in} čísle?`, `Which one is ${NUMBER[phrase.number].en} (číslo ${NUMBER[phrase.number].name})?`),
  ...shuffleOptions(rng, { label: phrase.label, item: phrase.label }, some(rng, otherNumber(phrase.number), 2).map((each) => ({ label: each.label, item: each.label, why: pointsAt(each) }))),
  hints: NUMBER_HINTS,
  solution: counted(phrase),
});

export function numberTunnel(tier: Tier, rng: Rng, phrase: Phrase): TunnelTask {
  const truth = chance(rng, 0.5);
  const said = NUMBER[truth ? phrase.number : otherNumber(phrase.number)];
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, phrase.label),
    item: phrase.label,
    prompt: t(`Slova „${phrase.label}“ jsou v ${said.in} čísle.`, `The words “${phrase.label}” are ${said.en} (číslo ${said.name}).`),
    truth,
    hints: NUMBER_HINTS,
    solution: verdict(counted(phrase), truth),
  };
}

export function numberHunt(tier: Tier, rng: Rng, back: readonly Phrase[]): HuntTask {
  const number = back[0]?.number ?? rng.pick(['one', 'many'] as const);
  const mine = back.filter((phrase) => phrase.number === number).slice(0, 3).map(({ label }) => label);
  const good = [...mine, ...some(rng, number, 8).map(({ label }) => label).filter((label) => !mine.includes(label))].slice(0, 5);
  const { in: within, name, en } = NUMBER[number];
  const task = hunt(SKILL, tier, rng, {
    key: `${number}|${good[0] as string}`,
    prompt: t(`Chytej, co je v ${within} čísle.`, `Catch what is ${en} (číslo ${name}).`),
    good,
    bad: some(rng, otherNumber(number), 6).map(({ label }) => label),
    must: mine,
    hints: () => NUMBER_HINTS,
    solution: (caught) => say(`V ${within} čísle je: ${caught.join(', ')}.`, `These are ${en}: ${caught.join(', ')}.`),
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: item.label })) };
}
