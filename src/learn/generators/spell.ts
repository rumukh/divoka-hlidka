/**
 * Which letter belongs into the gap: i and y after b, l, m, p, s, v, z (the listed words), and the other
 * letters that mislead the ear. A misspelled word is never shown, only the gap; and a word is never shown
 * whole as long as its letter is asked for.
 */

import type { Explanation, Generator, HuntTask, Mechanic, Option, PaperFigure, PickTask, Rng, SkillId, Task, Text, Tier, TunnelTask, Wish } from '../types';
import { WORDS, fits, full, whole } from '../words';
import type { Gap, Rule } from '../words';
import { capital, chance, hunt, join, keyOf, say, shuffleOptions, t, unsupported, verdict, weighted } from './kit';

export const paper = (...lines: string[]): PaperFigure => ({ kind: 'paper', lines });

const VOWELS = ['i', 'í', 'y', 'ý'];
const TWIN_VOWEL: Record<string, string> = { i: 'y', í: 'ý', y: 'i', ý: 'í' };
const isY = (l: string): boolean => l === 'y' || l === 'ý';
/** The rules that decide between i and y. */
const VOWEL_RULES: readonly Rule[] = ['listed', 'prefix', 'other', 'hard', 'soft', 'heard'];
const LISTED: readonly Rule[] = ['listed', 'prefix', 'other'];

/** "ch" → "Ch", "b" → "B" */
const name = (after = ''): string => capital(after);

// ---------------------------------------------------------------------------------------------
// What to ask
// ---------------------------------------------------------------------------------------------

interface Pool {
  skill: SkillId;
  /** Words that may be asked at the tier. */
  words(tier: Tier): Gap[];
  /** Sentences for the last tier. */
  sentences: Gap[];
  /** Everything of this skill, to find a word that has to come back. */
  all: Gap[];
}

const inBase = (gap: Gap): boolean => full(gap).toLowerCase() === gap.head;
const alone = (gap: Gap): boolean => !gap.twin;

function listed(skill: SkillId, letters: string): Pool {
  const all = WORDS.spelled.filter((gap) => LISTED.includes(gap.rule) && letters.includes(gap.after as string));
  const words = all.filter(alone);
  const tiers: Record<Tier, Gap[]> = {
    1: words.filter((gap) => (gap.rule === 'other' ? gap.basic === true : inBase(gap))),
    2: words.filter((gap) => (gap.rule === 'other' ? !gap.basic : !inBase(gap))),
    3: words,
  };
  const sentences = WORDS.sentences.filter((gap) => LISTED.includes(gap.rule) && letters.includes(gap.after as string));
  return { skill, words: (tier) => tiers[tier], sentences, all: [...words, ...sentences] };
}

const FIRST = listed('spell.first', 'blm');
const SECOND = listed('spell.second', 'psvz');

const TIER_RULES: Record<Tier, readonly Rule[]> = {
  1: ['hard', 'soft', 'heard', 'start', 'ring', 'plain'],
  2: ['pair', 'hook'],
  3: ['pair', 'hook', 'hard', 'soft', 'heard', 'start', 'ring'],
};
const LETTERS: Pool = (() => {
  const all = WORDS.spelled.filter((gap) => !LISTED.includes(gap.rule));
  const words = all.filter(alone);
  const atEnd = (gap: Gap): boolean => gap.w.endsWith('_');
  const tier = (n: Tier): Gap[] => words.filter((gap) => TIER_RULES[n].includes(gap.rule) && (gap.rule !== 'pair' || n === 3 || atEnd(gap)));
  const tiers: Record<Tier, Gap[]> = { 1: tier(1), 2: tier(2), 3: tier(3) };
  const sentences = WORDS.sentences.filter((gap) => !LISTED.includes(gap.rule));
  return { skill: 'spell.letters', words: (n) => tiers[n], sentences, all: [...words, ...sentences] };
})();

