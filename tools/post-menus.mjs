/**
 * Opens every menu of world 2 in the real game: on the first day, in the middle of the journey, and after everything, in several window
 * sizes and both languages. Takes a picture of each, measures whether something leaves the screen, is cut off, lies on something else or
 * hides the postwoman, and walks to every button with the arrow keys, which is also the way of a gamepad.
 *   node tools/post-menus.mjs [prefix] [--sizes 1280x720,844x390] [--lang cs,en] [--states new,middle,all]
 *                             [--screens title,map] [--shots 0] [--keys 0] [--base http://127.0.0.1:4342/?debug]
 * Needs the same preview server as tools/tour.mjs, or the development server.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { LEVELS, openBrowser, option, ready } from './common.mjs';

const prefix = process.argv[2]?.startsWith('--') || !process.argv[2] ? 'post' : process.argv[2];
const sizes = option('sizes', '1280x720,1024x768,844x390').split(',');
const languages = option('lang', 'cs,en').split(',');
const states = option('states', 'new,middle,all').split(',');
const only = option('screens', '').split(',').filter(Boolean);
const shots = option('shots', '1') !== '0';
const keys = option('keys', '1') !== '0';
const base = option('base', 'http://127.0.0.1:4342/?debug');
mkdirSync('.captures', { recursive: true });

const ROUNDS = ['oak', 'brook', 'crowns', 'square', 'roofs', 'station', 'snow', 'cable', 'aurora', 'camp', 'lodge', 'eve'];
const BADGES = ['scholar', 'unseen', 'letters', 'explorer', 'express'];
const LETTERS = ['post.dvere', 'post.listonoska', 'post.snek', 'post.oslava', 'post.omluva', 'post.kanka', 'post.telegram', 'post.jezisek', 'post.balik', 'post.pocasi', 'post.inzerat', 'post.kuna', 'post.sojka', 'post.afrika', 'post.sibir', 'post.denik', 'post.znamka', 'post.balon', 'post.prednaska', 'post.bozidar'];
const SKILLS = ['calc.addsub', 'calc.muldiv', 'calc.order', 'number.place', 'number.compare', 'number.round', 'written.add', 'written.times', 'unknown.box', 'compare.more', 'story.steps', 'parts.of', 'pattern.sequence', 'units.time', 'geometry.shapes', 'geometry.perimeter', 'data.chart', 'spell.first', 'words.family', 'grammar.noun', 'read.facts'];
const now = new Date();
const today = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);

/** A player who has finished world 1 and has come so far in world 2. */
function saved(state) {
  const post = { name: 'Vločka', who: 'vlocka', crew: ['vlocka'], owned: [], nuts: 0, rounds: {}, learned: {}, tally: {}, feats: [], seen: ['post-intro'], daily: { day: 0, row: 0, best: 0 } };
  const walk = (id, i, more = {}) => (post.rounds[id] = { plays: 2, best: 6120 + i * 310, medal: 1 + ((i + 2) % 4), stamps: [0, 1, 2].slice(0, 1 + (i % 3)), letters: 9 + (i % 4), lettersAll: 20, badges: BADGES.slice(0, 1 + ((i * 2) % 5)), hollow: i % 2 === 0, modes: ['express', 'night', 'mirror'].slice(0, i % 4), air: 214, ...more });
  const read = (ids) => Object.fromEntries(ids.map((id) => [id, { day: today, asked: [0, 1, 2] }]));
  const star = (tier, n) => ({ tier, stars: { 1: Math.min(3, n), 2: Math.max(0, Math.min(3, n - 3)), 3: Math.max(0, n - 6) }, recent: [], misses: 0, attempts: 9, firstTry: 7, pace: 6400, last: 1, due: 1, box: 1, taught: [1] });
  let learn = null;
  if (state === 'middle') {
    ROUNDS.slice(0, 5).forEach((id, i) => walk(id, i));
    Object.assign(post, { nuts: 1940, crew: ['vlocka', 'assapan', 'zrzka', 'vakoveverka'], owned: ['hat:beret', 'neck:scarf', 'bag:satchel'], learned: { run: 1, glide: 1, quiet: 1 }, daily: { day: today - 1, row: 3, best: 5230 } });
    post.tally = { rounds: 9, letters: 74, nuts: 2310, glided: 4120, climbed: 388, dizzy: 17, unseen: 12, sprung: 6, freed: 1, near: 41, races: 1, escapes: 2, answers: 61, firstTry: 48, streak: 9, combo: 37, farthest: 88, days: 3, clean: 1 };
    post.feats = ['first', 'woods', 'letters1', 'combo1', 'glide1', 'unseen1', 'race', 'clean1'];
    post.seen.push('post-part.woods', 'place:crew', 'place:daily', 'place:course', 'mate:assapan', 'stamp:oak-1', 'feat:first', 'feat:woods', `letter:${LETTERS[0]}`);
    learn = { version: 1, skills: Object.fromEntries(SKILLS.map((id, i) => [id, star(1 + (i % 3), 1 + (i % 8))])), history: [], items: {}, pages: read(LETTERS.slice(0, 6)) };
  } else if (state === 'all') {
    ROUNDS.forEach((id, i) => walk(id, i, { medal: 4, stamps: [0, 1, 2], badges: BADGES, hollow: true, modes: ['express', 'night', 'mirror'], letters: 20 }));
    Object.assign(post, { nuts: 128210, who: 'zrzka', crew: ['vlocka', 'assapan', 'zrzka', 'vakoveverka', 'poletucha'], learned: { run: 3, jump: 2, glide: 3, pockets: 2, express: 2, quiet: 3, cover: 2 }, daily: { day: today, row: 12, best: 14230 } });
    post.tally = { rounds: 64, letters: 812, nuts: 41840, glided: 148200, climbed: 13480, dizzy: 217, unseen: 132, sprung: 46, freed: 12, near: 410, races: 6, escapes: 12, answers: 1610, firstTry: 1548, streak: 39, combo: 187, farthest: 288, days: 23, clean: 11 };
    post.seen.push('post-part.woods', 'post-part.streets', 'post-part.peaks', 'post-outro', 'place:daily', 'place:course');
    learn = { version: 1, skills: Object.fromEntries(SKILLS.map((id) => [id, star(3, 9)])), history: [], items: {}, pages: read(LETTERS) };
  }
  const levels = Object.fromEntries(LEVELS.map((id) => [id, { plays: 2, best: 6120, medal: 3, gems: 3, badges: ['sums'], secret: true, modes: [], air: 214 }]));
  const pilot = { id: 'menus', name: 'Vlaštovka', created: Date.now(), dust: 4210, levels, learn, settings: { lang: 'cs', quality: 'low', rest: 0, music: 0, sfx: 0, voice: 0 }, seen: ['intro'], days: [{ day: today - 1, seconds: 640, answers: 14, firstTry: 11 }], world: 2, knows: 2, ...(state === 'new' ? {} : { post }) };
  return { version: 1, current: 'menus', pilots: [pilot] };
}

