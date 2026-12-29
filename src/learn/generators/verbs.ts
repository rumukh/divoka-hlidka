/** Verbs: when something happens, who does it and how many, and the infinitive, which says none of this. */

import { inNum } from '../czech';
import { POST, marked } from '../post-words';
import type { Count, MarkedVerb, Person, Time } from '../post-words';
import type { Explanation, Generator, HuntTask, Mechanic, PickTask, Rng, Task, Text, Tier, TunnelTask, Wish } from '../types';
import { fits } from '../words';
import { NUMBER, comesBack, inOrder, lettered, otherNumber, twoSlips, unmarked } from './forms';
import { capital, chance, hunt, keyOf, say, shuffleOptions, t, unsupported, verdict, weighted } from './kit';
import { paper } from './spell';

const SKILL = 'grammar.verb';
const { times, persons, tenses, inSentences, twoWords, infinitives, like } = POST.verbs;

// ---------------------------------------------------------------------------------------------
// When?
// ---------------------------------------------------------------------------------------------

const TIMES: readonly Time[] = ['past', 'now', 'later'];
/** "minulý", "v minulém čase", "k minulému času", and the word that goes with it. */
const TIME: Record<Time, { name: string; in: string; to: string; en: string; with: string }> = {
  past: { name: 'minulý', in: 'minulém', to: 'minulému', en: 'past', with: 'včera' },
  now: { name: 'přítomný', in: 'přítomném', to: 'přítomnému', en: 'present', with: 'právě teď' },
  later: { name: 'budoucí', in: 'budoucím', to: 'budoucímu', en: 'future', with: 'zítra' },
};
const HAPPENS: Record<Time, readonly [cs: string, en: string]> = { past: ['už se to stalo', 'it has already happened'], now: ['děje se to teď', 'it is happening now'], later: ['teprve se to stane', 'it is still going to happen'] };

const WHEN = say('Už se to stalo, děje se to teď, nebo se to teprve stane?', 'Has it happened, is it happening now, or is it still going to happen?');
const TRY_WITH = say('Zkus ke slovesu přidat včera, právě teď, nebo zítra. Co se hodí?', 'Try to add “včera” (yesterday), “právě teď” (just now) or “zítra” (tomorrow). Which one fits?', paper('včera *tancoval*', 'právě teď *tancuje*', 'zítra *bude tancovat*'));
const tryWith = (time: Time): Text => t(`K ${TIME[time].to} času se hodí slovo „${TIME[time].with}“. Zkus to říct dohromady.`, `The ${TIME[time].en} goes with “${TIME[time].with}”. Try to say both together.`);

/** A verb whose tense is asked for, alone or marked in a sentence. */
interface Timed {
  verb: string;
  time: Time;
  sentence?: string;
}
function solvedTime({ verb, time, sentence }: Timed): Explanation {
  // "Včera psal jsem" would not be said like that.
  const alone = time === 'past' && verb.includes(' ') ? `*${verb}*` : `${TIME[time].with} *${verb}*`;
  return say(`„${capital(verb)}“: ${HAPPENS[time][0]}. Je to čas ${TIME[time].name}.`, `“${capital(verb)}”: ${HAPPENS[time][1]}. It is the ${TIME[time].en} (čas ${TIME[time].name}).`, paper(sentence ?? alone));
}
/** A sentence is read aloud, and the voice names the verb. */
const aloud = (sentence: string, cs: string, en: string): Text => t(`${unmarked(sentence)} ${cs}`, en);

const timeGates = (tier: Tier, asked: Timed): PickTask => ({
  skill: SKILL,
  tier,
  mechanic: 'gates',
  key: keyOf(SKILL, asked.verb),
  item: asked.verb,
  prompt: asked.sentence ? t('Ve kterém čase je označené sloveso?', 'Which tense is the marked verb in?') : t(`Ve kterém čase je sloveso „${asked.verb}“?`, `Which tense is the verb “${asked.verb}” in?`),
  ...(asked.sentence ? { figure: paper(asked.sentence), spoken: aloud(asked.sentence, `Ve kterém čase je sloveso „${asked.verb}“?`, 'Which tense is the marked verb in?') } : {}),
  ...inOrder(TIMES, asked.time, (time) => TIME[time].name, tryWith),
  hints: [WHEN, TRY_WITH],
  solution: solvedTime(asked),
});

