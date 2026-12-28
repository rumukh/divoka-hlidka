/**
 * The whole journey in a few minutes: a new pilot, the story, all twenty flights one after another through
 * the buttons of the game, with everything that is told between them. The test bot flies without drawing;
 * all the rest is real. On the way a flight is broken off and goes on after a reload, the other ways to
 * fly and the night patrol are tried, and an old save from the time of four flights is opened.
 *   node tools/journey.mjs [prefix] [--levels all] [--shots 1] [--quality low]
 * Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { flying, flyOn, hearResults, JOURNEY, levelsOf, LEVELS, openBrowser, option, ready } from './common.mjs';

const prefix = process.argv[2]?.startsWith('--') || !process.argv[2] ? 'journey' : process.argv[2];
const base = option('base', 'http://127.0.0.1:4342/?debug');
const levels = levelsOf('all', JOURNEY);
const shots = option('shots', '0') !== '0';
mkdirSync('.captures', { recursive: true });
const browser = await openBrowser('--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info');
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
let problems = 0;
const problem = (text) => {
  problems++;
  console.log('PROBLEM', text);
};
const expect = (what, fine, more = '') => {
  if (fine) console.log(`ok      ${what}`);
  else problem(`${what}${more ? ` (${more})` : ''}`);
};
page.on('pageerror', (e) => problem(String(e.stack ?? e).slice(0, 900)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problem(`console: ${m.text().slice(0, 400)}`));
let picture = 0;
const shot = async (name) => {
  if (shots) await page.screenshot({ path: resolve('.captures', `${prefix}-${String(++picture).padStart(2, '0')}-${name}.png`) });
};
const wait = (ms) => page.waitForTimeout(ms);
const title = () => page.evaluate(() => {
  const main = document.querySelector('.home .big');
  return { main: main?.innerText.replace(/\s+/g, ' ').trim() ?? null, corners: [...document.querySelectorAll('.home [data-corner]')].map((b) => `${b.getAttribute('data-corner')}${b.classList.contains('dot') ? '*' : ''}`).join(' ') };
});
/** Turns the pages of a story and says which pictures it had. */
const story = async () => {
  await page.waitForSelector('.screen.story', { timeout: 60000 });
  const pages = [];
  for (let i = 0; i < 9 && (await page.locator('.screen.story').count()); i++) {
    await wait(450);
    pages.push(await page.evaluate(() => `${document.querySelector('.story .page:last-of-type')?.style.backgroundImage.match(/img\/([\w-]+)/)?.[1] ?? '?'}: ${document.querySelector('.story .words')?.textContent.trim().slice(0, 60)}`));
    await shot(`story-${i + 1}`);
    await page.keyboard.press('Space');
    await wait(150);
  }
  return pages;
};
const home = async () => {
  await page.evaluate(() => window.game.goHome());
  await wait(500);
  for (let i = 0; i < 20 && (await page.locator('.results [data-more]').count()); i++) {
    await page.evaluate(() => document.querySelector('.results [data-more]')?.click());
    await wait(100);
  }
};
const pilot = () => page.evaluate(() => {
  const p = window.game.saves.pilot;
  return { dust: p.dust, crew: p.crew, album: p.album, feats: p.feats.length, pause: p.pause && { level: p.pause.level, mode: p.pause.mode, s: Math.round(p.pause.at.s) }, tally: p.tally, medals: Object.values(p.levels).map((l) => l.medal).join(''), modes: Object.entries(p.levels).filter(([, l]) => l.modes?.length).map(([id, l]) => `${id}: ${l.modes.join(' ')}`), patrol: p.patrol, bytes: JSON.stringify(p).length };
});

await page.goto(base, { timeout: 180000 });
await ready(page);
await page.fill('input[type=text]', 'Blesk');
await page.keyboard.press('Enter');
await wait(300);
await page.evaluate((quality) => {
  window.game.saves.pilot.settings.quality = quality;
}, option('quality', 'low'));
const intro = await story();
expect('the story of a new pilot has four pages', intro.length === 4, intro.join(' | '));
await flying(page, 'cave');

