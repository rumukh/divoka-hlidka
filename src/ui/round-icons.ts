import { iconBody } from './dom';

/**
 * Icons of the post: what is collected, what she can do, and who comes from behind. The field is 24 by 24, as in world 1, whose icons can be
 * had here, too. Things to collect have their own colours, everything else is drawn in the colour of the text.
 */

/** Dark parts inside of an icon. */
const DEEP = '#1b2a5c';

/** The edge of a stamp: `n` teeth on each side of a square with the corner (x, y). */
function teeth(x: number, y: number, size: number, n: number): string {
  const step = size / n;
  const r = step * 0.27;
  const flat = (step - 2 * r) / 2;
  const side = (dx: number, dy: number): string =>
    Array.from({ length: n }, () => `l${(dx * flat).toFixed(3)} ${(dy * flat).toFixed(3)}a${r.toFixed(3)} ${r.toFixed(3)} 0 0 0 ${(dx * 2 * r).toFixed(3)} ${(dy * 2 * r).toFixed(3)}l${(dx * flat).toFixed(3)} ${(dy * flat).toFixed(3)}`).join('');
  return `M${x} ${y}${side(1, 0)}${side(0, 1)}${side(-1, 0)}${side(0, -1)}z`;
}

/** Outline of a rare stamp, for empty places in a row, too. */
export const STAMP_EDGE = teeth(3, 3, 18, 6);

/** Rows of scales of a cone: middle, height, half width. */
const SCALES: readonly (readonly [number, number, number])[] = [
  [12, 4.4, 2.5], [8.6, 7, 2.5], [15.4, 7, 2.5], [12, 8.2, 2.7], [6.900, 11, 2.400], [17.100, 11, 2.400], [10, 12, 2.400], [14, 12, 2.400], [8, 15.200, 2.300], [16, 15.200, 2.300], [12, 15.800, 2.500], [10.200, 18.800, 1.900], [13.800, 18.800, 1.900],
];

