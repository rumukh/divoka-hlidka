/**
 * Can every answer be read all the time? Opens every task of the levels, lets the hero wander around for
 * a while and counts which part of the writing on each answer is visible, and what hides the rest.
 *   node tools/visible.mjs [--levels cave,pond] [--limit 0.93] [--shots prefix] [--seed 1] [--size 844x390]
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
const limit = Number(option('limit', '0.93'));
const shots = option('shots', '');
const seed = Number(option('seed', '1'));
mkdirSync('.captures', { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const [width, height] = option('size', '1280x720').split('x').map(Number);
const page = await browser.newPage({ viewport: { width, height } });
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
  p.settings.quality = 'high';
  p.seen.push('intro');
  const done = { plays: 1, best: 1, medal: 1, gems: 0 };
  p.levels = { cave: { ...done }, pond: { ...done }, town: { ...done } };
  game.saves.save();
});
await page.reload({ timeout: 180000 });
await ready();
await page.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });

/** Runs in the page once for each level. */
function install() {
  const { game, Bot } = window;
  const { run, stage } = game;
  const { flight, show, hud } = run;
  const { renderer, camera } = stage;
  const STEP = 1 / 60;
  const W = 960;
  const H = 540;
  const Target = stage.post.blurred.constructor;
  const target = new Target(W, H, { depthBuffer: true });
  const pixels = new Uint8Array(W * H * 4);
  const Scene = show.scene.constructor;
  const bot = new Bot(flight, { think: 0.1 });
  flight.source.lessonDue = () => undefined;
  const none = { x: 0, y: 0, dash: false, echo: false, turbo: false };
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
  const signs = () =>
    show.actors.active.map((t) => {
      const gate = t.skin;
      return { mesh: gate ?? t.lantern.sign, gate: !!gate };
    });
  const flat = (mesh, gate, id) => {
    const Material = mesh.material.constructor;
    const u = mesh.material.uniforms;
    const material = new Material({
      uniforms: { tMap: { value: u.tMap.value }, uId: { value: id / 255 }, uAspect: { value: gate ? u.uAspect.value : 1 }, uFill: { value: gate ? u.uFill.value : 0 } },
      vertexShader: 'varying vec2 vT; varying vec2 vP; void main() { vT = uv; vP = position.xy / 3.42; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vT; varying vec2 vP; uniform sampler2D tMap; uniform float uId, uAspect, uFill;
        void main() {
          vec2 q = vT;
          if (uFill > 0.0) { vec2 t = vP / uFill; t.x /= uAspect; if (abs(t.x) > 1.0 || abs(t.y) > 1.0) discard; q = t * 0.5 + 0.5; }
          if (texture2D(tMap, q).a < 0.5) discard;
          gl_FragColor = vec4(uId, 0.0, 0.0, 1.0);
        }`,
      side: 2,
      depthWrite: false,
    });
    const copy = new mesh.constructor(mesh.geometry, material);
    copy.matrixAutoUpdate = copy.matrixWorldAutoUpdate = false;
    copy.matrixWorld.copy(mesh.matrixWorld);
    copy.frustumCulled = false;
    return copy;
  };
  const count = (n) => {
    renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels);
    const out = new Array(n).fill(0);
    for (let i = 0; i < pixels.length; i += 4) {
      const id = Math.round(pixels[i] / 20) - 1;
      if (id >= 0 && id < n && pixels[i + 3] > 0) out[id]++;
    }
    return out;
  };
  const measure = () => {
    const c = flight.challenge;
    if (!c) return null;
    show.scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const list = signs();
    const ids = new Scene();
    ids.matrixWorldAutoUpdate = false;
    list.forEach(({ mesh, gate }, i) => !c.options[i]?.gone && ids.add(flat(mesh, gate, (i + 1) * 20)));
    const auto = renderer.autoClear;
    const seen = list.map(({ mesh }) => mesh.visible);
    const draw = (hide) => {
      const before = hide.map((o) => o.visible);
      for (const o of hide) o.visible = false;
      for (const { mesh } of list) mesh.visible = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = false;
      renderer.clear(true, true, true);
      renderer.render(show.scene, camera);
      renderer.clear(true, false, false);
      renderer.render(ids, camera);
      hide.forEach((o, i) => (o.visible = before[i]));
      return count(list.length);
    };
    const all = draw([]);
    renderer.clear(true, true, true);
    renderer.render(ids, camera);
    const full = count(list.length);
    // An answer that shares its lantern with another one, or has none, is not in the picture at all.
    const there = (i) => full[i] > 0 && show.actors.active[i].root.visible;
    const share = all.map((n, i) => (c.options[i]?.gone ? 1 : there(i) ? n / full[i] : 0));
    const worst = Math.min(1, ...share);
    let by = '';
    if (!there(share.indexOf(worst)) && worst === 0) by = 'nothing, it is missing';
    else if (worst < 0.97) {
      const i = share.indexOf(worst);
      const gain = (hide) => draw(hide)[i] / full[i] - worst;
      const parts = [['hero', [show.hero.root]], ['Jiskra', [show.jiskra.root]], ['scenery', [show.scenery.group]], ['trails', show.tips.concat(show.comet).map((r) => r.mesh)]];
      const found = parts.map(([name, hide]) => [name, gain(hide)]).sort((a, b) => b[1] - a[1])[0];
      by = found[1] > 0.02 ? found[0] : 'itself';
    }
    list.forEach(({ mesh }, i) => (mesh.visible = seen[i]));
    renderer.autoClear = auto;
    renderer.setRenderTarget(null);
    for (const m of ids.children) m.material.dispose();
    return { worst, by, label: c.options[share.indexOf(worst)]?.label ?? '', s: Math.round(flight.s) };
  };
  let turn = window.__turn ?? 0;
  const DIRECTIONS = [[-1, -1], [0, 0], [1, 1], [0, -1], [-1, 1], [1, -1], [-1, 0], [0, 1], [1, 0]];
  window.probe = {
    /** Flies to the next task (or row of a sequence). */
    next() {
      const c = flight.challenge;
      const before = c ? `${c.id}|${c.row}` : '';
      const now = () => (flight.challenge ? `${flight.challenge.id}|${flight.challenge.row}` : '');
      for (let n = 0; n < 60 * 400 && !flight.finished && (now() === '' || now() === before || flight.challenge.phase !== 'think'); n++) step(bot.next(STEP));
      if (flight.finished || !flight.challenge) return null;
      if (!flight.challenge.revealed) step({ ...none, echo: true });
      for (let n = 0; n < 60; n++) step(none);
      // Here the game runs faster than the clock of the page; in play these messages are long gone.
      for (const node of document.querySelectorAll('.toast')) node.remove();
      const { task, row, options, anchor } = flight.challenge;
      return { mechanic: task.mechanic, skill: task.skill, row, options: options.length, still: anchor >= 0, zone: flight.level.sections[flight.path.section(flight.s)].zone };
    },
    /** Half a second of wandering with three looks. It stops at a covered answer, for the picture. */
    look(limit) {
      const [x, y] = DIRECTIONS[turn++ % DIRECTIONS.length];
      window.__turn = turn;
      const results = [];
      for (let k = 0; k < 3; k++) {
        for (let n = 0; n < 11; n++) step({ ...none, x, y });
        results.push(measure());
        if (results[k]?.worst < limit) break;
      }
      return results.filter(Boolean).sort((a, b) => a.worst - b.worst)[0];
    },
  };
}

let hiddenTasks = 0;
for (const level of levels) {
  await page.evaluate(({ id, plays }) => {
    const { game } = window;
    game.saves.pilot.levels[id] = { plays, best: 1, medal: 1, gems: 0 };
    game.launch(id);
  }, { id: level, plays: seed });
  await page.waitForFunction((id) => window.game.run?.id === id && !window.game.busy, level, { timeout: 300000 });
  await page.evaluate(() => {
    window.game.paused = true;
  });
  await page.evaluate(install);
  for (let k = 1; ; k++) {
    const task = await page.evaluate(() => window.probe.next());
    if (!task) break;
    if (task.mechanic === 'lock') continue;
    let worst = { worst: 2 };
    let bad = 0;
    const looks = task.still ? 14 : 70;
    for (let i = 0; i < looks; i++) {
      const now = await page.evaluate((least) => window.probe.look(least), limit);
      if (!now) break;
      if (now.worst < limit) bad++;
      if (now.worst < worst.worst) {
        worst = now;
        if (shots && now.worst < limit) await page.screenshot({ path: resolve('.captures', `${shots}-${level}-${k}.png`) });
      }
    }
    const fine = worst.worst >= limit;
    if (!fine) hiddenTasks++;
    console.log(`${fine ? 'ok    ' : 'HIDDEN'} ${level.padEnd(5)} ${String(k).padStart(2)} ${task.mechanic.padEnd(6)} ${task.zone.padEnd(8)} worst ${(worst.worst * 100).toFixed(0).padStart(3)} % of "${worst.label}" visible at s=${worst.s}${worst.by ? `, hidden by ${worst.by}` : ''}${bad ? `, in ${bad} of ${looks} looks` : ''}`);
  }
}
console.log(`\n${hiddenTasks} tasks with an answer less than ${limit * 100} % visible`);
await browser.close();
process.exitCode = hiddenTasks > 0 ? 1 : 0;