/** Half of the answers must be i: whoever always writes y has not understood it. */
function draw(rng: Rng, gaps: readonly Gap[]): Gap {
  const vowels = gaps.filter((gap) => VOWEL_RULES.includes(gap.rule));
  const others = gaps.filter((gap) => !VOWEL_RULES.includes(gap.rule));
  if (others.length > 0 && (vowels.length === 0 || chance(rng, 0.55))) {
    const rules = [...new Set(others.map(({ rule }) => rule))];
    const rule = weighted(rng, rules.map((each) => [each, each === 'pair' ? 2.5 : each === 'plain' ? 0.6 : 1.2] as const));
    return rng.pick(others.filter((gap) => gap.rule === rule));
  }
  const y = chance(rng, 0.5);
  const same = vowels.filter((gap) => isY(gap.l) === y);
  // Letter by letter, so that the few words after z come as often as the many after v.
  const after = rng.pick([...new Set(same.map((gap) => gap.after))]);
  return rng.pick(same.filter((gap) => gap.after === after));
}

const wished = (pool: Pool, wish: Wish | undefined): Gap[] => (wish?.items ?? []).flatMap((word) => pool.all.find((gap) => full(gap) === word) ?? []);

// ---------------------------------------------------------------------------------------------
// Hints, reasons and solutions
// ---------------------------------------------------------------------------------------------

const rowOf = (gap: Gap): string[] => (WORDS.rows[gap.after as string] ?? []).map((word) => word.replace(/ (?:se|si)$/, ''));

/**
 * A piece of the rhyme with one word left out. For a listed word it is the one that is asked for, for any
 * other word some other one: the hint looks the same and says only where to look.
 */
function piece(rng: Rng, gap: Gap): PaperFigure {
  const row = rowOf(gap);
  const at = gap.rule === 'listed' && inBase(gap) ? row.indexOf(gap.head as string) : rng.int(0, row.length - 1);
  const from = Math.max(0, Math.min(at - 2, row.length - 5));
  const words = row.map((word, i) => (i === at ? '…' : word)).slice(from, from + 5);
  return paper(words.slice(0, 3).join(', '), words.slice(3).join(', '));
}

/** Three words of the rhyme; one of them is a relative if the word has one there. */
function helpers(rng: Rng, gap: Gap): string[] {
  const others = rng.shuffle(rowOf(gap).filter((word) => word !== gap.head && !full(gap).toLowerCase().includes(word)));
  return rng.shuffle(gap.head && !inBase(gap) ? [gap.head, ...others.slice(0, 2)] : others.slice(0, 3));
}

/** Listed words that share a root or nearly a meaning: none of them is a wrong answer where another one is right. */
const CLOSE = ['být bydlit obyvatel byt příbytek nábytek dobytek', 'sýr syrový', 'vy vykat', 'pýr pýřit čepýřit', 'mýt mýtit'].map((row) => row.split(' '));
const close = (a: string, b: string): boolean => CLOSE.some((row) => row.includes(a) && row.includes(b));

const TABLE = paper('h ch k r d t n: y', 'ž š č ř c j ď ť ň: i');

/** The word in which a paired consonant can be heard, with a gap at the same letter. */
function heardIn({ l, test = '' }: Gap): string {
  const at = test.lastIndexOf(l);
  return at < 0 ? test : `${test.slice(0, at)}_${test.slice(at + l.length)}`;
}

