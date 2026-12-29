/**
 * The whole journey through world 2 in some minutes: through the door from the title of world 1, the staff card, the story, all twelve rounds
 * one after another through the buttons of the game, with everything that is told between them, then the other ways to walk and the daily
 * mail. The test bot walks without drawing; all the rest is real.
 *   node tools/post-journey.mjs [prefix] [--shots] [--rounds 12] [--quality low]
 * Needs the same preview server as tools/journey.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { address, enter, openBrowser, option, ready } from './common.mjs';

const ROUNDS = ['oak', 'brook', 'crowns', 'square', 'roofs', 'station', 'snow', 'cable', 'aurora', 'camp', 'lodge', 'eve'];
/** The last round of a part, and how many pages of a story follow. */
const STORIES = { crowns: 3, station: 3, aurora: 3, eve: 5 };
const [first] = process.argv.slice(2);
const prefix = !first || first.startsWith('--') ? 'post-journey' : first;
const rounds = ROUNDS.slice(0, Number(option('rounds', '12')));
const shots = process.argv.includes('--shots');
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser('--enable-precise-memory-info');
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.routeWebSocket(/./, () => {});
let problems = 0;
const problem = (text) => {
  problems++;
  console.log('PROBLEM', text);
};
const expect = (what, fine, more = '') => (fine ? console.log(`ok      ${what}`) : problem(`${what}${more ? ` (${more})` : ''}`));
page.on('pageerror', (e) => problem(String(e.stack ?? e).slice(0, 900)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problem(`console: ${m.text().slice(0, 400)}`));
page.on('response', (r) => r.status() >= 400 && problem(`HTTP ${r.status()} ${r.url()}`));
const wait = (ms) => page.waitForTimeout(ms);
let picture = 0;
const shot = async (name) => shots && page.screenshot({ path: resolve('.captures', `${prefix}-${String(++picture).padStart(2, '0')}-${name}.png`) });
const pilot = () => page.evaluate(() => JSON.parse(JSON.stringify(window.game.saves.pilot.post)));

/** Turns the pages of a story and says what stood there. */
async function story() {
  await page.waitForSelector('.screen.story', { timeout: 90000 });
  const pages = [];
  for (let i = 0; i < 9 && (await page.locator('.screen.story').count()); i++) {
    await wait(500);
    pages.push(await page.evaluate(() => `${document.querySelector('.story .page:last-of-type')?.style.backgroundImage.match(/img\/([\w-]+)/)?.[1] ?? '?'}: ${document.querySelector('.story .words')?.textContent.trim().slice(0, 50)}`));
    await shot(`story-${i + 1}`);
    await page.keyboard.press('Space');
    await wait(200);
  }
  return pages;
}
/** Waits until a round has begun, and lets the bot walk it to the end. */
async function walk(id) {
  await page.waitForFunction((which) => window.game.post?.run && !window.game.post.busy && window.game.post.run.plan.id === which && !window.game.post.run.round.finished, id, { timeout: 240000 });
  await wait(400);
  await shot(`${id}-start`);
  return page.evaluate(async () => {
    const { game, RoundBot } = window;
    const { run } = game.post;
    const { round } = run;
    const bot = new RoundBot(round, { think: 0.3, explore: true });
    const said = new Set();
    run.paused = true;
    for (let i = 0; i < 60 * 1500 && !round.finished; i++) {
      const c = round.challenge;
      if (c?.lesson) round.lessonSeen();
      if (c?.reading) round.pageRead();
      bot.step();
      for (const event of round.events.splice(0)) {
        if (event.type === 'say') said.add(event.line);
        run.event(event);
      }
      if (i % 900 === 0) await new Promise((r) => setTimeout(r));
    }
    game.speaker.stop();
    run.paused = false;
    return { finished: round.finished, s: Math.round(round.body.s), said: said.size, mode: run.plan.mode };
  });
}
/** Presses through everything that the results have to tell, and returns the kinds of the cards. */
async function hear() {
  await page.waitForSelector('.p-results', { timeout: 90000 });
  const cards = [];
  for (let i = 0; i < 40 && (await page.locator('.p-results [data-more]').count()); i++) {
    await wait(i === 0 ? 700 : 150);
    const kind = await page.evaluate(() => [...document.querySelectorAll('.p-cards > *')].at(-1)?.className.replace(/\b(p-sheet|p-air|p-card|card)\b/g, '').trim() ?? null);
    if (kind && kind !== cards.at(-1)) cards.push(kind);
    await shot(`card-${i}`);
    await page.evaluate(() => document.querySelector('.p-results [data-more]')?.click());
  }
  await wait(300);
  return cards;
}
const press = (text) => page.evaluate((what) => {
  const button = [...document.querySelectorAll('#ui > .screen button')].find((b) => b.textContent.includes(what));
  button?.click();
  return !!button;
}, text);

// Through the door, as somebody who has just begun with world 1.
await enter(page, address());
await page.evaluate((quality) => {
  const p = window.game.saves.pilot;
  p.seen.push('intro');
  Object.assign(p.settings, { quality, music: 0, sfx: 0, voice: 0 });
  window.game.saves.save();
}, option('quality', 'low'));
await page.reload({ timeout: 180000 });
await ready(page);
await page.waitForSelector('[data-world="2"]', { timeout: 60000 });
await shot('door');
await page.locator('[data-world="2"]').click();
await page.waitForSelector('.p-title .onward', { timeout: 120000 });
await wait(1200);
await shot('title-new');
expect('the title of a newcomer promises the first day', await page.evaluate(() => /První den/.test(document.querySelector('.onward')?.textContent ?? '')));
await page.locator('.p-title .onward').click();
await page.waitForSelector('.id-card');
await wait(800);
await shot('card');
await page.locator('.p-first .go .btn').click();
const intro = await story();
expect('the story begins with five pages', intro.length === 5, intro.join(' | '));

const began = Date.now();
let lines = 0;
for (const [n, id] of rounds.entries()) {
  const done = await walk(id);
  if (!done.finished) problem(`${id}: the bot did not reach the end (s = ${done.s})`);
  lines += done.said;
  if (id === 'eve') {
    const pages = await story();
    expect('the journey ends with a story of five pages', pages.length === STORIES.eve, pages.join(' | '));
  }
  const cards = await hear();
  await shot(`${id}-results`);
  const end = await page.evaluate(() => {
    const { result } = { result: window.game.post.run.round.result() };
    return { medal: result.medal, share: (result.points / result.par).toFixed(2), tasks: `${result.firstTry}/${result.answers}`, letters: `${result.letters}/${result.lettersAll}`, stamps: result.stamps, air: Math.round(result.air), buttons: [...document.querySelectorAll('.p-results .go button')].map((b) => b.textContent.trim()), covered: document.querySelectorAll('.p-results .cut').length };
  });
  console.log(`${id}: medal ${end.medal}, ${end.share} of par, ${end.tasks} tasks, letters ${end.letters}, stamps ${end.stamps}, ${end.air} s, ${done.said} lines | cards: ${cards.join(', ') || 'none'}`);
  const last = n === rounds.length - 1;
  if (last) break;
  if (!(await press('Další obchůzka'))) problem(`${id}: no button to the next round (${end.buttons.join(', ')})`);
  if (STORIES[id]) {
    const pages = await story();
    expect(`the part that ends with ${id} is told on ${STORIES[id]} pages`, pages.length === STORIES[id], pages.join(' | '));
  }
  await wait(300);
  // The badger may suggest a rest: on with it.
  await page.evaluate(() => [...document.querySelectorAll('#ui > .screen button')].find((b) => /Ještě|ještě/.test(b.textContent))?.click());
}
const post = await pilot();
expect('all rounds are booked with a medal', rounds.every((id) => post.rounds[id]?.medal > 0), JSON.stringify(Object.entries(post.rounds).map(([id, r]) => [id, r.medal])));
expect('colleagues have joined', post.crew.length > 1, post.crew.join(' '));
console.log(`after ${Math.round((Date.now() - began) / 1000)} s here: ${post.nuts} nuts, crew ${post.crew.join(' ')}, ${Object.values(post.rounds).reduce((sum, r) => sum + r.stamps.length, 0)} stamps, ${post.feats.length} feats, ${lines} lines of the rounds`);
await page.evaluate(() => window.game.post.goHome());
await page.waitForSelector('#ui > .screen', { timeout: 60000 });
for (let i = 0; i < 30 && (await page.locator('.p-results [data-more]').count()); i++) {
  await page.evaluate(() => document.querySelector('.p-results [data-more]')?.click());
  await wait(150);
}
await wait(900);
await shot('title-end');
console.log(`title: ${await page.evaluate(() => `${document.querySelector('.onward')?.innerText.replace(/\s+/g, ' ').trim()} | ${[...document.querySelectorAll('.p-title [data-corner]')].map((b) => `${b.getAttribute('data-corner')}${b.classList.contains('dot') ? '*' : ''}`).join(' ')}`)}`);
console.log(`memory on the title: ${JSON.stringify(await page.evaluate(() => ({ geometries: window.game.stage.renderer.info.memory.geometries, textures: window.game.stage.renderer.info.memory.textures, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) })))}`);

// The other ways to walk, through the briefing, and the daily mail.
for (const mode of ['express', 'night', 'mirror']) {
  await page.evaluate((m) => void window.game.post.launchRound('oak', { mode: m }), mode);
  const done = await walk('oak');
  await hear();
  const { modes } = (await pilot()).rounds.oak;
  expect(`the oak can be walked ${mode}, and it is counted`, done.finished && done.mode === mode && modes.includes(mode), JSON.stringify({ done, modes }));
  await page.evaluate(() => window.game.post.goHome());
  await wait(600);
}
await page.evaluate(() => void window.game.post.launchDaily());
const daily = await walk('daily');
await hear();
await shot('daily-results');
expect('the daily mail can be delivered, and the day is counted', daily.finished && (await pilot()).daily.row === 1, JSON.stringify((await pilot()).daily));

console.log(problems === 0 ? 'problems: 0' : `problems: ${problems}`);
process.exitCode = problems === 0 ? 0 : 1;
await browser.close();
