import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { feastOrder, foundStamps, isFresh, lookedAt, newWares, onwardPost, postCards, type PostCorner, postCorners, rowToday, stateOf, storyDue, teachable, tellOnce } from '../../src/app/post-journey';
import { emptyLearnState, SKILLS, subjectOf } from '../../src/learn';
import { POST_PAGES } from '../../src/learn/pages';
import type { Text } from '../../src/learn/types';
import { POST_BADGES } from '../../src/round/badges';
import { COURSE } from '../../src/round/course';
import { COLLEAGUES } from '../../src/round/crew';
import { WEATHER } from '../../src/round/daily';
import { POST_FEATS } from '../../src/round/feats';
import { POST_LOOKS } from '../../src/round/looks';
import { POST_MODES } from '../../src/round/modes';
import { STAMPS, stampAt } from '../../src/round/stamps';
import { PARTS, ROUND_IDS } from '../../src/round/types';
import type { RoundProgress } from '../../src/save/post';
import { newPilot, type Pilot } from '../../src/save/save';
import { POST_STRINGS } from '../../src/ui/post-strings';

const DONE: RoundProgress = { plays: 1, best: 5000, medal: 2, stamps: [], letters: 5, lettersAll: 20, badges: [], hollow: false, modes: [], air: 300 };
const NOTHING = { colleagues: [], feats: [] };

/** Somebody who has finished the first `count` rounds. */
function after(count: number, more: Partial<RoundProgress> = {}): Pilot {
  const pilot = newPilot('Viktorka');
  pilot.post.name = 'Vločka';
  for (const id of ROUND_IDS.slice(0, count)) pilot.post.rounds[id] = { ...DONE, ...more };
  return pilot;
}

/** Somebody who has read this letter. */
function reader(id: string): Pilot {
  const pilot = after(1);
  pilot.learn = { ...emptyLearnState(), pages: { [id]: { day: 1, asked: [0, 1] } } };
  return pilot;
}
const letter = (POST_PAGES[0] as (typeof POST_PAGES)[number]).id;

describe('the way through world 2', () => {
  it('leads to the next round, and to the map when everything is delivered', () => {
    expect(onwardPost(after(0))).toEqual({ to: 'round', round: 'oak' });
    expect(onwardPost(after(ROUND_IDS.length))).toEqual({ to: 'map' });
    const pilot = after(1);
    expect((['oak', 'brook', 'crowns'] as const).map((id) => stateOf(pilot, id))).toEqual(['done', 'open', 'closed']);
  });

  it('tells the beginning, and the end of every part once', () => {
    const pilot = after(0);
    const told: string[] = [];
    for (let count = 0; count <= ROUND_IDS.length; count++) {
      pilot.post.rounds = after(count).post.rounds;
      for (let story = storyDue(pilot); story; story = storyDue(pilot)) {
        told.push(`${count} ${story}`);
        pilot.post.seen.push(story);
      }
    }
    expect(told).toEqual(['0 post-intro', '3 post-part.woods', '6 post-part.streets', '9 post-part.peaks', '12 post-outro']);
  });
});

describe('the corners of the post office', () => {
  const open = (pilot: Pilot, day = 50): PostCorner[] => [...postCorners(pilot, day).keys()];

  it('open when they first matter', () => {
    expect(open(after(0))).toEqual(['map', 'wardrobe']);
    expect(open(after(1))).toEqual(['map', 'daily', 'crew', 'wardrobe', 'stars']);
    expect(open(after(1, { stamps: [0] }))).toEqual(['map', 'daily', 'crew', 'course', 'wardrobe', 'stamps', 'stars']);
    expect(open(reader(letter))).toContain('letters');
  });

  it('hide the letters when Czech is switched off', () => {
    const pilot = reader(letter);
    pilot.settings.disabled = SKILLS.filter((id) => subjectOf(id) === 'czech');
    expect(open(pilot)).not.toContain('letters');
    expect(feastOrder(pilot, POST_FEATS).some(({ goal }) => goal.what === 'pages')).toBe(false);
  });

  it('have a dot as long as something new waits there', () => {
    const pilot = after(1, { stamps: [0] });
    pilot.post.nuts = 300;
    pilot.post.daily.day = 50;
    const dots = (): PostCorner[] => [...postCorners(pilot, 50)].filter(([, dot]) => dot).map(([corner]) => corner);
    expect(dots()).toEqual(['crew', 'course', 'wardrobe', 'stamps']);
    lookedAt(pilot, 'place', 'crew');
    lookedAt(pilot, 'stamp', ...foundStamps(pilot).map(({ id }) => id));
    lookedAt(pilot, 'item', ...newWares(pilot).map(({ slot, id }) => `${slot}:${id}`));
    pilot.post.learned = { run: 1 };
    expect(teachable(pilot)).toEqual([]);
    expect(dots()).toEqual([]);
    expect(postCorners(pilot, 51).get('daily')).toBe(true);
  });
});

