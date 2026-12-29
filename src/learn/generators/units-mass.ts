/** units.mass: kilograms and grams, scales, and the first prices per weight. */

import { num, times, verb, withNum } from '../czech';
import { timesEn } from '../english';
import type { Generator, PickTask, Rng, Task, Text, Tier, TunnelTask } from '../types';
import { CHILDREN, atPost } from './cast';
import { KG_G, convert, convertBack, missing, partOfUnit, wrongSize } from './changes';
import {
  asked, bars, capital, chance, farApart, keyOf, piece, pose, range, row, same, say, shuffleOptions, slip, t, verdict, weighted,
} from './kit';
import type { Problem } from './kit';

const SKILL = 'units.mass' as const;

export const mass: Generator = (tier, mechanic, rng, wish) => {
  const post = atPost(wish);
  if (mechanic === 'pick' || mechanic === 'tunnel') {
    if (tier === 1 && chance(rng, 0.35)) return sense(rng, mechanic, post);
    if (tier === 2 && chance(rng, 0.2)) return heaviest(rng, mechanic, post);
  }
  return pose(SKILL, tier, mechanic, rng, problem(tier, rng, post));
};

type Ask = (rng: Rng, post: boolean) => Problem;

const problem = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1
    ? weighted<Ask>(rng, [[kilograms, 5], [toOneKilogram, 3], [grams, 1]])(rng, post)
    : tier === 2
      ? weighted<Ask>(rng, [[together, 3], [howMuchHeavier, 3], [pourOff, 3], [unevenKilograms, 2]])(rng, post)
      : weighted<Ask>(rng, [[pricePer100, 4], [pricePerKilogram, 4], [crate, 3], [scales, 2]])(rng, post);

// ---------------------------------------------------------------------------------------------
// Tier 1: a kilogram has 1 000 grams, and what weighs how much
// ---------------------------------------------------------------------------------------------

const half = (rng: Rng): Problem =>
  partOfUnit(KG_G, rng.pick([
    { cs: 'půl kilogramu', en: 'half a kilogram', parts: 2, take: 1 },
    { cs: 'půl kilogramu', en: 'half a kilogram', parts: 2, take: 1 },
    { cs: 'kilogram a půl', en: 'a kilogram and a half', parts: 2, take: 3 },
  ] as const));

function kilograms(rng: Rng): Problem {
  if (chance(rng, 0.25)) return half(rng);
  const whole = rng.pick([1, 1, 2, 2, 3]);
  return chance(rng, 0.7) ? convert(KG_G, whole, 100 * rng.int(1, 9)) : convert(KG_G, rng.int(2, 6), 0);
}

const grams = (rng: Rng): Problem => convertBack(KG_G, rng.int(2, 9));

const HARVEST = [
  { cs: 'hub', en: 'mushrooms' },
  { cs: 'borůvek', en: 'blueberries' },
  { cs: 'malin', en: 'raspberries' },
  { cs: 'ořechů', en: 'nuts' },
  { cs: 'jahod', en: 'strawberries' },
  { cs: 'kaštanů', en: 'chestnuts' },
] as const;

function toOneKilogram(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const food = rng.pick(HARVEST);
  const have = 100 * rng.int(2, 9);
  return chance(rng, 0.5)
    ? missing(
        KG_G,
        have,
        t(`${child.name} sbírá ${food.cs === 'hub' ? 'houby' : ACCUSATIVE[food.cs]} do košíku. Už jich má ${have} g.`, `${child.name} is picking ${food.en}. The basket already holds ${have} g.`),
        t('Kolik gramů ještě chybí do 1 kg?', 'How many grams are missing to 1 kg?'),
        (n) => t(`Do 1 kg ještě chybí ${n} g.`, `${n} g are still missing to 1 kg.`),
      )
    : missing(
        KG_G,
        have,
        t(`Na levé misce vah leží 1 kg ${food.cs}, na pravé závaží ${have} g.`, `The left pan of the scales holds 1 kg of ${food.en}, the right one a weight of ${have} g.`),
        t('Kolik gramů přidáš vpravo, aby byly váhy v rovnováze?', 'How many grams must you add on the right to balance the scales?'),
        (n) => t(`Vpravo přidej ${n} g a váhy budou v rovnováze.`, `Add ${n} g on the right and the scales will balance.`),
      );
}

const ACCUSATIVE: Record<string, string> = {
  borůvek: 'borůvky', malin: 'maliny', ořechů: 'ořechy', jahod: 'jahody', kaštanů: 'kaštany',
};

/** What a weight feels like. */
const FEEL: Record<string, readonly [string, string]> = {
  '1 g': ['1 g váží asi kancelářská sponka.', 'A paper clip weighs about 1 g.'],
  '5 g': ['5 g váží list papíru.', 'A sheet of paper weighs 5 g.'],
  '100 g': ['100 g váží tabulka čokolády.', 'A bar of chocolate weighs 100 g.'],
  '500 g': ['500 g je půl kila, třeba velký kelímek jogurtu.', '500 g is half a kilo, like a big pot of yogurt.'],
  '1 kg': ['1 kg váží pytlík mouky.', 'A bag of flour weighs 1 kg.'],
  '10 kg': ['10 kg váží plný kbelík vody.', 'A full bucket of water weighs 10 kg.'],
  '100 kg': ['100 kg váží pořádně velký chlap.', 'A really big man weighs 100 kg.'],
  '500 kg': ['500 kg váží kůň.', 'A horse weighs 500 kg.'],
};

