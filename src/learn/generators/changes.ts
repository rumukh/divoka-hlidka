/** Changing a bigger unit into smaller ones: shared by lengths and masses. */

import { UNITS, from, num, times } from '../czech';
import type { Unit } from '../czech';
import { timesEn } from '../english';
import type { Text } from '../types';
import { asked, bars, capital, piece, row, same, say, slip, t } from './kit';
import type { Problem, Slip } from './kit';

/** "1 m = 100 cm": the bigger unit, how many smaller ones it has, and the smaller one. */
export interface Change {
  big: Unit;
  size: number;
  small: Unit;
}

export const M_CM: Change = { big: 'm', size: 100, small: 'cm' };
export const CM_MM: Change = { big: 'cm', size: 10, small: 'mm' };
export const KM_M: Change = { big: 'km', size: 1000, small: 'm' };
export const KG_G: Change = { big: 'kg', size: 1000, small: 'g' };

/** "Metr má 100 centimetrů, ne 10." */
export const wrongSize = (value: number, { big, size, small }: Change, not: number): Slip =>
  slip(
    value,
    `${capital(UNITS[big].nom[0])} má ${num(size)} ${UNITS[small].nom[2]}, ne ${num(not)}.`,
    `A ${UNITS[big].en[0]} has ${num(size)} ${UNITS[small].en[1]}, not ${num(not)}.`,
  );

/** "1 m 30 cm" in centimetres. */
export function convert(change: Change, whole: number, rest: number): Problem {
  const { big, size, small } = change;
  const answer = whole * size + rest;
  const amount = (w: number, r: number): string => (r === 0 ? `${w} ${big}` : `${w} ${big} ${r} ${small}`);
  const [bigName, smallName] = [UNITS[big], UNITS[small]];
  const other = size === 100 ? 10 : 100;
  const restSize = Math.max(rest, size / 10);
  /** 5 in "1 m 5 cm" read as tens, 50 in "1 km 50 m" as hundreds, and the other way round. */
  const shifted = rest * 10 < size ? rest * 10 : rest / 10;
  return {
    key: `${amount(whole, rest)} v ${small}`,
    prompt: t(`Kolik ${smallName.nom[2]} je ${amount(whole, rest)}?`, `How many ${smallName.en[1]} is ${amount(whole, rest)}?`),
    claim: (n) => t(`${amount(whole, rest)} je ${num(n)} ${small}.`, `${amount(whole, rest)} is ${num(n)} ${small}.`),
    answer,
    unit: small,
    slips: [
      rest * 10 < size && size > 10 && rest > 0 && slip(whole * size + shifted, `To je ${amount(whole, shifted)}.`, `That is ${amount(whole, shifted)}.`),
      wrongSize(whole * other + rest, change, other),
      rest * 10 >= size && size > 10 && Number.isInteger(shifted) && slip(whole * size + shifted, `To je jen ${amount(whole, shifted)}.`, `That is only ${amount(whole, shifted)}.`),
      rest > 0 && slip(whole + rest, `${capital(bigName.nom[0])} se nepočítá jako jeden ${smallName.nom[0]}.`, `A ${bigName.en[0]} does not count as one ${smallName.en[0]}.`),
      whole > 1 && slip((whole - 1) * size + rest, `To je jen ${amount(whole - 1, rest)}.`, `That is only ${amount(whole - 1, rest)}.`),
      slip((whole + 1) * size + rest, `To už je ${amount(whole + 1, rest)}.`, `That is already ${amount(whole + 1, rest)}.`),
      rest === 0 && size !== 10 && slip(whole * size + size / 2, `To je ${whole} ${big} a ještě kousek.`, `That is ${whole} ${big} and a bit more.`),
    ],
    hints: [
      say(
        `Kolik ${smallName.nom[2]} má 1 ${big}?`,
        `How many ${smallName.en[1]} are in 1 ${big}?`,
        bars(row([...same(whole, size, 'a', `1 ${big}`), ...(rest === 0 ? [] : [piece(restSize, 'b', `${rest} ${small}`)])], `? ${small}`)),
      ),
      rest === 0
        ? say(`1 ${big} = ${num(size)} ${small}. Vezmi to ${times(whole)}.`, `1 ${big} = ${num(size)} ${small}. Take that ${timesEn(whole)}.`)
        : say(`${whole} ${big} = ${num(whole * size)} ${small}. Teď přidej ještě ${rest} ${small}.`, `${whole} ${big} = ${num(whole * size)} ${small}. Now add ${rest} ${small}.`),
    ],
    solution:
      rest === 0
        ? say(`${whole} · ${num(size)} = ${num(answer)}.`, `${whole} · ${num(size)} = ${num(answer)}.`, bars(row(same(whole, size), num(answer))))
        : say(
            `${num(whole * size)} + ${rest} = ${num(answer)}.`,
            `${num(whole * size)} + ${rest} = ${num(answer)}.`,
            bars(row([...same(whole, size), piece(restSize, 'b', String(rest))], num(answer))),
          ),
  };
}

