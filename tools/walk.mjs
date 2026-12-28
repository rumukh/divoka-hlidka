/**
 * Walks through the real game in the browser and saves a picture of every step: the first start, every
 * corner of the title (through its own button), and the tasks of a few flights with lesson, page and hint.
 *   node tools/walk.mjs [prefix] [--steps title,map,...] [--levels cave,mine] [--size 1280x720] [--lang en]
 * Needs a server: `npx vite build` and `npx vite preview --port 4342`, or the dev server with
 * `--base http://127.0.0.1:4340/`. Uses `window.game`, exposed by `?debug`.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { address, flyOn, hearResults, launch, LEVELS, levelsOf, openBrowser, option, pastNews, ready } from './common.mjs';

const args = process.argv.slice(2);
const [width, height] = option('size', '1280x720').split('x').map(Number);
const prefix = args[0]?.startsWith('--') ? 'walk' : (args[0] ?? 'walk');
const only = option('steps', '').split(',').filter(Boolean);
const levels = levelsOf('cave,pond,town,storm');
const lang = option('lang', 'cs');
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser('--autoplay-policy=no-user-gesture-required');
const page = await browser.newPage({ viewport: { width, height } });
let problems = 0;
page.on('console', (m) => {
  if (/X3595|X4122/.test(m.text())) return;
  if (m.type() === 'error' || m.type() === 'warning') {
    problems++;
    console.log(`[${m.type()}]`, m.text().slice(0, 900));
  }
});
page.on('response', (r) => r.status() >= 400 && console.log('[http]', r.status(), r.url()));
page.on('pageerror', (e) => {
  problems++;
  console.log('[pageerror]', String(e.stack ?? e).slice(0, 1000));
});
const shot = async (name) => {
  await page.screenshot({ path: resolve('.captures', `${prefix}-${name}.png`) });
  console.log('saved', `${prefix}-${name}.png`);
};
const wants = (name) => !only.length || only.includes(name);

await page.goto(address(), { timeout: 180000 });
await ready(page);
await page.waitForTimeout(2500);
if (wants('new')) await shot('new');
await page.fill('input[type=text]', 'Blesk').catch(() => console.log('no name field'));
await page.keyboard.press('Enter');
await page.waitForTimeout(1800);
if (wants('intro')) await shot('intro');

// A pilot in the middle of the world, for the other screens.
await page.evaluate(
  ({ language, flown }) => {
    const { game } = window;
    const p = game.saves.pilot;
    p.dust = 940;
    p.settings.lang = language;
    p.settings.quality = 'high';
    p.seen.push('intro');
    for (const [i, id] of flown.entries()) p.levels[id] = { plays: 1 + (i % 2), best: 3000 + i * 820, medal: 1 + (i % 3), gems: i % 4, badges: ['sums', 'clean', 'swift'].slice(0, i % 4), secret: i % 2 === 0, modes: i === 0 ? ['wild'] : [], air: 230 };
    p.tally = { flights: 7, bugs: 540, gold: 1, near: 31, formations: 12, answers: 44, firstTry: 35, streak: 7, combo: 24 };
    p.days = [{ day: Math.floor(Date.now() / 86400000) - 1, seconds: 640, answers: 14, firstTry: 11 }, { day: Math.floor(Date.now() / 86400000), seconds: 420, answers: 9, firstTry: 8 }];
    game.adopt();
    game.saves.save();
  },
  { language: lang, flown: LEVELS.slice(0, 5) },
);
await page.reload({ timeout: 180000 });
await ready(page);
await page.waitForTimeout(2500);
if (wants('title')) await shot('title');
const corner = async (name) => {
  await page.locator(`.home [data-corner="${name}"]`).click();
  await page.waitForTimeout(1200);
  await shot(name);
};
const back = async () => {
  await page.click('[data-back]');
  await page.waitForTimeout(300);
};
if (wants('map')) {
  await corner('map');
  // The chosen flight opens its briefing.
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
  await shot('briefing');
  await back();
  await back();
}
for (const name of ['patrol', 'crew', 'school', 'album', 'feats', 'stars']) {
  if (!wants(name)) continue;
  await corner(name);
  await back();
}
if (wants('wardrobe')) {
  await corner('wardrobe');
  await page.locator('.tabs button').nth(2).click();
  await page.waitForTimeout(400);
  await page.locator('.item').nth(1).click();
  await page.waitForTimeout(1300);
  await shot('wardrobe-hat');
  await page.locator('.tabs button').nth(1).click();
  await page.waitForTimeout(1500);
  await shot('wardrobe-wings');
  await back();
}
const press = async (text) => page.getByRole('button', { name: text }).first().click();
if (wants('settings')) {
  await press(/Nastavení|Settings/);
  await page.waitForTimeout(600);
  await shot('settings');
  await back();
}
if (wants('parents')) {
  await press(/Pro rodiče|For parents/);
  await page.waitForTimeout(400);
  const question = await page.locator('.dialog p').innerText();
  const [a, b] = question.match(/\d+/g).slice(-2).map(Number);
  await page.fill('input[type=text]', String(a * b));
  await page.waitForTimeout(700);
  await shot('parents');
  await back();
}

// Into the flights: from task to task, with a look at the lesson, the card and a hint.
await page.evaluate((ids) => {
  for (const id of ids) window.game.saves.pilot.levels[id] ??= { plays: 1, best: 1, medal: 1, gems: 0, badges: [], secret: false, modes: [], air: 0 };
}, LEVELS);
for (const level of levels) {
  if (!wants(level) && !(only.length === 1 && only[0] === 'levels')) continue;
  await launch(page, level);
  await page.waitForTimeout(3200);
  await shot(`${level}-start`);
  for (let n = 1; ; n++) {
    const state = await page.evaluate(async () => {
      const { game, Bot } = window;
      const { run } = game;
      const { flight } = run;
      // On to the next task quickly, without drawing.
      const bot = new Bot(flight, { think: 0.1 });
      const before = flight.challenge;
      while (!flight.finished && (!flight.challenge || flight.challenge === before)) {
        flight.step(bot.next(1 / 60));
        for (const e of flight.events.splice(0)) game.event(run, e);
      }
      // Nobody goes on about what has just been flown past; a lesson would wait for it.
      game.speaker.stop();
      await new Promise((r) => setTimeout(r, 1500));
      const c = flight.challenge;
      return c ? { mechanic: c.task.mechanic, skill: c.task.skill, lesson: c.lesson?.title?.cs ?? null, page: c.reading?.id ?? null } : null;
    });
    if (!state) break;
    console.log(level, n, JSON.stringify(state));
    // First what is new about such a task, then the page that it asks about.
    for (const [name, place] of [['lesson', '.lesson:not(.reading)'], ['page', '.reading']]) {
      if (!state[name]) continue;
      await page.waitForSelector(place, { timeout: 20000 });
      await page.waitForTimeout(900);
      await shot(`${level}-${n}-${name}`);
      const go = page.locator(`${place} .btn.gold`);
      for (let i = 0; i < 8 && (await go.count()); i++) {
        await go.click();
        await page.waitForTimeout(250);
      }
    }
    if (state.lesson || state.page) await page.waitForTimeout(1600);
    if (state.mechanic === 'hunt') {
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(1200);
    }
    await shot(`${level}-${n}-${state.mechanic}`);
    await page.keyboard.press('KeyH');
    await page.waitForTimeout(700);
    await shot(`${level}-${n}-hint`);
  }
}
if (wants('result')) {
  if (!(await page.evaluate(() => window.game.run && !window.game.run.booked))) await launch(page, 'grove');
  await flyOn(page);
  await page.waitForSelector('.results, .screen.story', { timeout: 60000 });
  if (await page.locator('.screen.story').count()) await page.locator('.story .ctl.top button').click();
  console.log('news:', (await hearResults(page)).join(', '));
  await page.waitForTimeout(400);
  await shot('result');
  await page.evaluate(() => window.game.goHome());
  await pastNews(page);
}
console.log('problems', problems);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