/** Everything that can be opened, how, and for whom. Each entry runs in the page. */
const click = (selector, i = 0) => document.querySelectorAll(selector)[i]?.click();
const OPEN = {
  title: ['new,middle,all', () => window.game.openTitle()],
  card: ['new', () => window.click('.onward')],
  map: ['middle,all', () => window.game.office.openMap()],
  'map-woods': ['middle', () => window.game.office.openMap('oak')],
  'map-peaks': ['middle,all', () => window.game.office.openMap('snow')],
  'map-trackers': ['all', () => window.game.office.openMap('eve')],
  briefing: ['middle,all', () => window.game.office.openBriefing('oak')],
  daily: ['middle,all', () => window.game.office.openDaily(() => window.game.openTitle())],
  crew: ['middle,all', () => window.game.office.openCrew()],
  'crew-missing': ['middle', () => window.game.office.openCrew('poletucha')],
  course: ['middle,all', () => window.game.office.openCourse(() => window.game.openTitle())],
  'course-cover': ['middle', () => (window.game.office.openCourse(() => window.game.openTitle()), window.click('.trick', 6))],
  wardrobe: ['middle,all', () => window.game.office.openWardrobe()],
  ...Object.fromEntries(['hat', 'bag', 'neck', 'trail'].map((slot, i) => [`wardrobe-${slot}`, ['middle', new Function(`window.game.office.openWardrobe('zrzka'); window.click('.p-wardrobe .tabs button', ${i + 1});`)]])),
  stamps: ['middle,all', () => window.game.office.openStamps()],
  'stamps-missing': ['middle', () => (window.game.office.openStamps(), window.click('.p-page', 3))],
  letters: ['middle,all', () => window.game.office.openLetters()],
  'letters-missing': ['middle', () => (window.game.office.openLetters(), window.click('.cover', 19))],
  feats: ['middle,all', () => window.game.office.openFeats()],
  stars: ['middle,all', () => window.game.office.openStars()],
  'stars-shapes': ['middle', () => (window.game.office.openStars(), window.click('.p-stars .tabs button', 1))],
  'stars-words': ['middle', () => (window.game.office.openStars(), window.click('.p-stars .tabs button', 2))],
};