function timeTunnel(tier: Tier, rng: Rng, asked: Timed): TunnelTask {
  const truth = chance(rng, 0.5);
  const said = TIME[truth ? asked.time : rng.pick(TIMES.filter((time) => time !== asked.time))];
  const { verb, sentence } = asked;
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, verb),
    item: verb,
    prompt: sentence ? t(`Označené sloveso je v ${said.in} čase.`, `The marked verb is in the ${said.en} (čas ${said.name}).`) : t(`Sloveso „${verb}“ je v ${said.in} čase.`, `The verb “${verb}” is in the ${said.en} (čas ${said.name}).`),
    ...(sentence ? { figure: paper(sentence), spoken: aloud(sentence, `Sloveso „${verb}“ je v ${said.in} čase.`, `The marked verb is in the ${said.en}.`) } : {}),
    truth,
    hints: [WHEN, TRY_WITH],
    solution: verdict(solvedTime(asked), truth),
  };
}

/** Everything that is asked alone and has a tense: "letěl", "letí", "poletí", "budu psát". */
const ALONE: readonly Timed[] = [...times.flatMap((verb) => TIMES.map((time): Timed => ({ verb: verb[time], time }))), ...(['past', 'later'] as const).flatMap((time) => twoWords[time].map((verb): Timed => ({ verb, time })))];
const timeOf = (verb: string): Timed | undefined => ALONE.find((each) => each.verb === verb);

/** The same verb in three tenses, or three verbs when one of them has two words. */
function timePick(tier: Tier, rng: Rng, asked: Timed): PickTask {
  const { verb, time } = asked;
  const same = times.find((each) => each[time] === verb);
  const wrong = TIMES.filter((each) => each !== time).map((each) => same?.[each] ?? rng.pick(ALONE.filter((other) => other.time === each)).verb);
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `which|${verb}`),
    item: verb,
    prompt: t(`Které sloveso je v ${TIME[time].in} čase?`, `Which verb is in the ${TIME[time].en} (čas ${TIME[time].name})?`),
    ...shuffleOptions(rng, { label: verb, item: verb }, wrong.map((label) => ({ label, item: label, why: t(`„${capital(label)}“: ${HAPPENS[(timeOf(label) as Timed).time][0]}.`, `“${capital(label)}”: ${HAPPENS[(timeOf(label) as Timed).time][1]}.`) }))),
    hints: [say('Ptej se u každého slovesa: kdy se to děje?', 'Ask about every verb: when does it happen?'), TRY_WITH],
    solution: solvedTime(asked),
  };
}

function timeHunt(tier: Tier, rng: Rng, back: readonly Timed[]): HuntTask {
  const time = back[0]?.time ?? rng.pick(tier === 3 ? (['past', 'later'] as const) : TIMES);
  const mine = back.filter((each) => each.time === time).slice(0, 3).map(({ verb }) => verb);
  // At the last tier half of them have two words.
  const pool = (of: Time): string[] => [...rng.shuffle(tier === 3 && of !== 'now' ? twoWords[of] : []).slice(0, 3), ...rng.shuffle(times.map((verb) => verb[of]))];
  const good = [...mine, ...pool(time).filter((verb) => !mine.includes(verb))].slice(0, 5);
  const bad = TIMES.filter((each) => each !== time).flatMap((each) => pool(each).slice(0, 3));
  const { in: within, name, en, with: word } = TIME[time];
  const task = hunt(SKILL, tier, rng, {
    key: `${time}|${good[0] as string}`,
    prompt: t(`Chytej slovesa v ${within} čase.`, `Catch the verbs in the ${en} (čas ${name}).`),
    good,
    bad,
    must: mine,
    hints: () => [WHEN, say(`Říkej ke každému slovesu „${word}“. Kde se to hodí?`, `Say “${word}” together with every verb. Where does it fit?`)],
    solution: (caught) => say(`Čas ${name}: ${caught.join(', ')}.`, `These are in the ${en}: ${caught.join(', ')}.`),
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: item.label })) };
}