interface Thing {
  id: string;
  /** "Kolik asi váží …?" and the same words at the start of a sentence. */
  cs: string;
  en: string;
  right: string;
  wrong: readonly string[];
  hint: readonly [string, string];
}

const THINGS: readonly Thing[] = [
  { id: 'ježek', cs: 'ježek Bodlík', en: 'Bodlík the hedgehog', right: '1 kg', wrong: ['1 g', '5 g', '100 kg', '10 kg'], hint: ['Ježek je velký asi jako bochník chleba.', 'A hedgehog is about as big as a loaf of bread.'] },
  { id: 'netopýr', cs: 'tvůj netopýr', en: 'your bat', right: '10 g', wrong: ['1 kg', '10 kg', '500 g'], hint: ['Netopýr je lehoučký. Váží asi jako dvě kostky cukru.', 'A bat is very light. It weighs about as much as two sugar cubes.'] },
  { id: 'sova', cs: 'sova Hůkalka', en: 'Hůkalka the owl', right: '500 g', wrong: ['5 g', '1 g', '10 kg', '100 kg'], hint: ['Sova je samé peří. Je lehčí než pytlík mouky.', 'An owl is all feathers. She is lighter than a bag of flour.'] },
  { id: 'vejce', cs: 'slepičí vejce', en: 'a hen’s egg', right: '60 g', wrong: ['1 g', '1 kg', '10 kg'], hint: ['Vejce je lehčí než tabulka čokolády.', 'An egg is lighter than a bar of chocolate.'] },
  { id: 'taška', cs: 'školní taška', en: 'a school bag', right: '4 kg', wrong: ['5 g', '100 g', '100 kg'], hint: ['V tašce je několik knih. Uneseš ji, ale lehká není.', 'There are several books in the bag. You can carry it, but it is not light.'] },
  { id: 'čokoláda', cs: 'tabulka čokolády', en: 'a bar of chocolate', right: '100 g', wrong: ['1 g', '1 kg', '10 kg'], hint: ['Vzpomeň si, co je napsané na obalu.', 'Remember what is written on the wrapper.'] },
  { id: 'kráva', cs: 'kráva', en: 'a cow', right: '600 kg', wrong: ['100 g', '1 kg', '10 kg'], hint: ['Kráva je těžší než několik dospělých lidí dohromady.', 'A cow is heavier than several grown-ups together.'] },
  { id: 'papír', cs: 'list papíru', en: 'a sheet of paper', right: '5 g', wrong: ['500 g', '1 kg', '100 g'], hint: ['List papíru v ruce skoro necítíš.', 'You hardly feel a sheet of paper in your hand.'] },
  { id: 'chleba', cs: 'bochník chleba', en: 'a loaf of bread', right: '1 kg', wrong: ['1 g', '5 g', '10 kg', '100 kg'], hint: ['Bochník uneseš v jedné ruce, ale trochu váží.', 'You can carry a loaf in one hand, but it has some weight.'] },
];

const POST_THINGS: readonly Thing[] = [
  { id: 'poletuška', cs: 'tvoje poletuška', en: 'your flying squirrel', right: '150 g', wrong: ['1 g', '10 kg', '100 kg'], hint: ['Poletuška se vejde do dlaně. Je o trochu těžší než tabulka čokolády.', 'A flying squirrel fits into your hand. It is a little heavier than a bar of chocolate.'] },
  { id: 'veverka', cs: 'veverka Zrzka', en: 'Zrzka the red squirrel', right: '300 g', wrong: ['5 g', '10 kg', '100 kg'], hint: ['Veverka váží asi jako tři tabulky čokolády.', 'A red squirrel weighs about as much as three bars of chocolate.'] },
  { id: 'jezevčík', cs: 'jezevčík Buřt', en: 'Buřt the dachshund', right: '9 kg', wrong: ['5 g', '100 g', '100 kg'], hint: ['Jezevčíka uneseš v náručí, ale lehký není.', 'You can carry a dachshund in your arms, but he is not light.'] },
  { id: 'dopis', cs: 'obyčejný dopis', en: 'an ordinary letter', right: '20 g', wrong: ['500 g', '1 kg', '10 kg'], hint: ['Dopis je obálka a v ní dva nebo tři listy papíru.', 'A letter is an envelope with two or three sheets of paper in it.'] },
  ...THINGS.filter(({ id }) => ['ježek', 'vejce', 'taška', 'čokoláda', 'papír', 'chleba'].includes(id)),
];

