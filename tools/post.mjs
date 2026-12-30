/**
 * Walks rounds of world 2 in the real game with four devices in turn (keyboard, mouse, gamepad, touch). The bot decides where to go, but
 * everything it does goes through real events: keys, a pointer, a gamepad, fingers. Every kind of task is answered with every device, some
 * of them wrong at first. On the way a round is paused, broken off, and goes on after a reload.
 *   node tools/post.mjs [prefix] [--rounds oak|all] [--devices keyboard,mouse,gamepad,touch] [--speed 8] [--size 1280x720] [--shots] [--short] [--base url]
 * `--speed 1` is real time and also measures the pictures. Checks: no errors, right numbers on the screen, tasks solved, results booked;
 * without `--short` also other ways to walk, the daily mail, the buttons of the pause, both worlds and a second tab.
 * Needs the same server as tools/play.mjs, with ?debug.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { address, enter, openBrowser, option, ready } from './common.mjs';

const [first] = process.argv.slice(2);
const prefix = !first || first.startsWith('--') ? 'post' : first;
const [width, height] = option('size', '1280x720').split('x').map(Number);
const speed = Number(option('speed', '8'));
const devices = option('devices', 'keyboard,mouse,gamepad,touch').split(',');
const shots = process.argv.includes('--shots');
const MECHANICS = ['pick', 'gates', 'tunnel', 'chain', 'hunt', 'lock'];
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser('--enable-precise-memory-info');
const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true })).newPage();
let problems = 0;
const told = new Set();
/** The same thing is told only once. */
const problem = (text) => {
  if (told.has(text)) return;
  told.add(text);
  problems++;
  console.log('PROBLEM', text);
};
const missing = new Set();
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problem(`console: ${m.text().slice(0, 500)}`));
page.on('pageerror', (e) => problem(String(e.stack ?? e).slice(0, 900)));
page.on('response', (r) => {
  if (r.status() < 400) return;
  // Pictures that are still being painted have a stand-in.
  if (/\/img\/[\w-]+\.webp/.test(r.url())) missing.add(r.url().match(/([\w-]+)\.webp/)[1]);
  else problem(`HTTP ${r.status()} ${r.url()}`);
});
// Edits of others must not load the page anew.
await page.routeWebSocket(/./, () => {});
const wait = (ms) => page.waitForTimeout(ms);
let picture = 0;
const shot = async (name) => shots && page.screenshot({ path: resolve('.captures', `${prefix}-${String(++picture).padStart(2, '0')}-${name}.png`) });

