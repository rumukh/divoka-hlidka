import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

import { Random } from '../../src/core/rng';
import { SKILL_INFO, TIERS } from '../../src/learn/curriculum';
import { GENERATORS } from '../../src/learn/generators';
import { PAGES, POST_PAGES, pageOf } from '../../src/learn/pages';
import { CAPITALS_SPOKEN } from '../../src/learn/post-words';
import type { PickTask, Task, Text } from '../../src/learn/types';
import { WORDS, full } from '../../src/learn/words';
import { CZECH, checkFigure, checkText, draw, each, explanations, must, whys } from './checks';
import type { Combination } from './checks';
import { judgePost } from './judge-post';
import { READER, reader } from './second-reader';
import { plain } from './truth';

/**
 * Czech tasks are made of material that somebody wrote, so they are judged by somebody else: another AI
 * model answered every gap, family, meaning, word class and page question without seeing our key
 * (tools/czech/blind.mjs). Its answers are the second opinion here; judge-post.ts knows what is new in world 2.
 */

vi.setConfig({ testTimeout: 60_000 });
const SEEDS = 250;
const name = ({ skill, tier, mechanic }: Combination): string => `${skill}, tier ${tier}, ${mechanic}`;

/** The gapped word or sentence on the card. */
const onPaper = (task: Task): string => (task.figure?.kind === 'paper' ? (task.figure.lines[0] as string) : '');
const missing = (gap: string): string => reader(gap.includes(' ') ? `sentence/${gap}` : `word/${gap}`) as string;
const quoted = (text: string): string[] => [...plain(text).matchAll(/„([^“]+)“/g)].map(([, inside]) => inside as string);
const KIND: Record<string, string> = {
  'podstatné jméno': 'noun', 'podstatná jména': 'noun', 'přídavné jméno': 'adj', 'přídavná jména': 'adj', zájmeno: 'pron', zájmena: 'pron', číslovka: 'num', číslovky: 'num',
  sloveso: 'verb', slovesa: 'verb', příslovce: 'adv', předložka: 'prep', předložky: 'prep', spojka: 'conj', spojky: 'conj', citoslovce: 'interj',
};
const kindOf = (task: Task, word: string): string => (task.figure ? reader(`marked/${onPaper(task).replace(/\*/g, '')}`) : reader(`kind/${word}`)) as string;

