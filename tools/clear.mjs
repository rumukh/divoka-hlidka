/**
 * Does the scenery leave the way free? Looks for decorations (dripstones, crystals, trees, lamps, houses)
 * that reach into the flight corridor. The bat would fly through them, and they could hide an answer.
 *   node tools/clear.mjs [--levels cave,pond] [--depth 0.5]
 * Needs the same preview server as tools/tour.mjs.
 */
import { begin, launch, levelsOf, openBrowser, option } from './common.mjs';

const levels = levelsOf('all');
const depth = Number(option('depth', '0.5'));
const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));
await begin(page, { quality: 'high' });
let total = 0;
for (const level of levels) {
  await launch(page, level);
  const rows = await page.evaluate((limit) => {
    const { game } = window;
    game.paused = true;
    const { flight, show } = game.run;
    const { path } = flight;
    const found = new Map();
    // Where there are tasks, the view from above the hero to the answers has to be free as well.
    const asked = (s) => flight.level.sections.some((section, i) => section.challenges?.length && s > path.starts[i] - 12 && s < path.starts[i] + section.length + 30);
    let checked = 0;
    for (const kind of show.scenery.scatter.kinds) {
      const depths = new Map();
      for (const strip of kind.near) {
        const { part, places } = strip.source;
        const pos = part.geometry.attributes.position;
        for (let i = 0; i < places.length / 16; i++) {
          const m = places.subarray(i * 16, i * 16 + 16);
          const { s, distance } = path.nearest(m[12], m[14], 8);
          if (distance > 60 || s < 5 || s > path.length - 35) continue;
          checked++;
          const f = path.frame(s);
          const top = f.height + (asked(s) ? 2 : 0);
          let worst = 0;
          for (let v = 0; v < pos.count; v++) {
            const x = pos.getX(v);
            const y = pos.getY(v);
            const z = pos.getZ(v);
            const dx = m[0] * x + m[4] * y + m[8] * z + m[12] - f.px;
            const dy = m[1] * x + m[5] * y + m[9] * z + m[13] - f.py;
            const dz = m[2] * x + m[6] * y + m[10] * z + m[14] - f.pz;
            const side = Math.abs(dx * f.rx + dy * f.ry + dz * f.rz);
            const up = dx * f.ux + dy * f.uy + dz * f.uz;
            worst = Math.max(worst, Math.min(f.width - side, top - up, f.height + up));
          }
          if (worst > (depths.get(i)?.worst ?? 0)) depths.set(i, { worst, s });
        }
      }
      const bad = [...depths.values()].filter((d) => d.worst > limit);
      if (!bad.length) continue;
      const name = kind.near[0].mesh.name;
      const old = found.get(name) ?? { count: 0, worst: 0, s: 0 };
      const top = bad.sort((a, b) => b.worst - a.worst)[0];
      found.set(name, { count: old.count + bad.length, worst: Math.max(old.worst, top.worst), s: top.worst > old.worst ? top.s : old.s });
    }
    game.paused = false;
    return { checked, list: [...found].map(([name, d]) => ({ name, ...d })).sort((a, b) => b.worst - a.worst) };
  }, depth);
  const count = rows.list.reduce((n, r) => n + r.count, 0);
  total += count;
  console.log(`${level}: ${count} decorations inside the corridor (${rows.checked} parts looked at)`);
  for (const r of rows.list) console.log(`   ${r.name.padEnd(14)} ${String(r.count).padStart(3)}x, up to ${r.worst.toFixed(1)} units deep, for example at s=${Math.round(r.s)}`);
}
console.log(`${total} decorations in the way`);
await browser.close();
process.exitCode = total > 0 ? 1 : 0;