// ---------------------------------------------------------------------------------------------
// Who, and how many?
// ---------------------------------------------------------------------------------------------

const PERSONS: readonly Person[] = [1, 2, 3];
const PRONOUNS: Record<Count, readonly [string, string, string]> = { one: ['já', 'ty', 'on'], many: ['my', 'vy', 'oni'] };
const WHO: Record<Person, string> = { 1: 'já nebo my', 2: 'ty nebo vy', 3: 'on, ona, ono nebo oni' };
const inPerson = (person: Person): string => `${inNum(person)}\u00a0${person}. osobě`;

const ADD_PRONOUN = say('Zkus před sloveso říct já, ty, on, my, vy, oni. Co se hodí?', 'Try to say “já, ty, on, my, vy, oni” (I, you, he, we, you, they) in front of the verb. Which one fits?');
const PERSON_TABLE = say('Podle toho slova poznáš osobu i číslo.', 'That word shows the person and the number.', paper('1. osoba: já, my', '2. osoba: ty, vy', '3. osoba: on, ona, ono, oni'));
const tryPerson = (person: Person): Text => t(`${person}. osoba je ${WHO[person]}. Zkus to před slovesem.`, `Person ${person} is “${WHO[person]}”. Try it in front of the verb.`);

/** A form such as "neseme". It is called "my neseme" when it comes back. */
interface Form {
  forms: readonly string[];
  /** 0 to 5, from "já" to "oni". */
  at: number;
}
const wordOf = ({ forms, at }: Form): string => forms[at] as string;
const personOf = ({ at }: Form): Person => ((at % 3) + 1) as Person;
const countOf = ({ at }: Form): Count => (at < 3 ? 'one' : 'many');
const nameOf = (form: Form): string => `${PRONOUNS[countOf(form)][form.at % 3] as string} ${wordOf(form)}`;
/** "On letí" and "oni letí": the verb alone does not say how many there are. */
const tellsNumber = ({ forms, at }: Form): boolean => forms.filter((form) => form === forms[at]).length === 1;
const FORMS: readonly Form[] = persons.flatMap(({ forms }) => forms.map((_, at): Form => ({ forms, at })));
/** Where "on letí" and "oni letí" are the same, the first one stands for both. */
const NAMED = FORMS.filter((form) => form.at < 3 || tellsNumber(form));
function drawForm(rng: Rng): Form {
  const at = rng.int(0, 5);
  return rng.pick(NAMED.filter((form) => form.at === at));
}

const shape = (person: Person, number: Count): Text => t(`${person}. osoba, číslo ${NUMBER[number].name}`, `person ${person}, ${NUMBER[number].en}`);
function solvedForm(form: Form): Explanation {
  const { cs, en } = shape(personOf(form), countOf(form));
  if (!tellsNumber(form)) return say(`„On ${wordOf(form)}“ i „oni ${wordOf(form)}“: obojí je 3. osoba.`, `“On ${wordOf(form)}” (he) and “oni ${wordOf(form)}” (they): both are person 3.`, paper(`on *${wordOf(form)}*`, `oni *${wordOf(form)}*`));
  return say(`Říkáme „${nameOf(form)}“. Je to ${cs}.`, `We say “${nameOf(form)}”. It is ${en}.`, paper(nameOf(form).replace(/ (.+)$/, ' *$1*')));
}

const personGates = (tier: Tier, form: Form): PickTask => ({
  skill: SKILL,
  tier,
  mechanic: 'gates',
  key: keyOf(SKILL, nameOf(form)),
  item: nameOf(form),
  prompt: t(`Ve které osobě je sloveso „${wordOf(form)}“?`, `Which person is the verb “${wordOf(form)}” in?`),
  ...inOrder(PERSONS, personOf(form), (person) => `${person}. osoba`, tryPerson),
  hints: [ADD_PRONOUN, PERSON_TABLE],
  solution: solvedForm(form),
});