function sense(rng: Rng, mechanic: 'pick' | 'tunnel', post: boolean): Task {
  const thing = rng.pick(post ? POST_THINGS : THINGS);
  const [first, second] = rng.shuffle(thing.wrong) as [string, string];
  const solution = say(
    `${capital(thing.cs)} váží asi ${thing.right}.`,
    `${capital(thing.en)} weighs about ${thing.right}.`,
  );
  const grammes = FEEL['1 g'] as readonly [string, string];
  const kilos = FEEL['1 kg'] as readonly [string, string];
  const base = {
    skill: SKILL,
    tier: 1 as const,
    key: keyOf(SKILL, `váží ${thing.id}`),
    hints: [
      say(...thing.hint),
      thing.right === '1 kg'
        ? say(`${grammes[0]} Ježek i chleba jsou mnohem těžší.`, `${grammes[1]} Hedgehogs and loaves are much heavier.`)
        : say(`${grammes[0]} ${kilos[0]}`, `${grammes[1]} ${kilos[1]}`),
    ],
  };
  if (mechanic === 'tunnel') {
    const truth = chance(rng, 0.5);
    const shown = truth ? thing.right : first;
    const task: TunnelTask = {
      ...base,
      mechanic,
      prompt: t(
        `${capital(thing.cs)} váží asi ${shown}.`,
        `${capital(thing.en)} weighs about ${shown}.`,
      ),
      truth,
      solution: verdict(solution, truth),
    };
    return task;
  }
  const label = (text: string): string => t(text, text).cs;
  const task: PickTask = {
    ...base,
    mechanic,
    prompt: t(`Kolik asi váží ${thing.cs}?`, `About how much does ${thing.en} weigh?`),
    ...shuffleOptions(
      rng,
      { label: label(thing.right) },
      [first, second].map((wrong) => ({ label: label(wrong), why: t(...(FEEL[wrong] as [string, string])) })),
    ),
    solution,
  };
  return task;
}

// ---------------------------------------------------------------------------------------------
// Tier 2: together, how much heavier, what is left, the heaviest one
// ---------------------------------------------------------------------------------------------

const NEARLY = [
  (answer: number) => slip(answer + 100, 'Skoro, jen je tu o jednu stovku více.', 'Almost, just one hundred too many.'),
  (answer: number) => answer > 100 && slip(answer - 100, 'Skoro, jen tu jedna stovka chybí.', 'Almost, just one hundred is missing.'),
] as const;

function together(rng: Rng): Problem {
  const [one, two] = rng.shuffle(CHILDREN) as [(typeof CHILDREN)[number], (typeof CHILDREN)[number]];
  const food = rng.pick(HARVEST);
  const a = 50 * rng.int(4, 11);
  const b = 50 * rng.pick(range(3, Math.min(11, 20 - a / 50)).filter((n) => 50 * n !== a));
  const answer = a + b;
  return {
    key: `${a} g + ${b} g`,
    story: t(`${one.name} má v košíku ${a} g ${food.cs}, ${two.name} ${b} g.`, `${one.name} has ${a} g of ${food.en} in the basket, ${two.name} has ${b} g.`),
    prompt: t('Kolik gramů mají dohromady?', 'How many grams do they have together?'),
    claim: (n) => t(`Dohromady mají ${num(n)} g.`, `Together they have ${num(n)} g.`),
    answer,
    unit: 'g',
    slips: [
      a % 100 === 50 && b % 100 === 50 && slip(answer - 100, 'Dvě padesátky dají ještě jednu stovku.', 'Two fifties make one more hundred.'),
      farApart(a, b) && slip(Math.abs(a - b), 'To je rozdíl. Hledáš, kolik mají dohromady.', 'That is the difference. You are looking for how much they have together.'),
      ...NEARLY.map((each) => each(answer)),
      slip(answer + 50, 'Skoro, jen je tu o jednu padesátku více.', 'Almost, just one fifty too many.'),
      slip(answer - 50, 'Skoro, jen tu jedna padesátka chybí.', 'Almost, just one fifty is missing.'),
    ],
    hints: [
      say('Sečti nejdřív celé stovky.', 'Add the full hundreds first.', bars(row([piece(a, 'a', `${a} g`), piece(b, 'b', `${b} g`)], '?'))),
      a % 100 === 0 && b % 100 === 0
        ? say(`Počítej na stovky: ${a / 100} a ${b / 100}.`, `Count in hundreds: ${a / 100} and ${b / 100}.`)
        : say(
            `Stovky dají ${100 * (Math.floor(a / 100) + Math.floor(b / 100))}. Teď přidej ${a % 100 === 50 && b % 100 === 50 ? 'dvě padesátky' : 'ještě 50'}.`,
            `The hundreds make ${100 * (Math.floor(a / 100) + Math.floor(b / 100))}. Now add ${a % 100 === 50 && b % 100 === 50 ? 'two fifties' : '50'}.`,
          ),
    ],
    solution: say(`${a} + ${b} = ${num(answer)}.`, `${a} + ${b} = ${num(answer)}.`, bars(row([piece(a), piece(b, 'b')], num(answer)))),
  };
}

interface Rivals {
  story: (heavy: string, light: number) => Text;
  /** The heavier one and the lighter one. */
  name: readonly [string, string];
  other: readonly [string, string];
  longer: readonly [string, string];
  labels: readonly [readonly [string, string], readonly [string, string]];
}
const RIVALS: Record<'valley' | 'post', Rivals> = {
  valley: {
    story: (heavy, light) => t(`Ježek Bodlík váží ${heavy} g. Sova Hůkalka váží ${light} g.`, `Bodlík the hedgehog weighs ${heavy} g. Hůkalka the owl weighs ${light} g.`),
    name: ['Bodlík', 'Bodlík'],
    other: ['Hůkalka', 'Hůkalka'],
    longer: ['Bodlíkův', 'Bodlík’s'],
    labels: [['Bodlík', 'Bodlík'], ['Hůkalka', 'Hůkalka']],
  },
  post: {
    story: (heavy, light) => t(`Velký balík váží ${heavy} g. Malý balík váží ${light} g.`, `The large parcel weighs ${heavy} g. The small parcel weighs ${light} g.`),
    name: ['velký balík', 'the large parcel'],
    other: ['malý balík', 'the small parcel'],
    longer: ['ten horní', 'the upper one'],
    labels: [['velký', 'large'], ['malý', 'small']],
  },
};

