/**
 * Can every answer be read all the time? Opens every task of the levels, also those in secret passages, lets the hero wander around for
 * a while and counts which part of the writing on each answer is visible, and what hides the rest.
 *   node tools/visible.mjs [--levels cave,pond] [--limit 0.93] [--shots prefix] [--seed 1] [--size 844x390] [--longest]
 * `--longest` asks with the longest words that can come up in each place, and then with the most words side by side.
 * Short ones say nothing about those.
 * Needs the same preview server as tools/tour.mjs.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { begin, flying, levelsOf, openBrowser, option } from './common.mjs';

const levels = levelsOf('all');
const limit = Number(option('limit', '0.93'));
const shots = option('shots', '');
const seed = Number(option('seed', '1'));
const rounds = process.argv.includes('--longest') ? ['longest', 'most'] : [''];
mkdirSync('.captures', { recursive: true });

const browser = await openBrowser();
const [width, height] = option('size', '1280x720').split('x').map(Number);
const page = await browser.newPage({ viewport: { width, height } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));
await begin(page, { quality: 'high' });
await page.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' });

/** Runs in the page once for each level. */
function install(round) {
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
  const bot = new Bot(flight, { think: 0.1, explore: true });
  flight.source.lessonDue = () => undefined;
  if (round) {
    const { GENERATORS, SKILL_INFO, Random } = window;
    const { source } = flight;
    const usual = source.next.bind(source);
    // As wide as the plates are: every letter counts, a gap as well.
    const size = (task) => {
      const all = (task.options ?? task.items ?? []).map(({ label }) => label.length);
      return (round === 'most' ? all.length * 10000 : 0) + Math.max(0, ...all) * 100 + all.reduce((a, b) => a + b, 0);
    };
    source.next = (request) => {
      const task = usual(request);
      // Pages have letters on their lanterns, and a tunnel says yes or no.
      if (task.page || !(task.options ?? task.items)) return task;
      const { skill, mechanic } = task;
      return [1, 2, 3].filter((tier) => tier <= (request.maxTier ?? 3) && SKILL_INFO[skill].mechanics[tier]?.includes(mechanic)).flatMap((tier) => Array.from({ length: 160 }, (_, i) => GENERATORS[skill](tier, mechanic, new Random(`long ${tier} ${i}`)))).reduce((best, each) => (size(each) > size(best) ? each : best), task);
    };
  }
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
    show.cover = hud.cover;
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
      const { actors } = show;
      const parts = [
        ['hero', [show.hero.root]],
        ['Jiskra', [show.jiskra.root]],
        ['scenery', [show.scenery.group]],
        ['the passage', show.burrows.map((b) => b.group)],
        ['trails', show.tips.concat(show.comet).map((r) => r.mesh)],
        ['stars', [actors.dust.group]],
        ['things on the way', [actors.flock.group, actors.drops.group, actors.hazards.group]],
        ['pieces of something', [show.debris.mesh, show.blobs.mesh, show.sparks.mesh]],
        ['another answer', actors.active.filter((t, j) => j !== i).map((t) => t.root)],
      ];
      const found = parts.map(([name, hide]) => [name, gain(hide)]).sort((a, b) => b[1] - a[1])[0];
      by = found[1] > 0.02 ? found[0] : flight.way > 0 ? 'something in the passage' : 'itself';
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
      for (let n = 0; n < 60 * 400 && !flight.finished && (now() === '' || now() === before || flight.challenge.phase !== 'think'); n++) {
        // Through every hidden door, even if the wandering has led him past it.
        const door = flight.way === 0 && flight.entities.find((e) => e.kind === 'door' && e.s > flight.s && e.s - flight.s < 3);
        if (door) Object.assign(door, { hidden: false, needs: null }), Object.assign(flight, { x: door.x, y: door.y });
        step(bot.next(STEP));
      }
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
for (const [level, round] of levels.flatMap((id) => rounds.map((r) => [id, r]))) {
  await page.evaluate(({ id, plays }) => {
    const { game } = window;
    game.saves.pilot.levels[id].plays = plays;
    game.launch(id);
  }, { id: level, plays: seed });
  await flying(page, level);
  await page.evaluate(() => {
    window.game.paused = true;
  });
  await page.evaluate(install, round);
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
        if (shots && now.worst < limit) await page.screenshot({ path: resolve('.captures', `${shots}-${level}-${k}${round && `-${round}`}.png`) });
      }
    }
    const fine = worst.worst >= limit;
    if (!fine) hiddenTasks++;
    console.log(`${fine ? 'ok    ' : 'HIDDEN'} ${level.padEnd(5)} ${round && `${round.padEnd(7)} `}${String(k).padStart(2)} ${task.mechanic.padEnd(6)} ${task.zone.padEnd(8)} worst ${(worst.worst * 100).toFixed(0).padStart(3)} % of "${worst.label}" visible at s=${worst.s}${worst.by ? `, hidden by ${worst.by}` : ''}${bad ? `, in ${bad} of ${looks} looks` : ''}`);
  }
}
console.log(`\n${hiddenTasks} tasks with an answer less than ${limit * 100} % visible`);
await browser.close();
process.exitCode = hiddenTasks > 0 ? 1 : 0;
