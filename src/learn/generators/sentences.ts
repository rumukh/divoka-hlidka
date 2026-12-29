/** Sentences: what they want, of how many clauses they are made, and which words and commas join them. */

import { POST } from '../post-words';
import type { SentenceKind } from '../post-words';
import type { Explanation, Generator, Mechanic, Option, PickTask, Rng, Task, Text, Tier, TunnelTask } from '../types';
import { lettered, unmarked } from './forms';
import { chance, keyOf, say, shuffleOptions, t, unsupported, verdict } from './kit';
import { paper } from './spell';

const SKILL = 'grammar.sentence';
const { kinds, clauses, joins, commas } = POST.sentences;
/** Longer sentences do not fit on the card as answers. */
const SHORT = 40;

const base = { skill: SKILL } as const;
/** The voice reads the sentence before the question. */
const aloud = (sentence: string, cs: string, en: string): Text => t(`${sentence} ${cs}`, en);

// ---------------------------------------------------------------------------------------------
// What does the sentence want?
// ---------------------------------------------------------------------------------------------

type Kind = (typeof kinds)[number];
const KINDS: readonly SentenceKind[] = ['tell', 'ask', 'order', 'wish'];
const KIND: Record<SentenceKind, { name: string; en: string; does: readonly [string, string]; not: readonly [string, string] }> = {
  tell: { name: 'oznamovací', en: 'statement', does: ['Něco nám oznamuje.', 'It tells us something.'], not: ['Věta oznamovací jen něco sděluje. Dělá to i tahle?', 'A statement only tells something. Is that what this one does?'] },
  ask: { name: 'tázací', en: 'question', does: ['Na něco se ptá.', 'It asks something.'], not: ['Věta tázací čeká na odpověď. Čeká na ni i tahle?', 'A question waits for an answer. Does this one?'] },
  order: { name: 'rozkazovací', en: 'command', does: ['Říká někomu, co má nebo nesmí dělat.', 'It tells somebody what to do or what not to do.'], not: ['Věta rozkazovací chce, aby někdo něco udělal. Chce to i tahle?', 'A command wants somebody to do something. Is that what this one wants?'] },
  wish: { name: 'přací', en: 'wish', does: ['Někdo si něco přeje.', 'Somebody is wishing for something.'], not: ['Věta přací začíná slovem kéž nebo ať. Je to tak i tady?', 'A wish begins with “kéž” or “ať”. Is it so here, too?'] },
};
const WHAT_FOR = say('Co ta věta dělá? Něco oznamuje, ptá se, rozkazuje, nebo si něco přeje?', 'What does the sentence do? Does it tell, ask, order or wish?');
const FOUR = say('Podívej se i na konec věty. Rozkaz může končit vykřičníkem, ale i tečkou.', 'Look at the end of the sentence as well. A command can end with an exclamation mark, but also with a full stop.', paper('oznamuje: Padá sníh.', 'ptá se: Padá sníh?', 'rozkazuje: Otevři deštník.', 'přeje si: Kéž by nepršelo!'));

const isKind = ({ s, kind }: Kind): Explanation => say(`${KIND[kind].does[0]} Je to věta ${KIND[kind].name}.`, `${KIND[kind].does[1]} It is a ${KIND[kind].en} (věta ${KIND[kind].name}).`, paper(s));
const drawKind = (rng: Rng, kind: SentenceKind): Kind => rng.pick(kinds.filter((each) => each.kind === kind));

function kindGates(tier: Tier, rng: Rng, asked: Kind): PickTask {
  const wrong = rng.shuffle(KINDS.filter((kind) => kind !== asked.kind)).slice(0, 2);
  return {
    ...base,
    tier,
    mechanic: 'gates',
    key: keyOf(SKILL, asked.s),
    prompt: t('Jaká je to věta?', 'What kind of sentence is this?'),
    spoken: aloud(asked.s, 'Jaká je to věta?', 'What kind of sentence is this?'),
    figure: paper(asked.s),
    ...shuffleOptions(rng, { label: KIND[asked.kind].name }, wrong.map((kind) => ({ label: KIND[kind].name, why: t(...KIND[kind].not) }))),
    hints: [WHAT_FOR, FOUR],
    solution: isKind(asked),
  };
}