function personPick(tier: Tier, rng: Rng, form: Form): PickTask {
  const [person, number] = [personOf(form), countOf(form)];
  const base = { skill: SKILL, tier, mechanic: 'pick' as const, item: nameOf(form), hints: [ADD_PRONOUN, PERSON_TABLE], solution: solvedForm(form) } satisfies Partial<PickTask>;
  if (tellsNumber(form) && chance(rng, 0.45)) {
    const wrong = twoSlips(rng, { person, number }, [{ person: rng.pick(PERSONS.filter((each) => each !== person)) }, { number: otherNumber(number) }]);
    return {
      ...base,
      key: keyOf(SKILL, `all|${nameOf(form)}`),
      prompt: t(`Co platí o slovese „${wordOf(form)}“?`, `What is true of the verb “${wordOf(form)}”?`),
      ...lettered(rng, shape(person, number), wrong.map((slip) => ({ text: shape(slip.person, slip.number), why: slip.person === person ? t('Osoba je správně. Je ale jen jeden, nebo je jich víc?', 'The person is right. But is it only one, or are there more?') : tryPerson(slip.person) }))),
    };
  }
  // The other two are forms of the same verb with the same number.
  const wrong = PERSONS.filter((each) => each !== person).map((each): Form => ({ forms: form.forms, at: form.at - (form.at % 3) + each - 1 }));
  return {
    ...base,
    key: keyOf(SKILL, `which|${nameOf(form)}`),
    prompt: t(`Které sloveso je ${inPerson(person)}?`, `Which verb is in person ${person}?`),
    ...shuffleOptions(rng, { label: wordOf(form), item: nameOf(form) }, wrong.map((each) => ({ label: wordOf(each), item: nameOf(tellsNumber(each) ? each : { ...each, at: 2 }), why: t(`Říkáme „${nameOf(each)}“. Která osoba to je?`, `We say “${nameOf(each)}”. Which person is that?`) }))),
  };
}

function personTunnel(tier: Tier, rng: Rng, form: Form): TunnelTask {
  const truth = chance(rng, 0.5);
  const about = tellsNumber(form) && chance(rng, 0.4) ? 'number' : 'person';
  const person = truth ? personOf(form) : rng.pick(PERSONS.filter((each) => each !== personOf(form)));
  const number = truth ? countOf(form) : otherNumber(countOf(form));
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, nameOf(form)),
    item: nameOf(form),
    prompt: about === 'person' ? t(`Sloveso „${wordOf(form)}“ je ${inPerson(person)}.`, `The verb “${wordOf(form)}” is in person ${person}.`) : t(`Sloveso „${wordOf(form)}“ je v ${NUMBER[number].in} čísle.`, `The verb “${wordOf(form)}” is ${NUMBER[number].en} (číslo ${NUMBER[number].name}).`),
    truth,
    hints: [ADD_PRONOUN, PERSON_TABLE],
    solution: verdict(solvedForm(form), truth),
  };
}

