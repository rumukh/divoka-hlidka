/** units.length: metres, centimetres, millimetres, kilometres. */

import { NOUNS, count, num, verb } from '../czech';
import { countEn } from '../english';
import type { Explanation, Generator, HuntTask, Rng, Text, Tier } from '../types';
import { BURT, CHILDREN, SKOKAN, atPost } from './cast';
import { CM_MM, KM_M, M_CM, convert, convertBack, missing, partOfUnit, wrongSize } from './changes';
import { asked, bars, chance, expr, farApart, hunt, piece, pose, row, same, say, slip, t, weighted } from './kit';
import type { Problem } from './kit';

const SKILL = 'units.length';

export const length: Generator = (tier, mechanic, rng, wish) =>
  mechanic === 'hunt' ? swarm(tier, rng) : pose(SKILL, tier, mechanic, rng, problem(tier, rng, atPost(wish)));

type Ask = (rng: Rng, post: boolean) => Problem;

const problem = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1
    ? weighted<Ask>(rng, [[metresToCentimetres, 5], [toOneMetre, 2], [tieOn, 2]])(rng, post)
    : tier === 2
      ? weighted<Ask>(rng, [[small, 4], [far, 4], [toOneKilometre, 2]])(rng, post)
      : weighted<Ask>(rng, [[cutOff, 4], [equalPieces, 2], [gaps, 3], [together, 2]])(rng, post);

// ---------------------------------------------------------------------------------------------
// Tier 1: metres and centimetres
// ---------------------------------------------------------------------------------------------

function metresToCentimetres(rng: Rng): Problem {
  if (chance(rng, 0.2)) {
    return partOfUnit(M_CM, rng.pick([
      { cs: 'půl metru', en: 'half a metre', parts: 2, take: 1 },
      { cs: 'metr a půl', en: 'a metre and a half', parts: 2, take: 3 },
      { cs: 'dva a půl metru', en: 'two and a half metres', parts: 2, take: 5 },
    ] as const));
  }
  const whole = rng.pick([1, 1, 1, 2, 2, 3]);
  const rest = weighted(rng, [
    [rng.int(1, 9), 3],
    [10 * rng.int(1, 9), 4],
    [rng.int(11, 99), 1],
    [0, 1],
  ]);
  return whole === 1 && rest === 0 ? convert(M_CM, rng.int(2, 6), 0) : convert(M_CM, whole, rest);
}

function toOneMetre(rng: Rng, post: boolean): Problem {
  const have = rng.pick([45, 55, 60, 65, 70, 75, 80, 85, 90]);
  const [who, whoEn] = post ? [BURT.name, `${BURT.name} the dachshund`] : [`Žabák ${SKOKAN.name}`, `${SKOKAN.name} the frog`];
  return missing(
    M_CM,
    have,
    t(`${who} skočil do dálky ${have} cm.`, `${whoEn} jumped ${have} cm.`),
    t('Kolik centimetrů mu chybí do 1 m?', 'How many centimetres is he short of 1 m?'),
    (n) => t(`Do 1 m mu ${verb(n, 'chybí', 'chybí')} ${n} cm.`, `He is ${n} cm short of 1 m.`),
  );
}

function tieOn(rng: Rng, post: boolean): Problem {
  const child = rng.pick(CHILDREN);
  const whole = rng.int(1, 2);
  const extra = rng.pick([5, 8, 15, 20, 25, 30, 40, 50, 60, 75]);
  const base = convert(M_CM, whole, extra);
  return {
    ...base,
    key: `${whole} m + ${extra} cm`,
    story: t(`Provázek na ${post ? 'balíky' : 'lampiony'} měří ${whole} m. ${child.name} k němu přiváže ještě ${extra} cm.`, `The string for the ${post ? 'parcels' : 'lanterns'} is ${whole} m long. ${child.name} ties on ${extra} cm more.`),
    prompt: t('Kolik centimetrů měří teď?', 'How many centimetres is it now?'),
    claim: (n) => t(`Teď měří ${num(n)} cm.`, `Now it is ${num(n)} cm long.`),
  };
}

