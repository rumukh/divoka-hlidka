/**
 * Is the flight fair? Compares the visible shape of every obstacle with the shape the hero collides
 * with. Reports invisible walls (nothing to see where it hurts) and ghosts (something solid to see that
 * does not hurt), both measured inside the flight corridor.
 *   node tools/fair.mjs [--levels cave,pond] [--all]
 * Needs the same preview server as tools/tour.mjs.
 */
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const levels = option('levels', 'cave,pond,town,storm').split(',');
const all = args.includes('--all');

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
const runs = Number(option('runs', '4'));
for (const level of levels) for (let run = 1; run <= runs; run++) {
  await page.evaluate(({ id, plays }) => {
    const { game } = window;
    // Another number of plays gives another seed, so everything stands turned another way.
    game.saves.pilot.levels[id] = { plays, best: 1, medal: 1, gems: 0 };
    game.launch(id);
  }, { id: level, plays: run });
  await page.waitForFunction((id) => window.game.run?.id === id && !window.game.busy, level, { timeout: 300000 });
  const rows = await page.evaluate(() => {
    const { game, girth } = window;
    game.paused = true;
    const { flight, show } = game.run;
    // Some moment at which the pendulums are on their way.
    flight.time = 2.3;
    show.scenery.update(0, flight, game.stage.camera);
    const { path } = flight;
    const out = [];
    const v = show.hero.root.position.clone();
    for (const e of flight.entities) {
      if (!['post', 'beam', 'ball', 'fall'].includes(e.kind)) continue;
      const thing = show.actors.things.get(e.id);
      if (!thing) {
        out.push({ e: `${e.kind} ${e.look} at ${Math.round(e.s)}`, none: true });
        continue;
      }
      const { object } = thing;
      object.updateWorldMatrix(true, true);
      const f = path.frame(e.s);
      const h = f.height + 0.5;
      const w = f.width + 0.5;
      // Cross-sections: posts and balls are cut at heights, beams at places from left to right.
      const upright = e.kind !== 'beam';
      const from = upright ? Math.max(-h, e.kind === 'ball' ? e.y - e.radius : e.low) : Math.max(-w, e.low);
      const to = upright ? Math.min(h, e.kind === 'ball' ? e.y + e.radius : e.high) : Math.min(w, e.high);
      const bands = upright ? 9 : 61;
      const axis = (at) => (e.look === 'pendulum' ? e.baseX + (14 - at) * Math.tan(flight.swingOf(e)) : e.x);
      const cuts = Array.from({ length: bands }, (_, i) => ({ at: from + ((i + 0.5) / bands) * (to - from), low: Infinity, high: -Infinity }));
      let beyond = -Infinity;
      const local = (p) => {
        const dx = p.x - f.px;
        const dy = p.y - f.py;
        const dz = p.z - f.pz;
        return { x: dx * f.rx + dy * f.ry + dz * f.rz, y: dx * f.ux + dy * f.uy + dz * f.uz };
      };
      object.traverse((node) => {
        const { geometry } = node;
        if (!node.isMesh || !geometry?.attributes?.position) return;
        const pos = geometry.attributes.position;
        const index = geometry.index;
        const n = index ? index.count : pos.count;
        const corner = (i) => local(v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(node.matrixWorld));
        for (let i = 0; i < n; i += 3) {
          const tri = [corner(i), corner(i + 1), corner(i + 2)];
          for (const p of tri) if (upright && Math.abs(p.x - e.x) < e.radius * 1.5) beyond = Math.max(beyond, p.y);
          // Every edge of a triangle that crosses a cut gives a point of the outline.
          for (const cut of cuts) {
            for (let k = 0; k < 3; k++) {
              const p = tri[k];
              const q = tri[(k + 1) % 3];
              const pu = upright ? p.y : p.x;
              const qu = upright ? q.y : q.x;
              if (pu === qu || (pu - cut.at) * (qu - cut.at) > 0) continue;
              const t = (cut.at - pu) / (qu - pu);
              const side = upright ? p.x + (q.x - p.x) * t - axis(cut.at) : p.y + (q.y - p.y) * t - e.y;
              cut.low = Math.min(cut.low, side);
              cut.high = Math.max(cut.high, side);
            }
          }
        }
      });
      // Half width of the collision at a cut (a ball is a circle).
      const solid = (at) => (e.kind === 'ball' ? Math.sqrt(Math.max(0, girth(e, at) ** 2 - (at - e.y) ** 2)) : girth(e, at));
      // Between two pieces of laundry there is only the line, but the bat is wider than such a gap:
      // what it meets is everything within its wingspan.
      if (!upright) {
        const own = cuts.map((c) => ({ ...c }));
        for (const cut of cuts) {
          for (const c of own) {
            if (Math.abs(c.at - cut.at) > 2.1) continue;
            cut.low = Math.min(cut.low, c.low);
            cut.high = Math.max(cut.high, c.high);
          }
        }
      }
      let wall = 0;
      let ghost = 0;
      let empty = 0;
      for (const cut of cuts) {
        const r = solid(cut.at);
        if (cut.low > cut.high) {
          empty++;
          continue;
        }
        wall = Math.max(wall, r + cut.low, r - cut.high);
        ghost = Math.max(ghost, -cut.low - r, cut.high - r);
      }
      out.push({
        e: `${e.kind} ${e.look} at ${Math.round(e.s)}`,
        radius: e.radius,
        wall: +wall.toFixed(2),
        ghost: +ghost.toFixed(2),
        empty,
        // A post with an upper end: how much higher is what one sees?
        over: upright && e.kind !== 'ball' && e.high < 50 ? +(beyond - e.high).toFixed(2) : null,
        middle: +(cuts.reduce((sum, c) => sum + (c.low > c.high ? 0 : (c.low + c.high) / 2), 0) / Math.max(1, bands - empty)).toFixed(2),
      });
    }
    game.paused = false;
    return out;
  });
  console.log(`${level}, run ${run}: ${rows.length} obstacles`);
  for (const r of rows) {
    // Only the body of the bat is stopped (half a unit around its middle), but its wings reach at least
    // 2.1 units to each side. So up to 1.6 units beside something visible it still looks like a touch.
    const bad = r.none || r.empty > 2 || r.wall > 1.6 || r.ghost > 1.6 || Math.abs(r.over ?? 0) > 1.6;
    if (bad) total++;
    if (bad || all) console.log(`  ${bad ? 'UNFAIR' : 'ok    '} ${r.e.padEnd(26)} ${r.none ? 'nothing to see' : `radius ${r.radius}  invisible wall ${r.wall}  ghost ${r.ghost}  middle off by ${r.middle}${r.empty ? `  empty in ${r.empty} cuts` : ''}${r.over === null ? '' : `  top off by ${r.over}`}`}`);
  }
}
console.log(`\n${total} unfair obstacles`);
await browser.close();
process.exitCode = total > 0 ? 1 : 0;
