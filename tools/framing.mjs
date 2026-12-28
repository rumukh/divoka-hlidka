/**
 * Checks the camera of the tasks: flies every level, opens each challenge with and without a picture, with
 * the longest words and with the most words, steers the hero to all four extremes, and measures whether the
 * hero or a part of an answer leaves the screen or is hidden behind the card, the help or the number pad.
 *   node tools/framing.mjs [--levels cave,pond] [--sizes 1280x720,1920x1080] [--with text,picture,words,crowd] [--shots]
 * Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { begin, launch, levelsOf, openBrowser, option } from './common.mjs';

const args = process.argv.slice(2);
const levels = levelsOf('all');
const sizes = option('sizes', '1280x720,1920x1080,2560x1080,1024x768,844x390').split(',').map((s) => s.split('x').map(Number));
const kinds = option('with', 'text,picture,words,crowd').split(',');
const shots = args.includes('--shots');
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));
await begin(page, { quality: shots ? 'high' : 'low' });
await page.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });

let total = 0;
for (const [width, height] of sizes) {
  await page.setViewportSize({ width, height });
  for (const level of levels) {
    for (const kind of kinds) {
      await launch(page, level);
      const count = await page.evaluate((want) => {
        const { game, Bot, GENERATORS, SKILL_INFO, Random } = window;
        game.paused = true;
        const { flight } = game.run;
        window.bot = new Bot(flight, { think: 0.2 });
        flight.source.lessonDue = () => undefined;
        let n = 0;
        const words = want === 'words' || want === 'crowd';
        const sizeOf = (task) => {
          if (!words) return (task.story?.cs.length ?? 0) + task.prompt.cs.length + (!!task.figure === (want === 'picture') ? 1000 : 0);
          // Pages have only letters on their lanterns.
          const letters = (!task.page && task.options ? task.options : []).map(({ label }) => label.length);
          return (want === 'crowd' ? letters.length * 10000 : 0) + Math.max(0, ...letters) * 100 + letters.reduce((a, b) => a + b, 0);
        };
        const found = {};
        // The longest text, a picture, the longest words or the most words that this mechanic can show.
        flight.source.next = ({ mechanic }) => {
          let best = words ? found[mechanic] : null;
          if (!best) {
            for (const [skill, info] of Object.entries(SKILL_INFO)) {
              for (const tier of [1, 2, 3]) {
                if (!info.mechanics[tier].includes(mechanic)) continue;
                for (let i = 0; i < (words ? 160 : 1); i++) {
                  const task = GENERATORS[skill](tier, mechanic, new Random(`${skill}${tier}${n}${i || ''}`));
                  const size = sizeOf(task);
                  if (!best || size > best.size) best = { size, task };
                }
              }
            }
            found[mechanic] = best;
          }
          n++;
          return best.task;
        };
        return flight.level.sections.reduce((sum, s) => sum + (s.challenges?.length ?? 0), 0);
      }, kind);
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
            show.cover = hud.cover;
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
          /** Where the writing of an answer is: its plate always faces the camera. */
          const plate = (index) => {
            const target = show.actors.active[index];
            const mesh = target?.skin ?? target?.lantern.sign;
            if (!mesh) return null;
            const { uFill, uAspect } = mesh.material.uniforms;
            const [w, h] = target.skin ? [uFill.value * uAspect.value * 3.42, uFill.value * 3.42] : [0.5, 0.5];
            mesh.updateWorldMatrix(true, false);
            const [a, b] = [[-w, h], [w, -h]].map(([x, y]) => onScreen(point.set(x, y, 0).applyMatrix4(mesh.matrixWorld)));
            return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
          };
          const none = { x: 0, y: 0, dash: false, echo: false, turbo: false };
          for (let k = 0; k < 110; k++) step({ ...none, echo: k === 60 });
          for (const [name, x, y, help] of [['left', -1, 0], ['right', 1, 0], ['up', 0, 1], ['down', 0, -1], ['rest', 0, 0], ['left', -1, 0, true], ['right', 1, 0, true], ['up', 0, 1, true], ['down', 0, -1, true], ['rest', 0, 0, true]]) {
            if (help && name === 'left') flight.hint();
            for (let k = 0; k < 130; k++) step({ ...none, x, y });
            const hero = onScreen(show.hero.root.getWorldPosition(point));
            const say = (what) => problems.push(`${name}${help ? ' with a hint' : ''}: ${what}`);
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
              const r = plate(index);
              if (!r || r.right - r.left < 1) return;
              // Up to a twentieth of a plate is only its edge.
              const part = (box) => (Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left)) * Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top))) / ((r.right - r.left) * (r.bottom - r.top));
              const inside = part({ left: 0, right: innerWidth, top: 0, bottom: innerHeight });
              if (inside < 0.95) say(`"${o.label}" ${Math.round((1 - inside) * 100)} % outside`);
              for (const { name: panel, r: box } of panels()) if (part(box) > 0.05) say(`"${o.label}" ${Math.round(part(box) * 100)} % behind ${panel}`);
              for (let other = 0; other < index; other++) {
                const box = c.options[other].gone ? null : plate(other);
                if (box && part(box) > 0.05) say(`"${o.label}" and "${c.options[other].label}" cover each other, ${Math.round(part(box) * 100)} %`);
              }
            });
          }
          return { mechanic: c.task.mechanic, skill: c.task.skill, zone: flight.level.sections[flight.path.section(flight.s)].zone, boss: !!c.spec.boss, problems };
        });
        if (!found) break;
        if (found.problems.length) {
          total += found.problems.length;
          console.log(`${width}x${height} ${level} ${i} ${found.mechanic} ${found.skill} (${found.zone}, ${kind}): ${found.problems.slice(0, 6).join('; ')}${found.problems.length > 6 ? `; ${found.problems.length - 6} more` : ''}`);
        }
        if (shots) {
          await page.evaluate(() => document.querySelectorAll('.toast').forEach((node) => node.remove()));
          await page.waitForTimeout(120);
          await page.screenshot({ path: resolve('.captures', `framing-${level}-${i}-${found.mechanic}-${kind}.png`) });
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
