/**
 * Plays the whole world in real time through the real controls: a new pilot, the story, four levels
 * with four devices (keyboard, mouse, gamepad, touch), lessons, number pads, results, the finale, the
 * wardrobe and a reload. Some answers are wrong on purpose. Reports errors, frame times and memory and
 * saves pictures on the way.
 *   node tools/play.mjs [prefix] [--quality high] [--size 1920x1080] [--every 12] [--levels cave,pond]
 * Takes about a quarter of an hour. Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const [width, height] = option('size', '1920x1080').split('x').map(Number);
const prefix = args[0]?.startsWith('--') || !args[0] ? 'play' : args[0];
const quality = option('quality', 'high');
const every = Number(option('every', '12')) * 1000;
const levels = option('levels', 'cave,pond,town,storm').split(',');
const DEVICES = { cave: 'keyboard', pond: 'mouse', town: 'gamepad', storm: 'touch' };
mkdirSync('.captures', { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-precise-memory-info'],
});
const page = await browser.newPage({ viewport: { width, height } });
let problems = 0;
const problem = (text) => {
  problems++;
  console.log('PROBLEM', text);
};
page.on('console', (m) => m.type() === 'error' && problem(`console: ${m.text().slice(0, 500)}`));
page.on('response', (r) => r.status() >= 400 && problem(`HTTP ${r.status()} ${r.url()}`));
page.on('pageerror', (e) => problem(String(e.stack ?? e).slice(0, 900)));
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
const wait = (ms) => page.waitForTimeout(ms);
let picture = 0;
const shot = async (name) => {
  await page.evaluate(() => {
    if (window.driver) window.driver.skip = 12;
  });
  await page.screenshot({ path: resolve('.captures', `${prefix}-${String(++picture).padStart(2, '0')}-${name}.png`) });
};

/** Runs in the page: turns the plans of the test bot into events of a real device. */
function install() {
  const { game, Bot } = window;
  const canvas = document.getElementById('view');
  const d = {
    device: 'keyboard',
    deltas: [],
    skip: 0,
    tasks: [],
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
    if (c.phase !== 'think' || c.t < 0.9 || now < d.cool) {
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
      d.bot = new Bot(run.flight);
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

const page_ = () =>
  page.evaluate(() => {
    const last = document.querySelector('.story .page:last-child');
    return last ? last.style.backgroundImage.match(/story-[a-z]+-\d/)?.[0] : null;
  });
/** Turns the pages of a story with one press each and checks that every press turns one page. */
const story = async (name, turn) => {
  await page.waitForSelector('.screen.story', { timeout: 60000 });
  await wait(900);
  for (let i = 1; i <= 4; i++) {
    const now = await page_();
    if (now !== `story-${name}-${i}`) problem(`${name}: page ${i} expected, ${now} shown`);
    await shot(`story-${name}-${i}`);
    await turn();
    await wait(600);
  }
  if ((await page_()) !== null) problem(`${name}: still open after the last page`);
};
const lessonStep = () =>
  page.evaluate(() => {
    const lesson = document.querySelector('.lesson');
    return lesson && window.game.run?.lesson ? { step: lesson.querySelectorAll('.dots .on').length, all: lesson.querySelectorAll('.dots i').length } : null;
  });

await page.goto(option('base', 'http://127.0.0.1:4342/?debug'), { timeout: 180000 });
await ready();
await wait(1500);
await page.evaluate(install);
await shot('new-pilot');
await page.fill('input[type=text]', 'Blesk');
await page.locator('.furs button').nth(1).click();
await wait(700);
await page.locator('.screen .btn.gold').first().click();
await story('intro', () => page.keyboard.press('Space'));
await page.evaluate((q) => {
  const { game } = window;
  game.saves.pilot.settings.quality = q;
  game.saves.save();
}, quality);

const started = Date.now();
for (const level of levels) {
  const device = DEVICES[level];
  const clicked = Date.now();
  if (level !== levels[0] || level !== 'cave') {
    // The next level is started from the results; anything else through the map.
    const next = page.locator('.results .btn.gold');
    if (await next.count()) await next.click();
    else {
      // The story has opened the cave by itself.
      await page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 180000 });
      await page.evaluate((id) => {
        const { game } = window;
        for (const before of ['cave', 'pond', 'town']) if (before !== id) game.saves.pilot.levels[before] ??= { plays: 1, best: 1, medal: 1, gems: 0 };
        game.launch(id);
      }, level);
    }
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
  let paused = false;
  const began = Date.now();
  for (;;) {
    await wait(250);
    const state = await page.evaluate(() => ({ story: !!document.querySelector('.screen.story'), results: !!document.querySelector('.results'), s: window.game.run?.flight.s, challenge: !!window.game.run?.flight.challenge, tip: document.querySelector('.tip')?.textContent, blank: [...document.querySelectorAll('.hud .key')].find((k) => !k.textContent.trim())?.parentElement.textContent, problems: window.driver.problems.splice(0) }));
    for (const p of state.problems) problem(`${level}: ${p}`);
    if (state.tip !== undefined && !tips.has(state.tip)) {
      tips.add(state.tip);
      if (state.tip.trim().length < 4) problem(`${level}: a tip without words: "${state.tip}"`);
    }
    if (state.blank !== undefined && !blanks.has(state.blank)) {
      blanks.add(state.blank);
      problem(`${level}: an empty key next to "${state.blank}" (${device})`);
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
      const after = await lessonStep();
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
    if (Date.now() - began > 600000) {
      problem(`${level} was not finished in 10 minutes`);
      break;
    }
  }
  const seconds = Math.round((Date.now() - began) / 1000);
  if (level === 'storm' && (await page.locator('.screen.story').count())) {
    await page.evaluate(() => {
      window.driver.device = 'gamepad';
    });
    await story('outro', () => page.evaluate(() => window.driver.button(0)));
  }
  await page.waitForSelector('.results', { timeout: 60000 });
  await wait(2800);
  await shot(`${level}-results`);
  const report = await page.evaluate(() => {
    const { game, driver } = window;
    const list = [...driver.deltas].sort((a, b) => a - b);
    const at = (share) => list[Math.min(list.length - 1, Math.floor(list.length * share))]?.toFixed(1);
    const { info } = game.stage.renderer;
    const result = game.run.flight.result();
    return {
      frames: `${list.length} frames, median ${at(0.5)} ms, 95 % under ${at(0.95)} ms, 99 % under ${at(0.99)} ms, longest ${at(1)} ms, over 25 ms: ${((100 * list.filter((v) => v > 25).length) / list.length).toFixed(1)} %`,
      picture: `${game.stage.renderer.domElement.width}x${game.stage.renderer.domElement.height}`,
      memory: `${Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576)} MB heap, ${info.memory.geometries} geometries, ${info.memory.textures} textures, ${info.programs.length} programs`,
      tasks: driver.tasks.map((t) => `${t.mechanic}:${t.skill}${t.c.wrong ? ` (${t.c.wrong} wrong${t.c.solved ? ', solved together' : ''})` : ''}`),
      result: { points: result.points, share: (result.points / result.par).toFixed(2), medal: result.medal, firstTry: `${result.firstTry}/${result.answers}`, bugs: `${result.bugs}/${result.bugsTotal}`, crashes: result.crashes, dust: game.saves.pilot.dust },
    };
  });
  console.log(`\n${level} with ${device}: loaded in ${(loading / 1000).toFixed(1)} s, played ${seconds} s, ${lessons} lessons`);
  console.log(`  ${report.frames} (${report.picture})`);
  console.log(`  ${report.memory}`);
  console.log(`  ${JSON.stringify(report.result)}`);
  console.log(`  ${report.tasks.join(', ')}`);
  if (tips.size) console.log(`  tips: ${[...tips].join(' | ')}`);
  else if (level === 'cave') problem('cave: nobody was told how to steer');
}

// Home, wardrobe, star map; then a reload.
await page.locator('.results .btn.ghost').first().click();
await wait(2500);
await shot('home');
const before = await page.evaluate(() => {
  const { game } = window;
  return { dust: game.saves.pilot.dust, stars: game.starCount(), geometries: game.stage.renderer.info.memory.geometries, textures: game.stage.renderer.info.memory.textures };
});
await page.getByRole('button', { name: /Hvězdná mapa/ }).click();
await wait(900);
await shot('stars');
await page.click('[data-back]');
await page.getByRole('button', { name: /Šatna/ }).click();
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
const saved = await page.evaluate(() => ({ dust: window.game.saves.pilot.dust, neck: window.game.saves.pilot.look.neck }));
await page.reload({ timeout: 180000 });
await ready();
await wait(1500);
const again = await page.evaluate(() => ({ dust: window.game.saves.pilot.dust, neck: window.game.saves.pilot.look.neck, stars: window.game.starCount(), levels: window.game.saves.pilot.levels, pilots: window.game.saves.data.pilots.length }));
if (again.dust !== saved.dust || again.neck !== saved.neck || again.stars !== before.stars) problem(`progress changed by a reload: ${JSON.stringify({ before, saved, again })}`);
await shot('after-reload');
console.log(`\nafter ${Math.round((Date.now() - started) / 60000)} minutes: ${before.stars} stars, ${before.dust} stardust; bought ${saved.neck}; ${before.geometries} geometries and ${before.textures} textures on the title screen`);
console.log(`levels ${JSON.stringify(again.levels)}`);
console.log(`problems: ${problems}`);
await browser.close();
process.exitCode = problems > 0 ? 1 : 0;
