/**
 * Is the game playable with weak graphics? Windows can draw without a graphics card, on the processor
 * (WARP). That is about as slow as an old laptop. The page is told the name of a common laptop card, so
 * the game starts with the quality it would choose there. A new player starts the game, sees the story
 * and flies through the cave; reported is how smooth that is and what the game does about it.
 *   node tools/slow.mjs [--card "Intel(R) UHD Graphics 620"] [--size 1366x768] [--cpu 1] [--seconds 90]
 *                       [--visits 1] [--level cave] [--real] [--round oak]
 * `--round oak` walks a round of world 2 instead of a flight.
 * `--real` uses the real card under its real name: there nothing should be reduced.
 * `--cpu 3` slows the scripts down as well, `--visits 2` reloads the page and flies again. Uses all
 * cores, so nothing else should run. Needs the same preview server as tools/tour.mjs.
 */
import { chromium } from 'playwright-core';

import { impatient, openAll, option } from './common.mjs';

const args = process.argv.slice(2);
const card = option('card', 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)');
const [width, height] = option('size', '1366x768').split('x').map(Number);
const cpu = Number(option('cpu', '1'));
const seconds = Number(option('seconds', '90'));
const visits = Number(option('visits', '1'));
const level = option('level', 'cave');
const real = args.includes('--real');
const round = option('round', '');

const browser = impatient(await chromium.launch({ channel: 'msedge', headless: true, args: [real ? '--use-angle=d3d11' : '--use-angle=d3d11-warp', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }));
const context = await browser.newContext({ viewport: { width, height } });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 600)));
await page.addInitScript((name) => {
  const get = WebGL2RenderingContext.prototype.getParameter;
  WebGL2RenderingContext.prototype.getParameter = function (key) {
    if (key !== 0x9246) return get.call(this, key);
    window.realCard = get.call(this, key);
    return name || window.realCard;
  };
  window.moments = [];
  const tick = (now) => {
    window.moments.push(now);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, real ? '' : card);
if (cpu > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });

const began = Date.now();
const time = () => `${((Date.now() - began) / 1000).toFixed(0).padStart(4)} s  `;
const report = async (what, span) => {
  const from = await page.evaluate(() => performance.now());
  await page.waitForTimeout(span);
  const r = await page.evaluate((since) => {
    const { game } = window;
    const list = window.moments.filter((t) => t >= since);
    const gaps = list.slice(1).map((t, i) => t - list[i]).sort((a, b) => a - b);
    const { stage } = game;
    const canvas = stage.renderer.domElement;
    return { fps: (gaps.length * 1000) / Math.max(1, (list.at(-1) ?? 0) - (list[0] ?? 0)), slowest: gaps[Math.floor(gaps.length * 0.95)] ?? 0, level: stage.level, scale: stage.scale, size: `${canvas.width}x${canvas.height}`, s: Math.round(game.run?.flight.s ?? game.post?.run?.round.body.s ?? 0) };
  }, from);
  console.log(`${time()}${what.padEnd(9)} ${r.fps.toFixed(0).padStart(3)} fps, 95 % under ${r.slowest.toFixed(0).padStart(4)} ms | ${r.level}, ${r.size}, scale ${r.scale.toFixed(2)}${r.s ? `, at ${r.s}` : ''}`);
  return r.fps;
};

await page.goto(option('base', 'http://127.0.0.1:4342/?debug'), { timeout: 300000 });
const ready = () => page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
await ready();
console.log(`"${real ? 'own name' : card}" is really "${await page.evaluate(() => window.realCard)}", window ${width}x${height}, scripts ${cpu} times slower`);
console.log(`${time()}the title is there`);
await report('naming', 6000);
await page.fill('input[type=text]', 'Blesk');
await page.keyboard.press('Enter');
await page.waitForSelector('.screen.story', { timeout: 60000 });
if (level !== 'cave') await openAll(page);
for (let i = 0; i < 4; i++) {
  await report(`story ${i + 1}`, 4000);
  await page.keyboard.press('Space');
  await page.waitForTimeout(900);
}
if (round) {
  await page.evaluate(() => {
    const p = window.game.saves.pilot;
    p.world = 2;
    if (!p.seen.includes('intro')) p.seen.push('intro');
    for (const id of ['oak', 'brook', 'crowns', 'square', 'roofs', 'station', 'snow', 'cable', 'aurora', 'camp', 'lodge', 'eve']) p.post.rounds[id] ??= { plays: 1, best: 1, medal: 1, stamps: [], letters: 0, lettersAll: 1, badges: [], hollow: false, modes: [], air: 0 };
    window.game.saves.save();
  });
  await page.reload({ timeout: 300000 });
  await ready();
  await report('title 2', 6000);
  await page.evaluate((id) => void window.game.post.launchRound(id), round);
  await page.waitForFunction(() => window.game.post?.run && !window.game.post.busy, null, { timeout: 300000 });
  console.log(`${time()}the round begins`);
  await page.evaluate(() => {
    const { round } = window.game.post.run;
    const step = round.step.bind(round);
    const bot = new window.RoundBot(round, { think: 2 });
    // The bot decides, whatever the devices say.
    window.thinking = 0;
    const walk = () => {
      const t = performance.now();
      let own = 0;
      round.step = (...o) => {
        const u = performance.now();
        step(...o);
        own += performance.now() - u;
      };
      bot.step();
      round.step = walk;
      window.thinking += performance.now() - t - own;
    };
    round.step = walk;
    setInterval(() => document.querySelector('.lesson .btn.gold')?.click(), 1200);
  });
  const all = [];
  for (let t = 0; t < seconds; t += 6) {
    const before = await page.evaluate(() => window.thinking);
    all.push(await report(round, 6000));
    console.log(`        the bot thought for ${(((await page.evaluate(() => window.thinking)) - before) / 60).toFixed(0)} % of that time`);
  }
  console.log(`      ${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(0)} fps on average in the round, ${Math.min(...all).toFixed(0)} at worst`);
}
for (let visit = 1; visit <= (round ? 0 : visits); visit++) {
  if (visit > 1) {
    await page.reload({ timeout: 300000 });
    await ready();
    console.log(`${time()}visit ${visit}: the title is there`);
    await report('title', 4000);
  }
  if (visit > 1 || level !== 'cave') {
    await page.waitForFunction(() => !window.game.busy, null, { timeout: 300000 });
    await page.evaluate((id) => void window.game.launch(id), level);
  }
  await page.waitForFunction((id) => window.game.run?.id === id && !window.game.busy, level, { timeout: 300000 });
  console.log(`${time()}the flight begins`);
  await page.evaluate(() => {
    const { game, Bot } = window;
    let bot = null;
    let flown = null;
    let plan = { x: 0, y: 0 };
    game.input.steer = () => {
      if (!game.run) return { x: 0, y: 0 };
      if (flown !== game.run) {
        flown = game.run;
        bot = new Bot(game.run.flight, { think: 2 });
      }
      plan = bot.next(1 / 60);
      return { x: plan.x, y: plan.y };
    };
    const take = game.input.take.bind(game.input);
    game.input.take = (action) => take(action) || !!plan[action];
    setInterval(() => document.querySelector('.lesson .btn.gold')?.click(), 1200);
  });
  const all = [];
  for (let t = 0; t < seconds; t += 6) all.push(await report(level, 6000));
  console.log(`      visit ${visit}: ${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(0)} fps on average in the flight, ${Math.min(...all).toFixed(0)} at worst`);
}
await browser.close();
