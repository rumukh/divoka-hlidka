/**
 * What words have in common: the same root (word families), the opposite or the same meaning, and the
 * general word above them. Every wrong answer is a trap of its own: it looks alike, belongs to the same
 * place, or goes only halfway to the opposite.
 */

import type { Explanation, Generator, HuntTask, Mechanic, Option, PickTask, Rng, SkillId, Task, Text, Tier, TunnelTask, Wish } from '../types';
import { WORDS, fits } from '../words';
import type { Family, Group, Triple } from '../words';
import { capital, chance, hunt, keyOf, say, shuffleOptions, t, unsupported, verdict, weighted } from './kit';
import { paper } from './spell';

const plain = (marked: string): string => marked.replace(/\*/g, '');
const rootIn = (marked: string): string => /\*(.+)\*/.exec(marked)?.[1] ?? '';

/** A word that went wrong some days ago, else any one. */
const pickOne = <T>(rng: Rng, all: readonly T[], word: (item: T) => string, wish: Wish | undefined): T => (wish?.items ?? []).flatMap((each) => all.find((item) => word(item) === each) ?? [])[0] ?? rng.pick(all);

/** The question that lanterns and gates have in common. */
interface Question {
  skill: SkillId;
  tier: Tier;
  key: string;
  item: string;
  prompt: Text;
  right: string;
  wrong: Option[];
  hints: Explanation[];
  solution: Explanation;
}

const choice = (rng: Rng, mechanic: 'pick' | 'gates', { right, wrong, key, ...rest }: Question): PickTask => ({ ...rest, key: keyOf(rest.skill, key), mechanic, ...shuffleOptions(rng, { label: right }, wrong) });

// ---------------------------------------------------------------------------------------------
// Word families
// ---------------------------------------------------------------------------------------------

const RELATED = say('Příbuzná slova mají společný kořen a jejich význam spolu souvisí.', 'Related words share their root, and their meanings have something in common.');

const onlyNear = (word: string, family: Family): Text => t(`„${capital(word)}“ s tím jen souvisí. Společný kořen se slovem „${family.word}“ nemá.`, `“${capital(word)}” only has to do with it. It does not share a root with “${family.word}”.`);
const onlyLike = (word: string, family: Family): Text => t(`„${capital(word)}“ zní podobně jako „${family.word}“, ale znamená něco úplně jiného.`, `“${capital(word)}” sounds like “${family.word}”, but it means something quite different.`);

/** Shows the root in the word and in its relative; it may look a little different in both. */
function relatives(family: Family, marked: string): Explanation {
  const root = rootIn(marked);
  const word = plain(marked);
  const same = family.word.includes(root);
  const figure = paper(same ? family.word.replace(root, `*${root}*`) : family.word, marked);
  return same
    ? say(`„${capital(family.word)}“ a „${word}“ mají společný kořen „${root}“.`, `“${capital(family.word)}” and “${word}” share the root “${root}”.`, figure)
    : say(`„${capital(family.word)}“ a „${word}“ mají stejný kořen, jen se trochu změnil.`, `“${capital(family.word)}” and “${word}” have the same root, it has only changed a little.`, figure);
}

