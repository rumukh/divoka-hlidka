/**
 * Is the camera calm? Flies whole levels with the bot, frame by frame, and reports places where the
 * camera or the hero moves farther in one frame than any speed of the game allows, or turns abruptly.
 *   node tools/calm.mjs [--levels cave,pond]
 * Needs the same preview server as tools/tour.mjs.
 */
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const levels = option('levels', 'cave,pond,town,storm').split(',');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
await page.goto(option('base', 'http://127.0.0.1:4342/?debug'), { timeout: 180000 });
await ready();
await page.fill('input[type=text]', 'Blesk');
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
await page.evaluate(() => {
  const { game } = window;
  const p = game.saves.pilot;
  p.settings.quality = 'low';
  p.seen.push('intro');
  const done = { plays: 1, best: 1, medal: 1, gems: 0 };
  p.levels = { cave: { ...done }, pond: { ...done }, town: { ...done } };
  game.saves.save();
});
await page.reload({ timeout: 180000 });
await ready();
let total = 0;
for (const level of levels) {
  await page.evaluate((id) => {
    window.game.launch(id);
  }, level);
  await page.waitForFunction((id) => window.game.run?.id === id && !window.game.busy, level, { timeout: 300000 });
  const report = await page.evaluate(async () => {
    const { game, Bot } = window;
    game.paused = true;
    const { flight, show, hud } = game.run;
    const { stage } = game;
    const { camera } = stage;
    const bot = new Bot(flight, { think: 1.4, accuracy: 0.7 });
    flight.source.lessonDue = () => undefined;
    const eye = camera.position.clone();
    const hero = show.hero.root.position.clone();
    const turn = camera.quaternion.clone();
    const jumps = [];
    let most = 0;
    for (let n = 0; !flight.finished && n < 60 * 600; n++) {
      const phase = flight.challenge?.phase ?? 'flight';
      flight.step(bot.next(1 / 60));
      stage.tick(1 / 60);
      for (const e of flight.events.splice(0)) {
        show.handle(e);
        hud.handle(e);
      }
      show.edge = hud.edge;
      show.aside = hud.aside;
      show.update(1 / 60, 0);
      hud.update(n * 16.7);
      const moved = camera.position.distanceTo(eye);
      const flew = show.hero.root.position.distanceTo(hero);
      const angle = (camera.quaternion.angleTo(turn) * 180) / Math.PI;
      most = Math.max(most, moved);
      if (n > 5 && (moved > 2.2 || flew > 4 || angle > 3)) jumps.push({ s: Math.round(flight.s), phase, moved: +moved.toFixed(1), flew: +flew.toFixed(1), angle: +angle.toFixed(1) });
      eye.copy(camera.position);
      hero.copy(show.hero.root.position);
      turn.copy(camera.quaternion);
      if (n % 1200 === 0) await new Promise((r) => setTimeout(r));
    }
    return { jumps, most: +most.toFixed(2) };
  });
  total += report.jumps.length;
  console.log(`${level}: ${report.jumps.length} jumps, camera moves at most ${report.most} units in a frame`);
  for (const j of report.jumps.slice(0, 12)) console.log(`   s=${j.s} (${j.phase}): camera ${j.moved}, hero ${j.flew}, turn ${j.angle}°`);
}
console.log(`${total} jumps`);
await browser.close();
process.exitCode = total > 0 ? 1 : 0;