/** Which of the answers the second reader would take; `undefined` for a yes or no question. */
function judge(task: Task): { fits?: (label: string) => boolean; truth?: boolean } {
  const prompt = plain(task.prompt.cs);
  if (task.page) {
    const answer = reader(`${task.page.id}/${task.page.ask}`) as string;
    if (task.mechanic === 'tunnel') return { truth: answer === 'ANO' };
    const long = (label: string): string => plain((task as PickTask).options.find((option) => option.label === label)?.text?.cs ?? label);
    return { fits: (label) => long(label) === answer };
  }
  const post = judgePost(task);
  if (post) return post;
  switch (task.skill.split('.')[0]) {
    case 'spell': {
      if (task.mechanic === 'tunnel') return { truth: missing(onPaper(task)) === /patří „?(\p{L}+)“?\./u.exec(prompt)?.[1] };
      if (/Které písmeno chybí/.test(prompt)) return { fits: (label) => label === missing(onPaper(task)) };
      const wanted = /patří ([^?.]+)[?.]/.exec(prompt)?.[1]?.split(' nebo ');
      if (wanted) return { fits: (label) => wanted.includes(missing(label)) };
      // "Which listed word helps with …"
      const word = full(WORDS.spelled.find(({ w }) => w === quoted(prompt)[0])!);
      return { fits: (label) => reader(`listed/${word}`) === label };
    }
    case 'words': {
      const [first, second] = quoted(prompt) as [string, string];
      if (task.skill === 'words.family') {
        const family = reader(`family/${first}`) as string[];
        if (task.mechanic === 'tunnel') return { truth: family.includes(second) };
        return { fits: (label) => family.includes(label) !== /není příbuzné/.test(prompt) };
      }
      if (/^Opak|je opak/.test(prompt)) return task.mechanic === 'tunnel' ? { truth: reader(`opposite/${first}`) === second } : { fits: (label) => reader(`opposite/${first}`) === label };
      if (/znamen/.test(prompt)) return task.mechanic === 'tunnel' ? { truth: reader(`same/${first}`) === second } : { fits: (label) => reader(`same/${first}`) === label };
      const members = (group: string): string[] => reader(`group/${group}`) as string[];
      if (/^Slovo .* patří mezi/.test(prompt)) return { truth: members(task.item as string).includes(first) };
      if (/^Chytej/.test(prompt)) return { fits: (label) => members(task.item as string).includes(label) };
      if (/nepatří/.test(prompt)) return { fits: (label) => !members(task.item as string).includes(label) };
      const three = (/zahrnuje slova (.+)\?/.exec(prompt)?.[1] as string).split(/, | a /);
      return { fits: (label) => three.every((word) => members(label).includes(word)) };
    }
    default: {
      const asked = Object.keys(KIND).find((kind) => prompt.endsWith(` ${kind}.`) || prompt.endsWith(` ${kind}?`));
      if (task.mechanic === 'tunnel') return { truth: kindOf(task, quoted(prompt)[0] as string) === KIND[asked as string] };
      if (task.mechanic === 'gates') return { fits: (label) => KIND[label] === kindOf(task, quoted(prompt)[0] as string) };
      return { fits: (label) => reader(`kind/${label}`) === KIND[asked as string] };
    }
  }
}

const labels = (task: Task): string[] => (task.mechanic === 'pick' || task.mechanic === 'gates' ? task.options.map(({ label }) => label) : task.mechanic === 'hunt' ? task.items.map(({ label }) => label) : []);
/** Everything she can read before she has answered. */
const visible = (task: Task): string[] => [task.prompt.cs, onPaper(task), ...labels(task), ...task.hints.flatMap(({ text, figure }) => [text.cs, ...(figure?.kind === 'paper' ? figure.lines : [])]), ...whys(task).map(({ cs }) => cs)];

function checkCzech(task: Task, { skill, tier, mechanic }: Combination): void {
  must(task.skill === skill && task.tier === tier && task.mechanic === mechanic, 'not what was asked for');
  must(task.key.startsWith(`${skill}|`), `key ${task.key}`);
  const texts: Text[] = [task.prompt, ...(task.spoken ? [task.spoken] : []), ...explanations(task).map(({ text }) => text), ...whys(task), ...('options' in task ? task.options.flatMap(({ text }) => (text ? [text] : [])) : [])];
  texts.forEach(checkText);
  must(task.prompt.cs.length <= 92 && /[.?!…]$/.test(task.prompt.cs), `prompt "${task.prompt.cs}"`);
  must(task.hints.length >= 1 && task.hints.length <= 2, 'hints');
  for (const { text, figure, look } of explanations(task)) {
    must(text.cs.length <= 130, `long explanation: "${text.cs}"`);
    if (figure) checkFigure(figure);
    if (look) must(look.length > 0 && look.every((at) => at in (pageOf(task.page?.id as string)?.text ?? [])), `sentences ${look.join()}`);
  }
  for (const { cs } of whys(task)) must(cs.length <= 110, `long why: "${cs}"`);
  if (task.figure) checkFigure(task.figure);
  // A gap can only be read aloud when the voice is told the word.
  if (/_/.test(`${task.prompt.cs}${onPaper(task)}`)) must(task.spoken !== undefined, 'nothing to say for the gap');

  if (task.mechanic === 'pick' || task.mechanic === 'gates') {
    must(task.options.length >= 3 && task.options.length <= (mechanic === 'gates' ? 3 : 4), `${task.options.length} options`);
    must(new Set(labels(task)).size === task.options.length, 'options repeat');
    task.options.forEach(({ label, text, why }, i) => {
      must(label.length > 0 && label.length <= (mechanic === 'gates' ? 15 : 9), `label "${label}"`);
      must((why === undefined) === (i === task.correct), 'every wrong option needs a reason, the right one none');
      if (text) must(text.cs.length <= 40, `long answer "${text.cs}"`);
    });
  }
  if (task.mechanic === 'hunt') {
    must(task.items.length >= 8 && task.items.length <= 9, `${task.items.length} items`);
    const good = task.items.filter((item) => item.good).length;
    must(good >= 3 && good <= 5, `${good} good items`);
    must(new Set(labels(task)).size === task.items.length, 'items repeat');
    for (const label of labels(task)) must(label.length <= 9, `long label "${label}"`);
  }
  if (SKILL_INFO[skill].words) must(task.item !== undefined || task.mechanic === 'hunt', 'the learner cannot bring it back');
}

