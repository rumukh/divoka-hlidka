/** Tiny helpers for building the interface. */

import type { Figure, Lang } from '../learn/types';
import { BLOT_PATH } from './blot';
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
    else if (key === 'style' && typeof value === 'object') {
      Object.assign(element.style, value);
      for (const [name, own] of Object.entries(value)) if (name.startsWith('--')) element.style.setProperty(name, String(own));
    }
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
  forth: '<path d="M9.500 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/>',
  map: '<path d="M3 6.200l5.600-2.400 6.800 2.700L21 4.100v13.700l-5.600 2.400-6.800-2.700L3 19.900z" fill="currentColor" opacity=".35"/><path d="M3 6.200l5.600-2.400 6.800 2.700L21 4.100v13.700l-5.600 2.400-6.800-2.700L3 19.900z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6 15.500c2.500-.2 2.300-4 5-4.200s2.500 2.700 5.500-2.300" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.600 2.800"/>',
  lantern: '<path d="M8.700 6.500C8.700 3 15.300 3 15.300 6.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 7h10l1.300 3.200v6.600L17 20H7l-1.300-3.200v-6.600z" fill="currentColor"/><path d="M13.300 9.800a4 4 0 1 0 2.300 6 3.500 3.500 0 0 1-2.300-6z" fill="#141a55"/><path d="M8 22h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  bat: '<path d="M12 8.800C10.600 6.400 9.200 5.200 8.700 5c.3 1.400.4 2.500.5 3.700C5.600 7 2.500 8.300.6 11.600c2.400-.6 3.700-.1 4.200 1.700 1.700-.6 3-.2 3.600 1.500 1.300-.5 2.500 0 3.600 2.700 1.100-2.700 2.300-3.200 3.600-2.700.6-1.700 1.900-2.100 3.600-1.500.5-1.800 1.800-2.300 4.200-1.700-1.900-3.300-5-4.600-8.600-2.900.1-1.200.2-2.300.5-3.700-.5.200-1.900 1.400-3.300 3.800z" fill="currentColor"/>',
  school: '<path d="M12 4L1.800 9 12 14l10.200-5z" fill="currentColor" stroke="currentColor" stroke-width="1.200" stroke-linejoin="round"/><path d="M6 12.500v4.300c3 2.900 9 2.900 12 0v-4.300l-6 2.900z" fill="currentColor" opacity=".75"/><path d="M20.600 10v6.200" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><circle cx="20.600" cy="17.600" r="1.500" fill="currentColor"/>',
  book: '<path d="M12 6.300C9.500 4.300 6 4 2.800 4.800v13.400C6 17.400 9.500 17.700 12 19.700c2.500-2 6-2.300 9.200-1.500V4.800C18 4 14.500 4.300 12 6.300z" fill="currentColor" opacity=".35"/><path d="M12 6.300C9.500 4.300 6 4 2.800 4.800v13.400C6 17.400 9.500 17.700 12 19.700c2.500-2 6-2.300 9.200-1.500V4.800C18 4 14.500 4.300 12 6.300zm0 0v13.400" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  pages: '<path d="M6.500 2.800H15l4 4v12.400a2 2 0 0 1-2 2H6.500a2 2 0 0 1-2-2V4.800a2 2 0 0 1 2-2z" fill="currentColor"/><path d="M8 9.500h7.500M8 13h7.500M8 16.500h4.500" stroke="#141a55" stroke-width="1.800" stroke-linecap="round" opacity=".75"/><path d="M15 2.800v4h4" fill="none" stroke="#141a55" stroke-width="1.400" stroke-linejoin="round" opacity=".6"/>',
  paw: '<path d="M12 11.800c-2.900 0-5.600 3.400-5.600 5.900 0 2.600 2.700 2.500 5.600 2.500s5.600.1 5.600-2.500c0-2.500-2.700-5.900-5.600-5.900z" fill="currentColor"/><ellipse cx="4.900" cy="11.300" rx="2" ry="2.600" transform="rotate(-24 4.900 11.300)" fill="currentColor"/><ellipse cx="9.200" cy="6.800" rx="2.100" ry="2.900" transform="rotate(-7 9.200 6.800)" fill="currentColor"/><ellipse cx="14.800" cy="6.800" rx="2.100" ry="2.900" transform="rotate(7 14.800 6.800)" fill="currentColor"/><ellipse cx="19.100" cy="11.300" rx="2" ry="2.600" transform="rotate(24 19.100 11.300)" fill="currentColor"/>',
  cup: '<path d="M7 3.500h10V9a5 5 0 0 1-10 0z" fill="currentColor" stroke="currentColor" stroke-width="1.200" stroke-linejoin="round"/><path d="M7 5H3.600c0 3.400 1.200 5.200 3.800 5.600M17 5h3.400c0 3.400-1.200 5.200-3.800 5.600" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 13.500v4M8 20.300h8" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>',
  sky: '<path d="M4 17.500l5.500-9 4.700 5.200L20 5.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-dasharray="2 2.200" stroke-linecap="round"/><path d="M9.500 4.500l1 2.900 2.900 1-2.900 1-1 2.900-1-2.900-2.900-1 2.900-1zM4 14.500l.8 2.200 2.200.8-2.200.8L4 20.500l-.8-2.200-2.200-.8 2.200-.8zM14.300 10.800l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8zM20 2l.9 2.600 2.600.9-2.600.9L20 9l-.9-2.600-2.600-.9 2.600-.9z" fill="currentColor"/>',
  sums: '<path d="M6.500 3.500v7M3 7h7M14.500 7H21M4 14.500l5.500 5.500m0-5.500L4 20M14.500 15.500H21M14.500 19.500H21" stroke="currentColor" stroke-width="2.700" stroke-linecap="round"/>',
  feather: '<path d="M20.500 3.500C12 3 6.500 7 6 14.500l2.200 2.200C15.500 16.500 21 12 20.500 3.500z" fill="currentColor"/><path d="M4 20.500L14.500 9.700" stroke="#141a55" stroke-width="1.500" stroke-linecap="round"/><path d="M3.300 21.200l4-4.200" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  compass: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.300"/><path d="M16.300 7.700l-2.600 6-6 2.600 2.600-6z" fill="currentColor" stroke="currentColor" stroke-width="1.200" stroke-linejoin="round"/>',
  watch: '<path d="M9.500 2.200h5M12 2.500V6" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/><circle cx="12" cy="13.700" r="7.600" fill="none" stroke="currentColor" stroke-width="2.400"/><path d="M12 9.600v4.300l3 1.900" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>',
  door: '<path d="M4.500 21.500V11a7.500 7.500 0 0 1 15 0v10.500z" fill="currentColor"/><path d="M12 9.800a2.300 2.300 0 0 0-1.200 4.300L10 18.500h4l-.8-4.400A2.300 2.300 0 0 0 12 9.800z" fill="#141a55"/>',
  wild: '<path d="M13.300 2.500c.5 3.500 5.700 5.600 5.700 11.300a7 7 0 0 1-14 .2c0-3 1.500-4.600 2.600-6.300.6 1.600 1.300 2.300 2.300 2.700-.3-3 .9-6 3.400-7.900z" fill="currentColor"/><path d="M12 13c1.600 1.500 2.600 2.500 2.600 4.100a2.600 2.600 0 0 1-5.200 0c0-1.600 1-2.600 2.600-4.100z" fill="#141a55" opacity=".7"/>',
  dark: '<path d="M2.500 11c5 5.700 14 5.700 19 0" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/><path d="M5.300 14.200l-1.800 2.600M9.700 15.900l-.7 3M14.300 15.900l.7 3M18.700 14.200l1.800 2.600" stroke="currentColor" stroke-width="2.300" stroke-linecap="round"/>',
  mirror: '<path d="M12 2.500v19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.300 2.700"/><path d="M9 6.500v11L2.300 17.500z" fill="currentColor"/><path d="M15 6.500v11h6.700z" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linejoin="round"/>',
  wing: '<path d="M2 15.500C4 8.500 10 4.700 22 4.500c-1.600 2.400-2.200 4.700-1.800 8-2.500-.5-4.200.2-5.500 2.500-1.600-1.200-3.300-1-5 1.200-1.700-1.500-4.400-1.800-7.700-.7z" fill="currentColor"/><path d="M8 10l5 4.700M9 9.400l9.800 2.800" stroke="#141a55" stroke-width="1.300" opacity=".6" stroke-linecap="round"/>',
  shield: '<path d="M12 2.300l8 2.700v6.200c0 5-3.300 8.700-8 10.500-4.700-1.800-8-5.500-8-10.500V5z" fill="currentColor"/><path d="M13.500 7a5 5 0 1 0 3 8 4.400 4.400 0 0 1-3-8z" fill="#141a55" opacity=".75"/>',
  magnet: '<path d="M4 4h4.600v8.200a3.400 3.400 0 0 0 6.800 0V4H20v8.200a8 8 0 0 1-16 0z" fill="currentColor"/><path d="M4 8h4.600M15.400 8H20" stroke="#141a55" stroke-width="1.600"/>',
  combo: '<path d="M3.200 8.500l6 6m0-6l-6 6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M19.500 5.500h-5.300l-.7 5.300c4-1.400 6.700.2 6.700 3.500 0 3.500-3.700 5-7 3.400" fill="none" stroke="currentColor" stroke-width="2.900" stroke-linecap="round" stroke-linejoin="round"/>',
  ear: '<path d="M8 21c-1.300-3-3.700-5.500-3.700-10.300C4.300 5.600 7.600 2.500 11.300 2.500s6.900 3 6.900 7.300c0 3.600-2.600 4.700-3.600 7-1 2.400-2.300 4.700-4.700 4.700A3 3 0 0 1 8 21z" fill="currentColor"/><path d="M8.300 11c-.3-3 1.200-4.700 3.100-4.700 2 0 3.300 1.500 3.200 3.400-.1 1.900-1.900 2.400-2.900 4" fill="none" stroke="#141a55" stroke-width="1.900" stroke-linecap="round"/>',
  flag: '<path d="M5.500 2.500v19.500" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/><path d="M5.500 4c5-2.300 8 2.600 14 .4v9c-6 2.200-9-2.700-14-.4z" fill="currentColor"/>',
  heart: '<path d="M12 20.800C-2 11.500 3 3.300 8 4c2.500.3 4 2.500 4 4 0-1.500 1.500-3.700 4-4 5-.7 10 7.500-4 16.800z" fill="currentColor"/>',
  wave: '<path d="M1.500 20.500c0-9 5.500-15.500 12.500-15.500 4.500 0 7 2.800 7 5.600-1.700-1.600-5.600-2-6.600 1-.9 2.800 2 4.900 8.100 4.900v4z" fill="currentColor"/>',
  swirl: '<path d="M4 5.500h16M6.500 10h12.200M8.500 14.300h8M10.700 18.500h3.800" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/>',
  fish: '<path d="M15.500 12c0 3.500-3.200 5.700-7 5.700-3.300 0-6-2.300-7-5.700 1-3.400 3.700-5.700 7-5.700 3.800 0 7 2.200 7 5.700z" fill="currentColor"/><path d="M14.500 12L22 6.500v11z" fill="currentColor"/><circle cx="6.300" cy="10.700" r="1.300" fill="#141a55"/>',
  crown: '<path d="M3.500 18.500V7.500l5 4L12 4.500l3.500 7 5-4v11z" fill="currentColor" stroke="currentColor" stroke-width="1.400" stroke-linejoin="round"/>',
  wind: '<path d="M2.500 9h11.200c3.600 0 3.600-5 .3-5-1.500 0-2.400.9-2.500 2.200M2.500 13h16c3.700 0 3.700 5.500.2 5.500-1.600 0-2.500-1-2.600-2.300M2.500 17h8" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>',
  helmet: '<path d="M3.500 16.500C3.500 9.500 7 5 12 5s8.500 4.500 8.500 11.500z" fill="currentColor"/><path d="M1.800 18.700h20.400" stroke="currentColor" stroke-width="2.700" stroke-linecap="round"/><path d="M12 5V2.300" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M12 5.500v11" stroke="#141a55" stroke-width="1.500" opacity=".5"/>',
  swarm: '<g fill="currentColor"><ellipse cx="6.500" cy="8" rx="1.800" ry="3.200"/><ellipse cx="16.500" cy="6.500" rx="1.800" ry="3.200"/><ellipse cx="12" cy="16.500" rx="2" ry="3.600"/></g><path d="M5.500 7C3 4.500 1.700 6 4.700 8.300M7.500 7c2.500-2.500 3.800-1 .8 1.300M15.500 5.500C13 3 11.700 4.500 14.700 6.800M17.500 5.500c2.500-2.500 3.800-1 .8 1.300M10.900 15.300c-2.800-2.700-4.200-1.100-.9 1.400M13.100 15.300c2.800-2.700 4.200-1.100.9 1.400" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linecap="round"/>',
  turn: '<path d="M5 20.500v-6.700a5 5 0 0 1 5-5h9" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/><path d="M14.500 3.800l5.500 5-5.500 5" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>',
  power: '<path d="M3 9.500v5M6.300 7v10M17.700 7v10M21 9.500v5M6.300 12h11.400" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  ask: '<path d="M8 8.300C8 5.500 9.800 4 12.200 4s4.300 1.600 4.300 4c0 3.300-4.300 3.600-4.300 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12.200" cy="19.700" r="1.900" fill="currentColor"/>',
};

