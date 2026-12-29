/** compare.more: "o 5 více", "o 5 méně", asked forwards, backwards and together. */

import type { Generator, Rng, Tier } from '../types';
import { atPost } from './cast';
import { asked, bars, chance, join, piece, pose, row, say, slip, t, weighted } from './kit';
import type { Problem } from './kit';
import { byAmount, pairFor } from './pairs';
import type { Pair, Side } from './pairs';

const SKILL = 'compare.more';

export const more: Generator = (tier, mechanic, rng, wish) => pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));

const problem = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1 ? forwards(rng, post) : tier === 2 ? backwards(rng, post) : weighted(rng, [
    [together, 4],
    [split, 1],
  ])(rng, post);

/** Two strips; the longer one is the shorter one and the difference. `short` is written inside. */
function strips(
  pair: Pair,
  bigger: Side,
  [small, difference]: [number, number],
  { short, total }: { short: string; total: string },
): ReturnType<typeof bars> {
  const unknown = short === '?';
  const long = row([piece(small, 'a', unknown ? '' : short), piece(difference, 'b')], total, pair.labels[bigger]);
  const other = row([piece(small, unknown ? 'ask' : 'a', short)], undefined, pair.labels[bigger === 0 ? 1 : 0]);
  return bigger === 0 ? bars(long, other) : bars(other, long);
}

