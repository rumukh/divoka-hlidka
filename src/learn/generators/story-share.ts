/** story.share: sharing out, sharing with a remainder, "at least", "at most", meeting again. */

import { NOUNS, count, inNum, verb, words } from '../czech';
import { countEn } from '../english';
import type { Explanation, Generator, Rng, Tier } from '../types';
import { BATS, BURT, CHILDREN, GATHERERS, HUKALKA, JISKRA, KRIKLA, KUNKA, PYTLIK, SKOKAN, ZRZKA, atPost } from './cast';
import type { Person } from './cast';
import { EQUAL_PART, bars, capital, chance, expr, line, piece, pose, range, row, same, say, slip, t } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'story.share';

export const share: Generator = (tier, mechanic, rng, wish) => pose(SKILL, tier, mechanic, rng, rng.pick(STORIES[tier])(rng, atPost(wish)));

/** `post`: the same sums with other people and things, for world 2. */
type Story = (rng: Rng, post: boolean) => Problem;

type Told = Omit<Problem, 'claim'>;

const tell = (told: Told): Problem => ({ ...told, claim: (n) => t(`Vyjde ${n}.`, `It makes ${n}.`) });

const tooMany = (value: number, product: string, wanted: number): Slip =>
  slip(value, `Zkouška: ${product}. To je více než ${wanted}.`, `Check it: ${product}. That is more than ${wanted}.`);
const tooFew = (value: number, product: string, wanted: number): Slip =>
  slip(value, `Zkouška: ${product}. To je méně než ${wanted}.`, `Check it: ${product}. That is less than ${wanted}.`);

// ---------------------------------------------------------------------------------------------
// Tier 1: equal sharing without a remainder
// ---------------------------------------------------------------------------------------------

/** The part all exact divisions have in common. */
function exact(whole: number, divisor: number): Pick<Told, 'answer' | 'slips' | 'solution'> {
  const answer = whole / divisor;
  return {
    answer,
    slips: [
      slip(whole - divisor, `Tohle je ${whole} − ${divisor}. Rozdělit stejně ale znamená dělit.`, `That is ${whole} − ${divisor}. But sharing equally means dividing.`),
      tooMany(answer + 1, `${divisor} · ${answer + 1} = ${divisor * (answer + 1)}`, whole),
      tooFew(answer - 1, `${divisor} · ${answer - 1} = ${divisor * (answer - 1)}`, whole),
      tooMany(answer + 2, `${divisor} · ${answer + 2} = ${divisor * (answer + 2)}`, whole),
      answer > 3 && tooFew(answer - 2, `${divisor} · ${answer - 2} = ${divisor * (answer - 2)}`, whole),
      slip(whole + divisor, 'Tohle vyjde, když se čísla sečtou. Tady se ale dělí.', 'That is what you get by adding. But here you divide.'),
    ],
    solution: say(
      `${whole} : ${divisor} = ${answer}, protože ${divisor} · ${answer} = ${whole}.`,
      `${whole} : ${divisor} = ${answer}, because ${divisor} · ${answer} = ${whole}.`,
      bars(row(same(divisor, answer), String(whole))),
    ),
  };
}

const equalParts = (whole: number, parts: number): Explanation['figure'] =>
  bars(row(same(parts, whole / parts, 'ask', '?'), String(whole)));