function kindPick(tier: Tier, rng: Rng, asked: Kind): PickTask {
  const wrong = rng.shuffle(KINDS.filter((kind) => kind !== asked.kind)).slice(0, 2).map((kind) => drawKind(rng, kind));
  return {
    ...base,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `which|${asked.s}`),
    prompt: t(`Která věta je ${KIND[asked.kind].name}?`, `Which sentence is a ${KIND[asked.kind].en} (věta ${KIND[asked.kind].name})?`),
    ...lettered(rng, t(asked.s, asked.s), wrong.map(({ s, kind }) => ({ text: t(s, s), why: t(`${KIND[kind].does[0]} Je to věta ${KIND[kind].name}.`, `${KIND[kind].does[1]} It is a ${KIND[kind].en}.`) }))),
    hints: [say('Přečti si nahlas všechny tři. Co která z nich dělá?', 'Read all three of them out loud. What does each of them do?'), FOUR],
    solution: isKind(asked),
  };
}

function kindTunnel(tier: Tier, rng: Rng, asked: Kind): TunnelTask {
  const truth = chance(rng, 0.5);
  const said = KIND[truth ? asked.kind : rng.pick(KINDS.filter((kind) => kind !== asked.kind))];
  return {
    ...base,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, asked.s),
    prompt: t(`Tohle je věta ${said.name}.`, `This is a ${said.en} (věta ${said.name}).`),
    spoken: aloud(asked.s, `To je věta ${said.name}.`, `This is a ${said.en}.`),
    figure: paper(asked.s),
    truth,
    hints: [WHAT_FOR, FOUR],
    solution: verdict(isKind(asked), truth),
  };
}

// ---------------------------------------------------------------------------------------------
// How many clauses?
// ---------------------------------------------------------------------------------------------

type Clauses = (typeof clauses)[number];
const COUNTS = [1, 2, 3] as const;
const AMOUNT: Record<1 | 2 | 3, readonly [label: string, verbs: string, en: string]> = { 1: ['1 věta', 'Takové sloveso je jen jedno', 'There is only one'], 2: ['2 věty', 'Taková slovesa jsou dvě', 'There are two'], 3: ['3 věty', 'Taková slovesa jsou tři', 'There are three'] };
const COUNT_VERBS = say('Najdi všechna slovesa, která říkají, co kdo dělá. Kolik jich je?', 'Find all verbs that say what somebody does. How many are there?');
const ONE_EACH = say('Kolik takových sloves, tolik vět. „Umí plavat“ nebo „bude pršet“ se počítá jen jednou.', 'There are as many clauses as verbs. “Umí plavat” or “bude pršet” counts only once.', paper('Myš *umí plavat*.', 'Venku *taje* a z okapu *kape*.'));

function isMadeOf({ s, n }: Clauses): Explanation {
  const verbs = [...s.matchAll(/\*(.+?)\*/g)].map(([, verb]) => (verb as string).toLowerCase()).join(', ');
  const what = n === 1 ? ['věta jednoduchá', 'a simple sentence (věta jednoduchá)'] : ['souvětí', 'a compound sentence (souvětí)'];
  return say(`${AMOUNT[n][1]}: ${verbs}. Je to ${what[0] as string}.`, `${AMOUNT[n][2]}: ${verbs}. It is ${what[1] as string}.`, paper(s));
}
const drawClauses = (rng: Rng, fits: (each: Clauses) => boolean): Clauses => rng.pick(clauses.filter(fits));

