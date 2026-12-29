/**
 * Can everything be seen where letters are delivered? Opens every stop of the rounds of world 2 with each way to answer that can come up
 * there (`--all`: with all six), lets the camera come to rest, and reports answers that lie outside of the picture or behind something, a heroine who cannot be seen, and somebody who waits
 * for his letter in front of an answer or in the middle of a tree.
 *   node tools/stops.mjs [oak,brook] [--all] [--url http://127.0.0.1:4340]
 */
import { openBrowser } from './common.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--url');
const url = at >= 0 ? args[at + 1] : 'http://127.0.0.1:4340';
const only = args[0] && !args[0].startsWith('--') ? args[0].split(',') : ['oak', 'brook', 'crowns', 'square', 'roofs', 'station', 'snow', 'cable', 'aurora', 'camp', 'lodge', 'eve'];

const browser = await openBrowser();
let bad = 0;
for (const id of only) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.routeWebSocket(/./, () => {});
  page.on('pageerror', (error) => console.log(`[pageerror] ${String(error).slice(0, 300)}`));
  await page.goto(`${url}/walk.html?round=${id}&s=6`, { timeout: 180000 });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
  const found = await page.evaluate((all) => {
    const { stage, round, show, walk } = window;
    const { THREE } = walk;
    const ray = new THREE.Raycaster();
    const v = new THREE.Vector3();
    const report = [];
    const stops = [...round.ways[0].stops];
    const own = new Set([show.answers.group, show.treats.group, show.traces.group, show.hero.root, show.people.jay.root, show.sparks.mesh, show.debris.mesh, show.flash.mesh]);
    const solid = [];
    show.scene.traverse((node) => {
      if (!node.isMesh || !node.visible || !node.geometry.getAttribute('position')) return;
      for (let up = node; up; up = up.parent) if (own.has(up)) return;
      const material = Array.isArray(node.material) ? node.material[0] : node.material;
      if (material.transparent || material.side === THREE.BackSide) return;
      solid.push(node);
    });
    const covered = (p) => {
      const { camera } = stage;
      const dir = p.clone().sub(camera.position);
      const far = dir.length();
      ray.set(camera.position, dir.normalize());
      ray.camera = camera;
      ray.far = far - 0.7;
      ray.near = 0.4;
      for (const node of solid) {
        for (let up = node; up; up = up.parent) if (!up.visible) node.userData.gone = true;
        if (node.userData.gone) {
          delete node.userData.gone;
          continue;
        }
        let hits = [];
        try {
          hits = ray.intersectObject(node, false);
        } catch {
          // Skins and shells that cannot be asked.
        }
        if (hits[0]) return node.name || node.parent?.name || node.material.name || 'something';
      }
      return null;
    };
    for (const [n, stop] of stops.entries()) {
      const planned = new Set(stop.stop.tasks.flatMap((task) => [task.mechanic, ...(task.or ?? [])]));
      for (const mechanic of ['pick', 'gates', 'tunnel', 'chain', 'hunt', 'lock'].filter((each) => all || planned.has(each))) {
        round.ways[0].stops = [{ ...stop, stop: { ...stop.stop, tasks: [{ mechanic, skills: ['calc.addsub'] }] } }];
        walk.jump(stop.s - 6);
        for (let i = 0; i < 60 * 9 && !(round.challenge?.phase === 'think' && i > 200); i++) {
          round.step({ x: 0, y: round.challenge ? 0 : 1, jump: false, hold: false, throw: false, express: false });
          stage.tick(walk.STEP);
          for (const event of round.events.splice(0)) show.handle(event);
          show.update(walk.STEP, 0);
        }
        for (let i = 0; i < 90; i++) {
          stage.tick(walk.STEP);
          show.update(walk.STEP, 0);
        }
        show.scene.updateMatrixWorld();
        const c = round.challenge;
        const where = `stop ${n + 1} (${stop.stop.who}) ${mechanic}`;
        if (!c) {
          report.push(`${where}: no task`);
          continue;
        }
        const { camera } = stage;
        const count = mechanic === 'lock' ? 1 : c.options.length;
        for (let i = 0; i < count; i++) {
          const p = show.answers.optionPosition(mechanic === 'lock' ? -1 : i, new THREE.Vector3());
          if (!p) {
            report.push(`${where}: answer ${i} is nowhere`);
            continue;
          }
          v.copy(p).project(camera);
          if (Math.abs(v.x) > 0.95 || v.y > 0.95 || v.y < -0.8) report.push(`${where}: answer ${i} outside of the picture (${v.x.toFixed(2)}, ${v.y.toFixed(2)})`);
          const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
          const hides = [-1, 0, 1].map((k) => covered(p.clone().addScaledVector(right, k * 0.9))).filter(Boolean);
          if (hides.length > 0) report.push(`${where}: answer ${i} is hidden by ${[...new Set(hides)].join(', ')}`);
        }
        v.copy(show.hero.root.position).setY(show.hero.root.position.y + 0.7);
        const hero = covered(v.clone());
        if (hero) report.push(`${where}: she is hidden by ${hero}`);
        v.project(camera);
        if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.97) report.push(`${where}: she is outside of the picture (${v.x.toFixed(2)}, ${v.y.toFixed(2)})`);
        const folk = show.people.at(n);
        if (folk) {
          v.copy(folk.root.position).setY(folk.root.position.y + folk.tall * 0.6);
          const hidden = covered(v.clone());
          v.project(camera);
          if (Math.abs(v.x) > 1.02) report.push(`${where}: ${stop.stop.who} stands outside of the picture (${v.x.toFixed(2)})`);
          if (hidden && !folk.root.getObjectByName(hidden)) report.push(`${where}: ${stop.stop.who} is hidden by ${hidden}`);
        }
        // Away with this task.
        round.counter.challenge = null;
      }
    }
    return report;
  }, args.includes('--all'));
  console.log(`${id}: ${found.length === 0 ? 'everything can be seen' : `${found.length} troubles`}`);
  for (const line of found) console.log(`  ${line}`);
  bad += found.length;
  await page.close();
}
await browser.close();
process.exit(bad > 0 ? 1 : 0);
