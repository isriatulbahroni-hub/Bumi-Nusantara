import type { MeshData, RGB } from './types';

export const rgb = (hex: number): RGB => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];

export const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** Pembangun mesh sederhana: kumpulkan simpul berwarna, hasilkan typed array. */
export class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  get triangleCount(): number {
    return this.idx.length / 3;
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGB): number {
    const i = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(c[0], c[1], c[2]);
    return i;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  /** Segitiga datar; normal dihitung dari urutan simpul (berlawanan jarum jam = depan). */
  flatTri(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    c: RGB,
  ): void {
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az;
    const vx = cx - ax,
      vy = cy - ay,
      vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len;
    ny /= len;
    nz /= len;
    const i = this.vertex(ax, ay, az, nx, ny, nz, c);
    this.vertex(bx, by, bz, nx, ny, nz, c);
    this.vertex(cx, cy, cz, nx, ny, nz, c);
    this.tri(i, i + 1, i + 2);
  }

  /** Segitiga datar yang dipaksa menghadap `towards` (arah luar) tanpa peduli urutan simpul. */
  facedTri(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    towards: readonly [number, number, number],
    col: RGB,
  ): void {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const dot = nx * towards[0] + ny * towards[1] + nz * towards[2];
    if (dot >= 0) this.flatTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], col);
    else this.flatTri(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2], col);
  }

  /** Kotak sejajar sumbu: pusat (cx, cz), dasar di y0, ukuran sx, sy, sz. */
  box(
    cx: number,
    y0: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    c: RGB,
    top?: RGB,
  ): void {
    const x0 = cx - sx / 2,
      x1 = cx + sx / 2;
    const y1 = y0 + sy;
    const z0 = cz - sz / 2,
      z1 = cz + sz / 2;
    const side = (k: number): RGB => scale(c, k);
    this.facedTri([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, 0, 1], side(0.92));
    this.facedTri([x0, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], side(0.92));
    this.facedTri([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [0, 0, -1], side(0.85));
    this.facedTri([x1, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], side(0.85));
    this.facedTri([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [1, 0, 0], side(1));
    this.facedTri([x1, y0, z1], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], side(1));
    this.facedTri([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0], side(0.78));
    this.facedTri([x0, y0, z0], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], side(0.78));
    const t = top ?? c;
    this.facedTri([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [0, 1, 0], t);
    this.facedTri([x0, y1, z0], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], t);
  }

  /** Kubah setengah bola (lintang x bujur) di atas dasar y0. */
  dome(cx: number, y0: number, cz: number, r: number, c: RGB, lat = 4, lon = 8): void {
    for (let i = 0; i < lat; i++) {
      const a0 = (i / lat) * (Math.PI / 2);
      const a1 = ((i + 1) / lat) * (Math.PI / 2);
      for (let j = 0; j < lon; j++) {
        const b0 = (j / lon) * Math.PI * 2;
        const b1 = ((j + 1) / lon) * Math.PI * 2;
        const p = (a: number, b: number): [number, number, number] => [
          cx + r * Math.cos(a) * Math.cos(b),
          y0 + r * Math.sin(a),
          cz + r * Math.cos(a) * Math.sin(b),
        ];
        const p00 = p(a0, b0),
          p01 = p(a0, b1),
          p10 = p(a1, b0),
          p11 = p(a1, b1);
        const out: [number, number, number] = [
          (p00[0] + p11[0]) / 2 - cx,
          (p00[1] + p11[1]) / 2 - y0,
          (p00[2] + p11[2]) / 2 - cz,
        ];
        this.facedTri(p00, p01, p11, out, c);
        if (i < lat - 1) this.facedTri(p00, p11, p10, out, c);
      }
    }
  }

  build(): MeshData {
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nor),
      colors: new Float32Array(this.col),
      indices: new Uint32Array(this.idx),
    };
  }
}

export const emptyMesh = (): MeshData => new MeshBuilder().build();