/** The drawing of an icon alone, for use inside of another drawing. Its field is 24 by 24. */
export const iconBody = (name: string): string => ICONS[name] ?? '';

export function icon(name: keyof typeof ICONS | string, size = 24): SVGSVGElement {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" class="icon">${ICONS[name] ?? ''}</svg>`;
  return holder.content.firstElementChild as SVGSVGElement;
}

/** Address of a picture of the game. */
export const picture = (name: string): string => new URL(`img/${name}.webp`, document.baseURI).href;

/**
 * A picture in its frame. While it is on its way, and when it cannot be had, `instead` stands in its
 * place: the name of an icon, or a drawing.
 */
export function photo(name: string, instead: string | Element, kind = ''): HTMLElement {
  const image = h('img', { alt: '', draggable: 'false', decoding: 'async' });
  const box = h('span', { class: `photo ${kind}` }, typeof instead === 'string' ? icon(instead) : instead, image);
  image.addEventListener('load', () => box.classList.add('there'));
  image.addEventListener('error', () => image.remove());
  image.src = picture(name);
  // From the memory of the browser: no flash of the stand-in.
  if (image.complete && image.naturalWidth > 0) box.classList.add('there');
  return box;
}

/** A bar that is filled to a share of its length. */
export const gauge = (share: number, kind = ''): HTMLElement => h('span', { class: `gauge ${kind}` }, h('i', { style: { width: `${Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10}%` } }));