/** Gaps in which the other letter makes a word as well: "vír" is no mistake, it only means something else. */
const ALL_GAPS = [...WORDS.spelled, ...WORDS.sentences];
const TWINS = new Set(ALL_GAPS.filter(({ w, l }) => ALL_GAPS.some((other) => other.w.toLowerCase() === w.toLowerCase() && other.l !== l)).map(({ w }) => w.toLowerCase()));
/** All ways to write what stands in the gap that would be a mistake. */
const mistakes = (w: string, right: string): string[] => (TWINS.has(w.toLowerCase()) ? [] : /^[iíyý]$/.test(right) ? ['i', 'í', 'y', 'ý'] : /^[uúů]$/.test(right) ? ['u', 'ú', 'ů'] : []).filter((l) => l !== right).map((l) => w.replace('_', l));
const wordsOf = (text: string): string[] => plain(text).replace(/\*/g, '').match(/[\p{L}_]+/gu) ?? [];

describe.each(CZECH.map((combination) => [name(combination), combination] as const))('%s', (_, combination) => {
  const { skill, tier, mechanic } = combination;
  const tasks = draw(combination, SEEDS);

  it('keeps the contract and the writing rules', () => {
    each(tasks, (task) => checkCzech(task, combination));
  });

  it('is answered in the same way by the second reader', () => {
    each(tasks, (task) => {
      const { fits, truth } = judge(task);
      if (task.mechanic === 'tunnel') expect(task.truth).toBe(truth);
      else if (task.mechanic === 'hunt') expect(task.items.map(({ label }) => fits!(label))).toEqual(task.items.map(({ good }) => good));
      else if (task.mechanic === 'pick' || task.mechanic === 'gates') expect(task.options.map(({ label }) => fits!(label))).toEqual(task.options.map((_, i) => i === task.correct));
    });
  });

  it('is varied, balanced and repeatable', () => {
    expect(new Set(tasks.slice(0, 60).map(({ key }) => key)).size).toBeGreaterThanOrEqual(skill.startsWith('read.') ? 8 : 12);
    expect(GENERATORS[skill](tier, mechanic, new Random(`${skill}/${tier}/${mechanic}/0`))).toEqual(tasks[0]);
    if (mechanic === 'tunnel') expect(Math.abs(tasks.filter((task) => task.mechanic === 'tunnel' && task.truth).length / SEEDS - 0.5)).toBeLessThan(0.12);
    const shuffled = tasks.filter((task): task is PickTask => 'options' in task && task.options.length === 3 && !/^[uúů]$/.test(task.options[0]?.label ?? ''));
    if (shuffled.length > 100) for (const place of [0, 1, 2]) expect(shuffled.filter(({ correct }) => correct === place).length / shuffled.length).toBeGreaterThan(0.22);
  });

  if (skill === 'spell.first' || skill === 'spell.second') {
    it('asks for i as often as for y', () => {
      const single = tasks.filter((task) => /_/.test(onPaper(task)));
      if (single.length === 0) return;
      const y = single.filter((task) => /[yý]/.test(missing(onPaper(task)))).length / single.length;
      expect(Math.abs(y - 0.5)).toBeLessThan(0.12);
    });
  }

  if (skill === 'spell.capitals') {
    it('shows neither a misspelled word nor the word that is asked for', () => {
      each(tasks, (task) => {
        const seen = visible(task).flatMap(wordsOf).map((word) => word.toLowerCase());
        const gaps = [onPaper(task), ...labels(task)].flatMap(wordsOf).filter((word) => word.includes('_'));
        for (const [gap, whole] of CAPITALS_SPOKEN) if (gaps.includes(gap)) must(!seen.includes(whole.toLowerCase()), `"${whole}" is shown before the answer`);
      });
    });

    it('needs a capital letter as often as a small one', () => {
      const letters = tasks.flatMap((task) => (task.mechanic === 'pick' && onPaper(task) ? (task.options[task.correct]?.label.split(', ') as string[]) : []));
      if (letters.length > 0) expect(Math.abs(letters.filter((letter) => letter !== letter.toLowerCase()).length / letters.length - 0.5)).toBeLessThan(0.12);
    });
  } else if (skill.startsWith('spell.')) {
    it('shows neither a misspelled word nor the word that is asked for', () => {
      each(tasks, (task) => {
        const seen = visible(task).flatMap(wordsOf).map((word) => word.toLowerCase());
        const gaps = [onPaper(task), ...labels(task), ...quoted(task.prompt.cs)].flatMap(wordsOf).filter((word) => word.includes('_'));
        for (const gap of gaps) {
          const whole = onPaper(task).includes(gap) && onPaper(task).includes(' ') ? missing(onPaper(task)) : missing(gap);
          for (const wrong of mistakes(gap, whole)) must(!seen.includes(wrong.toLowerCase()), `"${wrong}" is a mistake, and it is shown`);
          if (gap.length > 2) must(!seen.includes(gap.replace('_', whole).toLowerCase()), `"${gap}" is shown whole before the answer`);
        }
      });
    });
  }
});