/** "Rezek chytil 12 komárů. Vlnka jich chytila o 5 více." */
function forwards(rng: Rng, post: boolean): Problem {
  const difference = rng.int(2, 15);
  const fewer = chance(rng, 0.45);
  const known = fewer ? difference + rng.int(3, 30) : rng.int(4, 35);
  const answer = fewer ? known - difference : known + difference;
  const pair = pairFor(rng, Math.max(known, answer), post);
  const sum = `${known} ${fewer ? '−' : '+'} ${difference}`;
  const other = fewer ? known + difference : known - difference;
  return {
    key: `${known} ${fewer ? '−' : '+'}${difference}:${pair.id}`,
    story: join(pair.state(0, known), pair.relative(1, byAmount(difference, fewer))),
    prompt: pair.ask(1),
    claim: (n) => pair.state(1, n),
    answer,
    slips: [
      other > 0
        ? slip(
            other,
            fewer ? `Tohle je o ${difference} více. Ty hledáš o ${difference} méně.` : `Tohle je o ${difference} méně. Ty hledáš o ${difference} více.`,
            fewer ? `That is ${difference} more. You are looking for ${difference} fewer.` : `That is ${difference} fewer. You are looking for ${difference} more.`,
          )
        : null,
      slip(difference, `Číslo ${difference} je jen ten rozdíl mezi nimi.`, `${difference} is only the difference between them.`),
      slip(known, `Tolik jich je v první větě. Druhá věta říká o ${difference} ${fewer ? 'méně' : 'více'}.`, `That is the number in the first sentence. The second one says ${difference} ${fewer ? 'fewer' : 'more'}.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      answer > 12 && slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    hints: [
      fewer
        ? say(
            `Kratší pásek je stejný jako delší, jen mu chybí ${difference}. Jak je dlouhý?`,
            `The shorter strip is like the longer one, only ${difference} is missing. How long is it?`,
            bars(row([piece(known)], undefined, pair.labels[0]), row([asked(answer), piece(difference, 'muted', `− ${difference}`)], undefined, pair.labels[1])),
          )
        : say(
            `Delší pásek je stejný jako kratší a ještě ${difference} navíc. Jak je dlouhý?`,
            `The longer strip is like the shorter one and ${difference} more. How long is it?`,
            bars(row([piece(known)], undefined, pair.labels[0]), row([piece(known), piece(difference, 'b')], '?', pair.labels[1])),
          ),
      say(
        fewer ? `O ${difference} méně znamená ubrat. Kolik je ${sum}?` : `O ${difference} více znamená přidat. Kolik je ${sum}?`,
        fewer ? `${difference} fewer means take away. What is ${sum}?` : `${difference} more means add. What is ${sum}?`,
      ),
    ],
    solution: say(
      `O ${difference} ${fewer ? 'méně: uberu' : 'více: přidám'} ${difference}. ${sum} = ${answer}.`,
      `${difference} ${fewer ? 'fewer: take away' : 'more: add'} ${difference}. ${sum} = ${answer}.`,
      fewer
        ? bars(row([piece(known)], undefined, pair.labels[0]), row([piece(answer, 'ask'), piece(difference, 'muted', `− ${difference}`)], undefined, pair.labels[1]))
        : bars(row([piece(known)], undefined, pair.labels[0]), row([piece(known), piece(difference, 'b')], String(answer), pair.labels[1])),
    ),
  };
}

/** "Vlnka chytila 12 komárů. To je o 4 více než Rezek." How many did Rezek catch? */
function backwards(rng: Rng, post: boolean): Problem {
  const difference = rng.int(3, 18);
  const fewer = chance(rng, 0.45);
  const known = fewer ? rng.int(4, 42) : difference + rng.int(3, 40);
  const answer = fewer ? known + difference : known - difference;
  const pair = pairFor(rng, Math.max(known, answer), post);
  const sum = `${known} ${fewer ? '+' : '−'} ${difference}`;
  const wrongWay = fewer ? known - difference : known + difference;
  const bigger: Side = fewer ? 1 : 0;
  return {
    key: `${known} je o ${fewer ? '−' : '+'}${difference}:${pair.id}`,
    story: join(pair.state(0, known), pair.than(1, byAmount(difference, fewer))),
    prompt: pair.ask(1),
    claim: (n) => pair.state(1, n),
    answer,
    slips: [
      wrongWay > 0 && {
        value: wrongWay,
        why: join(t('Pozor na směr.', 'Mind the direction.'), pair.moreIs(bigger)),
      },
      slip(difference, `Číslo ${difference} je jen ten rozdíl mezi nimi.`, `${difference} is only the difference between them.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      answer > 12 && slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      slip(known, 'Tohle číslo už znáš z první věty. Hledáš to druhé.', 'You know this number from the first sentence. You are looking for the other one.'),
    ],
    hints: [
      { text: join(pair.whichMore, t('Přečti si druhou větu ještě jednou.', 'Read the second sentence once more.')) },
      fewer
        ? {
            text: join(pair.moreIs(1), t(`K číslu ${known} přidej ${difference}.`, `Add ${difference} to ${known}.`)),
            figure: strips(pair, 1, [known, difference], { short: String(known), total: '?' }),
          }
        : {
            text: join(pair.moreIs(0), t(`Od čísla ${known} uber ${difference}.`, `Take ${difference} away from ${known}.`)),
            figure: strips(pair, 0, [answer, difference], { short: '?', total: String(known) }),
          },
    ],
    solution: {
      text: join(pair.moreIs(bigger), t(`${sum} = ${answer}.`, `${sum} = ${answer}.`)),
      figure: strips(pair, bigger, [fewer ? known : answer, difference], {
        short: String(fewer ? known : answer),
        total: String(fewer ? answer : known),
      }),
    },
  };
}

/** "Rezek chytil 12 komárů. Vlnka jich chytila o 4 více." How many together? */
function together(rng: Rng, post: boolean): Problem {
  const difference = rng.int(2, 15);
  const fewer = chance(rng, 0.4);
  const known = fewer ? difference + rng.int(4, 30) : rng.int(6, 40);
  const second = fewer ? known - difference : known + difference;
  const answer = known + second;
  const pair = pairFor(rng, Math.max(known, second), post);
  const sum = `${known} ${fewer ? '−' : '+'} ${difference}`;
  const wrongSecond = fewer ? known + difference : known - difference;
  return {
    key: `${known} ${fewer ? '−' : '+'}${difference} spolu:${pair.id}`,
    story: join(pair.state(0, known), pair.relative(1, byAmount(difference, fewer))),
    prompt: pair.askBoth,
    claim: pair.claimBoth,
    answer,
    slips: [
      { value: second, why: join(pair.state(1, second), t('Ještě zbývá sečíst oba počty.', 'Now add the two together.')) },
      slip(
        known + difference,
        fewer ? 'Rozdíl se tu přičetl. Potřebuješ sečíst oba počty.' : `Tady se sečetlo jen ${known} a ${difference}. Potřebuješ sečíst oba počty.`,
        fewer ? 'The difference was added here. You need to add both amounts.' : `Only ${known} and ${difference} were added here. You need to add both amounts.`,
      ),
      wrongSecond > 0 && {
        value: known + wrongSecond,
        why: t(`Pozor, má to být o ${difference} ${fewer ? 'méně' : 'více'}.`, `Careful, it should be ${difference} ${fewer ? 'fewer' : 'more'}.`),
      },
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
    ],
    hints: [
      {
        text: pair.findFirst(1),
        figure: fewer
          ? bars(row([piece(known)], undefined, pair.labels[0]), row([asked(second), piece(difference, 'muted', `− ${difference}`)], undefined, pair.labels[1]))
          : bars(row([piece(known)], undefined, pair.labels[0]), row([piece(known), piece(difference, 'b')], '?', pair.labels[1])),
      },
      say(`${sum} = ${second}. Teď sečti oba pásky.`, `${sum} = ${second}. Now add both strips.`, bars(row([piece(known)], undefined, pair.labels[0]), row([piece(second, 'b')], undefined, pair.labels[1]))),
    ],
    solution: say(`${sum} = ${second}. Dohromady ${known} + ${second} = ${answer}.`, `${sum} = ${second}. Together ${known} + ${second} = ${answer}.`, bars(row([piece(known), piece(second, 'b')], String(answer)))),
  };
}

/** "Dohromady chytili 14 komárů. Vlnka jich chytila o 2 více než Rezek." How many did Rezek catch? */
function split(rng: Rng, post: boolean): Problem {
  const small = rng.int(3, 15);
  const difference = 2 * rng.int(1, 4);
  const big = small + difference;
  const total = small + big;
  const pair = pairFor(rng, big, post);
  const askSmall = chance(rng, 0.6);
  const answer = askSmall ? small : big;
  return {
    key: `${total} rozdíl ${difference} ${askSmall ? 'menší' : 'větší'}:${pair.id}`,
    story: join(pair.bothHave(total), pair.relative(1, byAmount(difference, false))),
    prompt: pair.ask(askSmall ? 0 : 1),
    claim: (n) => pair.state(askSmall ? 0 : 1, n),
    answer,
    slips: [
      slip(total / 2, 'To je přesná polovina. Oba počty ale nejsou stejné.', 'That is exactly half. But the two amounts are not equal.'),
      { value: askSmall ? big : small, why: join(t('Pozor na směr.', 'Mind the direction.'), pair.moreIs(1)) },
      slip(total - difference, `To jsou oba stejné díly dohromady. Ještě je rozděl na dva.`, 'Those are both equal parts together. Now split them in two.'),
      slip(total / 2 - difference, `Od celku se ubírá ${difference} jen jednou, ne z každé půlky.`, `Take ${difference} from the total once, not from each half.`),
    ],
    hints: [
      say(
        `Odlož ${difference} navíc stranou. Co zbude, jsou dva stejné kousky.`,
        `Put the extra ${difference} aside. What is left are two equal pieces.`,
        bars(row([asked(small)], undefined, pair.labels[0]), row([asked(small), piece(difference, 'b')], undefined, pair.labels[1])),
      ),
      say(`${total} − ${difference} = ${total - difference}. Kolik je polovina?`, `${total} − ${difference} = ${total - difference}. What is half of it?`),
    ],
    solution: say(
      `${total} − ${difference} = ${2 * small}, polovina je ${small}. ${askSmall ? '' : `A ještě ${difference} navíc: ${big}.`}`.trim(),
      `${total} − ${difference} = ${2 * small}, half of it is ${small}. ${askSmall ? '' : `And ${difference} more: ${big}.`}`.trim(),
      bars(row([piece(small)], undefined, pair.labels[0]), row([piece(small), piece(difference, 'b')], String(big), pair.labels[1])),
    ),
  };
}