/** Where a letter is missing, a mosquito has left a blot of ink. */
const BLOT = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${BLOT_PATH}" fill="currentColor"/><ellipse cx="14.500" cy="13.500" rx="3.200" ry="2" fill="#fff" opacity=".35" transform="rotate(-28 14.500 13.500)"/></svg>`;

/** Text of a task: `□` becomes a drawn box, `_` a blot of ink, `*this*` is marked. CSS balances the lines. */
export function taskText(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  text.split('*').forEach((piece, k) => {
    const into = k % 2 ? h('mark') : fragment;
    for (const part of piece.split(/([□_])/)) {
      if (part === '□') into.append(h('span', { class: 'box', 'aria-label': '?' }));
      else if (part === '_') into.append(h('span', { class: 'blot', 'aria-label': '?', html: BLOT }));
      else into.append(part);
    }
    if (into !== fragment) fragment.append(into);
  });
  return fragment;
}

/** Everything on a screen that can be chosen, in reading order. What only helps a mouse says `data-skip`. */
export function choosable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button:not([disabled], [data-skip]), input, select, [tabindex="0"]')].filter((e) => e.offsetParent !== null);
}

/**
 * Moves the focus among the buttons of a screen in the given direction. A button may name its neighbours
 * (`data-left`, `data-up`, ... with a selector): stops of a journey follow one another, wherever they lie.
 */
export function moveFocus(root: HTMLElement, direction: 'left' | 'right' | 'up' | 'down'): void {
  const items = choosable(root);
  if (items.length === 0) return;
  const now = document.activeElement as HTMLElement | null;
  if (!now || !items.includes(now)) {
    (root.querySelector<HTMLElement>('[data-first]') ?? items[0])?.focus();
    return;
  }
  const named = now.getAttribute(`data-${direction}`);
  const neighbour = named ? items.find((item) => item.matches(named)) : undefined;
  if (neighbour) {
    neighbour.focus({ preventScroll: true });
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
  // A long sentence has to wrap, so words on paper are set as text. A word alone is written large.
  if (figure.kind === 'paper') return h('div', { class: `${className} paper ${figure.lines.length === 1 && !figure.lines[0]?.includes(' ') ? 'word' : ''}`, lang: 'cs' }, ...figure.lines.map((line) => h('p', {}, taskText(line))));
  const box = h('div', { class: className, html: figureSvg(figure, lang) });
  const svg = box.querySelector('svg');
  if (svg) svg.style.width = `${((Number(svg.getAttribute('width')) || 200) / 16) * size}rem`;
  return box;
}
