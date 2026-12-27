/**
 * What if something goes wrong around the game? A connection that drops for a moment or for good,
 * missing sounds, a graphics card that forgets everything (a laptop waking up), a blocked storage,
 * the game open twice.
 *   node tools/trouble.mjs [prefix] [--base http://127.0.0.1:4342/?debug]
 * Needs the same preview server as tools/tour.mjs. Saves pictures of what the player sees.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium } from 'playwright-core';

import { impatient, openAll, pastNews } from './common.mjs';

const args = process.argv.slice(2);
const prefix = args[0]?.startsWith('--') || !args[0] ? 'trouble' : args[0];
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://127.0.0.1:4342/?debug';
mkdirSync('.captures', { recursive: true });
// Unlike in a real browser, pages are normally not kept for the back button here.
const browser = impatient(await chromium.launch({ channel: 'msedge', headless: true, ignoreDefaultArgs: ['--disable-back-forward-cache'], args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }));
let problems = 0;
const expect = (what, fine, more = '') => {
  if (!fine) problems++;
  console.log(`${fine ? 'ok     ' : 'PROBLEM'} ${what}${more ? ` (${more})` : ''}`);
};
const ready = (page) => page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
/** A page of its own for each trouble, with a pilot who may fly everywhere. */
const visit = async (before) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.crashes = [];
  page.on('pageerror', (e) => page.crashes.push(String(e.stack ?? e).slice(0, 500)));
  await before?.(page);
  await page.goto(base, { timeout: 120000 });
  return page;
};
const enter = async (page) => {
  await ready(page);
  await page.fill('input[type=text]', 'Blesk');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await openAll(page);
  await page.reload();
  await ready(page);
};
const shot = (page, name) => page.screenshot({ path: resolve('.captures', `${prefix}-${name}.png`) });
const flying = (page, ms = 30000) => page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: ms }).then(() => true, () => false);

