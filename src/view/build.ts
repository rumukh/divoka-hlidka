import * as THREE from 'three';

/** Builds simple architecture from boxes and strips, with texture coordinates in units. */
export class Builder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];
  private readonly a = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly tone = new THREE.Color();

  /** One flat four-cornered face; corners counter-clockwise as seen from its front. */
  quad(p: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], color: THREE.ColorRepresentation, size: readonly [number, number], shade: readonly [number, number, number, number] = [1, 1, 1, 1], uvStart: readonly [number, number] = [0, 0]): void {
    const start = this.position.length / 3;
    // From the diagonals: that also works when two corners are one and the face is a triangle.
    this.n.subVectors(p[2], p[0]).cross(this.a.subVectors(p[3], p[1])).normalize();
    this.tone.set(color);
    const uvs = [
      [0, 0],
      [size[0], 0],
      [size[0], size[1]],
      [0, size[1]],
    ] as const;
    p.forEach((v, i) => {
      const k = shade[i] as number;
      this.position.push(v.x, v.y, v.z);
      this.normal.push(this.n.x, this.n.y, this.n.z);
      this.uv.push(uvStart[0] + (uvs[i] as readonly [number, number])[0], uvStart[1] + (uvs[i] as readonly [number, number])[1]);
      this.color.push(this.tone.r * k, this.tone.g * k, this.tone.b * k);
    });
    this.index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  /** A box with its centre at the origin of `matrix`. */
  box(sx: number, sy: number, sz: number, matrix: THREE.Matrix4, color: THREE.ColorRepresentation, bevel = 0.06): void {
    const [x, y, z] = [sx / 2, sy / 2, sz / 2];
    const v = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(a, b, c).applyMatrix4(matrix);
    const dark = 0.72;
    const r = Math.random() * 7;
    // Faces are a little smaller than the box and joined by bevels that catch the light.
    const b = Math.min(bevel, sx / 4, sy / 4, sz / 4);
    const face = (p: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], size: [number, number], shade: [number, number, number, number] = [dark, dark, 1, 1]): void => this.quad(p, color, size, shade, [r, r * 0.7]);
    face([v(-x + b, -y + b, z), v(x - b, -y + b, z), v(x - b, y - b, z), v(-x + b, y - b, z)], [sx, sy]);
    face([v(x - b, -y + b, -z), v(-x + b, -y + b, -z), v(-x + b, y - b, -z), v(x - b, y - b, -z)], [sx, sy]);
    face([v(x, -y + b, z - b), v(x, -y + b, -z + b), v(x, y - b, -z + b), v(x, y - b, z - b)], [sz, sy]);
    face([v(-x, -y + b, -z + b), v(-x, -y + b, z - b), v(-x, y - b, z - b), v(-x, y - b, -z + b)], [sz, sy]);
    face([v(-x + b, y, z - b), v(x - b, y, z - b), v(x - b, y, -z + b), v(-x + b, y, -z + b)], [sx, sz], [1, 1, 1, 1]);
    face([v(-x + b, -y, -z + b), v(x - b, -y, -z + b), v(x - b, -y, z - b), v(-x + b, -y, z - b)], [sx, sz], [dark, dark, dark, dark]);
    if (b < 0.01) return;
    const edge = (p: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], long: number, k: number): void => this.quad(p, color, [long, b * 2], [k, k, k, k], [r, 0]);
    for (const s of [1, -1]) {
      edge(s > 0 ? [v(-x + b, y - b, z), v(x - b, y - b, z), v(x - b, y, z - b), v(-x + b, y, z - b)] : [v(x - b, y - b, -z), v(-x + b, y - b, -z), v(-x + b, y, -z + b), v(x - b, y, -z + b)], sx, 1.2);
      edge(s > 0 ? [v(x, y - b, z - b), v(x, y - b, -z + b), v(x - b, y, -z + b), v(x - b, y, z - b)] : [v(-x, y - b, -z + b), v(-x, y - b, z - b), v(-x + b, y, z - b), v(-x + b, y, -z + b)], sz, 1.2);
      edge(s > 0 ? [v(-x + b, -y, z - b), v(x - b, -y, z - b), v(x - b, -y + b, z), v(-x + b, -y + b, z)] : [v(x - b, -y, -z + b), v(-x + b, -y, -z + b), v(-x + b, -y + b, -z), v(x - b, -y + b, -z)], sx, 0.9);
      edge(s > 0 ? [v(x - b, -y, z - b), v(x - b, -y, -z + b), v(x, -y + b, -z + b), v(x, -y + b, z - b)] : [v(-x + b, -y, -z + b), v(-x + b, -y, z - b), v(-x, -y + b, z - b), v(-x, -y + b, -z + b)], sz, 0.9);
      for (const q of [1, -1]) {
        const corner: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] =
          s * q > 0
            ? [v(s * (x - b), -y + b, q * z), v(s * x, -y + b, q * (z - b)), v(s * x, y - b, q * (z - b)), v(s * (x - b), y - b, q * z)]
            : [v(s * x, -y + b, q * (z - b)), v(s * (x - b), -y + b, q * z), v(s * (x - b), y - b, q * z), v(s * x, y - b, q * (z - b))];
        edge(corner, 0.2, 1.08);
      }
    }
  }

  get empty(): boolean {
    return this.index.length === 0;
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.userData.own = true;
    return mesh;
  }
}
