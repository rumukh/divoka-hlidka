import { describe, expect, it, vi } from 'vitest';
import type { ClockFigure, Explanation, FractionFigure, GridFigure, LinesFigure, PickTask, PolygonFigure, SkillId, Task } from '../../src/learn/types';
import { AT_POST, COMBINATIONS, checkTask, draw, each, explanations, texts } from './checks';
import { dial, evaluate, measure, mirrored, nextMembers, numbers, plain, solve, spokenTime } from './truth';
import type { Truth } from './truth';
import { POST_SWARMS, pictured } from './truth-post';

vi.setConfig({ testTimeout: 60_000 });

const SEEDS = 250;
const name = ({ skill, tier, mechanic, world }: (typeof COMBINATIONS)[number]): string => `${skill}, tier ${tier}, ${mechanic}${world ? ', in world 2' : ''}`;

/** "130 cm" → 130, "7:30" and "Vlnka" stay as they are. */
const worth = (label: string): number | string => {
  const text = plain(label);
  const number = /^(\d+)(?: \p{L}+|\.)?$/u.exec(text);
  return number ? Number(number[1]) : text;
};

const matches = (label: string, truth: Truth): boolean => (typeof truth === 'number' ? worth(label) === truth : plain(label) === truth);

/** Checks the answer against the second opinion; returns false when there is none. */
function agree(task: Task): boolean {
  if (task.mechanic === 'chain') {
    const right = task.rows.map(({ options, correct }) => options[correct]);
    expect(nextMembers(task.prompt.cs, task.given, right.length)).toEqual(right);
    return true;
  }
  if (task.mechanic === 'hunt') {
    const prompt = plain(task.prompt.cs);
    const caught = POST_SWARMS[task.skill]?.(prompt);
    const fits = (label: string): boolean => {
      if (caught) return caught(label);
      if (/delší|kratší/.test(prompt)) {
        const scale = { mm: 1, cm: 10, m: 1000, km: 1_000_000 };
        const [item, border] = [measure(plain(label), scale), measure(prompt, scale)];
        return /delší/.test(prompt) ? item > border : item < border;
      }
      const target = numbers(prompt)[0] as number;
      if (/násobky/.test(prompt)) return Number(label) % target === 0;
      return /větším než/.test(prompt) ? evaluate(label) > target : evaluate(label) === target;
    };
    for (const { label, good } of task.items) if (fits(label) !== good) throw new Error(`"${label}" is on the wrong side`);
    return true;
  }
  const truth = solve(task);
  if (truth === undefined) return false;
  if (task.mechanic === 'tunnel') expect(truth).toBe(task.truth);
  else if (task.mechanic === 'lock') expect(truth).toBe(task.answer);
  else expect(task.options.map(({ label }) => matches(label, truth))).toEqual(task.options.map((_, i) => i === task.correct));
  return true;
}

