/** units.time: hours and minutes, reading the clock, how long something takes. */

import { NOUNS, count, figure, from as outOf, inNum, ordinal, plural, times, toNum, verb, words } from '../czech';
import { countEn, timesEn, wordsEn } from '../english';
import type { ClockFigure, Generator, PickTask, Rng, Text, Tier } from '../types';
import { BATS, BODLIK, CHILDREN, GATHERERS, POST, RAZITKO, atPost, did, he } from './cast';
import type { Person } from './cast';
import { capital, chance, keyOf, optionCount, pose, say, shuffleOptions, slip, t, weighted } from './kit';
import type { Problem, Slip } from './kit';

const SKILL = 'units.time';

export const time: Generator = (tier, mechanic, rng, wish) => {
  const post = atPost(wish);
  if (mechanic === 'gates') return gates(tier, rng);
  const reading = mechanic !== 'lock' && tier < 3 && chance(rng, 0.45);
  const leaving = mechanic !== 'lock' && tier === 3 && chance(rng, 0.3);
  return pose(SKILL, tier, mechanic, rng, reading ? readClock(tier, rng, mechanic === 'tunnel') : leaving ? whenDidItStart(rng, post) : minutes(tier, rng, post));
};

// ---------------------------------------------------------------------------------------------
// Telling the time in words. A moment is a number of minutes since midnight.
// ---------------------------------------------------------------------------------------------

const DAY = 24 * 60;
const HALF_DAY = 12 * 60;

/** 1 to 12 as on the dial. */
const dial = (hour: number): number => ((hour + 11) % 12) + 1;
const split = (moment: number): [hour: number, minute: number] => {
  const inside = ((moment % DAY) + DAY) % DAY;
  return [Math.floor(inside / 60), inside % 60];
};

/** "19:40" */
const digital = (moment: number): string => {
  const [hour, minute] = split(moment);
  return `${hour}:${String(minute).padStart(2, '0')}`;
};

/** "v 19:40", "ve 20:15" */
const at = (moment: number): string => `${inNum(split(moment)[0])} ${digital(moment)}`;

/** "půl osmé", "čtvrt na osm", "tři čtvrtě na osm", "osm hodin"; whole quarters only. */
function spoken(moment: number): Text {
  const [hour, minute] = split(moment);
  const now = dial(hour);
  const next = dial(hour + 1);
  if (minute === 0) return t(`${words(now, 'nom', 'f')} ${NOUNS.hour.nom[plural(now)]}`, `${wordsEn(now)} o’clock`);
  if (minute === 30) return t(`půl ${next === 1 ? 'jedné' : ordinal(next, 'genF')}`, `half past ${wordsEn(now)}`);
  const coming = words(next, 'acc', 'f');
  return minute === 15
    ? t(`čtvrt na ${coming}`, `a quarter past ${wordsEn(now)}`)
    : t(`tři čtvrtě na ${coming}`, `a quarter to ${wordsEn(next)}`);
}

/** "je půl osmé", "jsou tři hodiny" */
function itIs(moment: number): string {
  const [hour, minute] = split(moment);
  return `${minute === 0 ? verb(dial(hour), 'je', 'jsou') : 'je'} ${spoken(moment).cs}`;
}

const clock = (moment: number): ClockFigure => {
  const [hour, minute] = split(moment);
  return { kind: 'clock', hour, minute };
};
const twoClocks = (from: number, to: number): ClockFigure => {
  const [hour, minute] = split(to);
  return { ...clock(from), to: { hour, minute } };
};

/** What the dial shows when the two hands are mixed up, to the nearest five minutes. */
const swapped = (moment: number): number => {
  const [hour, minute] = split(moment);
  const hourHand = Math.round(((hour % 12) * 60 + minute) / 60) % 12;
  return (minute === 0 ? 12 : dial(Math.floor(minute / 5))) * 60 + hourHand * 5;
};

const sameDial = (a: number, b: number): boolean => (a - b) % HALF_DAY === 0;

// ---------------------------------------------------------------------------------------------
// Gates: which clock shows it?
// ---------------------------------------------------------------------------------------------

interface WrongClock {
  moment: number;
  why: Text;
}

