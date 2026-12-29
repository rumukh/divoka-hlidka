/**
 * Puts every instrument of a flight on the screen: shields, a captain, a race, something behind the hero,
 * the ear, small words for good flying, the sign of another way to fly, a banner. Takes pictures at several
 * window sizes and measures whether they lie on each other or leave the screen, and whether all of them are
 * gone while a task is on.
 *   node tools/hud.mjs [prefix] [--sizes 1280x720,844x390] [--lang cs,en] [--level mine]
 * Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { enter, flying, openAll, openBrowser, option, ready } from './common.mjs';

const prefix = process.argv[2]?.startsWith('--') || !process.argv[2] ? 'hud' : process.argv[2];
const sizes = option('sizes', '1280x720,1920x1080,1024x600,844x390').split(',');
const languages = option('lang', 'cs,en').split(',');
const level = option('level', 'mine');
mkdirSync('.captures', { recursive: true });
const browser = await openBrowser();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
let problems = 0;
const problem = (text) => {
  problems++;
  console.log('PROBLEM', text);
};
page.on('pageerror', (e) => problem(String(e.stack ?? e).slice(0, 700)));
await enter(page, option('base', 'http://127.0.0.1:4342/?debug'));
await page.evaluate(() => {
  window.game.saves.pilot.learned = { dash: 2, echo: 3, turbo: 2, magnet: 1, shield: 2 };
});
await openAll(page, { quality: 'low' });
await page.reload({ timeout: 180000 });
await ready(page);
await page.waitForTimeout(500);

/** What is on the screen and how it lies. Runs in the page. */
const measure = () => {
  const out = [];
  const names = ['.counts', '.track', '.gauge-of', '.pops', '.corner', '.abilities', '.speech.on', '.tip', '.banner'];
  const boxes = names.flatMap((selector) => [...document.querySelectorAll(`.hud ${selector}`)].map((n) => ({ selector, r: n.getBoundingClientRect(), seen: n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) })));
  const seen = boxes.filter((b) => b.seen && b.r.width > 0);
  for (const { selector, r } of seen) {
    const by = Math.max(-r.left, -r.top, r.right - innerWidth, r.bottom - innerHeight);
    if (by > 1) out.push(`${selector} leaves the screen by ${Math.round(by)}`);
  }
  for (let i = 0; i < seen.length; i++) {
    for (let k = i + 1; k < seen.length; k++) {
      const [a, b] = [seen[i], seen[k]];
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 2 && y > 2) out.push(`${a.selector} lies on ${b.selector} (${Math.round(x)}x${Math.round(y)})`);
    }
  }
  return out;
};

const settle = () => page.evaluate(() => Promise.race([new Promise((done) => setTimeout(done, 900)), Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity && !/pop-by|banner|toast/.test(a.animationName ?? '')).map((a) => a.finished))]));

for (const language of languages) {
  await page.evaluate((lang) => {
    window.game.saves.pilot.settings.lang = lang;
    window.game.adopt();
    window.game.openTitle();
  }, language);
  await page.evaluate((id) => window.game.launch(id, { mode: 'wild' }), level);
  await flying(page, level);
  await page.waitForTimeout(1200);
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const states = {
      captain: () => {
        const { flight, hud } = window.game.run;
        flight.duel.foe = { who: 'bodec', lives: 3, hits: 1, mode: 'fly', x: 0, y: 0, s: flight.s + 40 };
        hud.handle({ type: 'parry', id: 1, back: true });
        hud.handle({ type: 'near', id: 1 });
        hud.say('jiskra', { cs: 'Pozor na kapky! Umíme je poslat zpátky, stačí výpad.', en: 'Watch the drops! We can send them back, a dash is enough.' }, 60);
      },
      race: () => {
        const { flight, hud } = window.game.run;
        flight.duel.foe = null;
        flight.rival = { who: 'rezek', state: 'race', s: flight.s + 12, from: flight.s - 300, to: flight.s + 420 };
        hud.handle({ type: 'formation', points: 120 });
        hud.handle({ type: 'pass', id: 2 });
      },
      chase: () => {
        const { flight, hud } = window.game.run;
        flight.rival = null;
        flight.chaser = { look: 'flood', gap: 9, start: 30 };
        flight.charge = 1;
        hud.handle({ type: 'charged' });
        hud.handle({ type: 'gold', caught: true });
      },
      passage: () => {
        const { flight, hud } = window.game.run;
        flight.chaser = null;
        hud.handle({ type: 'door', phase: 'enter', secret: 0 });
      },
    };
    for (const [name, state] of Object.entries(states)) {
      await page.evaluate(() => {
        const { game } = window;
        game.paused = true;
        document.querySelectorAll('.hud .toast, .hud .tip, .hud .banner, .hud .pop').forEach((n) => n.remove());
      });
      await page.evaluate(state);
      await page.evaluate(() => {
        const { game } = window;
        const { flight, hud } = game.run;
        // Something hidden lies a little ahead.
        const hidden = flight.entities.find((e) => e.s > flight.s + 20);
        if (hidden) Object.assign(hidden, { hidden: true, alive: true, s: flight.s + 40 });
        hud.update(performance.now());
      });
      await settle();
      for (const text of await page.evaluate(measure)) problem(`${size} ${language} ${name}: ${text}`);
      await page.screenshot({ path: resolve('.captures', `${prefix}-${name}-${size}-${language}.png`) });
    }
    await page.evaluate(() => {
      const { flight, hud } = window.game.run;
      flight.duel.foe = null;
      hud.update(performance.now());
      hud.board.speech.classList.remove('on');
    });
  }
  // Now with a task: only the card, what belongs to it, and the counts beside it.
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(async () => {
    const { game, Bot } = window;
    const { run } = game;
    const { flight } = run;
    game.paused = false;
    if (flight.source.lessonDue) flight.source.lessonDue = () => undefined;
    const bot = new Bot(flight, { think: 9 });
    while (!flight.challenge && !flight.finished) {
      flight.step(bot.next(1 / 60));
      for (const e of flight.events.splice(0)) game.event(run, e);
    }
    await new Promise((r) => setTimeout(r, 1800));
  });
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    const left = await page.evaluate(() => {
      const card = document.querySelector('.task .card')?.getBoundingClientRect();
      const names = ['.bars-top > *', '.pops > *', '.mode-sign', '.count.shields', '.ear', '.banner'];
      const still = names.filter((s) => [...document.querySelectorAll(`.hud ${s}`)].some((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
      for (const s of ['.track', '.counts', '.corner']) {
        const n = document.querySelector(`.hud ${s}`);
        const r = n.getBoundingClientRect();
        if (card && n.checkVisibility({ opacityProperty: true }) && Math.min(card.right, r.right) - Math.max(card.left, r.left) > 2 && Math.min(card.bottom, r.bottom) - Math.max(card.top, r.top) > 2) still.push(`${s} under the card`);
      }
      return { still, card: !!card };
    });
    if (!left.card) problem(`${size} ${language}: no task`);
    if (left.still.length > 0) problem(`${size} ${language}: during a task there is still ${left.still.join(', ')}`);
    await page.screenshot({ path: resolve('.captures', `${prefix}-task-${size}-${language}.png`) });
  }
  await page.evaluate(() => window.game.goHome());
  await page.waitForTimeout(500);
  await page.setViewportSize({ width: 1280, height: 720 });
}
console.log(`problems: ${problems}`);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