/** "3 000 g = 3 kg". */
export function convertBack({ big, size, small }: Change, answer: number): Problem {
  const amount = answer * size;
  const check = (n: number): Slip =>
    slip(n, `Zkouška: ${n} ${big} je ${num(n * size)} ${small}.`, `Check it: ${n} ${big} is ${num(n * size)} ${small}.`);
  return {
    key: `${amount} ${small} v ${big}`,
    prompt: t(`Kolik ${UNITS[big].nom[2]} je ${num(amount)} ${small}?`, `How many ${UNITS[big].en[1]} is ${num(amount)} ${small}?`),
    claim: (n) => t(`${num(amount)} ${small} je ${num(n)} ${big}.`, `${num(amount)} ${small} is ${num(n)} ${big}.`),
    answer,
    unit: big,
    slips: [
      size > 10 && slip(answer * 10, `Zkouška: ${answer * 10} ${big} je ${num(answer * 10 * size)} ${small}. To je moc.`, `Check it: ${answer * 10} ${big} is ${num(answer * 10 * size)} ${small}. That is too much.`),
      check(answer + 1),
      answer > 1 && check(answer - 1),
      size === 10 && slip(amount * 10, `${capital(UNITS[big].nom[1])} jsou delší, takže jich musí být méně.`, `${capital(UNITS[big].en[1])} are longer, so there must be fewer of them.`),
      check(answer + 2),
    ],
    near: [1, -1, 2, -2],
    hints: [
      say(`Kolik ${UNITS[small].nom[2]} má 1 ${big}?`, `How many ${UNITS[small].en[1]} are in 1 ${big}?`, bars(row(same(answer, size, 'a', num(size)), `${num(amount)} ${small}`))),
      say(`1 ${big} = ${num(size)} ${small}. Kolikrát se to vejde do ${num(amount)}?`, `1 ${big} = ${num(size)} ${small}. How many times does that fit into ${num(amount)}?`),
    ],
    solution: say(`${answer} · ${num(size)} = ${num(amount)}, takže ${answer} ${big}.`, `${answer} · ${num(size)} = ${num(amount)}, so ${answer} ${big}.`, bars(row(same(answer, size, 'a', `1 ${big}`), num(amount)))),
  };
}