function howMuchHeavier(rng: Rng, post: boolean): Problem {
  const { story, name, other, longer, labels } = post ? RIVALS.post : RIVALS.valley;
  const heavy = 50 * rng.int(15, 22);
  const light = 50 * rng.int(8, 11);
  const answer = heavy - light;
  return {
    key: `${heavy} g − ${light} g`,
    story: story(num(heavy), light),
    prompt: t(`O kolik gramů je ${name[0]} těžší?`, `How many grams heavier is ${name[1]}?`),
    claim: (n) => t(`${capital(name[0])} je o ${num(n)} g těžší než ${other[0]}.`, `${capital(name[1])} is ${num(n)} g heavier than ${other[1]}.`),
    answer,
    unit: 'g',
    slips: [
      slip(heavy + light, 'Tolik váží oba dohromady. Hledáš rozdíl.', 'That is what they weigh together. You are looking for the difference.'),
      ...NEARLY.map((each) => each(answer)),
      slip(answer + 50, `Zkouška: ${light} + ${answer + 50} = ${num(heavy + 50)}. ${capital(name[0])} ale váží ${num(heavy)} g.`, `Check it: ${light} + ${answer + 50} = ${num(heavy + 50)}. But ${name[1]} weighs ${num(heavy)} g.`),
      answer > 50 && slip(answer - 50, `Zkouška: ${light} + ${answer - 50} = ${num(heavy - 50)}. ${capital(name[0])} ale váží ${num(heavy)} g.`, `Check it: ${light} + ${answer - 50} = ${num(heavy - 50)}. But ${name[1]} weighs ${num(heavy)} g.`),
    ],
    hints: [
      say(`Oba pásky začínají stejně. O kolik je ${longer[0]} delší?`, `Both strips start the same. By how much is ${longer[1]} longer?`, bars(
        row([piece(light), asked(answer)], num(heavy), t(...labels[0])),
        row([piece(light)], undefined, t(...labels[1])),
      )),
      say(`Kolik chybí od ${light} do ${num(heavy)}?`, `How much is missing from ${light} to ${num(heavy)}?`),
    ],
    solution: say(`${num(heavy)} − ${light} = ${answer}.`, `${num(heavy)} − ${light} = ${answer}.`, bars(
      row([piece(light), asked(answer, String(answer))], num(heavy), t(...labels[0])),
      row([piece(light)], undefined, t(...labels[1])),
    )),
  };
}

const STAPLES = [
  { cs: 'mouky', en: 'flour' },
  { cs: 'cukru', en: 'sugar' },
  { cs: 'rýže', en: 'rice' },
  { cs: 'hrachu', en: 'peas' },
] as const;

function pourOff(rng: Rng): Problem {
  const child = rng.pick(CHILDREN);
  const food = rng.pick(STAPLES);
  const whole = rng.pick([1000, 1000, 1000, 1500, 1200]);
  const amount = whole === 1000 ? '1 kg' : `1 kg ${whole - 1000} g`;
  const take = rng.pick([150, 250, 350, 400, 450, 550, 600, 650, 700, 750].filter((g) => g > whole - 1000));
  const answer = whole - take;
  return {
    key: `${amount} − ${take} g`,
    story: t(`V pytlíku je ${amount} ${food.cs}. ${child.name} z něj odsype ${take} g.`, `There is ${amount} of ${food.en} in the bag. ${child.name} pours out ${take} g.`),
    prompt: t('Kolik gramů v pytlíku zbude?', 'How many grams are left in the bag?'),
    claim: (n) => t(`V pytlíku zbude ${num(n)} g.`, `${num(n)} g are left in the bag.`),
    answer,
    unit: 'g',
    slips: [
      slip(whole + take, `${capital(food.cs)} ubylo, takže se odčítá.`, 'Some was poured out, so take it away.'),
      take % 100 === 50 && slip(answer + 100, `Zkouška: ${take} + ${answer + 100} = ${num(whole + 100)}. To je moc.`, `Check it: ${take} + ${answer + 100} = ${num(whole + 100)}. That is too much.`),
      take !== answer && slip(take, 'Tolik se odsypalo. Kolik zbylo?', 'That was poured out. How much is left?'),
      ...NEARLY.map((each) => each(answer)),
      whole - 900 > take && wrongSize(whole - 900 - take, KG_G, 100),
    ],
    hints: [
      say(whole === 1000 ? 'Převeď si 1 kg na gramy.' : `Převeď si ${amount} na gramy.`, `Turn ${amount} into grams.`, bars(row([asked(answer), piece(take, 'muted', `− ${take} g`)], amount))),
      say(`Je to ${num(whole)} g. Kolik je ${num(whole)} − ${take}?`, `It is ${num(whole)} g. What is ${num(whole)} − ${take}?`),
    ],
    solution: say(`${num(whole)} − ${take} = ${num(answer)}.`, `${num(whole)} − ${take} = ${num(answer)}.`, bars(row([asked(answer, num(answer)), piece(take, 'muted')], num(whole)))),
  };
}

