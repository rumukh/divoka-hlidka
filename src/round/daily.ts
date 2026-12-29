import { Random } from '../core/rng';
import type { ChallengeSpec } from '../game/types';
import { knownIn, subjectOf, supports } from '../learn/curriculum';
import { type Mechanic, type SkillId, SKILLS, type SubjectId, type Text } from '../learn/types';
import { mirroredRound } from './modes';
import { PARTS, type RoundDef, type RoundId, type Stretch, type Thing } from './types';

/**
 * Denní pošta: every day one of the rounds that are finished, with something special about it and with the tasks that are due for review.
 * The same day always gives the same round.
 */

export type WeatherId = 'gold' | 'wind' | 'night' | 'hurry' | 'patrol' | 'mirror';

export interface DayWeather {
  id: WeatherId;
  name: Text;
  text: Text;
}

export const WEATHER: readonly DayWeather[] = [
  { id: 'gold', name: { cs: 'Zlatý den', en: 'Golden day' }, text: { cs: 'Dnes dává každá úloha třikrát tolik oříšků.', en: 'Every task gives three times as many nuts today.' } },
  { id: 'wind', name: { cs: 'Větrný den', en: 'Windy day' }, text: { cs: 'Vítr tě bude postrkovat ze strany na stranu.', en: 'The wind will push you from side to side.' } },
  { id: 'patrol', name: { cs: 'Lovci mají pohotovost', en: 'The hunters are on alert' }, text: { cs: 'Lovci dnes chodí rychleji a vidí dál.', en: 'The hunters walk faster today and see farther.' } },
  { id: 'night', name: { cs: 'Noční směna', en: 'Night shift' }, text: { cs: 'Dnes se roznáší potmě, s lucernou.', en: 'Today the mail goes out in the dark, by lantern.' } },
  { id: 'hurry', name: { cs: 'Spěšná pošta', en: 'Urgent mail' }, text: { cs: 'Dnes má všechno naspěch.', en: 'Everything is in a hurry today.' } },
  { id: 'mirror', name: { cs: 'Den naruby', en: 'Inside-out day' }, text: { cs: 'Co bylo vlevo, je dnes vpravo.', en: 'What was on the left is on the right today.' } },
];

export interface DailyRound {
  round: RoundDef;
  /** The round it is made of. */
  home: RoundId;
  weather: DayWeather;
  pace: number;
  night: boolean;
}

/** Steps through the rounds: a prime greater than their number, so that none is left out. */
const STRIDE = 17;

/** Everything of a subject that can be asked like this, except the letters: they have a place of their own. */
const about = (subject: SubjectId, mechanic: Mechanic): SkillId[] => SKILLS.filter((id) => subjectOf(id) === subject && knownIn(id, 2) && !id.startsWith('read.') && ([1, 2, 3] as const).some((tier) => supports(id, mechanic, tier)));

/** The tasks of a stop, about whatever is due. `czech`: Czech topics that have been met so far. */
function review(tasks: readonly ChallengeSpec[], turn: number, czech: readonly SkillId[], gold: boolean): ChallengeSpec[] {
  // Letters are read on the way as in every round.
  if (tasks.some((task) => task.skills.some((id) => id.startsWith('read.')))) return tasks.map((task) => ({ ...task, review: true, ...(gold ? { gold } : {}) }));
  return tasks.map((task) => {
    const words = about('czech', task.mechanic).filter((id) => czech.includes(id));
    const skills = turn % 3 === 2 && words.length > 0 ? words : about('maths', task.mechanic);
    return { mechanic: task.mechanic, skills, review: true, ...(task.or ? { or: task.or } : {}), ...(gold ? { gold } : {}) };
  });
}

/** The way without the parts of the story that belong to the round itself. */
function plain(stretch: Stretch, turn: number, weather: WeatherId, czech: readonly SkillId[]): Stretch {
  const { say: _say, how: _how, lines: _lines, tip: _tip, ...rest } = stretch;
  const things = (stretch.things ?? []).map((thing): Thing => (weather === 'patrol' && thing.kind === 'foe' ? { ...thing, pace: (thing.pace ?? 1) * 1.25, sight: (thing.sight ?? 16) * 1.2 } : thing));
  return {
    ...rest,
    things: things.filter((thing) => thing.kind !== 'stamp' && thing.kind !== 'hollow'),
    ...(weather === 'wind' && !stretch.stop && !stretch.ride ? { wind: { x: 2.6, gust: 1, period: 5 } } : {}),
    ...(stretch.stop ? { stop: { ...stretch.stop, tasks: review(stretch.stop.tasks, turn, czech, weather === 'gold') } } : {}),
  };
}

/** `done`: rounds that are finished. `czech`: Czech topics that have been met so far. */
export function dailyOf(day: number, done: readonly RoundId[], rounds: Partial<Record<RoundId, RoundDef>>, czech: readonly SkillId[] = []): DailyRound | null {
  const known = done.filter((id) => rounds[id]);
  if (known.length === 0) return null;
  const random = new Random(`day ${day}`);
  const home = known[(day * STRIDE) % known.length] as RoundId;
  const weather = WEATHER[(day + Math.floor(random.next() * 2)) % WEATHER.length] as DayWeather;
  const from = rounds[home] as RoundDef;
  const base = weather.id === 'mirror' ? mirroredRound(from) : from;
  let stops = 0;
  const { secrets: _secrets, ...rest } = base;
  return {
    home,
    weather,
    pace: weather.id === 'hurry' ? 1.14 : 1,
    night: weather.id === 'night',
    round: {
      ...rest,
      id: 'daily',
      scenery: home,
      part: (PARTS.find((part) => part.rounds.includes(home)) as (typeof PARTS)[number]).id,
      name: { cs: 'Denní pošta', en: 'Daily mail' },
      motto: weather.text,
      music: 'daily',
      stretches: base.stretches.map((stretch) => plain(stretch, stretch.stop ? stops++ : 0, weather.id, czech)),
    },
  };
}