/** How many does each one get? */
function shareOut(rng: Rng, post: boolean): Problem {
  const parts = rng.int(2, 6);
  const each = rng.int(3, parts > 4 ? 7 : 9);
  const whole = parts * each;
  const giver: Person = rng.pick(post ? GATHERERS : BATS);
  const child: Person = rng.pick(CHILDREN);
  const scenes = post
    ? [
        {
          id: 'veverčata',
          story: t(
            `${giver.name} dělí ${count(whole, NOUNS.nut, 'acc')} mezi ${count(parts, NOUNS.squirrelKit, 'acc')}. Každé dostane stejně.`,
            `${giver.name} shares ${countEn(whole, NOUNS.nut)} among ${countEn(parts, NOUNS.squirrelKit)}. Everyone gets the same.`,
          ),
          prompt: t('Kolik oříšků dostane každé?', 'How many nuts does each of them get?'),
        },
        {
          id: 'pytle',
          story: t(
            `Razítko rozdělí ${count(whole, NOUNS.parcel, 'acc')} do ${words(parts, 'gen')} pytlů, do každého stejně.`,
            `Razítko puts ${countEn(whole, NOUNS.parcel)} into ${countEn(parts, NOUNS.sack)}, the same number in each.`,
          ),
          prompt: t('Kolik balíků bude v jednom pytli?', 'How many parcels will be in one sack?'),
        },
        {
          id: 'řady dopisů',
          story: t(
            `${capital(inNum(parts))} ${parts} stejných řadách leží ${count(whole, NOUNS.letter)}.`,
            `${countEn(whole, NOUNS.letter)} lie in ${parts} equal rows.`,
          ),
          prompt: t('Kolik dopisů je v jedné řadě?', 'How many letters are in one row?'),
        },
        {
          id: 'obálky',
          story: t(
            `${child.name} rozdělí ${count(whole, NOUNS.stamp, 'acc')} do ${words(parts, 'gen')} obálek, do každé stejně.`,
            `${child.name} puts ${countEn(whole, NOUNS.stamp)} into ${countEn(parts, NOUNS.envelope)}, the same number in each.`,
          ),
          prompt: t('Kolik známek bude v jedné obálce?', 'How many stamps will be in one envelope?'),
        },
      ]
    : [
        {
          id: 'kamarádi',
          story: t(
            `${giver.name} dělí ${count(whole, NOUNS.mosquito, 'acc')} mezi ${count(parts, NOUNS.friend, 'acc')}. Každý dostane stejně.`,
            `${giver.name} shares ${countEn(whole, NOUNS.mosquito)} among ${countEn(parts, NOUNS.friend)}. Everyone gets the same.`,
          ),
          prompt: t('Kolik komárů dostane každý?', 'How many mosquitoes does each of them get?'),
        },
        {
          id: 'lekníny',
          story: t(
            `Na ${count(parts, NOUNS.waterlily, 'acc')} si sedá ${count(whole, NOUNS.frog)}, na každý stejně.`,
            `${countEn(whole, NOUNS.frog)} are sitting down on ${countEn(parts, NOUNS.waterlily)}, the same number on each.`,
          ),
          prompt: t('Kolik žab bude na jednom leknínu?', 'How many frogs will be on one water lily?'),
        },
        {
          id: 'řady',
          story: t(
            `${capital(inNum(parts))} ${parts} stejných řadách visí ${count(whole, NOUNS.lampion)}.`,
            `${countEn(whole, NOUNS.lampion)} hang in ${parts} equal rows.`,
          ),
          prompt: t('Kolik lampionů je v jedné řadě?', 'How many paper lanterns are in one row?'),
        },
        {
          id: 'krabičky',
          story: t(
            `${child.name} rozdělí ${count(whole, NOUNS.marble, 'acc')} do ${words(parts, 'gen')} krabiček, do každé stejně.`,
            `${child.name} puts ${countEn(whole, NOUNS.marble)} into ${countEn(parts, NOUNS.box)}, the same number in each.`,
          ),
          prompt: t('Kolik kuliček bude v jedné krabičce?', 'How many marbles will be in one box?'),
        },
      ].filter(({ id }) => id !== 'lekníny' || each <= 6);
  const scene = rng.pick(scenes);
  return tell({
    key: `${whole}:${parts} ${scene.id}`,
    story: scene.story,
    prompt: scene.prompt,
    ...exact(whole, parts),
    hints: [
      say(`Rozděl pásek ${whole} na ${count(parts, EQUAL_PART, 'acc')}. Kolik je v jednom?`, `Split the strip of ${whole} into ${parts} parts so that they are equal. How many are in one?`, equalParts(whole, parts)),
      say(`Zkus násobit: ${parts} krát kolik je ${whole}?`, `Try multiplying: ${parts} times what makes ${whole}?`, expr(`${parts} · □ = ${whole}`)),
    ],
  });
}

