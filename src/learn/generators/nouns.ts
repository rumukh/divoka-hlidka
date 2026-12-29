/** Nouns: gender and number, the seven cases, and all three at once in a sentence. */

import { POST, marked } from '../post-words';
import type { CaseNumber, Count, MarkedNoun, NounGender } from '../post-words';
import type { Explanation, Generator, Mechanic, PickTask, Rng, Task, Text, Tier, TunnelTask, Wish } from '../types';
import { NUMBER, comesBack, inOrder, lettered, otherNumber, twoSlips, unmarked } from './forms';
import { capital, chance, keyOf, optionCount, say, t, unsupported, verdict, weighted } from './kit';
import { ASKS, CASES, TABLE, caseAsks, caseChoice, caseItem, casePick, caseTunnel, drawForm, formGates, formHunt, formNamed, formPick, formTunnel, inCase, otherCases } from './noun-cases';
import type { Form } from './noun-cases';
import { GENDER, GENDERS, HOW_MANY, SAY_THIS, drawNoun, drawPhrase, genderGates, genderHunt, genderOf, genderPick, genderTunnel, numberHunt, numberPick, numberTunnel, phraseNamed } from './noun-gender';
import type { Phrase } from './noun-gender';
import { paper } from './spell';

const SKILL = 'grammar.noun';
const { inSentences } = POST.nouns;

// ---------------------------------------------------------------------------------------------
// A marked noun in a sentence
// ---------------------------------------------------------------------------------------------

const PREPOSITIONS = new Set('z do od bez kolem vedle proti přes na o v po s nad před mezi pod k u'.split(' '));
/** "ze" and "z" are the same preposition. */
const short = (word: string): string => (/^[zvks]e$/.test(word) ? word.charAt(0) : word);

/** The preposition in front of the marked word, if there is one. */
function before({ s }: MarkedNoun): string {
  const last = /(\p{L}+) \*/u.exec(s)?.[1]?.toLowerCase() ?? '';
  return PREPOSITIONS.has(short(last)) ? last : '';
}
/** "z listí", "zajícovi": how the noun is called when it comes back. */
const nameOf = (noun: MarkedNoun): string => `${before(noun)} ${marked(noun.s).toLowerCase()}`.trim();
/** The question as this sentence asks it: "na čem?", "ke komu?" */
function asks(noun: MarkedNoun): string {
  const preposition = short(before(noun));
  return `${preposition === 'k' && noun.who ? 'ke' : preposition} ${ASKS[noun.kase][noun.who ? 0 : 1]}?`.trim();
}

interface Shape {
  kase: CaseNumber;
  number: Count;
  g: NounGender;
}
const shape = ({ kase, number, g }: Shape): Text => t(`${kase}. pád, číslo ${NUMBER[number].name}, rod ${GENDER[g].name}`, `case ${kase}, ${NUMBER[number].en}, ${GENDER[g].en}`);

function solved(noun: MarkedNoun): Explanation {
  const { cs, en } = shape(noun);
  if (noun.kase === 5) return say(`Tady na někoho voláme: „${capital(nameOf(noun))}!“ Je to ${cs}.`, `Here somebody is called: “${capital(nameOf(noun))}!” It is ${en}.`, paper(noun.s));
  return say(`Ptáme se „${asks(noun)}“ a odpověď je „${nameOf(noun)}“. Je to ${cs}.`, `We ask “${asks(noun)}”, and the answer is “${nameOf(noun)}”. It is ${en}.`, paper(noun.s));
}

const ASK_FOR_IT = say('Zeptej se celou větou na označené slovo, i s předložkou před ním.', 'Ask for the marked word with the whole sentence, and with the preposition in front of it.');
const BASIC_FORM = say('Řekni si to slovo v 1. pádě jednotného čísla: kdo, co to je?', 'Say the word in case 1 of the singular: who or what is it?');
/** The voice cannot show which word is marked, so it names it. */
const aloud = (noun: MarkedNoun, cs: string, en: string): Text => t(`${unmarked(noun.s)} ${cs}`, en);

