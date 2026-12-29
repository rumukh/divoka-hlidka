/**
 * Capital letters: names on envelopes, and ordinary words. The first letter is missing, and she says which one
 * belongs there, P or p. A word with the wrong one is never shown, nor is a word shown whole while it is asked for.
 */

import { POST, filled, gapped, isBig } from '../post-words';
import type { Name, NameKind, Pair } from '../post-words';
import type { Explanation, Generator, HuntTask, Mechanic, Option, PickTask, Rng, Task, Text, Tier, TunnelTask, Wish } from '../types';
import { comesBack } from './forms';
import { capital, chance, hunt, join, keyOf, optionCount, say, shuffleOptions, t, unsupported, verdict, weighted } from './kit';
import { paper } from './spell';

const SKILL = 'spell.capitals';
const { names, pairs } = POST.capitals;

/** Goes on behind the word: „Micka“ je jméno zvířete. */
const IS: Record<NameKind, readonly [cs: string, en: string]> = {
  person: ['je jméno člověka', 'is the name of a person'],
  animal: ['je jméno zvířete', 'is the name of an animal'],
  name: ['je vlastní jméno', 'is a proper name'],
  town: ['je jméno města', 'is the name of a town'],
  words: ['patří ke jménu města', 'belongs to the name of a town'],
  street: ['je jméno ulice', 'is the name of a street'],
  square: ['je jméno náměstí', 'is the name of a square'],
  bridge: ['je jméno mostu', 'is the name of a bridge'],
  river: ['je jméno řeky', 'is the name of a river'],
  water: ['je jméno jezera nebo moře', 'is the name of a lake or a sea'],
  hills: ['je jméno hory nebo pohoří', 'is the name of a mountain or of mountains'],
  land: ['je jméno země nebo kraje', 'is the name of a country or a region'],
  part: ['je jméno světadílu', 'is the name of a continent'],
  space: ['je tu jméno něčeho ve vesmíru', 'is the name of something in space here'],
  people: ['říká, odkud ten člověk je', 'says where the person comes from'],
  owner: ['říká čí a vzniklo ze jména', 'says whose, and it is made from a name'],
  feast: ['je jméno svátku', 'is the name of a holiday'],
  plain: ['je obyčejné slovo', 'is an ordinary word'],
  common: ['je obyčejné slovo, takových je mnoho', 'is an ordinary word, there are many of them'],
  adj: ['jen říká, jaké něco je', 'only says what something is like'],
  kin: ['říká čí, ale ze jména nevzniklo', 'says whose, but it is not made from a name'],
  day: ['je den v týdnu', 'is a day of the week'],
  month: ['je měsíc v roce', 'is a month of the year'],
  time: ['je tu doba, ne jméno', 'is a length of time here, not a name'],
  speech: ['říká, jakým jazykem se mluví', 'says which language it is'],
  thing: ['je tu obyčejná věc, ne jméno', 'is an ordinary thing here, not a name'],
  ground: ['je tu půda pod nohama', 'is the ground under our feet here'],
};

/** Words that are no names, whether there are many of them or not. */
const ORDINARY: ReadonlySet<NameKind> = new Set(['plain', 'common']);
/** "Is the name of a street" would show how the second word is written in "Dlouhá _lice". */
const PLACES: ReadonlySet<NameKind> = new Set(['street', 'square', 'bridge', 'water', 'hills']);
/** Tells what a word is, without saying which letter it needs. */
function about(word: string, kind: NameKind): Text {
  const [cs, en] = PLACES.has(kind) ? ['je jméno jednoho místa', 'is the name of one place'] : IS[kind];
  return t(`„${word}“ ${cs}.`, `“${word}” ${en}.`);
}
const wordOf = ({ w, l }: Name): string => filled(w, [l]);
const wordsOf = ({ s, l }: Pair): [string, string] => gapped(s).map((word, i) => filled(word, [l[i] as string])) as [string, string];
/** "Karlově náměstí", "kočka a Micka" */
const nameOf = (pair: Pair): string => wordsOf(pair).join(pair.s.includes(gapped(pair.s).join(' ')) ? ' ' : ' a ');

