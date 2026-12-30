/**
 * Opens every screen around the flights as a newcomer, in the middle of the world, after everything and
 * with an old save, in several window sizes and both languages. Takes a picture of each and measures
 * whether something leaves the screen, is cut off, or lies on something else.
 *   node tools/menus.mjs [prefix] [--sizes 1280x720,844x390] [--lang cs,en] [--states middle,all]
 *                        [--screens title,map,briefing] [--shots 0]
 * Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { enter, LEVELS, openBrowser, option, ready, save } from './common.mjs';

const prefix = process.argv[2]?.startsWith('--') || !process.argv[2] ? 'menus' : process.argv[2];
const sizes = option('sizes', '1280x720,1920x1080,1024x600,844x390').split(',');
const languages = option('lang', 'cs,en').split(',');
const states = option('states', 'new,middle,all').split(',');
const only = option('screens', '').split(',').filter(Boolean);
const shots = option('shots', '1') !== '0';
const base = option('base', 'http://127.0.0.1:4342/?debug');
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser('--autoplay-policy=no-user-gesture-required');
let problems = 0;
const problem = (text) => {
  problems++;
  console.log('PROBLEM', text);
};

/** Changes the saved pilot into somebody who has come so far. Runs in the page. */
function become({ state, levels }) {
  const p = window.game.saves.pilot;
  const fly = (id, more = {}) => (p.levels[id] = { plays: 2, best: 6120 + id.length * 310, medal: 1 + (id.length % 4), gems: 1 + (id.length % 3), badges: ['sums', 'hunter', 'swift', 'clean', 'scout'].slice(0, 1 + (id.length % 5)), secret: id.length % 2 === 0, modes: ['wild', 'dark', 'mirror'].slice(0, id.length % 4), air: 214, ...more });
  if (state === 'new') return;
  const today = Math.floor(Date.now() / 86400000);
  const star = (tier, n) => ({ tier, stars: { 1: n > 3 ? 3 : n, 2: Math.max(0, Math.min(3, n - 3)), 3: Math.max(0, n - 6) }, recent: [], misses: 0, attempts: 9, firstTry: 7, pace: 6400, last: 1, due: 1, box: 1, taught: [1] });
  const skills = Object.keys(window.SKILL_INFO);
  p.days = [{ day: Math.floor(Date.now() / 86400000) - 1, seconds: 640, answers: 14, firstTry: 11 }, { day: Math.floor(Date.now() / 86400000), seconds: 420, answers: 9, firstTry: 8 }];
  if (state === 'middle') {
    levels.slice(0, 6).forEach((id) => fly(id));
    fly('books', { gems: 2 });
    p.dust = 1940;
    p.crew = ['usak', 'vlnka', 'vrapek'];
    p.album = ['mlok', 'plch', 'kobylka', 'jezevec', 'rosnicka'];
    p.learned = { dash: 1, magnet: 1 };
    p.tally = { flights: 9, bugs: 812, gold: 3, near: 64, passes: 41, formations: 17, parries: 6, smashed: 22, answers: 61, firstTry: 48, streak: 9, combo: 37, nights: 2, clean: 1 };
    p.feats = ['first', 'cave', 'bugs1', 'formation1', 'gold1', 'combo1', 'clean1', 'near', 'secret1'];
    p.patrol = { day: 0, row: 2, best: 5230 };
    p.learn = {
      version: 1,
      skills: Object.fromEntries([...skills.slice(0, 12), 'spell.first', 'words.family', 'read.facts'].map((id, i) => [id, star(1 + (i % 3), 1 + (i % 8))])),
      history: [],
      items: { 'spell.first|kobyla': { box: 0, due: today + 1 }, 'spell.first|mlýn': { box: 1, due: today + 3 }, 'words.family|les': { box: 0, due: today } },
      pages: Object.fromEntries(window.PAGES.slice(0, 4).map(({ id }) => [id, { day: today, asked: [0, 3] }])),
    };
    p.seen.push('place:crew', 'bat:vlnka', 'animal:mlok', 'feat:first');
  } else {
    levels.forEach((id) => fly(id, { medal: 4, gems: 3, badges: ['sums', 'clean', 'hunter', 'scout', 'swift'], secret: true, modes: ['wild', 'dark', 'mirror'] }));
    p.dust = 48210;
    p.crew = ['usak', 'vlnka', 'vrapek', 'rezek', 'siska', 'fousek', 'tlapka', 'luna'];
    p.album = window.ALBUM.map((c) => c.id);
    p.learned = { dash: 3, echo: 3, turbo: 3, magnet: 3, shield: 2, combo: 2, wings: 2 };
    p.tally = { flights: 164, bugs: 21840, gold: 48, near: 1210, passes: 933, formations: 340, parries: 212, smashed: 390, races: 6, escapes: 21, foes: 12, answers: 1310, firstTry: 1184, streak: 41, combo: 118, nights: 34, clean: 27 };
    p.feats = window.FEATS.map((f) => f.id);
    p.learn = { version: 1, skills: Object.fromEntries(skills.map((id) => [id, star(3, 9)])), history: [], pages: Object.fromEntries(window.PAGES.map(({ id }) => [id, { day: today, asked: [0, 1, 2, 3, 4, 5] }])) };
    p.bat = 'luna';
  }
}