/** Runs in the page: turns what the bot wants into events of a device. */
function install(times) {
  const { game, RoundBot } = window;
  const { input } = game;
  const canvas = document.getElementById('view');
  const d = { device: 'keyboard', on: true, problems: [], solved: [], gaps: [], keys: new Set(), run: null, bot: null, jumps: false, finger: false, cool: 0, task: null, typed: 0, last: 0 };
  window.driver = d;
  const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => (d.device === 'gamepad' ? [pad] : []) });
  const key = (type, code, name = code) => dispatchEvent(new KeyboardEvent(type, { code, key: name, bubbles: true, cancelable: true }));
  const pointer = (type, x, y, more = {}) => (more.target ?? canvas).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, movementX: 4, movementY: 4, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 0, isPrimary: true, ...more }));
  const finger = (type, x, y, id, more = {}) => pointer(type, x, y, { pointerType: 'touch', pointerId: id, ...more });
  const push = (index, down) => {
    pad.buttons[index].pressed = down;
    input.poll();
  };
  const tap = (index) => {
    push(index, true);
    push(index, false);
  };
  let at = [innerWidth / 2, innerHeight / 2];
  let mouse = 0;
  const ACTIONS = { dash: { key: 'Space', button: 0, bit: 1, pad: 0, name: 'jump', finger: 8 }, echo: { key: 'KeyE', button: 2, bit: 2, pad: 2, name: 'throw', finger: 9 }, turbo: { key: 'ShiftLeft', button: 1, bit: 4, pad: 3, name: 'express', finger: 10 } };
  /** Presses or lets go what stands for an action. */
  const set = (action, down) => {
    const a = ACTIONS[action];
    if (d.device === 'keyboard') key(down ? 'keydown' : 'keyup', a.key);
    else if (d.device === 'gamepad') push(a.pad, down);
    else if (d.device === 'touch') finger(down ? 'pointerdown' : 'pointerup', innerWidth - 60, innerHeight - 60, a.finger, { target: document.querySelector(`.ability.${a.name}`) });
    else {
      // The first button comes as an event of its own, every other one only as a movement: so does the browser.
      const before = mouse;
      mouse = down ? mouse | a.bit : mouse & ~a.bit;
      if (down && before === 0) pointer('pointerdown', ...at, { button: a.button, buttons: mouse });
      else if (!down && mouse === 0) pointer('pointerup', ...at, { button: a.button, buttons: 0 });
      else pointer('pointermove', ...at, { button: a.button, buttons: mouse });
    }
  };
  const once = (action) => {
    set(action, true);
    set(action, false);
  };
  const jump = (down) => {
    if (down === d.jumps) return;
    d.jumps = down;
    set('dash', down);
  };
  const keys = (wanted) => {
    for (const code of d.keys) if (!wanted.has(code)) key('keyup', code);
    for (const code of wanted) if (!d.keys.has(code)) key('keydown', code);
    d.keys = wanted;
  };
  const lift = () => {
    if (d.finger) finger('pointerup', 0, 0, 7);
    d.finger = false;
  };
  const steer = (x, y, run) => {
    const { round } = run;
    const { body } = round;
    const n = Math.hypot(x, y);
    if (d.device === 'keyboard') {
      // Eight directions are all that keys can do.
      const turn = Math.round(Math.atan2(x, y) / (Math.PI / 4)) * (Math.PI / 4);
      const go = (v) => (n > 0.2 && Math.abs(v) > 0.3 ? Math.sign(v) : 0);
      const [dx, dy] = [go(Math.sin(turn)), go(Math.cos(turn))];
      keys(new Set([dx < 0 && 'ArrowLeft', dx > 0 && 'ArrowRight', dy > 0 && 'ArrowUp', dy < 0 && 'ArrowDown'].filter(Boolean)));
    } else if (d.device === 'gamepad') {
      pad.axes = [x, -y, 0, 0];
      input.poll();
    } else if (d.device === 'touch') {
      const home = [innerWidth * 0.2, innerHeight * 0.7];
      if (!d.finger) finger('pointerdown', ...home, 7);
      d.finger = true;
      const reach = Math.max(46, Math.min(innerWidth, innerHeight) * 0.11) * 0.98;
      finger('pointermove', home[0] + x * reach, home[1] - y * reach, 7);
    } else {
      const her = run.spot(body.s, body.x, body.y + 0.6);
      let to = her;
      if (n > 0.2 && body.mode === 'climb') to = { x: her.x + (x * 0.3 * innerHeight) / innerWidth, y: her.y - y * 0.2 };
      else if (n > 0.2) {
        // As far away in that direction as it can still be pointed at.
        for (const far of [9, 6, 4, 3, 2.2, 1.5]) {
          to = run.spot(body.s + (y / n) * far, body.x + (x / n) * far, (run.footing ?? body.y) + 0.6);
          if (to.front && to.x > 0.01 && to.x < 0.99 && to.y > 0.01 && to.y < 0.99) break;
        }
      }
      at = [Math.min(0.99, Math.max(0.01, to.x)) * innerWidth, Math.min(0.99, Math.max(0.01, to.y)) * innerHeight];
      pointer('pointermove', ...at, { buttons: mouse });
    }
  };
  const rest = (run) => {
    jump(false);
    keys(new Set());
    lift();
    if (d.device === 'gamepad') steer(0, 0, run);
  };
  d.rest = () => d.run && rest(d.run);

  const place = (run, index) => {
    const p = run.show.answers.optionPosition(index, run.show.hero.root.position.clone());
    if (!p) return null;
    p.project(game.stage.camera);
    return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
  };
  const type = (c, goal) => {
    const next = d.typed < goal.length ? goal[d.typed] : 'ok';
    const all = [...document.querySelectorAll('.pad .keys button')];
    if (all.length < 12) return;
    const wanted = all.find((k, i) => (next === 'ok' ? i === 11 : k.getAttribute('aria-label') === next));
    // An event finds its way to a key that cannot be seen, a child does not.
    if (!wanted.checkVisibility({ opacityProperty: true, visibilityProperty: true })) d.problems.push(`number pad: nobody can see ${next}`);
    if (d.device === 'keyboard') {
      const [code, name] = next === 'ok' ? ['Enter', 'Enter'] : [`Digit${next}`, next];
      key('keydown', code, name);
      key('keyup', code, name);
    } else if (d.device === 'gamepad') {
      const now = document.activeElement;
      if (now !== wanted) {
        if (!all.includes(now)) tap(0);
        else {
          const [a, b] = [now.getBoundingClientRect(), wanted.getBoundingClientRect()];
          tap(Math.abs(b.top - a.top) > 5 ? (b.top > a.top ? 13 : 12) : b.left > a.left ? 15 : 14);
        }
        return;
      }
      tap(0);
    } else {
      // A script can press a covered button, a finger cannot.
      const r = wanted.getBoundingClientRect();
      if (!wanted.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) d.problems.push(`number pad: ${next} is covered`);
      wanted.click();
    }
    d.typed = next === 'ok' ? 0 : d.typed + 1;
    if (next === 'ok') d.cool = d.run.round.time + 0.8;
  };
  const solve = (run) => {
    const { round } = run;
    const c = round.challenge;
    if (!c || c.lesson || c.reading) return rest(run);
    if (d.task !== c) {
      rest(run);
      d.task = c;
      d.typed = 0;
      d.since = round.time;
      d.solved.push({ mechanic: c.task.mechanic, skill: c.task.skill, c });
    }
    if (round.time - d.since > 90) {
      d.problems.push(`${c.task.mechanic} (${c.task.skill}) not solved in 90 s with ${d.device}, ${c.phase}`);
      d.since = Infinity;
      round.strike(c.options.findIndex((o) => o.good && !o.gone));
      return;
    }
    if (c.phase !== 'think' || c.t < 0.4 || round.time < d.cool) {
      if (c.phase !== 'think') rest(run);
      return;
    }
    d.cool = round.time + 0.1;
    const fails = c.wrong < (c.id % 4 === 2 ? 1 : 0) && !c.solved && (c.task.mechanic === 'lock' || c.options.filter((o) => !o.gone).length > 1);
    if (c.task.mechanic === 'lock') return type(c, String(fails ? c.task.answer + 1 : c.task.answer));
    const index = c.options.findIndex((o) => !o.gone && o.good !== fails);
    const o = c.options[index];
    if (!o) return;
    if (d.device === 'touch') {
      const p = place(run, index);
      if (p) finger('pointerdown', ...p, 11), finger('pointerup', ...p, 11);
      d.cool = round.time + 0.6;
    } else if (d.device === 'mouse') {
      const p = place(run, index);
      if (!p) return;
      at = p;
      pointer('pointermove', ...at);
      if (c.target !== index) return;
      once('dash');
      d.cool = round.time + 0.6;
    } else if (c.target === index) {
      rest(run);
      // Every other answer by its number, as far as there is one.
      if (d.device === 'keyboard' && c.id % 2 && index < 4) key('keydown', `Digit${index + 1}`, '+'), key('keyup', `Digit${index + 1}`, '+');
      else once('dash');
      d.cool = round.time + 0.6;
    } else if (c.task.mechanic === 'hunt') {
      const from = c.options[c.target] ?? { x: 0, y: 0 };
      const [dx, dy] = [o.x - from.x, o.y - from.y];
      const off = Math.random() < 0.15;
      if (d.pushed) steer(0, 0, run);
      else if (Math.abs(dy) > 1.5 !== off) steer(0, Math.sign(dy) || 1, run);
      else steer(Math.sign(dx) || 1, 0, run);
      d.pushed = !d.pushed;
    } else {
      steer(Math.max(-1, Math.min(1, (o.x * 0.57 - round.body.x) * 2)), 0, run);
      d.cool = 0;
    }
  };
  /** Before each step of the round, right when the game looks at its devices. */
  const drive = () => {
    const { run } = game.post ?? {};
    if (!run || !d.on || run.round.finished) return;
    const { round } = run;
    if (d.run !== run) Object.assign(d, { run, bot: new RoundBot(round, { explore: true }), task: null, cool: 0, jumps: false, finger: false, way: -1, far: 0, tried: 0, left: 0 });
    if (round.counter.open) {
      solve(run);
      return;
    }
    d.task = null;
    // Whoever does not get something after a few tries runs on without it.
    const { body, way, time } = round;
    if (d.way !== way || body.s > d.far + 2) Object.assign(d, { way, far: body.s, tried: time });
    else if (time - d.tried > 25) {
      const route = d.bot.routes[way];
      const next = route.findIndex((mark, i) => i > d.bot.next[way] && mark.s > body.s + 3);
      if (next >= 0) d.bot.next[way] = next;
      d.tried = time;
      d.left++;
    }
    const want = d.bot.decide();
    steer(want.x, want.y, run);
    if (want.jump) jump(false);
    jump(want.jump || want.hold);
    if (want.throw) once('echo');
    if (want.express) once('turbo');
  };
  const walk = input.walk.bind(input);
  input.walk = (towards) => {
    drive();
    return walk(towards);
  };
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (d.last) d.gaps.push(now - d.last);
    d.last = now;
    // Faster than life: more steps for every picture.
    for (let i = 1; i < times; i++) {
      const { run } = game.post ?? {};
      if (!run || run.paused || run.round.finished || !d.on) return;
      input.poll();
      run.frame(1 / 60, performance.now());
    }
  };
  requestAnimationFrame(frame);
}

