/** Kinds of words: naming one, finding one, and telling words with the same root apart. */

import type { Explanation, Generator, Mechanic, Rng, Task, Text, Tier, Wish } from '../types';
import { WORDS, fits } from '../words';
import type { Kind } from '../words';
import { capital, chance, hunt, keyOf, say, shuffleOptions, t, unsupported, verdict } from './kit';
import { paper } from './spell';

const SKILL = 'grammar.kinds';

interface KindInfo {
  name: Text;
  /** "Chytej podstatná jména." */
  many: Text;
  /** The question that finds it. */
  test: Text;
  /** Said when a word was taken for one by mistake. */
  not: Text;
  /** What it does, in one sentence. */
  does: Text;
}

const info = (name: [string, string], many: [string, string], test: [string, string], does: [string, string], not: [string, string]): KindInfo => ({ name: t(...name), many: t(...many), test: t(...test), does: t(...does), not: t(...not) });

const KINDS: Record<Kind, KindInfo> = {
  noun: info(['podstatné jméno', 'noun'], ['podstatná jména', 'nouns'], ['Můžeš před to slovo dát ten, ta, nebo to?', 'Can you put “ten, ta, to” (the) in front of it?'], ['Pojmenovává osobu, zvíře, věc nebo třeba vlastnost.', 'It names a person, an animal, a thing or, say, a quality.'], ['Před podstatné jméno můžeš dát ten, ta, nebo to. Tady to nejde.', 'You can put “ten, ta, to” in front of a noun. That does not work here.']),
  adj: info(['přídavné jméno', 'adjective'], ['přídavná jména', 'adjectives'], ['Odpovídá na otázku jaký, jaká, jaké?', 'Does it answer the question “jaký?” (what is it like)?'], ['Říká, jaký někdo nebo něco je.', 'It says what somebody or something is like.'], ['Na přídavné jméno se ptáme jaký, jaká, jaké. Tady to nejde.', 'An adjective answers “jaký?” (what is it like). That does not work here.']),
  pron: info(['zájmeno', 'pronoun'], ['zájmena', 'pronouns'], ['Zastupuje jméno, nebo na něj ukazuje?', 'Does it stand for a name or point at it?'], ['Zastupuje jméno, nebo na něj ukazuje.', 'It stands for a name or points at it.'], ['Zájmeno zastupuje jméno, nebo na něj ukazuje. Tohle slovo ne.', 'A pronoun stands for a name or points at it. This word does not.']),
  num: info(['číslovka', 'numeral'], ['číslovky', 'numerals'], ['Odpovídá na otázku kolik, kolikátý, nebo kolikrát?', 'Does it answer “kolik?” (how many) or “kolikátý?” (which in order)?'], ['Říká, kolik něčeho je nebo kolikátý někdo je.', 'It says how many there are or which one in order.'], ['Na číslovku se ptáme kolik nebo kolikátý. Tady to nejde.', 'A numeral answers “kolik?” (how many) or “kolikátý?” (which in order). That does not work here.']),
  verb: info(['sloveso', 'verb'], ['slovesa', 'verbs'], ['Říká, co kdo dělá nebo co se děje?', 'Does it say what somebody does or what happens?'], ['Říká, co kdo dělá nebo co se děje.', 'It says what somebody does or what happens.'], ['Sloveso říká, co kdo dělá nebo co se děje. Tohle slovo ne.', 'A verb says what somebody does or what happens. This word does not.']),
  adv: info(['příslovce', 'adverb'], ['příslovce', 'adverbs'], ['Odpovídá na otázku jak, kde, nebo kdy?', 'Does it answer “jak? kde? kdy?” (how, where, when)?'], ['Říká, jak, kde nebo kdy se něco děje.', 'It says how, where or when something happens.'], ['Na příslovce se ptáme jak, kde nebo kdy. Tady to nejde.', 'An adverb answers “jak? kde? kdy?” (how, where, when). That does not work here.']),
  prep: info(['předložka', 'preposition'], ['předložky', 'prepositions'], ['Stojí před jménem a patří k němu?', 'Does it stand in front of a name and belong to it?'], ['Stojí před jménem a patří k němu.', 'It stands in front of a name and belongs to it.'], ['Předložka stojí před jménem a patří k němu. Tohle slovo ne.', 'A preposition stands in front of a name and belongs to it. This word does not.']),
  conj: info(['spojka', 'conjunction'], ['spojky', 'conjunctions'], ['Spojuje slova nebo věty?', 'Does it join words or sentences?'], ['Spojuje slova nebo věty.', 'It joins words or sentences.'], ['Spojka spojuje slova nebo věty. Tohle slovo ne.', 'A conjunction joins words or sentences. This word does not.']),
  interj: info(['citoslovce', 'interjection'], ['citoslovce', 'interjections'], ['Je to zvuk, výkřik, nebo pocit?', 'Is it a sound, a shout or a feeling?'], ['Je to zvuk, výkřik nebo pocit.', 'It is a sound, a shout or a feeling.'], ['Citoslovce je zvuk, výkřik nebo pocit. Tohle slovo ne.', 'An interjection is a sound, a shout or a feeling. This word is not.']),
};