function gates(tier: Tier, rng: Rng): PickTask {
  const hour = rng.int(1, 12);
  let moment: number;
  let prompt: Text;
  let hints: PickTask['hints'];
  let solution: PickTask['solution'];
  const wrong: WrongClock[] = [];
  const handsMixed = t('Ručičky jsou prohozené. Malá ukazuje hodiny, velká minuty.', 'The hands are mixed up. The short one shows hours, the long one minutes.');

  if (tier === 3) {
    // Evening times in figures, sometimes with a jump over the full hour.
    const evening = rng.int(18, 22) * 60 + 5 * rng.pick([1, 2, 4, 5, 7, 8, 10, 11]);
    const later = chance(rng, 0.5);
    const wait = later ? 5 * rng.int(4, 9) : 0;
    moment = evening + wait;
    const [h, m] = split(moment);
    prompt = later
      ? t(`Teď je ${digital(evening)}. Které hodiny ukazují čas za ${wait} minut?`, `It is ${digital(evening)} now. Which clock shows the time in ${wait} minutes?`)
      : t(`Které hodiny ukazují ${digital(moment)}?`, `Which clock shows ${digital(moment)}?`);
    if (later) {
      wrong.push(
        { moment: evening - wait, why: t(`Tohle bylo před ${words(wait, 'ins')} minutami. Hledáš čas potom.`, `That was ${wait} minutes ago. You are looking for later.`) },
        { moment: moment + 10, why: t('Tohle je o 10 minut později, než potřebuješ.', 'That is 10 minutes later than you need.') },
        { moment: moment - 10, why: t('Tohle je o 10 minut dříve, než potřebuješ.', 'That is 10 minutes earlier than you need.') },
        { moment: evening, why: t('Tolik je hodin teď. Kolik bude potom?', 'That is the time now. What will it be then?') },
      );
    } else {
      wrong.push(
        { moment: moment - 10 * 60, why: t(`${h} hodin je večer. Odečti 12: ${h} − 12 = ${h - 12}.`, `${h} means evening. Take away 12: ${h} − 12 = ${h - 12}.`) },
        { moment: moment + 60, why: t(`Malá ručička má být mezi ${dial(h)} a ${dial(h + 1)}.`, `The short hand should be between ${dial(h)} and ${dial(h + 1)}.`) },
        { moment: h * 60 + ((60 - m) % 60), why: t('Minuty se počítají od dvanáctky doprava.', 'Minutes are counted from the twelve to the right.') },
        { moment: swapped(moment), why: handsMixed },
      );
    }
    hints = later
      ? [
          say(
            `Kolik minut chybí od ${digital(evening)} do celé hodiny?`,
            `How many minutes are there from ${digital(evening)} to the full hour?`,
            clock(evening),
          ),
          wait <= 60 - (evening % 60)
            ? say(`Velká ručička se posune o ${wait / 5} ${wait / 5 < 5 ? 'čísla' : 'čísel'}.`, `The long hand moves on by ${wait / 5} numbers.`)
            : say(`Do celé hodiny je to ${60 - (evening % 60)} minut. Kolik jich ještě zbývá?`, `It is ${60 - (evening % 60)} minutes to the full hour. How many are left?`),
        ]
      : [
          say(`${h} hodin je večer. Které číslo je to na ciferníku? ${h} − 12.`, `${h} is in the evening. Which number is it on the dial? ${h} − 12.`),
          say(`Od jednoho čísla k druhému je 5 minut. Kolikrát se 5 vejde do ${m}?`, `From one number to the next it is 5 minutes. How many times does 5 fit into ${m}?`),
        ];
    solution = later
      ? say(`Když přidáš ${wait} minut, ${outOf(Math.floor(evening / 60) % 24)} ${digital(evening)} bude ${digital(moment)}.`, `Add ${wait} minutes and ${digital(evening)} becomes ${digital(moment)}.`, twoClocks(evening, moment))
      : say(`Malá ručička je mezi ${dial(h)} a ${dial(h + 1)}, velká na čísle ${m / 5}: ${digital(moment)}.`, `The short hand is between ${dial(h)} and ${dial(h + 1)}, the long one on ${m / 5}: ${digital(moment)}.`, clock(moment));
  } else {
    const minute = tier === 1 ? rng.pick([0, 30, 30]) : rng.pick([15, 45]);
    moment = hour * 60 + minute;
    const name = spoken(moment);
    prompt = t(`Na kterých hodinách ${itIs(moment)}?`, `Which clock shows ${name.en}?`);
    const next = dial(hour + 1);
    if (minute === 0) {
      wrong.push(
        { moment: swapped(moment), why: handsMixed },
        { moment: moment + 30, why: t(`Tady už je o půl hodiny víc: ${spoken(moment + 30).cs}.`, `Here it is half an hour later: ${spoken(moment + 30).en}.`) },
        { moment: moment - 30, why: t(`Tady je teprve ${spoken(moment - 30).cs}.`, `Here it is only ${spoken(moment - 30).en}.`) },
        { moment: moment + 60, why: t(`Tady ${itIs(moment + 60)}.`, `Here it is ${spoken(moment + 60).en}.`) },
      );
    } else if (minute === 30) {
      wrong.push(
        { moment: moment + 60, why: t(`Tohle je ${spoken(moment + 60).cs}. Půl ${ordinal(next, 'genF').replace('první', 'jedné')} je dřív.`, `That is ${spoken(moment + 60).en}.`) },
        { moment: moment - 30, why: t(`Tady ${itIs(moment - 30)}, velká ručička je nahoře.`, `Here it is ${spoken(moment - 30).en}, the long hand is at the top.`) },
        { moment: moment + 30, why: t(`Tady ${itIs(moment + 30)}, velká ručička je nahoře.`, `Here it is ${spoken(moment + 30).en}, the long hand is at the top.`) },
        { moment: swapped(moment), why: handsMixed },
      );
    } else {
      const twin = minute === 15 ? moment + 30 : moment - 30;
      wrong.push(
        { moment: moment + 60, why: t(`Tohle je ${spoken(moment + 60).cs}.`, `That is ${spoken(moment + 60).en}.`) },
        { moment: twin, why: t(`Tohle je ${spoken(twin).cs}.`, `That is ${spoken(twin).en}.`) },
        { moment: moment - 60, why: t(`Tohle je ${spoken(moment - 60).cs}.`, `That is ${spoken(moment - 60).en}.`) },
        { moment: moment + 15, why: t(`Tady ${itIs(moment + 15)}.`, `Here it is ${spoken(moment + 15).en}.`) },
      );
    }
    [hints, solution] = [wordHints(moment), { text: sentence(moment), figure: clock(moment) }];
  }

  const chosen: WrongClock[] = [];
  const wanted = optionCount(tier, rng) - 1;
  for (const each of [wrong[0] as WrongClock, ...rng.shuffle(wrong.slice(1))]) {
    if (chosen.length === wanted) break;
    if (!sameDial(each.moment, moment) && !chosen.some((c) => sameDial(c.moment, each.moment))) chosen.push(each);
  }
  return {
    skill: SKILL,
    tier,
    mechanic: 'gates',
    key: keyOf(SKILL, `hodiny ${digital(moment)}${prompt.cs.startsWith('Teď') ? ' za chvíli' : ''}`),
    prompt,
    ...shuffleOptions(
      rng,
      { label: '', figure: clock(moment) },
      chosen.map((each) => ({ label: '', figure: clock(each.moment), why: each.why })),
    ),
    hints,
    solution,
  };
}

