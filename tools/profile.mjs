/**
 * Measures what a frame costs: flies to a place and switches parts of the picture off one by one.
 *   node tools/profile.mjs pond:70 pond:1705 town:1736 [--quality high] [--size 1920x1080]
 * Needs the same preview server as tools/tour.mjs.
 */
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const places = args.filter((a) => /^\w+:\d+$/.test(a)).map((a) => a.split(':'));
const [width, height] = option('size', '1920x1080').split('x').map(Number);
const quality = option('quality', 'high');

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const page = await browser.newPage({ viewport: { width, height } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
await page.goto(option('base', 'http://127.0.0.1:4342/?debug'), { timeout: 180000 });
await ready();
await page.fill('input[type=text]', 'Blesk');
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
await page.evaluate((q) => {
  const { game } = window;
  const p = game.saves.pilot;
  p.settings.quality = q;
  p.seen.push('intro');
  const done = { plays: 1, best: 1, medal: 1, gems: 0 };
  p.levels = { cave: { ...done }, pond: { ...done }, town: { ...done } };
  game.saves.save();
}, quality);
await page.reload({ timeout: 180000 });
await ready();

for (const [level, goal] of places) {
  await page.evaluate((id) => {
    window.game.launch(id);
  }, level);
  await page.waitForFunction(() => window.game.run && !window.game.busy, null, { timeout: 300000 });
  const rows = await page.evaluate(async (at) => {
    const { game, Bot } = window;
    game.paused = true;
    const { flight, show } = game.run;
    const { stage } = game;
    // Stops the game's own drawing, which would be counted too.
    const { run } = game;
    game.run = null;
    const bot = new Bot(flight, { think: 0.3 });
    flight.source.lessonDue = () => undefined;
    for (let n = 0; flight.s < at && !flight.finished; n++) {
      flight.step(bot.next(1 / 60));
      stage.tick(1 / 60);
      for (const e of flight.events.splice(0)) show.handle(e);
      show.update(1 / 60, 0);
      if (n % 400 === 0) await new Promise((r) => setTimeout(r));
    }
    const gl = stage.renderer.getContext();
    const pixel = new Uint8Array(4);
    const measure = async (name) => {
      const cpu = [];
      const all = [];
      for (let k = 0; k < 40; k++) {
        const t = performance.now();
        stage.renderer.info.reset();
        show.render();
        cpu.push(performance.now() - t);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        all.push(performance.now() - t);
        if (k % 10 === 9) await new Promise((r) => setTimeout(r));
      }
      const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
      const { calls, triangles } = stage.renderer.info.render;
      return { name, ms: middle(all).toFixed(1), cpu: middle(cpu).toFixed(1), calls, kTris: Math.round(triangles / 1000) };
    };
    const out = [];
    await measure('warm up');
    out.push(await measure('everything'));
    const { scenery } = show;
    const before = scenery.before;
    scenery.before = undefined;
    out.push(await measure('no mirror'));
    scenery.before = before;
    const q = stage.quality;
    stage.quality = { ...q, shadows: false };
    out.push(await measure('no shadows'));
    stage.quality = q;
    for (const [name, object] of [
      ['no hero', show.hero.root],
      ['no actors', show.actors.group],
      ['no scenery', scenery.group],
    ]) {
      const { visible } = object;
      object.visible = false;
      out.push(await measure(name));
      object.visible = visible;
    }
    const size = [stage.renderer.domElement.width, stage.renderer.domElement.height];
    game.run = run;
    out.push({ name: `canvas ${size.join('x')}`, ms: '', cpu: '', calls: '', kTris: '' });
    return out;
  }, Number(goal));
  console.log(`\n${level} at ${goal}, quality ${quality}`);
  for (const r of rows) console.log(`  ${r.name.padEnd(20)} ${String(r.ms).padStart(6)} ms  cpu ${String(r.cpu).padStart(5)}  calls ${String(r.calls).padStart(5)}  ${String(r.kTris).padStart(5)}k`);
}
await browser.close();
