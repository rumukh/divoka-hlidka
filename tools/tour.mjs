/**
 * Flies through whole levels with the bot and photographs every section of the real game.
 *   node tools/tour.mjs <prefix> [--levels cave,pond] [--at 0.35] [--sections 3,4] [--quality high]
 *                       [--size 1280x720] [--hud 0]
 *   node tools/tour.mjs <prefix> --places cave:3020,pond:1700      pictures at places of the path
 * Needs `npx vite build --outDir .captures/dist` and `npx vite preview --outDir .captures/dist --port 4342`.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { begin, launch, levelsOf, openBrowser, option } from './common.mjs';

const args = process.argv.slice(2);
const [width, height] = option('size', '1280x720').split('x').map(Number);
const prefix = args[0]?.startsWith('--') ? 'tour' : (args[0] ?? 'tour');
const places = option('places', '').split(',').filter(Boolean).map((p) => p.split(':'));
const levels = places.length ? [...new Set(places.map(([level]) => level))] : levelsOf('all');
const parts = option('at', '0.35').split(',').map(Number);
const only = option('sections', '').split(',').filter(Boolean).map(Number);
const quality = option('quality', 'high');
const hud = option('hud', '1') !== '0';
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser('--disable-gpu-vsync', '--disable-frame-rate-limit');
const page = await browser.newPage({ viewport: { width, height } });
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !/X3595|X4122|404/.test(m.text()) && console.log(`[${m.type()}]`, m.text().slice(0, 700)));
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));

await begin(page, { quality });

for (const level of levels) {
  await launch(page, level);
  await page.waitForTimeout(900);
  const sections = await page.evaluate((show) => {
    const { game } = window;
    game.paused = true;
    if (!show) game.run.hud.root.style.display = 'none';
    const { flight } = game.run;
    window.bot = new window.Bot(flight, { think: 0.3 });
    // Lessons are not needed here.
    flight.source.lessonDue = () => undefined;
    return flight.level.sections.map((s, i) => ({ zone: s.zone, start: flight.path.starts[i], length: s.length }));
  }, hud);
  const nameOf = (i, part) => `${prefix}-${level}-${String(i).padStart(2, '0')}${parts.length > 1 ? `-${Math.round(part * 100)}` : ''}`;
  const stops = places.length
    ? places.filter(([id]) => id === level).map(([, at]) => ({ goal: Number(at), zone: sections.findLast((s) => s.start <= Number(at)).zone, name: `${prefix}-${level}-${at}` }))
    : sections.flatMap(({ zone, start, length }, i) => (only.length && !only.includes(i) ? [] : parts.map((part) => ({ goal: start + length * part, zone, name: nameOf(i, part) }))));
  for (const stop of stops) {
    {
      const { zone, name } = stop;
      const info = await page.evaluate(async (goal) => {
        const { game, bot } = window;
        const { run, stage } = game;
        const { flight, show, hud: head } = run;
        const step = 1 / 60;
        let nearest = Infinity;
        let n = 0;
        while (flight.s < goal && !flight.finished && n < 60 * 240) {
          flight.step(bot.next(step));
          stage.tick(step);
          for (const e of flight.events.splice(0)) {
            show.handle(e);
            head.handle(e);
          }
          show.update(step, 0);
          const { body } = show.foes;
          if (body?.visible && flight.duel.foe?.mode !== 'charge') nearest = Math.min(nearest, body.position.distanceTo(stage.camera.position));
          n++;
          if (n % 600 === 0) await new Promise((r) => setTimeout(r));
        }
        head.update(performance.now());
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const gl = stage.renderer.getContext();
        const pixel = new Uint8Array(4);
        const times = [];
        for (let k = 0; k < 14; k++) {
          const t = performance.now();
          stage.renderer.info.reset();
          show.render();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          times.push(performance.now() - t);
        }
        times.sort((a, b) => a - b);
        const { calls, triangles } = stage.renderer.info.render;
        return { s: Math.round(flight.s), calls, triangles: Math.round(triangles / 1000), ms: times[4].toFixed(1), task: flight.challenge?.task.mechanic, boss: nearest < Infinity ? ` boss never nearer than ${nearest.toFixed(1)}` : '' };
      }, stop.goal);
      await page.screenshot({ path: resolve('.captures', `${name}.png`) });
      console.log(`${name}  ${zone.padEnd(10)} s=${info.s} calls=${info.calls} tris=${info.triangles}k frame=${info.ms}ms ${info.task ?? ''}${info.boss}`);
    }
  }
}
await browser.close();