/** Everything that can be opened, and how. Each entry runs in the page. */
const SCREENS = {
  title: () => window.game.openTitle(),
  map: () => window.game.openMap(),
  'map-far': () => window.game.openMap('castle'),
  'map-library': () => window.game.openMap('books'),
  briefing: () => window.game.openBriefing('grove'),
  'briefing-library': () => window.game.openBriefing('books'),
  'briefing-pause': () => {
    window.game.pilot.pause = { level: 'cave', mode: 'normal', at: { s: window.LEVELS.cave.sections.slice(0, 2).reduce((n, x) => n + x.length, 0), secrets: [], challenges: 3 } };
    window.game.openBriefing('cave');
    window.game.pilot.pause = null;
  },
  patrol: () => window.game.openPatrol(() => window.game.openTitle()),
  crew: () => window.game.openCrew(),
  'crew-missing': () => window.game.openCrew('siska'),
  school: () => window.game.openSchool(),
  album: () => window.game.openAlbum(),
  'album-missing': () => {
    window.game.openAlbum();
    document.querySelector('.cell[data-animal="liska"]').click();
  },
  book: () => window.game.openBook(),
  'book-missing': () => {
    window.game.openBook();
    document.querySelector('.leaf-of.unknown').click();
  },
  feats: () => window.game.openFeats(),
  wardrobe: () => window.game.openWardrobe(),
  'wardrobe-hat': () => {
    window.game.openWardrobe('vlnka');
    document.querySelectorAll('.tabs button')[2].click();
  },
  stars: () => window.game.openStars(),
  'stars-words': () => {
    window.game.openStars();
    document.querySelectorAll('.starmap .tabs button')[1].click();
  },
  settings: () => window.game.openSettings(() => window.game.openTitle()),
  parents: () => window.game.openParents(),
  'parents-czech': () => {
    window.game.openParents();
    [...document.querySelectorAll('.sheet h3')][2].scrollIntoView();
  },
  'parents-delete': () => {
    window.game.openParents();
    [...document.querySelectorAll('.sheet button')].at(-1).click();
  },
  pilots: () => window.game.openPilots(),
  pause: () => window.game.open(window.SCREENS.pauseScreen(true, { resume() {}, restart() {}, settings() {}, home() {} })),
};
const RESULT = { points: 12840, par: 13200, medal: 4, dust: 312, bugs: 164, bugsTotal: 212, gems: 3, answers: 8, firstTry: 7, bestCombo: 41, crashes: 0, stings: 0, seconds: 412, air: 201, secrets: [0], near: 12, passes: 9, formations: 5, parries: 3, gold: 1, smashed: 4, races: 0, escapes: 1, foes: 0 };
const CARDS = ['bat', 'animal', 'page', 'feats', 'goods', 'one', 'school', 'skills', 'many'];
for (const step of ['results', 'results-all', ...CARDS.map((c) => `card-${c}`), 'patrol-results']) {
  SCREENS[step] = [
    ({ result, step: name }) => {
      const { game } = window;
      const all = {
        bat: { kind: 'bat', bat: 'vlnka' },
        animal: { kind: 'animal', creature: window.ALBUM[5] },
        page: { kind: 'page', page: window.PAGES[7] },
        feats: { kind: 'feats', feats: window.FEATS.slice(5, 9) },
        goods: { kind: 'goods', items: window.LOOK_ITEMS.filter((i) => i.needs).slice(0, 4) },
        one: { kind: 'goods', items: window.LOOK_ITEMS.filter((i) => i.needs).slice(0, 1) },
        school: { kind: 'school', stones: 5 },
        many: { kind: 'skills', rises: Object.keys(window.SKILL_INFO).slice(3, 11).map((skill, i) => ({ skill, tier: 1, stars: 1 + (i % 3), up: i === 0 })) },
        skills: { kind: 'skills', rises: [{ skill: 'calc.muldiv', tier: 2, stars: 0, up: true }, { skill: 'compare.which', tier: 1, stars: 2, up: false }, { skill: 'geometry.symmetry', tier: 1, stars: 3, up: false }] },
      };
      const card = name.startsWith('card-') ? [all[name.slice(5)]] : [];
      const night = name === 'patrol-results';
      const screen = window.SCREENS.resultsScreen(
        {
          name: night ? { cs: 'Noční hlídka', en: 'Night patrol' } : window.LEVELS.rapids.name,
          result: name === 'results' ? { ...result, medal: 1, gems: 1, firstTry: 3 } : result,
          dust: 642,
          record: true,
          cards: card,
          moon: night ? null : 'Měsíc zase o kousek dorostl.',
          ...(night ? { night: { omen: { cs: 'Noc v brnění', en: 'Night in armour' }, sign: 'helmet', row: 3 } } : { flight: { level: name === 'results' ? 'books' : 'rapids', mode: 'wild', badges: name === 'results' ? ['hunter'] : ['sums', 'clean', 'hunter', 'scout', 'swift'], newBadges: name === 'results' ? ['hunter'] : ['clean', 'scout'], trial: name !== 'results', secret: name !== 'results', stones: name === 'results' ? 1 : 3 } }),
        },
        { ...game.cardHooks(), read: () => undefined, next() {}, map() {}, again() {}, home() {} },
      );
      game.open(screen);
      // One press shows all of it.
      if (name !== 'results') screen.querySelector('[data-more]').click();
      else setTimeout(() => screen.querySelector('[data-more]')?.click(), 50);
    },
    { result: RESULT, step },
  ];
}

