/**
 * Walks through the real game in the browser and saves a picture of every step.
 *   node tools/walk.mjs [prefix] [--steps title,intro,...] [--size 1280x720] [--lang en]
 * Needs a server: `npx vite build` and `npx vite preview --port 4342`, or the dev server with
 * `--base http://127.0.0.1:4340/`. Uses `window.game`, exposed by `?debug`.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const [width, height] = option('size', '1280x720').split('x').map(Number);
const base = option('base', 'http://127.0.0.1:4342/?debug');
const prefix = args[0]?.startsWith('--') ? 'walk' : (args[0] ?? 'walk');
const only = option('steps', '')?.split(',').filter(Boolean);
const lang = option('lang', 'cs');
mkdirSync('.captures', { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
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
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });

await page.goto(base, { timeout: 180000 });
await ready();
await page.waitForTimeout(2500);
if (wants('new')) await shot('new');
await page.fill('input[type=text]', 'Blesk').catch(() => console.log('no name field'));
await page.keyboard.press('Enter');
await page.waitForTimeout(1800);
if (wants('intro')) await shot('intro');

// A pilot with some progress, for the other screens.
await page.evaluate((language) => {
  const { game } = window;
  const p = game.saves.pilot;
  p.dust = 940;
  p.settings.lang = language;
  p.settings.quality = 'high';
  p.seen.push('intro');
  p.levels = { cave: { plays: 2, best: 6120, medal: 3, gems: 2 }, pond: { plays: 1, best: 4010, medal: 2, gems: 1 }, town: { plays: 1, best: 3010, medal: 1, gems: 0 } };
  p.days = [{ day: Math.floor(Date.now() / 86400000) - 1, seconds: 640, answers: 14, firstTry: 11 }, { day: Math.floor(Date.now() / 86400000), seconds: 420, answers: 9, firstTry: 8 }];
  game.saves.save();
}, lang);
await page.reload({ timeout: 180000 });
await ready();
await page.waitForTimeout(2500);
if (wants('title')) await shot('title');
const press = async (text) => page.getByRole('button', { name: text }).first().click();
if (wants('levels')) {
  await press(/Letíme|Let’s fly/);
  await page.waitForTimeout(900);
  await shot('levels');
  await page.click('[data-back]');
}
if (wants('wardrobe')) {
  await press(/Šatna|Wardrobe/);
  await page.waitForTimeout(1200);
  await shot('wardrobe');
  await press(/Na hlavu|Head/);
  await page.waitForTimeout(400);
  await page.locator('.item').nth(1).click();
  await page.waitForTimeout(1300);
  await shot('wardrobe-hat');
  await press(/^Křídla$|^Wings$/);
  await page.waitForTimeout(1500);
  await shot('wardrobe-wings');
  await page.click('[data-back]');
}
if (wants('stars')) {
  await press(/Hvězdná mapa|Star map/);
  await page.waitForTimeout(900);
  await shot('stars');
  await page.click('[data-back]');
}
if (wants('settings')) {
  await press(/Nastavení|Settings/);
  await page.waitForTimeout(600);
  await shot('settings');
  await page.click('[data-back]');
}
if (wants('parents')) {
  await press(/Pro rodiče|For parents/);
  await page.waitForTimeout(400);
  const question = await page.locator('.dialog p').innerText();
  const [a, b] = question.match(/\d+/g).slice(-2).map(Number);
  await page.fill('input[type=text]', String(a * b));
  await page.waitForTimeout(700);
  await shot('parents');
  await page.click('[data-back]');
}

// Into a flight: jump to each challenge and look at the task card.
for (const [level, wanted] of [['cave', [1, 3, 4, 5, 6]], ['pond', [1, 2, 3, 4, 5]], ['town', [1, 2, 3, 4, 5]], ['storm', [1, 2, 3, 4]]]) {
  if (!wants(level)) continue;
  await page.evaluate((id) => window.game.launch(id), level);
  await page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 300000 });
  await page.waitForTimeout(3200);
  await shot(`${level}-start`);
  let last = 0;
  for (const n of wanted) {
    const state = await page.evaluate(
      async ({ n }) => {
        const { game } = window;
        const { run } = game;
        const { flight } = run;
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        // Fly there quickly without drawing.
        const { Bot } = window;
        const bot = new Bot(flight, { think: 0.1 });
        while (!flight.finished && !(flight.challenge && flight.challenge.id === n)) {
          flight.step(bot.next(1 / 60));
          for (const e of flight.events.splice(0)) game.event(run, e);
        }
        await wait(1500);
        const lesson = flight.challenge?.lesson?.title?.cs ?? null;
        return { mechanic: flight.challenge?.task.mechanic, skill: flight.challenge?.task.skill, lesson };
      },
      { n },
    );
    console.log(level, n, JSON.stringify(state));
    if (state.lesson) {
      await page.waitForTimeout(500);
      await shot(`${level}-${n}-lesson`);
      for (let i = 0; i < 5; i++) {
        const go = page.locator('.lesson .btn.gold');
        if (!(await go.count())) break;
        await go.click();
        await page.waitForTimeout(250);
      }
      await page.waitForTimeout(1600);
    }
    if (state.mechanic === 'hunt') {
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(1200);
    }
    await shot(`${level}-${n}-${state.mechanic}`);
    if (n !== last) {
      await page.keyboard.press('KeyH');
      await page.waitForTimeout(700);
      await shot(`${level}-${n}-hint`);
    }
    last = n;
  }
}
if (wants('result')) {
  await page.evaluate(async () => {
    const { game } = window;
    if (!game.run) {
      await game.launch('cave');
    }
    const { run } = game;
    const { Bot } = window;
    const bot = new Bot(run.flight, { think: 0.1, accuracy: 0.8 });
    while (!run.flight.finished) {
      run.flight.step(bot.next(1 / 60));
      for (const e of run.flight.events.splice(0)) game.event(run, e);
    }
  });
  await page.waitForSelector('.results', { timeout: 60000 });
  await page.waitForTimeout(3300);
  await shot('result');
}
console.log('problems', problems);
await browser.close();
