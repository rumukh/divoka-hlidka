/** compare.which: "o kolik?" and "kolikrát?", and telling them apart. */

import { times } from '../czech';
import { timesAsMany } from '../english';
import type { Generator, Rng } from '../types';
import { atPost } from './cast';
import { asked, bars, chance, join, piece, pose, row, same, say, slip, t } from './kit';
import type { Problem } from './kit';
import { byAmount, byTimes, pairFor } from './pairs';
import type { Side } from './pairs';

const SKILL = 'compare.which';

export const which: Generator = (tier, mechanic, rng, wish) =>
  pose(SKILL, tier, mechanic, rng, (tier === 1 ? byHowMany : tier === 2 ? howManyTimes : bothWays)(rng, atPost(wish)));

const smaller = (bigger: Side): Side => (bigger === 0 ? 1 : 0);

/** "Vlnka chytila 15 komárů. Rezek chytil 9 komárů." How many more? */
function byHowMany(rng: Rng, post: boolean): Problem {
  const small = rng.int(4, 35);
  const difference = rng.int(3, 18);
  const big = small + difference;
  const pair = pairFor(rng, big, post);
  const bigger: Side = chance(rng, 0.5) ? 0 : 1;
  const fewer = chance(rng, 0.35);
  const subject = fewer ? smaller(bigger) : bigger;
  const amounts: [number, number] = bigger === 0 ? [big, small] : [small, big];
  const strips = (label: string) => {
    const long = row([piece(small, 'a', ''), piece(difference, 'ask', label)], String(big), pair.labels[bigger]);
    const short = row([piece(small)], undefined, pair.labels[smaller(bigger)]);
    return bigger === 0 ? bars(long, short) : bars(short, long);
  };
  return {
    key: `${amounts.join(' a ')} o kolik:${pair.id}`,
    story: join(pair.state(0, amounts[0]), pair.state(1, amounts[1])),
    prompt: pair.askAmount(subject, fewer),
    claim: (n) => pair.claimAmount(subject, n, fewer),
    answer: difference,
    slips: [
      slip(big + small, 'Tohle je všechno dohromady. Otázka je, jaký je mezi nimi rozdíl.', 'That is everything together. The question is about the difference.'),
      slip(difference + 1, `Zkouška: ${small} + ${difference + 1} = ${big + 1}. Má ale vyjít ${big}.`, `Check it: ${small} + ${difference + 1} = ${big + 1}. But it should make ${big}.`),
      slip(difference - 1, `Zkouška: ${small} + ${difference - 1} = ${big - 1}. Má ale vyjít ${big}.`, `Check it: ${small} + ${difference - 1} = ${big - 1}. But it should make ${big}.`),
      small !== difference && slip(small, `To je celý menší počet. O kolik je ${big} víc?`, `That is all of the smaller amount. How much more is ${big}?`),
      slip(difference + 10, `Zkouška: ${small} + ${difference + 10} = ${big + 10}. Má ale vyjít ${big}.`, `Check it: ${small} + ${difference + 10} = ${big + 10}. But it should make ${big}.`),
      difference > 12 && slip(difference - 10, `Zkouška: ${small} + ${difference - 10} = ${big - 10}. Má ale vyjít ${big}.`, `Check it: ${small} + ${difference - 10} = ${big - 10}. But it should make ${big}.`),
    ],
    hints: [
      say('Dej oba pásky pod sebe. Jak dlouhý kousek přečnívá?', 'Put the two strips under each other. How long is the bit that sticks out?', strips('?')),
      say(`„O kolik“ znamená rozdíl. Spočítej ${big} − ${small}.`, `“How many more” means the difference. Work out ${big} − ${small}.`),
    ],
    solution: say(`Rozdíl je ${big} − ${small} = ${difference}.`, `The difference is ${big} − ${small} = ${difference}.`, strips(String(difference))),
  };
}