function hints(rng: Rng, gap: Gap): Explanation[] {
  const { after, rule, s } = gap;
  const by = name(after);
  if (LISTED.includes(rule)) {
    const base = rule === 'listed' ? inBase(gap) : rule === 'other' && (gap.basic === true || chance(rng, 0.4));
    const first = s
      ? say(`Co to slovo ve větě znamená? Potom si řekni vyjmenovaná slova po ${by}.`, `What does the word mean in this sentence? Then say the listed words after ${by}.`)
      : after === 'v'
        ? say('Je mezi vyjmenovanými slovy po V, je s některým příbuzné, nebo začíná předponou vy-?', 'Is it one of the listed words after V, is it related to one, or does it begin with vy-?')
        : say(`Řekni si vyjmenovaná slova po ${by}. Je toto slovo mezi nimi, nebo je s některým příbuzné?`, `Say the listed words after ${by}. Is this word one of them, or related to one?`);
    if (rule === 'prefix') return [first, say(`Schovej začátek „v_“. Zůstane ti slovo „${gap.w.slice(2)}“?`, `Cover the beginning “v_”. Is “${gap.w.slice(2)}” left, a word of its own?`)];
    return base
      ? [first, say('V tomhle kousku řady jedno slovo chybí. Není to ono?', 'One word is missing in this piece of the rhyme. Is it this one?', piece(rng, gap))]
      : [first, say('Je příbuzné s některým z těchto slov?', 'Is it related to one of these words?', paper(...helpers(rng, gap)))];
  }
  if (rule === 'pair') {
    return [
      say('Změň slovo tak, aby za tím písmenem přišla samohláska. Pak ho dobře uslyšíš.', 'Change the word so that a vowel follows this letter. Then you can hear it well.'),
      say('Řekni si nahlas tohle slovo. Které písmeno slyšíš?', 'Say this word out loud. Which letter do you hear?', paper(heardIn(gap))),
    ];
  }
  if (rule === 'hook') {
    return [
      say('Řekni si slovo pomalu, po slabikách. Které písmeno je před mezerou?', 'Say the word slowly, one syllable after another. Which letter is before the gap?'),
      say('Po B, P, V píšeme ě, i když slyšíme „je“, a po M, i když slyšíme „ně“. Po D, T, N rozhoduje ucho.', 'After B, P, V we write ě although we hear “je”, after M although we hear “ně”. After D, T, N the ear decides.'),
    ];
  }
  if (rule === 'start' || rule === 'ring' || rule === 'plain') {
    return [
      say('Zní tam u krátce, nebo dlouze? A je na začátku slova, nebo uvnitř?', 'Is the u short or long? And is it at the beginning of the word or inside?'),
      say('Dlouhé u má na začátku slova čárku, uvnitř a na konci kroužek.', 'A long u has an accent at the beginning of a word, and a ring inside and at the end.', paper('začátek: ú', 'uvnitř a na konci: ů')),
    ];
  }
  const ear = /^[dtn]$/.test(after as string);
  return [
    ear
      ? say('Řekni si slovo nahlas. Zní před mezerou tvrdé d, t, n, nebo měkké ď, ť, ň?', 'Say the word out loud. Is it a hard d, t, n before the gap, or a soft ď, ť, ň?')
      : say(`Před mezerou je ${by}. Je to tvrdá, nebo měkká souhláska?`, `Before the gap there is ${by}. Is it a hard or a soft consonant?`),
    say('Po tvrdých souhláskách píšeme y, po měkkých i.', 'After hard consonants we write y, after soft ones i.', TABLE),
  ];
}

const SOFT: Record<string, string> = { d: 'ď', t: 'ť', n: 'ň' };

function solution(gap: Gap): Explanation {
  const { after = '', head, l, rule } = gap;
  const word = full(gap);
  const Word = capital(word);
  const by = name(after);
  const shown = paper(gap.s ? gap.s.replace('_', `*${l}*`) : gap.w.replace('_', `*${l}*`));
  switch (rule) {
    case 'listed':
      return inBase(gap)
        ? say(`„${Word}“ je vyjmenované slovo po ${by}. Píšeme ${l}.`, `“${Word}” is one of the listed words after ${by}. We write ${l}.`, shown)
        : say(`„${Word}“ patří k vyjmenovanému slovu „${head as string}“. Píšeme ${l}.`, `“${Word}” belongs to the listed word “${head as string}”. We write ${l}.`, shown);
    case 'prefix':
      return say(`„${Word}“ začíná předponou v${l}-. V ní je vždycky y nebo ý.`, `“${Word}” begins with the prefix v${l}-. It always has y or ý.`, shown);
    case 'other':
      return say(`„${Word}“ k vyjmenovaným slovům po ${by} nepatří. Píšeme ${l}.`, `“${Word}” does not belong to the listed words after ${by}. We write ${l}.`, shown);
    case 'hard':
      return say(`${by} je tvrdá souhláska. „${Word}“ má proto ${l}.`, `${by} is a hard consonant. That is why “${Word}” has ${l}.`, shown);
    case 'soft':
      return say(`${by} je měkká souhláska. „${Word}“ má proto ${l}.`, `${by} is a soft consonant. That is why “${Word}” has ${l}.`, shown);
    case 'heard':
      return say(`Ve slově „${word}“ slyšíme měkké ${SOFT[after] as string}. Píšeme proto ${l}.`, `In “${word}” we hear a soft ${SOFT[after] as string}. That is why we write ${l}.`, shown);
    case 'start':
      return say(`Na začátku slova píšeme dlouhé u s čárkou: „${word}“.`, `At the beginning of a word a long u has an accent: “${word}”.`, shown);
    case 'ring':
      return say(`Uvnitř slova a na konci píšeme dlouhé u s kroužkem: „${word}“.`, `Inside a word and at its end a long u has a ring: “${word}”.`, shown);
    case 'plain':
      return say(`Ve slově „${word}“ je u krátké, bez čárky i bez kroužku.`, `The u in “${word}” is short, without an accent or a ring.`, shown);
    case 'pair':
      return say(`Ve slově „${gap.test as string}“ slyšíme ${l}. Proto píšeme „${word}“.`, `In “${gap.test as string}” we hear ${l}. That is why we write “${word}”.`, shown);
    case 'hook':
      if (l === 'e') return say(`Ve slově „${word}“ slyšíme obyčejné e, a tak se i píše.`, `In “${word}” we hear a plain e, and so we write it.`, shown);
      return /[dtn]/.test(after)
        ? say(`Ve slově „${word}“ slyšíme měkké ${SOFT[after] as string}. Háček píšeme nad e.`, `In “${word}” we hear a soft ${SOFT[after] as string}. The hook goes over the e.`, shown)
        : say(`Po ${by} píšeme ě, i když slyšíme „${after === 'm' ? 'ně' : 'je'}“: „${word}“.`, `After ${by} we write ě, although we hear “${after === 'm' ? 'ně' : 'je'}”: “${word}”.`, shown);
  }
}

