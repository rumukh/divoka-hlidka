/** compare.times: "třikrát více", "třikrát méně", asked forwards, backwards and together. */

import { count, times } from '../czech';
import { timesAsMany, timesEn } from '../english';
import type { Explanation, Generator, Rng, Tier } from '../types';
import { atPost } from './cast';
import { EQUAL_PART, bars, capital, chance, join, piece, pose, row, same, say, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';
import { byTimes, pairFor } from './pairs';
import type { Pair, Side } from './pairs';

const SKILL = 'compare.times';

export const timesMore: Generator = (tier, mechanic, rng, wish) => pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));

const problem = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1 ? forwards(rng, post) : tier === 2 ? backwards(rng, post) : weighted(rng, [
    [together, 3],
    [split, 2],
  ])(rng, post);

/** How often and how much: small products at tier 1, harder tables later. */
function numbers(rng: Rng, tier: Tier): { factor: number; small: number; big: number } {
  const factor = tier === 1 ? rng.int(2, 5) : rng.int(2, tier === 2 ? 7 : 5);
  const small = tier === 1 ? rng.int(3, factor === 2 ? 12 : 8) : rng.int(3, factor > 5 ? 8 : 10);
  return { factor, small, big: factor * small };
}

/** One strip against several equal ones. */
function strips(
  pair: Pair,
  bigger: Side,
  factor: number,
  small: number,
  labels: { short: string; long: string; total?: string },
): ReturnType<typeof bars> {
  const long = row(same(factor, small, 'b', labels.long), labels.total, pair.labels[bigger]);
  const short = row([piece(small, labels.short === '?' ? 'ask' : 'a', labels.short)], undefined, pair.labels[bigger === 0 ? 1 : 0]);
  return bigger === 0 ? bars(long, short) : bars(short, long);
}

/** The mix-up of "o 3 více" and "třikrát více": `a` differs from `b` by the factor. */
const amountInstead = (value: number, [a, b]: [number, number], factor: number, fewer: boolean): Slip =>
  slip(
    value,
    `${a} je o ${factor} ${fewer ? 'méně' : 'více'} než ${b}. V příběhu je ale ${times(factor)} ${fewer ? 'méně' : 'více'}.`,
    `${a} is ${factor} ${fewer ? 'fewer' : 'more'} than ${b}. But the story says ${timesAsMany(factor, fewer)}.`,
  );

/** "Krát více" means multiply, "krát méně" means divide. */
const meaning = (factor: number, fewer: boolean, sum: string): Explanation =>
  say(
    `„Krát ${fewer ? 'méně' : 'více'}“ znamená ${fewer ? 'dělit' : 'násobit'}. Kolik je ${sum}?`,
    `“${capital(timesAsMany(factor, fewer))}” means ${fewer ? 'divide' : 'multiply'}. What is ${sum}?`,
  );

const near = (small: number, tried: number): Slip =>
  slip(tried * small, `Tolik je ${tried} · ${small}. Přepočítej to ještě jednou.`, `That is ${tried} · ${small}. Count again.`);

/** "Rezek chytil 6 komárů. Vlnka jich chytila třikrát více." */
function forwards(rng: Rng, post: boolean): Problem {
  const { factor, small, big } = numbers(rng, 1);
  const fewer = chance(rng, 0.4);
  const [known, answer] = fewer ? [big, small] : [small, big];
  const pair = pairFor(rng, big, post);
  const sum = fewer ? `${big} : ${factor}` : `${factor} · ${small}`;
  return {
    key: `${known} ${fewer ? ':' : '·'}${factor}:${pair.id}`,
    story: join(pair.state(0, known), pair.relative(1, byTimes(factor, fewer))),
    prompt: pair.ask(1),
    claim: (n) => pair.state(1, n),
    answer,
    slips: [
      amountInstead(
        fewer ? big - factor : small + factor,
        fewer ? [big - factor, big] : [small + factor, small],
        factor,
        fewer,
      ),
      fewer && big * factor <= 100
        ? slip(big * factor, `Tohle je ${times(factor)} více. Ty hledáš ${times(factor)} méně.`, `That is ${timesEn(factor)} as many. You are looking for the smaller number.`)
        : null,
      !fewer && small % factor === 0
        ? slip(small / factor, `Tohle je ${times(factor)} méně. Ty hledáš ${times(factor)} více.`, `That is the smaller number. You are looking for ${timesEn(factor)} as many.`)
        : null,
      !fewer && near(small, factor - 1),
      !fewer && near(small, factor + 1),
      fewer && slip(small + 1, `Zkouška: ${factor} · ${small + 1} = ${factor * (small + 1)}. To je moc.`, `Check it: ${factor} · ${small + 1} = ${factor * (small + 1)}. That is too many.`),
      fewer && small > 1 && slip(small - 1, `Zkouška: ${factor} · ${small - 1} = ${factor * (small - 1)}. To je málo.`, `Check it: ${factor} · ${small - 1} = ${factor * (small - 1)}. That is too few.`),
      fewer && slip(small + 2, `Zkouška: ${factor} · ${small + 2} = ${factor * (small + 2)}. To je moc.`, `Check it: ${factor} · ${small + 2} = ${factor * (small + 2)}. That is too many.`),
    ],
    hints: [
      fewer
        ? say(
            `${capital(times(factor))} méně: rozděl pásek na ${count(factor, EQUAL_PART, 'acc')}. Jak velký je jeden?`,
            `Split the strip into ${factor} equal parts. How big is one of them?`,
            strips(pair, 0, factor, small, { short: '?', long: '', total: String(big) }),
          )
        : say(
            `${capital(times(factor))} více: pásek ${small} polož ${times(factor)} za sebe. Kolik to je?`,
            `${capital(timesEn(factor))} as many: put the strip of ${small} down ${timesEn(factor)}. How much is it?`,
            strips(pair, 1, factor, small, { short: String(small), long: String(small), total: '?' }),
          ),
      meaning(factor, fewer, sum),
    ],
    solution: say(
      `${capital(times(factor))} ${fewer ? 'méně' : 'více'}: ${sum} = ${answer}.`,
      `${capital(timesAsMany(factor, fewer))}: ${sum} = ${answer}.`,
      fewer
        ? strips(pair, 0, factor, small, { short: String(small), long: String(small), total: String(big) })
        : strips(pair, 1, factor, small, { short: String(small), long: String(small), total: String(big) }),
    ),
  };
}

