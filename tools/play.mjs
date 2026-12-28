/**
 * Plays the world in real time through the real controls: a new pilot, the story, flights with four
 * devices in turn (keyboard, mouse, gamepad, touch), lessons, number pads, results with all their good
 * news, the ends of chapters, the finale, the wardrobe and a reload. Some answers are wrong on purpose.
 * Reports errors, voices that a lesson cuts off, frame times and memory, and saves pictures on the way.
 *   node tools/play.mjs [prefix] [--quality high] [--size 1920x1080] [--every 12] [--levels cave,pond|all] [--think 15]
 * A flight takes about six minutes, so all of them take two hours; without `--levels` it is one of each
 * chapter. With `--think 15` every answer takes as many seconds as a child needs, which is how one hears what a
 * child hears. tools/journey.mjs goes the same way in a few minutes, without the controls. Needs the same
 * preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { address, JOURNEY, LEVELS, levelsOf, openBrowser, option, pastNews, ready as started } from './common.mjs';

const args = process.argv.slice(2);
const [width, height] = option('size', '1920x1080').split('x').map(Number);
const prefix = args[0]?.startsWith('--') || !args[0] ? 'play' : args[0];
const quality = option('quality', 'high');
const every = Number(option('every', '12')) * 1000;
const levels = levelsOf('cave,books,mine,mill,castle,storm', JOURNEY);
/** Every flight has its device, and every chapter begins with another one. */
const deviceOf = (id) => {
  const i = LEVELS.indexOf(id);
  return ['keyboard', 'mouse', 'gamepad', 'touch'][(i + Math.floor(i / 4)) % 4];
};
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser('--enable-precise-memory-info');
const page = await browser.newPage({ viewport: { width, height } });
let problems = 0;
const problem = (text) => {
  problems++;
  console.log('PROBLEM', text);
};
/** Pictures that are still being painted have a stand-in. */
const missing = new Set();
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problem(`console: ${m.text().slice(0, 500)}`));
page.on('response', (r) => {
  if (r.status() < 400) return;
  if (/\/img\/[\w-]+\.webp$/.test(r.url())) missing.add(r.url().match(/([\w-]+)\.webp$/)[1]);
  else problem(`HTTP ${r.status()} ${r.url()}`);
});
page.on('pageerror', (e) => problem(String(e.stack ?? e).slice(0, 900)));
const ready = () => started(page);
const wait = (ms) => page.waitForTimeout(ms);
let picture = 0;
const shot = async (name) => {
  await page.evaluate(() => {
    if (window.driver) window.driver.skip = 12;
  });
  await page.screenshot({ path: resolve('.captures', `${prefix}-${String(++picture).padStart(2, '0')}-${name}.png`) });
};
/** Runs in the page: turns the plans of the test bot into events of a real device. */
function install(patience) {
  const { game, Bot } = window;
  const canvas = document.getElementById('view');
  const d = {
    device: 'keyboard',
    deltas: [],
    skip: 0,
    tasks: [],
    lines: [],
    problems: [],
    held: new Set(),
    pad: { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) },
    release: [],
    run: null,
    bot: null,
    last: 0,
    cool: 0,
    echoAt: 0,
    finger: null,
    seen: null,
    typed: 0,
  };
  window.driver = d;
  // How much of every spoken line is heard. An answer or a pause may cut it off, a lesson or a page never.
  const { sound } = game;
  const say = sound.say.bind(sound);
  sound.say = async (id) => {
    const from = performance.now();
    const heard = await say(id);
    const missing = sound.voiceDuration(id) - (performance.now() - from) / 1000;
    const cut = missing > 0.3;
    d.lines.push(cut ? `${id} (${missing.toFixed(1)} s cut off)` : id);
    if (cut && game.run?.lesson) d.problems.push(`a lesson cut off ${missing.toFixed(1)} of the ${sound.voiceDuration(id).toFixed(1)} s of ${id}`);
    return heard;
  };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => (d.device === 'gamepad' ? [d.pad] : []) });
  const key = (type, code, name = code) => dispatchEvent(new KeyboardEvent(type, { code, key: name, bubbles: true, cancelable: true }));
  const hold = (code, down) => {
    if (down === d.held.has(code)) return;
    if (down) d.held.add(code);
    else d.held.delete(code);
    key(down ? 'keydown' : 'keyup', code);
  };
  const strike = (code, name) => {
    key('keydown', code, name);
    key('keyup', code, name);
  };
  const pointer = (type, x, y, more = {}) =>
    (more.target ?? canvas).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, movementX: 4, movementY: 4, pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, ...more }));
  d.button = (index) => {
    d.pad.buttons[index].pressed = true;
    d.release.push({ index, frames: 3 });
  };
  const lift = () => {
    if (d.finger) pointer('pointerup', d.finger.x, d.finger.y, { pointerType: 'touch', pointerId: 7 });
    d.finger = null;
  };
  const rest = () => {
    for (const code of [...d.held]) hold(code, false);
    d.pad.axes = [0, 0, 0, 0];
    lift();
  };
  const steer = (x, y, flight) => {
    if (d.device === 'keyboard') {
      hold('ArrowLeft', x < -0.2);
      hold('ArrowRight', x > 0.2);
      hold('ArrowDown', y < -0.2);
      hold('ArrowUp', y > 0.2);
    } else if (d.device === 'gamepad') d.pad.axes = [x, -y, 0, 0];
    else if (d.device === 'touch') {
      const home = { x: innerWidth * 0.3, y: innerHeight * 0.7 };
      if (!d.finger) {
        d.finger = home;
        pointer('pointerdown', home.x, home.y, { pointerType: 'touch', pointerId: 7 });
      }
      const reach = Math.max(46, Math.min(innerWidth, innerHeight) * 0.11);
      pointer('pointermove', home.x + x * reach, home.y - y * reach, { pointerType: 'touch', pointerId: 7 });
    } else {
      const f = flight.path.frame(flight.s);
      const cut = (v) => Math.max(-1, Math.min(1, v));
      pointer('pointermove', ((cut((flight.x + x * 4) / f.width) / 1.5 + 1) / 2) * innerWidth, ((1 - cut((flight.y + y * 4) / f.height) / 1.6) / 2) * innerHeight);
    }
  };
  const press = (action) => {
    const at = [innerWidth / 2, innerHeight / 2];
    if (d.device === 'keyboard') strike({ dash: 'Space', echo: 'KeyE', turbo: 'ShiftLeft' }[action], action);
    else if (d.device === 'mouse') pointer('pointerdown', ...at, { button: { dash: 0, echo: 2, turbo: 1 }[action] });
    else if (d.device === 'gamepad') d.button({ dash: 0, echo: 2, turbo: 3 }[action]);
    else {
      const button = document.querySelectorAll('.ability')[{ echo: 0, turbo: 1, dash: 2 }[action]];
      pointer('pointerdown', ...at, { target: button, pointerType: 'touch', pointerId: 9 });
    }
  };
  const place = (run, index) => {
    const at = run.show.actors.optionPosition(index, run.show.hero.root.position.clone());
    if (!at) return null;
    at.project(game.stage.camera);
    return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
  };
  const type = (c, now) => {
    const goal = `${c.wrong < misses(c) && !c.solved ? c.task.answer + 1 : c.task.answer}`;
    const next = d.typed < goal.length ? goal[d.typed] : 'ok';
    const keys = [...document.querySelectorAll('.pad .keys button')];
    if (keys.length < 12) return;
    const wanted = keys.find((k, i) => (next === 'ok' ? i === 11 : k.getAttribute('aria-label') === next));
    if (d.device === 'keyboard') strike(next === 'ok' ? 'Enter' : `Digit${next}`, next === 'ok' ? 'Enter' : next);
    else if (d.device === 'gamepad' && document.activeElement !== wanted) {
      const now_ = document.activeElement;
      if (!keys.includes(now_)) d.button(0);
      else {
        const a = now_.getBoundingClientRect();
        const b = wanted.getBoundingClientRect();
        d.button(Math.abs(b.top - a.top) > 5 ? (b.top > a.top ? 13 : 12) : b.left > a.left ? 15 : 14);
      }
      d.cool = now + 160;
      return;
    } else if (d.device === 'gamepad') d.button(0);
    else {
      // A script can press a covered button, a finger cannot.
      const r = wanted.getBoundingClientRect();
      if (!wanted.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) d.problems.push(`number pad: key ${next} is covered (${d.device})`);
      wanted.click();
    }
    d.typed = next === 'ok' ? 0 : d.typed + 1;
    d.cool = now + (next === 'ok' ? 900 : 180);
  };
  const misses = (c) => (c.id % 5 === 2 ? 1 : c.id % 5 === 4 ? 2 : 0);
  const think = (run, c, now) => {
    const { flight } = run;
    if (d.seen !== c) {
      d.seen = c;
      d.typed = 0;
      d.tasks.push({ c, skill: c.task.skill, mechanic: c.task.mechanic, from: now });
    }
    if (now - d.tasks.at(-1).from > 90000) {
      d.problems.push(`task ${c.id} ${c.task.mechanic} not solved in 90 s with ${d.device}`);
      d.tasks.at(-1).from = now;
    }
    if (c.phase !== 'think' || c.t < 0.9 || c.thinkMs < patience * 1000 || now < d.cool) {
      if (c.phase !== 'think') rest();
      return;
    }
    if (c.task.mechanic === 'lock') {
      rest();
      type(c, now);
      return;
    }
    if (!c.revealed) {
      rest();
      press('echo');
      d.cool = now + 1200;
      return;
    }
    const wrong = c.wrong < misses(c) && !c.solved && c.options.filter((o) => !o.gone).length > 1;
    let index = c.options.findIndex((o) => !o.gone && o.good !== wrong);
    if (index < 0) index = c.options.findIndex((o) => !o.gone && o.good);
    const o = c.options[index];
    if (!o) return;
    const hunt = c.task.mechanic === 'hunt';
    if (d.device === 'mouse' || d.device === 'touch') {
      const at = place(run, index);
      if (!at) return;
      if (d.device === 'touch') {
        lift();
        pointer('pointerdown', ...at, { pointerType: 'touch', pointerId: 9 });
        pointer('pointerup', ...at, { pointerType: 'touch', pointerId: 9 });
        d.cool = now + 500;
        return;
      }
      pointer('pointermove', ...at);
      if (c.target === index) {
        pointer('pointerdown', ...at);
        d.cool = now + 500;
      }
      return;
    }
    if (c.target === index) {
      rest();
      press('dash');
      d.cool = now + 500;
    } else if (hunt) {
      // One push, then let go, like somebody who presses an arrow key several times.
      const from = c.options[c.target] ?? { x: 0, y: 0 };
      const [dx, dy] = [o.x - from.x, o.y - from.y];
      const lost = Math.random() < 0.12;
      if (d.pushed) rest();
      else if (Math.abs(dy) > 1.5 !== lost) steer(0, Math.sign(dy) || 1, flight);
      else steer(Math.sign(dx) || 1, 0, flight);
      d.pushed = !d.pushed;
      d.cool = now + 110;
    } else steer(Math.max(-1, Math.min(1, o.x * 0.57 - flight.x)), 0, flight);
  };
  const fly = (run, now) => {
    const { flight } = run;
    const want = d.bot.next(1 / 60);
    steer(want.x, want.y, flight);
    if (want.dash && now > d.cool) {
      press('dash');
      d.cool = now + 650;
    }
    if (flight.charge >= 1 && now > d.cool) {
      press('turbo');
      d.cool = now + 650;
    }
    if (now > d.echoAt) {
      press('echo');
      d.echoAt = now + 7000;
    }
  };
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = now - d.last;
    d.last = now;
    d.release = d.release.filter((r) => {
      if (--r.frames > 0) return true;
      d.pad.buttons[r.index].pressed = false;
      return false;
    });
    const { run } = game;
    if (!run || game.busy || game.paused || run.flight.finished) {
      rest();
      return;
    }
    if (d.run !== run) {
      d.run = run;
      d.bot = new Bot(run.flight, { explore: true });
      d.deltas = [];
      d.tasks = [];
      d.seen = null;
      d.skip = 30;
    }
    if (d.skip > 0) d.skip--;
    else d.deltas.push(dt);
    if (run.lesson) {
      rest();
      return;
    }
    const c = run.flight.challenge;
    if (c && !c.lesson) think(run, c, now);
    else if (!c) fly(run, now);
  };
  requestAnimationFrame(frame);
}