/** What the screen says, next to what is true. */
const compare = () =>
  page.evaluate(() => {
    const { run } = window.game.post;
    if (!run || run.round.finished) return [];
    const { round, hud } = run;
    const text = (selector) => hud.root.querySelector(selector)?.textContent.replace(/[\s\u00a0,]/g, '') ?? null;
    const found = [];
    const is = (what, seen, want) => seen !== String(want) && found.push(`${what}: ${seen} on the screen, ${want} in the round`);
    is('nuts', text('.count.nuts'), round.nuts);
    is('letters', text('.count.letters'), `${round.letters}/${round.lettersAll}`);
    is('cones', text('.ability .number'), round.cones);
    is('stamps', String(hud.root.querySelectorAll('.stamps .on').length), round.stamps);
    // Whoever waits in a hollow has no place on the line of progress.
    if (round.way === 0 && !round.busy) is('letterboxes', String(hud.root.querySelectorAll('.track .letterbox.on').length), round.def.stretches.filter(({ stop }) => stop).length - round.ways[0].stops.length);
    for (const node of hud.root.querySelectorAll('.key')) if (node.offsetParent && !node.textContent.trim() && !node.closest('.aim')) found.push(`an empty key in "${node.parentElement.textContent}"`);
    return found;
  });
const state = () =>
  page.evaluate(() => {
    const { run } = window.game.post ?? {};
    const c = run?.round.challenge;
    return { way: run?.round.way, s: Math.round(run?.round.body.s ?? -1), stops: (run?.round.counter.index ?? -1) + (run?.round.busy ? 0 : 1), nuts: run?.round.nuts, letters: run?.round.letters, answers: run?.round.answers, time: run?.round.time, over: !!run?.booked, page: !!document.querySelector('.hud .lesson'), task: c?.phase === 'think' ? c.task.mechanic : null, problems: window.driver.problems.splice(0) };
  });
