/**
 * Checks the camera of the tasks: flies every level, opens each challenge with and without a picture,
 * steers the hero to all four extremes, and measures whether the hero or an answer leaves the screen
 * or is hidden behind the card, the help or the number pad.
 *   node tools/framing.mjs [--levels cave,pond] [--sizes 1280x720,1920x1080] [--shots]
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
const levels = option('levels', 'cave,pond,town,storm').split(',');
const sizes = option('sizes', '1280x720,1920x1080,2560x1080,1024x768').split(',').map((s) => s.split('x').map(Number));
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
await page.evaluate((quality) => {
  const { game } = window;
  const p = game.saves.pilot;
  p.settings.quality = quality;
  p.seen.push('intro');
  const done = { plays: 1, best: 1, medal: 1, gems: 0 };
  p.levels = { cave: { ...done }, pond: { ...done }, town: { ...done } };
  game.saves.save();
}, shots ? 'high' : 'low');
await page.reload({ timeout: 180000 });
await ready();
await page.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });

let total = 0;
for (const [width, height] of sizes) {
  await page.setViewportSize({ width, height });
  for (const level of levels) {
    for (const figure of [false, true]) {
      await page.evaluate((id) => {
        window.game.launch(id);
      }, level);
      await page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 300000 });
      const count = await page.evaluate((wantFigure) => {
        const { game, Bot, GENERATORS, SKILL_INFO, Random } = window;
        game.paused = true;
        const { flight } = game.run;
        window.bot = new Bot(flight, { think: 0.2 });
        flight.source.lessonDue = () => undefined;
        let n = 0;
        // The longest text, or a picture, that this mechanic can show.
        flight.source.next = ({ mechanic }) => {
          let best = null;
          for (const [skill, info] of Object.entries(SKILL_INFO)) {
            for (const tier of [1, 2, 3]) {
              if (!info.mechanics[tier].includes(mechanic)) continue;
              const task = GENERATORS[skill](tier, mechanic, new Random(`${skill}${tier}${n}`));
              const size = (task.story?.cs.length ?? 0) + task.prompt.cs.length + (!!task.figure === wantFigure ? 1000 : 0);
              if (!best || size > best.size) best = { size, task };
            }
          }
          n++;
          return best.task;
        };
        return flight.level.sections.reduce((sum, s) => sum + (s.challenges?.length ?? 0), 0);
      }, figure);
      for (let i = 1; i <= count; i++) {
        const found = await page.evaluate(async () => {
          const { game, bot } = window;
          const { run, stage } = game;
          const { flight, show, hud } = run;
          const STEP = 1 / 60;
          const camera = stage.camera;
          const step = (input) => {
            flight.step(input);
            stage.tick(STEP);
            for (const e of flight.events.splice(0)) {
              show.handle(e);
              hud.handle(e);
            }
            show.edge = hud.edge;
            show.aside = hud.aside;
            show.update(STEP, 0);
            hud.update(performance.now());
          };
          while (!flight.challenge && !flight.finished) step(bot.next(STEP));
          const c = flight.challenge;
          if (!c) return null;
          const problems = [];
          const point = show.hero.root.position.clone();
          const onScreen = (p) => {
            p.project(camera);
            return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (0.5 - p.y * 0.5) * innerHeight };
          };
          const panels = () =>
            ['.card', '.help', '.pad'].flatMap((name) => {
              const e = hud.root.querySelector(name);
              return e ? [{ name, r: e.getBoundingClientRect() }] : [];
            });
          const hidden = (p, margin) => panels().find(({ r }) => p.x > r.left - margin && p.x < r.right + margin && p.y > r.top - margin && p.y < r.bottom + margin);
          const none = { x: 0, y: 0, dash: false, echo: false, turbo: false };
          for (let k = 0; k < 110; k++) step({ ...none, echo: k === 60 });
          flight.hint();
          for (const [name, x, y] of [['left', -1, 0], ['right', 1, 0], ['up', 0, 1], ['down', 0, -1], ['rest', 0, 0]]) {
            for (let k = 0; k < 130; k++) step({ ...none, x, y });
            const hero = onScreen(show.hero.root.getWorldPosition(point));
            const say = (what) => problems.push(`${name}: ${what}`);
            if (hero.x < innerWidth * 0.03 || hero.x > innerWidth * 0.97 || hero.y > innerHeight * 0.97 || hero.y < 0) say(`hero outside at ${Math.round(hero.x)},${Math.round(hero.y)}`);
            const over = hidden(hero, 0);
            if (over) say(`hero behind ${over.name}`);
            c.options.forEach((o, index) => {
              if (o.gone) return;
              const at = show.actors.optionPosition(index, point);
              if (!at) return;
              const p = onScreen(at);
              if (p.x < 24 || p.x > innerWidth - 24 || p.y < 24 || p.y > innerHeight - 24) say(`answer ${index + 1} outside at ${Math.round(p.x)},${Math.round(p.y)}`);
              const under = hidden(p, 14);
              if (under) say(`answer ${index + 1} behind ${under.name}`);
            });
          }
          return { mechanic: c.task.mechanic, skill: c.task.skill, zone: flight.level.sections[flight.path.section(flight.s)].zone, boss: !!c.spec.boss, problems };
        });
        if (!found) break;
        if (found.problems.length) {
          total += found.problems.length;
          console.log(`${width}x${height} ${level} ${i} ${found.mechanic} ${found.skill} (${found.zone}${figure ? ', picture' : ''}): ${found.problems.slice(0, 6).join('; ')}${found.problems.length > 6 ? `; ${found.problems.length - 6} more` : ''}`);
        }
        if (shots) {
          await page.evaluate(() => document.querySelectorAll('.toast').forEach((node) => node.remove()));
          await page.waitForTimeout(120);
          await page.screenshot({ path: resolve('.captures', `framing-${level}-${i}-${found.mechanic}${figure ? '-pic' : ''}.png`) });
        }
        // Answer, so that the flight goes on.
        await page.evaluate(() => {
          const { game, bot } = window;
          const { flight, show, hud } = game.run;
          const { id } = flight.challenge;
          for (let n = 0; flight.challenge?.id === id && n < 6000; n++) {
            flight.step(bot.next(1 / 60));
            game.stage.tick(1 / 60);
            for (const e of flight.events.splice(0)) {
              show.handle(e);
              hud.handle(e);
            }
            show.update(1 / 60, 0);
            hud.update(performance.now());
          }
        });
      }
      await page.evaluate(() => {
        window.game.paused = false;
      });
    }
  }
  console.log(`${width}x${height} done, ${total} problems so far`);
}
await browser.close();
process.exitCode = total > 0 ? 1 : 0;
