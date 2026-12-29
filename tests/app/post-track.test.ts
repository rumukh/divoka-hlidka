import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { groundOf, PostTrack } from '../../src/app/post-track';
import type { Speaker } from '../../src/app/speaker';
import manifest from '../../src/audio/manifest.json';
import type { Sound } from '../../src/audio/sound';
import { FixedTasks } from '../../src/dev/fixed-tasks';
import { Bot } from '../../src/round/bot';
import { WEATHER } from '../../src/round/daily';
import { POST_MODES } from '../../src/round/modes';
import { Round } from '../../src/round/round';
import { OAK } from '../../src/round/rounds/oak';
import type { FoeKind, RoundEvent } from '../../src/round/types';
import { POST_NAMES } from '../../src/ui/round-cast';

vi.mock('../../src/view/assets', () => ({ url: (path: string) => path }));

interface Line {
  id: string;
  who: string;
  cs: string;
  en: string;
}
const read = (file: string): Line[] => (JSON.parse(readFileSync(`content/${file}`, 'utf8')) as { lines: Line[] }).lines;
const WORLD_1 = ['voice-lines.json', ...['cave', 'pond', 'town', 'storm', 'library'].map((name) => `voice-lines-${name}.json`)];
const FILES = readdirSync('content').filter((file) => /^voice-lines-.*\.json$/.test(file) && !WORLD_1.includes(file));
const LINES = FILES.flatMap(read);

/** A track with ears: everything that is asked for is written down. */
function listen(round: Round): { track: PostTrack; heard: Set<string>; music: string[]; said: Set<string> } {
  const heard = new Set<string>();
  const said = new Set<string>();
  const music: string[] = [];
  const sound = {
    play: (id: string) => heard.add(id),
    loop: (id: string, gain: number) => void (gain > 0 && heard.add(id)),
    playMusic: (id: string) => music.push(id),
    setCalm: () => undefined,
  } as unknown as Sound;
  const speaker = { say: (id: string) => said.add(id), offer: (id: string) => said.add(id), chat: (prefix: string) => said.add(prefix), stop: () => undefined, busy: false } as unknown as Speaker;
  return { track: new PostTrack(sound, speaker, round, OAK, () => 'mail_scales'), heard, music, said };
}

describe('what is heard during a round', () => {
  const round = new Round(OAK, new FixedTasks(), 'a');
  const { track, heard, music, said } = listen(round);
  beforeAll(() => {
    const bot = new Bot(round, { think: 0.1, explore: true, accuracy: 0.6 });
    track.start();
    for (let i = 0; i < 60 * 1500 && !round.finished; i++) {
      bot.step();
      for (const event of round.events.splice(0)) track.event(event);
      track.update(1 / 60);
    }
    // What this walk did not meet.
    const foes: FoeKind[] = ['nimrod', 'pytlik', 'burt', 'cat'];
    const more: RoundEvent[] = [
      ...foes.flatMap((who): RoundEvent[] => (['notice', 'seen', 'dizzy', 'fetch', 'unseen'] as const).map((type) => ({ type, id: 1, who }))),
      ...['nimrod', 'pytlik', 'burt', 'trap'].map((by): RoundEvent => ({ type: 'caught', by })),
      ...(['start', 'won', 'lost'] as const).map((phase): RoundEvent => ({ type: 'race', phase })),
      ...['marten', 'nimrod', 'cheese'].flatMap((look) => (['start', 'caught', 'end'] as const).map((phase): RoundEvent => ({ type: 'chase', look, phase, clean: true }))),
      ...(['shadow', 'swoop', 'missed', 'caught'] as const).map((phase): RoundEvent => ({ type: 'owl', phase })),
      { type: 'way', s: 0, x: 0, y: 0 }, { type: 'carry', s: 0, x: 0, y: 0 }, { type: 'fall', look: 'water' }, { type: 'free' }, { type: 'bump', id: 1, look: 'chestnut' },
      { type: 'signal', signal: 'a', id: 1, frees: 'zajic' }, { type: 'express', on: true }, { type: 'letter', id: 1, count: round.lettersAll }, { type: 'letter', id: 1, count: 1 }, { type: 'solution' },
    ];
    for (const event of more) track.event(event);
    // What comes from behind, and what she rides on.
    const still = new Round(OAK, new FixedTasks(), 'a');
    const again = listen(still);
    for (const look of ['marten', 'cheese', 'snowball', 'avalanche', 'flood']) {
      still.chaser = { look, gap: 5, start: 20, pace: 1, caught: 0 };
      again.track.update(1 / 60);
    }
    for (const look of ['sledge', 'train', 'log']) {
      still.riding = look;
      again.track.update(1 / 60);
    }
    for (const id of again.heard) heard.add(id);
    // It walks a whole round, like the tests of the rounds.
  }, 120_000);

  it('has something to say for every occasion', () => {
    const silent = [...said].filter((name) => !LINES.some(({ id }) => id.startsWith(name)));
    // Cats do not talk, and dogs only bark.
    expect(silent.filter((name) => !/\.(cat|burt)\.$/.test(name))).toEqual([]);
  });

  it('has its own words for every day and every way to walk', () => {
    const ids = new Set(LINES.map(({ id }) => id));
    for (const { id } of WEATHER) expect(ids).toContain(`post.daily.${id}`);
    for (const { id } of POST_MODES) expect(ids).toContain(`post.mode.${id}`);
    expect(ids).toContain('post.resume.1');
  });

  // The effects of world 2 are made by a script of their own. As soon as they are here, none may be missing.
  const made = Object.values(manifest.sfx).some((effect) => (effect as { only?: string }).only === 'post');
  it.runIf(made)('asks only for sounds that exist', () => {
    const have = new Set([...Object.keys(manifest.sfx).flatMap((id) => [id, id.replace(/_[a-e]$/, '')]), ...Object.keys(manifest.loops)]);
    expect([...heard].filter((id) => !have.has(id))).toEqual([]);
  });

  it('ends with the music of a victory', () => {
    expect(music[0]).toBe(track.music);
    expect(music.at(-1)).not.toBe(track.music);
  });
});