const began = Date.now();
for (const [n, id] of levels.entries()) {
  if (id === 'books') {
    const pages = await story();
    expect('the library begins with a story of four pages', pages.length === 4, pages.join(' | '));
  }
  await flying(page, id);
  await wait(300);
  if (n === 1) {
    // Broken off after two tasks, in the middle of the next part.
    await flyOn(page, { tasks: 2 });
    await wait(900);
    await page.keyboard.press('Escape');
    await wait(500);
    await shot('pause');
    const kept = await pilot();
    expect('a flight that is left can go on later', kept.pause?.level === id, JSON.stringify(kept.pause));
    expect('the pause says so', await page.locator('.kept').count() === 1);
    await page.reload({ timeout: 180000 });
    await ready(page);
    await wait(700);
    for (let i = 0; i < 20 && (await page.locator('.results [data-more]').count()); i++) await page.evaluate(() => document.querySelector('.results [data-more]')?.click());
    const now = await title();
    await shot('title-pause');
    expect('after a reload the big button goes on with it', /Letíme dál/.test(now.main ?? ''), now.main);
    await page.locator('.home .big').click();
    await flying(page, id);
    const at = await page.evaluate(() => ({ s: Math.round(window.game.run.flight.s), answers: window.game.run.flight.answers }));
    expect('it goes on from the same place with the same tasks solved', Math.abs(at.s - kept.pause.s) < 40 && at.answers === 2, JSON.stringify({ at, kept: kept.pause }));
  }
  const flight = await flyOn(page);
  if (!flight.finished) problem(`${id}: the bot did not reach the end (s = ${flight.s})`);
  if (id === 'storm' && levels.length === LEVELS.length) {
    const pages = await story();
    expect('the great ending has four pages', pages.length === 4, pages.join(' | '));
  }
  const cards = await hearResults(page);
  await wait(200);
  await shot(`${id}-results`);
  const end = await page.evaluate(() => {
    const { result } = { result: window.game.run.flight.result() };
    return { buttons: [...document.querySelectorAll('.results .go button')].map((b) => b.textContent.trim()), focus: document.activeElement?.textContent.trim(), medal: result.medal, share: (result.points / result.par).toFixed(2), tasks: `${result.firstTry}/${result.answers}`, badges: document.querySelectorAll('.won:not(.missed)').length, air: Math.round(result.air ?? 0) };
  });
  const extras = Object.entries(flight.kinds).filter(([k]) => /foe|race|chase|door|gold|formation|parry|jet|shield/.test(k)).map(([k, v]) => `${k} ${v}`).join(', ');
  console.log(`${id}: medal ${end.medal}, ${end.share} of par, ${end.tasks} tasks, ${end.badges} badges, ${end.air} s | cards: ${cards.join(', ') || 'none'} | ${extras}`);
  if (end.buttons.length !== 3) problem(`${id}: ${end.buttons.length} buttons at the end of the results: ${end.buttons.join(', ')}`);
  if (end.focus !== end.buttons.at(-1)) problem(`${id}: the last button is not chosen (${end.focus})`);
  const last = levels.at(-1) === id;
  await page.keyboard.press('Enter');
  await wait(300);
  if (['mine', 'deep', 'castle'].includes(id)) {
    const pages = await story();
    expect(`the chapter that ends with ${id} is told on two pages`, pages.length === 2, pages.join(' | '));
  }
  if (id === 'blot') {
    const pages = await story();
    expect('the library ends with a story of three pages', pages.length === 3, pages.join(' | '));
  }
  if (last && id === 'storm') {
    await page.waitForSelector('.screen.map, .trek', { timeout: 60000 });
    expect('after the last flight the button leads to the map', true);
  }
}
if (levels.at(-1) !== 'storm') await page.waitForFunction(() => !window.game.busy, null, { timeout: 60000 });
await home();
await page.evaluate(() => window.game.openTitle());
await wait(800);
await shot('title');
const middle = await title();
console.log(`title: ${JSON.stringify(middle)}`);
console.log(`pilot after ${Math.round((Date.now() - began) / 1000)} s: ${JSON.stringify(await pilot())}`);
const memory = () => page.evaluate(() => ({ geometries: window.game.stage.renderer.info.memory.geometries, textures: window.game.stage.renderer.info.memory.textures, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) }));
console.log(`memory on the title: ${JSON.stringify(await memory())}`);