describe('words that went wrong', () => {
  /** All words of a task that can go wrong, and those that a right answer has shown. */
  const words = (task: Task): string[] => [task.item, ...('options' in task ? task.options.map(({ item }) => item) : []), ...(task.mechanic === 'hunt' ? task.items.map(({ item }) => item) : [])].filter((word) => word !== undefined);
  const asked = (task: Task): string[] => [task.item, ...('options' in task ? [task.options[task.correct]?.item] : []), ...(task.mechanic === 'hunt' ? task.items.filter(({ good }) => good).map(({ item }) => item) : [])].filter((word) => word !== undefined);

  it.each([...new Set(CZECH.map(({ skill }) => skill))].filter((skill) => SKILL_INFO[skill].words))('%s: every one of them can come back at every tier, and the second reader agrees', (skill) => {
    const ways = CZECH.filter((way) => way.skill === skill);
    for (const word of new Set(ways.flatMap((way) => draw(way, SEEDS)).flatMap(words))) {
      for (const tier of TIERS) {
        const back = ways.filter((way) => way.tier === tier).flatMap(({ mechanic }) => {
          const task = GENERATORS[skill](tier, mechanic, new Random(`${word} ${tier} ${mechanic}`), { items: ['unknown', word] });
          return asked(task).includes(word) ? [task] : [];
        });
        // A word out of a sentence needs its sentence, which does not fit on a lantern. All others can be asked with lanterns.
        must(back.some(({ mechanic, figure }) => mechanic === 'pick' || (skill === 'grammar.kinds' && figure !== undefined)), `"${word}" cannot come back at tier ${tier}`);
        each(back, (task) => {
          const { fits, truth } = judge(task);
          if (task.mechanic === 'tunnel') must(task.truth === truth, 'the second reader says something else');
          else if (task.mechanic === 'hunt') must(task.items.every(({ label, good }) => fits!(label) === good), 'the second reader says something else');
          else if ('options' in task) must(task.options.every(({ label }, i) => fits!(label) === (i === task.correct)), 'the second reader says something else');
        });
      }
    }
  });

  it('are never wrong answers where they fit: a cherry is a fruit and a tree', () => {
    for (const group of WORDS.groups.filter(({ also }) => also)) {
      for (let i = 0; i < 400; i++) {
        const task = GENERATORS['words.meaning'](2, 'hunt', new Random(`${group.name}${i}`), { items: [group.name] });
        if (task.mechanic === 'hunt') must(!task.items.some(({ label }) => group.also?.includes(label)), `${task.prompt.cs} ${JSON.stringify(task.items)}`);
      }
    }
    const three = Array.from({ length: 3000 }, (_, i) => GENERATORS['words.meaning'](3, 'gates', new Random(`over${i}`), { items: ['ovoce'] })).filter((task) => /třešeň|švestka|hruška/.test(task.prompt.cs));
    expect(three.length).toBeGreaterThan(100);
    each(three, (task) => must('options' in task && !task.options.some(({ label }) => label === 'strom'), 'a tree would be right, too'));
  });

  it('are never wrong answers where they can be of that class as well: "Na, tady máš!", "Tři mrkev!"', () => {
    const also: Readonly<Record<string, RegExp>> = { na: /citoslovce/, ale: /citoslovce/, tři: /sloves/, mezi: /podstatn/ };
    for (const way of CZECH.filter(({ skill }) => skill === 'grammar.kinds')) {
      each(draw(way, 1500), (task) => {
        const prompt = plain(task.prompt.cs);
        // Either a class is asked for and words are the answers, or the other way round. A sentence makes it clear.
        const pairs = way.mechanic === 'pick' || way.mechanic === 'hunt' ? labels(task).map((word) => [word, prompt]) : task.figure ? [] : [prompt, ...labels(task)].map((kind) => [quoted(prompt)[0] as string, kind]);
        for (const [word, kind] of pairs) must(!also[word as string]?.test(kind as string), `${prompt} ${labels(task).join(' ')}`);
      });
    }
  });
});