const use = (device) => page.evaluate((name) => (window.driver.rest(), (window.driver.device = name)), device);
/** One press of a button of the gamepad. Whoever still holds it down lets go first. */
const padPress = async (index) => {
  const set = (down) => page.evaluate(([i, on]) => (navigator.getGamepads()[0].buttons[i].pressed = on), [index, down]);
  await set(false);
  await wait(80);
  await set(true);
  await wait(90);
  await set(false);
};
/** Presses what is chosen on a screen with the device in use. */
const confirm = async (device, selector) => {
  if (device === 'keyboard') await page.keyboard.press('Enter');
  else if (device === 'touch') await page.locator(selector).first().tap();
  else if (device === 'mouse') await page.locator(selector).first().click();
  else await padPress(0);
};
const launch = async (id, options = {}) => {
  await page.evaluate(([round, more]) => {
    const { game } = window;
    window.before = game.post.run;
    void (round === 'daily' ? game.post.launchDaily() : game.post.launchRound(round, more));
  }, [id, options]);
  await page.waitForFunction(() => window.game.post?.run && window.game.post.run !== window.before && !window.game.post.busy, null, { timeout: 180000 });
};
const pilot = () => page.evaluate(() => JSON.parse(JSON.stringify(window.game.saves.pilot.post)));

