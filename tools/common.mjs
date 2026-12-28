import { chromium } from 'playwright-core';

/** What the tools that drive the game have in common. */

const WORLD = ['cave', 'grove', 'rapids', 'mine', 'pond', 'reeds', 'mill', 'deep', 'town', 'market', 'clock', 'castle', 'isles', 'thunder', 'fleet', 'storm'];
const LIBRARY = ['books', 'ink', 'paper', 'blot'];

/** All flights: those of world 1, then those of the Night Library. */
export const LEVELS = [...WORLD, ...LIBRARY];

/** The same flights in the order in which the big button leads through them: maths and Czech take turns. */
export const JOURNEY = WORLD.flatMap((id, i) => (i < LIBRARY.length ? [id, LIBRARY[i]] : [id]));

/** `--name value` from the command line. */
export function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

/** `--levels cave,pond`; `all` = all of them. */
export function levelsOf(fallback, all = LEVELS) {
  const wanted = option('levels', fallback);
  return wanted === 'all' ? [...all] : wanted.split(',');
}

/**
 * On a busy computer Edge can need minutes to end itself, long after a tool has said what it found. This
 * gives it five seconds; then the tool ends, with the exit code that it has set by then.
 */
export function impatient(browser) {
  const close = browser.close.bind(browser);
  browser.close = async () => {
    await Promise.race([close(), new Promise((done) => setTimeout(done, 5000))]);
    setTimeout(() => process.exit(), 500);
  };
  return browser;
}

/** The browser as the tools need it: with the real graphics card, without a window and without sound. */
export const openBrowser = async (...more) => impatient(await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...more] }));

/** Where the game is: the preview server of the first tool, unless `--base` says something else. */
export const address = () => option('base', 'http://127.0.0.1:4342/?debug');

export const ready = (page) => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });

/** Waits until a flight has begun, if given a certain one. */
export const flying = (page, id = null, timeout = 180000) => page.waitForFunction((which) => window.game.run && !window.game.busy && !window.game.run.booked && (which === null || window.game.run.id === which), id, { timeout });

/** Opens the game for the first time and names the bat. The story begins after that. */
export async function enter(page, base) {
  await page.goto(base, { timeout: 180000 });
  await ready(page);
  await page.fill('input[type=text]', 'Blesk');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
}

/** Saves changes of the settings, and that the story has been seen. It counts after the next load. */
export const save = (page, settings = {}) =>
  page.evaluate((more) => {
    const p = window.game.saves.pilot;
    Object.assign(p.settings, more);
    if (!p.seen.includes('intro')) p.seen.push('intro');
    window.game.saves.save();
  }, settings);

/** A pilot who may fly everywhere: every flight has been finished once. It counts after the next load. */
export const openAll = (page, settings = {}) =>
  page.evaluate(
    ({ levels, more }) => {
      const { game } = window;
      const p = game.saves.pilot;
      Object.assign(p.settings, more);
      if (!p.seen.includes('intro')) p.seen.push('intro');
      for (const id of levels) p.levels[id] ??= { plays: 1, best: 1, medal: 1, gems: 0, badges: [], secret: false, modes: [], air: 0 };
      // What this pilot has earned is booked now, so that no good news stands in the way later.
      game.adopt();
      game.saves.save();
    },
    { levels: LEVELS, more: settings },
  );

/** Opens the game with a pilot who may fly everywhere and stands at the title. */
export async function begin(page, settings = {}) {
  await enter(page, address());
  await openAll(page, settings);
  await page.reload({ timeout: 180000 });
  await ready(page);
}

/** Starts a flight and waits until it has begun. */
export async function launch(page, id, options = {}) {
  await page.evaluate(([level, more]) => void window.game.launch(level, more), [id, options]);
  await flying(page, id, 300000);
}
/**
 * Lets the test bot fly without drawing, with everything that belongs to it: until the end, or until
 * `tasks` more tasks have been solved. Returns how the flight stands.
 */
export const flyOn = (page, { tasks = Infinity, explore = true, think = 0.3 } = {}) =>
  page.evaluate(
    async ({ more, look, pause }) => {
      const { game, Bot } = window;
      const { run } = game;
      const { flight } = run;
      if (flight.source.lessonDue) flight.source.lessonDue = () => undefined;
      const bot = new Bot(flight, { think: pause, explore: look });
      const goal = flight.answers + (more ?? Infinity);
      const kinds = {};
      for (let i = 0; i < 60 * 1500 && !flight.finished && (flight.answers < goal || flight.challenge); i++) {
        flight.step(bot.next(1 / 60));
        for (const e of flight.events.splice(0)) {
          game.event(run, e);
          const kind = e.type === 'challenge' || e.type === 'foe' || e.type === 'race' || e.type === 'chase' || e.type === 'door' ? `${e.type} ${e.phase}` : e.type;
          kinds[kind] = (kinds[kind] ?? 0) + 1;
        }
        if (i % 1200 === 0) await new Promise((r) => setTimeout(r));
      }
      // Nobody goes on about what has just been flown past; everything else would wait for it.
      game.speaker.stop();
      return { s: Math.round(flight.s), finished: flight.finished, answers: flight.answers, kinds };
    },
    { more: tasks === Infinity ? null : tasks, look: explore, pause: think },
  );

/** Good news may come before the title: presses through it. */
export async function pastNews(page) {
  for (let i = 0; i < 40 && (await page.locator('.results [data-more]').count()); i++) {
    await page.evaluate(() => document.querySelector('.results [data-more]')?.click());
    await page.waitForTimeout(120);
  }
}

/** Presses through everything that the results have to tell. Returns the kinds of the cards that came up. */
export async function hearResults(page) {
  await page.waitForSelector('.results', { timeout: 60000 });
  const cards = [];
  for (let i = 0; i < 40 && (await page.locator('.results [data-more]').count()); i++) {
    const kind = await page.evaluate(() => document.querySelector('.card-of')?.className.replace(/panel|card-of/g, '').trim() ?? null);
    if (kind) cards.push(kind);
    await page.evaluate(() => document.querySelector('.results [data-more]')?.click());
    await page.waitForTimeout(120);
  }
  return cards;
}
