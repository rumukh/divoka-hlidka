/**
 * Questions about a page of the Kniha nocí or a letter of world 2. Several tasks in a row can ask about the same page; the
 * learner says which page lies open and what has been asked about it.
 */

import { pageOf, pagesOf } from '../pages';
import type { Ask, Page } from '../pages';
import type { Explanation, Generator, Mechanic, Rng, SkillId, Task, Tier, Wish } from '../types';
import { keyOf, say, shuffleOptions, t, unsupported, verdict } from './kit';

/** Names of the long answers: they stand on the card, the lanterns carry only the letter. */
const LETTERS = ['A', 'B', 'C'];

const STATEMENT = say('Přečti si text ještě jednou, větu po větě. Která věta o tom mluví?', 'Read the text once more, one sentence after another. Which one is about this?');
const WORD = say('Dosaď slova z lampionů jedno po druhém do věty. Se kterým se smysl nezmění?', 'Put the words from the lanterns into the sentence, one after another. Which one keeps the meaning?');
/** How to go about a question on the whole text; the first that fits the question is taken. */
const WHOLE: readonly (readonly [RegExp, Explanation])[] = [
  [/nadpis/, say('Nadpis se má hodit k celému textu, ne jen k jedné větě.', 'A title should suit the whole text, not just one sentence.')],
  [/^Proč/, say('Hledej důvod. Bývá v sousední větě nebo za slovy protože, aby, proto.', 'Look for the reason. It is often in the next sentence, or behind words such as protože, aby, proto.')],
  [/nejdřív|naposled|^Kdy|hned po/, say('Projdi si text znovu a ukazuj si prstem, jak šly věci po sobě.', 'Go through the text again and point with your finger at what happened, one thing after another.')],
  [/^Komu |^Kdo (?:je asi|koho|.*(?:napsal|poslal))/, say('Kdo komu píše? Napoví oslovení, podpis, nebo to, o čem se v dopise mluví.', 'Who writes to whom? The greeting, the name at the end or what the letter tells will help.')],
  [/učí|poučení|hlavně|celý text|tento text|Jaký text/, say('Jedna věta nestačí. Co mají všechny věty společného?', 'One sentence is not enough. What do all the sentences have in common?')],
  [/./, say('Najdi v textu místo, kde se o tom píše. Teprve potom vybírej.', 'Find the place in the text that is about this. Only then choose.')],
];
const wayTo = (ask: Ask): Explanation => (ask.mechanic === 'tunnel' ? STATEMENT : ask.word ? WORD : (WHOLE.find(([question]) => question.test(ask.text.cs.replace(/\u00a0/g, ' ')))?.[1] as Explanation));

function hints(ask: Ask): Explanation[] {
  if (ask.at.length === 0) return [say('Přečti si text ještě jednou, větu po větě. Píše se to v některé?', 'Read the text once more, one sentence after another. Does any of them say this?')];
  const look = say(ask.at.length > 1 ? 'Rozhodují označené věty. Přečti si je pomalu.' : 'Rozhoduje označená věta. Přečti si ji pomalu.', ask.at.length > 1 ? 'The marked sentences decide it. Read them slowly.' : 'The marked sentence decides it. Read it slowly.');
  return [wayTo(ask), { ...look, look: ask.at }];
}

/** What has not been asked comes first, then what was asked longest ago. */
function choose(page: Page, skill: SkillId, mechanic: Mechanic, rng: Rng, asked: readonly number[]): number {
  const fits = page.asks.flatMap((ask, i) => (ask.skill === skill && ask.mechanic === mechanic ? [i] : []));
  if (fits.length === 0) unsupported(skill, mechanic);
  const open = fits.filter((i) => !asked.includes(i));
  return open.length > 0 ? rng.pick(open) : (asked.find((i) => fits.includes(i)) as number);
}

function question(skill: 'read.facts' | 'read.whole', tier: Tier, mechanic: Mechanic, rng: Rng, wish: Wish = {}): Task {
  const page = (wish.page === undefined ? undefined : pageOf(wish.page)) ?? rng.pick(pagesOf(wish.world ?? 1).filter((each) => each.tier === tier));
  const at = choose(page, skill, mechanic, rng, wish.asked ?? []);
  const ask = page.asks[at] as Ask;
  const solution: Explanation = { text: ask.why, ...(ask.at.length > 0 ? { look: ask.at } : {}) };
  const base = { skill, tier: page.tier, key: keyOf(skill, `${page.id}|${at}`), prompt: ask.text, hints: hints(ask), page: { id: page.id, ask: at } };
  if (ask.mechanic === 'tunnel') return { ...base, mechanic: 'tunnel', truth: ask.truth === true, solution: verdict(solution, ask.truth === true) };
  if (ask.word) {
    const { of, answers } = ask.word;
    const [right, ...wrong] = answers as [string, ...string[]];
    return {
      ...base,
      mechanic: 'pick',
      ...shuffleOptions(
        rng,
        { label: right },
        wrong.map((label) => ({ label, why: t(`Dej „${label}“ do věty místo „${of}“. Říká věta pořád totéž?`, `Put “${label}” into the sentence instead of “${of}”. Does it still say the same?`) })),
      ),
      solution,
    };
  }
  const [right, ...wrong] = ask.answers as NonNullable<Ask['answers']>;
  const { options, correct } = shuffleOptions(rng, { label: '', text: right }, wrong.map(({ text, why }) => ({ label: '', text, why })));
  return { ...base, mechanic: 'pick', options: options.map((option, i) => ({ ...option, label: LETTERS[i] as string })), correct, solution };
}

export const facts: Generator = (tier, mechanic, rng, wish) => question('read.facts', tier, mechanic, rng, wish);
export const whole: Generator = (tier, mechanic, rng, wish) => question('read.whole', tier, mechanic, rng, wish);