const words = () => page.evaluate(() => document.querySelector('.screen.story .words')?.textContent ?? null);
const page_ = () => page.evaluate(() => document.querySelector('.story .page:last-child')?.style.backgroundImage.match(/story-[\w-]+/)?.[0] ?? null);
/** Turns the pages of a story with one press each and checks that every press turns one page. */
const story = async (pictures, turn) => {
  await page.waitForSelector('.screen.story', { timeout: 60000 });
  await wait(900);
  for (const [i, wanted] of pictures.entries()) {
    const now = await page_();
    if (now !== wanted) problem(`story: ${wanted} expected on page ${i + 1}, ${now} shown`);
    await shot(`${wanted}${pictures.indexOf(wanted) === i ? '' : '-more'}`);
    const before = await words();
    await turn();
    await wait(600);
    if (before !== null && (await words()) === before) problem(`story: page ${i + 1} (${wanted}) was not turned`);
  }
  if ((await words()) !== null) problem(`story: still open after ${pictures.at(-1)}`);
};
const lessonStep = () =>
  page.evaluate(() => {
    const lesson = document.querySelector('.lesson');
    return lesson && window.game.run?.lesson ? { step: lesson.querySelectorAll('.dots .on').length, all: lesson.querySelectorAll('.dots i').length } : null;
  });
