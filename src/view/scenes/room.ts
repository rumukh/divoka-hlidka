import * as THREE from 'three';

import { emptyFrame, type FlightPath, type Frame } from '../../core/path';
import { surface } from '../surface';

/**
 * Rooms along the way: halls, attics and galleries. Their cross-section is drawn once and follows the
 * path, however it bends. A face looks into the room when its line runs clockwise as the hero sees it:
 * down the right wall, along the floor to the left, up the left wall, and back under the roof.
 */
export interface Face {
  a: readonly [x: number, y: number];
  b: readonly [x: number, y: number];
  /** Name of the surface. */
  stuff: string;
  tone: THREE.ColorRepresentation;
  /** Light at both edges. */
  shade?: readonly [number, number];
  /** Another colour or light for a piece; `n` counts them from the start of the room. */
  piece?(n: number): THREE.Color | number | undefined;
  /** Pieces that are left out: windows and doors. */
  open?(from: number, to: number): boolean;
}

export interface RoomOptions {
  from: number;
  to: number;
  /** Length of a piece, and pieces in one mesh. */
  step?: number;
  chunk?: number;
  /** Copy of the materials. */
  variant?: string;
}

interface Part {
  mesh: THREE.Mesh;
  start: number;
  end: number;
}

class Sheet {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly color: number[] = [];
  readonly index: number[] = [];
}

const tone = new THREE.Color();
const p = Array.from({ length: 4 }, () => new THREE.Vector3());
const n = new THREE.Vector3();
const d = new THREE.Vector3();

const point = (f: Frame, x: number, y: number, out: THREE.Vector3): THREE.Vector3 => out.set(f.px + f.rx * x + f.ux * y, f.py + f.ry * x + f.uy * y, f.pz + f.rz * x + f.uz * y);

export class Room {
  readonly group = new THREE.Group();
  readonly parts: Part[] = [];

  constructor(path: FlightPath, faces: readonly Face[], options: RoomOptions) {
    const { from, to, step = 6, chunk = 12, variant = '' } = options;
    const rows = Math.max(1, Math.ceil((to - from) / step));
    const frames = Array.from({ length: rows + 1 }, (_, i) => path.frame(Math.min(to, from + i * step), emptyFrame()));
    const colors = faces.map((face) => new THREE.Color(face.tone));
    for (let first = 0; first < rows; first += chunk) {
      const last = Math.min(rows, first + chunk);
      const sheets = new Map<string, Sheet>();
      faces.forEach((face, k) => {
        let sheet = sheets.get(face.stuff);
        if (!sheet) sheets.set(face.stuff, (sheet = new Sheet()));
        const wide = Math.hypot(face.b[0] - face.a[0], face.b[1] - face.a[1]);
        const [la, lb] = face.shade ?? [1, 1];
        for (let i = first; i < last; i++) {
          const s0 = from + i * step;
          const s1 = Math.min(to, s0 + step);
          if (face.open?.(s0, s1)) continue;
          const [f0, f1] = [frames[i] as Frame, frames[i + 1] as Frame];
          point(f0, ...face.a, p[0] as THREE.Vector3);
          point(f1, ...face.a, p[1] as THREE.Vector3);
          point(f1, ...face.b, p[2] as THREE.Vector3);
          point(f0, ...face.b, p[3] as THREE.Vector3);
          n.subVectors(p[1] as THREE.Vector3, p[0] as THREE.Vector3).cross(d.subVectors(p[3] as THREE.Vector3, p[0] as THREE.Vector3)).normalize();
          tone.copy(colors[k] as THREE.Color);
          const own = face.piece?.(i);
          if (own instanceof THREE.Color) tone.copy(own);
          else if (own !== undefined) tone.multiplyScalar(own);
          const at = sheet.position.length / 3;
          for (let q = 0; q < 4; q++) {
            const v = p[q] as THREE.Vector3;
            const light = q === 0 || q === 1 ? la : lb;
            sheet.position.push(v.x, v.y, v.z);
            sheet.normal.push(n.x, n.y, n.z);
            // The textures count V from the top.
            sheet.uv.push(q === 0 || q === 3 ? s0 : s1, q < 2 ? 0 : wide);
            sheet.color.push(tone.r * light, tone.g * light, tone.b * light);
          }
          sheet.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
        }
      });
      for (const [stuff, sheet] of sheets) {
        if (sheet.index.length === 0) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(sheet.position, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(sheet.normal, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(sheet.uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(sheet.color, 3));
        g.setIndex(sheet.index);
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, surface(stuff, variant));
        mesh.userData.own = true;
        mesh.matrixAutoUpdate = false;
        this.group.add(mesh);
        this.parts.push({ mesh, start: from + first * step, end: Math.min(to, from + last * step) });
      }
    }
  }

  /** Shows only what is near. */
  update(s: number, ahead = 420, behind = 50): void {
    for (const part of this.parts) part.mesh.visible = part.end > s - behind && part.start < s + ahead;
  }
}

/** The same line seen from outside: faces that look away from the room. */
export const outside = (face: Face): Face => ({ ...face, a: face.b, b: face.a, ...(face.shade ? { shade: [face.shade[1], face.shade[0]] as const } : {}) });

/** A line through several places as faces of one kind. */
export function faces(points: readonly (readonly [number, number])[], face: Omit<Face, 'a' | 'b'>): Face[] {
  return points.slice(1).map((b, i) => ({ ...face, a: points[i] as readonly [number, number], b }));
}