describe('the music', () => {
  it('follows a hunter who runs after her, and calms down a while after he has lost her', () => {
    const round = new Round(OAK, new FixedTasks(), 'a');
    const { track, music } = listen(round);
    const wait = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) track.update(1 / 60);
    };
    const foe = round.current.foes.find(({ who }) => who !== 'cat');
    if (!foe) throw new Error('no hunter');
    track.start();
    wait(1);
    Object.assign(foe, { s: round.body.s + 10, state: 'chase' });
    // Somebody who is shaken off at once does not change it.
    wait(0.4);
    expect(music).toEqual([track.music]);
    wait(1);
    expect(music).toHaveLength(2);
    foe.state = 'walk';
    wait(2);
    expect(music).toHaveLength(2);
    wait(4);
    expect(music).toEqual([track.music, music[1], track.music]);
  });
});

it('hears what she runs on', () => {
  expect(groundOf('snow_roof', 'streets')).toBe('snow');
  expect(groundOf('log', 'woods')).toBe('wood');
  expect(groundOf('stone', 'woods')).toBe('stone');
  expect(groundOf('mushroom', 'woods')).toBe('ground');
  expect(groundOf(undefined, 'streets')).toBe('stone');
  expect(groundOf(undefined, 'peaks')).toBe('snow');
});

describe('the lines of world 2', () => {
  it('are there in both languages, once each, said by somebody with a name', () => {
    const seen = new Set(WORLD_1.flatMap(read).map(({ id }) => id));
    for (const { id, who, cs, en } of LINES) {
      expect(seen, `${id} twice`).not.toContain(id);
      seen.add(id);
      expect(cs.trim().length, id).toBeGreaterThan(1);
      expect(en.trim().length, id).toBeGreaterThan(1);
      expect(POST_NAMES[who], `${who} says ${id}`).toBeDefined();
    }
  });

  it('never tell the child whether it is a boy or a girl', () => {
    // "našla jsi", "jsi našel": the past tense of the second person has a gender in Czech.
    const gendered = /(?<!\p{L})(\p{L}+l[ay]? (jsi|ses|sis)|(jsi|ses|sis) (\p{L}+ )?\p{L}{2,}l[ay]?)(?!\p{L})/iu;
    expect('Našla jsi dopis').toMatch(gendered);
    expect('Kam jsi ho dal?').toMatch(gendered);
    for (const { id, cs } of LINES) expect(cs, id).not.toMatch(gendered);
  });
});
