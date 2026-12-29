/** The seven cases: which question belongs to which of them, and which form of a noun answers it. */

import { inNum } from '../czech';
import { POST } from '../post-words';
import type { CaseNumber, Count, NounForms } from '../post-words';
import type { Explanation, HuntTask, PickTask, Rng, Text, Tier, TunnelTask } from '../types';
import { fits } from '../words';
import { NUMBER } from './forms';
import type { Choice } from './forms';
import { capital, chance, hunt, keyOf, say, shuffleOptions, t, verdict } from './kit';
import { paper } from './spell';

const SKILL = 'grammar.noun';
const { forms } = POST.nouns;

export const CASES: readonly CaseNumber[] = [1, 2, 3, 4, 5, 6, 7];

/** Whom or what one asks for. In the 5th case nobody is asked, somebody is called. */
export const ASKS: Record<CaseNumber, readonly [who: string, what: string]> = { 1: ['kdo', 'co'], 2: ['koho', 'čeho'], 3: ['komu', 'čemu'], 4: ['koho', 'co'], 5: ['', ''], 6: ['kom', 'čem'], 7: ['kým', 'čím'] };
/** The questions with what stands before them at school, so that the 2nd case is not mixed up with the 4th. */
const FULL: Record<CaseNumber, readonly [who: string, what: string]> = {
  1: ['kdo', 'co'],
  2: ['bez koho', 'bez čeho'],
  3: ['komu', 'k\u00a0čemu'],
  4: ['vidím koho', 'vidím co'],
  5: ['', ''],
  6: ['o\u00a0kom', 'o\u00a0čem'],
  7: ['s\u00a0kým', 's\u00a0čím'],
};
const question = (kase: CaseNumber, who: boolean): string => FULL[kase][who ? 0 : 1];
/** "bez koho, čeho", "o kom, čem" */
const both = (kase: CaseNumber): string => `${question(kase, true)}, ${ASKS[kase][1]}`;
/** "ve 3. pádě" */
export const inCase = (kase: CaseNumber): string => `${inNum(kase)}\u00a0${kase}. pádě`;

export const TABLE = say('Každý pád má svou otázku. Která se sem hodí?', 'Every case has a question of its own. Which one fits here?', paper('1. kdo, co? · 2. bez koho, čeho?', '3. komu, čemu? · 4. vidím koho, co?', '5. voláme · 6. o kom, o čem?', '7. s kým, s čím?'));

/** Why another case is wrong: its question does not fit. */
const caseAsks = (kase: CaseNumber, who: boolean): Text =>
  kase === 5 ? t('5. pád je oslovení. Volá tu někdo na někoho?', 'Case 5 is for calling somebody. Is anybody called here?') : t(`${kase}. pád se ptá „${question(kase, who)}?“. Hodí se to sem?`, `Case ${kase} asks “${question(kase, who)}?”. Does that fit here?`);

/** Cases that are easily taken for this one. */
const NEAR: Record<CaseNumber, readonly CaseNumber[]> = { 1: [4], 2: [4, 6], 3: [6, 2], 4: [1, 2], 5: [1, 3], 6: [3, 4], 7: [6, 3] };
export function otherCases(rng: Rng, kase: CaseNumber, howMany: number): CaseNumber[] {
  const near = rng.pick(NEAR[kase]);
  return [near, ...rng.shuffle(CASES.filter((each) => each !== kase && each !== near))].slice(0, howMany);
}
/** Lanterns or gates with the numbers of cases. */
export const caseChoice = (rng: Rng, kase: CaseNumber, who: boolean, howMany: number): Choice => shuffleOptions(rng, { label: `${kase}. pád` }, otherCases(rng, kase, howMany - 1).map((each) => ({ label: `${each}. pád`, why: caseAsks(each, who) })));
export { caseAsks };

// ---------------------------------------------------------------------------------------------
// The questions themselves
// ---------------------------------------------------------------------------------------------

