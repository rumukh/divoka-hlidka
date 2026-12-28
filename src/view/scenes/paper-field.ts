import { sheet } from './paper-print';

/** How far every place of a drawing is from the edge of what is white in it. Cut edges and wet ink need that to have a thickness. */

/** Squared distances along one line, after Felzenszwalb and Huttenlocher. */
function envelope(f: Float32Array, n: number, out: Float32Array, v: Int16Array, z: Float32Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  const cross = (q: number, p: number): number => ((f[q] as number) + q * q - (f[p] as number) - p * p) / (2 * q - 2 * p);
  for (let q = 1; q < n; q++) {
    let s = cross(q, v[k] as number);
    while (s <= (z[k] as number)) s = cross(q, v[--k] as number);
    v[++k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] as number) < q) k++;
    const p = v[k] as number;
    out[q] = (q - p) ** 2 + (f[p] as number);
  }
}

/** Squared distance of every pixel from an edge. `start`: what is known of it before, by how much of the pixel is covered. */
function distances(n: number, start: (i: number) => number): Float32Array {
  const field = Float32Array.from({ length: n * n }, (_, i) => start(i));
  const [line, out, z] = [new Float32Array(n), new Float32Array(n), new Float32Array(n + 1)];
  const v = new Int16Array(n);
  for (const [step, stride] of [[1, n], [n, 1]] as const) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) line[i] = field[j * stride + i * step] as number;
      envelope(line, n, out, v, z);
      for (let i = 0; i < n; i++) field[j * stride + i * step] = out[i] as number;
    }
  }
  return field;
}

/** `draw` paints white on a black square of `n` pixels. Gives back pixels, above 0 inside of the white; the first row is the lowest one of a texture. */
export function distanceField(n: number, draw: (pen: CanvasRenderingContext2D) => void): Float32Array {
  const pen = sheet(n, n, '#000000');
  pen.fillStyle = pen.strokeStyle = '#ffffff';
  draw(pen);
  const { data } = pen.getImageData(0, 0, n, n);
  // Pixels on the edge are covered in part, and that says exactly where it runs.
  const part = (i: number): number => (data[i * 4] as number) / 255;
  const from = (share: number): number => (share >= 1 ? 0 : share <= 0 ? 1e6 : Math.max(0, 0.5 - share) ** 2);
  const [out, within] = [distances(n, (i) => from(part(i))), distances(n, (i) => from(1 - part(i)))];
  return Float32Array.from(out, (d, i) => Math.sqrt(within[i] as number) - Math.sqrt(d));
}