/** The pages of world 1 and the letters of world 2: how many of each tier, and how many sentences they may have. */
const TEXTS = [
  { name: 'the pages of the Kniha nocí', pages: PAGES, file: 'pages', tiers: [8, 8, 8], sentences: [3, 9] },
  { name: 'the letters', pages: POST_PAGES, file: 'letters', tiers: [8, 7, 5], sentences: [4, 8] },
] as const;

describe.each(TEXTS)('$name', ({ pages, file, tiers, sentences: [fewest, most] }) => {
  it('have three statements, a question about a word and two about the whole', () => {
    for (const page of pages) {
      expect(page.asks.map(({ skill, mechanic, word }) => `${skill} ${mechanic}${word ? ' word' : ''}`)).toEqual([...Array<string>(3).fill('read.facts tunnel'), 'read.facts pick word', 'read.whole pick', 'read.whole pick']);
      const text = page.text.join(' ');
      // More would not fit next to the tunnels on a small screen.
      expect(text.length, page.id).toBeLessThanOrEqual([200, 290, 350][page.tier - 1] as number);
      expect(page.text.length, page.id).toBeGreaterThanOrEqual(fewest);
      expect(page.text.length, page.id).toBeLessThanOrEqual(most);
      checkText(page.title);
      for (const sentence of page.text) checkText({ cs: sentence, en: 'Czech only.' });
      for (const { at, word } of page.asks) {
        expect(at.every((i) => i in page.text)).toBe(true);
        if (word) expect(page.text[at[0] as number], `${page.id}: the word that is asked for`).toMatch(new RegExp(`(^|[^\\p{L}])${word.of}([^\\p{L}]|$)`, 'u'));
      }
    }
    expect(TIERS.map((tier) => pages.filter((page) => page.tier === tier).length)).toEqual(tiers);
    expect(pages.map(({ tier }) => tier)).toEqual([...pages.map(({ tier }) => tier)].sort());
  });

  it('ask nothing that the second reader answers in another way', () => {
    for (const page of pages) {
      page.asks.forEach(({ skill, mechanic }, i) => {
        const asked = page.asks.flatMap((_, at) => (at === i ? [] : [at]));
        const task = GENERATORS[skill](page.tier, mechanic, new Random(`${page.id} ${i}`), { page: page.id, asked });
        each([task], () => {
          must(task.page?.ask === i, 'another question');
          checkCzech(task, { skill, tier: page.tier, mechanic });
          const { fits, truth } = judge(task);
          must(task.mechanic === 'tunnel' ? task.truth === truth : 'options' in task && task.options.every(({ label }, at) => fits!(label) === (at === task.correct)), 'the second reader says something else');
        });
      });
    }
  });

  it('have been read by the second reader in just this version', () => {
    type Source = { id: string; text: string[]; facts: { cs: string }[]; word: { of: string; answers: string[] }; whole: { cs: string; answers: string[][] }[] };
    const source = JSON.parse(readFileSync(new URL(`../../content/${file}.json`, import.meta.url), 'utf8')) as { pages: Source[] };
    for (const { id, text, facts, word, whole } of source.pages) {
      const all = [...text, ...facts.map(({ cs }) => cs), word.of, ...word.answers, ...whole.flatMap(({ cs, answers }) => [cs, ...answers.map(([answer]) => answer as string)])];
      let h = 2166136261;
      for (const c of all.join('|')) h = Math.imul(h ^ (c.codePointAt(0) as number), 16777619);
      expect((h >>> 0).toString(16).padStart(8, '0'), `${id} has changed: let somebody read it again (tools/czech/blind.mjs)`).toBe(READER.versions[id]);
    }
  });

  it('do not give the right answer away by its length', () => {
    const asks = pages.flatMap(({ asks: all }) => all.filter(({ answers }) => answers));
    const longest = asks.filter(({ answers }) => answers!.slice(1).every((answer) => (answer as { text: Text }).text.cs.length < (answers![0] as Text).cs.length)).length;
    expect(longest / asks.length).toBeLessThan(0.55);
  });

  it('say NO only where it can be found out: a sentence decides, or nothing in the text does', () => {
    for (const page of pages) for (const { mechanic, at, text, truth } of page.asks) if (at.length === 0) expect([mechanic, truth, /^V textu se píše/.test(plain(text.cs))], page.id).toEqual(['tunnel', false, true]);
  });
});

describe('the letters', () => {
  it('say YES as often as NO, also about what the text tells', () => {
    const facts = POST_PAGES.flatMap(({ asks }) => asks.filter(({ mechanic }) => mechanic === 'tunnel'));
    expect(Math.abs(facts.filter(({ truth }) => truth).length / facts.length - 0.5)).toBeLessThan(0.1);
    expect(new Set(facts.filter(({ text }) => /^V textu se píše/.test(plain(text.cs))).map(({ truth }) => truth)).size).toBe(2);
  });

  it('do not tell for whom the last letter of the story is', () => {
    for (const { id, text } of POST_PAGES) expect(text.join(' '), id).not.toMatch(/Nimrodovi|pro Nimroda|(?:Milý|Vážený) Nimrode/);
  });

  it('are what is read in world 2, and pages in world 1', () => {
    for (const [world, pages] of [[1, PAGES], [2, POST_PAGES]] as const) {
      const found = Array.from({ length: 200 }, (_, i) => GENERATORS['read.whole'](1, 'pick', new Random(`${world} ${i}`), { world }).page?.id);
      expect(new Set(found)).toEqual(new Set(pages.filter(({ tier }) => tier === 1).map(({ id }) => id)));
    }
  });
});