const COUNT_THEM = say('Říkej si pády po řadě, i s otázkami, a počítej na prstech.', 'Say the cases one after another, with their questions, and count on your fingers.');
const begins = (kase: CaseNumber): Explanation => say('Takhle řada vypadá na jiném místě.', 'This is another part of the row.', kase > 3 ? paper('1. kdo, co?', '2. bez koho, čeho?', '3. komu, čemu?') : paper('5. voláme', '6. o kom, o čem?', '7. s kým, s čím?'));
const solvedCase = (kase: CaseNumber): Explanation => (kase === 5 ? say('Když na někoho voláme, je to 5. pád.', 'When we call somebody, it is case 5.') : say(`Na otázku „${both(kase)}“ odpovídá ${kase}. pád.`, `The question “${both(kase)}” belongs to case ${kase}.`));
export const caseItem = (kase: CaseNumber): string => `${kase}. pád`;

export const casePick = (tier: Tier, rng: Rng, mechanic: 'pick' | 'gates', kase: CaseNumber): PickTask => ({
  skill: SKILL,
  tier,
  mechanic,
  key: keyOf(SKILL, caseItem(kase)),
  item: caseItem(kase),
  prompt: kase === 5 ? t('Který pád použiješ, když na někoho voláš?', 'Which case do you use when you call somebody?') : t(`Který pád odpovídá na otázku ${both(kase)}?`, `Which case answers the question “${both(kase)}”?`),
  ...caseChoice(rng, kase, true, 3),
  hints: [COUNT_THEM, begins(kase)],
  solution: solvedCase(kase),
});

export function caseTunnel(tier: Tier, rng: Rng, kase: CaseNumber): TunnelTask {
  const truth = chance(rng, 0.5);
  const said = truth ? kase : (otherCases(rng, kase, 1)[0] as CaseNumber);
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, caseItem(kase)),
    item: caseItem(kase),
    prompt: kase === 5 ? t(`Když na někoho voláme, je to ${said}. pád.`, `When we call somebody, it is case ${said}.`) : t(`Na otázku ${both(kase)} odpovídá ${said}. pád.`, `The question “${both(kase)}” belongs to case ${said}.`),
    truth,
    hints: [COUNT_THEM, begins(kase)],
    solution: verdict(solvedCase(kase), truth),
  };
}

// ---------------------------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------------------------

export interface Form {
  noun: NounForms;
  number: Count;
  kase: CaseNumber;
}

const wordOf = ({ noun, number, kase }: Form): string => (number === 'one' ? noun.sg : noun.pl)[kase - 1] as string;
/** Can this form of the noun be in this case, in whichever number? */
const canBe = ({ sg, pl, also }: NounForms, word: string, kase: CaseNumber): boolean => sg[kase - 1] === word || pl[kase - 1] === word || also?.some(([form, more]) => form === word && more === kase) === true;

/** The form together with something that asks for it: "bez veverky", "ke stromu". `mark` marks the form. */
export function phraseOf(form: Form, mark = ''): string {
  const { noun, number, kase } = form;
  const before: Record<CaseNumber, string> = {
    1: number === 'one' ? 'to je ' : 'to jsou ',
    2: 'bez ',
    3: noun.who ? 'patří ' : noun.ke ? 'ke ' : 'k ',
    4: 'vidím ',
    5: '',
    6: 'o ',
    7: noun.se ? 'se ' : 's ',
  };
  return `${before[kase]}${mark}${wordOf(form)}${mark}${kase === 5 ? '!' : ''}`;
}

/** Forms of the same noun that can never answer this question. */
const wrongForms = ({ noun, number, kase }: Form): string[] => [...new Set((number === 'one' ? noun.sg : noun.pl).filter((word) => fits(word) && !canBe(noun, word, kase)))];
/** Nobody calls a letter or a street, and there have to be two other forms that are wrong. */
const ASKED: readonly Form[] = forms
  .flatMap((noun) => (['one', 'many'] as const).flatMap((number) => CASES.map((kase): Form => ({ noun, number, kase }))))
  .filter((form) => (form.kase !== 5 || (form.noun.who && form.number === 'one')) && fits(wordOf(form)) && wrongForms(form).length >= 2);
export const formNamed = (item: string): Form | undefined => ASKED.find((form) => phraseOf(form) === item);
export function drawForm(rng: Rng, number: Count): Form {
  const kase = rng.pick(number === 'one' ? CASES : CASES.filter((each) => each !== 5));
  return rng.pick(ASKED.filter((form) => form.number === number && form.kase === kase));
}

