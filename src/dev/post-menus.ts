import '@fontsource-variable/baloo-2/index.css';
import '@fontsource-variable/nunito/index.css';
import '../ui/style.css';
import '../ui/world.css';

import { DEFAULT_POST_LOOK } from '../round/looks';
import { h } from '../ui/dom';
import { PostHome, type PostHomeView } from '../view/round/post-home';
import type { ColleagueId } from '../view/round/squirrel';
import { type QualityLevel, Stage } from '../view/stage';

/**
 * Development only: the home of the postwoman without the rest of the game.
 *   post-menus.html?view=title&rounds=0&who=vlocka&t=2     view = title, wardrobe, crew, far; rounds = how many are done (season)
 * Extra: quality, live. With `wares` it takes the pictures for the wardrobe instead (tools/post-wares.mjs).
 */
const q = new URLSearchParams(location.search);
const canvas = h('canvas', { id: 'view' });
document.getElementById('app')?.append(canvas);
const stage = new Stage(canvas, (q.get('quality') ?? 'high') as QualityLevel, true);
stage.resize(innerWidth, innerHeight);
await PostHome.load(stage.assets);
const home = new PostHome(stage, { ...DEFAULT_POST_LOOK, ...(q.has('fur') ? { fur: q.get('fur') as string } : {}) }, (q.get('who') ?? 'vlocka') as ColleagueId, Number(q.get('rounds') ?? 0));
home.show((q.get('view') ?? 'title') as PostHomeView);
if (q.has('wares')) {
  const { photograph, WARES } = await import('./post-wares');
  Object.assign(window, { wares: WARES, photograph: (file: string) => photograph(stage, WARES.find((ware) => ware.file === file) as (typeof WARES)[number]) });
}
const step = (dt: number): void => {
  stage.tick(dt);
  home.update(dt);
};
for (let t = 0; t < Number(q.get('t') ?? 2); t += 1 / 60) step(1 / 60);
if (!q.has('wares')) {
  home.render();
  home.render();
}
console.info(`calls=${stage.renderer.info.render.calls} triangles=${stage.renderer.info.render.triangles}`);
if (q.has('live')) {
  let last = performance.now();
  addEventListener('pointermove', (e) => home.look((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2));
  addEventListener('pointerdown', (e) => home.poke((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2));
  const frame = (now: number): void => {
    step(Math.min(0.05, (now - last) / 1000));
    last = now;
    home.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
Object.assign(window, { stage, home, step, __ready: true });