const LENGTH = t('Písmeno je správné, jen délka ne. Řekni si slovo nahlas: krátce, nebo dlouze?', 'The letter is right, only its length is not. Say the word out loud: is it short or long?');

/** Why the letter that was chosen is wrong. It leads on, but does not say the answer. */
function why(gap: Gap, given: string): Text {
  const { after = '', l, rule } = gap;
  const by = name(after);
  if (VOWEL_RULES.includes(rule)) {
    if (isY(given) === isY(l)) return LENGTH;
    if (LISTED.includes(rule)) return t(`I a y znějí stejně, ucho tu nepomůže. Pomůže řada vyjmenovaných slov po ${by}.`, `I and y sound the same, your ear is no help here. The rhyme of the listed words after ${by} is.`);
    if (/^[dtn]$/.test(after)) return t('Řekni si slovo nahlas. Zní před mezerou tvrdě, nebo měkce?', 'Say the word out loud. Does it sound hard or soft before the gap?');
    return t(`${by} je ${rule === 'soft' ? 'měkká' : 'tvrdá'} souhláska. Které i po ní píšeme?`, `${by} is a ${rule === 'soft' ? 'soft' : 'hard'} consonant. Which i do we write after it?`);
  }
  if (rule === 'pair') return t('Na tomhle místě zní písmeno jinak, než se píše. Změň slovo tak, aby za ním byla samohláska.', 'Here the letter sounds different from how it is written. Change the word so that a vowel follows.');
  if (rule === 'hook') {
    if (given === 'je' || given === 'ně') return t(`Tak to slyšíme. Po ${by} se to ale píše jedním písmenem.`, `That is what we hear. But after ${by} it is written with a single letter.`);
    return t('Řekni si slovo nahlas. Zní e obyčejně, nebo měkce?', 'Say the word out loud. Is it a plain e or a soft one?');
  }
  if (given === 'u' || l === 'u') return t('Řekni si slovo nahlas. Zní u krátce, nebo dlouze?', 'Say the word out loud. Is the u short or long?');
  return given === 'ů' ? t('Na začátku slova se kroužek nepíše.', 'At the beginning of a word there is never a ring.') : t('Uvnitř slova a na konci má dlouhé u jinou značku.', 'Inside a word and at its end a long u has another mark.');
}