const ICONS: Readonly<Record<string, string>> = {
  // To be collected.
  nut: '<g transform="translate(12 11.700) scale(11.300)"><path d="M0 .92C-.95.45-.8-.42 0-.42S.95.45 0 .92z" fill="#c9782f"/><path d="M0 .92C.36.74.95.36.72-.16.5.3.2.6 0 .92z" fill="#9a5520"/><path d="M-.78-.12C-.72-.84.72-.84.78-.12.34.1-.34.1-.78-.12z" fill="#7f9440"/><path d="M-.08-.62q0-.2.12-.32" fill="none" stroke="#5f7230" stroke-width=".13" stroke-linecap="round"/><path d="M-.36.36c0-.16.04-.24.12-.32" fill="none" stroke="#ffd9a0" stroke-width=".13" stroke-linecap="round"/></g>',
  letter: '<rect x="1.600" y="4.800" width="20.800" height="14.400" rx="2" fill="#fff4d8" stroke="#d9a441" stroke-width="1.300"/><path d="M2.700 6.200L12 13.600l9.300-7.400" fill="none" stroke="#c98a2b" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="13.300" r="2.700" fill="#d8343a"/><path d="M11 12.600a1.300 1.300 0 0 1 1.200-.7" stroke="#ff9a94" stroke-width=".8" stroke-linecap="round" fill="none"/>',
  stamp: `<path d="${STAMP_EDGE}" fill="#fff4d8" stroke="#d9a441" stroke-width=".7"/><path d="M5.400 5.400h13.200v13.200H5.400z" fill="#2f5fc4"/><path d="M12 7l1.500 3.200 3.500.4-2.600 2.400.7 3.500L12 14.800l-3.100 1.700.7-3.500L7 10.600l3.500-.4z" fill="#ffc21a"/>`,
  cone: `<path d="M12 1.800c4.300 0 8.200 4.500 8.200 9.800 0 5.800-3.800 10.600-8.200 10.600S3.800 17.400 3.800 11.600C3.800 6.300 7.700 1.800 12 1.800z" fill="#6e3f22"/>${SCALES.map(([x, y, w]) => `<path d="M${(x - w).toFixed(1)} ${y}q${w} ${(w * 2).toFixed(1)} ${(w * 2).toFixed(1)} 0q-${w}-${(w * 0.8).toFixed(1)}-${(w * 2).toFixed(1)} 0z" fill="#d08c50"/>`).join('')}`,
  // Places.
  letterbox: `<path d="M4.500 9.500a7.500 7 0 0 1 15 0v11.200a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z" fill="#f58a1f"/><path d="M7.500 10.200h9" stroke="${DEEP}" stroke-width="2.200" stroke-linecap="round"/><path d="M8 13.600h8v4.200H8z" fill="#fff4d8"/>`,
  hollow: `<path d="M12 1.500c6.200 0 9.500 4.800 9.500 11 0 4.200-1.300 7.700-2.800 10H5.300c-1.500-2.300-2.800-5.800-2.800-10 0-6.200 3.300-11 9.500-11z" fill="currentColor"/><path d="M12 5.300c3.700 0 5.600 3.300 5.600 7.500 0 3.300-.9 6-2.100 7.700h-7c-1.200-1.700-2.100-4.400-2.100-7.700 0-4.200 1.900-7.500 5.600-7.500z" fill="#2a1710"/><path d="M12 10.500c1.900 0 2.900 1.900 2.900 4.300 0 2.200-.6 4.200-1.200 5.700h-3.400c-.6-1.500-1.200-3.500-1.200-5.700 0-2.400 1-4.300 2.900-4.300z" fill="#ffb648"/>`,
  horn: '<path d="M2.600 8.300h9.200a4.600 4.600 0 1 1-4.600 4.600c0-2.900 2-4.600 4.900-4.600h3.200" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round"/><path d="M14.800 6.900c2.800-.3 5.200-1.700 6.600-3.700.5-.7 1.300-.4 1.300.4v9.400c0 .8-.8 1.100-1.300.4-1.400-2-3.800-3.400-6.600-3.700z" fill="currentColor"/>',
  calendar: `<rect x="3" y="4.500" width="18" height="17" rx="3" fill="currentColor"/><path d="M5.500 10h13v8a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" fill="${DEEP}" opacity=".8"/><path d="M8 2.500v4M16 2.500v4" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/><path d="M8.300 14.600l2.500 2.400 4.900-5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>`,
  sun: '<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 1.800v2.700M12 19.500v2.700M1.800 12h2.700M19.500 12h2.700M4.800 4.800l1.900 1.900M17.300 17.300l1.900 1.900M4.800 19.200l1.900-1.900M17.300 6.700l1.900-1.900" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>',
  course: `<path d="M12 2a3.900 3.900 0 0 1 3.900 3.900c0 2.700-1.900 3.600-1.700 6.300h4a2.300 2.300 0 0 1 2.300 2.300v2.200h-17v-2.200a2.300 2.300 0 0 1 2.300-2.300h4c.2-2.700-1.700-3.600-1.700-6.300A3.900 3.900 0 0 1 12 2z" fill="currentColor"/><path d="M4.300 20.800h15.400" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/>`,
  weights: `<path d="M12 5.500v13M7.500 20.500h9" stroke="currentColor" stroke-width="2.300" stroke-linecap="round"/><path d="M4.500 7l7.500-1.700L19.500 7" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="4.200" r="2" fill="currentColor"/><path d="M4.800 7.500L2 14.300M4.800 7.500l2.800 6.800M19.200 7.500l-2.800 6.800M19.200 7.500l2.800 6.800" stroke="currentColor" stroke-width="1.300" stroke-linecap="round"/><path d="M1.300 14.300h7a3.500 3.500 0 0 1-7 0zM15.700 14.300h7a3.500 3.500 0 0 1-7 0z" fill="currentColor"/>`,
  // What she does.
  run: `<g transform="translate(7.300 4.200) scale(.690)">${iconBody('paw')}</g><path d="M1.800 8.500h5M1 13h4.600M2.600 17.500h4.200" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>`,
  jump: '<path d="M3.500 18.800C4.600 9.800 8.400 5.200 12.600 5.200c3.300 0 5.400 2.500 6.300 6.300" fill="none" stroke="currentColor" stroke-width="2.900" stroke-linecap="round"/><path d="M14.600 10.300l4.600 3.900 2.900-5.300" fill="none" stroke="currentColor" stroke-width="2.900" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.500 21.800h5M14.500 21.800h7" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" opacity=".6"/>',
  glide: '<path d="M12 1.800c1.500 0 2.600 1.100 2.700 2.600l6.700-2.100c.9-.3 1.500.8.900 1.500l-3.500 4.300c.7 2.200.7 4.700 0 6.900l3 3.900c.6.8-.1 1.800-1 1.500l-5.700-1.700c-.4 1.400-1.500 2.800-3.100 3.800-1.600-1-2.700-2.400-3.100-3.800l-5.700 1.700c-.9.3-1.600-.7-1-1.500l3-3.900c-.7-2.200-.7-4.700 0-6.900L1.700 3.800c-.6-.7 0-1.800.9-1.500l6.700 2.100C9.400 2.900 10.500 1.800 12 1.800z" fill="currentColor"/><path d="M9.300 5.600C7.900 8.300 7.700 12.500 9 16.200M14.700 5.600c1.400 2.700 1.600 6.900.3 10.600" fill="none" stroke="' + DEEP + '" stroke-width="1.200" stroke-linecap="round" opacity=".5"/>',
  climb: `<path d="M3 1.500h7.500c-.8 3.400-.6 6.600 0 10s.5 7-.5 11H3z" fill="currentColor" opacity=".62"/><path d="M5.800 5v4M7.600 12.500v4.500" stroke="${DEEP}" stroke-width="1.500" stroke-linecap="round" opacity=".6"/><path d="M17 21V6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M12.500 9.500L17 4.500l4.500 5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  hide: `<path d="M.8 21.500c-.3-2.900.6-4.900 2.400-5.700-.9-2 .1-4.200 2.200-4.700-.2-2.100 1.500-3.700 3.500-3.500C9.600 5.900 11 5 12.400 5.300c1.300-.7 3-.3 3.700 1 1.900-.2 3.400 1.300 3.300 3.200 1.900.6 2.800 2.600 2 4.400 1.600 1 2.200 3.900 1.800 7.600z" fill="#6f9a3e"/><path d="M4 21.500c.2-3 1.300-4.600 3-5M9 9.500l1.500 2M15.800 8l-1.600 1.700M19.800 12.500l-2 .9M20.500 21.500c-.1-2.300-.8-3.600-1.900-4.200" fill="none" stroke="#48692a" stroke-width="1.300" stroke-linecap="round"/><path d="M6.300 14.800c1.700-2.300 9.700-2.300 11.400 0 .8 1.800-.3 3.900-2.600 4.300-1.700.2-4.500.2-6.200 0-2.300-.4-3.400-2.500-2.600-4.300z" fill="#2b3a1c"/><circle cx="9.400" cy="16" r="1.900" fill="#fff"/><circle cx="14.600" cy="16" r="1.900" fill="#fff"/><circle cx="9.700" cy="16.100" r="1" fill="${DEEP}"/><circle cx="14.300" cy="16.100" r="1" fill="${DEEP}"/>`,
  express: `<path d="M9.700 6h11.100a1.700 1.700 0 0 1 1.700 2l-1.400 8.600a1.700 1.700 0 0 1-1.700 1.400H8.300a1.700 1.700 0 0 1-1.700-2L8 7.400A1.700 1.700 0 0 1 9.700 6z" fill="currentColor"/><path d="M8.900 7.700l5.300 4.900 7-4.900" fill="none" stroke="${DEEP}" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.700 8.500h2.600M1 12.200h3.700M2 16h2" stroke="currentColor" stroke-width="2.100" stroke-linecap="round"/>`,
  nose: '<path d="M12 13.200c-2.900 0-5.300-2.900-5.300-5C6.700 6.300 9.100 5.500 12 5.500s5.300.8 5.300 2.700c0 2.100-2.400 5-5.300 5z" fill="currentColor"/><path d="M12 13v2.700M12 15.700c-.6 2.500-4.300 3-5.500.8M12 15.700c.6 2.500 4.300 3 5.500.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5.300 12.500l-4-1M5.500 14.800l-3.800.8M18.700 12.500l4-1M18.500 14.800l3.800.8" stroke="currentColor" stroke-width="1.500" stroke-linecap="round"/>',
  // Hunters.
  eye: `<path d="M12 5C6.800 5 3 9 1.300 12 3 15 6.800 19 12 19s9-4 10.700-7C21 9 17.200 5 12 5z" fill="currentColor"/><circle cx="12" cy="12" r="4.600" fill="#fff"/><circle cx="12" cy="12" r="2.600" fill="${DEEP}"/>`,
  net: '<path d="M12 3C6 3 2.300 8.500 1.800 17.500c0 1.200.7 1.800 1.700 1.800h17c1 0 1.700-.6 1.700-1.800C21.700 8.500 18 3 12 3z" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 3c-3.200 3.600-4.500 9-4.500 16.300M12 3c3.200 3.600 4.500 9 4.500 16.300M12 3v16.300M3.800 9.700c5 1.700 11.400 1.700 16.400 0M2.300 14.700c6 1.700 13.400 1.700 19.400 0" fill="none" stroke="currentColor" stroke-width="1.400"/><circle cx="3" cy="20.500" r="1.500" fill="currentColor"/><circle cx="12" cy="20.700" r="1.500" fill="currentColor"/><circle cx="21" cy="20.500" r="1.500" fill="currentColor"/>',
  hunter: '<path d="M1.500 15.500c3.200 2.200 17.800 2.200 21 0 .5-.4.200-1.100-.4-1.100-1.900 0-3.500-.7-4.300-2.200-1-3-2.200-6.700-5.800-6.700s-4.800 3.700-5.800 6.700c-.8 1.500-2.400 2.200-4.300 2.200-.6 0-.9.7-.4 1.100z" fill="currentColor"/><path d="M15.300 6.500c.4-3 2.200-4.700 5.200-5.200.2 3-1.300 5.700-4 7.700z" fill="#d8343a"/><path d="M12 19.200c-1.700 0-3 2-6.500 1.300 1.500 1.700 4.700 1.900 6.500.2 1.800 1.700 5 1.500 6.500-.2-3.500.7-4.800-1.300-6.500-1.300z" fill="currentColor"/>',
  // What comes from behind.
  marten: `<path d="M4.200 9.200C2.300 6.500 2.600 3.300 4.300 2.800c1.700-.4 3.500 1 4.500 2.700 2-.8 4.400-.8 6.400 0 1-1.700 2.800-3.100 4.500-2.700 1.700.5 2 3.700.1 6.400.6 3.400-.7 6.900-3 9.300C15.400 20 13.800 21.500 12 21.500s-3.400-1.500-4.800-3c-2.300-2.400-3.600-5.900-3-9.300z" fill="currentColor"/><path d="M12 21.500c-1.800 0-3.400-1.500-4.800-3 .3-2.200 2.300-3.800 4.800-3.800s4.500 1.600 4.800 3.800c-1.400 1.500-3 3-4.800 3z" fill="#fff4d8"/><path d="M6.600 10.300l3.600 1.500M17.400 10.300l-3.600 1.500" stroke="${DEEP}" stroke-width="2.100" stroke-linecap="round"/><path d="M12 18.700c-1 0-1.700-.8-1.700-1.400h3.400c0 .6-.7 1.400-1.700 1.400z" fill="${DEEP}"/>`,
  cheese: `<circle cx="12" cy="12" r="10.200" fill="currentColor"/><path d="M12 12l10-3.200a10.200 10.200 0 0 1-2 9.500z" fill="${DEEP}" opacity=".32"/><circle cx="7.500" cy="8.500" r="1.900" fill="${DEEP}" opacity=".45"/><circle cx="8.500" cy="15.500" r="2.400" fill="${DEEP}" opacity=".45"/><circle cx="13.500" cy="6.300" r="1.300" fill="${DEEP}" opacity=".45"/><circle cx="14.300" cy="18" r="1.400" fill="${DEEP}" opacity=".45"/>`,
  snowball: `<circle cx="12.500" cy="12.500" r="9.700" fill="currentColor"/><path d="M6.500 9c1-2 2.700-3.200 4.700-3.500M8 17.500c2.700 1.900 6 1.900 8.500.2M16.500 7.200c1.300 1 2 2.300 2.300 3.700M11 11.500c1.500-.9 3-.5 3.800.7" fill="none" stroke="${DEEP}" stroke-width="1.700" stroke-linecap="round" opacity=".45"/><circle cx="2.800" cy="5" r="1.500" fill="currentColor"/><circle cx="3.500" cy="20.300" r="1.200" fill="currentColor"/>`,
  avalanche: '<path d="M1.500 21.500V7.200c2 .3 3.600 1.500 4.300 3.100 1.900-1.500 4.900-.9 5.900 1.600 2-.8 4.300.3 4.900 2.500 1.500-.3 3 .5 3.600 1.900 1.700.2 2.700 2.600 1.300 5.200z" fill="currentColor"/><circle cx="12.500" cy="6" r="1.900" fill="currentColor"/><circle cx="17.500" cy="9.600" r="1.500" fill="currentColor"/><circle cx="8.300" cy="3.300" r="1.300" fill="currentColor"/>',
  // The jay who knows the way.
  jay: `<path d="M3.500 21.500c-.7-6.700 1-12.400 5-15.300C7.700 4.400 7.500 3 8 1.700c1.200 1.200 2.500 2 4.300 2.400 4 .9 6.300 3.600 6.500 7.300.2 5.100-3.600 8.300-5.800 10.100z" fill="#dba287"/><path d="M8 1.700c1.200 1.200 2.500 2 4.300 2.400.9.200 1.700.500 2.400.8-2.300-.2-4.300.200-6.200 1.300C7.700 4.400 7.500 3 8 1.700z" fill="#b8765c"/><path d="M18.300 8.600l4.700 2.200c.4.200.4.700 0 .9l-4.400 1.800z" fill="${DEEP}"/><path d="M18.600 12.200c-.9 2.300-2.800 3.700-5.300 3.900 1-1.500 2.700-3.200 5.300-3.900z" fill="${DEEP}"/><circle cx="14.600" cy="8.900" r="1.900" fill="#fff"/><circle cx="14.900" cy="8.900" r="1.100" fill="${DEEP}"/><path d="M4.200 15.500c1.800.4 3.300 1.500 4.300 3.200M3.600 18.700c1.200.3 2.200 1 3 2.100" stroke="#3f8fe8" stroke-width="1.900" stroke-linecap="round"/>`,
};

/** The drawing of an icon alone, for use inside of another one. */
export const postIconBody = (name: string): string => ICONS[name] ?? iconBody(name);

/** An icon of the post, or one of world 1. */
export function postIcon(name: string, size = 24): SVGSVGElement {
  const holder = document.createElement('template');
  holder.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" class="icon">${postIconBody(name)}</svg>`;
  return holder.content.firstElementChild as SVGSVGElement;
}

export const POST_ICONS: readonly string[] = Object.keys(ICONS);
