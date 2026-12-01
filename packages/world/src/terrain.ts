import type { LandcoverClass } from '@bumi/core';
import { MeshBuilder, mix, scale } from './builder';
import { LANDCOVER_COLOR } from './landcover';
import type { MeshData, RGB } from './types';

export const SKIRT_DEPTH_M = 8;

/** Pengambil tinggi (meter, mentah) dengan interpolasi bilinear di koordinat lokal chunk. */
export function makeHeightSampler(
  heights: Float32Array,
  res: number,
  sizeM: number,
): (x: number, y: number) => number {
  const cell = sizeM / (res - 1);
  return (x, y) => {
    const fx = Math.min(Math.max(x / cell, 0), res - 1);
    const fy = Math.min(Math.max(y / cell, 0), res - 1);
    const c0 = Math.min(Math.floor(fx), res - 2);
    const r0 = Math.min(Math.floor(fy), res - 2);
    const tx = fx - c0;
    const ty = fy - r0;
    const h = (r: number, c: number): number => heights[r * res + c] ?? 0;
    const a = h(r0, c0) * (1 - tx) + h(r0, c0 + 1) * tx;
    const b = h(r0 + 1, c0) * (1 - tx) + h(r0 + 1, c0 + 1) * tx;
    return a * (1 - ty) + b * ty;
  };
}

/** Variasi warna halus deterministik agar medan tidak terlihat rata. */
function tint(c: RGB, x: number, y: number): RGB {
  const n = Math.sin(x * 0.047) * Math.cos(y * 0.053) + 0.5 * Math.sin(x * 0.19 + y * 0.13);
  return scale(c, 1 + n * 0.07);
}

/**
 * Mesh medan. `step` melewati sampel (1, 2, 4, ...) untuk LOD; res-1 harus habis dibagi step.
 * Rok (skirt) di keempat tepi menutup celah retak antar-chunk yang beda LOD.
 * Warna simpul = rata-rata kelas tutupan lahan di sekitar simpul (blending).
 */
export function buildTerrain(
  heights: Float32Array,
  res: number,
  sizeM: number,
  baseH: number,
  step: number,
  classAt: (x: number, y: number) => LandcoverClass,
): MeshData {
  const cell = sizeM / (res - 1);
  const n = Math.floor((res - 1) / step) + 1;
  const b = new MeshBuilder();
  const h = (r: number, c: number): number =>
    heights[Math.min(Math.max(r, 0), res - 1) * res + Math.min(Math.max(c, 0), res - 1)] ?? 0;

  const colorAt = (x: number, y: number): RGB => {
    const reach = cell * step * 0.5;
    let r = 0,
      g = 0,
      bl = 0;
    const offs: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [reach, 0],
      [-reach, 0],
      [0, reach],
      [0, -reach],
    ];
    for (const [ox, oy] of offs) {
      const c = LANDCOVER_COLOR[classAt(x + ox, y + oy)];
      r += c[0];
      g += c[1];
      bl += c[2];
    }
    return tint([r / 5, g / 5, bl / 5], x, y);
  };

  const index = (i: number, j: number): number => i * n + j;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const r = i * step;
      const c = j * step;
      const x = c * cell;
      const y = r * cell;
      const dhdx = (h(r, c + 1) - h(r, c - 1)) / (2 * cell);
      const dhdy = (h(r + 1, c) - h(r - 1, c)) / (2 * cell);
      let nx = -dhdx,
        ny = 1,
        nz = dhdy;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const cls = classAt(x, y);
      const col = cls === 'water' ? mix(LANDCOVER_COLOR.water, colorAt(x, y), 0.3) : colorAt(x, y);
      b.vertex(x, h(r, c) - baseH - (cls === 'water' ? 0.6 : 0), -y, nx, ny, nz, col);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = index(i, j),
        bb = index(i, j + 1),
        cc = index(i + 1, j),
        d = index(i + 1, j + 1);
      // Dilihat dari atas (x timur, y utara): a -> bb -> d berlawanan jarum jam.
      b.tri(a, bb, d);
      b.tri(a, d, cc);
    }
  }

  // Rok pada empat tepi.
  const edge: number[][] = [
    Array.from({ length: n }, (_, j) => index(0, j)),
    Array.from({ length: n }, (_, j) => index(n - 1, n - 1 - j)),
    Array.from({ length: n }, (_, i) => index(n - 1 - i, 0)),
    Array.from({ length: n }, (_, i) => index(i, n - 1)),
  ];
  const data = b.build();
  const skirt = new MeshBuilder();
  const base = data.positions.length / 3;
  for (let k = 0; k < base; k++) {
    skirt.vertex(
      data.positions[k * 3] ?? 0,
      data.positions[k * 3 + 1] ?? 0,
      data.positions[k * 3 + 2] ?? 0,
      data.normals[k * 3] ?? 0,
      data.normals[k * 3 + 1] ?? 1,
      data.normals[k * 3 + 2] ?? 0,
      [data.colors[k * 3] ?? 0, data.colors[k * 3 + 1] ?? 0, data.colors[k * 3 + 2] ?? 0],
    );
  }
  for (let k = 0; k < data.indices.length; k += 3) {
    skirt.tri(data.indices[k] ?? 0, data.indices[k + 1] ?? 0, data.indices[k + 2] ?? 0);
  }
  const edgeOrders: ReadonlyArray<{ list: number[]; flip: boolean }> = [
    { list: edge[0] ?? [], flip: false },
    { list: edge[1] ?? [], flip: false },
    { list: edge[2] ?? [], flip: false },
    { list: edge[3] ?? [], flip: false },
  ];
  for (const { list } of edgeOrders) {
    const dup: number[] = [];
    for (const v of list) {
      dup.push(
        skirt.vertex(
          data.positions[v * 3] ?? 0,
          (data.positions[v * 3 + 1] ?? 0) - SKIRT_DEPTH_M,
          data.positions[v * 3 + 2] ?? 0,
          0,
          1,
          0,
          [data.colors[v * 3] ?? 0, data.colors[v * 3 + 1] ?? 0, data.colors[v * 3 + 2] ?? 0],
        ),
      );
    }
    for (let k = 0; k < list.length - 1; k++) {
      const a = list[k] ?? 0,
        c = list[k + 1] ?? 0,
        da = dup[k] ?? 0,
        dc = dup[k + 1] ?? 0;
      // Urutan tepi berlawanan jarum jam dari atas, jadi sisi luar ada di kanan arah jalan.
      skirt.tri(a, da, dc);
      skirt.tri(a, dc, c);
    }
  }
  return skirt.build();
}