async function begin() {
  await enter(page, address());
  await page.evaluate(() => {
    const p = window.game.saves.pilot;
    p.seen.push('intro');
    p.world = 2;
    Object.assign(p.settings, { music: 0, sfx: 0, voice: 0 });
    window.game.saves.save();
  });
  await reload();
}
async function reload() {
  await page.reload({ timeout: 180000 });
  await ready(page);
  await page.evaluate(install, speed);
}

/** Pauses and goes on. Nothing may move meanwhile. */
async function pause(device) {
  if (device === 'keyboard') await page.keyboard.press('Escape');
  else if (device === 'gamepad') await padPress(9);
  else await page.locator('.hud .pause')[device === 'touch' ? 'tap' : 'click']();
  await page.waitForSelector('.post-pause', { timeout: 5000 }).catch(() => problem(`${device}: no pause`));
  const { time } = await state();
  await wait(400);
  await shot(`${device}-pause`);
  if ((await state()).time !== time) problem(`${device}: the round goes on during a pause`);
  await confirm(device, '.post-pause .btn.gold');
  await wait(400);
  if ((await state()).time === time) problem(`${device}: the round does not go on after a pause`);
}

/** Walks to the end of the round, or until `stops` stops are done. */
async function walk(device, stops = Infinity) {
  let still = 0;
  let last = -1;
  const seen = new Set();
  for (;;) {
    await wait(200);
    const now = await state();
    for (const text of now.problems) problem(`${device}: ${text}`);
    if (now.over || now.stops >= stops) return now;
    for (const text of await compare()) problem(`${device}: ${text}`);
    if (now.task && !seen.has(now.task)) {
      seen.add(now.task);
      await shot(`${device}-${now.task}`);
    }
    if (now.page) {
      const before = await page.evaluate(() => document.querySelector('.hud .lesson')?.textContent);
      await confirm(device, '.hud .lesson .btn.gold');
      // On a busy computer a press needs a moment until somebody looks.
      await page.waitForFunction((text) => document.querySelector('.hud .lesson')?.textContent !== text, before, { timeout: 3000 }).catch(() => problem(`${device}: a lesson was not turned`));
    }
    if (now.time > 2400) {
      problem(`${device}: still not there after 40 minutes, stands at ${now.s}`);
      return now;
    }
    still = now.time === last ? still + 1 : 0;
    last = now.time;
    if (still > 100) {
      problem(`${device}: nothing moves any more at ${now.s}`);
      return now;
    }
  }
}

await begin();
const wanted = option('rounds', 'oak');
const rounds = wanted === 'all' ? await page.evaluate(() => Object.keys(window.ROUNDS)) : wanted.split(',');
// Every round is open, as if all of them had been walked before.
await page.evaluate((ids) => {
  const { post } = window.game.saves.pilot;
  for (const id of ids) post.rounds[id] ??= { plays: 1, best: 1, medal: 1, stamps: [], letters: 0, lettersAll: 1, badges: [], hollow: false, modes: [], air: 0 };
  window.game.saves.save();
}, await page.evaluate(() => Object.keys(window.ROUNDS)));
const done = Object.fromEntries(MECHANICS.map((m) => [m, new Set()]));
/** Writes down which kinds of tasks have been answered with this device. */
const note = async (device) => {
  for (const mechanic of await page.evaluate(() => window.driver.solved.splice(0).filter(({ c }) => c.phase === 'done').map(({ mechanic: m }) => m))) done[mechanic].add(device);
};

