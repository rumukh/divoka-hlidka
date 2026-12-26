/** Tiny helpers for building the interface. */

import type { Figure, Lang } from '../learn/types';
import { figureSvg } from './figure';

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; onclick?: (e: MouseEvent) => void };

/** `h('button', { class: 'big', onclick }, 'Text')`. Attributes, `on…` handlers and `style` work. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') element.className = String(value);
    else if (key === 'html') element.innerHTML = String(value);
    else if (key.startsWith('on') && typeof value === 'function') element.addEventListener(key.slice(2), value as EventListener);
    else if (key === 'style' && typeof value === 'object') Object.assign(element.style, value);
    else if (value === true) element.setAttribute(key, '');
    else element.setAttribute(key, String(value));
  }
  element.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return element;
}

const ICONS: Record<string, string> = {
  play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" fill="currentColor"/>',
  pause: '<rect x="5" y="4" width="5" height="16" rx="1.6" fill="currentColor"/><rect x="14" y="4" width="5" height="16" rx="1.6" fill="currentColor"/>',
  back: '<path d="M14.5 5L7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  hanger: '<path d="M12 9.2c0-1.6 2.6-1.7 2.6-3.7A2.6 2.6 0 0 0 12 3a2.6 2.6 0 0 0-2.6 2.4M12 9.2L3.2 16c-1.2 1-.6 2.9 1 2.9h15.6c1.6 0 2.2-1.9 1-2.9z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  star: '<path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  gear: '<path d="M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2zm8.8 5.1l-2-.55a7 7 0 0 1-.7 1.7l1.03 1.8-2 2-1.8-1.03a7 7 0 0 1-1.7.7l-.55 2h-2.8l-.55-2a7 7 0 0 1-1.7-.7l-1.8 1.03-2-2 1.03-1.8a7 7 0 0 1-.7-1.7l-2-.55v-2.8l2-.55a7 7 0 0 1 .7-1.7L4.23 5.55l2-2 1.8 1.03a7 7 0 0 1 1.7-.7l.55-2h2.8l.55 2a7 7 0 0 1 1.7.7l1.8-1.03 2 2-1.03 1.8a7 7 0 0 1 .7 1.7l2 .55z" fill="currentColor"/>',
  family: '<circle cx="8" cy="7" r="3.2" fill="currentColor"/><circle cx="17" cy="9.5" r="2.4" fill="currentColor"/><path d="M2.5 20c0-4.4 2.3-7.3 5.5-7.3s5.5 2.900 5.500 7.300zM14.500 20c0-1.900-.4-3.500-1.100-4.800.9-1.100 2.200-1.700 3.600-1.700 2.700 0 4.500 2.500 4.500 6.500z" fill="currentColor"/>',
  speaker: '<path d="M4 9.500h3.500L12.500 5v14l-5-4.500H4z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  bulb: '<path d="M12 2.500a6.700 6.700 0 0 0-3.900 12.100c.7.500 1.100 1.300 1.100 2.100v.3h5.600v-.3c0-.8.4-1.600 1.100-2.100A6.700 6.700 0 0 0 12 2.500z" fill="currentColor"/><path d="M9.700 19.300h4.600M10.500 21.500h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  dash: '<path d="M13.500 2L4 13.500h6.500L9 22l10-12h-6.800z" fill="currentColor"/>',
  echo: '<path d="M4 9v6M8 6.500a8 8 0 0 1 0 11M12.300 4.500a12 12 0 0 1 0 15M16.800 2.800a16.500 16.500 0 0 1 0 18.400" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>',
  turbo: '<path d="M3 12c4-6.500 9-8.500 18-8.500-.2 9-2 14-8.500 18L11 17l-4-4z" fill="currentColor"/><circle cx="15" cy="9" r="2" fill="#1a1147"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.600" fill="currentColor"/><path d="M8 10.500V7.700a4 4 0 0 1 8 0v2.800" fill="none" stroke="currentColor" stroke-width="2.400"/>',
  check: '<path d="M4.500 12.800l5 5L19.500 7" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"/>',
  erase: '<path d="M9 5h11a1.500 1.500 0 0 1 1.500 1.500v11A1.500 1.500 0 0 1 20 19H9l-6.500-7z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><path d="M12 9.500l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  moonstone: '<path d="M14.500 3a9 9 0 1 0 6.300 14.600A7.700 7.700 0 0 1 14.500 3z" fill="currentColor"/>',
  bug: '<ellipse cx="12" cy="14.500" rx="3" ry="6" fill="currentColor"/><circle cx="12" cy="7" r="2.700" fill="currentColor"/><path d="M11 10C5 4 2 8 9.500 12.500M13 10c6-6 9-2 1.500 2.500" fill="currentColor" opacity=".55"/><path d="M12 4.300V1.500" stroke="currentColor" stroke-width="1.400"/>',
  home: '<path d="M3.500 11.500L12 4l8.500 7.500M6 10v9.500h12V10" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
  again: '<path d="M5 12a7 7 0 1 1 2.300 5.200M5 12V6.500M5 12h5.500" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="3.200" stroke-linecap="round"/>',
};

export function icon(name: keyof typeof ICONS | string, size = 24): SVGSVGElement {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" class="icon">${ICONS[name] ?? ''}</svg>`;
  return holder.content.firstElementChild as SVGSVGElement;
}

/** Text of a task: `□` becomes a drawn box, line breaks are balanced by CSS. */
export function taskText(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  text.split('□').forEach((part, i) => {
    if (i > 0) fragment.append(h('span', { class: 'box', 'aria-label': '?' }));
    fragment.append(part);
  });
  return fragment;
}

/** Everything on a screen that can be chosen, in reading order. */
export function choosable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, [tabindex="0"]')].filter((e) => e.offsetParent !== null);
}

/** Moves the focus among the buttons of a screen in the given direction. */
export function moveFocus(root: HTMLElement, direction: 'left' | 'right' | 'up' | 'down'): void {
  const items = choosable(root);
  if (items.length === 0) return;
  const now = document.activeElement as HTMLElement | null;
  if (!now || !items.includes(now)) {
    (root.querySelector<HTMLElement>('[data-first]') ?? items[0])?.focus();
    return;
  }
  const a = now.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestCost = Infinity;
  for (const item of items) {
    if (item === now) continue;
    const b = item.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax;
    const dy = b.top + b.height / 2 - ay;
    const along = direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy;
    const across = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (along < 6) continue;
    const cost = along + across * 2.4;
    if (cost < bestCost) {
      bestCost = cost;
      best = item;
    }
  }
  best?.focus();
  best?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** A figure that grows with the text around it, like everything else on the page. */
export function figureNode(figure: Figure, lang: Lang, className: string, size = 1): HTMLElement {
  const box = h('div', { class: className, html: figureSvg(figure, lang) });
  const svg = box.querySelector('svg');
  if (svg) svg.style.width = `${((Number(svg.getAttribute('width')) || 200) / 16) * size}rem`;
  return box;
}