/** How to find a full hour, a half or a quarter on the dial. */
function wordHints(moment: number): PickTask['hints'] {
  const [hour, minute] = split(moment);
  const now = dial(hour);
  const next = dial(hour + 1);
  if (minute === 0) {
    return [
      say('Kam ukazuje velká ručička, když je celá hodina?', 'Where does the long hand point at a full hour?'),
      say('Velká je nahoře na dvanáctce. Hodinu ukáže malá ručička.', 'The long one is at the top on twelve. The short one shows the hour.'),
    ];
  }
  if (minute === 30) {
    return [
      say(
        `Půl ${next === 1 ? 'jedné' : ordinal(next, 'genF')} znamená, že je v půlce cesty k číslu ${next}. Kde je malá ručička?`,
        `Half past ${wordsEn(now)} means halfway from ${now} to ${next}. Where is the short hand?`,
      ),
      say(`Velká ručička ukazuje dolů na šestku, malá je mezi ${now} a ${next}.`, `The long hand points down at six, the short one is between ${now} and ${next}.`),
    ];
  }
  return minute === 15
    ? [
        say(`Čtvrt na ${words(next, 'acc', 'f')}: z cesty k číslu ${next} je hotová jen čtvrtina.`, `A quarter past ${wordsEn(now)}: just a quarter of the way from ${now} to ${next} is done.`),
        say(`Velká ručička ukazuje doprava na trojku. Malá právě minula ${now}.`, `The long hand points right at three. The short one has just passed ${now}.`),
      ]
    : [
        say(`Tři čtvrtě na ${words(next, 'acc', 'f')}: do čísla ${next} zbývá už jen čtvrthodina.`, `A quarter to ${wordsEn(next)}: only a quarter of an hour is left to ${next}.`),
        say(`Velká ručička ukazuje doleva na devítku. Malá je skoro u ${next}.`, `The long hand points left at nine. The short one is almost at ${next}.`),
      ];
}

/** "Na hodinách je půl osmé, tedy 7:30." */
const sentence = (moment: number): Text => t(`Na hodinách ${itIs(moment)}, tedy ${digital(moment)}.`, `The clock shows ${spoken(moment).en}, that is ${digital(moment)}.`);

// ---------------------------------------------------------------------------------------------
// Reading one clock
// ---------------------------------------------------------------------------------------------

/** @param inWords tunnels say the time in words, lanterns carry it in figures */
function readClock(tier: Tier, rng: Rng, inWords: boolean): Problem {
  const hour = rng.int(1, 12);
  const minute = tier === 1 ? rng.pick([0, 30, 30]) : rng.pick([15, 45, 15, 45, 30]);
  const moment = hour * 60 + minute;
  const next = dial(hour + 1);
  const mixed = swapped(moment);
  const slips: Slip[] =
    minute === 0
      ? [
          slip(mixed, 'Ručičky jsou prohozené. Malá ukazuje hodiny, velká minuty.', 'The hands are mixed up. The short one shows hours, the long one minutes.'),
          slip(moment + 60, `Malá ručička ukazuje na ${hour}, ne na ${next}.`, `The short hand points at ${hour}, not at ${next}.`),
          slip(moment + 30, 'Velká ručička je nahoře, takže je celá hodina.', 'The long hand is at the top, so it is a full hour.'),
          slip(moment - 60, `Malá ručička ukazuje na ${hour}.`, `The short hand points at ${hour}.`),
        ]
      : [
          slip(moment + 60, `Malá ručička je mezi ${hour} a ${next}, ${toNum(next)} ${figure(next, 'dat')} ještě nedošla.`, `The short hand is between ${hour} and ${next}, it has not reached ${next} yet.`),
          slip(hour * 60 + ((minute + 30) % 60), minute === 30 ? 'Velká ručička je dole na šestce, tedy v půlce.' : 'Podívej se, na které straně je velká ručička.', minute === 30 ? 'The long hand is down at six, that is halfway.' : 'Look which side the long hand is on.'),
          slip(mixed, 'Ručičky jsou prohozené. Malá ukazuje hodiny, velká minuty.', 'The hands are mixed up. The short one shows hours, the long one minutes.'),
          slip(moment - 60, `Malá ručička už je za číslem ${hour}.`, `The short hand is already past ${hour}.`),
        ];
  const proper = slips.filter(({ value }) => !sameDial(value, moment)).map((each) => ({ ...each, value: ((each.value + HALF_DAY - 60) % HALF_DAY) + 60 }));
  return {
    key: `čti ${digital(moment)}`,
    prompt: t('Kolik je hodin?', 'What time is it?'),
    figure: clock(moment),
    claim: (n) => t(`Na hodinách ${itIs(n)}.`, `The clock shows ${spoken(n).en}.`),
    answer: moment,
    label: digital,
    near: [15, -15, 120, -120],
    slips: inWords ? proper.filter(({ value }) => value % 15 === 0) : proper,
    hints:
      minute === 0
        ? [
            say('Kde je velká ručička? Ta ukazuje minuty.', 'Where is the long hand? It shows the minutes.'),
            say('Velká je na dvanáctce, takže je celá hodina. Kterou ukazuje malá?', 'The long one is on twelve, so it is a full hour. Which one does the short hand show?'),
          ]
        : [
            say(`Malá ručička je mezi ${hour} a ${next}. Která hodina už byla?`, `The short hand is between ${hour} and ${next}. Which hour has already passed?`),
            say(`Velká ručička je na čísle ${minute / 5}. Každé číslo je 5 minut.`, `The long hand is on ${minute / 5}. Each number means 5 minutes.`),
          ],
    solution: { text: sentence(moment), figure: clock(moment) },
  };
}

// ---------------------------------------------------------------------------------------------
// Minutes
// ---------------------------------------------------------------------------------------------

const NOT_A_HUNDRED = ['Hodina nemá 100 minut, ale 60.', 'An hour has 60 minutes, not 100.'] as const;

type Ask = (rng: Rng, post: boolean) => Problem;

const minutes = (tier: Tier, rng: Rng, post: boolean): Problem =>
  tier === 1
    ? weighted<Ask>(rng, [[fact, 4], [hourAndMinutes, 3], [halfAndMore, 3]])(rng, post)
    : tier === 2
      ? weighted<Ask>(rng, [[(r, p) => howLong(r, p, false), 4], [untilFullHour, 3]])(rng, post)
      : weighted<Ask>(rng, [[(r, p) => howLong(r, p, true), 4], [severalTimes, 3], [workAndRest, 2]])(rng, post);

const minuteTask = (rest: Omit<Problem, 'unit'>): Problem => ({ ...rest, unit: 'min' });