const KNOWN: Record<Tier, readonly Kind[]> = {
  1: ['noun', 'adj', 'verb'],
  2: ['noun', 'adj', 'verb', 'adv', 'prep', 'num', 'pron'],
  3: ['noun', 'adj', 'verb', 'adv', 'prep', 'num', 'pron', 'conj', 'interj'],
};
/** What is new at a tier comes more often. */
const kindFor = (rng: Rng, tier: Tier): Kind => {
  const old = tier === 1 ? [] : KNOWN[(tier - 1) as Tier];
  const fresh = KNOWN[tier].filter((kind) => !old.includes(kind));
  return rng.pick(tier === 1 || chance(rng, tier === 2 ? 0.65 : 0.45) ? fresh : old);
};

const wordOf = (kind: Kind): string[] => WORDS.kinds[kind].filter(fits);
/** The class that a word has among its relatives. */
const kindIn = (root: Partial<Record<Kind, string>>, word: string): Kind | undefined => (Object.entries(root) as [Kind, string][]).find(([, each]) => each === word)?.[0];
const rootOf = (word: string): Partial<Record<Kind, string>> | undefined => WORDS.roots.find((root) => kindIn(root, word));
/** The class of a word that can be asked alone. */
function kindOf(word: string): Kind | undefined {
  const listed = (Object.keys(WORDS.kinds) as Kind[]).find((kind) => WORDS.kinds[kind].includes(word));
  const root = listed || WORDS.together.includes(word) ? undefined : rootOf(word);
  return listed ?? (root && kindIn(root, word));
}

/** Words that can be of another class as well: "Na, tady máš!", "Ale, ale!", "Tři mrkev!", "na mezi". There they are never a wrong answer. */
const ALSO: Readonly<Record<string, Kind>> = { na: 'interj', ale: 'interj', tři: 'verb', mezi: 'noun' };
/** Words of the class `from` that are certainly not of the class `kind`. */
const notOf = (kind: Kind, from: Kind): string[] => wordOf(from).filter((word) => ALSO[word] !== kind);

/** Nouns and verbs are never mixed up with prepositions; the wrong names should be worth a thought. */
const NEAR: Record<Kind, readonly Kind[]> = {
  noun: ['adj', 'verb', 'adv'],
  adj: ['noun', 'adv', 'verb'],
  pron: ['noun', 'adj', 'num'],
  num: ['adj', 'pron', 'noun', 'adv'],
  verb: ['noun', 'adv', 'adj'],
  adv: ['adj', 'noun', 'prep'],
  prep: ['adv', 'conj', 'pron'],
  conj: ['prep', 'adv', 'interj'],
  interj: ['verb', 'noun', 'conj'],
};
const others = (rng: Rng, kind: Kind, tier: Tier, howMany: number, word = ''): Kind[] => {
  const near = rng.shuffle(NEAR[kind].filter((each) => KNOWN[tier].includes(each) && each !== ALSO[word]));
  return [...near, ...rng.shuffle(KNOWN[tier].filter((each) => each !== kind && each !== ALSO[word] && !near.includes(each)))].slice(0, howMany);
};

