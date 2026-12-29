import { h, icon } from './dom';
import { t } from './strings';

/** What is on the screen before anything else has been loaded. Keep it light: it must be there at once. */

export function logo(): HTMLElement {
  return h('h1', { class: 'logo' }, h('b', {}, 'Divoká'), h('b', {}, 'hlídka'), h('small', {}, t('world')));
}

/** When something could not be loaded. Nothing is lost: progress is saved, and the page starts anew. */
export function loadAgain(): HTMLElement {
  return h('div', { class: 'failed' }, t('loadError'), h('button', { class: 'btn gold', 'data-first': true, onclick: () => location.reload() }, icon('again'), t('loadAgain')));
}

/** Covers the picture on upright screens, which are too narrow for a flight (see the style sheet). */
export function uprightNote(text = t('upright')): HTMLElement {
  return h('div', { class: 'upright' }, h('i'), text);
}
