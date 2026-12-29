import type { Text } from '../learn/types';
import type { DangerSpec, RoundDef, Stretch, Sway, Thing } from './types';

/** Other ways to walk a round that has been finished. Each one is a challenge of its own and leaves a mark on the map. */
export type PostModeId = 'normal' | 'express' | 'night' | 'mirror';
export type PostTrialId = Exclude<PostModeId, 'normal'>;

export const POST_MODES: readonly { id: PostTrialId; name: Text; text: Text; nuts: number }[] = [
  { id: 'express', name: { cs: 'Expresní pošta', en: 'Express mail' }, text: { cs: 'Všechno se hýbe rychleji. I lovci.', en: 'Everything moves faster. So do the hunters.' }, nuts: 100 },
  { id: 'night', name: { cs: 'Noční pošta', en: 'Night mail' }, text: { cs: 'Je tma. Na cestu ti svítí jen lucerna.', en: 'It is dark. Only your lantern lights the way.' }, nuts: 100 },
  { id: 'mirror', name: { cs: 'Zrcadlo', en: 'Mirror' }, text: { cs: 'Co bylo vlevo, je vpravo. Myslíš, že cestu znáš?', en: 'What was on the left is on the right. You think you know the way?' }, nuts: 100 },
];

/** How much faster everything is on an express round, and how much slower on a calm one. */
export const HURRY = 1.22;
export const LEISURE = 0.85;

export interface PostSetup {
  round: RoundDef;
  pace: number;
  night: boolean;
}

export const setUpRound = (round: RoundDef, mode: PostModeId, calm = false): PostSetup => ({ round: mode === 'mirror' ? mirroredRound(round) : round, pace: mode === 'express' ? HURRY : calm ? LEISURE : 1, night: mode === 'night' });

/** The same round with left and right exchanged. */
export function mirroredRound(round: RoundDef): RoundDef {
  return {
    ...round,
    stretches: round.stretches.map(mirroredStretch),
    ...(round.secrets ? { secrets: round.secrets.map((secret) => ({ ...secret, stretches: secret.stretches.map(mirroredStretch) })) } : {}),
  };
}

export function mirroredStretch(stretch: Stretch): Stretch {
  const { gaps, wind, things } = stretch;
  return {
    ...stretch,
    ...(stretch.turn ? { turn: -stretch.turn } : {}),
    ...(gaps ? { gaps: gaps.map(({ left, right, ...gap }) => ({ ...gap, ...(right === undefined ? {} : { left: -right }), ...(left === undefined ? {} : { right: -left }) })) } : {}),
    ...(wind?.x ? { wind: { ...wind, x: -wind.x } } : {}),
    ...(things ? { things: things.map(mirroredThing) } : {}),
  };
}

const other = (sway: Sway): Sway => (sway.x ? { ...sway, x: -sway.x } : sway);
const flip = ([at, x, y]: readonly [number, number, number]): readonly [number, number, number] => [at, -x, y];

function mirroredThing(thing: Thing): Thing {
  switch (thing.kind) {
    case 'nuts':
      return { ...thing, places: thing.places.map(flip) };
    case 'rope':
      return { ...thing, from: flip(thing.from), to: flip(thing.to) };
    case 'foe':
      return { ...thing, beat: thing.beat.map(([at, x]) => [at, -x] as const) };
    case 'block':
      return {
        ...thing,
        x: -thing.x,
        ...(thing.lean?.x ? { lean: { ...thing.lean, x: -thing.lean.x } } : {}),
        ...(thing.belt?.x ? { belt: { ...thing.belt, x: -thing.belt.x } } : {}),
        ...(thing.move ? { move: other(thing.move) } : {}),
        ...(thing.wheel?.flat ? { wheel: { ...thing.wheel, flat: thing.wheel.flat === 1 ? -1 : 1 } } : {}),
        ...(thing.call?.x ? { call: { ...thing.call, x: -thing.call.x } } : {}),
      };
    case 'danger': {
      const run: DangerSpec['run'] = thing.run?.x ? { ...thing.run, x: -thing.run.x } : thing.run;
      return { ...thing, x: -thing.x, ...(thing.move ? { move: other(thing.move) } : {}), ...(run ? { run } : {}), ...(thing.turn ? { turn: -thing.turn } : {}) };
    }
    default:
      return { ...thing, x: -thing.x };
  }
}