// The other ways to fly.
for (const mode of ['wild', 'dark', 'mirror']) {
  await page.evaluate(() => window.game.openBriefing('cave'));
  await wait(400);
  await page.locator(`.way-to[data-mode="${mode}"]`).click();
  await wait(200);
  await shot(`mode-${mode}`);
  await page.locator('.start .big').click();
  await flying(page, 'cave');
  const setup = await page.evaluate(() => ({ mode: window.game.run.mode, pace: window.game.run.flight.pace ?? window.game.run.pace, dark: window.game.run.dark, sign: document.querySelector('.hud .sign')?.textContent.trim() ?? null }));
  await flyOn(page);
  await hearResults(page);
  const told = await page.evaluate(() => [...document.querySelectorAll('.results .chip')].map((c) => c.textContent.trim()).join(' | '));
  expect(`cave can be flown ${mode}, and it is counted`, setup.mode === mode && (await page.evaluate((m) => window.game.saves.pilot.levels.cave.modes.includes(m), mode)), JSON.stringify({ setup, told }));
  await home();
}

// The night patrol, twice in one night, as soon as there is one.
for (const round of / patrol/.test(middle.corners) ? [1, 2] : []) {
  await page.evaluate(() => window.game.openPatrol(() => window.game.openTitle()));
  await wait(500);
  await shot(`patrol-${round}`);
  await page.locator('.start .big').click();
  await flying(page, 'patrol');
  const flight = await flyOn(page);
  const cards = await hearResults(page);
  await wait(200);
  await shot(`patrol-${round}-results`);
  const { patrol } = await pilot();
  const told = await page.evaluate(() => ({ medal: !!document.querySelector('.results .medal:not(.lamp)'), chips: [...document.querySelectorAll('.results .chip')].map((c) => c.textContent.trim()).join(' | ') }));
  expect(`patrol ${round}: finished, without a medal, night ${patrol.row} in a row`, flight.finished && !told.medal && patrol.row === 1, JSON.stringify({ patrol, told, cards }));
  await home();
}

// An old save: four flights of the first version, as it lay in the browser then.
const learnt = await page.evaluate(() => window.game.saves.pilot.learn);
await context.close();
const past = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await past.addInitScript((learn) => {
  if (localStorage.length > 0) return;
  const level = (plays, best, medal, gems) => ({ plays, best, medal, gems });
  const pilot = {
    id: 'old', name: 'Ušanka', created: 20000, look: { fur: 'midnight', wings: 'stars', hat: null, neck: 'scarf', trail: 'hearts' }, owned: ['fur:chestnut', 'fur:midnight', 'fur:lilac', 'wings:dusk', 'wings:stars', 'neck:scarf', 'trail:dust', 'trail:hearts'], dust: 777, learn,
    levels: { cave: level(3, 7000, 3, 3), pond: level(2, 6000, 2, 2), town: level(1, 5000, 1, 1), storm: level(1, 9000, 4, 0) },
    settings: { lang: 'cs', music: 0.5, sfx: 0.8, voice: 1, quality: 'low', gentle: false, autoRead: false, onlineVoice: true, disabled: [], maxTier: 3, rest: 25 }, seen: ['intro'], days: [],
  };
  localStorage.setItem('divoka-hlidka/v1', JSON.stringify({ version: 1, current: 'old', pilots: [pilot] }));
}, learnt);
const late = await past.newPage();
late.on('pageerror', (e) => problem(String(e.stack ?? e).slice(0, 900)));
await late.goto(base, { timeout: 180000 });
await ready(late);
await late.waitForTimeout(800);
if (shots) await late.screenshot({ path: resolve('.captures', `${prefix}-old-news.png`) });
const news = (await late.locator('.results').count()) ? await hearResults(late) : [];
await late.waitForTimeout(900);
if (shots) await late.screenshot({ path: resolve('.captures', `${prefix}-old-title.png`) });
const kept = await late.evaluate(() => {
  const p = window.game.saves.pilot;
  return { main: document.querySelector('.home .big')?.innerText.replace(/\s+/g, ' ').trim() ?? null, corners: [...document.querySelectorAll('.home [data-corner]')].map((b) => b.getAttribute('data-corner')).join(' '), dust: p.dust, look: p.look, crew: p.crew, levels: Object.keys(p.levels).join(' ') };
});
expect('an old save goes on with everything it had', kept.dust >= 777 && kept.look.neck === 'scarf' && /Regálový kaňon/.test(kept.main ?? ''), JSON.stringify(kept));
console.log(`old save: ${JSON.stringify(kept)} | news: ${news.join(', ')}`);
console.log(`problems: ${problems}`);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
