import type { QualityLevel } from '../view/stage';
import { GEARS } from './pace';

/** Name of the graphics card, or an empty text when the browser does not tell. */
export function cardName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/** A first guess from the name. The pace of the first seconds corrects it. */
export function cardLevel(name: string): QualityLevel {
  if (/swiftshader|llvmpipe|basic render/i.test(name)) return 'low';
  if (/RTX|RX [6-9]\d{3}|Arc\(TM\) [AB]|Apple M/i.test(name)) return 'high';
  // Built into the processors of ordinary laptops.
  if (/HD Graphics/i.test(name)) return 'low';
  if (/Mali|Adreno|PowerVR/i.test(name)) return 'low';
  return 'medium';
}

const KEY = 'divoka-hlidka/speed';

/** What this computer could draw at the last visit, or null for a new card. */
export function recalledGear(card: string): number | null {
  try {
    const known = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { card?: string; level?: string; scale?: number } | null;
    if (known?.card !== card) return null;
    const gear = GEARS.findIndex((g) => g.level === known.level && g.scale === known.scale);
    return gear < 0 ? null : gear;
  } catch {
    return null;
  }
}

export function rememberGear(card: string, gear: number): void {
  const found = GEARS[gear];
  if (!found) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ card, level: found.level, scale: found.scale }));
  } catch {
    // Then it is found out again next time.
  }
}
