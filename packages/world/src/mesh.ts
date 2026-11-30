/**
 * Pembangun mesh bebas-three (aman di Web Worker dan Node).
 * Semua koordinat memakai kerangka lokal chunk ENU: x timur, y utara, h atas.
 * Saat disimpan ke buffer dipetakan ke kerangka three: (x, h, -y), tanpa mengubah handedness.
 */
export type Rgb = readonly [number, number, number];

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

/** Warna sRGB heksadesimal menjadi RGB linear (vertex color three dianggap linear). */
export function hexToLinear(hex: number): Rgb {
  const c = (v: number): number => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return [c((hex >> 16) & 255), c((hex >> 8) & 255), c(hex & 255)];
}

export function scaleRgb(c: Rgb, k: number): Rgb {
  return [c[0] * k, c[1] * k, c[2] * k];
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export type Vec = readonly [number, number, number];

export class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly col: number[] = [];
  private readonly uv: number[] = [];
  private readonly idx: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  get triangleCount(): number {
    return this.idx.length / 3;
  }

  /** Tambah satu vertex (ENU). Mengembalikan indeksnya. */
  vertex(p: Vec, n: Vec, c: Rgb, u = 0, v = 0): number {
    const i = this.pos.length / 3;
    this.pos.push(p[0], p[2], -p[1]);
    this.nrm.push(n[0], n[2], -n[1]);
    this.col.push(c[0], c[1], c[2]);
    this.uv.push(u, v);
    return i;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  /** Segitiga datar (normal dari urutan CCW) dengan satu warna. */
  flatTri(a: Vec, b: Vec, c: Vec, color: Rgb): void {
    const n = normalOf(a, b, c);
    this.tri(this.vertex(a, n, color), this.vertex(b, n, color), this.vertex(c, n, color));
  }

  /** Segi empat datar (a,b,c,d berurutan CCW). UV opsional untuk keempat sudut. */
  flatQuad(a: Vec, b: Vec, c: Vec, d: Vec, color: Rgb, uvs?: readonly [number, number][]): void {
    const n = normalOf(a, b, c);
    const u = uvs ?? [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const i0 = this.vertex(a, n, color, u[0]?.[0], u[0]?.[1]);
    const i1 = this.vertex(b, n, color, u[1]?.[0], u[1]?.[1]);
    const i2 = this.vertex(c, n, color, u[2]?.[0], u[2]?.[1]);
    const i3 = this.vertex(d, n, color, u[3]?.[0], u[3]?.[1]);
    this.tri(i0, i1, i2);
    this.tri(i0, i2, i3);
  }

  /** Balok sumbu-sejajar dari (x0,y0,h0) ke (x1,y1,h1); tanpa alas bila `bottom` false. */
  box(min: Vec, max: Vec, color: Rgb, bottom = false): void {
    const [x0, y0, h0] = min;
    const [x1, y1, h1] = max;
    this.flatQuad([x0, y0, h1], [x1, y0, h1], [x1, y1, h1], [x0, y1, h1], color);
    this.flatQuad([x0, y0, h0], [x1, y0, h0], [x1, y0, h1], [x0, y0, h1], color);
    this.flatQuad([x1, y0, h0], [x1, y1, h0], [x1, y1, h1], [x1, y0, h1], color);
    this.flatQuad([x1, y1, h0], [x0, y1, h0], [x0, y1, h1], [x1, y1, h1], color);
    this.flatQuad([x0, y1, h0], [x0, y0, h0], [x0, y0, h1], [x0, y1, h1], color);
    if (bottom) this.flatQuad([x0, y1, h0], [x1, y1, h0], [x1, y0, h0], [x0, y0, h0], color);
  }

  /** Tiang/silinder segi-n tegak (tanpa tutup bawah). */
  cylinder(
    x: number,
    y: number,
    h0: number,
    h1: number,
    r: number,
    sides: number,
    color: Rgb,
  ): void {
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      const p0: Vec = [x + Math.cos(a0) * r, y + Math.sin(a0) * r, h0];
      const p1: Vec = [x + Math.cos(a1) * r, y + Math.sin(a1) * r, h0];
      const p2: Vec = [x + Math.cos(a1) * r, y + Math.sin(a1) * r, h1];
      const p3: Vec = [x + Math.cos(a0) * r, y + Math.sin(a0) * r, h1];
      this.flatQuad(p0, p1, p2, p3, color);
    }
    // tutup atas
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      this.flatTri(
        [x, y, h1],
        [x + Math.cos(a0) * r, y + Math.sin(a0) * r, h1],
        [x + Math.cos(a1) * r, y + Math.sin(a1) * r, h1],
        color,
      );
    }
  }

  /** Kerucut tegak: alas lingkaran radius r di h0, puncak di h1. */
  cone(x: number, y: number, h0: number, h1: number, r: number, sides: number, color: Rgb): void {
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      this.flatTri(
        [x + Math.cos(a0) * r, y + Math.sin(a0) * r, h0],
        [x + Math.cos(a1) * r, y + Math.sin(a1) * r, h0],
        [x, y, h1],
        color,
      );
    }
  }

  /** Elipsoid berfaset (mahkota pohon). rings = jumlah pita lintang. */
  ellipsoid(
    cx: number,
    cy: number,
    ch: number,
    rx: number,
    ry: number,
    rh: number,
    sides: number,
    rings: number,
    color: Rgb,
  ): void {
    const at = (lon: number, lat: number): Vec => [
      cx + Math.cos(lat) * Math.cos(lon) * rx,
      cy + Math.cos(lat) * Math.sin(lon) * ry,
      ch + Math.sin(lat) * rh,
    ];
    for (let r = 0; r < rings; r++) {
      const t0 = -Math.PI / 2 + (Math.PI * r) / rings;
      const t1 = -Math.PI / 2 + (Math.PI * (r + 1)) / rings;
      for (let s = 0; s < sides; s++) {
        const l0 = (s / sides) * Math.PI * 2;
        const l1 = ((s + 1) / sides) * Math.PI * 2;
        const a = at(l0, t0);
        const b = at(l1, t0);
        const c = at(l1, t1);
        const d = at(l0, t1);
        if (r === 0) this.flatTri(a, c, d, color);
        else if (r === rings - 1) this.flatTri(a, b, c, color);
        else this.flatQuad(a, b, c, d, color);
      }
    }
  }

  build(): MeshData {
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      colors: new Float32Array(this.col),
      uvs: new Float32Array(this.uv),
      indices: new Uint32Array(this.idx),
    };
  }
}

export function normalOf(a: Vec, b: Vec, c: Vec): Vec {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

export function emptyMesh(): MeshData {
  return {
    positions: new Float32Array(0),
    normals: new Float32Array(0),
    colors: new Float32Array(0),
    uvs: new Float32Array(0),
    indices: new Uint32Array(0),
  };
}

export function meshTransferables(m: MeshData): ArrayBuffer[] {
  return [
    m.positions.buffer,
    m.normals.buffer,
    m.colors.buffer,
    m.uvs.buffer,
    m.indices.buffer,
  ] as ArrayBuffer[];
}