for (const id of rounds) {
  for (const [turn, device] of devices.entries()) {
    const before = await pilot();
    const began = Date.now();
    await use(device);
    await launch(id);
    // One task of each kind, whatever the script asks for.
    await page.evaluate((all) => {
      const { round } = window.game.post.run;
      const { stops } = round.ways[0];
      const asked = new Set(stops.flatMap(({ stop }) => stop.tasks.map((task) => task.mechanic)));
      if (!asked.has('chain') && all.includes('chain')) stops[1] = { ...stops[1], stop: { ...stops[1].stop, tasks: [{ mechanic: 'chain', skills: ['pattern.sequence'] }] } };
    }, MECHANICS);
    await use(device);
    await wait(700);
    await shot(`${device}-start`);
    await pause(device);
    if (turn === 0) {
      // Broken off after the second stop, home, a reload, and on from there.
      const left = await walk(device, 2);
      await note(device);
      await wait(100);
      const { pause: kept } = await pilot();
      if (!kept) problem(`${id}: nothing was kept after stop ${left.stops}`);
      await page.keyboard.press('Escape');
      await page.waitForSelector('.post-pause');
      await page.locator('.post-pause .btn.ghost').click();
      await page.waitForFunction(() => window.game.post.home && !window.game.post.run, null, { timeout: 30000 });
      await reload();
      await use(device);
      await launch(id, { resume: true });
      const now = await state();
      if (kept && (now.nuts < kept.at.nuts || now.letters !== kept.at.letters || now.s < kept.at.s || now.s > kept.at.s + 40)) problem(`${id}: goes on at ${JSON.stringify(now)} instead of ${kept.at.s}, ${kept.at.nuts} nuts, ${kept.at.letters} letters`);
      else console.log(`${id}: broken off after ${left.stops} stops at ${left.s}, goes on at ${now.s} with ${now.nuts} nuts and ${now.letters} letters`);
      await use(device);
    }
    await walk(device);
    await page.waitForFunction(() => window.game.post.run?.booked && !!document.querySelector('#ui > .screen'), null, { timeout: 60000 }).catch(() => problem(`${device}: no results`));
    await wait(900);
    await shot(`${device}-results`);
    const after = await pilot();
    await note(device);
    const gaps = await page.evaluate(() => window.driver.gaps.splice(0));
    const plays = (after.rounds[id]?.plays ?? 0) - (before.rounds[id]?.plays ?? 0);
    if (plays !== 1) problem(`${device}: ${id} was booked ${plays} times`);
    if (after.nuts <= before.nuts) problem(`${device}: no nuts were booked`);
    if (after.pause) problem(`${device}: a finished round still waits`);
    const middle = gaps.sort((a, b) => a - b);
    const { round, left, air } = await page.evaluate(() => ({ round: window.game.post.run.round.result(), left: window.driver.left, air: window.game.post.run.round.air }));
    console.log(`${id} with ${device}: medal ${round.medal}, ${round.points} points, ${round.firstTry}/${round.answers} at the first try, letters ${round.letters}/${round.lettersAll}, stamps ${round.stamps}, ${round.falls} falls, ${round.bumps} bumps, caught ${round.caught}×, gave up ${left} times, ${Math.round(round.seconds)} s in the game (${Math.round(air)} on the move), ${Math.round((Date.now() - began) / 1000)} s here${speed === 1 ? `, a picture every ${middle[Math.floor(middle.length / 2)]?.toFixed(1)} ms, 1 of 100 above ${middle[Math.floor(middle.length * 0.99)]?.toFixed(1)}` : ''}`);
    await page.evaluate(() => window.game.post.goHome());
    await page.waitForFunction(() => window.game.post.home && !window.game.post.run, null, { timeout: 30000 });
  }
}
/** Everything around a round: other ways to walk, the pause and its buttons, both worlds, and a second tab. */
async function corners(id) {
  const running = () => page.evaluate(() => ({ time: window.game.post?.run?.round.time ?? null, mode: window.game.post?.run?.plan.mode, id: window.game.post?.run?.plan.id, sign: !!document.querySelector('.hud .mode-sign'), home: !!window.game.post?.home, screen: document.querySelector('#ui > .screen')?.className ?? null }));
  const home = async () => {
    await page.evaluate(() => window.game.post.goHome());
    await page.waitForFunction(() => window.game.post.home && !window.game.post.run, null, { timeout: 30000 });
  };
  // The daily mail is made of a round that has been walked: here it has to be this one.
  await page.evaluate((only) => {
    window.driver.on = false;
    const { post } = window.game.saves.pilot;
    post.rounds = { [only]: post.rounds[only] };
  }, id);
  for (const mode of ['express', 'night', 'mirror', 'daily']) {
    await launch(mode === 'daily' ? 'daily' : id, { mode });
    await wait(500);
    const now = await running();
    if (!now.sign) problem(`${mode}: no sign at the edge of the picture`);
    if (mode !== 'daily' && now.mode !== mode) problem(`${mode}: walked as ${now.mode}`);
    await wait(2600);
    await shot(`way-${mode}`);
    if (mode !== 'daily') await home();
  }
  // From the pause to the settings and back, then from the start. The daily mail cannot be broken off.
  await page.keyboard.press('Escape');
  await page.waitForSelector('.post-pause');
  if (await page.locator('.post-pause .kept').count()) problem('the daily mail promises to wait');
  await page.locator('.post-pause .btn').nth(2).click();
  await wait(300);
  if (await page.locator('.post-pause').count()) problem('the settings do not open from the pause');
  await page.keyboard.press('Escape');
  await wait(300);
  if (!(await page.locator('.post-pause').count())) problem('no way back from the settings to the pause');
  await page.evaluate(() => (window.before = window.game.post.run));
  await page.locator('.post-pause .btn').nth(1).click();
  await page.waitForFunction(() => window.game.post.run && window.game.post.run !== window.before && !window.game.post.busy, null, { timeout: 120000 });
  if ((await running()).time > 3) problem('"start again" did not begin anew');
  // Another tab has saved: this one goes home and shows the new state.
  const other = await page.context().newPage();
  await other.routeWebSocket(/./, () => {});
  await other.goto(address(), { timeout: 180000 });
  await ready(other);
  await other.evaluate(() => {
    window.game.saves.pilot.post.nuts = 4321;
    window.game.saves.save();
  });
  await other.close();
  await page.bringToFront();
  await page.waitForFunction(() => window.game.post?.home && !window.game.post.run, null, { timeout: 30000 }).catch(() => problem('a save from another tab was not noticed'));
  if ((await pilot()).nuts !== 4321) problem('the save from another tab got lost');
  // To world 1 and back. It is remembered.
  for (const world of [1, 2]) {
    await page.evaluate((to) => window.game.toWorld(to), world);
    await page.waitForFunction((to) => (window.game.post ? 2 : 1) === to && !!document.querySelector('#ui > .screen:not(.loading)'), world, { timeout: 120000 }).catch(() => problem(`world ${world} did not open`));
    await wait(900);
    await shot(`world-${world}`);
    if ((await page.evaluate(() => window.game.saves.pilot.world)) !== world) problem(`world ${world} was not remembered`);
  }
}
if (!process.argv.includes('--short')) await corners(rounds[0]);

for (const [mechanic, by] of Object.entries(done)) {
  const never = devices.filter((device) => !by.has(device));
  if (never.length > 0) problem(`${mechanic} was not asked with ${never.join(', ')}`);
}
if (missing.size > 0) console.log('pictures with a stand-in:', [...missing].join(' '));
console.log(problems === 0 ? 'ok' : `${problems} problems`);
process.exitCode = problems === 0 ? 0 : 1;
await browser.close();