/** Tells about one word whether it belongs to the listed ones, without showing its letter. */
function belongs(gap: Gap): Text {
  const by = name(gap.after);
  const w = `„${gap.w}“`;
  const e = `“${gap.w}”`;
  if (gap.rule === 'listed') return inBase(gap) ? t(`${w} je vyjmenované slovo po ${by}.`, `${e} is one of the listed words after ${by}.`) : t(`${w} je příbuzné s vyjmenovaným slovem po ${by}.`, `${e} is related to a listed word after ${by}.`);
  if (gap.rule === 'prefix') return t(`${w} začíná předponou vy- nebo vý-.`, `${e} begins with the prefix vy- or vý-.`);
  if (gap.rule === 'other') return t(`${w} k vyjmenovaným slovům po ${by} nepatří.`, `${e} does not belong to the listed words after ${by}.`);
  if (gap.rule === 'hard') return t(`Ve slově ${w} je před mezerou tvrdá souhláska.`, `In ${e} there is a hard consonant before the gap.`);
  if (gap.rule === 'soft' || gap.rule === 'heard') return t(`Ve slově ${w} zní souhláska před mezerou měkce.`, `In ${e} the consonant before the gap sounds soft.`);
  if (gap.rule === 'start') return t(`Ve slově ${w} je dlouhé u na začátku.`, `In ${e} the long u is at the beginning.`);
  if (gap.rule === 'ring') return t(`Ve slově ${w} je dlouhé u uvnitř nebo na konci.`, `In ${e} the long u is inside or at the end.`);
  if (gap.rule === 'plain') return t(`Ve slově ${w} zní u krátce.`, `In ${e} the u is short.`);
  return t(`Řekni si místo ${w} slovo „${heardIn(gap)}“. Které písmeno slyšíš?`, `Say “${heardIn(gap)}” instead of ${e}. Which letter do you hear?`);
}

// ---------------------------------------------------------------------------------------------
// The tasks
// ---------------------------------------------------------------------------------------------

/** A word that comes back is asked in its sentence when it has one. */
const shownOn = (gap: Gap): PaperFigure => paper(gap.s ?? gap.w);
/** The voice says the word, as in a dictation: i and y sound the same, so that gives nothing away. */
const dictate = (gap: Gap, cs: string, en: string): Text => t(`${gap.s ? whole(gap) : `${capital(full(gap))}.`} ${cs}`, en);

function letter(pool: Pool, tier: Tier, rng: Rng, gap: Gap): PickTask {
  const vowel = VOWEL_RULES.includes(gap.rule);
  const u = gap.rule === 'start' || gap.rule === 'ring' || gap.rule === 'plain';
  const make = (label: string): Option => (label === gap.l ? { label } : { label, why: why(gap, label) });
  const row = vowel ? VOWELS : u ? ['u', 'ú', 'ů'] : undefined;
  const placed = row ? { options: row.map(make), correct: row.indexOf(gap.l) } : shuffleOptions(rng, make(gap.l), (gap.no as string[]).map(make));
  return {
    skill: pool.skill,
    tier,
    mechanic: 'pick',
    key: keyOf(pool.skill, full(gap)),
    item: full(gap),
    prompt: t('Které písmeno chybí?', 'Which letter is missing?'),
    spoken: dictate(gap, 'Které písmeno chybí?', 'Which letter is missing?'),
    figure: shownOn(gap),
    ...placed,
    hints: hints(rng, gap),
    solution: solution(gap),
  };
}

/** The letter that a false statement names. */
const falseLetter = (rng: Rng, gap: Gap): string => {
  if (VOWEL_RULES.includes(gap.rule)) return TWIN_VOWEL[gap.l] as string;
  if (gap.rule === 'start') return 'ů';
  if (gap.rule === 'ring') return 'ú';
  if (gap.rule === 'plain') return rng.pick(['ú', 'ů']);
  return (gap.no as string[])[0] as string;
};

function tunnel(pool: Pool, tier: Tier, rng: Rng, gap: Gap): TunnelTask {
  const truth = chance(rng, 0.5);
  const l = truth ? gap.l : falseLetter(rng, gap);
  return {
    skill: pool.skill,
    tier,
    mechanic: 'tunnel',
    key: keyOf(pool.skill, full(gap)),
    item: full(gap),
    prompt: l === 'je' || l === 'ně' ? t(`Do mezery patří „${l}“.`, `The gap needs “${l}”.`) : t(`Do mezery patří ${l}.`, `The gap needs ${l}.`),
    spoken: dictate(gap, `Chybí tam ${l}?`, `Is ${l} the missing letter?`),
    figure: shownOn(gap),
    truth,
    hints: hints(rng, gap),
    solution: verdict(solution(gap), truth),
  };
}

/** What is asked of several words at once: "y nebo ý", "ů", "d". */
interface Sort {
  key: string;
  what: Text;
  good: Gap[];
  bad: Gap[];
}

