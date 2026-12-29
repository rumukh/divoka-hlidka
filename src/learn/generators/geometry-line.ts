/** geometry.line: reading a number line, finding its step, the number in the middle. */

import { NOUNS, count, from as outOf, num, toNum, verb } from '../czech';
import type { Generator, NumberLineFigure, Rng, Tier } from '../types';
import { BATS, BURT, KRIKLA, SKOKAN, atPost } from './cast';
import { chance, pose, range, say, slip, t, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'geometry.line';

export const numberLine: Generator = (tier, mechanic, rng, wish) => pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));

type Ask = (rng: Rng, post: boolean) => Problem;

const problem = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1
    ? weighted<Ask>(rng, [[easyRead, 6], [frogJumps, 2]])(rng, post)
    : tier === 2
      ? weighted<Ask>(rng, [[findStep, 6], [jumpsBack, 2]])(rng, post)
      : weighted<Ask>(rng, [[middle, 5], [bigRead, 4], [howFar, 2]])(rng, post);

/** "dílek" is the distance between two neighbouring marks. */
const gapsOf = (n: number): string => count(n, NOUNS.unitSide);

/** An arrow points at a mark without a number. */
function read(rng: Rng, line: { from: number; to: number; step: number; labels: number[]; mark: number }): Problem {
  const { from, to, step, labels, mark } = line;
  const figure: NumberLineFigure = { kind: 'numberline', from, to, step, labels, mark };
  const before = Math.max(...labels.filter((v) => v < mark));
  const after = Math.min(...labels.filter((v) => v > mark));
  const gaps = (after - before) / step;
  const steps = (mark - before) / step;
  const forward = steps <= gaps / 2 || rng.next() < 0.5;
  const back = (after - mark) / step;
  const jumps = forward
    ? range(0, steps - 1).map((i) => ({ from: before + i * step, to: before + (i + 1) * step }))
    : range(0, back - 1).map((i) => ({ from: after - i * step, to: after - (i + 1) * step }));
  return {
    key: `${mark} na ose ${from}–${to} po ${step}`,
    prompt: t('Na které číslo ukazuje šipka?', 'Which number does the arrow point to?'),
    figure,
    claim: (n) => t(`Šipka ukazuje na číslo ${num(n)}.`, `The arrow points to ${num(n)}.`),
    answer: mark,
    near: [step, -step, 2 * step, -2 * step].filter((d) => mark + d >= from && mark + d <= to),
    max: to,
    slips: [
      step !== 1 && slip(before + steps, 'Tady se počítalo po jedné. Zjisti, jak velký je jeden dílek.', 'This was counted in ones. Find out how much one gap is.'),
      slip(mark + step, 'To je o jeden dílek dál.', 'That is one mark further on.'),
      slip(mark - step, 'To je o jeden dílek dřív.', 'That is one mark before.'),
      step !== 10 && step !== 1 && before + steps * 10 !== mark && before + steps * 10 <= to * 1.5 && slip(before + steps * 10, `Jeden dílek tu není 10. Spočítej, kolik dílků je od ${num(before)} do ${num(after)}.`, `One gap is not 10 here. Count the gaps from ${num(before)} to ${num(after)}.`),
      step === 10 && mark - before > 10 && slip(before + 5 * steps, `Jeden dílek tu není 5. Spočítej, kolik dílků je od ${num(before)} do ${num(after)}.`, `One gap is not 5 here. Count the gaps from ${num(before)} to ${num(after)}.`),
    ],
    hints: [
      say(
        `Kolik dílků je od ${num(before)} do ${num(after)}? Jak velký je jeden?`,
        `How many gaps are there from ${num(before)} to ${num(after)}? How much is one?`,
        { kind: 'numberline', from, to, step, labels, jumps: [{ from: before, to: after, label: `+ ${num(after - before)}` }] },
      ),
      step === 1
        ? say(`Jeden dílek je 1. Počítej od čísla ${num(forward ? before : after)}${forward ? '' : ' dozadu'}.`, `One gap is 1. Count ${forward ? 'on' : 'back'} from ${num(forward ? before : after)}.`)
        : say(
            `${num(after - before)} : ${gaps} = ${num(step)}, takže jeden dílek je ${num(step)}. Počítej od ${num(forward ? before : after)}${forward ? '' : ' dozadu'}.`,
            `${num(after - before)} : ${gaps} = ${num(step)}, so one gap is ${num(step)}. Count ${forward ? 'on' : 'back'} from ${num(forward ? before : after)}.`,
          ),
    ],
    solution: say(
      `Od ${num(forward ? before : after)} ${forward ? 'dopředu' : 'dozadu'} po ${num(step)}: ${jumps.map((jump) => num(jump.to)).join(', ')}.`,
      `From ${num(forward ? before : after)} count ${forward ? 'on' : 'back'} in ${num(step)}s: ${jumps.map((jump) => num(jump.to)).join(', ')}.`,
      { ...figure, markLabel: num(mark), jumps },
    ),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 1
// ---------------------------------------------------------------------------------------------

function easyRead(rng: Rng): Problem {
  const [step, every, blocks] = rng.pick([[1, 5, 3], [1, 10, 2], [2, 5, 3], [5, 2, 5], [5, 4, 3], [10, 5, 2], [10, 5, 2], [10, 2, 5]] as const);
  const block = step * every;
  const highest = step === 1 ? 80 : step === 2 ? 60 : step === 5 ? 40 : 0;
  const from = block * rng.int(0, Math.floor(highest / block));
  const to = from + block * blocks;
  const labels = range(from, to, block);
  const marks = range(from + step, to - step, step).filter((v) => !labels.includes(v));
  return read(rng, { from, to, step, labels, mark: rng.pick(marks) });
}

/** The frog jumps along the line. */
function frogJumps(rng: Rng, post: boolean): Problem {
  const jumper = post ? BURT : SKOKAN;
  const jump = rng.pick([2, 3, 4, 5, 10]);
  const times = rng.int(3, 5);
  const start = jump === 10 ? rng.int(1, 9) * 5 : rng.int(1, 12);
  const answer = start + jump * times;
  const block = jump === 10 ? 50 : 10;
  const step = jump === 10 ? 5 : 1;
  const from = Math.floor(start / block) * block;
  const to = Math.max(Math.ceil((answer + 1) / block) * block, from + block * 2);
  const line = (howMany: number): NumberLineFigure => ({
    kind: 'numberline',
    from,
    to,
    step,
    labels: [...new Set([...range(from, to, block).filter((v) => Math.abs(v - start) > 2 * step || v === start), start])].sort((a, b) => a - b),
    jumps: range(0, howMany - 1).map((i) => ({ from: start + i * jump, to: start + (i + 1) * jump, ...(i === 0 ? { label: `+ ${jump}` } : {}) })),
  });
  return {
    key: `skoky ${start} + ${times} · ${jump}`,
    story: t(`${post ? BURT.name : `Žabák ${SKOKAN.name}`} stojí na čísle ${start}. Každým skokem se posune o ${jump} dopředu.`, `${jumper.name} the ${post ? 'dachshund' : 'frog'} stands on number ${start}. Every jump takes him ${jump} forwards.`),
    prompt: t(`Na kterém čísle bude po ${count(times, NOUNS.jump, 'loc')}?`, `Which number will he be on after ${times} jumps?`),
    figure: line(1),
    claim: (n) => t(`Po ${count(times, NOUNS.jump, 'loc')} bude na čísle ${n}.`, `After ${times} jumps he will be on number ${n}.`),
    answer,
    slips: [
      slip(answer - jump, 'Tady jeden skok chybí.', 'One jump is missing here.'),
      slip(answer + jump, 'Tady je jeden skok navíc.', 'That is one jump too many.'),
      slip(start + times, `Každý skok je dlouhý ${jump}, ne 1.`, `Every jump is ${jump} long, not 1.`),
      slip(answer + 2 * jump, 'Tady jsou dva skoky navíc.', 'Those are two jumps too many.'),
      slip(jump * times, `${jumper.name} nezačíná na nule, ale na čísle ${start}.`, `${jumper.name} does not start at zero but at ${start}.`),
    ],
    hints: [
      say(`Kde bude ${jumper.name} po prvním skoku? A po druhém?`, `Where will ${jumper.name} be after the first jump? And after the second?`, line(2)),
      say(`${count(times, NOUNS.jump)} po ${jump} je ${times} · ${jump}. Začni na čísle ${start}.`, `${times} jumps of ${jump} make ${times} · ${jump}. Start at ${start}.`),
    ],
    solution: say(`${start} + ${times} · ${jump} = ${answer}.`, `${start} + ${times} · ${jump} = ${answer}.`, line(times)),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 2: few labels, the step has to be found
// ---------------------------------------------------------------------------------------------

function findStep(rng: Rng): Problem {
  const [step, gaps] = rng.pick([[2, 5], [2, 5], [5, 4], [5, 2], [4, 5], [3, 5], [10, 5], [10, 4], [20, 5], [20, 5], [50, 4], [50, 2]] as const);
  const block = step * gaps;
  const ticks = Math.min(14, gaps * 3);
  const start = step >= 20 ? block * rng.int(0, step === 20 ? 5 : 2) : step === 10 ? 10 * rng.int(0, 5) : step * rng.int(1, 8);
  const to = start + ticks * step;
  // Two numbers somewhere on the line; the arrow points at a mark behind or between them.
  const first = start + step * rng.pick([0, 0, 1, gaps].filter((i) => i + gaps <= ticks));
  const labels = [first, first + block];
  const marks = range(start, to, step).filter((v) => !labels.includes(v) && v > first && Math.abs(v - first - block) <= gaps * step);
  const mark = rng.pick(marks);
  return mark < first + block ? read(rng, { from: start, to, step, labels, mark }) : beyond(rng, { from: start, to, step, labels, mark });
}

/** The arrow points behind the last number. */
function beyond(rng: Rng, line: { from: number; to: number; step: number; labels: number[]; mark: number }): Problem {
  const { step, labels, mark } = line;
  const [first, last] = labels as [number, number];
  const gaps = (last - first) / step;
  const more = (mark - last) / step;
  const base = read(rng, { ...line, labels: [...labels, mark + step] });
  const figure: NumberLineFigure = { kind: 'numberline', ...line };
  return {
    ...base,
    figure,
    slips: [
      slip(last + more, 'Tady se počítalo po jedné. Zjisti, jak velký je jeden dílek.', 'This was counted in ones. Find out how much one gap is.'),
      slip(mark - step, 'To je o jeden dílek dřív.', 'That is one mark before.'),
      slip(mark + step, 'To je o jeden dílek dál.', 'That is one mark further on.'),
      step !== 10 && slip(last + 10 * more, `Jeden dílek tu není 10. Spočítej, kolik dílků je od ${num(first)} do ${num(last)}.`, `One gap is not 10 here. Count the gaps from ${num(first)} to ${num(last)}.`),
    ],
    hints: [
      say(
        `Kolik dílků je od ${num(first)} do ${num(last)}? Jak velký je jeden?`,
        `How many gaps are there from ${num(first)} to ${num(last)}? How much is one?`,
        { kind: 'numberline', from: line.from, to: line.to, step, labels, jumps: [{ from: first, to: last, label: `+ ${num(last - first)}` }] },
      ),
      say(
        `${num(last - first)} : ${gaps} = ${num(step)}, takže jeden dílek je ${num(step)}. Počítej dál od ${num(last)}.`,
        `${num(last - first)} : ${gaps} = ${num(step)}, so one gap is ${num(step)}. Count on from ${num(last)}.`,
      ),
    ],
    solution: say(
      `Od ${num(last)} dopředu po ${num(step)}: ${range(last + step, mark, step).map(num).join(', ')}.`,
      `From ${num(last)} count on in ${num(step)}s: ${range(last + step, mark, step).map(num).join(', ')}.`,
      { ...figure, markLabel: num(mark), jumps: range(0, more - 1).map((i) => ({ from: last + i * step, to: last + (i + 1) * step })) },
    ),
  };
}

/** Jumps backwards, or the start of the jumps is asked. */
function jumpsBack(rng: Rng, post: boolean): Problem {
  const bat = post ? KRIKLA : rng.pick(BATS);
  const jump = rng.pick([3, 4, 5, 6]);
  const times = rng.int(3, 5);
  const answer = rng.int(4, 40 - jump * times + 10);
  const start = answer + jump * times;
  const from = Math.floor(answer / 10) * 10;
  const to = Math.max(Math.ceil(start / 10) * 10, from + 20);
  const line = (howMany: number): NumberLineFigure => ({
    kind: 'numberline',
    from,
    to,
    step: 1,
    labels: [...new Set([...range(from, to, 10).filter((v) => Math.abs(v - start) > 2 || v === start), start])].sort((a, b) => a - b),
    jumps: range(0, howMany - 1).map((i) => ({ from: start - i * jump, to: start - (i + 1) * jump, ...(i === 0 ? { label: `− ${jump}` } : {}) })),
  });
  return {
    key: `zpátky ${start} − ${times} · ${jump}`,
    story: t(`${bat.name} letí nad číselnou osou. Začíná u čísla ${start} a každým mávnutím se posune o ${jump} zpátky.`, `${bat.name} flies above the number line. ${bat.female ? 'She' : 'He'} starts at ${start} and every beat of the wings takes ${bat.female ? 'her' : 'him'} ${jump} back.`),
    prompt: t(`Nad kterým číslem bude po ${count(times, NOUNS.beat, 'loc')}?`, `Which number will ${bat.name} be above after ${times} beats?`),
    figure: line(1),
    claim: (n) => t(`Po ${count(times, NOUNS.beat, 'loc')} bude nad číslem ${n}.`, `After ${times} beats ${bat.name} will be above ${n}.`),
    answer,
    slips: [
      slip(start + jump * times, 'Letí se zpátky, takže čísla se zmenšují.', 'The flight goes back, so the numbers get smaller.'),
      slip(answer + jump, 'Tady jedno mávnutí chybí.', 'One beat is missing here.'),
      answer > jump && slip(answer - jump, 'Tady je jedno mávnutí navíc.', 'That is one beat too many.'),
      slip(start - times, `Každé mávnutí je o ${jump}, ne o 1.`, `Every beat takes ${jump}, not 1.`),
      slip(jump * times, `Tolik je to dohromady zpátky. Odečti to od ${start}.`, `That is the whole way back. Take it away from ${start}.`),
    ],
    hints: [
      say('Kde bude po prvním mávnutí? A po druhém?', 'Where is it after the first beat? And after the second?', line(2)),
      say(`${count(times, NOUNS.beat)} po ${jump} je ${times} · ${jump}. Tolik odečti od ${start}.`, `${times} beats of ${jump} make ${times} · ${jump}. Take that away from ${start}.`),
    ],
    solution: say(`${start} − ${times} · ${jump} = ${answer}.`, `${start} − ${times} · ${jump} = ${answer}.`, line(times)),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 3: the middle, tens and hundreds, distances
// ---------------------------------------------------------------------------------------------

function middle(rng: Rng): Problem {
  const [unit, most, widest] = rng.pick([[1, 80, 20], [1, 80, 20], [5, 90, 8], [10, 90, 40], [50, 16, 8]] as const);
  const half = unit * rng.int(unit === 1 ? 3 : 2, Math.floor(widest / 2));
  const low = unit * rng.int(1, most - Math.ceil((2 * half) / unit) > 1 ? most - Math.ceil((2 * half) / unit) : 1);
  const high = low + 2 * half;
  const answer = low + half;
  const figure: NumberLineFigure = { kind: 'numberline', from: low, to: high, step: half, labels: [low, high], mark: answer };
  const wording = rng.pick([
    t(`Které číslo leží přesně uprostřed mezi ${num(low)} a ${num(high)}?`, `Which number lies exactly halfway between ${num(low)} and ${num(high)}?`),
    t(`Které číslo je stejně daleko od ${num(low)} i od ${num(high)}?`, `Which number is equally far from ${num(low)} and from ${num(high)}?`),
  ]);
  return {
    key: `střed ${low} a ${high}`,
    prompt: wording,
    figure,
    claim: (n) => t(`Přesně uprostřed mezi ${num(low)} a ${num(high)} leží číslo ${num(n)}.`, `Exactly halfway between ${num(low)} and ${num(high)} lies ${num(n)}.`),
    answer,
    near: [unit, -unit, 2 * unit, -2 * unit],
    slips: [
      half !== answer && slip(half, `To je půlka vzdálenosti. Přičti ji ${toNum(low)} ${num(low)}.`, `That is half the distance. Add it to ${num(low)}.`),
      slip(2 * half, 'To je celá vzdálenost mezi nimi.', 'That is the whole distance between them.'),
      ...[unit, -unit, 2 * unit, -2 * unit].map((d) =>
        slip(
          answer + d,
          d > 0
            ? `Zkouška: od ${num(low)} je to ${num(half + d)}, od ${num(high)} jen ${num(half - d)}.`
            : `Zkouška: od ${num(low)} je to jen ${num(half + d)}, od ${num(high)} už ${num(half - d)}.`,
          `Check it: it is ${num(half + d)} from ${num(low)} but ${num(half - d)} from ${num(high)}.`,
        ),
      ),
    ],
    hints: [
      say(`Jak daleko je to od ${num(low)} do ${num(high)}?`, `How far is it from ${num(low)} to ${num(high)}?`, { kind: 'numberline', from: low, to: high, step: half, labels: [low, high], jumps: [{ from: low, to: high, label: '?' }] }),
      say(`Je to ${num(2 * half)}. Vezmi půlku a přičti ji ${toNum(low)} ${num(low)}.`, `It is ${num(2 * half)}. Take half of it and add it to ${num(low)}.`),
    ],
    solution: say(
      `Půlka ${outOf(2 * half)} ${num(2 * half)} je ${num(half)} a ${num(low)} + ${num(half)} = ${num(answer)}.`,
      `Half of ${num(2 * half)} is ${num(half)} and ${num(low)} + ${num(half)} = ${num(answer)}.`,
      { ...figure, markLabel: num(answer), jumps: [{ from: low, to: answer, label: `+ ${num(half)}` }, { from: answer, to: high, label: `+ ${num(half)}` }] },
    ),
  };
}

function bigRead(rng: Rng): Problem {
  const [step, every, blocks] = rng.pick([[100, 5, 2], [50, 2, 5], [50, 4, 3], [20, 5, 3], [25, 4, 3], [10, 10, 2], [10, 5, 3]] as const);
  const block = step * every;
  const from = block * rng.int(0, Math.floor((1000 - block * blocks) / block));
  const to = from + block * blocks;
  const labels = range(from, to, block);
  // Sometimes only two neighbouring numbers are left.
  const kept = chance(rng, 0.4) ? labels.slice(0, 2) : labels;
  const marks = range(from + step, to - step, step).filter((v) => !labels.includes(v) && v < (kept[kept.length - 1] as number));
  return read(rng, { from, to, step, labels: kept, mark: rng.pick(marks) });
}

/** The distance of two arrows. */
function howFar(rng: Rng, post: boolean): Problem {
  const step = rng.pick([5, 10, 20, 50]);
  const every = step === 5 ? 2 : 5;
  const block = step * every;
  const from = block * rng.int(0, step === 50 ? 1 : 3);
  const ticks = step === 5 ? 12 : 10;
  const to = from + ticks * step;
  const a = from + step * rng.int(1, 4);
  const b = a + step * rng.int(3, ticks - 5);
  const answer = b - a;
  const gaps = answer / step;
  const labels = range(from, to, block);
  const jumps = [{ from: a, to: b, label: '?' }];
  return {
    key: `vzdálenost ${a} a ${b} po ${step}`,
    prompt: t(`O kolik se posune ${post ? 'sojka' : 'světluška'}, když přeletí podle šipky?`, `How far does the ${post ? 'jay' : 'firefly'} move when it follows the arrow?`),
    figure: { kind: 'numberline', from, to, step, labels, jumps },
    claim: (n) => t(`${post ? 'Sojka' : 'Světluška'} se podle šipky posune o ${num(n)}.`, `Following the arrow, the ${post ? 'jay' : 'firefly'} moves by ${num(n)}.`),
    answer,
    near: [step, -step, 2 * step, -2 * step],
    slips: [
      slip(gaps, `To je počet dílků. Jeden dílek je ale ${step}.`, `That is the number of gaps. But one gap is ${step}.`),
      slip(answer + step, 'To je o jeden dílek více.', 'That is one gap too many.'),
      slip(answer - step, 'To je o jeden dílek méně.', 'That is one gap too few.'),
      slip(b, 'To je místo, kde přistane. Hledáš, jak dlouhá je cesta.', 'That is where it lands. You are looking for how long the way is.'),
    ],
    hints: [
      say(`Jak velký je jeden dílek? Od ${num(labels[0] as number)} do ${num(labels[1] as number)} ${verb(every, 'je', 'jsou')} ${gapsOf(every)}.`, `How much is one gap? From ${num(labels[0] as number)} to ${num(labels[1] as number)} there are ${every} gaps.`),
      say(`Jeden dílek je ${step}. Kolik dílků šipka přeskočí?`, `One gap is ${step}. How many gaps does the arrow jump over?`),
    ],
    solution: say(
      `${gaps} · ${step} = ${num(answer)}.`,
      `${gaps} · ${step} = ${num(answer)}.`,
      { kind: 'numberline', from, to, step, labels, jumps: range(0, gaps - 1).map((i) => ({ from: a + i * step, to: a + (i + 1) * step, ...(i === 0 ? { label: `+ ${step}` } : {}) })) },
    ),
  };
}