/** Presses the chosen button with the device in use, as a player would. */
const go = async (device) => {
  if (device === 'keyboard') await page.keyboard.press('Enter');
  else if (device === 'gamepad') await page.evaluate(() => window.driver.button(0));
  else {
    const at = await page.evaluate(() => {
      const button = document.querySelector('.screen.story .ctl:not(.top) button') ?? document.querySelector('.results .go .gold') ?? document.querySelector('.results .go [data-more]') ?? document.querySelector('.screen .btn.gold');
      const r = button?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    });
    if (at) await page.mouse.click(at.x, at.y);
  }
};
/** Through the results and all good news. With `gold` the last press goes on to what comes next. */
const hear = async (device) => {
  const cards = [];
  for (let i = 0; i < 40 && (await page.locator('.results [data-more]').count()); i++) {
    await wait(i === 0 ? 2600 : 900);
    // A button of the gamepad counts a moment later: that may have been the last card already.
    if (!(await page.locator('.results [data-more]').count())) break;
    const card = await page.evaluate(() => document.querySelector('.card-of')?.className.replace(/panel|card-of/g, '').trim() ?? null);
    if (card) {
      if (!cards.includes(card)) await shot(`news-${card}`);
      cards.push(card);
    }
    // The gold button of a card does something else than going on.
    if (device === 'mouse' || device === 'touch') await page.locator('.results [data-more]').click();
    else await go(device);
  }
  await wait(500);
  return cards;
};

