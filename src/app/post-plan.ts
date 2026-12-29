import { subjectOf } from '../learn/curriculum';
import { type SkillId, SKILLS } from '../learn/types';
import { type DailyRound, dailyOf } from '../round/daily';
import { LEISURE, POST_MODES, type PostModeId, setUpRound } from '../round/modes';
import type { Round, RoundSnapshot } from '../round/round';
import { ROUNDS } from '../round/rounds';
import type { RoundDef, RoundEvent, RoundId } from '../round/types';
import { doneRounds, type PostPause, postModeOpen, roundOpen } from '../save/post';
import { type Pilot, today } from '../save/save';

/**
 * What is about to be walked in world 2, when a round can be broken off, and where it goes on. No screen, no sound, no picture: everything
 * here can be tested.
 */

export interface PostPlan {
  /** A round of the map, or the mail of a day. */
  id: RoundId | 'daily';
  def: RoundDef;
  mode: PostModeId;
  daily: DailyRound | null;
  /** Everything that moves by itself is this much faster or slower. */
  pace: number;
  night: boolean;
  /** Where it goes on, if it was broken off. */
  from: RoundSnapshot | null;
  /** The day on which it began. */
  day: number;
}

const known = (mode: PostModeId): boolean => mode === 'normal' || POST_MODES.some(({ id }) => id === mode);

/** The round that was broken off, if it can still go on: scripts change, and another tab may have walked. */
export function waitingRound(pilot: Pilot): PostPause | null {
  const { pause } = pilot.post;
  const def = pause ? ROUNDS[pause.round] : undefined;
  if (!pause || !def || !known(pause.mode) || !roundOpen(pilot, pause.round) || !postModeOpen(pilot, pause.round, pause.mode)) return null;
  const { s } = pause.at;
  let start = 0;
  let fits = false;
  for (const { length } of def.stretches) {
    if (start > 0 && Math.abs(start - s) < 0.5) fits = true;
    start += length;
  }
  // The same limit as in the round itself.
  return fits && s < start - 40 ? pause : null;
}

/** A round of the map as it is walked now, or null when it is not open. `resume`: goes on where it was broken off, if that still fits. */
export function planRound(pilot: Pilot, id: RoundId, { mode = 'normal', resume = false }: { mode?: PostModeId; resume?: boolean } = {}, day = today()): PostPlan | null {
  const def = ROUNDS[id];
  if (!def || !known(mode) || !roundOpen(pilot, id) || !postModeOpen(pilot, id, mode)) return null;
  const pause = resume ? waitingRound(pilot) : null;
  const { round, pace, night } = setUpRound(def, mode, pilot.settings.calm);
  return { id, def: round, mode, daily: null, pace, night, from: pause?.round === id && pause.mode === mode ? pause.at : null, day };
}

/** Topics of Czech that she has met so far. For whoever plays in English the daily mail stays with numbers. */
const czechMet = ({ learn, settings }: Pilot): SkillId[] =>
  settings.lang === 'cs' ? SKILLS.filter((id) => subjectOf(id) === 'czech' && !settings.disabled.includes(id) && (learn?.skills[id]?.attempts ?? 0) > 0) : [];

/** The mail of a day, or null as long as no round is finished. */
export const dailyFor = (pilot: Pilot, day = today()): DailyRound | null => dailyOf(day, doneRounds(pilot), ROUNDS, czechMet(pilot));

export function planDaily(pilot: Pilot, day = today()): PostPlan | null {
  const daily = dailyFor(pilot, day);
  return daily && { id: 'daily', def: daily.round, mode: 'normal', daily, pace: daily.pace * (pilot.settings.calm ? LEISURE : 1), night: daily.night, from: null, day };
}

/** What has to be kept so that the round can go on later, or null when this is no moment for it: only after a stop, and not in a hollow. */
export const keptAfter = (round: Round, event: RoundEvent): RoundSnapshot | null => (event.type === 'stop' && event.phase === 'leave' && !round.busy ? round.snapshot() : null);