// ---------------------------------------------------------------------------------------------
// Tier 2: millimetres and kilometres
// ---------------------------------------------------------------------------------------------

function small(rng: Rng, post: boolean): Problem {
  if (chance(rng, 0.3)) return convertBack(CM_MM, rng.int(2, 9));
  const whole = rng.int(1, 9);
  const rest = chance(rng, 0.65) ? rng.int(1, 9) : 0;
  const base = whole === 1 && rest === 0 ? convert(CM_MM, rng.int(2, 9), 0) : convert(CM_MM, whole, rest);
  if (whole <= 2 && rest > 0 && chance(rng, 0.6)) {
    const [animal, animalEn] = post ? (whole === 1 ? ['Oříšek', 'A nut'] : ['Známka', 'A stamp']) : whole === 1 ? ['Světluška', 'A firefly'] : ['Chroust', 'A cockchafer'];
    return {
      ...base,
      story: t(`${animal} měří ${whole} cm ${rest} mm.`, `${animalEn} is ${whole} cm ${rest} mm long.`),
      prompt: t('Kolik milimetrů to je?', 'How many millimetres is that?'),
      claim: (n) => t(`Je to ${num(n)} mm.`, `That is ${num(n)} mm.`),
    };
  }
  return base;
}

function far(rng: Rng): Problem {
  if (chance(rng, 0.25)) {
    return partOfUnit(KM_M, rng.pick([
      { cs: 'půl kilometru', en: 'half a kilometre', parts: 2, take: 1 },
      { cs: 'čtvrt kilometru', en: 'a quarter of a kilometre', parts: 4, take: 1 },
      { cs: 'kilometr a půl', en: 'a kilometre and a half', parts: 2, take: 3 },
    ] as const));
  }
  const whole = rng.int(1, 3);
  const rest = chance(rng, 0.7) ? rng.pick([50, 100, 200, 300, 400, 500, 600, 700, 800, 900]) : 0;
  if (whole === 1 && rest === 0) return convert(KM_M, rng.int(2, 5), 0);
  return convert(KM_M, whole, rest);
}

function toOneKilometre(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const have = rng.pick([250, 300, 350, 400, 550, 600, 650, 700, 750, 800, 850, 900]);
  return missing(
    KM_M,
    have,
    t(`Ke mlýnu je to 1 km. ${child.name} už má za sebou ${have} m.`, `It is 1 km to the mill. ${child.name} has already walked ${have} m.`),
    t('Kolik metrů ještě zbývá?', 'How many metres are left?'),
    (n) => t(`Zbývá ještě ${num(n)} m.`, `${num(n)} m are left.`),
  );
}

// ---------------------------------------------------------------------------------------------
// Tier 3: cutting, putting together, gaps between lanterns
// ---------------------------------------------------------------------------------------------

