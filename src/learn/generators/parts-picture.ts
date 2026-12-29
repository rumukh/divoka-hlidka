/** parts.picture: gates with pictures cut into parts; which one shows the given fraction? */

import { NOUNS, count, fraction, fractionOf, from, plural, words } from '../czech';
import { fractionEn, fractionOfEn } from '../english';
import type { Explanation, FractionFigure, Generator, PickTask, Rng, Text, Tier } from '../types';
import { inWorld } from './cast';
import { EQUAL_PART, capital, chance, keyOf, optionCount, say, shuffleOptions, t, unsupported } from './kit';

const SKILL = 'parts.picture';

export const picture: Generator = (tier, mechanic, rng, wish) =>
  mechanic === 'gates' ? inWorld(wish, gates(tier, rng)) : unsupported(SKILL, mechanic);

interface Cut {
  filled: number;
  parts: number;
  uneven?: boolean;
}

interface Wrong extends Cut {
  why: Text;
}

const same = (a: Cut, b: Cut): boolean => a.filled * b.parts === b.filled * a.parts;

/** "jedna třetina", "dvě třetiny" */
const nameOf = ({ filled, parts }: Cut): Text => t(fractionOf(filled, parts), fractionOfEn(filled, parts));

/** "Tady svítí 1 díl ze 4. To je jedna čtvrtina." */
function because({ filled, parts }: Cut): Text {
  return t(
    `Tady svítí ${count(filled, NOUNS.part)} ${from(parts)} ${parts}. To ${plural(filled) === 1 ? 'jsou' : 'je'} ${fractionOf(filled, parts)}.`,
    `Here ${filled} of ${parts} parts ${filled === 1 ? 'glows' : 'glow'}. That is ${fractionOfEn(filled, parts)}.`,
  );
}

/** "Díly nejsou stejně velké, takže to není jedna třetina." */
const notEqual = ({ filled, parts }: Cut): Text =>
  t(
    `Díly nejsou stejně velké, takže to ${plural(filled) === 1 ? 'nejsou' : 'není'} ${fractionOf(filled, parts)}.`,
    `The parts are not equal, so ${filled === 1 ? 'this is' : 'these are'} not ${fractionOfEn(filled, parts)}.`,
  );

interface Plan {
  /** What the prompt asks for, for the key. */
  name: string;
  prompt: Text;
  right: Cut;
  wrong: Wrong[];
  hints: (form: FractionFigure['form']) => Explanation[];
  solution: (figure: FractionFigure) => Explanation;
}

function gates(tier: Tier, rng: Rng): PickTask {
  const plan = tier === 1 ? unit(rng) : tier === 2 ? several(rng) : chance(rng, 0.6) ? equalValue(rng) : notLit(rng);
  const wrong = rng.shuffle(plan.wrong).filter((each) => each.uneven || !same(each, plan.right));
  // At most one picture with uneven parts, and no two pictures of the same value.
  const chosen: Wrong[] = [];
  const wanted = optionCount(tier, rng) - 1;
  for (const each of wrong) {
    if (chosen.length === wanted) break;
    if (each.uneven ? !chosen.some((c) => c.uneven) : !chosen.some((c) => !c.uneven && same(c, each))) chosen.push(each);
  }
  if (chosen.length < 2) throw new Error(`not enough pictures for ${plan.name}`);
  const formFor = ({ parts, uneven }: Cut): FractionFigure['form'] =>
    !uneven && [4, 6, 8, 9, 10, 12].includes(parts) && chance(rng, 0.3) ? 'grid' : rng.pick(['circle', 'bar'] as const);
  const common = chance(rng, tier === 1 ? 0.6 : 0.4) ? rng.pick(['circle', 'bar'] as const) : undefined;
  const draw = (cut: Cut): FractionFigure => ({
    kind: 'fraction',
    form: common ?? formFor(cut),
    parts: cut.parts,
    filled: cut.filled,
    ...(cut.uneven ? { uneven: true } : {}),
  });
  const right = draw(plan.right);
  return {
    skill: SKILL,
    tier,
    mechanic: 'gates',
    key: keyOf(SKILL, `${plan.name}:${right.form} ${plan.right.filled}/${plan.right.parts}:${chosen.map((c) => `${c.filled}/${c.parts}${c.uneven ? 'n' : ''}`).sort().join(' ')}`),
    prompt: plan.prompt,
    ...shuffleOptions(
      rng,
      { label: '', figure: right },
      chosen.map((each) => ({ label: '', figure: draw(each), why: each.why })),
    ),
    hints: plan.hints(right.form === 'bar' ? 'circle' : 'bar'),
    solution: plan.solution(right),
  };
}