const unevenKilograms = (rng: Rng): Problem =>
  chance(rng, 0.4)
    ? partOfUnit(KG_G, { cs: 'čtvrt kilogramu', en: 'a quarter of a kilogram', parts: 4, take: 1 })
    : convert(KG_G, rng.int(1, 3), rng.pick([50, 50, 150, 250, 350, 450, 750, 80, 20]));

/** Kilograms and grams side by side: which one weighs most? */
function heaviest(rng: Rng, mechanic: 'pick' | 'tunnel', post: boolean): Task {
  const kilo = rng.int(1, 3);
  const kiloGrams = kilo * 1000;
  const more = kiloGrams + rng.pick([20, 50, 100, 200]);
  const less = kiloGrams - rng.pick([10, 50, 100, 200]);
  const far = rng.pick([100, 90, 150]) * kilo;
  const g = (value: number): string => `${num(value)} g`;
  const kg = `${kilo} kg`;
  const inGrams = say(`Převeď si kilogramy na gramy. Kolik gramů je ${kg}?`, `Turn the kilograms into grams. How many grams is ${kg}?`);
  const label = (text: string): string => t(text, text).cs;
  if (mechanic === 'tunnel') {
    const truth = chance(rng, 0.5);
    const other = rng.pick([more, less]);
    const heavier = other > kiloGrams === truth;
    const task: TunnelTask = {
      skill: SKILL,
      tier: 2,
      mechanic,
      key: keyOf(SKILL, `${g(other)} a ${kg}`),
      prompt: heavier ? t(`${g(other)} je více než ${kg}.`, `${g(other)} is more than ${kg}.`) : t(`${g(other)} je méně než ${kg}.`, `${g(other)} is less than ${kg}.`),
      truth,
      hints: [inGrams, say(`${kg} = ${g(kiloGrams)}. Porovnej to ${withNum(other)} ${g(other)}.`, `${kg} = ${g(kiloGrams)}. Compare that with ${g(other)}.`)],
      solution: verdict(
        other > kiloGrams
          ? say(`${kg} = ${g(kiloGrams)} a ${g(other)} je více.`, `${kg} = ${g(kiloGrams)} and ${g(other)} is more.`)
          : say(`${kg} = ${g(kiloGrams)} a ${g(other)} je méně.`, `${kg} = ${g(kiloGrams)} and ${g(other)} is less.`),
        truth,
      ),
    };
    return task;
  }
  const kiloWins = chance(rng, 0.5);
  const right = kiloWins ? kg : g(more);
  const wrong = kiloWins ? [less, far] : [kiloGrams, less];
  const task: PickTask = {
    skill: SKILL,
    tier: 2,
    mechanic,
    key: keyOf(SKILL, `nejtěžší z ${kg}, ${g(kiloWins ? less : more)}`),
    prompt: post ? t('Na poště leží tři balíky. Který je nejtěžší?', 'There are three parcels at the post office. Which one is the heaviest?') : t('Na lucernách visí tři pytlíky. Který je nejtěžší?', 'Three bags hang on the lanterns. Which one is the heaviest?'),
    ...shuffleOptions(
      rng,
      { label: label(right) },
      wrong.map((value) =>
        value === kiloGrams
          ? { label: label(kg), why: t(`${kg} je ${g(kiloGrams)}. Je tu ještě těžší ${post ? 'balík' : 'pytlík'}.`, `${kg} is ${g(kiloGrams)}. There is a heavier ${post ? 'parcel' : 'bag'}.`) }
          : { label: label(g(value)), why: t(`${g(value)} je méně než ${kg}, protože ${kg} = ${g(kiloGrams)}.`, `${g(value)} is less than ${kg}, because ${kg} = ${g(kiloGrams)}.`) },
      ),
    ),
    hints: [inGrams, say(`${kg} = ${g(kiloGrams)}. Teď porovnej všechny tři.`, `${kg} = ${g(kiloGrams)}. Now compare all three.`)],
    solution: kiloWins
      ? say(`${kg} = ${g(kiloGrams)}, a to je víc než ${g(less)} i ${g(far)}.`, `${kg} = ${g(kiloGrams)}, and that is more than ${g(less)} and ${g(far)}.`)
      : say(`${kg} = ${g(kiloGrams)} a ${g(more)} je ještě víc.`, `${kg} = ${g(kiloGrams)} and ${g(more)} is even more.`),
  };
  return task;
}

// ---------------------------------------------------------------------------------------------
// Tier 3: prices per weight, the empty crate, balanced scales
// ---------------------------------------------------------------------------------------------

const PER_100: readonly { cs: string; en: string; prices: readonly number[] }[] = [
  { cs: 'sýra', en: 'cheese', prices: [20, 25, 30] },
  { cs: 'bonbonů', en: 'sweets', prices: [15, 20, 30] },
  { cs: 'ořechů', en: 'nuts', prices: [20, 30, 40] },
  { cs: 'malin', en: 'raspberries', prices: [20, 25, 30, 40] },
  { cs: 'rozinek', en: 'raisins', prices: [12, 15, 20] },
];