/** After a round: the report, and then one card after another. */
const RESULT = { points: 12840, par: 13200, medal: 3, nuts: 212, letters: 20, lettersAll: 20, stamps: 2, found: [0, 1, 2], answers: 9, firstTry: 8, bestCombo: 41, bumps: 0, caught: 0, falls: 0, seen: 1, seconds: 412, air: 201, secrets: [0], glided: 300, farthest: 60, climbed: 20, dizzy: 2, unseen: 4, sprung: 1, freed: 0, near: 6, races: 0, escapes: 0, page: LETTERS[3] };
function finish({ result, daily }) {
  const text = (cs, en) => ({ cs, en });
  const feat = (id, cs, en, a, b) => ({ id, name: text(cs, en), text: text(a, b), goal: { what: 'rounds', goal: 1 }, nuts: 200 });
  const feats = [feat('glide2', 'Až na druhý konec údolí', 'Across the whole valley', 'Doplachti v jednom kuse 200 metrů.', 'Glide 200 metres in one go.'), feat('clean2', 'Nedotknutelná pošta', 'Untouchable mail', 'Projdi šest obchůzek bez jediné rány, sítě a pádu.', 'Finish six rounds without a single blow, net or fall.'), feat('unseen2', 'Stín lesa', 'Shadow of the forest', 'Projdi kolem šedesáti lovců tak, že tě nikdo neuvidí.', 'Walk past sixty hunters without being seen.'), feat('escapes', 'Rychlejší než lavina', 'Faster than an avalanche', 'Uteč čtyřikrát, aniž tě něco dohoní.', 'Escape four times without being caught.')];
  const learned = ['calc.muldiv', 'written.add', 'number.round', 'geometry.perimeter', 'grammar.sentence'].map((skill, i) => ({ type: 'star', skill, tier: 1, stars: 1 + (i % 3) }));
  const { office } = window.game;
  if (daily) {
    office.finished({ round: { id: 'daily', part: 'woods', name: text('Denní pošta', 'Daily mail') }, mode: 'normal', daily: { weather: { id: 'patrol', name: text('Lovci mají pohotovost', 'The hunters are on alert'), text: text('', '') } }, result, booking: null, mail: { nuts: 432, record: true, row: 4 }, news: { colleagues: [], feats: [] }, learned: [] });
    return;
  }
  office.finished({
    round: { id: 'crowns', part: 'woods', name: text('Koruny stromů', 'The Treetops') }, mode: 'mirror', daily: null, result,
    booking: { nuts: 1432, record: true, firstTime: false, badges: ['scholar', 'unseen', 'letters', 'explorer', 'express'], newBadges: ['scholar', 'letters', 'explorer'], newStamps: [0, 1], trial: 'mirror', hollow: true, part: true },
    mail: null, news: { colleagues: ['vakoveverka'], feats }, learned,
  });
}