/** "Vlnka chytila 15 komárů. Rezek chytil 5 komárů." How many times as many? */
function howManyTimes(rng: Rng, post: boolean): Problem {
  const factor = rng.int(2, 9);
  const small = rng.int(2, factor > 6 ? 6 : 9);
  const big = factor * small;
  const pair = pairFor(rng, big, post);
  const bigger: Side = chance(rng, 0.5) ? 0 : 1;
  const fewer = chance(rng, 0.3);
  const subject = fewer ? smaller(bigger) : bigger;
  const amounts: [number, number] = bigger === 0 ? [big, small] : [small, big];
  const difference = big - small;
  const strips = (label: string) => {
    const long = row(same(factor, small, 'b', label), String(big), pair.labels[bigger]);
    const short = row([piece(small)], undefined, pair.labels[smaller(bigger)]);
    return bigger === 0 ? bars(long, short) : bars(short, long);
  };
  return {
    key: `${amounts.join(' a ')} kolikrát:${pair.id}`,
    story: join(pair.state(0, amounts[0]), pair.state(1, amounts[1])),
    prompt: pair.askTimes(subject, fewer),
    claim: (n) => pair.claimTimes(subject, n, fewer),
    answer: factor,
    min: 2,
    slips: [
      slip(difference, 'Tohle je rozdíl, tedy „o kolik“. Tady jde ale o „kolikrát“.', 'That is the difference, “how many more”. The question is “how many times”.'),
      slip(factor + 1, `Zkouška: ${factor + 1} · ${small} = ${big + small}. To je moc.`, `Check it: ${factor + 1} · ${small} = ${big + small}. That is too many.`),
      slip(factor - 1, `Zkouška: ${factor - 1} · ${small} = ${big - small}. To je málo.`, `Check it: ${factor - 1} · ${small} = ${big - small}. That is too few.`),
      slip(small, `To je celý menší počet. Kolikrát se vejde do ${big}?`, `That is all of the smaller amount. How many times does it fit into ${big}?`),
      slip(factor + 2, `Zkouška: ${factor + 2} · ${small} = ${big + 2 * small}. To je moc.`, `Check it: ${factor + 2} · ${small} = ${big + 2 * small}. That is too many.`),
      slip(big + small, 'Tohle je všechno dohromady. Tady jde ale o „kolikrát“.', 'That is everything together. The question is “how many times”.'),
    ],
    hints: [
      say(
        `Vezmi si malý pásek ${small}. Kolikrát se vejde do velkého?`,
        `Take the short strip of ${small}. How many times does it fit into the long one?`,
        bigger === 0
          ? bars(row([piece(big, 'b')], undefined, pair.labels[0]), row([piece(small)], undefined, pair.labels[1]))
          : bars(row([piece(small)], undefined, pair.labels[0]), row([piece(big, 'b')], undefined, pair.labels[1])),
      ),
      say(`„Kolikrát“ znamená dělit. Spočítej ${big} : ${small}.`, `“How many times” means divide. Work out ${big} : ${small}.`),
    ],
    solution: say(`${big} : ${small} = ${factor}, tedy ${times(factor)}.`, `${big} : ${small} = ${factor}, so ${factor} times.`, strips(String(small))),
  };
}