/** Half a metre, a kilometre and a half, a quarter of a kilogram. */
export function partOfUnit(
  change: Change,
  { cs, en, parts, take }: { cs: string; en: string; parts: 2 | 4; take: number },
): Problem {
  const { big, size, small } = change;
  const one = size / parts;
  const answer = one * take;
  const name = UNITS[big].nom[0];
  const nameEn = UNITS[big].en[0];
  const [half, halfEn] = parts === 2 ? ['půl', 'half a'] : ['čtvrt', 'a quarter of a'];
  return {
    key: `${cs} v ${small}`,
    prompt: t(`Kolik ${UNITS[small].nom[2]} je ${cs}?`, `How many ${UNITS[small].en[1]} is ${en}?`),
    claim: (n) => t(`${capital(cs)} je ${num(n)} ${small}.`, `${capital(en)} is ${num(n)} ${small}.`),
    answer,
    unit: small,
    slips: [
      wrongSize(answer / 10, change, size / 10),
      slip(answer + one, `To je o ${half} ${name}u více.`, `That is ${halfEn} ${nameEn} too much.`),
      take > 1 && slip(answer - one, `To je o ${half} ${name}u méně.`, `That is ${halfEn} ${nameEn} too little.`),
      take === 1 && slip(one / 2, `Zkouška: ${parts} · ${one / 2} = ${num((parts * one) / 2)}. Celek má ale ${num(size)}.`, `Check it: ${parts} · ${one / 2} = ${num((parts * one) / 2)}. But the whole has ${num(size)}.`),
      slip(answer * 2, 'To je dvakrát více, než má být.', 'That is twice as much as it should be.'),
    ],
    hints: [
      say(`Kolik ${UNITS[small].nom[2]} má celý ${name}?`, `How many ${UNITS[small].en[1]} are in a whole ${nameEn}?`, bars(row(same(parts, one, 'a', '?'), `1 ${big}`))),
      take === 1
        ? say(`Celý ${name} má ${num(size)} ${small}. Rozděl to na ${parts} stejné díly.`, `A whole ${nameEn} has ${num(size)} ${small}. Split it into ${parts} equal parts.`)
        : parts === 2
          ? say(`Celý ${name} má ${num(size)} ${small} a půlka ${one} ${small}. Slož je dohromady.`, `A whole ${nameEn} has ${num(size)} ${small} and half of it ${one} ${small}. Put them together.`)
          : say(`Čtvrtina ${from(size)} ${num(size)} je ${one}. Ty potřebuješ takové ${take}.`, `A quarter of ${num(size)} is ${one}. You need ${take} of them.`),
    ],
    solution:
      take === 1
        ? say(`${num(size)} : ${parts} = ${num(answer)}.`, `${num(size)} : ${parts} = ${num(answer)}.`, bars(row(same(parts, one), num(size))))
        : parts === 2
          ? say(`${num(answer - one)} + ${one} = ${num(answer)}.`, `${num(answer - one)} + ${one} = ${num(answer)}.`, bars(row(same(take, one), num(answer))))
          : say(`${take} · ${one} = ${num(answer)}.`, `${take} · ${one} = ${num(answer)}.`, bars(row([...same(take, one), ...same(parts - take, one, 'muted')], num(size)))),
  };
}

/** What is missing to a full metre, kilometre or kilogram. */
export function missing(change: Change, have: number, story: Text, prompt: Text, claim: (n: number) => Text): Problem {
  const { big, size, small } = change;
  const answer = size - have;
  const step = size / 10;
  const check = (n: number): Slip =>
    slip(
      n,
      `Zkouška: ${have} + ${n} = ${num(have + n)}. To je ${have + n > size ? 'moc' : 'málo'}.`,
      `Check it: ${have} + ${n} = ${num(have + n)}. That is too ${have + n > size ? 'much' : 'little'}.`,
    );
  return {
    key: `${have} ${small} do 1 ${big}`,
    story,
    prompt,
    claim,
    answer,
    unit: small,
    slips: [
      slip(size + have, `Tady se to sečetlo. Hledáš, kolik chybí do ${num(size)}.`, `This was added. You are looking for what is missing to ${num(size)}.`),
      have !== answer && slip(have, 'Tolik už tam je. Kolik ještě chybí?', 'That much is there already. How much is missing?'),
      check(answer + step),
      answer > step && check(answer - step),
      wrongSize(answer / 10, change, size / 10),
    ],
    hints: [
      say(
        `Kolik ${UNITS[small].nom[2]} má celý ${UNITS[big].nom[0]}?`,
        `How many ${UNITS[small].en[1]} are in a whole ${UNITS[big].en[0]}?`,
        bars(row([piece(have, 'a', `${have} ${small}`), asked(answer)], `1 ${big}`)),
      ),
      say(`1 ${big} = ${num(size)} ${small}. Kolik chybí od ${have} do ${num(size)}?`, `1 ${big} = ${num(size)} ${small}. How much is missing from ${have} to ${num(size)}?`),
    ],
    solution: say(`${num(size)} − ${have} = ${answer}.`, `${num(size)} − ${have} = ${answer}.`, bars(row([piece(have), asked(answer, String(answer))], num(size)))),
  };
}