/** 100 g cost 20 Kč. How much is half a kilogram? */
function pricePer100(rng: Rng): Problem {
  const food = rng.pick(PER_100);
  const price = rng.pick(food.prices);
  const [hundreds, amount, amountEn] = rng.pick([
    [5, 'půl kilogramu', 'half a kilogram'],
    [5, 'půl kilogramu', 'half a kilogram'],
    [3, '300 g', '300 g'],
    [4, '400 g', '400 g'],
    [10, '1 kg', '1 kg'],
  ] as const);
  const answer = hundreds * price;
  const inWords = hundreds === 5 || hundreds === 10;
  return {
    key: `100 g za ${price} Kč, ${amount}`,
    story: t(`Na trhu stojí 100 g ${food.cs} ${price} Kč.`, `At the market, 100 g of ${food.en} cost ${price} Kč.`),
    prompt: t(`Kolik korun stojí ${amount} ${food.cs}?`, `How many crowns do ${amountEn} of ${food.en} cost?`),
    claim: (n) => t(`${capital(amount)} ${food.cs} stojí ${num(n)} Kč.`, `${capital(amountEn)} of ${food.en} costs ${num(n)} Kč.`),
    answer,
    unit: 'Kč',
    slips: [
      hundreds === 5 && price % 2 === 0 && slip(price / 2, 'Tohle je polovina ceny za 100 g. Půl kilogramu je ale 500 g.', 'This is half the price of 100 g. But half a kilogram is 500 g.'),
      hundreds === 5 && slip(price * 10, 'To je cena za celý kilogram.', 'That is the price of a whole kilogram.'),
      hundreds === 5 && slip(price * 2, 'To je cena za 200 g. Kolik gramů je půl kilogramu?', 'That is the price of 200 g. How many grams is half a kilogram?'),
      hundreds !== 5 && slip(answer + price, `To je cena za ${num((hundreds + 1) * 100)} g.`, `That is the price of ${num((hundreds + 1) * 100)} g.`),
      slip(answer - price, `To je cena za ${(hundreds - 1) * 100} g.`, `That is the price of ${(hundreds - 1) * 100} g.`),
      hundreds !== 10 && slip(price + hundreds, `Tady se sčítalo. Každých 100 g stojí ${price} Kč.`, `This was added. Every 100 g cost ${price} Kč.`),
      hundreds === 5 && slip(answer + price, 'To je cena za 600 g.', 'That is the price of 600 g.'),
    ],
    hints: [
      say(
        inWords ? `Kolik gramů je ${amount}?` : `Kolikrát se 100 g vejde do ${amount}?`,
        inWords ? `How many grams is ${amountEn}?` : `How many times do 100 g fit into ${amountEn}?`,
        hundreds === 5 ? bars(row(same(2, 1, 'a', '?'), '1 kg')) : bars(row(same(hundreds, 1, 'a', hundreds === 10 ? '100' : '100 g'), amount)),
      ),
      say(
        `${inWords ? `Je to ${num(hundreds * 100)} g, takže ${times(hundreds)} 100 g. ` : `Je to ${times(hundreds)}. `}Každých 100 g stojí ${price} Kč.`,
        `${inWords ? `It is ${num(hundreds * 100)} g, so ${timesEn(hundreds)} 100 g. ` : `${capital(timesEn(hundreds))}. `}Every 100 g cost ${price} Kč.`,
      ),
    ],
    solution: say(`${hundreds} · ${price} = ${answer}.`, `${hundreds} · ${price} = ${answer}.`, bars(row(same(hundreds, 1, 'a', String(price)), `${answer} Kč`))),
  };
}

const PER_KILO: readonly { cs: string; en: string; prices: readonly number[] }[] = [
  { cs: 'jablek', en: 'apples', prices: [28, 32, 36, 40, 44] },
  { cs: 'hrušek', en: 'pears', prices: [40, 44, 48, 60] },
  { cs: 'švestek', en: 'plums', prices: [40, 60, 80] },
  { cs: 'mrkve', en: 'carrots', prices: [20, 24, 28] },
  { cs: 'jahod', en: 'strawberries', prices: [100, 120, 160] },
  { cs: 'hroznů', en: 'grapes', prices: [60, 80] },
];