/** How another word answers. It is never asked for. */
const FOX: Record<Count, Record<CaseNumber, string>> = {
  one: { 1: 'to je *liška*', 2: 'bez *lišky*', 3: 'patří *lišce*', 4: 'vidím *lišku*', 5: '*Liško!*', 6: 'o *lišce*', 7: 's *liškou*' },
  many: { 1: 'to jsou *lišky*', 2: 'bez *lišek*', 3: 'patří *liškám*', 4: 'vidím *lišky*', 5: '*Lišky!*', 6: 'o *liškách*', 7: 's *liškami*' },
};
const fox = (kase: CaseNumber, number: Count = 'one'): string => `${capital(question(kase, true))}? ${capital(FOX[number][kase])}.`;

function solved(form: Form): Explanation {
  const { noun, kase } = form;
  const figure = paper(phraseOf(form, '*'));
  if (kase === 5) return say(`Takhle na někoho voláme: „${capital(phraseOf(form))}“ Je to 5. pád.`, `This is how we call somebody: “${capital(phraseOf(form))}” It is case 5.`, figure);
  return say(`„${capital(question(kase, noun.who))}? ${capital(phraseOf(form))}.“ Je to ${kase}. pád.`, `“${capital(question(kase, noun.who))}? ${capital(phraseOf(form))}.” It is case ${kase}.`, figure);
}

/** Three forms of one noun: which of them answers the question? */
export function formPick(tier: Tier, rng: Rng, form: Form): PickTask {
  const { noun, number, kase } = form;
  const asks = question(kase, noun.who);
  const calls = kase === 5;
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, phraseOf(form)),
    item: phraseOf(form),
    prompt: calls ? t(`Jak zavoláš na ${noun.sg[3] as string}?`, `How do you call out to “${noun.w}”?`) : t(`Které slovo odpovídá na otázku ${asks}?`, `Which word answers the question “${asks}?”?`),
    ...shuffleOptions(
      rng,
      { label: wordOf(form) },
      rng.shuffle(wrongForms(form)).slice(0, 2).map((label) => ({ label, why: calls ? t('Řekni si to nahlas, jako když voláš přes celý les.', 'Say it out loud, as if you were calling across the forest.') : t(`Řekni si „${asks}?“ a hned potom „${label}“. Jde to k sobě?`, `Say “${asks}?” and then “${label}”. Do they go together?`) })),
    ),
    hints: calls
      ? [say('Neptáš se, voláš. Slovo přitom změní konec.', 'You do not ask, you call. The word changes its end when you do.'), say('Takhle se volá na jiná zvířata.', 'This is how other animals are called.', paper('liška: *Liško!*', 'zubr: *Zubře!*'))]
      : [say('Řekni si otázku a po ní zkoušej slova jedno po druhém.', 'Say the question and try the words behind it, one after another.'), say('Takhle odpovídá jiné slovo.', 'This is how another word answers.', paper(fox(kase, number)))],
    solution: solved(form),
  };
}

/** Three gates: which question does the form answer, or, when its question is there, which case is it? */
export function formGates(tier: Tier, rng: Rng, form: Form): PickTask {
  const { noun, kase } = form;
  const base = { skill: SKILL, tier, mechanic: 'gates', key: keyOf(SKILL, phraseOf(form)), item: phraseOf(form), solution: solved(form) } as const;
  if (kase === 5 || chance(rng, 0.55)) return { ...base, ...whichCase(form), ...caseChoice(rng, kase, noun.who, 3) };
  const wrong = otherCases(rng, kase, 6).filter((each) => each !== 5).slice(0, 2);
  const label = (each: CaseNumber): string => `${ASKS[each].join(', ')}?`;
  return {
    ...base,
    prompt: t('Na kterou otázku odpovídá označené slovo?', 'Which question does the marked word answer?'),
    figure: paper(phraseOf(form, '*')),
    ...shuffleOptions(rng, { label: label(kase) }, wrong.map((each) => ({ label: label(each), why: t(`Odpověď na „${question(each, noun.who)}?“ by zněla jinak.`, `The answer to “${question(each, noun.who)}?” would sound different.`) }))),
    hints: [say('Zeptej se na označené slovo, i s malým slovem před ním.', 'Ask for the marked word, together with the little word in front of it.'), say('Takhle odpovídá jiné slovo.', 'This is how another word answers.', paper(...rng.shuffle(CASES.filter((each) => each !== kase && each !== 5)).slice(0, 3).map((each) => fox(each))))],
  };
}