{
  // Every file fails once.
  const failed = new Set();
  const page = await visit((p) =>
    p.route(/\.(glb|webp|mp3|wav)$|scenes|cave-|pond-/, (route) => {
      const url = route.request().url();
      if (failed.has(url)) return route.continue();
      failed.add(url);
      return route.abort('connectionreset');
    }),
  );
  const started = await ready(page).then(() => true, () => false);
  expect('the game starts although every file fails once', started, `${failed.size} files failed`);
  await page.context().close();
}
{
  const page = await visit((p) => p.route('**/hero.glb', (route) => route.abort('connectionreset')));
  const button = page.locator('.failed .btn');
  const shown = await button.waitFor({ timeout: 30000 }).then(() => true, () => false);
  await shot(page, 'start');
  expect('a start that fails for good offers to try again', shown);
  await page.unroute('**/hero.glb');
  if (shown) await page.keyboard.press('Enter');
  expect('and one key press starts the game after that', await ready(page).then(() => true, () => false));
  await page.context().close();
}
{
  const page = await visit();
  await enter(page);
  await page.route('**/pond.glb', (route) => route.abort('connectionreset'));
  await page.evaluate(() => window.game.launch('pond'));
  const button = page.locator('.failed .btn');
  const shown = await button.waitFor({ timeout: 30000 }).then(() => true, () => false);
  await page.waitForTimeout(700);
  await shot(page, 'level');
  expect('a level that cannot be loaded offers to try again', shown);
  await page.unroute('**/pond.glb');
  if (shown) await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await ready(page);
  const pilots = await page.evaluate(() => window.game.saves.pilot?.levels.pond.plays);
  expect('nothing is lost by that', pilots === 1);
  await page.evaluate(() => window.game.launch('pond'));
  expect('and the level can be flown then', await flying(page));
  await page.context().close();
}
{
  const page = await visit((p) => p.route('**/audio/**', (route) => route.abort('connectionreset')));
  await enter(page);
  await page.evaluate(() => window.game.launch('cave'));
  const fine = await flying(page);
  await page.waitForTimeout(6000);
  const at = await page.evaluate(() => window.game.run?.flight.s ?? 0);
  expect('the game can be played without any sound file', fine && at > 60 && page.crashes.length === 0, page.crashes[0]);
  await page.context().close();
}
{
  const page = await visit();
  await enter(page);
  await page.evaluate(() => window.game.launch('pond'));
  await flying(page);
  await page.waitForTimeout(5000);
  const pause = (on) => page.evaluate((value) => void (window.game.paused = value), on);
  // The brightness of the picture in a grid, before and after.
  const look = () =>
    page.evaluate(() => {
      const { game } = window;
      game.run.show.render();
      const small = document.createElement('canvas');
      small.width = 32;
      small.height = 18;
      const c = small.getContext('2d');
      c.drawImage(document.getElementById('view'), 0, 0, 32, 18);
      return [...c.getImageData(0, 0, 32, 18).data].filter((_, i) => i % 4 < 3);
    });
  await pause(true);
  await page.waitForTimeout(300);
  const before = await look();
  await shot(page, 'context-before');
  await page.evaluate(() => {
    const gl = window.game.stage.renderer.getContext();
    window.lost = gl.getExtension('WEBGL_lose_context');
    window.lost.loseContext();
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.lost.restoreContext());
  await page.waitForTimeout(4000);
  const after = await look();
  await shot(page, 'context-after');
  const off = before.reduce((sum, v, i) => sum + Math.abs(v - after[i]), 0) / before.length;
  expect('the picture comes back after the graphics card has forgotten it', off < 12 && page.crashes.length === 0, `differs by ${off.toFixed(1)} of 255${page.crashes[0] ? `, ${page.crashes[0]}` : ''}`);
  await pause(false);
  const from = await page.evaluate(() => window.game.run.flight.s);
  await page.waitForTimeout(2000);
  expect('and the flight goes on', (await page.evaluate(() => window.game.run.flight.s)) > from + 10);
  await page.context().close();
}
{
  const page = await visit((p) =>
    p.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
    }),
  );
  const started = await ready(page).then(() => true, () => false);
  expect('the game starts when the browser forbids saving', started, page.crashes[0]);
  await page.context().close();
}
{
  // The game is open twice, and both tabs save.
  const page = await visit();
  await enter(page);
  const other = await page.context().newPage();
  await other.goto(base, { timeout: 120000 });
  await ready(other);
  await page.evaluate(() => window.game.launch('cave'));
  await flying(page);
  const dust = await other.evaluate(() => window.game.saves.pilot.dust);
  const hide = (value) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      dispatchEvent(new Event('visibilitychange'));
    }, value);
  await hide(true);
  await other.evaluate(() => {
    const { game } = window;
    game.saves.pilot.dust += 500;
    Object.assign(game.saves.pilot.levels.pond, { plays: 3, best: 4000, medal: 3, gems: 2 });
    game.saves.save();
  });
  await page.waitForTimeout(600);
  expect('a hidden tab stays as it is while another one is played', await page.evaluate(() => window.game.run !== null));
  await hide(false);
  await page.waitForSelector('.screen.home, .screen.results', { timeout: 15000 }).catch(() => undefined);
  await pastNews(page);
  const home = await page.waitForSelector('.screen.home', { timeout: 15000 }).then(() => true, () => false);
  const shown = async (p) => Number((await p.locator('.purse').first().innerText()).replace(/\D/g, ''));
  const purse = home ? await shown(page) : 0;
  expect('seen again, it shows what was earned in the other one', purse >= dust + 500, `${dust}, then ${purse}`);
  await page.evaluate(() => {
    const { game } = window;
    game.saves.pilot.settings.gentle = true;
    game.saves.save();
  });
  await other.waitForTimeout(600);
  const kept = await other.evaluate((least) => {
    const p = window.game.saves.pilot;
    return p.dust >= least && p.levels.pond.medal === 3 && p.settings.gentle && localStorage.getItem('divoka-hlidka/v1').includes('4000');
  }, dust + 500);
  expect('and neither tab wipes out what the other one has saved', kept);
  await page.goto(new URL('img/keyart.webp', base).href);
  const more = await other.evaluate(() => {
    window.game.saves.pilot.dust += 40;
    window.game.saves.save();
    return window.game.saves.pilot.dust;
  });
  await page.goBack();
  const back = await page.waitForFunction((n) => Number(document.querySelector('.purse')?.textContent.replace(/\D/g, '')) === n, more, { timeout: 60000 }).then(() => true, () => false);
  expect('the back button brings the newest state, too', back);
  await other.evaluate(() => window.game.saves.remove(window.game.saves.pilot.id));
  expect('when all players are removed in one tab, the other one welcomes a newcomer', await page.waitForSelector('input[type=text]', { timeout: 15000 }).then(() => true, () => false));
  expect('without any error', page.crashes.length === 0, page.crashes[0]);
  await page.context().close();
}
// A browser with and without a voice that can read Czech. Voices appear only after the first question.
for (const speaks of [true, false]) {
  const page = await visit((p) =>
    p.addInitScript((czech) => {
      let asked = 0;
      window.spoken = [];
      const voices = [{ name: 'Voice of England', lang: 'en-GB', localService: true }, ...(czech ? [{ name: 'Microsoft Vlasta Online (Natural)', lang: 'cs-CZ', localService: false }] : [])];
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => (asked++ ? voices : []), speak: (u) => window.spoken.push(`${u.voice.name}: ${u.text}`), cancel: () => undefined } });
    }, speaks),
  );
  await enter(page);
  await page.evaluate(() => window.game.launch('cave'));
  await flying(page);
  await page.evaluate(async () => {
    const { game, Bot } = window;
    const { run } = game;
    run.flight.source.lessonDue = () => undefined;
    const bot = new Bot(run.flight, { think: 0.1 });
    while (!run.flight.challenge) {
      run.flight.step(bot.next(1 / 60));
      for (const e of run.flight.events.splice(0)) game.event(run, e);
    }
  });
  await page.waitForTimeout(1500);
  const buttons = await page.locator('.task .helpers button').count();
  if (speaks) {
    await page.locator('.task .helpers button').first().click();
    const spoken = await page.evaluate(() => window.spoken.at(-1) ?? '');
    expect('a click reads the task aloud with the Czech voice', buttons === 2 && /^Microsoft Vlasta.*: .{8,}/.test(spoken), spoken);
  } else expect('without a Czech voice there is no dead button', buttons === 1);
  await page.evaluate(() => window.game.goHome());
  await page.waitForSelector('.screen.home');
  await page.locator('.home .foot .round').click();
  await page.waitForTimeout(500);
  const text = await page.locator('.dialog').innerText();
  expect(speaks ? 'the settings offer to read aloud' : 'the settings explain why nothing is read aloud', speaks ? /nahlas samo/.test(text) : /Edge to umí/.test(text));
  await shot(page, `voice-${speaks}`);
  await page.context().close();
}
console.log(`problems: ${problems}`);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