/** "an adverb" */
const one = (kind: Kind): string => `${/^[aeiou]/.test(KINDS[kind].name.en) ? 'an' : 'a'} ${KINDS[kind].name.en}`;
/** The Czech name is what the gates say, so the English text gives both. */
const isA = (word: string, kind: Kind): Text => t(`„${capital(word)}“ je ${KINDS[kind].name.cs}.`, `“${capital(word)}” is ${one(kind)} (${KINDS[kind].name.cs}).`);
const solutionFor = (word: string, kind: Kind): Explanation => ({ text: { cs: `${isA(word, kind).cs} ${KINDS[kind].does.cs}`, en: `${isA(word, kind).en} ${KINDS[kind].does.en}` } });

/** Examples for the hints. None of these words is ever asked for. */
const SHOW: Record<Kind, readonly string[]> = {
  noun: ['ten *most*', 'ta *liška*', 'to *mléko*'],
  adj: ['jaký? *malý*', 'jaká? *malá*'],
  pron: ['*ona*, *vy*, *oni*', '*jeho*, *nic*, *tamten*'],
  num: ['kolik? *dva*', 'kolikátý? *druhý*', 'kolikrát? *třikrát*'],
  verb: ['sova *letí*', 'sova *sedí*'],
  adv: ['jak? *potichu*', 'kde? *tady*', 'kdy? *teď*'],
  prep: ['*v* noci', '*z* hnízda', '*kolem* mlýna'],
  conj: ['den *i* noc', 'dřív, *než* usne'],
  interj: ['*hop*!', '*brr*!'],
};const exampleOf = (kind: Kind): Explanation => ({ text: t(`Takhle vypadá ${KINDS[kind].name.cs}.`, `This is what ${one(kind)} looks like.`), figure: paper(...SHOW[kind]) });

const eachWord = (kind: Kind): Explanation => ({ text: t(`Zeptej se u každého slova: „${KINDS[kind].test.cs}“`, `Ask about every word: ${KINDS[kind].test.en}`) });

/** Which of the words is a verb? Often all of them have the same root, so that only the ending helps. */
function find(tier: Tier, rng: Rng, back?: string): Task {
  // A word that was asked beside its relatives comes back beside them.
  const home = back === undefined || Object.values(WORDS.kinds).some((list) => list.includes(back)) ? undefined : rootOf(back);
  const kind = (back === undefined ? undefined : home ? kindIn(home, back) : kindOf(back)) ?? kindFor(rng, tier);
  const roots = WORDS.roots.filter((root) => root[kind] && Object.values(root).every(fits) && Object.keys(root).length >= 3);
  const kin = home ?? (back === undefined && tier > 1 && roots.length > 0 && chance(rng, 0.5) ? rng.pick(roots) : undefined);
  const right = kin ? (kin[kind] as string) : (back ?? rng.pick(wordOf(kind)));
  const wrong = kin
    ? rng.shuffle((Object.entries(kin) as [Kind, string][]).filter(([each]) => each !== kind)).slice(0, 2)
    : others(rng, kind, tier, tier === 3 ? 3 : 2).map((each): [Kind, string] => [each, rng.pick(notOf(kind, each).filter((word) => word !== right))]);
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, `${kind}|${right}`),
    item: right,
    prompt: t(`Které slovo je ${KINDS[kind].name.cs}?`, `Which word is ${one(kind)}?`),
    ...shuffleOptions(rng, { label: right }, wrong.map(([each, label]) => ({ label, why: isA(label, each) }))),
    hints: [eachWord(kind), exampleOf(kind)],
    solution: solutionFor(right, kind),
  };
}

/** What is asked about: a word alone, or a marked one in a sentence. */
interface Asked {
  word: string;
  kind: Kind;
  sentence?: string;
}
function about(tier: Tier, rng: Rng, items: readonly string[]): Asked {
  const sentences = WORDS.marked.map(({ s, kind }): Asked => ({ word: (/\*(.+?)\*/.exec(s)?.[1] as string).toLowerCase(), kind, sentence: s }));
  for (const back of items) {
    const kind = kindOf(back);
    const again = kind ? { word: back, kind } : sentences.find(({ word }) => word === back);
    if (again) return again;
  }
  if (tier === 3 && chance(rng, 0.8)) return rng.pick(sentences);
  const kind = kindFor(rng, tier);
  return { word: rng.pick(wordOf(kind)), kind };
}

const plain = (sentence: string): string => sentence.replace(/\*/g, '');