const ask = (rng: Rng, cut: Cut): Text => {
  const { cs, en } = nameOf(cut);
  const glow = cut.filled === 1 ? 'does' : 'do';
  return rng.pick([
    t(`Na které bráně svítí ${cs} obrázku?`, `On which gate ${glow} ${en} of the picture glow?`),
    t(`Kde svítí přesně ${cs}?`, `Where ${glow} exactly ${en} glow?`),
  ]);
};

const drawing = (form: FractionFigure['form'], { filled, parts }: Cut): FractionFigure => ({ kind: 'fraction', form, parts, filled });

/** The whole cut into the right number of parts, still dark. */
const recipe = (cut: Cut) => (form: FractionFigure['form']): Explanation[] => [
  say(
    `${capital(fraction(cut.parts, 'gen'))} vzniknou, když se celek rozdělí na ${count(cut.parts, EQUAL_PART, 'acc')}. Kolik z nich má svítit?`,
    `You get ${cut.parts === 2 ? 'halves' : `${fractionEn(cut.parts)}s`} by cutting the whole into ${cut.parts} equal parts. How many of them should glow?`,
    drawing(form, { filled: 0, parts: cut.parts }),
  ),
  say(
    'Nejdřív zkontroluj, jestli jsou díly stejně velké. Pak spočítej všechny a potom ty, co svítí.',
    'First check that the parts are equal. Then count all of them, and then those that glow.',
  ),
];

const explain = (cut: Cut) => (figure: FractionFigure): Explanation =>
  say(
    `${capital(fractionOf(cut.filled, cut.parts))}: svítí ${count(cut.filled, NOUNS.part)} ${from(cut.parts)} ${words(cut.parts, 'gen')} stejných.`,
    `${capital(fractionOfEn(cut.filled, cut.parts))}: ${cut.filled} of ${cut.parts} equal parts ${cut.filled === 1 ? 'glows' : 'glow'}.`,
    figure,
  );

/** Tier 1: one half, one third, one quarter. */
function unit(rng: Rng): Plan {
  const parts = rng.pick([2, 3, 4, 3, 4]);
  const right = { filled: 1, parts };
  const others: Cut[] = [2, 3, 4, 5].filter((n) => n !== parts).map((n) => ({ filled: 1, parts: n }));
  if (parts > 2) others.push({ filled: parts - 1, parts });
  return {
    name: `1/${parts}`,
    prompt: ask(rng, right),
    right,
    wrong: [
      ...others.map((cut) => ({ ...cut, why: because(cut) })),
      { filled: 1, parts, uneven: true, why: notEqual(right) },
      { filled: 1, parts, uneven: true, why: notEqual(right) },
    ],
    hints: recipe(right),
    solution: explain(right),
  };
}

/** Tier 2: two thirds, three quarters, five eighths. */
function several(rng: Rng): Plan {
  const [filled, parts] = rng.pick([[2, 3], [2, 3], [3, 4], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6], [3, 8], [5, 8]] as const);
  const right = { filled, parts };
  const others: Cut[] = [
    { filled: parts - filled, parts },
    { filled, parts: parts + 1 },
    { filled, parts: filled + parts },
    { filled: filled + 1, parts: parts + 1 },
    { filled: 1, parts },
  ];
  if (filled < parts - 1) others.push({ filled: filled + 1, parts });
  return {
    name: `${filled}/${parts}`,
    prompt: ask(rng, right),
    right,
    wrong: [
      ...others.filter((cut) => cut.parts <= 10 && cut.filled < cut.parts).map((cut) => ({ ...cut, why: because(cut) })),
      ...(parts <= 5 ? [{ filled, parts, uneven: true, why: notEqual(right) }] : []),
    ],
    hints: recipe(right),
    solution: explain(right),
  };
}