/** "Vlnka chytila 18 komárů. To je třikrát více než Rezek." How many did Rezek catch? */
function backwards(rng: Rng, post: boolean): Problem {
  const { factor, small, big } = numbers(rng, 2);
  const fewer = chance(rng, 0.4);
  const [known, answer] = fewer ? [small, big] : [big, small];
  const pair = pairFor(rng, big, post);
  const bigger: Side = fewer ? 1 : 0;
  const sum = fewer ? `${factor} · ${small}` : `${big} : ${factor}`;
  const wrongWay = fewer ? small / factor : big * factor;
  return {
    key: `${known} je ${fewer ? ':' : '·'}${factor}:${pair.id}`,
    story: join(pair.state(0, known), pair.than(1, byTimes(factor, fewer))),
    prompt: pair.ask(1),
    claim: (n) => pair.state(1, n),
    answer,
    max: 120,
    slips: [
      { value: wrongWay, why: join(t('Pozor na směr.', 'Mind the direction.'), pair.moreIs(bigger)) },
      amountInstead(
        fewer ? small + factor : big - factor,
        fewer ? [small, small + factor] : [big, big - factor],
        factor,
        fewer,
      ),
      fewer ? near(small, factor - 1) : slip(small - 1, `Zkouška: ${factor} · ${small - 1} = ${factor * (small - 1)}. To je málo.`, `Check it: ${factor} · ${small - 1} = ${factor * (small - 1)}. That is too few.`),
      fewer ? near(small, factor + 1) : slip(small + 1, `Zkouška: ${factor} · ${small + 1} = ${factor * (small + 1)}. To je moc.`, `Check it: ${factor} · ${small + 1} = ${factor * (small + 1)}. That is too many.`),
      !fewer && small > 3 && slip(small - 2, `Zkouška: ${factor} · ${small - 2} = ${factor * (small - 2)}. To je málo.`, `Check it: ${factor} · ${small - 2} = ${factor * (small - 2)}. That is too few.`),
    ],
    hints: [
      { text: join(pair.whichMore, t('Přečti si druhou větu ještě jednou.', 'Read the second sentence once more.')) },
      {
        text: join(
          pair.moreIs(bigger),
          fewer
            ? t(`Pásek ${small} polož ${times(factor)} za sebe.`, `Put the strip of ${small} down ${timesEn(factor)}.`)
            : t(`Rozděl pásek ${big} na ${count(factor, EQUAL_PART, 'acc')}.`, `Split the strip of ${big} into ${factor} equal parts.`),
        ),
        figure: fewer
          ? strips(pair, 1, factor, small, { short: String(small), long: String(small), total: '?' })
          : strips(pair, 0, factor, small, { short: '?', long: '', total: String(big) }),
      },
    ],
    solution: {
      text: join(pair.moreIs(bigger), t(`${sum} = ${answer}.`, `${sum} = ${answer}.`)),
      figure: strips(pair, bigger, factor, small, { short: String(small), long: String(small), total: String(big) }),
    },
  };
}