function name(tier: Tier, rng: Rng, asked: Asked): Task {
  const { word, kind, sentence } = asked;
  return {
    skill: SKILL,
    tier,
    mechanic: 'gates',
    key: keyOf(SKILL, `name|${word}`),
    item: word,
    prompt: sentence ? t('Jaký slovní druh je označené slovo?', 'What kind of word is the marked one?') : t(`Jaký slovní druh je „${word}“?`, `What kind of word is “${word}”?`),
    ...(sentence ? { figure: paper(sentence), spoken: t(`${plain(sentence)} Jaký slovní druh je slovo „${word}“?`, 'What kind of word is the marked one?') } : {}),
    // The names of the kinds are what is learned: they stay Czech in both languages.
    ...shuffleOptions(rng, { label: KINDS[kind].name.cs }, others(rng, kind, tier, 2, sentence ? '' : word).map((each) => ({ label: KINDS[each].name.cs, why: KINDS[each].not }))),
    hints: [
      sentence ? say('Co to slovo ve větě dělá? Říká kdo, co, jaký, jak, kde, nebo něco spojuje?', 'What does the word do in the sentence? Does it say who, what, what like, how, where, or does it join something?') : say('Zkoušej otázky: Kdo, co? Jaký? Co dělá? Jak, kde, kdy? Kolik?', 'Try the questions: Who, what? What like? What does it do? How, where, when? How many?'),
      { text: t(`Zkus otázku: „${KINDS[kind].test.cs}“`, `Try this question: ${KINDS[kind].test.en}`) },
    ],
    solution: solutionFor(word, kind),
  };
}

function claim(tier: Tier, rng: Rng, asked: Asked): Task {
  const { word, kind, sentence } = asked;
  const truth = chance(rng, 0.5);
  const said = truth ? kind : (others(rng, kind, tier, 1, sentence ? '' : word)[0] as Kind);
  const { cs } = KINDS[said].name;
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, `is|${word}`),
    item: word,
    prompt: sentence ? t(`Označené slovo je ${cs}.`, `The marked word is ${one(said)}.`) : t(`Slovo „${word}“ je ${cs}.`, `“${capital(word)}” is ${one(said)}.`),
    ...(sentence ? { figure: paper(sentence), spoken: t(`${plain(sentence)} Je slovo „${word}“ ${cs}?`, `Is the marked word ${one(said)}?`) } : {}),
    truth,
    hints: [{ text: t(`Zkus otázku: „${KINDS[said].test.cs}“`, `Try this question: ${KINDS[said].test.en}`) }, exampleOf(said)],
    solution: verdict(solutionFor(word, kind), truth),
  };
}

function swarm(tier: Tier, rng: Rng, back: readonly string[]): Task {
  const known = back.filter((word) => kindOf(word) && fits(word));
  const kind = (known.length > 0 ? kindOf(known[0] as string) : undefined) ?? kindFor(rng, tier);
  const mine = known.filter((word) => kindOf(word) === kind).slice(0, 3);
  const good = [...mine, ...rng.shuffle(wordOf(kind).filter((word) => !mine.includes(word)))].slice(0, 5);
  const bad = others(rng, kind, tier, 3).flatMap((each) => rng.shuffle(notOf(kind, each)).slice(0, 2));
  const { many } = KINDS[kind];
  const task = hunt(SKILL, tier, rng, {
    key: `hunt|${kind}|${good[0] as string}`,
    prompt: t(`Chytej ${many.cs}.`, `Catch the ${many.en}.`),
    good,
    bad,
    must: mine,
    hints: () => [eachWord(kind), exampleOf(kind)],
    solution: (caught) => say(`${capital(many.cs)}: ${caught.join(', ')}.`, `${capital(many.en)}: ${caught.join(', ')}.`),
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: item.label })) };
}

export const kinds: Generator = (tier, mechanic: Mechanic, rng, wish?: Wish) => {
  const back = wish?.items ?? [];
  switch (mechanic) {
    case 'pick':
      return find(tier, rng, back.find((word) => (kindOf(word) || rootOf(word)) && fits(word)));
    case 'gates':
      return name(tier, rng, about(tier, rng, back));
    case 'tunnel':
      return claim(tier, rng, about(tier, rng, back));
    case 'hunt':
      return swarm(tier, rng, back);
    default:
      return unsupported(SKILL, mechanic);
  }
};