/** How many groups are there? */
function makeGroups(rng: Rng, post: boolean): Problem {
  const size = rng.int(2, 5);
  const groups = rng.int(3, 8);
  const whole = size * groups;
  const child = rng.pick(CHILDREN);
  const scene = rng.pick(post
    ? [
        {
          id: 'kabinky',
          story: t(
            `Do jedné kabinky lanovky se ${verb(size, 'vejde', 'vejdou')} ${count(size, NOUNS.child)}. Nahoru chce jet ${count(whole, NOUNS.child)}.`,
            `One cabin of the cable car holds ${countEn(size, NOUNS.child)}. ${countEn(whole, NOUNS.child)} want to go up.`,
          ),
          prompt: t('Kolik kabinek potřebují?', 'How many cabins do they need?'),
        },
        {
          id: 'věnce',
          story: t(
            `Na jeden věnec patří ${count(size, NOUNS.cone)}. ${child.name} má ${count(whole, NOUNS.cone, 'acc')}.`,
            `One wreath takes ${countEn(size, NOUNS.cone)}. ${child.name} has ${countEn(whole, NOUNS.cone)}.`,
          ),
          prompt: t('Kolik věnců z nich vznikne?', 'How many wreaths will they make?'),
        },
        {
          id: 'pytlíky perníků',
          story: t(
            `${child.name} dává do každého pytlíku ${count(size, NOUNS.gingerbread, 'acc')}. Perníků je ${whole}.`,
            `${child.name} puts ${countEn(size, NOUNS.gingerbread)} into each bag. There are ${countEn(whole, NOUNS.gingerbread)}.`,
          ),
          prompt: t('Kolik pytlíků naplní?', 'How many bags will that fill?'),
        },
      ]
    : [
        {
          id: 'loďky',
          story: t(
            `Do jedné loďky se ${verb(size, 'vejde', 'vejdou')} ${count(size, NOUNS.child)}. Přes rybník chce jet ${count(whole, NOUNS.child)}.`,
            `One boat holds ${countEn(size, NOUNS.child)}. ${countEn(whole, NOUNS.child)} want to cross the pond.`,
          ),
          prompt: t('Kolik loděk potřebují?', 'How many boats do they need?'),
        },
        {
          id: 'girlandy',
          story: t(
            `Na jednu girlandu patří ${count(size, NOUNS.lampion)}. ${child.name} má ${count(whole, NOUNS.lampion, 'acc')}.`,
            `One garland takes ${countEn(size, NOUNS.lampion)}. ${child.name} has ${countEn(whole, NOUNS.lampion)}.`,
          ),
          prompt: t('Kolik girland z nich vznikne?', 'How many garlands will they make?'),
        },
        {
          id: 'pytlíky',
          story: t(
            `${child.name} dává do každého pytlíku ${count(size, NOUNS.bun, 'acc')}. Koláčů je ${whole}.`,
            `${child.name} puts ${countEn(size, NOUNS.bun)} into each bag. There are ${countEn(whole, NOUNS.bun)}.`,
          ),
          prompt: t('Kolik pytlíků naplní?', 'How many bags will that fill?'),
        },
      ]);
  return tell({
    key: `${whole} po ${size} ${scene.id}`,
    story: scene.story,
    prompt: scene.prompt,
    ...exact(whole, size),
    solution: say(`${whole} : ${size} = ${groups}, protože ${groups} · ${size} = ${whole}.`, `${whole} : ${size} = ${groups}, because ${groups} · ${size} = ${whole}.`, bars(row(same(groups, size), String(whole)))),
    hints: [
      say(
        `Dělej skupinky po ${words(size, 'loc', 'f')}. Kolikrát se to do ${whole} vejde?`,
        `Make groups of ${size}. How many times does that fit into ${whole}?`,
        { kind: 'dots', icon: scene.id === 'girlandy' ? 'lantern' : 'star', groups: [whole] },
      ),
      say(`Skákej po ${words(size, 'loc', 'f')}, dokud nejsi u čísla ${whole}. Kolik je to skoků?`, `Jump in ${size}s until you reach ${whole}. How many jumps is it?`, expr(`□ · ${size} = ${whole}`)),
    ],
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 2: something is left over
// ---------------------------------------------------------------------------------------------

/** Numbers for a division with a remainder. */
function withRest(rng: Rng, low = 3, high = 6): { size: number; full: number; rest: number; whole: number } {
  const size = rng.int(low, high);
  const full = rng.int(3, size > 5 ? 6 : 8);
  const rest = rng.int(1, size - 1);
  return { size, full, rest, whole: size * full + rest };
}

const fullStrip = (size: number, full: number, rest: number, whole: number, label?: string): Explanation['figure'] =>
  bars(row([...same(full, size, 'a', label ?? String(size)), piece(rest, 'ask', label === undefined ? String(rest) : '?')], String(whole)));

/** The last boat is not full, but it must go as well. */
function atLeast(rng: Rng, post: boolean): Problem {
  const { size, full, rest, whole } = withRest(rng);
  const answer = full + 1;
  const scene = rng.pick(post
    ? [
        {
          id: 'kabinky',
          story: t(
            `Nahoru chce jet ${count(whole, NOUNS.child)}. Do jedné kabinky lanovky se ${verb(size, 'vejde', 'vejdou')} ${size}.`,
            `${countEn(whole, NOUNS.child)} want to go up. One cabin of the cable car holds ${size}.`,
          ),
          prompt: t('Kolik nejméně kabinek potřebují?', 'What is the least number of cabins they need?'),
          oneMore: 'ještě jedna',
          oneLess: 'o jednu méně',
          full: t(`${count(full, NOUNS.cabin)} ${verb(full, 'odveze', 'odvezou')} jen ${full * size} dětí. Kdo zůstane, chce jet taky.`, `${full} cabins take only ${full * size} children. The others want to go too.`),
          left: t('Zbylé děti také potřebují kabinku.', 'The children who are left need a cabin too.'),
        },
        {
          id: 'pytle',
          story: t(
            `Do jednoho pytle se ${verb(size, 'vejde', 'vejdou')} ${count(size, NOUNS.parcel)}. Razítko odesílá ${count(whole, NOUNS.parcel, 'acc')}.`,
            `One sack holds ${countEn(size, NOUNS.parcel)}. Razítko is sending off ${countEn(whole, NOUNS.parcel)}.`,
          ),
          prompt: t('Kolik nejméně pytlů je potřeba?', 'What is the least number of sacks needed?'),
          oneMore: 'ještě jeden',
          oneLess: 'o jeden méně',
          full: t(`Do ${words(full, 'gen')} pytlů se vejde jen ${full * size} balíků. Ostatní by zůstaly na poště.`, `${full} sacks hold only ${full * size} parcels. The rest would stay at the post office.`),
          left: t('Zbylé balíky také potřebují pytel.', 'The parcels that are left need a sack too.'),
        },
        {
          id: 'krabičky perníků',
          story: t(
            `Do krabičky se ${verb(size, 'vejde', 'vejdou')} ${count(size, NOUNS.gingerbread)}. Upeklo se ${count(whole, NOUNS.gingerbread)}.`,
            `One box holds ${countEn(size, NOUNS.gingerbread)}. ${countEn(whole, NOUNS.gingerbread)} have been baked.`,
          ),
          prompt: t('Kolik nejméně krabiček je potřeba?', 'What is the least number of boxes needed?'),
          oneMore: 'ještě jedna',
          oneLess: 'o jednu méně',
          full: t(`Do ${words(full, 'gen')} krabiček se vejde jen ${full * size} perníků. Ostatní by zbyly.`, `${full} boxes hold only ${full * size} gingerbreads. The rest would be left out.`),
          left: t('Zbylé perníky také potřebují krabičku.', 'The gingerbreads that are left need a box too.'),
        },
      ]
    : [
        {
          id: 'loďky',
          story: t(
            `Přes rybník chce jet ${count(whole, NOUNS.child)}. Do jedné loďky se ${verb(size, 'vejde', 'vejdou')} ${size}.`,
            `${countEn(whole, NOUNS.child)} want to cross the pond. One boat holds ${size}.`,
          ),
          prompt: t('Kolik nejméně loděk potřebují?', 'What is the least number of boats they need?'),
          oneMore: 'ještě jedna',
          oneLess: 'o jednu méně',
          full: t(`${count(full, NOUNS.boat)} ${verb(full, 'odveze', 'odvezou')} jen ${full * size} dětí. Kdo zůstane, chce jet taky.`, `${full} boats take only ${full * size} children. The others want to go too.`),
          left: t('Zbylé děti také potřebují loďku.', 'The children who are left need a boat too.'),
        },
        {
          id: 'háčky',
          story: t(
            `Na jeden háček se ${verb(size, 'vejde', 'vejdou')} ${count(size, NOUNS.lantern)}. Hlídka chce pověsit ${count(whole, NOUNS.lantern, 'acc')}.`,
            `One hook holds ${countEn(size, NOUNS.lantern)}. The patrol wants to hang up ${countEn(whole, NOUNS.lantern)}.`,
          ),
          prompt: t('Kolik nejméně háčků je potřeba?', 'What is the least number of hooks needed?'),
          oneMore: 'ještě jeden',
          oneLess: 'o jeden méně',
          full: t(`Na ${full} ${verb(full, 'háčků', 'háčky')} se vejde jen ${full * size} luceren. Ostatní také musí někde viset.`, `${full} hooks hold only ${full * size} lanterns. The rest must hang somewhere too.`),
          left: t('Zbylé lucerny také potřebují háček.', 'The lanterns that are left need a hook too.'),
        },
        {
          id: 'krabičky',
          story: t(
            `Do krabičky se ${verb(size, 'vejde', 'vejdou')} ${count(size, NOUNS.bun)}. Upeklo se ${count(whole, NOUNS.bun)}.`,
            `One box holds ${countEn(size, NOUNS.bun)}. ${countEn(whole, NOUNS.bun)} have been baked.`,
          ),
          prompt: t('Kolik nejméně krabiček je potřeba?', 'What is the least number of boxes needed?'),
          oneMore: 'ještě jedna',
          oneLess: 'o jednu méně',
          full: t(`Do ${words(full, 'gen')} krabiček se vejde jen ${full * size} koláčů. Ostatní by zbyly.`, `${full} boxes hold only ${full * size} buns. The rest would be left out.`),
          left: t('Zbylé koláče také potřebují krabičku.', 'The buns that are left need a box too.'),
        },
      ]);
  return tell({
    key: `${whole} po ${size} nejméně ${scene.id}`,
    story: scene.story,
    prompt: scene.prompt,
    answer,
    slips: [
      { value: full, why: scene.full },
      slip(rest, `Číslo ${rest} je zbytek, který se do plných nevešel.`, `${rest} is the rest that did not fit into the full ones.`),
      slip(full + 2, `Stačí jich ${scene.oneLess}: ${answer} · ${size} = ${answer * size}, a to je dost.`, `One fewer is enough: ${answer} · ${size} = ${answer * size}, and that will do.`),
      slip(whole - size, `Tohle je ${whole} − ${size}. Tady je ale potřeba dělit.`, `That is ${whole} − ${size}. But here you need to divide.`),
      slip(full - 1, `Tolik nestačí: ${full - 1} · ${size} = ${(full - 1) * size}, a to je málo.`, `That is not enough: ${full - 1} · ${size} = ${(full - 1) * size}, too few.`),
      slip(full + 3, `To je zbytečně moc: ${full + 3} · ${size} = ${(full + 3) * size}.`, `That is more than you need: ${full + 3} · ${size} = ${(full + 3) * size}.`),
    ],
    hints: [
      say(
        'Kolik jich bude úplně plných? A co se zbytkem?',
        'How many will be completely full? And what about the rest?',
        fullStrip(size, full, rest, whole, ''),
      ),
      { text: t(`${full} · ${size} = ${full * size}, to je málo. ${scene.left.cs}`, `${full} · ${size} = ${full * size}, that is not enough. ${scene.left.en}`) },
    ],
    solution: say(
      `${full} ${verb(full, 'plných', 'plné')} a ${rest} ${verb(rest, 'zbude', 'zbudou')}. Pro zbytek je potřeba ${scene.oneMore}: ${full} + 1 = ${answer}.`,
      `${full} full ones and ${rest} left over. The rest needs one more: ${full} + 1 = ${answer}.`,
      fullStrip(size, full, rest, whole),
    ),
  });
}

const LITTER = {
  valley: { givers: BATS, thing: NOUNS.mosquito, young: NOUNS.batling, one: 'jednoho' },
  post: { givers: GATHERERS, thing: NOUNS.nut, young: NOUNS.squirrelKit, one: 'jeden' },
};

/** What is left after fair sharing. */
function leftOver(rng: Rng, post: boolean): Problem {
  const { givers, thing, young, one } = post ? LITTER.post : LITTER.valley;
  const { size: friends, full: each, rest, whole } = withRest(rng, 3, 7);
  const giver = rng.pick(givers);
  const askRest = chance(rng, 0.6);
  const answer = askRest ? rest : each;
  const given = friends * each;
  return tell({
    key: `${whole}:${friends} ${askRest ? 'zbytek' : 'každý'}`,
    story: t(
      `${giver.name} dělí ${count(whole, thing, 'acc')} mezi ${count(friends, young, 'acc')}. Každé má dostat stejně, a to co nejvíc.`,
      `${giver.name} shares ${countEn(whole, thing)} among ${countEn(friends, young)}. All get the same, and as many as possible.`,
    ),
    prompt: askRest ? t(`Kolik ${thing.nom[2]} zbude?`, `How many ${thing.en[1]} are left over?`) : t(`Kolik ${thing.nom[2]} dostane každé?`, `How many ${thing.en[1]} does each get?`),
    answer,
    near: [1, -1, 2, -2, 3],
    slips: [
      askRest
        ? slip(each, `Tolik dostane každé ${young.nom[0]}. Otázka je, kolik jich zbude.`, `That is how many each ${young.en[0]} gets. The question is how many are left over.`)
        : slip(rest, 'Tolik jich zbude. Otázka je, kolik dostane každé.', 'That is how many are left over. The question is how many each gets.'),
      slip(friends, `Číslo ${friends} je počet ${young.nom[2]}.`, `${friends} is the number of ${young.en[1]}.`),
      askRest && slip(rest + friends, `Kdyby zbylo ${rest + friends}, mohlo by každé dostat ještě ${one}.`, `If ${rest + friends} were left, everyone could get one more.`),
      !askRest && slip(each + 1, `Zkouška: ${friends} · ${each + 1} = ${friends * (each + 1)}. Tolik ${thing.nom[2]} ${giver.name} nemá.`, `Check it: ${friends} · ${each + 1} = ${friends * (each + 1)}. ${giver.name} does not have that many.`),
      !askRest && slip(each - 1, `Zkouška: ${friends} · ${each - 1} = ${friends * (each - 1)}. Ještě se dá rozdat další kolo.`, `Check it: ${friends} · ${each - 1} = ${friends * (each - 1)}. There is enough for one more round.`),
      askRest && slip(whole - friends, `Tady dostalo každé jen ${one}. Dá se jich rozdat víc.`, 'Everyone got just one here. There are enough to give more.'),
    ],
    hints: [
      say(
        `Zkoušej násobky čísla ${friends}. Který se do ${whole} ještě vejde?`,
        `Try the multiples of ${friends}. Which is the biggest that fits into ${whole}?`,
        bars(row([...same(friends, each, 'ask', '?'), piece(rest, 'muted', '')], String(whole))),
      ),
      askRest
        ? say(`${friends} · ${each} = ${given}. Kolik chybí do ${whole}?`, `${friends} · ${each} = ${given}. How many are missing to ${whole}?`)
        : say(`Zkus ${friends} · ${each - 1} = ${friends * (each - 1)}. Dá se rozdat ještě jedno kolo?`, `Try ${friends} · ${each - 1} = ${friends * (each - 1)}. Is there enough for one more round?`),
    ],
    solution: say(
      `${friends} · ${each} = ${given}. Každé dostane ${each} a ${verb(rest, 'zbude', 'zbudou')} ${whole} − ${given} = ${rest}.`,
      `${friends} · ${each} = ${given}. Each gets ${each} and ${whole} − ${given} = ${rest} ${rest === 1 ? 'is' : 'are'} left over.`,
      bars(row([...same(friends, each), piece(rest, 'ask', String(rest))], String(whole))),
    ),
  });
}

// ---------------------------------------------------------------------------------------------
// Tier 3: at most, meeting again, rows and columns
// ---------------------------------------------------------------------------------------------

/** What does not make a whole one does not count. */
function atMost(rng: Rng, post: boolean): Problem {
  const child = rng.pick(CHILDREN);
  const { size, full, rest, whole } = withRest(rng, 4, 9);
  const answer = full;
  const scene = rng.pick(post
    ? [
        {
          id: 'věnce',
          story: t(
            `Na jeden věnec ${verb(size, 'je', 'jsou')} potřeba ${count(size, NOUNS.cone)}. ${child.name} jich má ${whole}.`,
            `One wreath needs ${countEn(size, NOUNS.cone)}. ${child.name} has ${whole} of them.`,
          ),
          prompt: t('Kolik nejvíce věnců z nich vyrobí?', 'How many wreaths can be made at most?'),
        },
        {
          id: 'obálky',
          story: t(`Obálka stojí ${size} Kč. ${child.name} má ${whole} Kč.`, `An envelope costs ${size} crowns. ${child.name} has ${whole} crowns.`),
          prompt: t(`Kolik nejvíce obálek si ${child.name} může koupit?`, `What is the greatest number of envelopes ${child.name} can buy?`),
        },
        {
          id: 'balíčky',
          story: t(
            `Do jednoho balíčku patří ${count(size, NOUNS.letter)}. Na stole jich leží ${whole}.`,
            `One bundle takes ${countEn(size, NOUNS.letter)}. There are ${whole} of them on the table.`,
          ),
          prompt: t('Kolik nejvíce celých balíčků z nich vznikne?', 'How many whole bundles can they make at most?'),
        },
      ]
    : [
        {
          id: 'špejle',
          story: t(
            `Na jeden lampion ${verb(size, 'je', 'jsou')} potřeba ${count(size, NOUNS.stick)}. ${child.name} jich má ${whole}.`,
            `One paper lantern needs ${countEn(size, NOUNS.stick)}. ${child.name} has ${whole} of them.`,
          ),
          prompt: t('Kolik nejvíce lampionů z nich vyrobí?', 'How many paper lanterns can be made at most?'),
        },
        {
          id: 'svíčky',
          story: t(`Svíčka stojí ${size} Kč. ${child.name} má ${whole} Kč.`, `A candle costs ${size} crowns. ${child.name} has ${whole} crowns.`),
          prompt: t(`Kolik nejvíce svíček si ${child.name} může koupit?`, `What is the greatest number of candles ${child.name} can buy?`),
        },
        {
          id: 'kytice',
          story: t(
            `Do jedné kytice patří ${count(size, NOUNS.tulip)}. Na zahradě jich roste ${whole}.`,
            `One bunch takes ${countEn(size, NOUNS.tulip)}. There are ${whole} of them in the garden.`,
          ),
          prompt: t('Kolik nejvíce celých kytic z nich vznikne?', 'How many whole bunches can they make at most?'),
        },
      ]);
  return tell({
    key: `${whole} po ${size} nejvíce ${scene.id}`,
    story: scene.story,
    prompt: scene.prompt,
    answer,
    slips: [
      slip(full + 1, `Zkouška: ${full + 1} · ${size} = ${(full + 1) * size}, a to už je moc.`, `Check it: ${full + 1} · ${size} = ${(full + 1) * size}, and that is too much.`),
      slip(rest, 'To je jen zbytek, který na další nestačí.', 'That is only the rest, not enough for another one.'),
      slip(full - 1, `Zkouška: ${full - 1} · ${size} = ${(full - 1) * size}. Ještě jednou ${size} se tam vejde.`, `Check it: ${full - 1} · ${size} = ${(full - 1) * size}. One more ${size} still fits.`),
      slip(whole - size, `Tohle je ${whole} − ${size}. Tady je ale potřeba dělit.`, `That is ${whole} − ${size}. But here you need to divide.`),
      slip(full + 2, `Zkouška: ${full + 2} · ${size} = ${(full + 2) * size}, a to už je moc.`, `Check it: ${full + 2} · ${size} = ${(full + 2) * size}, and that is too much.`),
    ],
    hints: [
      say(`Kolikrát se ${size} vejde do ${whole}? Něco může zbýt.`, `How many times does ${size} fit into ${whole}? There may be something left.`, fullStrip(size, full, rest, whole, '')),
      say(`${full - 1} · ${size} = ${(full - 1) * size}. Vejde se tam ještě jednou ${size}? A dvakrát?`, `${full - 1} · ${size} = ${(full - 1) * size}. Does ${size} fit in once more? And twice?`),
    ],
    solution: say(
      `${full} · ${size} = ${full * size}, to se vejde. ${full + 1} · ${size} = ${(full + 1) * size}, to už ne. Takže ${full}.`,
      `${full} · ${size} = ${full * size} fits. ${full + 1} · ${size} = ${(full + 1) * size} does not. So ${full}.`,
      fullStrip(size, full, rest, whole),
    ),
  });
}

const MEETINGS = [[2, 3], [3, 4], [2, 5], [4, 6], [3, 5], [6, 8], [4, 10], [6, 9], [5, 6], [4, 5], [10, 15], [2, 7], [3, 7], [6, 10]] as const;

const lcm = (a: number, b: number): number => {
  let n = b;
  while (n % a !== 0) n += b;
  return n;
};

type Call = readonly [who: Person, does: string, doesEn: string];
const CALLS: readonly (readonly [Call, Call])[] = [
  [[KUNKA, 'zakuňká', 'calls'], [HUKALKA, 'zahouká', 'hoots']],
  [[SKOKAN, 'zakváká', 'croaks'], [HUKALKA, 'zahouká', 'hoots']],
  [[JISKRA, 'zabliká', 'blinks'], [SKOKAN, 'zakváká', 'croaks']],
];
const POST_CALLS: typeof CALLS = [
  [[KRIKLA, 'zakřičí', 'calls'], [BURT, 'zaštěká', 'barks']],
  [[BURT, 'zaštěká', 'barks'], [PYTLIK, 'kýchne', 'sneezes']],
  [[ZRZKA, 'zapíská', 'whistles'], [KRIKLA, 'zakřičí', 'calls']],
];

/** Every 4 minutes and every 6 minutes: when do they sound together again? */
function meetAgain(rng: Rng, post: boolean): Problem {
  const [a, b] = rng.pick(MEETINGS);
  const answer = lcm(a, b);
  const [first, second] = rng.pick(post ? POST_CALLS : CALLS);
  const every = (n: number): string => `${n < 5 ? 'každé' : 'každých'} ${count(n, NOUNS.minute, 'acc')}`;
  const alone = (minutes: number, [who, does, doesEn]: Call): Slip =>
    slip(minutes, `Po ${minutes} minutách ${does} jen ${who.name}.`, `After ${minutes} minutes only ${who.name} ${doesEn}.`);
  /** Its first multiples, without giving the meeting away. */
  const start = (n: number): string => range(1, Math.max(1, Math.min(3, answer / n - 1))).map((k) => k * n).join(', ');
  return tell({
    key: `${a} a ${b} spolu`,
    story: t(
      `${first[0].name} ${first[1]} ${every(a)}, ${second[0].name} ${second[1]} ${every(b)}. Teď se to sešlo.`,
      `${first[0].name} ${first[2]} every ${a} minutes, ${second[0].name} ${second[2]} every ${b} minutes. Just now it happened together.`,
    ),
    prompt: t('Za kolik minut se to sejde znovu?', 'In how many minutes will it happen together again?'),
    answer,
    unit: 'min',
    slips: [
      slip(a + b, 'Sečíst to nestačí. Vypiš si, kdy se kdo ozve.', 'Adding is not enough. Write down when each of them is heard.'),
      answer !== a * b && slip(a * b, 'Sejde se to už dřív. Projdi si obě řady znovu.', 'It happens together sooner. Go through both rows again.'),
      answer - a > 4 && alone(answer - a, first),
      answer - b > 4 && alone(answer - b, second),
      alone(answer + a, first),
      alone(answer + b, second),
    ],
    hints: [
      say(
        `Napiš si, kdy ${first[1]} ${first[0].name}: ${start(a)}… A kdy ${second[1]} ${second[0].name}?`,
        `Write down when ${first[0].name} ${first[2]}: ${start(a)}… And when does ${second[0].name}?`,
      ),
      say(
        'Hledej první číslo, které je v obou řadách.',
        'Look for the first number that is in both rows.',
        expr(line(`${start(a)} …`), line(`${start(b)} …`)),
      ),
    ],
    solution: say(
      `${first[0].name}: ${range(1, answer / a).map((k) => k * a).slice(-4).join(', ')}. ${second[0].name}: ${range(1, answer / b).map((k) => k * b).slice(-4).join(', ')}. Poprvé spolu za ${answer} minut.`,
      `${first[0].name}: ${range(1, answer / a).map((k) => k * a).slice(-4).join(', ')}. ${second[0].name}: ${range(1, answer / b).map((k) => k * b).slice(-4).join(', ')}. Together for the first time in ${answer} minutes.`,
    ),
  });
}

/** Six rows of five line up again in rows of ten. */
function newRows(rng: Rng, post: boolean): Problem {
  const [rows, inRow, newRow] = rng.pick([
    [6, 5, 10], [4, 6, 8], [6, 4, 8], [3, 8, 6], [4, 9, 6], [6, 6, 9], [5, 8, 10], [8, 5, 10], [3, 10, 5], [6, 3, 9], [5, 6, 10], [8, 3, 6], [2, 9, 3], [4, 5, 10], [3, 12, 9], [6, 8, 12],
  ] as const);
  const whole = rows * inRow;
  const answer = whole / newRow;
  const [who, whoEn, stand, standEn] = rng.pick([
    ['Děti stojí', 'Children stand', 'Pak se přeskupí', 'Then they form'],
    [...(post ? (['Myšky stojí', 'Mice stand'] as const) : (['Netopýři letí', 'Bats fly'] as const)), 'Pak se přeskupí', 'Then they form'],
  ] as const);
  return tell({
    key: `${rows}×${inRow} na řady po ${newRow}`,
    story: t(
      `${who} ${inNum(rows)} ${count(rows, NOUNS.row, 'loc')} po ${inRow}. ${stand} do řad po ${newRow}.`,
      `${whoEn} in ${countEn(rows, NOUNS.row)} of ${inRow}. ${standEn} rows of ${newRow}.`,
    ),
    prompt: t('Kolik řad teď bude?', 'How many rows will there be now?'),
    answer,
    slips: [
      slip(whole, `Tolik je všech dohromady. Teď je ještě rozděl do řad po ${newRow}.`, `That is all of them together. Now put them into rows of ${newRow}.`),
      slip(rows, 'Tolik řad bylo předtím. Teď je v každé řadě jiný počet.', 'That is how many rows there were before. Now each row has a different number.'),
      slip(answer + 1, `Zkouška: ${answer + 1} · ${newRow} = ${(answer + 1) * newRow}, ale je jich jen ${whole}.`, `Check it: ${answer + 1} · ${newRow} = ${(answer + 1) * newRow}, but there are only ${whole}.`),
      answer > 1 && slip(answer - 1, `Zkouška: ${answer - 1} · ${newRow} = ${(answer - 1) * newRow}, ale je jich ${whole}.`, `Check it: ${answer - 1} · ${newRow} = ${(answer - 1) * newRow}, but there are ${whole}.`),
      slip(Math.abs(newRow - inRow) + rows, 'Počet řad se tu nedá jen přičíst. Spočítej nejdřív všechny.', 'You cannot just add to the number of rows. Count everyone first.'),
      slip(answer + 2, `Zkouška: ${answer + 2} · ${newRow} = ${(answer + 2) * newRow}, ale je jich jen ${whole}.`, `Check it: ${answer + 2} · ${newRow} = ${(answer + 2) * newRow}, but there are only ${whole}.`),
    ],
    hints: [
      say(
        'Kolik jich je dohromady? Ten počet se nezmění.',
        'How many are there altogether? That number does not change.',
        whole <= 40 ? { kind: 'dots', icon: 'star', groups: Array.from({ length: rows }, () => inRow), boxed: true } : bars(row(same(rows, inRow), '?')),
      ),
      say(`${rows} · ${inRow} = ${whole}. Kolik řad po ${newRow} z toho bude?`, `${rows} · ${inRow} = ${whole}. How many rows of ${newRow} does that make?`, expr(`${rows} · ${inRow} = ${whole}`, `${whole} : ${newRow} = □`)),
    ],
    solution: say(`${rows} · ${inRow} = ${whole} a ${whole} : ${newRow} = ${answer}.`, `${rows} · ${inRow} = ${whole} and ${whole} : ${newRow} = ${answer}.`, expr(`${rows} · ${inRow} = ${whole}`, `${whole} : ${newRow} = ${answer}`)),
  });
}

const STORIES: Record<Tier, readonly Story[]> = {
  1: [shareOut, makeGroups],
  2: [atLeast, atLeast, leftOver],
  3: [atMost, meetAgain, newRows],
};