function countGates(tier: Tier, rng: Rng): PickTask {
  const n = rng.pick(COUNTS);
  const asked = drawClauses(rng, (each) => each.n === n);
  return {
    ...base,
    tier,
    mechanic: 'gates',
    key: keyOf(SKILL, unmarked(asked.s)),
    prompt: t('Z kolika vět se to skládá?', 'How many clauses is this made of?'),
    spoken: aloud(unmarked(asked.s), 'Z kolika vět se to skládá?', 'How many clauses is this made of?'),
    figure: paper(unmarked(asked.s)),
    options: COUNTS.map((each): Option => (each === n ? { label: AMOUNT[each][0] } : { label: AMOUNT[each][0], why: each > n ? t('Tolik sloves tam není. Pozor, čárka nebo a může spojovat i jen slova.', 'There are not so many verbs. Careful, a comma or “a” can also join mere words.') : t('Některé sloveso ti uteklo. Projdi větu ještě jednou, slovo po slově.', 'One of the verbs got away. Go through it once more, word by word.') })),
    correct: n - 1,
    hints: [COUNT_VERBS, ONE_EACH],
    solution: isMadeOf(asked),
  };
}

function compoundPick(tier: Tier, rng: Rng): PickTask {
  const compound = chance(rng, 0.5);
  const short = (each: Clauses): boolean => unmarked(each.s).length <= SHORT;
  const right = drawClauses(rng, (each) => short(each) && each.n > 1 === compound);
  const wrong = rng.shuffle(clauses.filter((each) => short(each) && each.n > 1 !== compound)).slice(0, 2);
  const text = ({ s }: Clauses): Text => t(unmarked(s), unmarked(s));
  return {
    ...base,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `which|${unmarked(right.s)}`),
    prompt: compound ? t('Která z vět je souvětí?', 'Which one is a compound sentence (souvětí)?') : t('Která věta je jednoduchá?', 'Which one is a simple sentence (věta jednoduchá)?'),
    ...lettered(rng, text(right), wrong.map((each) => ({ text: text(each), why: compound ? t('Je tam jen jedno sloveso, které říká, co kdo dělá.', 'There is only one verb that says what somebody does.') : t('Je tam víc sloves, která říkají, co kdo dělá.', 'There is more than one verb that says what somebody does.') }))),
    hints: [COUNT_VERBS, ONE_EACH],
    solution: isMadeOf(right),
  };
}

function compoundTunnel(tier: Tier, rng: Rng): TunnelTask {
  const compound = chance(rng, 0.5);
  const asked = drawClauses(rng, (each) => each.n > 1 === compound);
  const truth = chance(rng, 0.5);
  const said = truth === compound;
  return {
    ...base,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, unmarked(asked.s)),
    prompt: said ? t('Tohle je souvětí.', 'This is a compound sentence (souvětí).') : t('Tohle je věta jednoduchá.', 'This is a simple sentence (věta jednoduchá).'),
    spoken: aloud(unmarked(asked.s), said ? 'To je souvětí.' : 'To je věta jednoduchá.', said ? 'This is a compound sentence.' : 'This is a simple sentence.'),
    figure: paper(unmarked(asked.s)),
    truth,
    hints: [COUNT_VERBS, ONE_EACH],
    solution: verdict(isMadeOf(asked), truth),
  };
}

// ---------------------------------------------------------------------------------------------
// Conjunctions
// ---------------------------------------------------------------------------------------------

type Join = (typeof joins)[number];
/** What a conjunction is good for. */
const JOINS: Record<string, readonly [cs: string, en: string]> = {
  že: ['uvádí, co někdo ví, říká nebo slyší', 'introduces what somebody knows, says or hears'],
  protože: ['uvádí důvod', 'gives the reason'],
  aby: ['říká, k čemu to má být', 'says what it is meant for'],
  ale: ['ukazuje, že je něco jinak, než čekáš', 'shows that something is not as expected'],
  když: ['říká, kdy se to děje', 'says when it happens'],
  a: ['jen přidává něco dalšího a čárku nepotřebuje', 'only adds something and needs no comma'],
  nebo: ['dává na výběr', 'gives a choice'],
};
const about = (word: string): Text => t(`Spojka „${word}“ ${(JOINS[word] as readonly [string, string])[0]}.`, `The conjunction “${word}” ${(JOINS[word] as readonly [string, string])[1]}.`);
const isJoin = ({ s, right }: Join): Explanation => ({ text: about(right), figure: paper(s.replace('_', `*${right}*`)) });
const TRY_EACH = say('Zkoušej slova jedno po druhém a čti celou větu nahlas. Kdy dává smysl?', 'Try the words one after another and read the whole sentence out loud. When does it make sense?');
const MEANING = say('Co má druhá část říct: důvod, čas, k čemu to je, nebo něco nečekaného?', 'What is the second part meant to say: a reason, a time, a purpose or something unexpected?', paper('Zmokl, *protože* pršelo.', 'Zmokl, *když* pršelo.', 'Měl deštník, *ale* zmokl.'));
const LOOK_AT_COMMA = say('Před mezerou není čárka. Která spojka ji nepotřebuje?', 'There is no comma before the gap. Which conjunction needs none?', paper('Kapr plave *a* rak leze.', 'Kapr plave, *ale* rak leze.'));
const gapAloud = ({ s }: Join, cs: string, en: string): Text => aloud(s.replace(/,? _/, '…'), cs, en);
const hintsFor = ({ right }: Join): Explanation[] => [TRY_EACH, right === 'a' ? LOOK_AT_COMMA : MEANING];