describe('good news', () => {
  it('comes with the greatest first and leads on at the end', () => {
    const pilot = after(3, { stamps: [0] });
    const cards = postCards(pilot, { news: { colleagues: ['assapan'], feats: POST_FEATS.slice(0, 5) }, stamps: [stampAt('oak', 0)], learned: [], part: 'woods' });
    expect(cards.map(({ kind }) => kind)).toEqual(['colleague', 'stamp', 'feats', 'feats', 'course', 'part']);
  });

  it('tells of a letter only when it has just been read to its end', () => {
    const pilot = reader(letter);
    const cards = postCards(pilot, { news: NOTHING, letter });
    expect(cards).toMatchObject([{ kind: 'letter', page: { id: letter } }]);
    tellOnce(pilot, cards);
    expect(postCards(pilot, { news: NOTHING, letter })).toEqual([]);
    expect(postCards(after(1), { news: NOTHING, letter })).toEqual([]);
  });

  it('puts new feats before those that are nearly done, and old ones last', () => {
    const pilot = after(1);
    pilot.post.feats = ['first', 'combo1'];
    pilot.post.tally = { letters: 39, near: 3 };
    lookedAt(pilot, 'feat', 'first');
    const order = feastOrder(pilot, POST_FEATS).map(({ id }) => id);
    expect(isFresh(pilot, 'feat', 'combo1')).toBe(true);
    expect([order[0], order[1], order.at(-1)]).toEqual(['combo1', 'letters1', 'first']);
  });

  it('knows how long the row of days would be today', () => {
    const pilot = after(1);
    pilot.post.daily = { day: 49, row: 3, best: 0 };
    expect(rowToday(pilot, 49)).toEqual({ row: 3, done: true });
    expect(rowToday(pilot, 50)).toEqual({ row: 4, done: false });
    expect(rowToday(pilot, 52)).toEqual({ row: 1, done: false });
  });
});

describe('the texts of the menus', () => {
  const story = (JSON.parse(readFileSync('content/voice-lines-post-story.json', 'utf8')) as { lines: ({ id: string } & Text)[] }).lines;
  const all: [where: string, text: Text][] = [
    ...Object.entries(POST_STRINGS),
    ...story.map((line): [string, Text] => [line.id, line]),
    ...STAMPS.flatMap(({ id, name, fact }): [string, Text][] => [[id, name], [id, fact]]),
    ...COLLEAGUES.flatMap(({ id, species, home, fact, talent, quest }) => [species, home, fact, talent, quest].map((text): [string, Text] => [id, text])),
    ...COURSE.flatMap(({ id, name, steps }) => [name, ...steps.map((step) => step.text)].map((text): [string, Text] => [id, text])),
    ...[...POST_BADGES, ...POST_MODES, ...POST_FEATS, ...WEATHER].flatMap(({ id, name, text }): [string, Text][] => [[id, name], [id, text]]),
    ...POST_LOOKS.map(({ id, name }): [string, Text] => [id, name]),
  ];

  it('are there in both languages, with the same places to fill in', () => {
    const places = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();
    expect(all.filter(([, { cs, en }]) => !cs.trim() || !en.trim() || String(places(cs)) !== String(places(en))).map(([where]) => where)).toEqual([]);
  });

  it('never tell the child whether it is a boy or a girl', () => {
    // Whoever is spoken to: "našla jsi", "jsi připraven". The postwoman and her friends may speak of themselves as they like.
    const word = '\\p{L}+';
    const gendered = new RegExp(`(?<!\\p{L})(?:${word}la? (?:jsi|ses|sis)|(?:jsi|ses|sis) (?:${word} ){0,2}${word}(?:l|la|n|na|t|ta)|byls|bylas)(?!\\p{L})`, 'iu');
    expect(all.filter(([, { cs }]) => gendered.test(cs)).map(([where, { cs }]) => `${where}: ${cs}`)).toEqual([]);
  });

  it('tell every part of the story', () => {
    const begins = (name: string): number => story.filter(({ id }) => id.startsWith(`${name}.`)).length;
    expect(begins('post-intro')).toBe(5);
    expect(begins('post-outro')).toBe(5);
    for (const { id } of PARTS.slice(0, -1)) expect(begins(`post-part.${id}`)).toBe(3);
    for (const { id } of COLLEAGUES.slice(1)) expect(story.some((line) => line.id === `post-crew.${id}`)).toBe(true);
  });
});