function familyTask(tier: Tier, mechanic: Mechanic, rng: Rng, wish?: Wish): Task {
  const skill = 'words.family';
  const family = pickOne(rng, WORDS.families, ({ word }) => word, wish);
  const kin = rng.shuffle(family.kin.filter((each) => fits(plain(each))));
  const relative = kin[0] as string;
  const example = say('Takhle vypadá jedno příbuzné slovo. Kořen je označený.', 'This is what one of the relatives looks like. Its root is marked.', paper(kin.at(-1) as string));
  const base = { skill, tier, item: family.word } as const;

  if (mechanic === 'hunt') {
    const task = hunt(skill, tier, rng, {
      key: family.word,
      prompt: t(`Chytej slova příbuzná se slovem „${family.word}“.`, `Catch the words related to “${family.word}”.`),
      good: kin.map(plain),
      bad: [...family.like, ...family.far].filter(fits),
      hints: () => [RELATED, example],
      solution: (good) => ({ text: t(`Do rodiny patří: ${good.join(', ')}.`, `The family: ${good.join(', ')}.`), figure: paper(...kin.filter((each) => good.includes(plain(each)))) }),
    });
    return { ...task, item: family.word };
  }
  if (mechanic === 'tunnel') {
    const truth = chance(rng, 0.5);
    const strangers = tier === 1 ? family.far : family.like;
    const other = truth ? plain(relative) : rng.pick(strangers);
    const no = tier === 1 ? onlyNear(other, family) : onlyLike(other, family);
    const task: TunnelTask = {
      ...base,
      mechanic,
      key: keyOf(skill, `${family.word}|${other}`),
      prompt: t(`Slova „${family.word}“ a „${other}“ jsou příbuzná.`, `“${family.word}” and “${other}” are related.`),
      truth,
      hints: [RELATED, say(`Mají „${family.word}“ a „${other}“ společný kořen? A souvisí spolu i významem?`, `Do “${family.word}” and “${other}” share a root? And do their meanings belong together?`)],
      solution: verdict(truth ? relatives(family, relative) : { text: no }, truth),
    };
    return task;
  }
  if (mechanic !== 'pick' && mechanic !== 'gates') return unsupported(skill, mechanic);

  if (tier < 3) {
    const wrong = tier === 1 ? rng.shuffle(family.far.filter(fits)).slice(0, 2) : [...rng.shuffle(family.like.filter(fits)), ...rng.shuffle(family.far.filter(fits))].slice(0, 2);
    return choice(rng, mechanic, {
      ...base,
      key: `${family.word}|${plain(relative)}`,
      prompt: t(`Které slovo je příbuzné se slovem „${family.word}“?`, `Which word is related to “${family.word}”?`),
      right: plain(relative),
      wrong: wrong.map((word) => ({ label: word, why: family.like.includes(word) ? onlyLike(word, family) : onlyNear(word, family) })),
      hints: [RELATED, kin.length > 1 ? example : say(`Řekni si slovo „${family.word}“ pomalu a hledej ho v druhém slově.`, `Say “${family.word}” slowly and look for it in the other word.`)],
      solution: relatives(family, relative),
    });
  }
  // The odd one out: changed roots stay in the family, a word that looks alike does not.
  const stranger = rng.pick(family.like.filter(fits));
  const inside = kin.slice(0, mechanic === 'gates' ? 2 : Math.min(3, kin.length));
  return choice(rng, mechanic, {
    ...base,
    key: `${family.word}|${stranger}`,
    prompt: t(`Které slovo není příbuzné se slovem „${family.word}“?`, `Which word is not related to “${family.word}”?`),
    right: stranger,
    wrong: inside.map((each) => ({ label: plain(each), why: t(`„${capital(plain(each))}“ do rodiny patří. Kořen je „${rootIn(each)}“.`, `“${capital(plain(each))}” is in the family. The root is “${rootIn(each)}”.`) })),
    hints: [RELATED, say(`Kořen se může trochu změnit. Důležité je, co slovo znamená. Co má společného s „${family.word}“?`, `The root may change a little. What the word means is important. What does it have to do with “${family.word}”?`)],
    solution: { text: onlyLike(stranger, family), figure: paper(family.word, ...inside) },
  });
}

// ---------------------------------------------------------------------------------------------
// Meaning
// ---------------------------------------------------------------------------------------------