/** Case, number and gender at once: long answers beside the sentence. */
function shapePick(tier: Tier, rng: Rng, noun: MarkedNoun): PickTask {
  const right: Shape = { kase: noun.kase, number: noun.number, g: noun.g };
  const wrong = twoSlips<Shape>(rng, right, [{ kase: otherCases(rng, noun.kase, 1)[0] as CaseNumber }, chance(rng, 0.6) ? { number: otherNumber(noun.number) } : { g: rng.pick(GENDERS.filter((g) => g !== noun.g)) }]);
  const why = (slip: Shape): Text => {
    if (slip.kase !== right.kase) return caseAsks(slip.kase, noun.who);
    if (slip.number !== right.number) return t('Pád je správně. Je tam ale jen jeden, nebo je jich víc?', 'The case is right. But is it only one, or are there more?');
    return t('Pád i číslo jsou správně. Dej před to slovo v 1. pádě ten, ta, nebo to.', 'Case and number are right. Put “ten, ta, to” in front of the word in case 1.');
  };
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `all|${nameOf(noun)}`),
    item: nameOf(noun),
    prompt: t('Co platí o označeném slově?', 'What is true of the marked word?'),
    spoken: aloud(noun, `Co platí o slově „${marked(noun.s)}“?`, 'What is true of the marked word?'),
    figure: paper(noun.s),
    ...lettered(rng, shape(right), wrong.map((slip) => ({ text: shape(slip), why: why(slip) }))),
    hints: [ASK_FOR_IT, TABLE],
    solution: solved(noun),
  };
}

const whichCase = (tier: Tier, rng: Rng, mechanic: 'pick' | 'gates', noun: MarkedNoun): PickTask => ({
  skill: SKILL,
  tier,
  mechanic,
  key: keyOf(SKILL, nameOf(noun)),
  item: nameOf(noun),
  prompt: t('Ve kterém pádě je označené slovo?', 'Which case is the marked word in?'),
  spoken: aloud(noun, `Ve kterém pádě je slovo „${marked(noun.s)}“?`, 'Which case is the marked word in?'),
  figure: paper(noun.s),
  ...caseChoice(rng, noun.kase, noun.who, mechanic === 'pick' ? optionCount(tier, rng) : 3),
  hints: [ASK_FOR_IT, TABLE],
  solution: solved(noun),
});

const whichGender = (tier: Tier, noun: MarkedNoun): PickTask => ({
  skill: SKILL,
  tier,
  mechanic: 'gates',
  key: keyOf(SKILL, `gender|${nameOf(noun)}`),
  item: nameOf(noun),
  prompt: t('Jakého rodu je označené slovo?', 'What gender is the marked word?'),
  spoken: aloud(noun, `Jakého rodu je slovo „${marked(noun.s)}“?`, 'What gender is the marked word?'),
  figure: paper(noun.s),
  ...inOrder(GENDERS, noun.g, (g) => GENDER[g].name, (g) => t(`K rodu ${GENDER[g].to} patří „${GENDER[g].this}“. Zkus to s tím slovem v 1. pádě jednotného čísla.`, `“${GENDER[g].this}” goes with ${GENDER[g].en} nouns. Try it with the word in case 1 of the singular.`)),
  hints: [BASIC_FORM, SAY_THIS],
  solution: solved(noun),
});

function claim(tier: Tier, rng: Rng, noun: MarkedNoun): TunnelTask {
  const truth = chance(rng, 0.5);
  const about = weighted(rng, [['kase', 5], ['number', 2], ['g', 2]] as const);
  const said: Shape = truth ? noun : { kase: otherCases(rng, noun.kase, 1)[0] as CaseNumber, number: otherNumber(noun.number), g: rng.pick(GENDERS.filter((g) => g !== noun.g)) };
  const { cs, en, hints } = {
    kase: { cs: inCase(said.kase), en: `in case ${said.kase}`, hints: [ASK_FOR_IT, TABLE] },
    number: { cs: `v ${NUMBER[said.number].in} čísle`, en: NUMBER[said.number].en, hints: [HOW_MANY] },
    g: { cs: `rodu ${GENDER[said.g].of}`, en: GENDER[said.g].en, hints: [BASIC_FORM, SAY_THIS] },
  }[about];
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, `${about}|${nameOf(noun)}`),
    item: nameOf(noun),
    prompt: t(`Označené slovo je ${cs}.`, `The marked word is ${en}.`),
    spoken: aloud(noun, `Slovo „${marked(noun.s)}“ je ${cs}.`, `The marked word is ${en}.`),
    figure: paper(noun.s),
    truth,
    hints,
    solution: verdict(solved(noun), truth),
  };
}

