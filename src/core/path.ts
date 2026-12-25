/**
 * The line a level is flown along. A level is a list of sections; each section bends the path by an
 * angle and climbs or dives, so level scripts read like a flight plan instead of a list of points.
 *
 * Path space: `s` runs along the line, `x` to the right, `y` up. World space: Y up, start heading
 * towards -Z.
 */

export interface PathSection {
  /** Length in units. */
  length: number;
  /** Change of heading over the section in degrees, positive = to the right. */
  turn?: number;
  /** Pitch in degrees that the section settles at, positive = climbing. */
  climb?: number;
  /** Change of height over the section, in units; the path is level at its end. Wins over `climb`. */
  rise?: number;
  /** Half width and half height of the flight corridor at the end of the section. */
  width?: number;
  height?: number;
}

export interface Frame {
  /** Position. */
  px: number;
  py: number;
  pz: number;
  /** Tangent (forward), right and up vectors. */
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  ry: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  /** Corridor half sizes. */
  width: number;
  height: number;
}

export const emptyFrame = (): Frame => ({ px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: -1, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, width: 9, height: 5 });

const ease = (t: number): number => t * t * (3 - 2 * t);
/** Derivative of `ease`: how fast a smooth turn happens at `t`. */
const easeRate = (t: number): number => 6 * t * (1 - t);

export class FlightPath {
  readonly length: number;
  /** Start of every section. */
  readonly starts: number[] = [];
  private readonly count: number;
  private readonly data: Float64Array;
  private static readonly STRIDE = 7;

  constructor(sections: readonly PathSection[], start: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }) {
    this.length = sections.reduce((sum, s) => sum + s.length, 0);
    this.count = Math.ceil(this.length) + 2;
    this.data = new Float64Array(this.count * FlightPath.STRIDE);
    let heading = 0;
    let pitch = sections[0]?.rise === undefined ? (sections[0]?.climb ?? 0) * (Math.PI / 180) : 0;
    let width = sections[0]?.width ?? 9;
    let height = sections[0]?.height ?? 5;
    let { x, y, z } = start;
    let index = 0;
    let begin = 0;
    let headingAt = heading;
    let pitchAt = pitch;
    let widthAt = width;
    let heightAt = height;
    this.starts.push(0);
    for (let i = 0; i < this.count; i++) {
      const at = Math.min(i, this.length);
      while (index < sections.length - 1 && at >= begin + (sections[index] as PathSection).length) {
        const done = sections[index] as PathSection;
        begin += done.length;
        headingAt += ((done.turn ?? 0) * Math.PI) / 180;
        pitchAt = done.rise !== undefined ? 0 : done.climb === undefined ? pitchAt : (done.climb * Math.PI) / 180;
        widthAt = done.width ?? widthAt;
        heightAt = done.height ?? heightAt;
        index++;
        this.starts.push(begin);
      }
      const section = sections[index] as PathSection;
      const t = Math.min(1, (at - begin) / section.length);
      heading = headingAt + (((section.turn ?? 0) * Math.PI) / 180) * ease(t);
      const settle = Math.min(1, t * 2);
      if (section.rise !== undefined) pitch = pitchAt * (1 - ease(settle)) + Math.atan((section.rise * easeRate(t)) / section.length);
      else pitch = section.climb === undefined ? pitchAt : pitchAt + ((section.climb * Math.PI) / 180 - pitchAt) * ease(settle);
      width = widthAt + ((section.width ?? widthAt) - widthAt) * ease(t);
      height = heightAt + ((section.height ?? heightAt) - heightAt) * ease(t);
      const o = i * FlightPath.STRIDE;
      this.data[o] = x;
      this.data[o + 1] = y;
      this.data[o + 2] = z;
      this.data[o + 3] = heading;
      this.data[o + 4] = pitch;
      this.data[o + 5] = width;
      this.data[o + 6] = height;
      x += Math.sin(heading) * Math.cos(pitch);
      y += Math.sin(pitch);
      z -= Math.cos(heading) * Math.cos(pitch);
    }
  }

  /** Index of the section at `s`. */
  section(s: number): number {
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if ((this.starts[mid] as number) <= s) low = mid;
      else high = mid - 1;
    }
    return low;
  }

  frame(s: number, out: Frame = emptyFrame()): Frame {
    const clamped = Math.min(Math.max(s, 0), this.count - 1.001);
    const i = Math.floor(clamped);
    const t = clamped - i;
    const a = i * FlightPath.STRIDE;
    const b = a + FlightPath.STRIDE;
    const d = this.data;
    const mix = (k: number): number => (d[a + k] as number) + ((d[b + k] as number) - (d[a + k] as number)) * t;
    const heading = mix(3);
    const pitch = mix(4);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const ch = Math.cos(heading);
    const sh = Math.sin(heading);
    out.tx = sh * cp;
    out.ty = sp;
    out.tz = -ch * cp;
    out.rx = ch;
    out.ry = 0;
    out.rz = sh;
    // up = right x forward
    out.ux = out.ry * out.tz - out.rz * out.ty;
    out.uy = out.rz * out.tx - out.rx * out.tz;
    out.uz = out.rx * out.ty - out.ry * out.tx;
    // Outside the path, continue straight on.
    const extra = s - clamped;
    out.px = mix(0) + out.tx * extra;
    out.py = mix(1) + out.ty * extra;
    out.pz = mix(2) + out.tz * extra;
    out.width = mix(5);
    out.height = mix(6);
    return out;
  }

  /** World position of a point in path space. */
  point(s: number, x: number, y: number, out: { x: number; y: number; z: number }): void {
    const f = this.frame(s, scratch);
    out.x = f.px + f.rx * x + f.ux * y;
    out.y = f.py + f.ry * x + f.uy * y;
    out.z = f.pz + f.rz * x + f.uz * y;
  }

  heading(s: number): number {
    const i = Math.min(Math.max(Math.round(s), 0), this.count - 1);
    return this.data[i * FlightPath.STRIDE + 3] as number;
  }

  /** Distance from a world point (x, z) to the path, and the nearest `s`. Coarse but quick. */
  nearest(x: number, z: number, step = 8, from = 0, to = this.length): { s: number; distance: number; y: number } {
    let best = Infinity;
    let at = from;
    const look = (s: number): void => {
      const i = Math.min(Math.max(Math.round(s), 0), this.count - 1) * FlightPath.STRIDE;
      const dx = (this.data[i] as number) - x;
      const dz = (this.data[i + 2] as number) - z;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        at = s;
      }
    };
    for (let s = from; s <= to; s += step) look(s);
    const centre = at;
    for (let s = centre - step; s <= centre + step; s += 1) if (s >= from && s <= to) look(s);
    const i = Math.min(Math.max(Math.round(at), 0), this.count - 1) * FlightPath.STRIDE;
    return { s: at, distance: Math.sqrt(best), y: this.data[i + 1] as number };
  }
}

const scratch = emptyFrame();
