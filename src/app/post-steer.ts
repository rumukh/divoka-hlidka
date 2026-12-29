/**
 * Walking with the mouse: she runs towards the pointer. What the pointer means on the ground is worked out from the camera. Only numbers
 * here, so it can be tested.
 */

interface Point {
  x: number;
  y: number;
  z: number;
}

/** Around her nothing happens, and from so far away she runs as fast as she can. */
const STILL = 0.9;
const FULL = 2.6;
/** Nothing is farther away than this. Above the horizon the pointer only shows a direction. */
const FARTHEST = 60;

/** How far the place under the pointer is from her: to the right, and forward. `ray` leads from the eye of the camera through the pointer; `heading` is that of the way. */
export function wayTo(eye: Point, ray: Point, her: Point, heading: number): { x: number; s: number } {
  const flat = Math.hypot(ray.x, ray.z) || 1e-6;
  const level = (her.y - eye.y) / (ray.y || 1e-6);
  const far = level > 0 ? Math.min(level, FARTHEST / flat) : FARTHEST / flat;
  const dx = eye.x + ray.x * far - her.x;
  const dz = eye.z + ray.z * far - her.z;
  return { x: dx * Math.cos(heading) + dz * Math.sin(heading), s: dx * Math.sin(heading) - dz * Math.cos(heading) };
}

/** Steering from -1 to 1 for a place that is still so far away. */
export function headFor({ x, s }: { x: number; s: number }): { x: number; y: number } {
  const far = Math.hypot(x, s);
  if (far < STILL) return { x: 0, y: 0 };
  const k = Math.min(1, 0.35 + (0.65 * (far - STILL)) / (FULL - STILL)) / far;
  return { x: x * k, y: s * k };
}

/** Steering towards something on one line: nothing within `still`, everything beyond `full`. */
export function lean(away: number, still: number, full: number): number {
  const far = Math.abs(away);
  return far < still ? 0 : Math.sign(away) * Math.min(1, 0.3 + (0.7 * (far - still)) / (full - still));
}