const flip = (letter: string): string => (isBig(letter) ? letter.toLowerCase() : letter.toUpperCase());
const sized = (letter: string): Text => (isBig(letter) ? t(`velké ${letter}`, `a capital ${letter}`) : t(`malé ${letter}`, `a small ${letter}`));
const SIZE = { big: t('velké písmeno', 'a capital letter'), small: t('malé písmeno', 'a small letter') } as const;

// ---------------------------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------------------------

const ASK: Record<Tier, Explanation> = {
  1: say('Ptej se: je to něčí jméno, nebo obyčejné slovo?', 'Ask yourself: is it a name or an ordinary word?'),
  2: say('Co je opravdu jméno, a co jen říká, jaké je to místo?', 'What is really a name, and what only says what kind of place it is?'),
  3: say('Co to slovo tady znamená? Je to jméno, nebo od něj jen pochází?', 'What does the word mean here? Is it a name, or does it only come from one?'),
};

/** The rule for the kinds of words that are asked for; the first that fits is taken. */
const RULES: readonly (readonly [readonly NameKind[], Explanation])[] = [
  [['thing', 'ground', 'space', 'time'], say('Stejné slovo může být jednou jméno a jindy obyčejná věc. Rozhoduje věta.', 'The same word can be a name in one place and an ordinary thing in another. The sentence decides.', paper('pan *K*os', 'černý *k*os'))],
  [['owner', 'kin'], say('Honzův i dědův říkají čí. Velké písmeno má jen to slovo, které vzniklo ze jména.', 'Both words say whose. Only the one that is made from a name has a capital letter.', paper('*H*onzův', '*d*ědův'))],
  [['feast', 'day', 'month'], say('Svátek má velké jen první písmeno. Dny, měsíce a slova, která říkají jaký, mají malé.', 'A holiday has a capital letter only at its beginning. Days, months and words that say what like have small ones.', paper('*V*elký *p*átek', '*p*átek, *p*áteční'))],
  [['words', 'street', 'square', 'bridge', 'river', 'water', 'hills', 'land', 'part', 'common'], say('Jméno města má velké písmeno v každém slově kromě předložky. Jiná místa jen v prvním.', 'The name of a town has a capital letter in every word but the preposition. Other places have it only in the first.', paper('*N*ová *P*aka', '*V*ranovská *p*řehrada'))],
  [['people', 'adj', 'speech'], say('Město i jeho obyvatel mají velké písmeno. Slova, která říkají jaký nebo jak, malé.', 'A town and those who live there have a capital letter. Words that say what like or how have a small one.', paper('*Z*lín, *Z*líňan', '*z*línský'))],
  [['person', 'animal', 'name', 'town', 'plain'], say('Jména lidí, zvířat a měst mají velké písmeno, obyčejná slova malé.', 'Names of people, animals and towns have a capital letter, ordinary words a small one.', paper('kocour *F*erda', 'město *Z*lín'))],
];
/** For the words of tier 2 that stand alone: rivers, countries, and what there is many of. */
const ONE_PLACE = say('Je takové místo na světě jen jedno? Pak je to jméno. Je jich víc? Pak je to obyčejné slovo.', 'Is there only one such place in the world? Then it is a name. Are there more? Then it is an ordinary word.', paper('*A*lpy', '*k*opec'));
const rule = (kinds: readonly NameKind[]): Explanation => (RULES.find(([some]) => some.some((kind) => kinds.includes(kind))) as (typeof RULES)[number])[1];
const hintsFor = (tier: Tier, some: readonly Name[]): Explanation[] => [ASK[tier], some[0]?.tier === 2 ? ONE_PLACE : rule(some.map(({ kind }) => kind))];
const hintsOn = (tier: Tier, { kinds }: Pair): Explanation[] => [ASK[tier], rule(kinds)];