/** Halves, quarters and whole hours in minutes. */
function fact(rng: Rng): Problem {
  const facts: { id: string; is: string; cs: string; en: string; answer: number; slips: Slip[]; next: [string, string]; how: [string, string] }[] = [
    {
      id: '1 h', is: 'má', cs: '1 hodina', en: '1 hour', answer: 60,
      slips: [
        slip(100, 'Sto centimetrů má metr. Hodina je jiná.', 'A metre has a hundred centimetres. An hour is different.'),
        slip(24, 'Dvacet čtyři hodin má celý den.', 'Twenty-four is the number of hours in a day.'),
        slip(30, 'To je jen půl hodiny.', 'That is only half an hour.'),
        slip(12, 'Dvanáct je čísel na ciferníku.', 'Twelve is how many numbers there are on the dial.'),
        slip(90, 'To je hodina a půl.', 'That is an hour and a half.'),
      ],
      next: ['Od čísla k číslu je to 5 minut. Čísel je dvanáct: 12 · 5.', 'It is 5 minutes from number to number. There are twelve: 12 · 5.'],
      how: ['Velká ručička oběhne ciferník za 60 minut.', 'The long hand goes round the dial in 60 minutes.'],
    },
    {
      id: '1/2 h', is: 'je', cs: 'půl hodiny', en: 'half an hour', answer: 30,
      slips: [
        slip(50, 'Polovina ze sta je 50. Hodina ale nemá sto minut.', 'Half of a hundred is 50. But an hour does not have a hundred minutes.'),
        slip(15, 'To je jen čtvrt hodiny.', 'That is only a quarter of an hour.'),
        slip(20, 'To je třetina hodiny.', 'That is a third of an hour.'),
        slip(45, 'To jsou tři čtvrtě hodiny.', 'That is three quarters of an hour.'),
      ],
      next: ['Celá hodina má 60 minut. Kolik je polovina?', 'A whole hour has 60 minutes. What is half of it?'],
      how: ['Hodina má 60 minut. 60 : 2 = 30.', 'An hour has 60 minutes. 60 : 2 = 30.'],
    },
    {
      id: '1/4 h', is: 'je', cs: 'čtvrt hodiny', en: 'a quarter of an hour', answer: 15,
      slips: [
        slip(25, 'Čtvrtina ze sta je 25. Hodina ale nemá sto minut.', 'A quarter of a hundred is 25. But an hour does not have a hundred minutes.'),
        slip(30, 'To je půl hodiny.', 'That is half an hour.'),
        slip(4, 'Čtyři je počet čtvrthodin v hodině.', 'Four is the number of quarters in an hour.'),
        slip(10, 'To je málo: 4 · 10 = 40, ne 60.', 'That is too little: 4 · 10 = 40, not 60.'),
        slip(20, 'To je třetina hodiny.', 'That is a third of an hour.'),
      ],
      next: ['Celá hodina má 60 minut. Rozděl je na 4 stejné díly.', 'A whole hour has 60 minutes. Split them into 4 equal parts.'],
      how: ['Hodina má 60 minut. 60 : 4 = 15.', 'An hour has 60 minutes. 60 : 4 = 15.'],
    },
    {
      id: '3/4 h', is: 'je', cs: 'tři čtvrtě hodiny', en: 'three quarters of an hour', answer: 45,
      slips: [
        slip(75, 'Tři čtvrtiny ze sta by bylo 75. Hodina ale nemá sto minut.', 'Three quarters of a hundred would be 75. But an hour does not have a hundred minutes.'),
        slip(15, 'To je jen jedna čtvrthodina.', 'That is just one quarter of an hour.'),
        slip(30, 'To jsou dvě čtvrthodiny.', 'That is two quarters of an hour.'),
        slip(40, 'Těsně vedle: 3 · 15 je víc.', 'Very close: 3 · 15 is more.'),
      ],
      next: ['Čtvrt hodiny je 15 minut. Vezmi je třikrát.', 'A quarter of an hour is 15 minutes. Take them three times.'],
      how: ['Čtvrthodina má 15 minut. 3 · 15 = 45.', 'A quarter of an hour has 15 minutes. 3 · 15 = 45.'],
    },
    {
      id: '2 h', is: 'mají', cs: '2 hodiny', en: '2 hours', answer: 120,
      slips: [
        slip(200, ...NOT_A_HUNDRED),
        slip(60, 'To je jen jedna hodina.', 'That is only one hour.'),
        slip(100, 'Zkus to znovu: 60 + 60.', 'Try again: 60 + 60.'),
        slip(180, 'To už jsou tři hodiny.', 'That is already three hours.'),
      ],
      next: ['Jedna hodina má 60 minut. A dvě?', 'One hour has 60 minutes. And two?'],
      how: ['60 + 60 = 120.', '60 + 60 = 120.'],
    },
    {
      id: '3 h', is: 'mají', cs: '3 hodiny', en: '3 hours', answer: 180,
      slips: [
        slip(300, ...NOT_A_HUNDRED),
        slip(120, 'To jsou jen dvě hodiny.', 'That is only two hours.'),
        slip(160, 'Zkus to znovu: 3 · 60.', 'Try again: 3 · 60.'),
        slip(240, 'To už jsou čtyři hodiny.', 'That is already four hours.'),
      ],
      next: ['Jedna hodina má 60 minut. Vezmi je třikrát.', 'One hour has 60 minutes. Take them three times.'],
      how: ['3 · 60 = 180.', '3 · 60 = 180.'],
    },
    {
      id: '1 1/2 h', is: 'je', cs: 'hodina a půl', en: 'an hour and a half', answer: 90,
      slips: [
        slip(150, ...NOT_A_HUNDRED),
        slip(60, 'To je jen hodina. Ještě přidej půlhodinu.', 'That is only the hour. Add half an hour.'),
        slip(110, 'Půl hodiny není 50 minut.', 'Half an hour is not 50 minutes.'),
        slip(75, 'To je hodina a čtvrt.', 'That is an hour and a quarter.'),
        slip(120, 'To už jsou dvě celé hodiny.', 'That is already two whole hours.'),
      ],
      next: ['Hodina má 60 minut. K tomu přidej půlhodinu.', 'An hour has 60 minutes. Add half an hour.'],
      how: ['60 + 30 = 90.', '60 + 30 = 90.'],
    },
  ];
  const { id, is, cs, en, answer, slips, next, how } = rng.pick(facts);
  return minuteTask({
    key: id,
    prompt: t(`Kolik minut ${is} ${cs}?`, `How many minutes is ${en}?`),
    claim: (n) => t(`${capital(cs)} ${is} ${count(n, NOUNS.minute)}.`, `${capital(en)} is ${countEn(n, NOUNS.minute)}.`),
    answer,
    slips,
    hints: [
      say(
        'Představ si velkou ručičku. Celé kolečko trvá hodinu. Kolik je to minut?',
        'Imagine the long hand. Going all the way round takes an hour. How many minutes is that?',
        { kind: 'clock', hour: 12, minute: 0 },
      ),
      say(...next),
    ],
    solution: say(...how),
  });
}