/** Verbs of one person, or of one number. */
function personHunt(tier: Tier, rng: Rng, back: readonly Form[]): HuntTask {
  const [first] = back;
  const byNumber = first ? false : chance(rng, 0.35);
  const person = first ? personOf(first) : rng.pick(PERSONS);
  const number = rng.pick(['one', 'many'] as const);
  const fit = (form: Form): boolean => (byNumber ? countOf(form) === number : personOf(form) === person);
  const all = rng.shuffle(NAMED.filter((form) => !byNumber || tellsNumber(form)));
  const mine = back.filter(fit).slice(0, 3);
  /** One form of each verb, so that nothing can be compared. */
  const used = new Set(mine.map(({ forms }) => forms));
  const take = (wanted: boolean, howMany: number): Form[] => {
    const found: Form[] = [];
    for (const form of all) if (found.length < howMany && fit(form) === wanted && !used.has(form.forms)) {
      used.add(form.forms);
      found.push(form);
    }
    return found;
  };
  const good = [...mine, ...take(true, 5 - mine.length)];
  const bad = take(false, 6);
  const by = new Map([...good, ...bad].map((form) => [wordOf(form), form]));
  const task = hunt(SKILL, tier, rng, {
    key: `${byNumber ? number : person}|${wordOf(good[0] as Form)}`,
    prompt: byNumber ? t(`Chytej slovesa v ${NUMBER[number].in} čísle.`, `Catch the verbs that are ${NUMBER[number].en} (číslo ${NUMBER[number].name}).`) : t(`Chytej slovesa ${inPerson(person)}.`, `Catch the verbs in person ${person}.`),
    good: good.map(wordOf),
    bad: bad.map(wordOf),
    must: mine.map(wordOf),
    hints: () => [ADD_PRONOUN, byNumber ? say(`Hledej slovesa, ke kterým se hodí ${PRONOUNS[number].slice(0, 2).join(', ')} nebo ${PRONOUNS[number][2]}.`, `Look for verbs that go with “${PRONOUNS[number].join(', ')}”.`) : say(`Hledej slovesa, ke kterým se hodí ${WHO[person]}.`, `Look for verbs that go with “${WHO[person]}”.`)],
    solution: (caught) => {
      const list = caught.map((word) => nameOf(by.get(word) as Form)).join(', ');
      return say(`Patří sem: ${list}.`, `These belong here: ${list}.`);
    },
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: nameOf(by.get(item.label) as Form) })) };
}

// ---------------------------------------------------------------------------------------------
// The infinitive
// ---------------------------------------------------------------------------------------------

const NO_PERSON = say('Neurčitek neříká, kdo to dělá ani kdy. Končí na -t nebo -ct.', 'The infinitive (neurčitek) does not say who does it or when. It ends in -t or -ct.');
const WANT = say('Zkus před slovo říct „chci“. K neurčitku se hodí.', 'Try to say “chci” (I want to) in front of the word. It goes with an infinitive.', paper('chci *tancovat*'));
const solvedInfinitive = (word: string, sentence?: string): Explanation => say(`„${capital(word)}“ neříká, kdo to dělá ani kdy. Je to neurčitek.`, `“${capital(word)}” does not say who does it or when. It is the infinitive (neurčitek).`, paper(sentence ?? `chci *${word}*`));

function infinitivePick(tier: Tier, rng: Rng, word: string): PickTask {
  const forms = persons.find(({ inf }) => inf === word)?.forms ?? rng.pick(persons).forms;
  const now = rng.int(0, 5);
  const past = rng.pick(times).past;
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `inf|${word}`),
    item: word,
    prompt: t('Které slovo je neurčitek?', 'Which word is an infinitive (neurčitek)?'),
    ...shuffleOptions(rng, { label: word }, [
      { label: forms[now] as string, why: t(`„${capital(forms[now] as string)}“ říká, kdo to dělá. Neurčitek ne.`, `“${capital(forms[now] as string)}” says who does it. An infinitive does not.`) },
      { label: past, why: t(`„${capital(past)}“ říká, že se to už stalo. Neurčitek ne.`, `“${capital(past)}” says that it has happened. An infinitive does not.`) },
    ]),
    hints: [NO_PERSON, WANT],
    solution: solvedInfinitive(word),
  };
}

function infinitiveHunt(tier: Tier, rng: Rng, back: readonly string[]): HuntTask {
  const mine = back.filter((word) => infinitives.includes(word)).slice(0, 3);
  const good = [...mine, ...rng.shuffle(infinitives.filter((word) => !mine.includes(word)))].slice(0, 5);
  const finite = rng.shuffle(persons.filter(({ inf }) => !good.includes(inf))).slice(0, 3).map(({ forms }) => rng.pick(forms));
  const task = hunt(SKILL, tier, rng, {
    key: `inf|${good[0] as string}`,
    prompt: t('Chytej neurčitky.', 'Catch the infinitives (neurčitky).'),
    good,
    bad: [...rng.shuffle(like.filter(fits)).slice(0, 3), ...finite],
    must: mine,
    hints: () => [WANT, say('Pozor na slova, která jen podobně končí. Kost a let jsou podstatná jména.', 'Beware of words that only end like that. “Kost” (bone) and “let” (flight) are nouns.')],
    solution: (caught) => say(`Neurčitky: ${caught.join(', ')}.`, `The infinitives: ${caught.join(', ')}.`),
  });
  // Only the verbs can come back: a coat has no person and no tense.
  return { ...task, items: task.items.map((item) => (item.good ? { ...item, item: item.label } : item)) };
}