// ---------------------------------------------------------------------------------------------
// The tasks
// ---------------------------------------------------------------------------------------------

const solvedName = (name: Name): Explanation => say(`Píšeme ${sized(name.l).cs}: „${wordOf(name)}“ ${IS[name.kind][0]}.`, `We write ${sized(name.l).en}: “${wordOf(name)}” ${IS[name.kind][1]}.`, paper(name.w.replace('_', `*${name.l}*`)));

function solvedPair(pair: Pair): Explanation {
  const [first, second] = wordsOf(pair);
  const [one, two] = pair.kinds;
  const shown = paper(filled(pair.s, pair.l.map((letter) => `*${letter}*`)));
  if (one === 'words') return say(`„${first} ${second}“ je jméno města. Velké písmeno v něm mají obě slova.`, `“${first} ${second}” is the name of a town. Both words in it have a capital letter.`, shown);
  const same = one === two || (ORDINARY.has(one) && ORDINARY.has(two));
  return say(
    `První slovo, „${first}“, ${IS[one][0]}. Druhé, „${second}“, ${same ? 'také' : IS[two][0]}.`,
    `The first word, “${first}”, ${IS[one][1]}. The second, “${second}”, ${same ? 'too' : IS[two][1]}.`,
    shown,
  );
}

/** Half of the letters have to be capitals, in the first gap as well as in the second. */
function drawPair(rng: Rng, tier: Tier): Pair {
  const [first, second] = [chance(rng, 0.5), chance(rng, 0.5)];
  return rng.pick(pairs.filter((pair) => pair.tier === tier && isBig(pair.l[0]) === first && isBig(pair.l[1]) === second));
}

/** Which two letters are missing in the sentence? */
function letters(tier: Tier, rng: Rng, pair: Pair): PickTask {
  const [a, b] = pair.l;
  const gaps = gapped(pair.s);
  const wrong = [[flip(a), b], [a, flip(b)], [flip(a), flip(b)]] as const;
  const option = ([first, second]: readonly [string, string]): Option => {
    const at = first === a ? 1 : 0;
    return { label: `${first}, ${second}`, why: join(about(gaps[at] as string, pair.kinds[at] as NameKind), t('Které písmeno potřebuje?', 'Which letter does it need?')) };
  };
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, nameOf(pair)),
    item: nameOf(pair),
    prompt: t('Která dvě písmena chybí?', 'Which two letters are missing?'),
    spoken: t(`${filled(pair.s, pair.l)} Která dvě písmena chybí?`, 'Which two letters are missing?'),
    figure: paper(pair.s),
    ...shuffleOptions(rng, { label: `${a}, ${b}` }, rng.shuffle(wrong).slice(0, optionCount(tier, rng) - 1).map(option)),
    hints: hintsOn(tier, pair),
    solution: solvedPair(pair),
  };
}

const drawSome = (rng: Rng, tier: Tier, big: boolean, howMany: number): Name[] => rng.shuffle(names.filter((name) => name.tier === tier && isBig(name.l) === big)).slice(0, howMany);

/** Three words without their first letters; only one of them needs a capital, or a small one. */
function which(tier: Tier, rng: Rng, back?: Name): PickTask {
  const big = back ? isBig(back.l) : chance(rng, 0.5);
  const right = back ?? (drawSome(rng, tier, big, 1)[0] as Name);
  const wrong = drawSome(rng, right.tier, !big, 2);
  const size = SIZE[big ? 'big' : 'small'];
  return {
    skill: SKILL,
    tier,
    mechanic: 'pick',
    key: keyOf(SKILL, wordOf(right)),
    item: wordOf(right),
    prompt: t(`Do kterého slova patří ${size.cs}?`, `Which word needs ${size.en}?`),
    ...shuffleOptions(rng, { label: right.w, item: wordOf(right) }, wrong.map((name) => ({ label: name.w, item: wordOf(name), why: about(name.w, name.kind) }))),
    hints: hintsFor(tier, [right, ...wrong]),
    solution: solvedName(right),
  };
}