/** Tier 3: the same amount cut into more parts. */
function equalValue(rng: Rng): Plan {
  const [filled, parts, factor] = rng.pick([
    [1, 2, 2], [1, 2, 3], [1, 2, 4], [1, 2, 5], [1, 3, 2], [1, 3, 3], [1, 4, 2], [2, 3, 2], [3, 4, 2], [1, 5, 2],
  ] as const);
  const simple = { filled, parts };
  const right = { filled: filled * factor, parts: parts * factor };
  const others: Cut[] = [
    // The number of glowing parts is right for the name, but the whole is cut differently.
    { filled, parts: right.parts },
    { filled: right.filled + 1, parts: right.parts },
    { filled: right.filled - 1, parts: right.parts },
    { filled: right.filled, parts: right.parts - 1 },
    { filled: parts, parts: right.parts },
  ];
  return {
    name: `= ${filled}/${parts}`,
    prompt: ask(rng, simple),
    right,
    wrong: others
      .filter((cut) => cut.filled > 0 && cut.filled < cut.parts && cut.parts >= 3 && cut.parts <= 10)
      .map((cut) => ({ ...cut, why: because(cut) })),
    hints: (form) => [
      say(
        `Žádná brána není rozdělená jen na ${parts}. Najdi obrázek, kde svítí stejně velký kus.`,
        `No gate is cut into just ${parts}. Find the picture where an equally big piece glows.`,
        drawing(form, simple),
      ),
      say(
        `Představ si, že každý ${from(parts)} ${words(parts, 'gen')} dílů rozřízneš na ${factor}. Kolik jich pak svítí?`,
        `Imagine cutting each of the ${parts} parts into ${factor}. How many of them glow then?`,
      ),
    ],
    solution: (figure) =>
      say(
        `Svítí ${count(right.filled, NOUNS.part)} ${from(right.parts)} ${right.parts}, a to je stejně jako ${fractionOf(filled, parts)}.`,
        `${right.filled} of ${right.parts} parts glow, which is the same as ${fractionOfEn(filled, parts)}.`,
        figure,
      ),
  };
}

/** Tier 3: what is still dark. */
function notLit(rng: Rng): Plan {
  const [dark, parts] = rng.pick([[1, 3], [1, 4], [1, 5], [1, 6], [2, 5], [2, 3], [3, 4], [3, 8]] as const);
  const missing = { filled: dark, parts };
  const right = { filled: parts - dark, parts };
  const others: Cut[] = [
    { filled: right.filled, parts: parts + 1 },
    { filled: right.filled - 1, parts },
    { filled: right.filled + 1, parts },
    { filled: right.filled, parts: parts - 1 },
    { filled: right.filled + 1, parts: parts + 1 },
  ].filter((cut) => cut.filled > 0 && cut.filled < cut.parts && cut.parts <= 10 && !same(cut, missing));
  const name = nameOf(missing);
  return {
    name: `tma ${dark}/${parts}`,
    prompt: t(
      plural(dark) === 1 ? `Kde zůstaly potmě ${name.cs} obrázku?` : `Kde zůstala potmě ${name.cs} obrázku?`,
      `Where is ${name.en} of the picture still dark?`,
    ),
    right,
    wrong: [
      {
        ...missing,
        why: t('Tady přesně tolik svítí. Hledáš obrázek, kde tolik nesvítí.', 'Here that much glows. You are looking for the picture where that much is dark.'),
      },
      {
        ...missing,
        why: t('Tady přesně tolik svítí. Hledáš obrázek, kde tolik nesvítí.', 'Here that much glows. You are looking for the picture where that much is dark.'),
      },
      ...others.map((cut) => {
        const rest = { filled: cut.parts - cut.filled, parts: cut.parts };
        return {
          ...cut,
          why: t(
            `Tady nesvítí ${fractionOf(rest.filled, rest.parts)}.`,
            `Here ${fractionOfEn(rest.filled, rest.parts)} ${rest.filled === 1 ? 'is' : 'are'} dark.`,
          ),
        };
      }),
    ],
    hints: (form) => [
      say('Pozor, tentokrát počítej díly, které nesvítí.', 'Careful, this time count the parts that do not glow.'),
      say(
        `Celek má mít ${count(parts, EQUAL_PART, 'acc')}. Když ${dark === 1 ? 'jeden' : words(dark)} nesvítí, kolik jich svítí?`,
        `The whole should have ${parts} equal parts. When ${dark === 1 ? 'one is dark' : `${dark} are dark`}, how many glow?`,
        drawing(form, { filled: 0, parts }),
      ),
    ],
    solution: (figure) =>
      say(
        `Svítí ${count(right.filled, NOUNS.part)}, nesvítí ${dark}. Potmě ${plural(dark) === 1 ? 'jsou' : 'je'} ${name.cs}.`,
        `${right.filled} ${right.filled === 1 ? 'part glows' : 'parts glow'}, ${dark} ${dark === 1 ? 'does' : 'do'} not. So ${name.en} ${dark === 1 ? 'is' : 'are'} dark.`,
        figure,
      ),
  };
}