/** 1 kg costs 40 Kč. How much is a quarter, a half, a kilogram and a half? */
function pricePerKilogram(rng: Rng): Problem {
  const food = rng.pick(PER_KILO);
  const price = rng.pick(food.prices);
  const kind = rng.pick(['half', 'quarter', 'quarter', 'more'] as const);
  const [amount, amountEn] = {
    half: ['půl kilogramu', 'half a kilogram'],
    quarter: ['čtvrt kilogramu', 'a quarter of a kilogram'],
    more: ['kilogram a půl', 'a kilogram and a half'],
  }[kind] as [string, string];
  const answer = kind === 'half' ? price / 2 : kind === 'quarter' ? price / 4 : price + price / 2;
  const parts = kind === 'quarter' ? 4 : 2;
  return {
    key: `1 kg za ${price} Kč, ${amount}`,
    story: t(`Kilogram ${food.cs} stojí ${price} Kč.`, `A kilogram of ${food.en} costs ${price} Kč.`),
    prompt: t(`Kolik korun stojí ${amount}?`, `How many crowns does ${amountEn} cost?`),
    claim: (n) => t(`${capital(amount)} stojí ${num(n)} Kč.`, `${capital(amountEn)} costs ${num(n)} Kč.`),
    answer,
    unit: 'Kč',
    slips: [
      kind === 'quarter' && slip(price / 2, 'To je cena za půl kilogramu. Rozpůl ji ještě jednou.', 'That is the price of half a kilogram. Halve it once more.'),
      kind === 'quarter' && slip(price - 4, 'Čtvrt neznamená o 4 méně. Je to čtvrtina.', 'A quarter does not mean 4 less. It is one of four parts.'),
      kind === 'half' && slip(price * 2, 'To je cena za 2 kg.', 'That is the price of 2 kg.'),
      kind === 'half' && price % 4 === 0 && slip(price / 4, 'To je cena za čtvrt kilogramu.', 'That is the price of a quarter of a kilogram.'),
      kind === 'half' && slip(price - 2, 'Půl neznamená o 2 méně. Je to polovina.', 'Half does not mean 2 less. It is one of two parts.'),
      kind === 'more' && slip(price / 2, 'To je cena za tu půlku. Přidej ještě celý kilogram.', 'That is the price of the half. Add the whole kilogram.'),
      kind === 'more' && slip(price * 2, 'To je cena za 2 kg.', 'That is the price of 2 kg.'),
      kind === 'more' && price % 4 === 0 && slip(price + price / 4, 'To je cena za kilogram a čtvrt.', 'That is the price of a kilogram and a quarter.'),
      kind !== 'more' && slip(answer + 5, `Zkouška: ${parts} · ${answer + 5} = ${parts * (answer + 5)}. Kilogram ale stojí ${price} Kč.`, `Check it: ${parts} · ${answer + 5} = ${parts * (answer + 5)}. But a kilogram costs ${price} Kč.`),
      kind !== 'more' && answer > 5 && slip(answer - 2, `Zkouška: ${parts} · ${answer - 2} = ${parts * (answer - 2)}. Kilogram ale stojí ${price} Kč.`, `Check it: ${parts} · ${answer - 2} = ${parts * (answer - 2)}. But a kilogram costs ${price} Kč.`),
      kind === 'more' && slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
    ],
    hints: [
      kind === 'more'
        ? say('Kolik stojí půl kilogramu?', 'How much is half a kilogram?', bars(row([piece(2, 'a', `1 kg: ${price} Kč`), asked(1)], '?')))
        : say(
            `Na kolik dílů rozdělíš kilogram, když chceš ${kind === 'half' ? 'polovinu' : 'čtvrtinu'}?`,
            `Into how many parts do you split the kilogram to get a ${kind === 'half' ? 'half' : 'quarter'}?`,
            bars(row(same(parts, 1, 'ask', '?'), `1 kg: ${price} Kč`)),
          ),
      kind === 'more'
        ? say(`Půl kilogramu stojí ${price / 2} Kč. Teď přidej celý kilogram.`, `Half a kilogram costs ${price / 2} Kč. Now add the whole kilogram.`)
        : kind === 'half'
          ? say(`Rozděl ${price} Kč na dvě stejné části.`, `Split ${price} Kč into two equal parts.`)
          : say(`Půl kilogramu stojí ${price / 2} Kč. Čtvrt je polovina z toho.`, `Half a kilogram costs ${price / 2} Kč. A quarter is half of that.`),
    ],
    solution:
      kind === 'more'
        ? say(`${price} + ${price / 2} = ${answer}.`, `${price} + ${price / 2} = ${answer}.`, bars(row([piece(2, 'a', String(price)), piece(1, 'b', String(price / 2))], `${answer} Kč`)))
        : say(`${price} : ${parts} = ${answer}.`, `${price} : ${parts} = ${answer}.`, bars(row(same(parts, 1, 'a', String(answer)), `${price} Kč`))),
  };
}

