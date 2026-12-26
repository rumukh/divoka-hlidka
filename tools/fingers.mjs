/**
 * Solves every task of the cave with nothing but fingers, from the first screen to the result, while the
 * test bot flies the stretches in between: real touches on a
 * tablet and a small phone. No keyboard or mouse may be mentioned on the way, and nothing may be cut
 * off. A screen held upright asks to be turned.
 *   node tools/fingers.mjs [prefix] [--sizes 1180x820,844x390,740x340]
 * Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const prefix = args[0]?.startsWith('--') || !args[0] ? 'fingers' : args[0];
const sizes = option('sizes', '1180x820,844x390,740x340').split(',');
mkdirSync('.captures', { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let problems = 0;
const FOREIGN = /myš|klik|mezern|Shift|Enter|kláves|[←↑→↓]/i;

for (const size of sizes) {
  const [width, height] = size.split('x').map(Number);
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const expect = (what, fine, more = '') => {
    if (!fine) problems++;
    console.log(`${fine ? 'ok     ' : 'PROBLEM'} ${size}: ${what}${more ? ` (${more})` : ''}`);
  };
  page.on('pageerror', (e) => expect('no errors', false, String(e.stack ?? e).slice(0, 400)));
  let picture = 0;
  const shot = (name) => page.screenshot({ path: resolve('.captures', `${prefix}-${size}-${String(++picture).padStart(2, '0')}-${name}.png`) });
  const tap = (selector) => page.locator(selector).first().tap({ timeout: 15000 });
  /** Everything readable on the screen, without what is hidden. */
  const words = () => page.evaluate(() => [...document.querySelectorAll('.hud .tip, .hud .note, .hud .ability, .lesson')].filter((n) => n.checkVisibility({ opacityProperty: true })).map((n) => n.innerText).join(' | '));
  const foreign = async (where) => {
    const text = await words();
    expect(`${where} speaks to fingers`, !FOREIGN.test(text), text.replace(/\s+/g, ' ').slice(0, 160));
  };
  const drag = async (from, to, ms) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let k = 1; k <= 8; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * k) / 8, y: from.y + ((to.y - from.y) * k) / 8 }] });
      await page.waitForTimeout(ms / 8);
    }
    const there = await page.evaluate(() => ({ x: window.game.run.flight.x, y: window.game.run.flight.y }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return there;
  };
  /** Flies to task number `n` without drawing. */
  const skipTo = (n) =>
    page.evaluate(async (id) => {
      const { game, Bot } = window;
      const { run } = game;
      const bot = new Bot(run.flight, { think: 0.1 });
      while (!run.flight.finished && run.flight.challenge?.id !== id) {
        run.flight.step(bot.next(1 / 60));
        for (const e of run.flight.events.splice(0)) game.event(run, e);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }, n);
  const lesson = async () => {
    for (let i = 0; i < 6 && (await page.locator('.lesson .btn.gold').count()); i++) {
      if (i === 0) await shot('lesson');
      await tap('.lesson .btn.gold');
      await page.waitForTimeout(350);
    }
    await page.waitForFunction(() => window.game.run.flight.challenge?.phase === 'think', null, { timeout: 15000 });
    await page.waitForTimeout(700);
  };
  /** Place of the first right answer in the picture. */
  const answer = () =>
    page.evaluate(() => {
      const { game } = window;
      const { flight, show } = game.run;
      const c = flight.challenge;
      const i = c.options.findIndex((o) => o.good && !o.gone);
      if (i < 0) return null;
      const at = show.actors.optionPosition(i, show.hero.root.position.clone()).project(game.stage.camera);
      return { x: ((at.x + 1) / 2) * innerWidth, y: ((1 - at.y) / 2) * innerHeight };
    });
  const solve = async (what) => {
    const id = await page.evaluate(() => window.game.run.flight.challenge.id);
    for (let k = 0; k < 30; k++) {
      const state = await page.evaluate(() => ({ id: window.game.run.flight.challenge?.id ?? 0, phase: window.game.run.flight.challenge?.phase }));
      if (state.id !== id || state.phase === 'done') break;
      const at = state.phase === 'think' ? await answer() : null;
      if (at) await page.touchscreen.tap(at.x, at.y);
      await page.waitForTimeout(900);
    }
    const state = await page.evaluate(() => ({ id: window.game.run.flight.challenge?.id ?? 0, first: window.game.run.flight.firstTry }));
    expect(`${what} is solved by taps`, state.id !== id, `${state.first} right at the first try`);
  };

  /** Buttons and panels that lie partly outside the picture. */
  const cut = async (where) => {
    const list = await page.evaluate(() =>
      [...document.querySelectorAll('#ui .panel, #ui button, #ui h2')]
        .filter((n) => n.checkVisibility({ opacityProperty: true }) && !n.closest('.sheet, .items, .choices'))
        .map((n) => ({ n, r: n.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1))
        .map(({ n }) => `${n.tagName.toLowerCase()}.${n.className}`),
    );
    expect(`${where} fits on the screen`, list.length === 0, list.slice(0, 4).join(', '));
  };
  await page.goto(option('base', 'http://127.0.0.1:4342/?debug'), { timeout: 120000 });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await tap('input[type=text]');
  await page.keyboard.type('Blesk');
  await shot('new');
  await cut('the first screen');
  await tap('.screen .btn.gold');
  await page.waitForSelector('.screen.story');
  await page.waitForTimeout(900);
  await shot('story');
  for (let i = 0; i < 4 && (await page.locator('.screen.story').count()); i++) {
    await page.touchscreen.tap(width * 0.8, height * 0.4);
    await page.waitForTimeout(700);
    if (await page.locator('.screen.story .btn.gold').count()) if ((await page.locator('.screen.story .page').count()) === i + 1) await tap('.screen.story .btn.gold');
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 60000 });
  await page.waitForSelector('.tip.steer', { timeout: 20000 });
  await page.waitForTimeout(600);
  await shot('steer');
  await foreign('the first tip');
  const right = await drag({ x: width * 0.3, y: height * 0.65 }, { x: width * 0.3 + 90, y: height * 0.65 }, 1100);
  const left = await drag({ x: width * 0.6, y: height * 0.65 }, { x: width * 0.6 - 90, y: height * 0.65 }, 1400);
  expect('a finger steers', right.x > 1.5 && left.x < right.x - 2, `x ${right.x.toFixed(1)}, then ${left.x.toFixed(1)}`);
  for (const tip of ['echo', 'dash', 'turbo']) {
    await page.evaluate((t) => window.game.run.hud.showTip(t, 9), tip);
    await page.waitForTimeout(500);
    await foreign(`the tip for ${tip}`);
    if (tip === 'echo') await shot('tip');
  }
  await skipTo(1);
  await lesson();
  await foreign('the first task');
  await shot('pick');
  await solve('a row of lanterns');
  await skipTo(2);
  await lesson();
  await solve('the second row of lanterns');
  await skipTo(3);
  await lesson();
  await foreign('the swarm');
  await tap('.ability:first-child');
  await page.waitForTimeout(900);
  expect('the echo button lifts the fog', await page.evaluate(() => window.game.run.flight.challenge.revealed));
  await shot('hunt');
  await solve('the swarm');
  await skipTo(4);
  await lesson();
  await shot('chain');
  await solve('the sequence');
  await skipTo(5);
  await lesson();
  await foreign('the tunnels');
  await shot('tunnel');
  await solve('a tunnel');
  await skipTo(6);
  await lesson();
  await foreign('the number lock');
  const number = await page.evaluate(() => String(window.game.run.flight.challenge.task.answer));
  for (const digit of number) await tap(`.pad .keys button[aria-label="${digit}"]`);
  await shot('lock');
  await cut('the number lock');
  await page.locator('.pad .keys button').nth(11).tap();
  await page.waitForTimeout(1600);
  expect('the number lock is opened by taps', await page.evaluate(() => window.game.run.flight.challenge === null));
  await page.evaluate(() => {
    const { game, Bot } = window;
    const { run } = game;
    const bot = new Bot(run.flight, { think: 0.1 });
    while (!run.flight.finished) {
      run.flight.step(bot.next(1 / 60));
      for (const e of run.flight.events.splice(0)) game.event(run, e);
    }
  });
  await page.waitForSelector('.results', { timeout: 30000 });
  await page.waitForTimeout(2800);
  await shot('results');
  await cut('the result');
  await tap('.results .btn.gold');
  expect('the next level starts with a tap', await page.waitForFunction(() => window.game.run?.id === 'pond' && !window.game.busy, null, { timeout: 60000 }).then(() => true, () => false));
  // Held upright in the middle of a flight, then turned back.
  await page.waitForTimeout(2500);
  await page.setViewportSize({ width: height, height: width });
  await page.waitForTimeout(700);
  await shot('upright');
  const at = await page.evaluate(() => window.game.run.flight.s);
  await page.waitForTimeout(700);
  expect('an upright screen asks to be turned, and the flight waits', await page.evaluate((s) => document.querySelector('.upright').checkVisibility() && window.game.run.flight.s === s, at));
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(700);
  await shot('pause');
  await cut('the pause');
  await tap('.screen .btn.gold');
  await page.waitForTimeout(1000);
  expect('and goes on after that', await page.evaluate((s) => !document.querySelector('.upright').checkVisibility() && window.game.run.flight.s > s, at));
  await page.evaluate(() => window.game.goHome());
  await page.waitForSelector('.screen.home', { timeout: 20000 });
  await page.waitForTimeout(900);
  await cut('the title');
  await tap('.home .foot .round');
  await page.waitForTimeout(700);
  await shot('settings');
  await cut('the settings');
  await context.close();
}
console.log(`problems: ${problems}`);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