const Y = t('y nebo ý', 'y or ý');
const I = t('i nebo í', 'i or í');

function sorts(gaps: readonly Gap[]): Sort[] {
  const short = gaps.filter((gap) => fits(gap.w) && !gap.loose);
  const of = (...rules: Rule[]): Gap[] => short.filter((gap) => rules.includes(gap.rule));
  const found: Sort[] = [];
  const vowels = of(...VOWEL_RULES);
  const y = vowels.filter((gap) => isY(gap.l));
  const i = vowels.filter((gap) => !isY(gap.l));
  found.push({ key: 'y', what: Y, good: y, bad: i }, { key: 'i', what: I, good: i, bad: y });
  const [ring, start, plain] = [of('ring'), of('start'), of('plain')];
  found.push({ key: 'ů', what: t('ů', 'ů'), good: ring, bad: [...start, ...plain] }, { key: 'ú', what: t('ú', 'ú'), good: start, bad: [...ring, ...plain] });
  const pairs = of('pair');
  for (const [a, b] of [['d', 't'], ['b', 'p'], ['z', 's']] as const) {
    const [first, second] = [pairs.filter((gap) => gap.l === a), pairs.filter((gap) => gap.l === b)];
    found.push({ key: a, what: t(a, a), good: first, bad: second }, { key: b, what: t(b, b), good: second, bad: first });
  }
  return found;
}

function sort(rng: Rng, gaps: readonly Gap[], good: number, bad: number): Sort {
  const possible = sorts(gaps).filter((each) => each.good.length >= good && each.bad.length >= bad);
  return weighted(rng, possible.map((each) => [each, /^[yi]$/.test(each.key) ? 2 : 1] as const));
}

const ONE_BY_ONE: Record<'listed' | 'other', Explanation> = {
  listed: say('Ptej se u každého slova: je mezi vyjmenovanými, nebo je s některým příbuzné?', 'Ask about every word: is it one of the listed words, or related to one?'),
  other: say('Řekni si každé slovo nahlas a vzpomeň si, jaké pravidlo pro to místo platí.', 'Say every word out loud and remember which rule is good for this place.'),
};

/** Three words with gaps; only one of them needs the letter. */
function which(pool: Pool, tier: Tier, rng: Rng): PickTask {
  const { key, what, good, bad } = sort(rng, pool.words(tier), 3, 4);
  const right = rng.pick(good);
  const wrong = rng.shuffle(bad.filter((gap) => gap.w !== right.w)).slice(0, 2);
  const option = (gap: Gap): Option => ({ label: gap.w, item: full(gap), ...(gap === right ? {} : { why: belongs(gap) }) });
  const solved = solution(right);
  return {
    skill: pool.skill,
    tier,
    mechanic: 'pick',
    key: keyOf(pool.skill, `${full(right)}|${key}`),
    item: full(right),
    prompt: t(`Do kterého slova patří ${what.cs}?`, `Which word needs ${what.en}?`),
    ...shuffleOptions(rng, option(right), wrong.map(option)),
    hints: [ONE_BY_ONE[LISTED.includes(right.rule) ? 'listed' : 'other'], { text: belongs(rng.pick(wrong)) }],
    solution: solved,
  };
}

/** Which word of the rhyme helps with a related word. */
function helper(pool: Pool, tier: Tier, rng: Rng): PickTask {
  const gap = rng.pick(pool.words(tier).filter((each) => each.rule === 'listed' && !inBase(each) && fits(each.head as string)));
  const head = gap.head as string;
  const others = rng.shuffle(rowOf(gap).filter((word) => word !== head && fits(word) && word.length > 2 && !close(word, head) && !full(gap).includes(word))).slice(0, 2);
  return {
    skill: pool.skill,
    tier,
    mechanic: 'pick',
    key: keyOf(pool.skill, `${full(gap)}|help`),
    item: full(gap),
    prompt: t(`Které vyjmenované slovo ti pomůže napsat „${gap.w}“?`, `Which listed word helps you to spell “${gap.w}”?`),
    spoken: t(`Které vyjmenované slovo ti pomůže napsat slovo ${full(gap)}?`, 'Which listed word helps you to spell this one?'),
    ...shuffleOptions(
      rng,
      { label: head },
      others.map((label) => ({ label, why: t(`„${capital(label)}“ a „${gap.w}“ nemají společný kořen ani podobný význam.`, `“${capital(label)}” and “${gap.w}” share neither the root nor the meaning.`) })),
    ),
    hints: [
      say('Příbuzná slova mají společný kořen a podobný význam.', 'Related words share their root and mean something similar.'),
      say(`Co „${gap.w}“ znamená? Které slovo na lampionech s tím má něco společného?`, `What does “${gap.w}” mean? Which word on the lanterns has something to do with it?`),
    ],
    solution: solution(gap),
  };
}