// ---------------------------------------------------------------------------------------------
// What to ask
// ---------------------------------------------------------------------------------------------

type Asked = { word: string } | { phrase: Phrase } | { form: Form } | { kase: CaseNumber } | { noun: MarkedNoun };

/** What stands behind a name in the list of those that come back. */
function find(item: string): Asked | undefined {
  if (genderOf(item)) return { word: item };
  const phrase = phraseNamed(item);
  if (phrase) return { phrase };
  const form = formNamed(item);
  if (form) return { form };
  const kase = CASES.find((each) => caseItem(each) === item);
  if (kase) return { kase };
  const noun = inSentences.find((each) => nameOf(each) === item);
  return noun && { noun };
}

function draw(tier: Tier, mechanic: Mechanic, rng: Rng): Asked {
  if (tier === 1) return mechanic === 'gates' || chance(rng, 0.6) ? { word: drawNoun(rng) } : { phrase: drawPhrase(rng) };
  if (tier === 2) return chance(rng, 0.8) ? { form: drawForm(rng, 'one') } : { kase: rng.pick(CASES) };
  if (chance(rng, 0.2)) return { form: drawForm(rng, 'many') };
  const kase = rng.pick(CASES);
  return { noun: rng.pick(inSentences.filter((each) => each.kase === kase)) };
}

function ask(tier: Tier, mechanic: 'pick' | 'gates' | 'tunnel', rng: Rng, asked: Asked): Task {
  const tunnel = mechanic === 'tunnel';
  if ('word' in asked) return tunnel ? genderTunnel(tier, rng, asked.word) : mechanic === 'gates' ? genderGates(tier, asked.word) : genderPick(tier, rng, asked.word);
  if ('phrase' in asked) return tunnel ? numberTunnel(tier, rng, asked.phrase) : numberPick(tier, rng, asked.phrase);
  if ('form' in asked) return tunnel ? formTunnel(tier, rng, asked.form) : mechanic === 'gates' ? formGates(tier, rng, asked.form) : formPick(tier, rng, asked.form);
  if ('kase' in asked) return tunnel ? caseTunnel(tier, rng, asked.kase) : casePick(tier, rng, mechanic, asked.kase);
  if (tunnel) return claim(tier, rng, asked.noun);
  if (mechanic === 'gates') return chance(rng, 0.65) ? whichCase(tier, rng, 'gates', asked.noun) : whichGender(tier, asked.noun);
  return chance(rng, 0.55) ? shapePick(tier, rng, asked.noun) : whichCase(tier, rng, 'pick', asked.noun);
}

function swarm(tier: Tier, rng: Rng, items: readonly string[]): Task {
  const back = items.flatMap((item) => find(item) ?? []);
  const words = back.flatMap((each) => ('word' in each ? [each.word] : []));
  const phrases = back.flatMap((each) => ('phrase' in each ? [each.phrase] : []));
  if (words.length > 0) return genderHunt(tier, rng, words);
  if (phrases.length > 0) return numberHunt(tier, rng, phrases);
  if (tier > 1) return formHunt(tier, rng, back.flatMap((each) => ('form' in each ? [each.form] : [])));
  return chance(rng, 0.6) ? genderHunt(tier, rng, []) : numberHunt(tier, rng, []);
}

export const nouns: Generator = (tier, mechanic, rng, wish?: Wish) => {
  if (mechanic === 'hunt') return swarm(tier, rng, wish?.items ?? []);
  if (mechanic !== 'pick' && mechanic !== 'gates' && mechanic !== 'tunnel') return unsupported(SKILL, mechanic);
  const back = comesBack(wish?.items, (item) => {
    const found = find(item);
    // "One or more?" has only two answers, too few for gates.
    return found && 'phrase' in found && mechanic === 'gates' ? undefined : found;
  });
  return ask(tier, mechanic, rng, back ?? draw(tier, mechanic, rng));
};