/** A full crate, an empty crate, several equal pumpkins. */
function crate(rng: Rng): Problem {
  const [thing, thingsFew, thingsMany, one, thingEn, thingsEn] = rng.pick([
    ['dýně', 'stejné dýně', 'stejných dýní', 'jedna dýně', 'pumpkin', 'equal pumpkins'],
    ['meloun', 'stejné melouny', 'stejných melounů', 'jeden meloun', 'melon', 'equal melons'],
  ] as const);
  const pieces = rng.int(2, 6);
  const each = rng.int(2, 5);
  const empty = rng.int(1, 3);
  const full = pieces * each + empty;
  const divides = full % pieces === 0;
  return {
    key: `${full} kg, bedna ${empty} kg, ${pieces} ks`,
    story: t(
      `V bedně ${verb(pieces, 'je', 'jsou')} ${pieces} ${pieces < 5 ? thingsFew : thingsMany}. Plná bedna váží ${full} kg, prázdná ${empty} kg.`,
      `There are ${pieces} ${thingsEn} in a crate. The full crate weighs ${full} kg, the empty one ${empty} kg.`,
    ),
    prompt: t(`Kolik kilogramů váží ${one}?`, `How many kilograms does one ${thingEn} weigh?`),
    claim: (n) => t(`${capital(one)} váží ${n} kg.`, `One ${thingEn} weighs ${n} kg.`),
    answer: each,
    unit: 'kg',
    near: [1, -1, 2, -2],
    slips: [
      slip(full - empty, `Tolik váží všechny ${thing === 'meloun' ? 'melouny' : 'dýně'} dohromady.`, `That is the weight of all the ${thingEn}s together.`),
      divides && slip(full / pieces, 'Zapomnělo se na váhu prázdné bedny.', 'The weight of the empty crate was forgotten.'),
      slip(each + 1, `Zkouška: ${pieces} · ${each + 1} = ${pieces * (each + 1)} a s bednou ${pieces * (each + 1) + empty} kg. To je moc.`, `Check it: ${pieces} · ${each + 1} = ${pieces * (each + 1)}, with the crate ${pieces * (each + 1) + empty} kg. Too much.`),
      slip(each - 1, `Zkouška: ${pieces} · ${each - 1} = ${pieces * (each - 1)} a s bednou ${pieces * (each - 1) + empty} kg. To je málo.`, `Check it: ${pieces} · ${each - 1} = ${pieces * (each - 1)}, with the crate ${pieces * (each - 1) + empty} kg. Too little.`),
      slip(full - pieces, `Tady se odečetl počet kusů. ${full} jsou ale kilogramy.`, `The number of pieces was taken away. But ${full} are kilograms.`),
    ],
    hints: [
      say('Kolik váží to, co je v bedně?', 'How much do the things in the crate weigh?', bars(row([piece(empty, 'muted', String(empty)), ...same(pieces, each, 'ask', '?')], `${full} kg`))),
      say(`Bez bedny je to ${full - empty} kg. Kolik z toho váží ${one}?`, `Without the crate it is ${full - empty} kg. How much of that is one ${thingEn}?`),
    ],
    solution: say(
      `${full} − ${empty} = ${full - empty} a ${full - empty} : ${pieces} = ${each}.`,
      `${full} − ${empty} = ${full - empty} and ${full - empty} : ${pieces} = ${each}.`,
      bars(row([piece(empty, 'muted', String(empty)), ...same(pieces, each)], `${full} kg`)),
    ),
  };
}

/** Balanced scales with equal things on one side. */
function scales(rng: Rng): Problem {
  const pieces = rng.int(2, 5);
  const each = rng.pick(pieces === 2 ? [300, 350, 400, 450, 600] : pieces === 3 ? [200, 300, 400, 500] : pieces === 4 ? [150, 200, 250, 300, 400] : [200, 300, 400]);
  const whole = pieces * each;
  const kilos = Math.floor(whole / 1000);
  const rest = whole % 1000;
  const weights = [kilos > 0 ? `${kilos} kg` : '', rest > 0 ? `${rest} g` : ''].filter(Boolean).join(' a ');
  const weightsEn = weights.replace(' a ', ' and ');
  const number = ['', '', 'dvě', 'tři', 'čtyři', 'pět'][pieces] as string;
  const numberEn = ['', '', 'two', 'three', 'four', 'five'][pieces] as string;
  return {
    key: `${pieces} jablka = ${weights}`,
    story: t(
      `Váhy jsou v rovnováze. Vlevo ${verb(pieces, 'leží', 'leží')} ${number} ${pieces < 5 ? 'stejné hrušky' : 'stejných hrušek'}, vpravo závaží ${weights}.`,
      `The scales balance. On the left lie ${numberEn} equal pears, on the right weights of ${weightsEn}.`,
    ),
    prompt: t('Kolik gramů váží jedna hruška?', 'How many grams does one pear weigh?'),
    claim: (n) => t(`Jedna hruška váží ${num(n)} g.`, `One pear weighs ${num(n)} g.`),
    answer: each,
    unit: 'g',
    slips: [
      slip(whole, 'Tolik váží všechny hrušky dohromady.', 'That is what all the pears weigh together.'),
      kilos > 0 && rest > 0 && rest % pieces === 0 && slip(rest / pieces, 'Zapomnělo se na závaží 1 kg.', 'The weight of 1 kg was forgotten.'),
      kilos === 1 && (100 + rest) % pieces === 0 && slip((100 + rest) / pieces, 'Kilogram má 1 000 gramů, ne 100.', 'A kilogram has 1 000 grams, not 100.'),
      slip(each + 50, `Zkouška: ${pieces} · ${each + 50} = ${num(pieces * (each + 50))}. To je moc.`, `Check it: ${pieces} · ${each + 50} = ${num(pieces * (each + 50))}. That is too much.`),
      slip(each - 50, `Zkouška: ${pieces} · ${each - 50} = ${num(pieces * (each - 50))}. To je málo.`, `Check it: ${pieces} · ${each - 50} = ${num(pieces * (each - 50))}. That is too little.`),
      slip(each + 100, `Zkouška: ${pieces} · ${each + 100} = ${num(pieces * (each + 100))}. To je moc.`, `Check it: ${pieces} · ${each + 100} = ${num(pieces * (each + 100))}. That is too much.`),
    ],
    hints: [
      say('Kolik gramů leží vpravo celkem?', 'How many grams are on the right altogether?', bars(row(same(pieces, each, 'ask', '?'), weights.replace(' a ', ' + ')))),
      say(`Vpravo je ${num(whole)} g. Rozděl to na ${pieces} ${pieces < 5 ? 'hrušky' : 'hrušek'}.`, `There are ${num(whole)} g on the right. Split them among ${pieces} pears.`),
    ],
    solution: say(`${num(whole)} : ${pieces} = ${each}.`, `${num(whole)} : ${pieces} = ${each}.`, bars(row(same(pieces, each), num(whole)))),
  };
}