function pairTask(tier: Tier, mechanic: Mechanic, rng: Rng, list: readonly Triple[], opposite: boolean, wish?: Wish): Task {
  const skill = 'words.meaning';
  const { word, right, wrong } = pickOne(rng, list.filter((each) => [each.right, ...each.wrong].every(fits)), (each) => each.word, wish);
  const Word = capital(word);
  const hints = opposite
    ? [say('Opak je úplný protiklad, jako den a noc.', 'An opposite is the exact contrary, like day and night.'), say(`Zkus říct: „Buď ${word}, nebo…“ Které slovo sedí nejlépe?`, `Try to say “Buď ${word}, nebo…” (either… or…). Which word fits best?`)]
    : [say('Hledej slovo, které můžeš říct místo něj, a smysl se skoro nezmění.', 'Look for a word that you can say instead, and the meaning hardly changes.'), say(`Vymysli větu se slovem „${word}“ a zkoušej do ní dávat slova z nabídky.`, `Think of a sentence with “${word}” and try the other words in it.`)];
  const solution = opposite ? say(`Opak slova „${word}“ je „${right}“.`, `The opposite of “${word}” is “${right}”.`, paper(`${word} × ${right}`)) : say(`„${Word}“ a „${right}“ znamenají skoro totéž.`, `“${Word}” and “${right}” mean nearly the same.`, paper(`${word} = ${right}`));
  const base = { skill, tier, item: word } as const;
  const key = `${opposite ? 'x' : '='}|${word}`;

  if (mechanic === 'tunnel') {
    const truth = chance(rng, 0.5);
    const other = truth ? right : rng.pick(wrong);
    return {
      ...base,
      mechanic,
      key: keyOf(skill, key),
      prompt: opposite ? t(`Opak slova „${word}“ je „${other}“.`, `The opposite of “${word}” is “${other}”.`) : t(`Slova „${word}“ a „${other}“ znamenají skoro totéž.`, `“${word}” and “${other}” mean nearly the same.`),
      truth,
      hints: [
        hints[0] as Explanation,
        opposite
          ? say(`Zkus říct: „Buď ${word}, nebo ${other}.“ Dává to smysl?`, `Try to say “Buď ${word}, nebo ${other}” (either… or…). Does it make sense?`)
          : say(`Vymysli větu se slovem „${word}“ a dej místo něj „${other}“. Říká pořád totéž?`, `Think of a sentence with “${word}” and put “${other}” in its place. Does it still say the same?`),
      ],
      solution: verdict(solution, truth),
    };
  }
  if (mechanic !== 'pick' && mechanic !== 'gates') return unsupported(skill, mechanic);
  return choice(rng, mechanic, {
    ...base,
    key,
    prompt: opposite ? t(`Které slovo je opak slova „${word}“?`, `Which word is the opposite of “${word}”?`) : t(`Které slovo znamená skoro totéž jako „${word}“?`, `Which word means nearly the same as “${word}”?`),
    right,
    wrong: wrong.map((label) => ({
      label,
      why: opposite ? t(`„${capital(label)}“ není pravý opak. Co je úplně naopak?`, `“${capital(label)}” is not the real opposite. What is the exact contrary?`) : t(`„${capital(label)}“ znamená něco jiného. Zkus to slovo dát do věty místo „${word}“.`, `“${capital(label)}” means something else. Try it in a sentence instead of “${word}”.`),
    })),
    hints,
    solution,
  });
}

/** A cherry is a fruit, and a tree. */
const belongs = (word: string, group: Group): boolean => group.members.includes(word) || group.also?.includes(word) === true;

const listOf = (words: readonly string[]): { cs: string; en: string } => ({ cs: `${words.slice(0, -1).join(', ')} a ${words.at(-1) as string}`, en: `${words.slice(0, -1).join(', ')} and ${words.at(-1) as string}` });

function groupHunt(tier: Tier, rng: Rng, wish?: Wish): HuntTask {
  const group = pickOne(rng, WORDS.groups, ({ name }) => name, wish);
  const near = group.near.filter(fits);
  const others = WORDS.groups.filter((each) => each !== group && !each.loose);
  const strangers = rng.shuffle(others).slice(0, 4).map((each) => rng.pick(each.members.filter((word) => fits(word) && !belongs(word, group))));
  const task = hunt('words.meaning', tier, rng, {
    key: `hunt|${group.name}`,
    prompt: t(`Chytej ${group.catch}.`, `Catch: ${group.en}.`),
    good: group.members.filter(fits),
    bad: [...near, ...strangers].filter((word) => word !== group.name),
    hints: (_, bad) => {
      const trap = near.find((word) => bad.includes(word));
      return [
        say(`Ptej se u každého slova: patří mezi ${group.catch}?`, `Ask about every word: is it one of the ${group.en}?`),
        trap ? say(`Pozor na slovo „${trap}“. Vypadá, že tam patří, ale nepatří.`, `Be careful with “${trap}”. It looks as if it belongs there, but it does not.`) : say('Která slova by mohla být na jedné hromádce?', 'Which words could lie on one pile?'),
      ];
    },
    solution: (good) => say(`Mezi ${group.catch} patří ${listOf(good).cs}.`, `These are ${group.en}: ${listOf(good).en}.`),
  });
  return { ...task, item: group.name };
}

const GENERAL = WORDS.groups.filter((group) => !group.loose);