// ---------------------------------------------------------------------------------------------
// A marked verb in a sentence
// ---------------------------------------------------------------------------------------------

const verbIn = (verb: MarkedVerb): string => marked(verb.s).toLowerCase();
const WHOLE = say('Sloveso může mít dvě slova. Čti je dohromady: kdo to dělá a kdy?', 'A verb can have two words. Read them together: who does it, and when?');

type Shape = { person: Person; number: Count; time: Time };
const shapeAll = ({ person, number, time }: Shape): Text => t(`${person}. osoba, číslo ${NUMBER[number].name}, čas ${TIME[time].name}`, `person ${person}, ${NUMBER[number].en}, ${TIME[time].en}`);

function solvedVerb(verb: MarkedVerb): Explanation {
  if (verb.inf) return solvedInfinitive(verbIn(verb), verb.s);
  const { person, number, time } = verb;
  const who = PRONOUNS[number][person - 1] as string;
  return say(
    `Kdo? ${capital(who)}: ${person}. osoba, číslo ${NUMBER[number].name}. Kdy? ${capital(HAPPENS[time][0])}: čas ${TIME[time].name}.`,
    `Who? “${capital(who)}”: person ${person}, ${NUMBER[number].en}. When? ${capital(HAPPENS[time][1])}: ${TIME[time].en}.`,
    paper(verb.s),
  );
}

const TENSE_NAMES = { past: 'čas minulý', now: 'čas přítomný', later: 'čas budoucí', inf: 'neurčitek' } as const;
/** Is it one of the tenses or the infinitive? */
function kindGates(tier: Tier, rng: Rng, verb: MarkedVerb): PickTask {
  const kind = verb.inf ? 'inf' : verb.time;
  const wrong = rng.shuffle(([...TIMES, 'inf'] as const).filter((each) => each !== kind)).slice(0, 2);
  return {
    skill: SKILL,
    tier,
    mechanic: 'gates',
    key: keyOf(SKILL, verbIn(verb)),
    item: verbIn(verb),
    prompt: t('Jaký tvar má označené sloveso?', 'Which form does the marked verb have?'),
    spoken: aloud(verb.s, `Jaký tvar má sloveso „${verbIn(verb)}“?`, 'Which form does the marked verb have?'),
    figure: paper(verb.s),
    ...shuffleOptions(rng, { label: TENSE_NAMES[kind] }, wrong.map((each) => ({ label: TENSE_NAMES[each], why: each === 'inf' ? t('Neurčitek neříká, kdo to dělá. Tady to poznáš.', 'An infinitive does not say who does it. Here you can tell.') : verb.inf ? t('Čas mají jen slovesa, která říkají i kdo. Říká to tohle slovo?', 'Only verbs that also say who does it have a tense. Does this one?') : tryWith(each) }))),
    hints: [WHOLE, verb.inf ? WANT : TRY_WITH],
    solution: solvedVerb(verb),
  };
}

const personInSentence = (tier: Tier, verb: MarkedVerb & Shape): PickTask => ({
  skill: SKILL,
  tier,
  mechanic: 'gates',
  key: keyOf(SKILL, `person|${verbIn(verb)}`),
  item: verbIn(verb),
  prompt: t('Ve které osobě je označené sloveso?', 'Which person is the marked verb in?'),
  spoken: aloud(verb.s, `Ve které osobě je sloveso „${verbIn(verb)}“?`, 'Which person is the marked verb in?'),
  figure: paper(verb.s),
  ...inOrder(PERSONS, verb.person, (person) => `${person}. osoba`, tryPerson),
  hints: [say('Kdo to dělá? Řekni místo něj já, ty, on, my, vy, nebo oni.', 'Who does it? Say “já, ty, on, my, vy, oni” (I, you, he, we, you, they) instead.'), PERSON_TABLE],
  solution: solvedVerb(verb),
});

