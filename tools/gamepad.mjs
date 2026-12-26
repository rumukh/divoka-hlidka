/**
 * Can the game be played with nothing but a gamepad? Starts it for the first time and touches neither
 * keyboard nor mouse: name, story, flight, pause, settings, wardrobe, all menus.
 *   node tools/gamepad.mjs [prefix] [--base http://127.0.0.1:4342/?debug]
 * Needs the same preview server as tools/tour.mjs. The gamepad is made up, everything behind it is real.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const prefix = args[0]?.startsWith('--') || !args[0] ? 'gamepad' : args[0];
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://127.0.0.1:4342/?debug';
mkdirSync('.captures', { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
let problems = 0;
page.on('pageerror', (e) => {
  problems++;
  console.log('PROBLEM', String(e.stack ?? e).slice(0, 600));
});
const expect = (what, fine, more = '') => {
  if (!fine) problems++;
  console.log(`${fine ? 'ok     ' : 'PROBLEM'} ${what}${more ? ` (${more})` : ''}`);
};
const shot = (name) => page.screenshot({ path: resolve('.captures', `${prefix}-${name}.png`) });

await page.addInitScript(() => {
  const pad = (index) => ({ index, id: `Made up ${index}`, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  window.pads = [pad(0), pad(1)];
  window.shownPads = [window.pads[0]];
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.shownPads });
  // The browser takes a button of a real gamepad for a click. A made up one has to pretend it.
  const active = { hasBeenActive: false, isActive: false };
  Object.defineProperty(navigator, 'userActivation', { configurable: true, value: active });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = (n) => new Promise((r) => {
    const step = () => (n-- > 0 ? requestAnimationFrame(step) : r());
    step();
  });
  window.press = async (index, which = 0) => {
    active.hasBeenActive = true;
    Object.assign(window.pads[which].buttons[index], { pressed: true, value: 1 });
    await frames(3);
    Object.assign(window.pads[which].buttons[index], { pressed: false, value: 0 });
    await frames(2);
    await wait(60);
  };
  window.push = async (x, y, ms) => {
    window.pads[0].axes = [x, y, 0, 0];
    await wait(ms);
    window.pads[0].axes = [0, 0, 0, 0];
    await frames(2);
  };
});
const A = 0;
const B = 1;
const MENU = 9;
const UP = 12;
const DOWN = 13;
const LEFT = 14;
const RIGHT = 15;
const press = (index, which) => page.evaluate(([i, w]) => window.press(i, w), [index, which]);
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
const flying = () => page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 60000 }).then(() => true, () => false);
/** What has the focus, and whether a player sees that. */
const focus = () =>
  page.evaluate(() => {
    const now = document.activeElement;
    if (!now || now === document.body) return { name: 'nothing', seen: false, type: '' };
    const style = getComputedStyle(now);
    return { name: (now.getAttribute('aria-label') || now.textContent || now.placeholder || now.type || '').trim().slice(0, 40), seen: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0, type: now.type ?? '' };
  });
/** Everything on the open screen that the four directions do not lead to. */
const lost = () =>
  page.evaluate(async () => {
    const all = () => [...window.game.screen.querySelectorAll('button:not([disabled]), input, select')].filter((e) => e.offsetParent !== null);
    if (!all().includes(document.activeElement)) await window.press(13);
    const found = new Set([document.activeElement]);
    const open = [document.activeElement];
    while (open.length > 0) {
      const from = open.pop();
      for (const direction of from.type === 'range' ? [12, 13] : [12, 13, 14, 15]) {
        from.focus();
        await window.press(direction);
        const to = document.activeElement;
        if (!found.has(to)) {
          found.add(to);
          open.push(to);
        }
      }
    }
    return all().filter((e) => !found.has(e)).map((e) => (e.getAttribute('aria-label') || e.textContent || e.type).trim().slice(0, 30));
  });

await page.goto(base, { timeout: 180000 });
await ready();
await page.waitForTimeout(800);

// The first start.
await press(DOWN);
expect('the name field lets go of the focus', (await focus()).type !== 'text', (await focus()).name);
for (let i = 0; i < 2; i++) await press(RIGHT);
await press(A);
expect('a chosen fur keeps the focus', (await focus()).name !== 'nothing', (await focus()).name);
for (let i = 0; i < 3; i++) await press(DOWN);
await press(A);
const story = await page.waitForFunction(() => window.game.storyNext !== null, null, { timeout: 5000 }).then(() => true, () => false);
expect('a new player can start without a keyboard', story);
expect('there is sound', await page.evaluate(() => window.game.sound.context?.state === 'running'));
if (!story) {
  await page.fill('input[type=text]', 'Blesk');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.storyNext !== null, null, { timeout: 5000 });
}
for (let i = 0; i < 12 && (await page.evaluate(() => window.game.storyNext !== null)); i++) {
  await page.waitForTimeout(500);
  await press(A);
}
expect('A turns the pages of the story and the first flight begins', await flying());

// Steering.
const at = () => page.evaluate(() => ({ x: window.game.run.flight.x, y: window.game.run.flight.y }));
const hold = (index, ms, which = 0) =>
  page.evaluate(async ([i, time, w]) => {
    window.pads[w].buttons[i] = { pressed: true, value: 1 };
    await new Promise((r) => setTimeout(r, time));
    window.pads[w].buttons[i] = { pressed: false, value: 0 };
  }, [index, ms, which]);