function groupTask(tier: Tier, mechanic: Mechanic, rng: Rng, wish?: Wish): Task {
  const skill = 'words.meaning';
  // Words about the weather have no general word above them: that one cannot be asked.
  const loose = WORDS.groups.some((each) => each.loose && wish?.items?.includes(each.name));
  const odd = mechanic === 'pick' && (loose || chance(rng, 0.5));
  const group = pickOne(rng, odd || (loose && mechanic === 'tunnel') ? WORDS.groups : GENERAL, ({ name }) => name, wish);
  const members = rng.shuffle(group.members.filter(fits));
  const base = { skill, tier, item: group.name } as const;
  const together = say('Co mají ta slova společného?', 'What do these words have in common?');

  if (mechanic === 'tunnel') {
    const truth = chance(rng, 0.5);
    const word = truth ? (members[0] as string) : rng.pick(group.near);
    return {
      ...base,
      mechanic,
      key: keyOf(skill, `in|${group.name}|${word}`),
      prompt: t(`Slovo „${word}“ patří mezi ${group.catch}.`, `“${word}” is one of the ${group.en}.`),
      truth,
      hints: [say(`Která slova mezi ${group.catch} určitě patří? Podobá se jim „${word}“?`, `Which words are certainly ${group.en}? Is “${word}” like them?`), say(`Jistě tam patří třeba „${members[1] as string}“.`, `“${members[1] as string}” is certainly one of them.`)],
      solution: verdict(
        truth ? say(`„${capital(word)}“ mezi ${group.catch} patří, stejně jako „${members[1] as string}“.`, `“${capital(word)}” is one of the ${group.en}, like “${members[1] as string}”.`) : say(`„${capital(word)}“ mezi ${group.catch} nepatří. Jen se podobá, nebo s tím souvisí.`, `“${capital(word)}” is not one of the ${group.en}. It is only like them or has to do with them.`),
        truth,
      ),
    };
  }
  if (mechanic !== 'pick' && mechanic !== 'gates') return unsupported(skill, mechanic);

  if (odd) {
    const stranger = rng.pick(group.near.filter(fits));
    const three = members.slice(0, 3);
    return choice(rng, mechanic, {
      ...base,
      key: `odd|${group.name}|${stranger}`,
      prompt: t('Které slovo mezi ostatní nepatří?', 'Which word does not belong with the others?'),
      right: stranger,
      wrong: three.map((label) => ({ label, why: t(`„${capital(label)}“ má s dvěma dalšími slovy něco společného. Co to je?`, `“${capital(label)}” has something in common with two of the others. What is it?`) })),
      hints: [say('Tři slova mají něco společného, čtvrté ne. Co je spojuje?', 'Three words have something in common, the fourth does not. What is it?'), say(`Tři z nich patří mezi ${group.catch}.`, `Three of them are ${group.en}.`)],
      solution: say(`${capital(listOf(three).cs)} patří mezi ${group.catch}. „${capital(stranger)}“ ne.`, `${capital(listOf(three).en)} are ${group.en}. “${capital(stranger)}” is not.`),
    });
  }
  const three = members.slice(0, 3);
  const wrong = rng.shuffle(GENERAL.filter((each) => each !== group && fits(each.name) && !three.some((word) => belongs(word, each)))).slice(0, 2);
  return choice(rng, mechanic, {
    ...base,
    key: `over|${group.name}|${three[0] as string}`,
    prompt: t(`Které slovo zahrnuje slova ${listOf(three).cs}?`, `Which general word covers ${listOf(three).en}?`),
    right: group.name,
    wrong: wrong.map((each) => ({ label: each.name, why: t(`Mezi ${each.catch} ta slova nepatří.`, `These words are not ${each.en}.`) })),
    hints: [together, say(`Dopověz větu: „${capital(three[0] as string)} je…“ Hodí se to i k ostatním slovům?`, `Finish the sentence “${capital(three[0] as string)} je…” (is a…). Does it fit the other words too?`)],
    solution: say(`${capital(listOf(three).cs)} patří mezi ${group.catch}.`, `${capital(listOf(three).en)} are ${group.en}.`),
  });
}

const meaningTask = (tier: Tier, mechanic: Mechanic, rng: Rng, wish?: Wish): Task => {
  if (mechanic === 'hunt') return groupHunt(tier, rng, wish);
  const opposite = (more?: Wish): Task => pairTask(tier, mechanic, rng, WORDS.opposites, true, more);
  const same = (more?: Wish): Task => pairTask(tier, mechanic, rng, WORDS.same, false, more);
  const group = (more?: Wish): Task => groupTask(tier, mechanic, rng, more);
  // A word that has to come back does so in a question of its own kind, whatever is new at this tier.
  for (const back of wish?.items ?? []) {
    const pairs = [{ list: WORDS.opposites, ask: opposite }, { list: WORDS.same, ask: same }].find(({ list }) => list.some(({ word }) => word === back));
    if (pairs) return pairs.ask({ items: [back] });
    if (WORDS.groups.some(({ name, loose }) => name === back && !(loose && mechanic === 'gates'))) return group({ items: [back] });
  }
  if (tier === 1) return opposite();
  if (tier === 2) return same();
  return weighted(rng, [[() => group(), 4], [() => same(), 1]] as const)();
};

export const family: Generator = familyTask;
export const meaning: Generator = meaningTask;