await page.goto(address(), { timeout: 180000 });
await ready();
await wait(1500);
await page.evaluate(install, Number(option('think', '0')));
await shot('new-pilot');
await page.fill('input[type=text]', 'Blesk');
await page.locator('.furs button').nth(1).click();
await wait(700);
await page.locator('.screen .btn.gold').first().click();
await story([1, 2, 3, 4].map((n) => `story-intro-${n}`), () => page.keyboard.press('Space'));
await page.evaluate((q) => {
  const { game } = window;
  game.saves.pilot.settings.quality = q;
  game.saves.save();
}, quality);

const began_ = Date.now();
let last = null;
for (const level of levels) {
  const device = deviceOf(level);
  const clicked = Date.now();
  const follows = last ? JOURNEY.indexOf(level) === JOURNEY.indexOf(last) + 1 : level === 'cave';
  if (!follows) {
    // Not the next flight of the journey: straight there, as if everything before it had been flown.
    await page.waitForFunction(() => !window.game.busy, null, { timeout: 180000 });
    await page.evaluate(
      ({ id, before }) => {
        const { game } = window;
        for (const other of before) game.saves.pilot.levels[other] ??= { plays: 1, best: 1, medal: 1, gems: 0, badges: [], secret: false, modes: [], air: 0 };
        if (!game.saves.pilot.seen.includes('library')) game.saves.pilot.seen.push('library');
        game.launch(id);
      },
      { id: level, before: JOURNEY.slice(0, JOURNEY.indexOf(level)) },
    );
  }
  await page.waitForFunction((id) => window.game.run?.id === id && !window.game.busy && !window.game.run.booked, level, { timeout: 180000 });
  const loading = Date.now() - clicked;
  await page.evaluate((name) => {
    window.driver.device = name;
  }, device);
  let lastShot = Date.now() - every + 4000;
  let lessons = 0;
  const tips = new Set();
  const blanks = new Set();
  const bars = new Set();
  let paused = false;
  const began = Date.now();
  for (;;) {
    await wait(250);
    const state = await page.evaluate(() => ({ story: !!document.querySelector('.screen.story'), results: !!document.querySelector('.results'), s: window.game.run?.flight.s, challenge: !!window.game.run?.flight.challenge, tip: document.querySelector('.tip')?.textContent, bar: document.querySelector('.gauge-of')?.className.replace('gauge-of', '').trim().split(' ')[0] ?? null, blank: [...document.querySelectorAll('.hud .key')].find((k) => !k.textContent.trim())?.parentElement.textContent, problems: window.driver.problems.splice(0) }));
    for (const p of state.problems) problem(`${level}: ${p}`);
    if (state.tip !== undefined && !tips.has(state.tip)) {
      tips.add(state.tip);
      if (state.tip.trim().length < 4) problem(`${level}: a tip without words: "${state.tip}"`);
    }
    if (state.blank !== undefined && !blanks.has(state.blank)) {
      blanks.add(state.blank);
      problem(`${level}: an empty key next to "${state.blank}" (${device})`);
    }
    if (state.bar && !bars.has(state.bar) && !state.challenge) {
      bars.add(state.bar);
      await wait(1200);
      await shot(`${level}-${state.bar}`);
    }
    if (state.story || state.results) break;
    const before = await lessonStep();
    if (before) {
      await wait(700);
      if (lessons === 0) await shot(`${level}-lesson`);
      if (device === 'keyboard') await page.keyboard.press('Space');
      else if (device === 'gamepad') await page.evaluate(() => window.driver.button(0));
      else await page.evaluate(() => document.querySelector('.lesson .btn.gold').click());
      await wait(500);
      // Behind a lesson about reading lies the page itself. It has no steps.
      const after = await lessonStep().then((next) => (next?.all ? next : null));
      if (after ? after.step !== before.step + 1 : before.step !== before.all) problem(`${level}: one press moved a lesson from step ${before.step} to ${after?.step ?? 'the end'} of ${before.all} (${device})`);
      if (!after) lessons++;
      continue;
    }
    if (!paused && level === 'cave' && Date.now() - began > 9000 && !state.challenge) {
      paused = true;
      await page.keyboard.press('Escape');
      await wait(400);
      const a = await page.evaluate(() => window.game.run.flight.s);
      await shot('pause');
      await wait(600);
      const b = await page.evaluate(() => window.game.run.flight.s);
      if (a !== b) problem('the flight goes on during a pause');
      await page.keyboard.press('Escape');
      await wait(700);
      if ((await page.evaluate(() => window.game.run.flight.s)) === b) problem('the flight does not go on after a pause');
    }
    if (Date.now() - lastShot > every) {
      lastShot = Date.now();
      await shot(level);
    }
    if (Date.now() - began > 900000) {
      problem(`${level} was not finished in 15 minutes`);
      break;
    }
  }
  const seconds = Math.round((Date.now() - began) / 1000);
  const report = await page.evaluate(() => {
    const { game, driver } = window;
    const list = [...driver.deltas].sort((a, b) => a - b);
    const at = (share) => list[Math.min(list.length - 1, Math.floor(list.length * share))]?.toFixed(1);
    const { info } = game.stage.renderer;
    const { flight } = game.run;
    const result = flight.result();
    return {
      frames: `${list.length} frames, median ${at(0.5)} ms, 95 % under ${at(0.95)} ms, 99 % under ${at(0.99)} ms, longest ${at(1)} ms, over 25 ms: ${((100 * list.filter((v) => v > 25).length) / list.length).toFixed(1)} %`,
      picture: `${game.stage.renderer.domElement.width}x${game.stage.renderer.domElement.height}`,
      memory: `${Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576)} MB heap, ${info.memory.geometries} geometries, ${info.memory.textures} textures, ${info.programs.length} programs`,
      lines: driver.lines.splice(0),
      tasks: driver.tasks.map((t) => `${t.mechanic}:${t.skill}${t.c.wrong ? ` (${t.c.wrong} wrong${t.c.solved ? ', solved together' : ''})` : ''}`),
      result: { points: result.points, share: (result.points / result.par).toFixed(2), medal: result.medal, firstTry: `${result.firstTry}/${result.answers}`, bugs: `${result.bugs}/${result.bugsTotal}`, crashes: result.crashes, stings: result.stings, gems: result.gems, secret: result.secrets.length, air: Math.round(result.air), dust: game.saves.pilot.dust },
    };
  });
  if (level === 'storm' && (await page.locator('.screen.story').count())) {
    await page.evaluate(() => {
      window.driver.device = 'gamepad';
    });
    await story([1, 2, 3, 4].map((n) => `story-outro-${n}`), () => page.evaluate(() => window.driver.button(0)));
    await page.evaluate((name) => {
      window.driver.device = name;
    }, device);
  }
  await page.waitForSelector('.results', { timeout: 60000 });
  const cards = await hear(device);
  await shot(`${level}-results`);
  console.log(`\n${level} with ${device}: loaded in ${(loading / 1000).toFixed(1)} s, played ${seconds} s, ${lessons} lessons`);
  console.log(`  ${report.frames} (${report.picture})`);
  console.log(`  ${report.memory}`);
  console.log(`  ${JSON.stringify(report.result)}`);
  console.log(`  ${report.tasks.join(', ')}`);
  console.log(`  heard: ${report.lines.join(', ')}`);
  console.log(`  good news: ${cards.join(', ') || 'none'}${bars.size ? `; instruments: ${[...bars].join(', ')}` : ''}`);
  if (tips.size) console.log(`  tips: ${[...tips].join(' | ')}`);
  else if (level === 'cave') problem('cave: nobody was told how to steer');
  last = level;
  if (level === levels.at(-1)) break;
  // On through the gold button; the last flight of a chapter ends with a page of the story.
  await go(device);
  await wait(500);
  const chapter = { mine: 'cave', deep: 'pond', castle: 'town', blot: 'library' }[level];
  if (chapter) await story(Array(chapter === 'library' ? 3 : 2).fill(`story-chapter-${chapter}`), () => go(device));
  // After the very first flight the game leads into the library.
  if (level === 'cave') await story([1, 2, 3, 4].map((n) => `story-library-${n}`), () => go(device));
}