function swarm(pool: Pool, tier: Tier, rng: Rng, wish?: Wish): HuntTask {
  const words = pool.words(tier);
  const back = wished(pool, wish).filter((gap) => !gap.s && !gap.loose && fits(gap.w)).slice(0, 3);
  let { key, what, good, bad } = sort(rng, words, 4, 4);
  // Only a word that has to be caught is really asked for.
  const mine = sorts([...words, ...back]).filter((each) => each.good.length >= 4 && each.bad.length >= 4 && back.some((gap) => each.good.includes(gap)));
  if (mine.length > 0) ({ key, what, good, bad } = rng.pick(mine));
  const first = (gaps: readonly Gap[], howMany: number): Gap[] => [...back.filter((gap) => gaps.includes(gap)), ...rng.shuffle(gaps.filter((gap) => !back.includes(gap)))].slice(0, howMany);
  const goodOnes = first(good, 5);
  const badOnes = first(bad, 6);
  const by = new Map([...goodOnes, ...badOnes].map((gap) => [gap.w, gap]));
  const task = hunt(pool.skill, tier, rng, {
    key: `${key}|${full(goodOnes[0] as Gap)}`,
    prompt: t(`Chytej slova, do kterých patří ${what.cs}.`, `Catch the words that need ${what.en}.`),
    good: goodOnes.map(({ w }) => w),
    bad: badOnes.map(({ w }) => w),
    must: back.map(({ w }) => w),
    hints: (caught) => {
      const one = by.get(caught[0] as string) as Gap;
      const more = join(belongs(one), t('Hledej další taková.', 'Look for more like it.'));
      const pair = t(`Když místo „${one.w}“ řekneš „${heardIn(one)}“, písmeno dobře uslyšíš. Zkus to se všemi.`, `When you say “${heardIn(one)}” instead of “${one.w}”, you can hear the letter well. Try it with all of them.`);
      return [ONE_BY_ONE[LISTED.includes(one.rule) ? 'listed' : 'other'], { text: one.rule === 'pair' ? pair : more }];
    },
    solution: (caught) => {
      const list = caught.map((w) => full(by.get(w) as Gap)).join(', ');
      return say(`${capital(what.cs)} patří do slov: ${list}.`, `${capital(what.en)} belongs into these words: ${list}.`);
    },
  });
  return { ...task, items: task.items.map((item) => ({ ...item, item: full(by.get(item.label) as Gap) })) };
}

function ask(pool: Pool, tier: Tier, mechanic: Mechanic, rng: Rng, wish?: Wish): Task {
  const back = wished(pool, wish)[0];
  const word = (): Gap => back ?? draw(rng, tier === 3 && chance(rng, 0.65) ? pool.sentences : pool.words(tier));
  if (mechanic === 'tunnel') return tunnel(pool, tier, rng, word());
  if (mechanic === 'hunt') return swarm(pool, tier, rng, wish);
  if (mechanic !== 'pick') return unsupported(pool.skill, mechanic);
  if (back) return letter(pool, tier, rng, back);
  const kind = weighted(rng, [['letter', tier === 3 ? 6 : 5], ['which', 3], ['helper', pool !== LETTERS && tier === 2 ? 3 : 0]] as const);
  return kind === 'letter' ? letter(pool, tier, rng, word()) : kind === 'which' ? which(pool, tier, rng) : helper(pool, tier, rng);
}

export const first: Generator = (tier, mechanic, rng, wish) => ask(FIRST, tier, mechanic, rng, wish);
export const second: Generator = (tier, mechanic, rng, wish) => ask(SECOND, tier, mechanic, rng, wish);
export const letters: Generator = (tier, mechanic, rng, wish) => ask(LETTERS, tier, mechanic, rng, wish);