const drawJoin = (rng: Rng): Join => {
  const right = rng.pick([...new Set(joins.map((each) => each.right))]);
  return rng.pick(joins.filter((each) => each.right === right));
};

function joinPick(tier: Tier, rng: Rng, mechanic: 'pick' | 'gates'): PickTask {
  const asked = drawJoin(rng);
  const comma = asked.right !== 'a';
  return {
    ...base,
    tier,
    mechanic,
    key: keyOf(SKILL, asked.s),
    prompt: t('Která spojka chybí?', 'Which conjunction is missing?'),
    spoken: gapAloud(asked, 'Která spojka chybí?', 'Which conjunction is missing?'),
    figure: paper(asked.s),
    ...shuffleOptions(rng, { label: asked.right }, asked.wrong.map((label) => ({ label, why: comma ? about(label) : t(`Před slovem „${label}“ píšeme čárku. Je tam nějaká?`, `There is always a comma before “${label}”. Do you see one?`) }))),
    hints: hintsFor(asked),
    solution: isJoin(asked),
  };
}

function joinTunnel(tier: Tier, rng: Rng): TunnelTask {
  const asked = drawJoin(rng);
  const truth = chance(rng, 0.5);
  const said = truth ? asked.right : rng.pick(asked.wrong);
  return {
    ...base,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, asked.s),
    prompt: t(`Do mezery patří spojka „${said}“.`, `The conjunction “${said}” belongs in the gap.`),
    spoken: gapAloud(asked, `Do mezery patří spojka „${said}“.`, `The conjunction “${said}” belongs in the gap.`),
    figure: paper(asked.s),
    truth,
    hints: hintsFor(asked),
    solution: verdict(isJoin(asked), truth),
  };
}

// ---------------------------------------------------------------------------------------------
// Commas
// ---------------------------------------------------------------------------------------------

type Commas = (typeof commas)[number];
const BEFORE_THESE = say('Kde začíná další věta? Před ale, že, protože, aby, když a až píšeme čárku.', 'Where does another clause begin? We write a comma before ale, že, protože, aby, když and až.');
const NOT_BEFORE = say('Prosté a, i, ani čárku nepotřebuje: jen přidává.', 'A plain a, i or ani needs no comma: it only adds something.', paper('kos *a* datel', 'Kos zpívá, *protože* svítá.'));
/** The words behind the gaps. */
const behind = ({ s }: Commas): string[] => [...s.matchAll(/_ (\p{L}+)/gu)].map(([, word]) => word as string);
function isComma(asked: Commas): Explanation {
  const { s, at } = asked;
  const figure = paper(at.reduce((text, needed) => text.replace('_', needed ? '*,*' : ''), s));
  const list = (words: string[], and: string): string => words.map((word) => `„${word}“`).join(` ${and} `);
  const listEn = (words: string[], and: string): string => words.map((word) => `“${word}”`).join(` ${and} `);
  // "Když prší, žáby zpívají": the clause that begins with "když" stands first, and the comma comes behind it.
  const first = s.startsWith('Když ') ? 1 : 0;
  const yes = behind(asked).filter((_, i) => at[i] && i >= first);
  const no = behind(asked).filter((_, i) => !at[i]);
  const cs = [first ? 'Věta se slovem „když“ skončila, a tak je za ní čárka.' : '', yes.length > 0 ? `Před ${list(yes, 'a')} začíná další věta: tam je čárka.` : '', no.length > 0 ? `Prosté ${list(no, 'ani')} čárku nemá.` : ''];
  const en = [first ? 'The clause with “když” is over, so there is a comma behind it.' : '', yes.length > 0 ? `Another clause begins before ${listEn(yes, 'and')}: there is a comma.` : '', no.length > 0 ? `A plain ${listEn(no, 'or')} has none.` : ''];
  return say(cs.filter(Boolean).join(' '), en.filter(Boolean).join(' '), figure);
}
/** Without the gaps and without a pause: where the comma is, has to be found out. */
const commaAloud = ({ s }: Commas, cs: string, en: string): Text => aloud(s.replace(/_/g, ''), cs, en);

