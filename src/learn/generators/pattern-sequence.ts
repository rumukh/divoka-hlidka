/** pattern.sequence: how does the row of numbers go on? */

import { times } from '../czech';
import type { ChainTask, ExprFigure, Generator, Rng, Text, Tier } from '../types';
import { inWorld } from './cast';
import { chain, chance, expr, pose, say, slip, t, unsupported, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'pattern.sequence';

export const sequence: Generator = (tier, mechanic, rng, wish) => {
  if (mechanic === 'chain') return inWorld(wish, rows(tier, rng));
  if (mechanic === 'pick') return pose(SKILL, tier, mechanic, rng, next(tier, rng));
  return unsupported(SKILL, mechanic);
};

/** A rule and everything that is said about it. */
interface Rule {
  start: number;
  /** The member after `value`, which stands at `index` (the first is 0). */
  after: (value: number, index: number) => number;
  /** How many members a child must see to be sure. */
  seen: number;
  /** For rows with only three given numbers: names the rule when three are not enough. */
  told?: Text;
  /** Equations that uncover the jumps, with the jump missing. */
  gap: (from: number, to: number) => string;
  /** The guiding question. */
  look: Text;
  /** The rule in words, with the next computation: "Pokaždé + 3. Kolik je 14 + 3?" */
  name: (last: number, index: number) => Text;
  /** The computation of the next member: "14 + 3". */
  step: (last: number, index: number) => string;
  slips: (last: number, right: number, index: number) => (Slip | false)[];
  /** Short name for the key. */
  id: string;
}

const plus = (from: number, to: number): string => (to >= from ? `${from} + □ = ${to}` : `${from} − □ = ${to}`);
const jump = (by: number): string => (by < 0 ? `− ${-by}` : `+ ${by}`);

function steady(start: number, by: number): Rule {
  const up = by > 0;
  return {
    id: jump(by),
    start,
    after: (value) => value + by,
    seen: 4,
    gap: plus,
    look: t('O kolik se číslo pokaždé změní? Spočítej každý skok.', 'By how much does the number change every time? Work out each jump.'),
    name: (last) => t(`Pokaždé je to ${jump(by)}. Kolik je ${last} ${jump(by)}?`, `Every time it is ${jump(by)}. What is ${last} ${jump(by)}?`),
    step: (last) => `${last} ${jump(by)}`,
    slips: (last, right) => [
      slip(last - by, up ? 'Řada roste, další číslo musí být větší.' : 'Řada klesá, další číslo musí být menší.', up ? 'The row is growing, so the next number must be bigger.' : 'The row is falling, so the next number must be smaller.'),
      slip(right + by, 'Tady se jedno číslo přeskočilo.', 'One number was skipped here.'),
      slip(right + 1, `Skok je pokaždé stejný: ${jump(by)}.`, `The jump is always the same: ${jump(by)}.`),
      slip(right - 1, `Skok je pokaždé stejný: ${jump(by)}.`, `The jump is always the same: ${jump(by)}.`),
      up
        ? slip(right + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.')
        : slip(right - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
  };
}

function doubling(start: number): Rule {
  return {
    id: '·2',
    start,
    after: (value) => value * 2,
    seen: 4,
    told: t('Každé číslo je dvakrát větší než to před ním. Leť dál!', 'Every number is twice the one before. Fly on!'),
    gap: (from, to) => `${from} · □ = ${to}`,
    look: t('Skoky nejsou stejné. Kolikrát se číslo pokaždé zvětší?', 'The jumps are not equal. How many times bigger does the number get?'),
    name: (last) => t(`Číslo se pokaždé zdvojnásobí. Kolik je 2 · ${last}?`, `The number doubles every time. What is 2 · ${last}?`),
    step: (last) => `2 · ${last}`,
    slips: (last, right) => [
      slip(last + last / 2, `Skok se neopakuje. Číslo se pokaždé ${times(2)} zvětší.`, 'The jump does not repeat. The number doubles every time.'),
      slip(right + 2, `Přepočítej ještě jednou 2 · ${last}.`, `Work out 2 · ${last} again.`),
      slip(last + 2, 'Nepřičítá se 2, ale násobí dvěma.', 'It is not plus 2 but times 2.'),
      slip(right - 2, `Přepočítej ještě jednou 2 · ${last}.`, `Work out 2 · ${last} again.`),
      slip(right + last, 'Tohle už je třikrát tolik, ne dvakrát.', 'That is three times as much, not twice.'),
    ],
  };
}

function halving(start: number): Rule {
  return {
    id: ':2',
    start,
    after: (value) => value / 2,
    seen: 4,
    told: t('Pokaždé zůstane jen polovina. Leť dál!', 'Only half is left every time. Fly on!'),
    gap: (from, to) => `${from} : □ = ${to}`,
    look: t('Skoky nejsou stejné. Kolikrát se číslo pokaždé zmenší?', 'The jumps are not equal. How many times smaller does the number get?'),
    name: (last) => t(`Pokaždé zůstane polovina. Kolik je ${last} : 2?`, `Half is left every time. What is ${last} : 2?`),
    step: (last) => `${last} : 2`,
    slips: (last, right) => [
      slip(last - 2, 'Neubírají se 2, ale dělí se dvěma.', 'It is not minus 2 but divided by 2.'),
      slip(right + 2, `Přepočítej ještě jednou ${last} : 2.`, `Work out ${last} : 2 again.`),
      slip(right - 2, `Přepočítej ještě jednou ${last} : 2.`, `Work out ${last} : 2 again.`),
      slip(right / 2, 'Tady se jedno číslo přeskočilo.', 'One number was skipped here.'),
      slip(right * 3, `Přepočítej ještě jednou ${last} : 2.`, `Work out ${last} : 2 again.`),
    ],
  };
}

/** The jumps grow: + 1, + 2, + 3… */
function growing(start: number, first: number, by: number): Rule {
  const at = (index: number): number => first + index * by;
  return {
    id: `roste ${first}/${by}`,
    start,
    after: (value, index) => value + at(index),
    seen: 4,
    told: t(`Každý skok je o ${by} větší než ten před ním. Leť dál!`, `Every jump is ${by} bigger than the one before. Fly on!`),
    gap: plus,
    look: t('Spočítej každý skok. Co se s těmi skoky děje?', 'Work out each jump. What is happening to the jumps?'),
    name: (_, index) => {
      const seen = Array.from({ length: Math.min(3, index) }, (_, i) => at(index - Math.min(3, index) + i));
      return t(`Skoky jsou ${seen.map((n) => `+ ${n}`).join(', ')}. Jaký bude další?`, `The jumps are ${seen.map((n) => `+ ${n}`).join(', ')}. What will the next one be?`);
    },
    step: (last, index) => `${last} + ${at(index)}`,
    slips: (last, right, index) => [
      slip(last + at(index - 1), `Tohle je zase + ${at(index - 1)}. Každý skok je ale o ${by} větší.`, `That is + ${at(index - 1)} again. But every jump is ${by} bigger.`),
      slip(last + at(index + 1), `Tohle je + ${at(index + 1)}. Jeden skok se přeskočil.`, `That is + ${at(index + 1)}. One jump was skipped.`),
      slip(last + first, `Skok + ${first} byl úplně na začátku. Mezitím vyrostl.`, `The jump + ${first} was at the very start. It has grown since.`),
      slip(right + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
    ],
  };
}

/** Two rules take turns. */
function alternating(start: number, a: number, b: number): Rule {
  const at = (index: number): number => (index % 2 === 0 ? a : b);
  return {
    id: `${jump(a)} ${jump(b)}`,
    start,
    after: (value, index) => value + at(index),
    seen: 5,
    told: t(`Střídá se ${jump(a)} a ${jump(b)}. Leť dál!`, `${jump(a)} and ${jump(b)} take turns. Fly on!`),
    gap: plus,
    look: t('Spočítej každý skok. Dva různé se tu střídají.', 'Work out each jump. Two different ones take turns.'),
    name: (_, index) =>
      t(`Střídá se ${jump(a)} a ${jump(b)}. Poslední byl ${jump(at(index - 1))}. Který je na řadě?`, `${jump(a)} and ${jump(b)} take turns. The last one was ${jump(at(index - 1))}. Which comes now?`),
    step: (last, index) => `${last} ${jump(at(index))}`,
    slips: (last, right, index) => [
      slip(last + at(index + 1), `Tohle je ${jump(at(index + 1))}. Ten byl minule, teď je na řadě ten druhý.`, `That is ${jump(at(index + 1))}. That was last time, now it is the other one’s turn.`),
      slip(last + a + b, 'Tady se udělaly oba skoky najednou.', 'Both jumps were made at once here.'),
      slip(right + 1, `Přepočítej ještě jednou ${last} ${jump(at(index))}.`, `Work out ${last} ${jump(at(index))} again.`),
      slip(right - 1, `Přepočítej ještě jednou ${last} ${jump(at(index))}.`, `Work out ${last} ${jump(at(index))} again.`),
    ],
  };
}

/** 2, 4, 8 could just as well double, so such starts are left out. */
function growingFrom(rng: Rng): Rule {
  for (;;) {
    const [start, first, by] = [rng.int(1, 12), rng.int(1, 3), rng.pick([1, 1, 2])];
    if ((start + first) ** 2 !== start * (start + 2 * first + by)) return growing(start, first, by);
  }
}

/** @param length how many members the task needs altogether */
function ruleFor(tier: Tier, rng: Rng, length: number): Rule {
  if (tier === 1) {
    const by = rng.pick([2, 3, 4, 5, 6, 10, 3, 4, 5]);
    return steady(rng.int(1, by === 10 ? 19 : Math.min(30, 96 - by * length)), by);
  }
  if (tier === 2) {
    if (chance(rng, 0.3)) return doubling(rng.pick(length > 6 ? [1, 2] : [2, 3, 4, 5, 6]));
    const by = rng.pick([3, 4, 5, 6, 7, 8, 9, 10]);
    return steady(by * length + rng.int(1, Math.max(2, 98 - by * length)), -by);
  }
  return weighted<() => Rule>(rng, [
    [() => growingFrom(rng), 4],
    [
      () => {
        const a = rng.int(4, 10);
        const b = chance(rng, 0.5) ? -rng.int(1, a - 2) : rng.pick([1, 2, 3].filter((n) => n < a - 1));
        return alternating(rng.int(2, 20), a, b);
      },
      4,
    ],
    [() => (chance(rng, 0.5) ? halving(rng.pick([128, 192, 320, 160 * 2])) : doubling(rng.pick([5, 10, 3]))), 2],
  ])();
}

function members(rule: Rule, howMany: number): number[] {
  const out = [rule.start];
  for (let i = 0; i < howMany - 1; i++) out.push(rule.after(out[i] as number, i));
  return out;
}

const gaps = (rule: Rule, known: readonly number[]): ExprFigure =>
  expr(...known.slice(-4).slice(1).map((value, i, all) => rule.gap(i === 0 ? (known[known.length - all.length - 1] as number) : (all[i - 1] as number), value)));

function next(tier: Tier, rng: Rng): Problem {
  const rule = ruleFor(tier, rng, 6);
  const all = members(rule, rule.seen + 1);
  const known = all.slice(0, -1);
  const last = known[known.length - 1] as number;
  const answer = all[all.length - 1] as number;
  const index = known.length - 1;
  const [cs, en] = rng.pick([
    ['Které číslo přijde na řadu?', 'Which number comes next?'],
    ['Jak řada pokračuje?', 'How does the row go on?'],
  ] as const);
  const list = known.join(', ');
  return {
    key: `${rule.id}: ${list}`,
    prompt: t(`${cs} ${list}, □`, `${en} ${list}, □`),
    claim: (value) => t(`Řada pokračuje číslem ${value}: ${list}…`, `The row goes on with ${value}: ${list}…`),
    answer,
    slips: rule.slips(last, answer, index),
    hints: [
      { text: rule.look, figure: gaps(rule, known) },
      { text: rule.name(last, index) },
    ],
    solution: say(`${rule.step(last, index)} = ${answer}. Celá řada: ${all.join(', ')}.`, `${rule.step(last, index)} = ${answer}. The whole row: ${all.join(', ')}.`, expr(`${rule.step(last, index)} = ${answer}`)),
  };
}

function rows(tier: Tier, rng: Rng): ChainTask {
  const howMany = rng.int(4, 5);
  let rule = ruleFor(tier, rng, 3 + howMany);
  let length = 3 + howMany;
  if (rule.id === '·2' || rule.id === ':2') length = 7;
  let all = members(rule, length);
  while (all.some((value) => value < 1 || !Number.isInteger(value))) {
    rule = ruleFor(tier, rng, length);
    if (rule.id === '·2' || rule.id === ':2') length = 7;
    all = members(rule, length);
  }
  const given = all.slice(0, 3) as [number, number, number];
  const following = all.slice(3);
  return chain(SKILL, tier, rng, {
    key: `${rule.id}: ${given.join(', ')} (${following.length})`,
    prompt: rule.told ?? t('Jak řada pokračuje? Leť dál!', 'How does the row go on? Fly on!'),
    given,
    next: following,
    wrong: (row, right, previous) =>
      rule
        .slips(previous, right, row + 2)
        .filter((each): each is Slip => !!each && Number.isInteger(each.value) && each.value > 0)
        .map((each) => each.value),
    hints: [
      { text: rule.look, figure: gaps(rule, given) },
      { text: rule.name(given[2], 2), figure: expr(`${rule.step(given[2], 2)} = □`) },
    ],
    solution: say(`Celá řada: ${all.join(', ')}.`, `The whole row: ${all.join(', ')}.`, expr(...following.map((value, i) => `${rule.step(all[i + 2] as number, i + 2)} = ${value}`))),
  });
}