/** Person, number and tense at once: long answers beside the sentence. */
function shapePick(tier: Tier, rng: Rng, verb: MarkedVerb & Shape): PickTask {
  const { person, number, time } = verb;
  const slips: Partial<Shape>[] = rng.shuffle([{ person: rng.pick(PERSONS.filter((each) => each !== person)) }, { number: otherNumber(number) }, { time: rng.pick(TIMES.filter((each) => each !== time)) }]);
  const wrong = twoSlips<Shape>(rng, { person, number, time }, [slips[0] as Partial<Shape>, slips[1] as Partial<Shape>]);
  const why = (slip: Shape): Text => {
    if (slip.time !== time) return tryWith(slip.time);
    if (slip.person !== person) return tryPerson(slip.person);
    return t('Osoba i čas jsou správně. Je ale jen jeden, nebo je jich víc?', 'Person and tense are right. But is it only one, or are there more?');
  };
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `all|${verbIn(verb)}`),
    item: verbIn(verb),
    prompt: t('Co platí o označeném slovese?', 'What is true of the marked verb?'),
    spoken: aloud(verb.s, `Co platí o slovese „${verbIn(verb)}“?`, 'What is true of the marked verb?'),
    figure: paper(verb.s),
    ...lettered(rng, shapeAll({ person, number, time }), wrong.map((slip) => ({ text: shapeAll(slip), why: why(slip) }))),
    hints: [WHOLE, PERSON_TABLE],
    solution: solvedVerb(verb),
  };
}

/** What somebody claims about a marked verb, and the hint that helps to check it. */
interface Claim {
  about: keyof Shape | 'inf';
  cs: string;
  en: string;
  hint: Explanation;
}
const CLAIMS = {
  time: (time: Time): Claim => ({ about: 'time', cs: `v ${TIME[time].in} čase`, en: `in the ${TIME[time].en}`, hint: TRY_WITH }),
  person: (person: Person): Claim => ({ about: 'person', cs: inPerson(person), en: `in person ${person}`, hint: PERSON_TABLE }),
  number: (number: Count): Claim => ({ about: 'number', cs: `v ${NUMBER[number].in} čísle`, en: NUMBER[number].en, hint: PERSON_TABLE }),
  inf: (): Claim => ({ about: 'inf', cs: 'neurčitek', en: 'an infinitive (neurčitek)', hint: WANT }),
};
function claimOf(rng: Rng, verb: MarkedVerb, truth: boolean): Claim {
  // An infinitive may be taken for a tense, and the other way round.
  if (verb.inf) return truth ? CLAIMS.inf() : { ...CLAIMS.time(rng.pick(TIMES)), hint: WANT };
  const { person, number, time } = verb;
  return weighted(rng, [
    [() => CLAIMS.time(truth ? time : rng.pick(TIMES.filter((each) => each !== time))), 4],
    [() => CLAIMS.person(truth ? person : rng.pick(PERSONS.filter((each) => each !== person))), 3],
    [() => CLAIMS.number(truth ? number : otherNumber(number)), 2],
    [CLAIMS.inf, truth ? 0 : 1],
  ])();
}

function claim(tier: Tier, rng: Rng, verb: MarkedVerb): TunnelTask {
  const truth = chance(rng, 0.5);
  const { about, cs, en, hint } = claimOf(rng, verb, truth);
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, `${about}|${verbIn(verb)}`),
    item: verbIn(verb),
    prompt: t(`Označené sloveso je ${cs}.`, `The marked verb is ${en}.`),
    spoken: aloud(verb.s, `Sloveso „${verbIn(verb)}“ je ${cs}.`, `The marked verb is ${en}.`),
    figure: paper(verb.s),
    truth,
    hints: [WHOLE, hint],
    solution: verdict(solvedVerb(verb), truth),
  };
}