/** 1 h 20 min in minutes. */
function hourAndMinutes(rng: Rng): Problem {
  const extra = rng.pick([5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
  const answer = 60 + extra;
  return minuteTask({
    key: `1 h ${extra} min`,
    prompt: t(`Kolik minut je 1 h ${extra} min?`, `How many minutes is 1 h ${extra} min?`),
    claim: (n) => t(`1 h ${extra} min je ${count(n, NOUNS.minute)}.`, `1 h ${extra} min is ${countEn(n, NOUNS.minute)}.`),
    answer,
    slips: [
      slip(100 + extra, ...NOT_A_HUNDRED),
      slip(1 + extra, 'Hodina se nepočítá jako jedna minuta.', 'An hour does not count as one minute.'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    hints: [
      say('Kolik minut má ta jedna hodina?', 'How many minutes are in the one hour?', { kind: 'clock', hour: 12, minute: 0 }),
      say(`Hodina má 60 minut. Přidej k nim ještě ${extra}.`, `An hour has 60 minutes. Add ${extra} more.`),
    ],
    solution: say(`60 + ${extra} = ${answer}.`, `60 + ${extra} = ${answer}.`),
  });
}

type Both = readonly [cs: string, en: string];

/** What takes so long: hunting, or gathering nuts. */
interface Work {
  who: readonly Person[];
  does: Both;
  /** "oříšky", with a space in front. */
  what: string;
  /** After "How many minutes does she …" */
  base: string;
  first: Both;
  only: Both;
  /** "Lov byl" dvakrát; "There were two" hunts. */
  often: Both;
}
const WORK: Record<'valley' | 'post', Work> = {
  valley: {
    who: BATS,
    does: ['loví', 'hunts'],
    what: '',
    base: 'hunt',
    first: ['To je jen první lov. Byl ještě druhý.', 'That is only the first hunt. There was another one.'],
    only: ['To je jen lov.', 'That is only the hunting.'],
    often: ['Lov byl', 'hunts'],
  },
  post: {
    who: GATHERERS,
    does: ['sbírá', 'gathers nuts'],
    what: ' oříšky',
    base: 'gather nuts',
    first: ['To je jen první část. Byla ještě druhá.', 'That is only the first part. There was another one.'],
    only: ['To je jen sbírání.', 'That is only the gathering.'],
    often: ['Sbíralo se', 'rounds of gathering'],
  },
};

/** Half an hour and ten more minutes. */
function halfAndMore(rng: Rng, post: boolean): Problem {
  const { who, does: [does, doesEn], what, base, first } = post ? WORK.post : WORK.valley;
  const bat = rng.pick(who);
  const [part, partEn, value, asHundred, other, otherWhy, otherWhyEn] = rng.pick([
    ['půl hodiny', 'for half an hour', 30, 50, 15, 'Půl hodiny je víc než čtvrthodina.', 'Half an hour is more than a quarter.'],
    ['čtvrt hodiny', 'for a quarter of an hour', 15, 25, 30, 'Čtvrt hodiny je méně než půlhodina.', 'A quarter of an hour is less than half an hour.'],
  ] as const);
  const extra = rng.pick([5, 10, 15, 20, 25]);
  const answer = value + extra;
  return minuteTask({
    key: `${part} + ${extra}`,
    story: t(`${bat.name} ${does}${what} ${part}. Pak si odpočine a ${does} dalších ${extra} minut.`, `${bat.name} ${doesEn} ${partEn}. Then ${he(bat)} has a rest and ${doesEn} for ${extra} more minutes.`),
    prompt: t(`Kolik minut ${bat.name} ${does} celkem?`, `How many minutes does ${bat.name} ${base} in all?`),
    claim: (n) => t(`${bat.name} ${does} celkem ${count(n, NOUNS.minute, 'acc')}.`, `${bat.name} ${doesEn} for ${countEn(n, NOUNS.minute)} in all.`),
    answer,
    slips: [
      slip(asHundred + extra, ...NOT_A_HUNDRED),
      slip(other + extra, otherWhy, otherWhyEn),
      slip(value, ...first),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      answer > 20 && slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    hints: [
      say(`Kolik minut je ${part}? Celá hodina jich má 60.`, `How many minutes is ${partEn.replace('for ', '')}? A whole hour has 60.`, { kind: 'clock', hour: 12, minute: value }),
      say(`${capital(part)} je ${value} minut. Přidej ještě ${extra}.`, `${capital(partEn.replace('for ', ''))} is ${value} minutes. Add ${extra} more.`),
    ],
    solution: say(`${value} + ${extra} = ${answer}.`, `${value} + ${extra} = ${answer}.`),
  });
}

/** From one time to another, with or without a full hour in between. */
function howLong(rng: Rng, post: boolean, across: boolean): Problem {
  const hour = rng.int(18, 22);
  let from: number;
  let length: number;
  if (across) {
    const start = 5 * rng.int(6, 11);
    from = hour * 60 + start;
    length = 60 - start + 5 * rng.int(1, 5);
  } else {
    const start = 5 * rng.int(1, 7);
    from = hour * 60 + start;
    length = 5 * rng.int(3, 11 - start / 5);
  }
  const to = from + length;
  const [, a] = split(from);
  const [, b] = split(to);
  const bat = rng.pick(post ? POST : BATS);
  const scene = rng.pick(post ? [
    {
      story: t(`${bat.name} odejde z pošty ${at(from)} a vrátí se ${at(to)}.`, `${bat.name} leaves the post office at ${digital(from)} and comes back at ${digital(to)}.`),
      ask: t(`Kolik minut je ${bat.name} pryč?`, `How many minutes is ${bat.name} away?`),
      claim: (n: number) => t(`${bat.name} je pryč ${count(n, NOUNS.minute, 'acc')}.`, `${bat.name} is away for ${countEn(n, NOUNS.minute)}.`),
    },
    {
      story: t(`Koncert dechovky začíná ${at(from)} a končí ${at(to)}.`, `The concert of the brass band starts at ${digital(from)} and ends at ${digital(to)}.`),
      ask: t('Kolik minut koncert trvá?', 'How many minutes does the concert last?'),
      claim: (n: number) => t(`Koncert trvá ${count(n, NOUNS.minute, 'acc')}.`, `The concert lasts ${countEn(n, NOUNS.minute)}.`),
    },
    {
      story: t(`Poštovní vlak vyjede ${at(from)} a do hor přijede ${at(to)}.`, `The mail train leaves at ${digital(from)} and reaches the mountains at ${digital(to)}.`),
      ask: t('Kolik minut vlak jede?', 'How many minutes does the train take?'),
      claim: (n: number) => t(`Vlak jede ${count(n, NOUNS.minute, 'acc')}.`, `The train takes ${countEn(n, NOUNS.minute)}.`),
    },
  ] : [
    {
      story: t(`${bat.name} vyletí ${at(from)} a vrátí se ${at(to)}.`, `${bat.name} flies out at ${digital(from)} and comes back at ${digital(to)}.`),
      ask: t(`Kolik minut je ${bat.name} pryč?`, `How many minutes is ${bat.name} away?`),
      claim: (n: number) => t(`${bat.name} je pryč ${count(n, NOUNS.minute, 'acc')}.`, `${bat.name} is away for ${countEn(n, NOUNS.minute)}.`),
    },
    {
      story: t(`Žabí koncert začíná ${at(from)} a končí ${at(to)}.`, `The frog concert starts at ${digital(from)} and ends at ${digital(to)}.`),
      ask: t('Kolik minut koncert trvá?', 'How many minutes does the concert last?'),
      claim: (n: number) => t(`Koncert trvá ${count(n, NOUNS.minute, 'acc')}.`, `The concert lasts ${countEn(n, NOUNS.minute)}.`),
    },
    {
      story: t(`Lampionový průvod vyjde ${at(from)} a na náměstí dojde ${at(to)}.`, `The lantern parade sets off at ${digital(from)} and reaches the square at ${digital(to)}.`),
      ask: t('Kolik minut průvod trvá?', 'How many minutes does the parade take?'),
      claim: (n: number) => t(`Průvod trvá ${count(n, NOUNS.minute, 'acc')}.`, `The parade takes ${countEn(n, NOUNS.minute)}.`),
    },
  ]);
  const full = (hour + 1) * 60;
  return minuteTask({
    key: `${digital(from)}–${digital(to)}`,
    story: scene.story,
    prompt: scene.ask,
    claim: scene.claim,
    answer: length,
    slips: across
      ? [
          slip(100 - a + b, ...NOT_A_HUNDRED),
          slip(Math.abs(a - b), `Mezi ${digital(from)} a ${digital(to)} je celá hodina, jdi přes ni.`, `There is a full hour between ${digital(from)} and ${digital(to)}, go over it.`),
          slip(60 - a, `Tolik je jen do ${digital(full)}. Ještě přidej, co je po celé.`, `That is only until ${digital(full)}. Add what comes after the hour.`),
          slip(b, `Tolik je jen od ${digital(full)}. Ještě přidej, co bylo předtím.`, `That is only from ${digital(full)} on. Add what came before.`),
          slip(length + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
        ]
      : [
          slip(b, 'Tolik minut je na konci. Kolik jich bylo na začátku?', 'That is the minutes at the end. How many were there at the start?'),
          slip(a + b, 'Časy se nesčítají. Hledáš, kolik je mezi nimi.', 'You do not add the times. You are looking for what is between them.'),
          slip(length + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
          slip(length - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
          slip(length + 5, 'Těsně vedle. Od čísla k číslu je to 5 minut.', 'Very close. It is 5 minutes from number to number.'),
          slip(length - 5, 'Těsně vedle. Od čísla k číslu je to 5 minut.', 'Very close. It is 5 minutes from number to number.'),
        ],
    hints: across
      ? [
          say(`Jdi přes celou hodinu. Kolik minut chybí od ${digital(from)} do ${digital(full)}?`, `Go over the full hour. How many minutes are there from ${digital(from)} to ${digital(full)}?`, twoClocks(from, to)),
          say(`Do ${digital(full)} je to ${60 - a} minut. A kolik od ${digital(full)} do ${digital(to)}?`, `Until ${digital(full)} it is ${60 - a} minutes. And from ${digital(full)} to ${digital(to)}?`),
        ]
      : [
          say('O kolik se posune velká ručička?', 'How far does the long hand move?', twoClocks(from, to)),
          say(`Hodina je stejná, stačí minuty: ${b} − ${a}.`, `The hour is the same, the minutes are enough: ${b} − ${a}.`),
        ],
    solution: across
      ? say(`${60 - a} minut do ${digital(full)} a ${count(b, NOUNS.minute)} potom: ${60 - a} + ${b} = ${length}.`, `${60 - a} minutes to ${digital(full)} and ${b} after: ${60 - a} + ${b} = ${length}.`, twoClocks(from, to))
      : say(`${b} − ${a} = ${length}.`, `${b} − ${a} = ${length}.`, twoClocks(from, to)),
  });
}

/** How long until eight o'clock? */
function untilFullHour(rng: Rng): Problem {
  const hour = rng.int(18, 22);
  const a = 5 * rng.int(2, 10);
  const from = hour * 60 + a;
  const full = (hour + 1) * 60;
  const answer = 60 - a;
  return minuteTask({
    key: `${digital(from)} do celé`,
    story: t(`Věžní hodiny ukazují ${digital(from)}. ${capital(at(full))} začnou bít.`, `The tower clock shows ${digital(from)}. It will strike at ${digital(full)}.`),
    prompt: t('Za kolik minut to bude?', 'In how many minutes will that be?'),
    claim: (n) => t(`Hodiny začnou bít za ${count(n, NOUNS.minute, 'acc')}.`, `The clock will strike in ${countEn(n, NOUNS.minute)}.`),
    answer,
    slips: [
      slip(100 - a, ...NOT_A_HUNDRED),
      a !== answer && slip(a, 'Tolik minut už uběhlo. Kolik jich zbývá do celé?', 'That many minutes have passed. How many are left to the full hour?'),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      answer > 10 && slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
      slip(answer + 5, 'Těsně vedle. Od čísla k číslu je to 5 minut.', 'Very close. It is 5 minutes from number to number.'),
      slip(answer - 5, 'Těsně vedle. Od čísla k číslu je to 5 minut.', 'Very close. It is 5 minutes from number to number.'),
    ],
    hints: [
      say('Kolik minut má celá hodina a kolik jich už uběhlo?', 'How many minutes does an hour have, and how many have passed?', clock(from)),
      say(`Celá hodina má 60 minut, ${a} už ${verb(a, 'uběhlo', 'uběhly')}.`, `An hour has 60 minutes, ${a} have passed.`),
    ],
    solution: say(`60 − ${a} = ${answer}.`, `60 − ${a} = ${answer}.`, twoClocks(from, full)),
  });
}

/** Three times twenty minutes: how many hours or minutes? */
function severalTimes(rng: Rng, post: boolean): Problem {
  const [howOften, each] = rng.pick([
    [3, 20], [2, 30], [4, 15], [3, 40], [4, 30], [6, 20], [4, 45], [6, 30], [2, 45], [3, 30], [3, 25], [2, 35], [3, 15], [5, 20], [3, 50],
  ] as const);
  const total = howOften * each;
  const inHours = total % 60 === 0 && chance(rng, 0.7);
  const child = rng.pick(CHILDREN);
  const story = rng.pick(post ? [
    t(`Poštmistr ${RAZITKO.name} si za den ${times(howOften)} zdřímne, vždy na ${each} minut.`, `${RAZITKO.name} the postmaster takes a nap ${timesEn(howOften)} a day, always for ${each} minutes.`),
    t(`${child.name} cvičí na trubku ${times(howOften)} ${each} minut.`, `${child.name} practises the trumpet ${timesEn(howOften)}, ${each} minutes each time.`),
  ] : [
    t(`Ježek ${BODLIK.name} si za den ${times(howOften)} zdřímne, vždy na ${each} minut.`, `${BODLIK.name} the hedgehog takes a nap ${timesEn(howOften)} a day, always for ${each} minutes.`),
    t(`${child.name} hlídkuje na věži ${times(howOften)} ${each} minut.`, `${child.name} keeps watch on the tower ${timesEn(howOften)}, ${each} minutes each time.`),
  ]);
  if (inHours) {
    const answer = total / 60;
    return {
      key: `${howOften}×${each} v hodinách`,
      story,
      prompt: t('Kolik hodin to je celkem?', 'How many hours is that in all?'),
      claim: (n) => t(`Celkem ${verb(n, 'je', 'jsou')} to ${count(n, NOUNS.hour)}.`, `That is ${countEn(n, NOUNS.hour)} in all.`),
      answer,
      unit: 'h',
      near: [1, -1, 2, 3],
      slips: [
        slip(total, 'To je počet minut. Kolik je to hodin?', 'That is the number of minutes. How many hours is it?'),
        slip(howOften, 'To je počet opakování, ne hodin.', 'That is how many times, not how many hours.'),
        slip(answer + 1, `${answer + 1} h ${verb(answer + 1, 'má', 'mají')} ${60 * (answer + 1)} minut.`, `${answer + 1} h is ${60 * (answer + 1)} minutes.`),
        slip(answer + 2, `${answer + 2} h ${verb(answer + 2, 'má', 'mají')} ${60 * (answer + 2)} minut.`, `${answer + 2} h is ${60 * (answer + 2)} minutes.`),
      ],
      hints: [
        say('Kolik minut to je dohromady?', 'How many minutes is it altogether?'),
        say(`${howOften} · ${each} = ${total} minut. Kolikrát se do toho vejde 60?`, `${howOften} · ${each} = ${total} minutes. How many times does 60 fit in?`),
      ],
      solution: say(`${howOften} · ${each} = ${total} minut a ${total} : 60 = ${answer}.`, `${howOften} · ${each} = ${total} minutes and ${total} : 60 = ${answer}.`),
    };
  }
  return minuteTask({
    key: `${howOften}×${each} min`,
    story,
    prompt: t('Kolik minut to je celkem?', 'How many minutes is that in all?'),
    claim: (n) => t(`Celkem je to ${count(n, NOUNS.minute)}.`, `That is ${countEn(n, NOUNS.minute)} in all.`),
    answer: total,
    slips: [
      slip(howOften + each, `Minuty se opakují ${times(howOften)}, takže se násobí.`, `The minutes repeat ${timesEn(howOften)}, so multiply.`),
      slip(total - each, `To je jen ${times(howOften - 1)}. Ještě jednou chybí.`, `That is only ${timesEn(howOften - 1)}. One more is missing.`),
      slip(total + each, `To už je ${times(howOften + 1)}.`, `That is already ${timesEn(howOften + 1)}.`),
      slip(each, 'To je jen jednou.', 'That is just once.'),
      slip(total + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(total - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    hints: [
      say(`Těch ${each} minut se opakuje. Kolikrát?`, `Those ${each} minutes repeat. How many times?`),
      each % 10 === 0
        ? say(`Spočítej ${howOften} · ${each}. Zakryj nulu: kolik je ${howOften} · ${each / 10}?`, `Work out ${howOften} · ${each}. Cover the zero: what is ${howOften} · ${each / 10}?`)
        : say(`Spočítej ${howOften} · ${each}. Začni příkladem ${howOften} · ${each - 5}.`, `Work out ${howOften} · ${each}. Start with ${howOften} · ${each - 5}.`),
    ],
    solution: say(`${howOften} · ${each} = ${total}.`, `${howOften} · ${each} = ${total}.`),
  });
}

/** Twice 25 minutes of hunting and a quarter of an hour of rest. */
function workAndRest(rng: Rng, post: boolean): Problem {
  const { who, does: [does, doesEn], what, base, only, often } = post ? WORK.post : WORK.valley;
  const bat = rng.pick(who);
  const howOften = rng.int(2, 3);
  const each = rng.pick([15, 20, 25, 30, 35]);
  const [rest, restEn, value, asHundred] = rng.pick([
    ['čtvrt hodiny', 'a quarter of an hour', 15, 25],
    ['půl hodiny', 'half an hour', 30, 50],
  ] as const);
  const product = howOften * each;
  const answer = product + value;
  return minuteTask({
    key: `${howOften}×${each} + ${rest}`,
    story: t(`${bat.name} ${does}${what} ${times(howOften)} ${each} minut a ${rest} odpočívá.`, `${bat.name} ${doesEn} ${timesEn(howOften)} for ${each} minutes and rests for ${restEn}.`),
    prompt: t('Kolik minut to trvá celkem?', 'How many minutes does it all take?'),
    claim: (n) => t(`Celkem to trvá ${count(n, NOUNS.minute, 'acc')}.`, `It all takes ${countEn(n, NOUNS.minute)}.`),
    answer,
    slips: [
      slip(product + asHundred, ...NOT_A_HUNDRED),
      slip(each + value, `${often[0]} ${times(howOften)}, ne jednou.`, `There were ${howOften} ${often[1]}, not one.`),
      slip(product, `${only[0]} ${bat.name} také ${did(bat, 'odpočíval')}.`, `${only[1]} ${bat.name} had a rest too.`),
      slip(answer + 10, 'Skoro, jen je tu o jednu desítku více.', 'Almost, just one ten too many.'),
      slip(answer - 10, 'Skoro, jen tu jedna desítka chybí.', 'Almost, just one ten is missing.'),
    ],
    hints: [
      say(`Kolik minut ${bat.name} ${does}? A kolik minut je ${rest}?`, `How many minutes does ${bat.name} ${base}? And how many minutes is ${restEn}?`),
      say(`${howOften} · ${each} = ${product} a ${rest} je ${value} minut. Teď to sečti.`, `${howOften} · ${each} = ${product} and ${restEn} is ${value} minutes. Now add them.`),
    ],
    solution: say(`${howOften} · ${each} = ${product} a ${product} + ${value} = ${answer}.`, `${howOften} · ${each} = ${product} and ${product} + ${value} = ${answer}.`),
  });
}

/** Back from the end to the start; the answer is a time of day. */
function whenDidItStart(rng: Rng, post: boolean): Problem {
  const bat = rng.pick(BATS);
  const hour = rng.int(19, 22);
  const b = 5 * rng.int(1, 5);
  const to = hour * 60 + b;
  const length = b + 5 * rng.int(2, 6);
  const from = to - length;
  const full = hour * 60;
  const texts: Pick<Problem, 'story' | 'prompt' | 'claim'> = post
    ? {
        story: t(
          `Poštovní vlak přijel do hor ${at(to)}. Jel ${count(length, NOUNS.minute, 'acc')}.`,
          `The mail train reached the mountains at ${digital(to)}. The journey took ${countEn(length, NOUNS.minute)}.`,
        ),
        prompt: t('Kdy vlak vyjel?', 'When did the train leave?'),
        claim: (n) => t(`Vlak vyjel ${at(n)}.`, `The train left at ${digital(n)}.`),
      }
    : {
        story: t(
          `${bat.name} ${did(bat, 'přiletěl')} domů ${at(to)}. ${did(bat, 'Letěl')} ${count(length, NOUNS.minute, 'acc')}.`,
          `${bat.name} got home at ${digital(to)}. The flight took ${countEn(length, NOUNS.minute)}.`,
        ),
        prompt: t(`Kdy ${bat.name} ${did(bat, 'vyletěl')}?`, `When did ${bat.name} set off?`),
        claim: (n) => t(`${bat.name} ${did(bat, 'vyletěl')} ${at(n)}.`, `${bat.name} set off at ${digital(n)}.`),
      };
  return {
    key: `${digital(to)} − ${length}`,
    ...texts,
    answer: from,
    label: digital,
    near: [5, -5, 60, -60],
    slips: [
      slip(to + length, 'Hledáš čas předtím, ne potom. Jdi zpátky.', 'You are looking for the time before, not after. Go back.'),
      slip(full - 60 + (length - b), 'Jdi zpátky přes celou hodinu, krok po kroku.', 'Go back over the full hour, step by step.'),
      slip(from - 10, 'Skoro, jen o 10 minut dříve, než potřebuješ.', 'Almost, just 10 minutes too early.'),
      slip(from + 10, 'Skoro, jen o 10 minut později, než potřebuješ.', 'Almost, just 10 minutes too late.'),
    ],
    hints: [
      say(`Jdi v čase zpátky. Kolik minut je od ${digital(to)} zpátky na ${digital(full)}?`, `Go back in time. How many minutes is it from ${digital(to)} back to ${digital(full)}?`, clock(to)),
      say(`Zpátky na ${digital(full)} je to ${b} minut. Zbývá ${length - b}.`, `Back to ${digital(full)} it is ${b} minutes. ${length - b} are left.`),
    ],
    solution: say(`O ${b} minut zpátky je ${digital(full)}, o dalších ${length - b} minut zpátky je ${digital(from)}.`, `${b} minutes back it is ${digital(full)}, and ${length - b} more minutes back it is ${digital(from)}.`, twoClocks(from, to)),
  };
}