/** What lies outside, is cut off, or covers something else. Runs in the page. */
function measure() {
  const out = [];
  const W = innerWidth;
  const H = innerHeight;
  const { screen } = window.game;
  if (!screen) return ['no screen is open'];
  const name = (n) => `${n.tagName.toLowerCase()}.${String(n.className?.baseVal ?? n.className).trim().replace(/\s+/g, '.').slice(0, 40)} "${(n.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
  const seen = (n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // Lists that may be longer than their place, and the map, of which one sees a part.
  const scrolls = (n) => n.closest('.items, .p-feat-list, .written, .sheet, .p-trek');
  const cards = screen.querySelector('.p-cards:not(:empty)');
  const root = cards ?? screen;
  const all = (selector) => [...root.querySelectorAll(selector)].filter((n) => seen(n) && !(cards === null && n.closest('.p-cards')));
  // What takes a press has to be seen.
  for (const n of root.querySelectorAll('button:not([disabled])')) {
    const { visibility, pointerEvents } = getComputedStyle(n);
    if (visibility === 'visible' && pointerEvents !== 'none' && n.offsetParent && !seen(n)) out.push(`${name(n)} takes a press, but nobody can see it`);
  }
  for (const n of all('button, h2, h3, .p-sheet, .p-purse, .blackboard, .p-book, .door, .p-note-paper, .p-stop .p-plate')) {
    const r = n.getBoundingClientRect();
    if (r.width === 0 || (scrolls(n) && !(n.matches('.p-plate') && r.left > 0 && r.right < W))) continue;
    const by = Math.max(-r.left, -r.top, r.right - W, r.bottom - H);
    // A letter lies a little askew.
    if (by > 3) out.push(`${name(n)} leaves the screen by ${Math.round(by)}`);
  }
  // Every text stays on its own piece of paper.
  const PAPERS = '.p-sheet, .blackboard, .p-tale, .trick, .p-ware, .cover, .p-feat, .day-leaf, .fact, .won, .chip, .choice, .quest, .fact-box, .btn, .p-plate, .p-tab, .p-page, .slip, .constellation, .door, .swatch, .tag, .strip, .skill-up';
  for (const n of all('b, small, p, h2, h3, td, li, span, i, .btn, .p-cost')) {
    if (![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
    // Words that stand in a button itself have to stay inside of it.
    const paper = n.matches('.btn') ? n : n.parentElement.closest(PAPERS);
    if (!paper || n.closest('.fresh, .cancel, .mark, .cancelled')) continue;
    const range = document.createRange();
    if (n === paper) {
      // The words alone: a tick may sit on the corner of a button.
      const words = [...n.childNodes].filter((c) => c.nodeType === 3 && c.textContent.trim());
      range.setStartBefore(words[0]);
      range.setEndAfter(words.at(-1));
    } else range.selectNodeContents(n);
    const a = range.getBoundingClientRect();
    const b = paper.getBoundingClientRect();
    if (a.width === 0 || paper.scrollHeight > paper.clientHeight + 4 && getComputedStyle(paper).overflowY === 'auto') continue;
    const by = Math.max(b.left - a.left, a.right - b.right, b.top - a.top, a.bottom - b.bottom);
    if (by > (n === paper ? 0 : 4.5)) out.push(`${name(n)} sticks out of ${name(paper)} by ${Math.round(by)}`);
  }
  for (const n of all('.p-sheet, .p-tale, .blackboard, .mate-card, .stock')) {
    const over = Math.max(n.scrollHeight - n.clientHeight, n.scrollWidth - n.clientWidth);
    if (over > 4 && getComputedStyle(n).overflowY === 'hidden') out.push(`${name(n)} is cut off by ${over}`);
  }
  // Buttons and words that lie on each other.
  const boxes = all('button:not(.p-stop), .p-stop .p-plate, .p-stop .place, .p-stop .pins, .p-head h2, .sums, .p-purse, .mate-card, .p-letter, .id-card, .tabs, .blackboard, .p-says, .record-sheet, .shop, .p-card h2, .p-card h3, .p-card p, .report .fact, .report .won, .report .chip, .report h2, .about h2, .about p, .to-win li, .week, .numbers li, .choice, .p-tale h2, .p-tale p, .p-tale .p-stamp, .written h2, .written .leaf')
    .filter((n) => !n.closest('.items, .p-feat-list, .sheet'))
    .map((n) => ({ n, r: n.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && r.right > 4 && r.left < W - 4);
  for (let i = 0; i < boxes.length; i++) {
    for (let k = i + 1; k < boxes.length; k++) {
      const [a, b] = [boxes[i], boxes[k]];
      if (a.n.contains(b.n) || b.n.contains(a.n)) continue;
      const stop = a.n.closest('.p-stop');
      if (stop && stop === b.n.closest('.p-stop')) continue;
      // Whoever is chosen steps forward a little, and pages of a book lean on each other.
      if (a.n.matches('.p-page, .slot, .cover, .trick') && b.n.matches('.p-page, .slot, .cover, .trick')) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 5 && y > 5) out.push(`${name(a.n)} lies on ${name(b.n)} (${Math.round(x)}x${Math.round(y)})`);
    }
  }
  return [...new Set(out)];
}

/**
 * How much of the postwoman or her colleague is hidden behind paper, 0 to 1. Two pictures, with and without her: what differs is she. That
 * works because this tool runs without shadows. Runs in the page.
 */
function behind() {
  const { home } = window.game.post ?? {};
  if (!home?.hero.root.visible) return 0;
  const { domElement: canvas } = window.game.stage.renderer;
  const [width, height] = [320, Math.round((320 * innerHeight) / innerWidth)];
  const take = () => {
    home.render();
    const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    pen.drawImage(canvas, 0, 0, width, height);
    return pen.getImageData(0, 0, width, height).data;
  };
  const a = take();
  home.hero.root.visible = false;
  const b = take();
  home.hero.root.visible = true;
  const papers = [...window.game.screen.querySelectorAll('.mate-card, .mate-row, .shop, .id-card, .p-letter')].map((n) => n.getBoundingClientRect());
  let [all, hidden] = [0, 0];
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) < 36) continue;
    const x = (((i / 4) % width) / width) * innerWidth;
    const y = (Math.floor(i / 4 / width) / height) * innerHeight;
    all++;
    if (papers.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom)) hidden++;
  }
  // Nothing of her in the picture at all is no better.
  return all < 200 ? 1 : hidden / all;
}

/** Buttons to which no arrow key leads from where one begins. */
async function unreachable(page) {
  // Pressing keys may draw some buttons anew, so they are looked up again by what they say.
  const count = await page.evaluate(() => {
    const { screen } = window.game;
    window.stops = () => [...screen.querySelectorAll('button:not([disabled], [data-skip]), input, [tabindex="0"]')].filter((e) => e.offsetParent !== null);
    // Without the mark of new things, which goes away as soon as one has looked at them.
    const plain = (n) => ['data-who', 'data-stamp', 'data-page', 'data-trick', 'data-corner', 'id', 'aria-label'].map((key) => n.getAttribute(key)).find(Boolean) ?? [...n.childNodes].filter((c) => !c.classList?.contains('fresh')).map((c) => c.textContent).join(' ').trim();
    window.called = (n) => {
      const same = window.stops().filter((m) => plain(m) === plain(n));
      return `${plain(n)}${same.length > 1 ? ` #${same.indexOf(n) + 1}` : ''}`;
    };
    if (!screen.contains(document.activeElement)) (screen.querySelector('[data-first]') ?? window.stops()[0])?.focus({ preventScroll: true });
    return window.stops().length;
  });
  if (count < 2) return [];
  const here = () => page.evaluate(() => window.called(document.activeElement));
  const reached = new Set();
  // On from each button at once, as a player would: some buttons are only there as long as a certain one is chosen.
  const walk = async (from) => {
    reached.add(from);
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      const there = await page.evaluate((name) => {
        const n = window.stops().find((m) => window.called(m) === name);
        n?.focus({ preventScroll: true });
        return n !== undefined;
      }, from);
      if (!there) return;
      await page.keyboard.press(key);
      const to = await here();
      if (!reached.has(to)) await walk(to);
    }
  };
  await walk(await here());
  return page.evaluate((known) => window.stops().map(window.called).filter((name) => !known.includes(name)), [...reached]);
}

const browser = await openBrowser('--autoplay-policy=no-user-gesture-required');
let problems = 0;
const problem = (text) => {
  problems++;
  console.log('PROBLEM', text);
};

for (const size of sizes) {
  const [width, height] = size.split('x').map(Number);
  for (const state of states) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    // The development server must not reload the page while others work.
    await page.routeWebSocket(/./, () => {});
    page.on('pageerror', (e) => problem(`${size} ${state}: ${String(e.stack ?? e).slice(0, 700)}`));
    page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problem(`${size} ${state}: ${m.text().slice(0, 300)}`));
    await page.addInitScript((data) => localStorage.getItem('divoka-hlidka/v1') ?? localStorage.setItem('divoka-hlidka/v1', data), JSON.stringify(saved(state)));
    await page.addInitScript(`window.click = ${click}`);
    await page.goto(base, { timeout: 180000 });
    await ready(page);
    await page.waitForFunction(() => window.game.office && window.game.screen, null, { timeout: 180000 });

    /** Looks at whatever is open now. */
    const look = async (screen, language) => {
      await page.waitForTimeout(shots ? 700 : 100);
      if (shots) await page.waitForFunction(() => [...window.game.screen.querySelectorAll('img')].every((i) => i.complete), null, { timeout: 20000 }).catch(() => problem(`${size} ${language} ${state} ${screen}: pictures are still missing after 20 s`));
      // Whatever moves only once is put to its end, and the browser gets two pictures to notice.
      await page.evaluate(async () => {
        document.getAnimations().forEach((a) => a.effect?.getComputedTiming().iterations !== Infinity && a.finish());
        for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
      });
      let found = await page.evaluate(measure);
      for (let i = 0; i < 6 && found.length > 0; i++) {
        await page.waitForTimeout(150);
        found = await page.evaluate(measure);
      }
      for (const text of found) problem(`${size} ${language} ${state} ${screen}: ${text}`);
      if (/^(title|card|crew|wardrobe)/.test(screen)) {
        const share = await page.evaluate(behind);
        if (share > 0.04) problem(`${size} ${language} ${state} ${screen}: ${Math.round(share * 100)} % of her is hidden behind paper`);
      }
      if (shots) await page.screenshot({ path: resolve('.captures', `${prefix}-${screen}-${state}-${size}-${language}.png`) });
      if (keys && language === languages[0]) for (const text of await unreachable(page)) problem(`${size} ${state} ${screen}: no key leads to "${text}"`);
    };

    for (const language of languages) {
      await page.evaluate((lang) => {
        window.game.saves.pilot.settings.lang = lang;
        window.game.adopt();
      }, language);
      for (const [screen, [who, run]] of Object.entries(OPEN)) {
        if ((only.length && !only.includes(screen)) || !who.split(',').includes(state)) continue;
        if (screen === 'card') await page.evaluate(OPEN.title[1]);
        await page.evaluate(run);
        await look(screen, language);
      }
      if (state === 'middle' && (!only.length || only.includes('results'))) {
        await page.evaluate(finish, { result: { ...RESULT, medal: 4 }, daily: true });
        await page.evaluate(() => window.click('[data-more]'));
        await look('results-daily', language);
        await page.evaluate(finish, { result: RESULT, daily: false });
        await page.evaluate(() => window.click('[data-more]'));
        for (let i = 0; i < 14; i++) {
          const kind = await page.evaluate(() => /of-(\w+)/.exec(document.querySelector('.p-card')?.className ?? '')?.[1] ?? null);
          if (!kind) break;
          await look(`news-${i}-${kind}`, language);
          await page.evaluate(() => window.click('.p-card [data-more]'));
        }
        await look('results', language);
      }
    }
    await context.close();
  }
  console.log(`${size} done, ${problems} problems so far`);
}
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