// Home, wardrobe, star map; then a reload.
await page.locator('.results .go .btn').first().click();
await wait(700);
if (await page.locator('.screen.story').count()) await page.locator('.story .ctl.top button').click();
await wait(2500);
await pastNews(page);
await shot('home');
const count = () =>
  page.evaluate(() => {
    const { game } = window;
    const { pilot } = game.saves;
    const stars = Object.values(pilot.learn?.skills ?? {}).reduce((sum, s) => sum + s.stars[1] + s.stars[2] + s.stars[3], 0);
    return { dust: pilot.dust, neck: pilot.look.neck, stars, levels: pilot.levels, pilots: game.saves.data.pilots.length, geometries: game.stage.renderer.info.memory.geometries, textures: game.stage.renderer.info.memory.textures };
  });
const before = await count();
await page.locator('.home [data-corner="stars"]').click();
await wait(900);
await shot('stars');
await page.click('[data-back]');
await page.locator('.home [data-corner="wardrobe"]').click();
await wait(700);
await page.getByRole('button', { name: /^Na krk$/ }).click();
await wait(300);
await page.locator('.item').nth(1).click();
await wait(500);
const buy = page.locator('.act .btn.gold');
if (await buy.count()) await buy.click();
else problem(`nothing could be bought with ${before.dust} stardust`);
await wait(1400);
await shot('bought');
await page.click('[data-back]');
await wait(400);
const saved = await count();
await page.reload({ timeout: 180000 });
await ready();
await wait(1500);
const again = await count();
if (again.dust !== saved.dust || again.neck !== saved.neck || again.stars !== before.stars) problem(`progress changed by a reload: ${JSON.stringify({ before, saved, again })}`);
await shot('after-reload');
console.log(`\nafter ${Math.round((Date.now() - began_) / 60000)} minutes: ${before.stars} stars, ${before.dust} stardust; bought ${saved.neck}; ${before.geometries} geometries and ${before.textures} textures on the title screen`);
console.log(`levels ${JSON.stringify(again.levels)}`);
if (missing.size) console.log(`pictures that are not there yet: ${[...missing].join(', ')}`);
console.log(`problems: ${problems}`);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