const PLACES = ['do první', 'do druhé', 'do obou', 'nikam'] as const;
type Place = (typeof PLACES)[number];
const placeOf = ({ at }: Commas): Place => (at[0] ? (at[1] ? 'do obou' : 'do první') : at[1] ? 'do druhé' : 'nikam');

function commaPick(tier: Tier, rng: Rng): PickTask {
  const place = rng.pick(PLACES);
  const asked = rng.pick(commas.filter((each) => each.at.length === 2 && placeOf(each) === place));
  const why = (wrong: Place): Text => {
    const [first, second] = [wrong === 'do první' || wrong === 'do obou', wrong === 'do druhé' || wrong === 'do obou'];
    const at = first !== asked.at[0] ? 0 : second !== asked.at[1] ? 1 : 0;
    const word = behind(asked)[at] as string;
    return t(`Podívej se na slovo „${word}“ za ${at === 0 ? 'první' : 'druhou'} mezerou. Začíná tam další věta, nebo jen přidává?`, `Look at “${word}” behind the ${at === 0 ? 'first' : 'second'} gap. Does another clause begin there, or does it only add something?`);
  };
  return {
    ...base,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, asked.s),
    prompt: t('Do které mezery patří čárka?', 'Where does a comma belong: in the first gap (do první), in the second (do druhé), in both (do obou) or nowhere (nikam)?'),
    spoken: commaAloud(asked, 'Do které mezery patří čárka?', 'Where does a comma belong?'),
    figure: paper(asked.s),
    ...shuffleOptions(rng, { label: place }, rng.shuffle(PLACES.filter((each) => each !== place)).slice(0, 2).map((each) => ({ label: each, why: why(each) }))),
    hints: [BEFORE_THESE, NOT_BEFORE],
    solution: isComma(asked),
  };
}

function commaTunnel(tier: Tier, rng: Rng): TunnelTask {
  const needed = chance(rng, 0.5);
  const asked = rng.pick(commas.filter(({ at }) => at.length === 1 && at[0] === needed));
  return {
    ...base,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, asked.s),
    prompt: t('Do mezery patří čárka.', 'The gap needs a comma.'),
    spoken: commaAloud(asked, 'Do mezery patří čárka.', 'The gap needs a comma.'),
    figure: paper(asked.s),
    truth: needed,
    hints: [BEFORE_THESE, NOT_BEFORE],
    solution: verdict(isComma(asked), needed),
  };
}

export const sentences: Generator = (tier, mechanic: Mechanic, rng): Task => {
  if (mechanic !== 'pick' && mechanic !== 'gates' && mechanic !== 'tunnel') return unsupported(SKILL, mechanic);
  if (tier === 1) return { pick: kindPick, gates: kindGates, tunnel: kindTunnel }[mechanic](tier, rng, drawKind(rng, rng.pick(KINDS)));
  if (tier === 2) return { pick: compoundPick, gates: countGates, tunnel: compoundTunnel }[mechanic](tier, rng);
  if (mechanic === 'gates') return joinPick(tier, rng, 'gates');
  const comma = chance(rng, 0.5);
  if (mechanic === 'tunnel') return comma ? commaTunnel(tier, rng) : joinTunnel(tier, rng);
  return comma ? commaPick(tier, rng) : joinPick(tier, rng, 'pick');
};