describe.each([...COMBINATIONS, ...AT_POST].map((each) => [name(each), each] as const))('%s', (_, combination) => {
  const { skill, tier, mechanic } = combination;
  const tasks = draw(combination, SEEDS);

  it('makes tasks that keep the contract and the writing rules', () => {
    each(tasks, (task) => checkTask(task, combination));
  });

  it('has the right answer', () => {
    if (mechanic === 'gates' || skill.startsWith('geometry.s') || skill === 'geometry.lines') return; // pictures: see below
    let unchecked = 0;
    each(tasks, (task) => {
      if (!agree(task)) unchecked++;
    });
    // "Kolik asi váží ježek?" is the only kind of question that cannot be computed.
    expect(unchecked / SEEDS).toBeLessThan(skill === 'units.mass' && tier === 1 ? 0.5 : 0.001);
  });

  it('is varied, balanced and repeatable', () => {
    const keys = new Set(tasks.slice(0, 60).map(({ key }) => key));
    expect(keys.size).toBeGreaterThanOrEqual(ARITHMETIC.has(skill) ? 40 : 12);
    expect(draw(combination, 1)).toEqual(tasks.slice(0, 1));

    if (mechanic === 'tunnel') {
      const share = tasks.filter((task) => task.mechanic === 'tunnel' && task.truth).length / SEEDS;
      expect(Math.abs(share - 0.5)).toBeLessThan(0.1);
    }
    const picks = tasks.filter((task): task is PickTask => (task.mechanic === 'pick' || task.mechanic === 'gates') && task.options.length === 3);
    if (picks.length > 0) {
      for (const place of [0, 1, 2]) expect(picks.filter(({ correct }) => correct === place).length / picks.length).toBeGreaterThan(0.22);
      // The size of the right number says nothing either.
      const numeric = picks.filter(({ options }) => options.every(({ label }) => typeof worth(label) === 'number'));
      if (numeric.length > 100) {
        const ranks = numeric.map(({ options, correct }) => options.filter(({ label }) => (worth(label) as number) < (worth(options[correct]?.label as string) as number)).length);
        for (const rank of [0, 1, 2]) expect(ranks.filter((r) => r === rank).length / ranks.length).toBeGreaterThan(0.15);
      }
    }
  });

  it('gives hints that do not give the answer away', () => {
    const numeric = tasks.flatMap((task) => {
      const answer = task.mechanic === 'lock' ? task.answer : task.mechanic === 'pick' ? worth(task.options[task.correct]?.label as string) : undefined;
      return typeof answer === 'number' ? [{ task, answer }] : [];
    });
    if (numeric.length < 100) return;
    const told = ({ text, figure }: Explanation, answer: number): boolean =>
      new RegExp(`= ${answer}(?!\\d)`).test(plain(text.cs)) || (figure?.kind === 'bars' && figure.rows.some(({ segments }) => segments.some(({ tone, label }) => tone === 'ask' && label === String(answer))));
    const leaks = numeric.filter(({ task, answer }) => task.hints.some((hint) => told(hint, answer)));
    expect(leaks.length / numeric.length).toBeLessThan(0.05);
    // The number may turn up for another reason, but not often.
    const given = ({ prompt, story }: Task): number[] => numbers(`${prompt.cs} ${story?.cs ?? ''}`);
    const mentions = numeric.filter(({ task, answer }) => !given(task).includes(answer) && task.hints.some(({ text }) => numbers(text.cs).includes(answer)));
    expect(mentions.length / numeric.length).toBeLessThan(0.3);
    // The solution, on the other hand, must say it.
    for (const { task, answer } of numeric) {
      const { text, figure } = task.solution;
      const ordinals = ['', 'první', 'druhý', 'třetí', 'čtvrtý', 'pátý', 'šestý', 'sedmý'];
      expect(numbers(text.cs).includes(answer) || plain(text.cs).includes(`${ordinals[answer]} obrazec`), JSON.stringify([text.cs, figure])).toBe(true);
    }
  });
});

const ARITHMETIC = new Set<SkillId>([
  'calc.addsub', 'calc.order', 'unknown.box', 'compare.more', 'compare.times', 'compare.which', 'story.steps',
  'number.place', 'number.compare', 'number.round', 'written.add', 'written.times', 'written.divide', 'story.price',
]);

// ---------------------------------------------------------------------------------------------
// Old skills in world 2
// ---------------------------------------------------------------------------------------------