/** 1 m 20 cm minus 35 cm: the metre has to be changed. */
function cutOff(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const rest = 5 * rng.int(1, 8);
  const cut = rest + 5 * rng.int(1, 9);
  const whole = 100 + rest;
  const answer = whole - cut;
  return {
    key: `1 m ${rest} cm − ${cut} cm`,
    story: t(`Provázek měří 1 m ${rest} cm. ${child.name} z něj odstřihne ${cut} cm.`, `A string is 1 m ${rest} cm long. ${child.name} cuts off ${cut} cm.`),
    prompt: t('Kolik centimetrů zbude?', 'How many centimetres are left?'),
    claim: (n) => t(`Zbude ${num(n)} cm.`, `${num(n)} cm are left.`),
    answer,
    unit: 'cm',
    slips: [
      slip(100 + (cut - rest), `Od ${rest} se ${cut} odečíst nedá. Nejdřív rozměň metr na centimetry.`, `You cannot take ${cut} from ${rest}. Change the metre into centimetres first.`),
      slip(whole + cut, 'Odstřižený kousek ubyl, takže se odčítá.', 'The piece was cut off, so take it away.'),
      slip(100 - cut, `Zapomnělo se na těch ${rest} cm navíc.`, `The extra ${rest} cm were forgotten.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    hints: [
      say(
        `Převeď si celou délku na centimetry. Kolik je 1 m ${rest} cm?`,
        `Turn the whole length into centimetres. How much is 1 m ${rest} cm?`,
        bars(row([asked(answer), piece(cut, 'muted', `− ${cut} cm`)], `1 m ${rest} cm`)),
      ),
      say(`Je to ${whole} cm. Teď uber ${cut}.`, `It is ${whole} cm. Now take away ${cut}.`, expr(`${whole} − ${cut} = □`)),
    ],
    solution: say(`1 m ${rest} cm = ${whole} cm a ${whole} − ${cut} = ${answer}.`, `1 m ${rest} cm = ${whole} cm and ${whole} − ${cut} = ${answer}.`, bars(row([asked(answer, String(answer)), piece(cut, 'muted')], String(whole)))),
  };
}

/** One string cut into equal pieces. */
function equalPieces(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const [parts, each] = rng.pick([[2, 60], [2, 70], [2, 75], [2, 80], [2, 90], [3, 40], [3, 50], [3, 60], [4, 30], [4, 40], [4, 50], [5, 30], [5, 40], [6, 20], [4, 35], [3, 45]] as const);
  const whole = parts * each;
  const [m, cm] = [Math.floor(whole / 100), whole % 100];
  const amount = cm === 0 ? `${m} m` : `${m} m ${cm} cm`;
  return {
    key: `${amount} na ${parts}`,
    story: t(`Provázek měří ${amount}. ${child.name} ho rozstřihne na ${parts} ${parts < 5 ? 'stejné kusy' : 'stejných kusů'}.`, `A string is ${amount} long. ${child.name} cuts it into ${parts} equal pieces.`),
    prompt: t('Kolik centimetrů měří jeden kus?', 'How many centimetres is one piece?'),
    claim: (n) => t(`Jeden kus měří ${num(n)} cm.`, `One piece is ${num(n)} cm long.`),
    answer: each,
    unit: 'cm',
    slips: [
      slip(whole - parts, `Tohle je ${whole} − ${parts}. Rozstřihnout na stejné kusy znamená dělit.`, `That is ${whole} − ${parts}. Cutting into equal pieces means dividing.`),
      slip(each + 10, `Zkouška: ${parts} · ${each + 10} = ${parts * (each + 10)}. To je moc.`, `Check it: ${parts} · ${each + 10} = ${parts * (each + 10)}. That is too much.`),
      slip(each - 10, `Zkouška: ${parts} · ${each - 10} = ${parts * (each - 10)}. To je málo.`, `Check it: ${parts} · ${each - 10} = ${parts * (each - 10)}. That is too little.`),
      parts !== 2 && whole % 20 === 0 && slip(whole / 2, 'Tak to vyjde, když jsou kusy jen dva.', 'That is the length when there are only two pieces.'),
      slip(each + 5, `Zkouška: ${parts} · ${each + 5} = ${parts * (each + 5)}. To je moc.`, `Check it: ${parts} · ${each + 5} = ${parts * (each + 5)}. That is too much.`),
    ],
    hints: [
      say(`Převeď si ${amount} na centimetry.`, `Turn ${amount} into centimetres.`, bars(row(same(parts, each, 'ask', '?'), amount))),
      say(`Je to ${whole} cm. Kolik je ${whole} : ${parts}?`, `It is ${whole} cm. What is ${whole} : ${parts}?`),
    ],
    solution: say(`${whole} : ${parts} = ${each}.`, `${whole} : ${parts} = ${each}.`, bars(row(same(parts, each), String(whole)))),
  };
}

/** Five lanterns have only four gaps between them, and so have five letters that dry on a string after the storm. */
function gaps(rng: Rng, post: boolean): Problem {
  const thing = post ? NOUNS.letter : NOUNS.lampion;
  const [hang, hangEn, things] = post ? ['se suší', 'are drying on a string', 'letters'] : ['visí', 'hang on a string', 'lanterns'];
  const lanterns = rng.int(4, 7);
  const gap = rng.pick([20, 25, 30, 40, 50]);
  const answer = (lanterns - 1) * gap;
  return {
    key: `${lanterns} ${thing.nom[2]} po ${gap} cm`,
    story: t(
      `Na provázku ${hang} ${count(lanterns, thing)}. Mezi sousedními je vždy ${gap} cm.`,
      `${countEn(lanterns, thing)} ${hangEn}. There are always ${gap} cm between neighbours.`,
    ),
    prompt: t('Kolik centimetrů je od prvního k poslednímu?', 'How many centimetres is it from the first to the last?'),
    claim: (n) => t(`Od prvního k poslednímu je to ${num(n)} cm.`, `From the first to the last it is ${num(n)} cm.`),
    answer,
    unit: 'cm',
    slips: [
      slip(lanterns * gap, `Mezer je o jednu méně než ${thing.nom[2]}. Nakresli si to.`, `There is one gap fewer than ${things}. Draw it.`),
      slip((lanterns - 2) * gap, 'Jedna mezera tu ještě chybí. Nakresli si to.', 'One gap is still missing. Draw it.'),
      slip(gap, 'To je jen jedna mezera.', 'That is only one gap.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    hints: [
      say(`Kolik je mezi nimi mezer? Spočítej mezery, ne ${thing.acc[1]}.`, `How many gaps are there? Count the gaps, not the ${things}.`, {
        kind: 'dots', icon: post ? 'letter' : 'lantern', groups: Array.from({ length: lanterns }, () => 1),
      }),
      say(`Mezi ${lanterns} ${thing.nom[1]} ${verb(lanterns - 1, 'je', 'jsou')} ${lanterns - 1} ${lanterns - 1 < 5 ? 'mezery' : 'mezer'} po ${gap} cm.`, `Between ${lanterns} ${things} there are ${lanterns - 1} gaps of ${gap} cm.`),
    ],
    solution: say(`${count(lanterns - 1, NOUNS.gap)}: ${lanterns - 1} · ${gap} = ${answer}.`, `${lanterns - 1} gaps: ${lanterns - 1} · ${gap} = ${answer}.`, bars(row(same(lanterns - 1, gap), String(answer)))),
  };
}

/** Two lengths in different units. */
function together(rng: Rng): Problem {
  const a = 100 + 5 * rng.int(2, 16);
  const b = 5 * rng.int(9, 19);
  const answer = a + b;
  const child = rng.pick(CHILDREN);
  return {
    key: `1 m ${a - 100} cm + ${b} cm`,
    story: t(`${child.name} má dva provázky. První měří 1 m ${a - 100} cm, druhý ${b} cm.`, `${child.name} has two strings. The first is 1 m ${a - 100} cm long, the second ${b} cm.`),
    prompt: t('Kolik centimetrů měří dohromady?', 'How many centimetres are they together?'),
    claim: (n) => t(`Dohromady měří ${num(n)} cm.`, `Together they are ${num(n)} cm long.`),
    answer,
    unit: 'cm',
    slips: [
      wrongSize(10 + (a - 100) + b, M_CM, 10),
      slip(answer - 100, 'Zapomnělo se na celý metr z prvního provázku.', 'The whole metre of the first string was forgotten.'),
      farApart(a, b) && slip(Math.abs(a - b), 'Hledáš délku dohromady, takže se sčítá.', 'You are looking for the length together, so add.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
    ],
    hints: [
      say(`Převeď první provázek na centimetry. Kolik je 1 m ${a - 100} cm?`, `Turn the first string into centimetres. How much is 1 m ${a - 100} cm?`, bars(row([piece(a, 'a', `1 m ${a - 100} cm`), piece(b, 'b', `${b} cm`)], '?'))),
      say(`Je to ${a} cm. Teď přičti ${b}.`, `It is ${a} cm. Now add ${b}.`, expr(`${a} + ${b} = □`)),
    ],
    solution: say(`${a} + ${b} = ${answer}.`, `${a} + ${b} = ${answer}.`, bars(row([piece(a), piece(b, 'b')], String(answer)))),
  };
}

// ---------------------------------------------------------------------------------------------
// Swarms: everything longer or shorter than…
// ---------------------------------------------------------------------------------------------

const MM: Partial<Record<string, number>> = { mm: 1, cm: 10, m: 1000, km: 1_000_000 };
const inMm = (label: string): number => {
  const [value, unit] = label.replace(/\u00A0(?=\d)/g, '').split(/[ \u00A0](?=[a-z])/) as [string, string];
  return Number(value.replace(/\D/g, '')) * (MM[unit] as number);
};

function swarm(tier: Tier, rng: Rng): HuntTask {
  const cm = (...values: number[]): string[] => values.map((v) => `${v} cm`);
  const m = (...values: number[]): string[] => values.map((v) => `${num(v)} m`);
  const mm = (...values: number[]): string[] => values.map((v) => `${v} mm`);
  const km = (...values: number[]): string[] => values.map((v) => `${v} km`);
  interface Border {
    id: string;
    longer: Text;
    shorter: Text;
    limit: number;
    long: string[];
    short: string[];
    /** What to turn everything into. */
    rule: [string, string];
  }
  const r = (low: number, high: number): number => rng.int(low, high);
  const borders: Record<Tier, Border[]> = {
    1: [
      {
        id: '1 m',
        longer: t('Chytej všechno delší než 1 m.', 'Catch everything longer than 1 m.'),
        shorter: t('Chytej všechno kratší než 1 m.', 'Catch everything shorter than 1 m.'),
        limit: 1000,
        long: [...cm(r(101, 109), 110, r(120, 190), 200), ...m(2, r(3, 9))],
        short: cm(99, r(80, 95), r(40, 70), r(11, 30), 10, r(2, 9)),
        rule: ['1 m = 100 cm. Porovnávej se stovkou.', '1 m = 100 cm. Compare with a hundred.'],
      },
      {
        id: '2 m',
        longer: t('Chytej všechno delší než 2 m.', 'Catch everything longer than 2 m.'),
        shorter: t('Chytej všechno kratší než 2 m.', 'Catch everything shorter than 2 m.'),
        limit: 2000,
        long: [...cm(r(201, 209), 210, r(220, 290), 300), ...m(3, r(4, 9))],
        short: [...cm(199, r(120, 190), 100, r(30, 90), 20), ...m(1)],
        rule: ['2 m = 200 cm. Porovnávej s tím.', '2 m = 200 cm. Compare with that.'],
      },
      {
        id: 'půl metru',
        longer: t('Chytej všechno delší než půl metru.', 'Catch everything longer than half a metre.'),
        shorter: t('Chytej všechno kratší než půl metru.', 'Catch everything shorter than half a metre.'),
        limit: 500,
        long: [...cm(51, r(55, 80), 90, 105, r(110, 150)), ...m(1)],
        short: cm(49, r(35, 45), 25, r(11, 20), 5, 15),
        rule: ['Půl metru je 50 cm. Porovnávej s tím.', 'Half a metre is 50 cm. Compare with that.'],
      },
    ],
    2: [
      {
        id: '5 cm',
        longer: t('Chytej všechno delší než 5 cm.', 'Catch everything longer than 5 cm.'),
        shorter: t('Chytej všechno kratší než 5 cm.', 'Catch everything shorter than 5 cm.'),
        limit: 50,
        long: [...mm(51, r(55, 70), 80, r(90, 120)), ...cm(6, r(7, 20))],
        short: [...mm(49, r(20, 45), 15, 8), ...cm(4, r(1, 3))],
        rule: ['5 cm = 50 mm. Převeď si všechno na milimetry.', '5 cm = 50 mm. Turn everything into millimetres.'],
      },
      {
        id: '1 km',
        longer: t('Chytej všechno delší než 1 km.', 'Catch everything longer than 1 km.'),
        shorter: t('Chytej všechno kratší než 1 km.', 'Catch everything shorter than 1 km.'),
        limit: 1_000_000,
        long: [...m(1001, 1100, 10 * r(120, 190), 2000), ...km(2, r(3, 9))],
        short: [...m(999, 900, 10 * r(50, 85), 100, r(20, 90)), ...cm(500)],
        rule: ['1 km = 1 000 m. Porovnávej s tím.', '1 km = 1 000 m. Compare with that.'],
      },
      {
        id: '3 cm',
        longer: t('Chytej všechno delší než 3 cm.', 'Catch everything longer than 3 cm.'),
        shorter: t('Chytej všechno kratší než 3 cm.', 'Catch everything shorter than 3 cm.'),
        limit: 30,
        long: [...mm(31, r(35, 60), 70, 100), ...cm(4, r(5, 12))],
        short: [...mm(29, r(15, 25), 9, 3), ...cm(2, 1)],
        rule: ['3 cm = 30 mm. Převeď si všechno na milimetry.', '3 cm = 30 mm. Turn everything into millimetres.'],
      },
    ],
    3: [
      {
        id: 'půl km',
        longer: t('Chytej všechno delší než půl kilometru.', 'Catch everything longer than half a kilometre.'),
        shorter: t('Chytej všechno kratší než půl kilometru.', 'Catch everything shorter than half a kilometre.'),
        limit: 500_000,
        long: [...m(501, 550, 10 * r(60, 90), 1050), ...km(1, r(2, 5))],
        short: [...m(499, 450, 10 * r(12, 40), 50, 5), ...cm(600)],
        rule: ['Půl kilometru je 500 m. Porovnávej s tím.', 'Half a kilometre is 500 m. Compare with that.'],
      },
      {
        id: '1 m všemi',
        longer: t('Chytej všechno delší než 1 m.', 'Catch everything longer than 1 m.'),
        shorter: t('Chytej všechno kratší než 1 m.', 'Catch everything shorter than 1 m.'),
        limit: 1000,
        long: [...cm(101, r(110, 180)), ...mm(1500, 2000), ...m(2), ...km(1)],
        short: [...cm(99, r(60, 90)), ...mm(900, 500, r(110, 300)), ...cm(10)],
        rule: ['1 m = 100 cm a taky 1 000 mm. Pozor na jednotky.', '1 m = 100 cm and also 1 000 mm. Watch the units.'],
      },
      {
        id: 'čtvrt metru',
        longer: t('Chytej všechno delší než čtvrt metru.', 'Catch everything longer than a quarter of a metre.'),
        shorter: t('Chytej všechno kratší než čtvrt metru.', 'Catch everything shorter than a quarter of a metre.'),
        limit: 250,
        long: [...cm(26, r(30, 45), 50, 75), ...mm(300), ...m(1)],
        short: [...cm(24, r(12, 20), 5), ...mm(240, 100, 80)],
        rule: ['Čtvrt metru je 25 cm. Porovnávej s tím.', 'A quarter of a metre is 25 cm. Compare with that.'],
      },
    ],
  };
  const border = rng.pick(borders[tier]);
  const longer = chance(rng, 0.65);
  const good = longer ? border.long : border.short;
  const bad = longer ? border.short : border.long;
  if (!good.every((label) => (longer ? inMm(label) > border.limit : inMm(label) < border.limit))) throw new Error(`wrong lengths for ${border.id}`);
  return hunt(SKILL, tier, rng, {
    key: `${longer ? '>' : '<'} ${border.id}:${rng.shuffle(good)[0]}`,
    prompt: longer ? border.longer : border.shorter,
    good,
    bad,
    hints: (goods, bads): Explanation[] => [
      say(...border.rule),
      say(
        `${goods[0]} je ${longer ? 'delší' : 'kratší'}, to chytej. ${bads[0]} je ${longer ? 'kratší' : 'delší'}, to nech letět.`,
        `${goods[0]} is ${longer ? 'longer' : 'shorter'}, catch it. ${bads[0]} is ${longer ? 'shorter' : 'longer'}, let it fly.`,
      ),
    ],
    solution: (goods) => {
      const sorted = goods.slice().sort((a, b) => inMm(a) - inMm(b));
      return say(`${longer ? 'Delší' : 'Kratší'} jsou: ${sorted.join(', ')}.`, `These are ${longer ? 'longer' : 'shorter'}: ${sorted.join(', ')}.`);
    },
  });
}