/** What lies outside, is cut off, or covers something else. Runs in the page. */
function measure() {
  const out = [];
  const W = innerWidth;
  const H = innerHeight;
  const { screen } = window.game;
  const name = (n) => `${n.tagName.toLowerCase()}.${String(n.className?.baseVal ?? n.className).trim().replace(/\s+/g, '.').slice(0, 40)} "${(n.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
  const seen = (n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const scrolls = (n) => n.closest('.sheet, .items, .feat-list, .choices, .sheet-of-paper');
  const wide = (n) => n.closest('.trek');
  // What takes a press has to be seen.
  for (const n of screen.querySelectorAll('button:not([disabled])')) {
    const { visibility, pointerEvents } = getComputedStyle(n);
    if (visibility === 'visible' && pointerEvents !== 'none' && n.offsetParent && !seen(n)) out.push(`${name(n)} takes a press, but nobody can see it`);
  }
  for (const n of screen.querySelectorAll('button, .panel, h2, h3, .purse, .plate, .tag, .chip, .fact, .won')) {
    // The lantern hangs from above the picture and sways.
    if (!seen(n) || scrolls(n) || n.closest('.hang')) continue;
    const r = n.getBoundingClientRect();
    if (r.width === 0) continue;
    if (wide(n) && (r.right < 4 || r.left > W - 4)) continue;
    const by = Math.max(-r.left, -r.top, r.right - W, r.bottom - H);
    if (by > 1.5) out.push(`${name(n)} leaves the screen by ${Math.round(by)}`);
  }
  // Texts that do not fit their box.
  for (const n of screen.querySelectorAll('button, .panel, h2, h3, p, li, td, b, small, .plate, .board, .about, .how, .bat-card, .bubble, .animal, .fact, .life')) {
    if (!seen(n) || n.closest('.sheet') || n.matches('.items, .feat-list')) continue;
    const style = getComputedStyle(n);
    if (style.display === 'inline') continue;
    const cut = Math.max(n.scrollHeight - n.clientHeight, n.scrollWidth - n.clientWidth);
    if (cut > 3 && n.clientHeight > 0 && (style.overflowY !== 'visible' || n.matches('.panel, .board'))) out.push(`${name(n)} is cut off by ${cut}`);
  }
  // In a list that scrolls, no entry may run into the next one.
  for (const n of screen.querySelectorAll('.feat, .item, .lesson-card, .constellation, .sheet tr')) {
    const over = n.scrollHeight - n.clientHeight;
    if (n.clientHeight > 0 && over > 3) out.push(`${name(n)} is taller than its place by ${over}`);
  }
  // A card of good news is one column: heading, content, buttons.
  for (const card of screen.querySelectorAll('.card-of')) {
    const parts = [...card.children].filter(seen).map((n) => n.getBoundingClientRect());
    parts.slice(1).forEach((r, i) => r.top < parts[i].bottom - 3 && out.push(`${name(card)} has parts beside each other`));
  }
  for (const n of screen.querySelectorAll('.go .btn')) if (seen(n) && n.getBoundingClientRect().height > parseFloat(getComputedStyle(document.documentElement).fontSize) * 5.5) out.push(`${name(n)} is much too tall`);
  // Buttons and words that lie on each other.
  const boxes = [...screen.querySelectorAll('button:not(.stop), .stop .plate, .stop .round-photo, .head h2, .sum, .purse, .stop .pins, .bat-card, .tabs, .teacher .bubble, .life, .shop, .start p, .choice p, .to-win li')].filter((n) => seen(n) && !scrolls(n)).map((n) => ({ n, r: n.getBoundingClientRect() })).filter(({ r }) => r.right > 4 && r.left < W - 4);
  for (let i = 0; i < boxes.length; i++) {
    for (let k = i + 1; k < boxes.length; k++) {
      const [a, b] = [boxes[i], boxes[k]];
      if (a.n.contains(b.n) || b.n.contains(a.n)) continue;
      const stop = a.n.closest('.stop');
      if (stop && stop === b.n.closest('.stop')) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 3 && y > 3) out.push(`${name(a.n)} lies on ${name(b.n)} (${Math.round(x)}x${Math.round(y)})`);
    }
  }
  return [...new Set(out)];
}

for (const size of sizes) {
  const [width, height] = size.split('x').map(Number);
  for (const state of states) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    page.on('pageerror', (e) => problem(`${size} ${state}: ${String(e.stack ?? e).slice(0, 700)}`));
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problem(`${size} ${state}: ${m.text().slice(0, 300)}`));
    await enter(page, base);
    await page.evaluate(become, { state, levels: LEVELS });
    await save(page, { quality: 'low' });
    await page.reload({ timeout: 180000 });
    await ready(page);
    for (const language of languages) {
      await page.evaluate((lang) => {
        window.game.saves.pilot.settings.lang = lang;
        window.game.adopt();
      }, language);
      for (const [screen, how] of Object.entries(SCREENS)) {
        if (only.length && !only.includes(screen)) continue;
        if (state === 'new' && !/^(title|settings|parents|pilots|stars|wardrobe|pause|results|card-school|book)$/.test(screen)) continue;
        if (state === 'all' && /missing|map-far|^card|^results|pause$|settings|pilots/.test(screen)) continue;
        const [run, value] = Array.isArray(how) ? how : [how, null];
        await page.evaluate(run, value);
        await page.waitForTimeout(shots ? 700 : 100);
        // The pictures of this screen come from the net, and a busy computer needs a while for them.
        if (shots) await page.waitForFunction(() => [...window.game.screen.querySelectorAll('img')].every((i) => i.complete), null, { timeout: 8000 }).catch(() => problem(`${size} ${language} ${state} ${screen}: pictures are still missing after 8 s`));
        // Whatever moves only once is put to its end. The browser knows the new size of a panel only with the
        // next picture; until then it still tells how large it was with a medal flying in.
        await page.evaluate(async () => {
          document.getAnimations().forEach((a) => a.effect?.getComputedTiming().iterations !== Infinity && a.finish());
          for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
        });
        // On a busy computer that takes more than two pictures. A fault is only what stays.
        let found = await page.evaluate(measure);
        for (let i = 0; i < 6 && found.length > 0; i++) {
          await page.waitForTimeout(150);
          found = await page.evaluate(measure);
        }
        for (const text of found) problem(`${size} ${language} ${state} ${screen}: ${text}`);
        if (shots) await page.screenshot({ path: resolve('.captures', `${prefix}-${screen}-${state}-${size}-${language}.png`) });
      }
    }
    await context.close();
  }
  console.log(`${size} done, ${problems} problems so far`);
}
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