/** Is this letter the right one? In a sentence it is asked about one of the two gaps. */
function tunnel(tier: Tier, rng: Rng, asked: Name | Pair): TunnelTask {
  const truth = chance(rng, 0.5);
  const one = 's' in asked;
  const at = one ? rng.int(0, 1) : 0;
  const right = one ? (asked.l[at] as string) : asked.l;
  const letter = sized(truth ? right : flip(right));
  const [gap, enGap] = one ? ([['první mezery', 'first gap'], ['druhé mezery', 'second gap']] as const)[at] as readonly [string, string] : ['mezery', 'gap'];
  const item = one ? nameOf(asked) : wordOf(asked);
  return {
    skill: SKILL,
    tier,
    mechanic: 'tunnel',
    key: keyOf(SKILL, one ? `${item}|${at}` : item),
    item,
    prompt: t(`Do ${gap} patří ${letter.cs}.`, `The ${enGap} needs ${letter.en}.`),
    spoken: t(`${one ? filled(asked.s, asked.l) : `${capital(item)}.`} Patří do ${gap} ${letter.cs}?`, `Does the ${enGap} need ${letter.en}?`),
    figure: paper(one ? asked.s : asked.w),
    truth,
    hints: one ? hintsOn(tier, asked) : hintsFor(tier, [asked]),
    solution: verdict(one ? solvedPair(asked) : solvedName(asked), truth),
  };
}

function swarm(tier: Tier, rng: Rng, back: readonly Name[]): HuntTask {
  const big = back[0] ? isBig(back[0].l) : chance(rng, 0.5);
  const mine = back.filter((name) => isBig(name.l) === big).slice(0, 3);
  const good = [...mine, ...drawSome(rng, tier, big, 9).filter((name) => !mine.includes(name))].slice(0, 5);
  const bad = drawSome(rng, tier, !big, 6);
  const by = new Map([...good, ...bad].map((name) => [name.w, name]));
  const { cs, en } = SIZE[big ? 'big' : 'small'];
  const task = hunt(SKILL, tier, rng, {
    key: `${big ? 'big' : 'small'}|${wordOf(good[0] as Name)}`,
    prompt: t(`Chytej slova, do kterých patří ${cs}.`, `Catch the words that need ${en}.`),
    good: good.map(({ w }) => w),
    bad: bad.map(({ w }) => w),
    must: mine.map(({ w }) => w),
    hints: (caught) => hintsFor(tier, caught.map((w) => by.get(w) as Name)),
    solution: (caught) => {
      const list = caught.map((w) => wordOf(by.get(w) as Name)).join(', ');
      return say(`${capital(cs)} patří do slov: ${list}.`, `These words need ${en}: ${list}.`);
    },
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: wordOf(by.get(item.label) as Name) })) };
}

const nameBack = (item: string): Name | undefined => names.find((name) => wordOf(name) === item);
const pairBack = (item: string): Pair | undefined => pairs.find((pair) => nameOf(pair) === item);

export const capitals: Generator = (tier, mechanic: Mechanic, rng, wish?: Wish): Task => {
  if (mechanic === 'hunt') return swarm(tier, rng, (wish?.items ?? []).flatMap((item) => nameBack(item) ?? []));
  if (mechanic !== 'pick' && mechanic !== 'tunnel') return unsupported(SKILL, mechanic);
  const alone = weighted(rng, [[true, tier === 1 ? 2 : 1], [false, 3]] as const);
  const asked = comesBack<Name | Pair>(wish?.items, (item) => nameBack(item) ?? pairBack(item)) ?? (alone ? (drawSome(rng, tier, chance(rng, 0.5), 1)[0] as Name) : drawPair(rng, tier));
  if (mechanic === 'tunnel') return tunnel(tier, rng, asked);
  return 's' in asked ? letters(tier, rng, asked) : which(tier, rng, asked);
};