let before = await at();
await page.evaluate(() => window.push(-1, 0, 500));
expect('the left stick steers', (await at()).x < before.x - 1.5);
before = await at();
await hold(RIGHT, 600);
expect('the cross steers', (await at()).x > before.x + 1.5, `from ${before.x.toFixed(1)} to ${(await at()).x.toFixed(1)}`);
await page.evaluate(() => (window.shownPads = window.pads));
before = await at();
await hold(LEFT, 600, 1);
expect('a second gamepad works, too', (await at()).x < before.x - 1.5);
await page.evaluate(() => (window.shownPads = [window.pads[0]]));

// The pause during a task: one press does one thing.
await page.evaluate(() => {
  const { game, Bot } = window;
  const { run } = game;
  const bot = new Bot(run.flight, { think: 0.1 });
  run.flight.source.lessonDue = () => undefined;
  while (!run.flight.challenge) {
    run.flight.step(bot.next(1 / 60));
    for (const e of run.flight.events.splice(0)) game.event(run, e);
  }
});
await page.waitForFunction(() => window.game.run.flight.challenge?.phase === 'think', null, { timeout: 15000 });
await page.waitForTimeout(700);
const task = () =>
  page.evaluate(() => {
    const c = window.game.run.flight.challenge;
    return { paused: window.game.paused, phase: c?.phase ?? 'over', wrong: c?.wrong ?? 0, hints: c?.hints ?? 0 };
  });
await press(MENU);
expect('the menu button pauses', (await task()).paused);
expect('the chosen button is marked', (await focus()).seen, (await focus()).name);
await shot('pause');
await press(A);
await page.waitForTimeout(250);
let now = await task();
expect('A on "go on" goes on and does not strike at once', !now.paused && now.phase === 'think' && now.wrong === 0, JSON.stringify(now));
if (now.phase !== 'think') await page.waitForFunction(() => !window.game.run.flight.challenge || window.game.run.flight.challenge.phase === 'think', null, { timeout: 15000 });
const hints = (await task()).hints;
await press(MENU);
await press(B);
await page.waitForTimeout(250);
now = await task();
expect('B leaves the pause and does not ask for a hint', !now.paused && now.hints === hints, JSON.stringify(now));

// Settings during a flight.
await press(MENU);
await press(DOWN);
await press(DOWN);
await press(A);
expect('the settings open', await page.evaluate(() => !!document.querySelector('.fields input[type=range]')));
const unreachable = await lost();
expect('everything in the settings can be reached', unreachable.length === 0, unreachable.join(', '));
const slid = await page.evaluate(async () => {
  const slider = document.querySelector('.fields input[type=range]');
  slider.focus();
  const from = Number(slider.value);
  await window.press(14);
  await window.press(14);
  return { from, to: Number(slider.value), saved: window.game.saves.pilot.settings.music };
});
expect('left and right move a slider', slid.to < slid.from - 0.1 && Math.abs(slid.saved - slid.to) < 0.001, JSON.stringify(slid));
await shot('settings');
await press(B);
expect('B leads back to the pause', await page.evaluate(() => window.game.paused && !document.querySelector('.fields')));
await page.evaluate(() => window.game.goHome());
await page.waitForTimeout(400);

// The mouse was used, then somebody takes the gamepad.
await page.locator('.home .row .btn').nth(1).click();
await page.locator('[data-back]').click();
await page.waitForTimeout(300);
await press(DOWN);
expect('after a mouse click the choice is marked again', (await focus()).seen, (await focus()).name);
await shot('title');

// Every menu.
await page.evaluate(() => {
  const p = window.game.saves.pilot;
  p.dust = 3000;
  p.levels = { cave: { plays: 1, best: 1, medal: 3, gems: 1 }, pond: { plays: 1, best: 1, medal: 2, gems: 0 } };
  window.game.saves.save();
  window.game.openTitle();
});
for (const [name, open] of [['the title', 'openTitle'], ['the levels', 'openLevels'], ['the wardrobe', 'openWardrobe'], ['the players', 'openPilots'], ['the page for parents', 'openParents']]) {
  await page.evaluate((f) => window.game[f](), open);
  await page.waitForTimeout(500);
  const missing = await lost();
  expect(`everything on ${name} can be reached`, missing.length === 0, missing.slice(0, 5).join(', '));
  if (open === 'openTitle') continue;
  await press(B);
  expect(`B leads back from ${name}`, await page.evaluate(() => !!document.querySelector('.screen.home')));
}

// Twice A where a player can be deleted.
await page.evaluate(async () => {
  window.game.openParents();
  [...document.querySelectorAll('.sheet button')].at(-1).focus();
  await window.press(0);
  await window.press(0);
});
expect('pressing A twice does not delete a player', await page.evaluate(() => window.game.saves.data.pilots.length === 1));

// Shopping.
await page.evaluate(() => window.game.openWardrobe());
await page.waitForTimeout(500);
const bought = await page.evaluate(async () => {
  const { game } = window;
  const tab = [...document.querySelectorAll('.tabs button')].at(-1);
  tab.focus();
  await window.press(0);
  const kept = document.activeElement?.closest('.tabs') !== null;
  const item = [...document.querySelectorAll('.item:not(.locked)')].find((i) => i.querySelector('.cost'));
  item.focus();
  await window.press(0);
  const stays = document.activeElement?.classList.contains('item');
  for (let i = 0; i < 6 && !document.activeElement?.closest('.act'); i++) await window.press(13);
  const before = game.saves.pilot.dust;
  await window.press(0);
  return { kept, stays, paid: before - game.saves.pilot.dust, after: document.activeElement?.className };
});
expect('a chosen tab keeps the focus', bought.kept);
expect('a chosen item keeps the focus', bought.stays);
expect('something can be bought', bought.paid > 0, `${bought.paid} dust`);
expect('and the focus stays in the shop', /item/.test(bought.after ?? ''), bought.after);
await shot('wardrobe');
console.log('problems:', problems);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
