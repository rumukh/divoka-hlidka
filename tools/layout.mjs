/**
 * Checks the layout of the task cards: opens tasks of every skill, tier and mechanic with all their
 * hints and the solution, and measures whether anything overlaps, leaves the screen or is cut off.
 *   node tools/layout.mjs [--seeds 6] [--sizes 1280x720,1920x1080] [--lang cs] [--shots]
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
const seeds = Number(option('seeds', '6'));
const sizes = option('sizes', '1280x720,1366x768,1920x1080,2560x1080,1024x768').split(',').map((s) => s.split('x').map(Number));
const language = option('lang', 'cs');
const shots = args.includes('--shots');
mkdirSync('.captures', { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
await page.goto(option('base', 'http://127.0.0.1:4342/?debug'), { timeout: 180000 });
await ready();
await page.fill('input[type=text]', 'Blesk');
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
await page.evaluate((lang) => {
  const { game } = window;
  game.saves.pilot.settings.quality = 'low';
  game.saves.pilot.settings.lang = lang;
  game.saves.pilot.seen.push('intro');
  game.saves.save();
}, language);
await page.reload({ timeout: 180000 });
await ready();
await page.evaluate(() => {
  window.game.launch('cave');
});
await page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 300000 });
await page.evaluate(() => {
  const { game, Bot } = window;
  game.paused = true;
  const { flight, hud } = game.run;
  flight.source.lessonDue = () => undefined;
  const bot = new Bot(flight, { think: 9 });
  while (!flight.challenge) {
    flight.step(bot.next(1 / 60));
    flight.events.length = 0;
  }
  hud.update(performance.now());
  // Animations would disturb the measuring.
  const style = document.createElement('style');
  style.textContent = '* { animation: none !important; transition: none !important; }';
  document.head.append(style);
});

let total = 0;
for (const [width, height] of sizes) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(400);
  const found = await page.evaluate(
    ({ count }) => {
      const { game, GENERATORS, SKILL_INFO, Random } = window;
      const { flight, hud } = game.run;
      const c = flight.challenge;
      const W = innerWidth;
      const H = innerHeight;
      const problems = new Map();
      let states = 0;
      const box = (selector) => {
        const e = hud.root.querySelector(selector);
        return e ? { e, r: e.getBoundingClientRect() } : null;
      };
      const overlap = (a, b) => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2;
      for (const [skill, info] of Object.entries(SKILL_INFO)) {
        for (const tier of [1, 2, 3]) {
          for (const mechanic of info.mechanics[tier]) {
            for (let seed = 0; seed < count; seed++) {
              const task = GENERATORS[skill](tier, mechanic, new Random(`${skill}${tier}${mechanic}${seed}`));
              c.task = task;
              c.row = 0;
              c.hints = 0;
              c.wrong = 0;
              c.solved = false;
              c.lastWrong = -1;
              hud.board.openTask(c);
              const check = (state) => {
                states++;
                const note = (what, by) => {
                  const key = `${what} | ${mechanic}${task.figure ? ` with ${task.figure.kind}` : ''} | ${state}`;
                  const old = problems.get(key) ?? { n: 0, worst: 0, example: '' };
                  old.n++;
                  if (by >= old.worst) {
                    old.worst = Math.round(by);
                    old.example = `${skill} ${tier} seed ${seed}`;
                  }
                  problems.set(key, old);
                };
                const card = box('.card');
                const help = box('.help');
                const pad = box('.pad');
                const helpers = box('.helpers');
                const pause = box('.corner button');
                for (const [name, b] of Object.entries({ card, help, pad, helpers })) {
                  if (!b) continue;
                  const out = Math.max(-b.r.left, -b.r.top, b.r.right - W, b.r.bottom - H);
                  if (out > 1) note(`${name} leaves the screen`, out);
                  const cut = Math.max(b.e.scrollHeight - b.e.clientHeight, b.e.scrollWidth - b.e.clientWidth);
                  if (cut > 3) note(`${name} is cut off`, cut);
                }
                for (const [name, a, b] of [['help over card', help, card], ['help over pad', help, pad], ['pad over card', pad, card], ['help over helpers', help, helpers], ['helpers over pause', helpers, pause], ['card over pause', card, pause], ['pad over helpers', pad, helpers]]) if (a && b && overlap(a, b)) note(name, 1);
                // The camera needs the lower half of the picture for the actors and the hero.
                if (hud.edge !== null && hud.edge < 0.12) note('card leaves too little room', (0.12 - hud.edge) * 50);
              };
              check('task');
              task.hints.forEach((_, i) => {
                hud.board.showHint(i);
                check(`hint ${i + 1}`);
              });
              c.lastWrong = 0;
              hud.board.showSolution();
              check('solution');
            }
          }
        }
      }
      hud.board.closeTask();
      return { states, problems: [...problems].map(([key, p]) => `${key} | ${p.n}x, worst ${p.worst}px, ${p.example}`) };
    },
    { count: seeds },
  );
  console.log(`\n${width}x${height}: ${found.states} states, ${found.problems.length} kinds of problems`);
  for (const p of found.problems.slice(0, 40)) console.log('  ', p);
  total += found.problems.length;
}

if (shots) {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const [skill, tier, mechanic] of [['data.chart', 3, 'pick'], ['geometry.grid', 3, 'lock'], ['geometry.cubes', 3, 'lock'], ['units.time', 1, 'pick'], ['data.chart', 2, 'lock'], ['parts.of', 3, 'pick']]) {
    await page.evaluate(
      ([s, t, m]) => {
        const { game, GENERATORS, Random } = window;
        const { flight, hud } = game.run;
        const c = flight.challenge;
        c.task = GENERATORS[s](t, m, new Random('shot'));
        hud.board.openTask(c);
        c.lastWrong = 0;
        hud.board.showSolution();
      },
      [skill, tier, mechanic],
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve('.captures', `layout-${skill}-${tier}-${mechanic}.png`) });
  }
}
await browser.close();
process.exitCode = total > 0 ? 1 : 0;