/** "Rezek chytil 6 komárů. Vlnka jich chytila třikrát více." How many together? */
function together(rng: Rng, post: boolean): Problem {
  const { factor, small, big } = numbers(rng, 3);
  const fewer = chance(rng, 0.35);
  const [known, second] = fewer ? [big, small] : [small, big];
  const answer = small + big;
  const pair = pairFor(rng, big, post);
  const sum = fewer ? `${big} : ${factor}` : `${factor} · ${small}`;
  const parts = factor + 1;
  return {
    key: `${known} ${fewer ? ':' : '·'}${factor} spolu:${pair.id}`,
    story: join(pair.state(0, known), pair.relative(1, byTimes(factor, fewer))),
    prompt: pair.askBoth,
    claim: pair.claimBoth,
    answer,
    slips: [
      { value: second, why: join(pair.state(1, second), t('Ještě zbývá sečíst oba počty.', 'Now add the two together.')) },
      slip(
        fewer ? big + big - factor : small + small + factor,
        `Tady je druhý počet jen o ${factor} ${fewer ? 'menší' : 'větší'}, ne ${times(factor)}.`,
        `Here the second amount is only ${factor} ${fewer ? 'smaller' : 'bigger'}, not ${timesEn(factor)}.`,
      ),
      slip(small * (factor + 2), `Dílů je dohromady ${parts}, ne ${factor + 2}.`, `There are ${parts} parts altogether, not ${factor + 2}.`),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
    ],
    hints: [
      {
        text: pair.findFirst(1),
        figure: fewer
          ? strips(pair, 0, factor, small, { short: '?', long: '', total: String(big) })
          : strips(pair, 1, factor, small, { short: String(small), long: String(small), total: '?' }),
      },
      say(`${sum} = ${second}. Teď sečti oba pásky.`, `${sum} = ${second}. Now add both strips.`, bars(row([piece(known)], undefined, pair.labels[0]), row([piece(second, 'b')], undefined, pair.labels[1]))),
    ],
    solution: say(
      `${sum} = ${second}. Dohromady ${known} + ${second} = ${answer}.`,
      `${sum} = ${second}. Together ${known} + ${second} = ${answer}.`,
      bars(row([piece(known), piece(second, 'b')], String(answer))),
    ),
  };
}

/** "Rezek a Vlnka chytili dohromady 24 komárů. Vlnka jich chytila třikrát více." */
function split(rng: Rng, post: boolean): Problem {
  const factor = rng.int(2, 4);
  const small = rng.int(2, 10);
  const big = factor * small;
  const total = small + big;
  const parts = factor + 1;
  const pair = pairFor(rng, big, post);
  const askSmall = chance(rng, 0.65);
  const answer = askSmall ? small : big;
  const picture = (label: string, sum?: string) => strips(pair, 1, factor, small, { short: label, long: label === '?' ? '' : label, ...(sum ? { total: sum } : {}) });
  return {
    key: `${total} na ${parts} ${askSmall ? 'menší' : 'větší'}:${pair.id}`,
    story: join(pair.bothHave(total), pair.relative(1, byTimes(factor, false))),
    prompt: pair.ask(askSmall ? 0 : 1),
    claim: (n) => pair.state(askSmall ? 0 : 1, n),
    answer,
    slips: [
      total % factor === 0
        ? slip(total / factor, `Stejných dílů není ${factor}, ale ${parts}: spočítej oba pásky.`, `There are not ${factor} equal parts but ${parts}: count both strips.`)
        : slip(total - factor, `V příběhu je ${times(factor)} více, ne o ${factor} více.`, `The story says ${timesEn(factor)} as many, not ${factor} more.`),
      { value: askSmall ? big : small, why: join(t('Pozor na směr.', 'Mind the direction.'), pair.moreIs(1)) },
      total % 2 === 0 && slip(total / 2, 'To je přesná polovina. Oba počty ale nejsou stejné.', 'That is exactly half. But the two amounts are not equal.'),
      slip(answer + (askSmall ? 1 : small), 'Skoro. Spočítej díly na obou páscích.', 'Almost. Count the parts of both strips.'),
      askSmall ? small > 2 && slip(small - 1, 'Skoro. Spočítej díly na obou páscích.', 'Almost. Count the parts of both strips.') : slip(big - small, 'Skoro. Spočítej díly na obou páscích.', 'Almost. Count the parts of both strips.'),
    ],
    hints: [
      say(
        `Kolik stejných dílů mají oba pásky dohromady?`,
        'How many equal parts do both strips have together?',
        picture('?'),
      ),
      say(
        `Stejných dílů je ${parts} a dohromady dají ${total}. Jak velký je jeden?`,
        `There are ${parts} equal parts and together they make ${total}. How big is one?`,
        bars(row(same(parts, small, 'ask', '?'), String(total))),
      ),
    ],
    solution: say(
      `Dílů je ${parts}: ${total} : ${parts} = ${small}.${askSmall ? '' : ` Větší počet je ${factor} · ${small} = ${big}.`}`,
      `There are ${parts} parts: ${total} : ${parts} = ${small}.${askSmall ? '' : ` The bigger amount is ${factor} · ${small} = ${big}.`}`,
      picture(String(small)),
    ),
  };
}