describe('at the post office', () => {
  /** Who and what lives only in world 1, and its gates and lanterns in the air. */
  const VALLEY = /komár|netopýr|můr[ayou]?(?!\p{L})|[Žž]áb|moucha|mouchy|[Ss]větluš|[Ll]ampion|[Ll]ucern|chytil|Rezek|Fousek|Vrápek|Vlnk|Tlapk|Kuňk|Skokan|Jiskr|Hůkalk|brán|Leť/u;
  const VALLEY_EN = /mosquito|\bbats?\b|\bmoth|\bfrog|(?:\d|many) flies\b|firefl|lantern|\bgate|Fly on/i;

  it.each(AT_POST.map((each) => [name(each), each] as const))('%s tells of other people and things', (_, combination) => {
    each(draw(combination, 250), (task) => {
      for (const { cs, en } of texts(task)) {
        expect(plain(cs)).not.toMatch(VALLEY);
        expect(plain(en)).not.toMatch(VALLEY_EN);
      }
      const icons = [task.figure, ...explanations(task).map(({ figure }) => figure)].flatMap((figure) => (figure && 'icon' in figure ? [figure.icon] : []));
      for (const icon of icons) expect(['star', 'square', 'letter', 'nut']).toContain(icon);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Answers that are pictures
// ---------------------------------------------------------------------------------------------

const pictures = (skill: SkillId): Task[] => [...COMBINATIONS, ...AT_POST].filter((c) => c.skill === skill && (c.mechanic === 'gates' || c.mechanic === 'tunnel')).flatMap((c) => draw(c, SEEDS));

/** Exactly the marked option fits. */
const onlyRight = (task: Task, fits: (figure: never, label: string) => boolean): void => {
  if (task.mechanic !== 'gates') return;
  expect(task.options.map(({ figure, label }) => fits(figure as never, label))).toEqual(task.options.map((_, i) => i === task.correct));
};

describe('pictures as answers', () => {
  it('parts.picture: only one picture shows the part, and its pieces are equal', () => {
    const PARTS: Record<string, number> = { polovin: 2, třetin: 3, čtvrtin: 4, pětin: 5, šestin: 6, osmin: 8 };
    const WORDS: Record<string, number> = { jedna: 1, dvě: 2, tři: 3, čtyři: 4, pět: 5 };
    each(pictures('parts.picture'), (task) => {
      const prompt = plain(task.prompt.cs);
      const [, count, part] = /(\p{L}+) (polovin|třetin|čtvrtin|pětin|šestin|osmin)/u.exec(prompt) as RegExpExecArray;
      const wanted = (WORDS[count as string] as number) / (PARTS[part as string] as number);
      const dark = /potmě/.test(prompt);
      onlyRight(task, ({ parts, filled, uneven }: FractionFigure) => !uneven && Math.abs((dark ? parts - filled : filled) / parts - wanted) < 1e-9);
    });
  });

  it('units.time: only one clock shows the time', () => {
    each(pictures('units.time').filter(({ mechanic }) => mechanic === 'gates'), (task) => {
      const prompt = plain(task.prompt.cs);
      const digits = /(\d+):(\d+)/.exec(prompt);
      const later = /za (\d+) minut/.exec(prompt);
      const wanted = digits ? (dial({ hour: Number(digits[1]), minute: Number(digits[2]) }) + Number(later?.[1] ?? 0)) % 720 : spokenTime(prompt);
      expect(wanted).toBeDefined();
      onlyRight(task, (clock: ClockFigure) => dial(clock) === wanted);
    });
  });

  it('geometry.symmetry: grids are symmetrical exactly when they should be', () => {
    let grids = 0;
    each(pictures('geometry.symmetry'), (task) => {
      if (task.mechanic === 'tunnel' && task.figure?.kind === 'grid') {
        grids++;
        expect(mirrored(task.figure)).toBe(task.truth);
      }
      if (task.mechanic === 'gates' && task.options[0]?.figure?.kind === 'grid') {
        grids++;
        const odd = /není souměrný/.test(plain(task.prompt.cs));
        onlyRight(task, (figure: GridFigure) => mirrored(figure) !== odd);
        // Counting squares must not help.
        const sizes = task.options.map(({ figure }) => (figure as GridFigure).cells.length + ((figure as GridFigure).second?.length ?? 0));
        if (!odd) expect(new Set(sizes).size).toBe(1);
      }
    });
    expect(grids).toBeGreaterThan(500);
  });

  it('geometry.symmetry: only one letter has an upright axis', () => {
    const letters = pictures('geometry.symmetry').filter((task) => task.mechanic === 'gates' && task.options[0]?.label !== '');
    expect(letters.length).toBeGreaterThan(20);
    each(letters, (task) => onlyRight(task, (_, label: string) => 'AHIMOTUVWXY'.includes(label)));
  });

  it('geometry.lines: only one picture fits, and statements agree with their picture', () => {
    each(pictures('geometry.lines'), (task) => {
      const prompt = plain(task.prompt.cs);
      if (task.mechanic === 'tunnel') expect(pictured(prompt, task.figure as LinesFigure | PolygonFigure)).toBe(task.truth);
      onlyRight(task, (figure: LinesFigure | PolygonFigure) => pictured(prompt, figure));
    });
  });

  it('shows the picture that the question is about', () => {
    const needed: SkillId[] = ['geometry.grid', 'geometry.cubes', 'geometry.line', 'data.chart', 'pattern.figure'];
    for (const combination of COMBINATIONS.filter(({ skill }) => needed.includes(skill))) {
      each(draw(combination, 40), (task) => {
        if (/Plot kolem|Záhon má tvar/.test(plain(task.story?.cs ?? ''))) return;
        expect(task.figure).toBeDefined();
      });
    }
  });

  it('has a picture in at least one hint of most tasks', () => {
    for (const combination of COMBINATIONS.filter(({ skill }) => !/^(geometry|data|units\.time)/.test(skill))) {
      const tasks = draw(combination, 40);
      const drawn = tasks.filter((task) => explanations(task).some(({ figure }) => figure)).length;
      expect(drawn / tasks.length, name(combination)).toBeGreaterThan(combination.mechanic === 'hunt' || combination.mechanic === 'chain' ? -1 : 0.5);
    }
  });
});
