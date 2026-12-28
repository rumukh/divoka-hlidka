/**
 * Is the flight fair? Compares the visible shape of every obstacle with the shape the hero collides
 * with. Reports invisible walls (nothing to see where it hurts) and ghosts (something solid to see that
 * does not hurt), both measured inside the flight corridor.
 *   node tools/fair.mjs [--levels cave,pond] [--all]
 * Needs the same preview server as tools/tour.mjs.
 */
import { begin, flying, levelsOf, openBrowser, option } from './common.mjs';

const args = process.argv.slice(2);
const levels = levelsOf('all');
const all = args.includes('--all');

const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack ?? e).slice(0, 900)));
await begin(page, { quality: 'low' });

let total = 0;
const runs = Number(option('runs', '4'));
for (const level of levels) for (let run = 1; run <= runs; run++) {
  await page.evaluate(({ id, plays }) => {
    const { game } = window;
    // Another number of plays gives another seed, so everything stands turned another way.
    game.saves.pilot.levels[id].plays = plays;
    game.launch(id);
  }, { id: level, plays: run });
  await flying(page, level);
  const rows = await page.evaluate(() => {
    const { game, girth, axisAt } = window;
    game.paused = true;
    const { flight, show } = game.run;
    // Some moment at which the pendulums are on their way. Everything has to be there before the scenery
    // moves it to where it is at that moment.
    flight.time = 2.3;
    const { things } = show.actors.hazards;
    const all = flight.entities.filter((e) => ['post', 'beam', 'ball', 'fall'].includes(e.kind));
    const early = new Set(all.filter((e) => things.has(e.id)).map((e) => e.id));
    for (const e of all) show.actors.hazards.reveal(e);
    show.scenery.update(0, flight, game.stage.camera);
    const { path } = flight;
    const out = [];
    const v = show.hero.root.position.clone();
    for (const entity of all) {
      const e = { ...entity };
      const known = early.has(e.id);
      const object = show.actors.hazards.reveal(entity);
      // What crosses the way is measured on the way, not where it waits.
      if (entity.cross || entity.rush) {
        if (entity.cross) {
          // The place on its way that is nearest to the middle.
          const { cross, baseX, baseY } = entity;
          const way = Array.from({ length: 41 }, (_, i) => i / 40).map((t) => ({ x: baseX + (cross.x - baseX) * t, y: baseY + (cross.y - baseY) * t + Math.sin(t * Math.PI) * cross.high }));
          Object.assign(e, way.reduce((a, b) => (Math.hypot(b.x, b.y) < Math.hypot(a.x, a.y) ? b : a)));
        }
        path.point(e.s, e.x, e.y, object.position);
        object.visible = true;
        object.updateWorldMatrix(true, true);
      }
      // Two things at one place are one to the eye: a chimney and its smoke.
      const others = flight.entities.filter((o) => o.id !== e.id && Math.abs(o.s - e.s) < 0.2 && Math.abs(o.x - e.x) < 0.2 && ['jet', 'post'].includes(o.kind) && o.look !== e.look).map((o) => show.actors.hazards.reveal(o));
      let meshes = 0;
      object.traverse((node) => (meshes += node.isMesh ? 1 : 0));
      if (meshes === 0) {
        out.push({ e: `${e.kind} ${e.look} at ${Math.round(e.s)}`, none: true });
        continue;
      }
      object.updateWorldMatrix(true, true);
      const f = path.frame(e.s);
      const h = f.height + 0.5;
      const w = f.width + 0.5;
      const local = (p) => {
        const dx = p.x - f.px;
        const dy = p.y - f.py;
        const dz = p.z - f.pz;
        return { x: dx * f.rx + dy * f.ry + dz * f.rz, y: dx * f.ux + dy * f.uy + dz * f.uz };
      };
      // What moves is measured where it stands at this moment, not where the flight has seen it last.
      if (e.move) {
        const { x, y } = local(object.position);
        e.y = y;
        if (e.kind !== 'beam') e.x = x;
        if (e.kind === 'post') [e.low, e.high] = [e.low + y, e.high + y];
      }
      // Cross-sections: posts and balls are cut at heights, beams at places from left to right.
      const upright = e.kind !== 'beam';
      const from = upright ? Math.max(-h, e.kind === 'ball' ? e.y - e.radius : e.low) : Math.max(-w, e.low);
      const to = upright ? Math.min(h, e.kind === 'ball' ? e.y + e.radius : e.high) : Math.min(w, e.high);
      const bands = upright ? 9 : 61;
      const axis = (at) => (upright && e.kind !== 'ball' ? axisAt(e, e.x, at, flight.now) : e.x);
      const cuts = Array.from({ length: bands }, (_, i) => ({ at: from + ((i + 0.5) / bands) * (to - from), low: Infinity, high: -Infinity }));
      let beyond = -Infinity;
      // What tumbles is turned another way at every moment, so its farthest point counts and not where that is just now.
      const tumbles = e.kind === 'ball' && ['tumble', 'spin'].includes(show.actors.hazards.things.get(e.id)?.gait);
      const middle = object.getWorldPosition(v.clone());
      let reach = 0;
      for (const part of [object, ...others]) part.updateWorldMatrix(true, true);
      for (const part of [object, ...others]) part.traverse((node) => {
        // Smoke rises higher than its chimney; that is not the chimney being too high.
        const own = part === object;
        const { geometry } = node;
        if (!node.isMesh || !geometry?.attributes?.position) return;
        const pos = geometry.attributes.position;
        const index = geometry.index;
        const n = index ? index.count : pos.count;
        // Little things that sit on it may be copies of one shape.
        const copies = node.isInstancedMesh ? Array.from({ length: node.count }, (_, k) => {
          const own = node.matrixWorld.clone();
          node.getMatrixAt(k, own);
          return own.premultiply(node.matrixWorld);
        }) : [node.matrixWorld];
        for (const world of copies) for (let i = 0; i < n; i += 3) {
          const corner = (i) => {
            v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(world);
            reach = Math.max(reach, v.distanceTo(middle));
            return local(v);
          };
          const tri = [corner(i), corner(i + 1), corner(i + 2)];
          for (const p of tri) if (own && upright && Math.abs(p.x - e.x) < e.radius * 1.5) beyond = Math.max(beyond, p.y);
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
      if (tumbles) ghost = reach - e.radius;
      out.push({
        e: `${e.kind} ${e.look} at ${Math.round(e.s)}`,
        radius: e.radius,
        wall: +wall.toFixed(2),
        ghost: +ghost.toFixed(2),
        empty,
        // A post with an upper end: how much higher is what one sees?
        over: upright && e.kind !== 'ball' && e.high < 50 && others.length === 0 ? +(beyond - e.high).toFixed(2) : null,
        middle: +(cuts.reduce((sum, c) => sum + (c.low > c.high ? 0 : (c.low + c.high) / 2), 0) / Math.max(1, bands - empty)).toFixed(2),
      });
      if (!known) show.actors.hazards.drop(show.actors.hazards.things.get(e.id));
    }
    game.paused = false;
    return out;
  });
  console.log(`${level}, run ${run}: ${rows.length} obstacles`);
  for (const r of rows) {
    // Only the body of the bat is stopped (half a unit around its middle), but its wings reach at least
    // 2.1 units to each side. So up to 1.7 units beside something visible it still looks like a touch.
    // What sticks out without hurting is a present to the player and may be a little more.
    const bad = r.none || r.empty > 2 || r.wall > 1.7 || r.ghost > 1.8 || Math.abs(r.over ?? 0) > 1.7;
    if (bad) total++;
    if (bad || all) console.log(`  ${bad ? 'UNFAIR' : 'ok    '} ${r.e.padEnd(26)} ${r.none ? 'nothing to see' : `radius ${r.radius}  invisible wall ${r.wall}  ghost ${r.ghost}  middle off by ${r.middle}${r.empty ? `  empty in ${r.empty} cuts` : ''}${r.over === null ? '' : `  top off by ${r.over}`}`}`);
  }
}
console.log(`\n${total} unfair obstacles`);
await browser.close();
process.exitCode = total > 0 ? 1 : 0;