/** The form with its question below: the child only has to know which case asks like that. */
const whichCase = (form: Form): Pick<PickTask, 'prompt' | 'figure' | 'hints'> => ({
  prompt: t('Ve kterém pádě je označené slovo?', 'Which case is the marked word in?'),
  figure: paper(phraseOf(form, '*'), ...(form.kase === 5 ? [] : [`${question(form.kase, form.noun.who)}?`])),
  hints: [form.kase === 5 ? say('Co dělá ten, kdo to říká? Ptá se, nebo volá?', 'What is the speaker doing? Is he asking or calling?') : say('Otázka stojí pod slovem. Který pád se takhle ptá?', 'The question stands below the word. Which case asks like that?'), TABLE],
});

export function formTunnel(tier: Tier, rng: Rng, form: Form): TunnelTask {
  const truth = chance(rng, 0.5);
  const said = truth ? form.kase : (otherCases(rng, form.kase, 1)[0] as CaseNumber);
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, phraseOf(form)),
    item: phraseOf(form),
    ...whichCase(form),
    prompt: t(`Označené slovo je ${inCase(said)}.`, `The marked word is in case ${said}.`),
    truth,
    solution: verdict(solved(form), truth),
  };
}

/** Does the form stand only once in the table of its noun? Then it can be in no other case and number. */
const single = (form: Form): boolean => [...form.noun.sg, ...form.noun.pl].filter((word) => word === wordOf(form)).length === 1 && !form.noun.also?.some(([word]) => word === wordOf(form));
/** Forms that may be caught: for a question of the singular, or for a case of the plural. */
const catchable = (tier: Tier, form: Form): boolean => (tier === 3 ? form.number === 'many' && [2, 3, 6, 7].includes(form.kase) && single(form) : form.number === 'one' && [2, 3, 4, 6, 7].includes(form.kase));

/** Tier 2 asks with the question of the case, tier 3 with its number. */
export function formHunt(tier: Tier, rng: Rng, back: readonly Form[]): HuntTask {
  const first = back.find((form) => catchable(tier, form));
  const kase = first?.kase ?? rng.pick(tier === 3 ? ([2, 3, 6, 7] as const) : ([2, 3, 4, 6, 7] as const));
  const number: Count = tier === 3 ? 'many' : 'one';
  const good = [...(first ? [first] : []), ...rng.shuffle(ASKED.filter((form) => form.kase === kase && catchable(tier, form) && form.noun !== first?.noun))].slice(0, 5);
  const bad = rng.shuffle(forms.filter((noun) => !good.some((form) => form.noun === noun))).flatMap((noun) => {
    const wrong = ASKED.filter((form) => form.noun === noun && form.kase !== 5 && form.number === number && !canBe(noun, wordOf(form), kase));
    return wrong.length > 0 ? [rng.pick(wrong)] : [];
  });
  const by = new Map([...good, ...bad].map((form) => [wordOf(form), form]));
  const asks = `${question(kase, true)}, ${question(kase, false).replace(/^(?:bez|vidím|k\u00a0) ?/, '')}`;
  const task = hunt(SKILL, tier, rng, {
    key: `${kase}|${wordOf(good[0] as Form)}`,
    prompt: tier === 3 ? t(`Chytej slova ${inCase(kase)} čísla ${NUMBER[number].of}.`, `Catch the words in case ${kase} of the plural.`) : t(`Chytej slova, která odpovídají na otázku ${asks}.`, `Catch the words that answer the question “${asks}?”.`),
    good: good.map(wordOf),
    bad: bad.map(wordOf),
    must: first ? [wordOf(first)] : [],
    hints: () => [
      tier === 3 ? say('Vzpomeň si na otázku toho pádu a řekni ji před každým slovem.', 'Remember the question of this case and say it in front of every word.') : say('Řekni otázku a po ní každé slovo. Kde to jde k sobě?', 'Say the question and every word behind it. Where do they go together?'),
      say('Takhle odpovídá jiné slovo.', 'This is how another word answers.', paper(fox(kase, number))),
    ],
    solution: (caught) => say(`Na otázku „${asks}?“ odpovídá: ${caught.join(', ')}.`, `The question “${asks}?” is answered by: ${caught.join(', ')}.`),
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: phraseOf(by.get(item.label) as Form) })) };
}