// ---------------------------------------------------------------------------------------------
// What to ask
// ---------------------------------------------------------------------------------------------

type Asked = { timed: Timed } | { form: Form } | { infinitive: string } | { verb: MarkedVerb };

const IN_TENSES: readonly Timed[] = tenses.map(({ s, time }) => ({ verb: marked(s).toLowerCase(), time, sentence: s }));
/** What stands behind a name in the list of those that come back. */
function find(item: string): Asked | undefined {
  const timed = timeOf(item) ?? IN_TENSES.find(({ verb }) => verb === item);
  if (timed) return { timed };
  const form = NAMED.find((each) => nameOf(each) === item);
  if (form) return { form };
  if (infinitives.includes(item)) return { infinitive: item };
  const verb = inSentences.find((each) => verbIn(each) === item);
  return verb && { verb };
}

function draw(tier: Tier, mechanic: Mechanic, rng: Rng): Asked {
  if (tier === 1) {
    const time = rng.pick(TIMES);
    return { timed: mechanic !== 'pick' && chance(rng, 0.5) ? rng.pick(IN_TENSES.filter((each) => each.time === time)) : { verb: rng.pick(times)[time], time } };
  }
  if (tier === 2) return { form: drawForm(rng) };
  const infinitive = chance(rng, 0.25);
  if (mechanic === 'pick' && infinitive) return { infinitive: rng.pick(infinitives) };
  return { verb: rng.pick(inSentences.filter(({ inf }) => (inf === true) === infinitive)) };
}

function ask(tier: Tier, mechanic: 'pick' | 'gates' | 'tunnel', rng: Rng, asked: Asked): Task {
  const [tunnel, gates] = [mechanic === 'tunnel', mechanic === 'gates'];
  if ('timed' in asked) return tunnel ? timeTunnel(tier, rng, asked.timed) : gates ? timeGates(tier, asked.timed) : timePick(tier, rng, asked.timed);
  if ('form' in asked) return tunnel ? personTunnel(tier, rng, asked.form) : gates ? personGates(tier, asked.form) : personPick(tier, rng, asked.form);
  if ('infinitive' in asked) return infinitivePick(tier, rng, asked.infinitive);
  const { verb } = asked;
  if (tunnel) return claim(tier, rng, verb);
  if (verb.inf) return gates ? kindGates(tier, rng, verb) : infinitivePick(tier, rng, verbIn(verb));
  return gates ? (chance(rng, 0.6) ? kindGates(tier, rng, verb) : personInSentence(tier, verb)) : shapePick(tier, rng, verb);
}

function swarm(tier: Tier, rng: Rng, items: readonly string[]): Task {
  const back = items.flatMap((item) => find(item) ?? []);
  const timed = back.flatMap((each) => ('timed' in each && !each.timed.sentence ? [each.timed] : []));
  const forms = back.flatMap((each) => ('form' in each ? [each.form] : []));
  const words = back.flatMap((each) => ('infinitive' in each ? [each.infinitive] : []));
  if (timed.length > 0) return timeHunt(tier, rng, timed);
  if (forms.length > 0) return personHunt(tier, rng, forms);
  if (words.length > 0) return infinitiveHunt(tier, rng, words);
  if (tier === 1) return timeHunt(tier, rng, []);
  if (tier === 2) return personHunt(tier, rng, []);
  return chance(rng, 0.5) ? infinitiveHunt(tier, rng, []) : timeHunt(tier, rng, []);
}

export const verbs: Generator = (tier, mechanic, rng, wish?: Wish) => {
  if (mechanic === 'hunt') return swarm(tier, rng, wish?.items ?? []);
  if (mechanic !== 'pick' && mechanic !== 'gates' && mechanic !== 'tunnel') return unsupported(SKILL, mechanic);
  const back = comesBack(wish?.items, (item) => {
    const found = find(item);
    // An infinitive alone is asked only beside other words.
    return found && 'infinitive' in found && mechanic !== 'pick' ? undefined : found;
  });
  return ask(tier, mechanic, rng, back ?? draw(tier, mechanic, rng));
};