/** From one way of comparing to the other: "třikrát více" is given, "o kolik" is asked. */
function bothWays(rng: Rng, post: boolean): Problem {
  const factor = rng.int(2, 6);
  const small = rng.int(3, factor > 4 ? 8 : 10);
  const big = factor * small;
  const difference = big - small;
  const pair = pairFor(rng, big, post);
  const toAmount = chance(rng, 0.55);
  if (toAmount) {
    // Rezek má 6. Vlnka jich má třikrát více. O kolik více jich má?
    const fewer = chance(rng, 0.3);
    const known = fewer ? big : small;
    const sum = fewer ? `${big} : ${factor}` : `${factor} · ${small}`;
    const second = fewer ? small : big;
    const bigger: Side = fewer ? 0 : 1;
    const long = (labels: string[], total: string) => row(labels.map((label, i) => piece(small, i === 0 ? 'a' : 'ask', label)), total, pair.labels[bigger]);
    const short = row([piece(small, fewer ? 'ask' : 'a', fewer ? '?' : String(small))], undefined, pair.labels[smaller(bigger)]);
    const parts = Array.from({ length: factor }, (_part, i) => (i === 0 ? '' : '?'));
    const picture = fewer ? bars(long(parts, String(big)), short) : bars(short, long(parts, '?'));
    return {
      key: `${known} ${fewer ? ':' : '·'}${factor} o kolik:${pair.id}`,
      story: join(pair.state(0, known), pair.relative(1, byTimes(factor, fewer))),
      prompt: pair.askAmount(1, fewer),
      claim: (n) => pair.claimAmount(1, n, fewer),
      answer: difference,
      slips: [
        { value: second, why: join(pair.state(1, second), t('Otázka je ale „o kolik“.', 'But the question is “how many more or fewer”.')) },
        slip(factor, `${factor} říká, kolikrát. Otázka je ale „o kolik“.`, `${factor} tells how many times. But the question is “by how many”.`),
        slip(big + small, 'Tohle je všechno dohromady. Otázka je, jaký je mezi nimi rozdíl.', 'That is everything together. The question is about the difference.'),
        slip(difference + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
        difference > 12 && slip(difference - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      ],
      hints: [
        { text: pair.findFirst(1), figure: picture },
        say(`${sum} = ${second}. A teď rozdíl: ${big} − ${small}.`, `${sum} = ${second}. And now the difference: ${big} − ${small}.`, picture),
      ],
      solution: say(
        `${sum} = ${second} a rozdíl je ${big} − ${small} = ${difference}.`,
        `${sum} = ${second} and the difference is ${big} − ${small} = ${difference}.`,
        fewer
          ? bars(row(same(factor, small, 'b'), String(big), pair.labels[0]), row([piece(small)], undefined, pair.labels[1]))
          : bars(row([piece(small)], undefined, pair.labels[0]), row(same(factor, small, 'b'), String(big), pair.labels[1])),
      ),
    };
  }
  // Rezek má 4. Vlnka jich má o 8 více. Kolikrát více jich má?
  return {
    key: `${small} +${difference} kolikrát:${pair.id}`,
    story: join(pair.state(0, small), pair.relative(1, byAmount(difference, false))),
    prompt: pair.askTimes(1, false),
    claim: (n) => pair.claimTimes(1, n, false),
    answer: factor,
    min: 2,
    slips: [
      { value: big, why: join(pair.state(1, big), t('Otázka je ale „kolikrát“.', 'But the question is “how many times”.')) },
      slip(difference, `${difference} říká, o kolik. Otázka je ale „kolikrát“.`, `${difference} tells how many more. But the question is “how many times”.`),
      slip(factor - 1, `Tohle je ${difference} : ${small}. Dělit se má ale celý větší počet.`, `That is ${difference} : ${small}. But you should divide the bigger amount.`),
      slip(factor + 1, `Zkouška: ${factor + 1} · ${small} = ${big + small}. To je moc.`, `Check it: ${factor + 1} · ${small} = ${big + small}. That is too many.`),
      slip(factor + 2, `Zkouška: ${factor + 2} · ${small} = ${big + 2 * small}. To je moc.`, `Check it: ${factor + 2} · ${small} = ${big + 2 * small}. That is too many.`),
    ],
    hints: [
      { text: pair.findFirst(1), figure: bars(row([piece(small)], undefined, pair.labels[0]), row([piece(small), piece(difference, 'b')], '?', pair.labels[1])) },
      say(
        `${small} + ${difference} = ${big}. Kolikrát se ${small} vejde do ${big}?`,
        `${small} + ${difference} = ${big}. How many times does ${small} fit into ${big}?`,
        bars(row([piece(small)], undefined, pair.labels[0]), row([asked(big, String(big))], undefined, pair.labels[1])),
      ),
    ],
    solution: say(
      `${small} + ${difference} = ${big} a ${big} : ${small} = ${factor}, tedy ${times(factor)}.`,
      `${small} + ${difference} = ${big} and ${big} : ${small} = ${factor}, so ${timesAsMany(factor, false)}.`,
      bars(row([piece(small)], undefined, pair.labels[0]), row(same(factor, small, 'b'), String(big), pair.labels[1])),
    ),
  };
}
