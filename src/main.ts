import '@fontsource-variable/baloo-2/index.css';
import '@fontsource-variable/nunito/index.css';
import './ui/style.css';
import './ui/world.css';

import { h } from './ui/dom';
import { loadAgain, logo } from './ui/cover';
import { t } from './ui/strings';

const root = document.getElementById('app') as HTMLElement;
const note = h('div', { style: { fontWeight: '700' } }, t('loading'));
const picture = 'linear-gradient(transparent 58%, rgba(7, 10, 38, 0.92)), url("img/keyart.webp")';
const bar = h('div', { class: 'bar' }, h('i'));
const loading = h('div', { class: 'loading art', style: { position: 'absolute', inset: '0', backgroundImage: picture } }, logo(), bar, note);
root.append(loading);

const probe = document.createElement('canvas').getContext('webgl2');
if (!probe) note.textContent = t('noWebgl');
else {
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  try {
    const { Game } = await import('./app/game');
    const game = new Game(root);
    root.append(loading);
    await game.start(loading);
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
      // For the tools: the bot, the lists of the game, and screens that would otherwise come only after a flight.
      const [{ Bot }, { axisAt, girth }, { GENERATORS, PAGES, SKILL_INFO }, { Random }, { LEVELS }, { ALBUM }, { FEATS }, { LOOK_ITEMS }, { resultsScreen }, { pauseScreen }] = await Promise.all([
        import('./game/bot'), import('./game/flight'), import('./learn'), import('./core/rng'), import('./game/levels'), import('./game/album'), import('./game/feats'), import('./game/looks'), import('./ui/results'), import('./ui/screens'),
      ]);
      Object.assign(window, { game, Bot, axisAt, girth, GENERATORS, SKILL_INFO, Random, LEVELS, ALBUM, FEATS, LOOK_ITEMS, PAGES, SCREENS: { resultsScreen, pauseScreen } });
    }
    Object.assign(window, { __ready: true });
  } catch (error) {
    console.error(error);
    bar.remove();
    const failed = loadAgain();
    note.replaceWith(failed);
    failed.querySelector('button')?.focus();
  }
}
