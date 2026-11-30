import { LANDCOVER_CLASSES, type LandcoverClass } from '@bumi/core';
import { hashString, mixHash, unitFromHash } from './hash';
import {
  MeshBuilder,
  hexToLinear,
  mixRgb,
  scaleRgb,
  type MeshData,
  type Rgb,
  type Vec,
} from './mesh';
import { NO_LANDCOVER, RASTER_RES } from './landcover';

const BASE_COLORS: Readonly<Record<LandcoverClass, Rgb>> = {
  forest: hexToLinear(0x2f5d2a),
  shrub: hexToLinear(0x5f7f3a),
  grass: hexToLinear(0x6f9c43),
  crop: hexToLinear(0x9aa549),
  paddy: hexToLinear(0x8fc04a),
  oilpalm: hexToLinear(0x4a6b2c),
  water: hexToLinear(0x2f6f8f),
  urban: hexToLinear(0x8f8c83),
  bare: hexToLinear(0xa88c68),
  mangrove: hexToLinear(0x3d5a3a),
};
const DEFAULT_COLOR = BASE_COLORS.grass;
const SKIRT_DEPTH_M = 6;

export function landcoverColor(cls: LandcoverClass | null): Rgb {
  return cls ? BASE_COLORS[cls] : DEFAULT_COLOR;
}

export interface TerrainLod {
  stride: number;
  mesh: MeshData;
}

/** Stride yang dibangun: 1 (65x65), 2 (33x33), 4 (17x17). Semua membagi 64 sehingga tepi chunk selalu pas. */
export const TERRAIN_STRIDES = [1, 2, 4] as const;

/**
 * Bangun mesh medan untuk satu stride. Warna vertex diambil dari raster tutupan lahan
 * (interpolasi antar vertex menghasilkan blending halus) ditambah variasi deterministik.
 * "Rok" vertikal di keempat tepi menutup retakan T-junction antar chunk yang berbeda LOD.
 */
export function buildTerrainLod(
  heights: Float32Array,
  res: number,
  sizeM: number,
  raster: Uint8Array,
  seed: number,
  stride: number,
): MeshData {
  const b = new MeshBuilder();
  const cell = sizeM / (res - 1);
  const n = Math.floor((res - 1) / stride) + 1;
  const hAt = (c: number, r: number): number => heights[r * res + c] as number;
  const colorAt = (c: number, r: number): Rgb => {
    const rc = Math.min(RASTER_RES - 1, c * 2);
    const rr = Math.min(RASTER_RES - 1, r * 2);
    const code = raster[rr * RASTER_RES + rc] as number;
    const base =
      code === NO_LANDCOVER ? DEFAULT_COLOR : BASE_COLORS[LANDCOVER_CLASSES[code] ?? 'grass'];
    const v = unitFromHash(mixHash(seed, r * 131 + c));
    const shade = 0.88 + v * 0.24;
    return scaleRgb(base, shade);
  };

  // Vertex grid dengan normal dari beda hingga pada resolusi penuh.
  const vi = new Int32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const c = Math.min(res - 1, i * stride);
      const r = Math.min(res - 1, j * stride);
      const hl = hAt(Math.max(0, c - stride), r);
      const hr = hAt(Math.min(res - 1, c + stride), r);
      const hd = hAt(c, Math.max(0, r - stride));
      const hu = hAt(c, Math.min(res - 1, r + stride));
      const dx = (Math.min(res - 1, c + stride) - Math.max(0, c - stride)) * cell;
      const dy = (Math.min(res - 1, r + stride) - Math.max(0, r - stride)) * cell;
      const nx = -(hr - hl) / dx;
      const ny = -(hu - hd) / dy;
      const len = Math.hypot(nx, ny, 1);
      const pos: Vec = [c * cell, r * cell, hAt(c, r)];
      vi[j * n + i] = b.vertex(
        pos,
        [nx / len, ny / len, 1 / len],
        colorAt(c, r),
        (c * cell) / 16,
        (r * cell) / 16,
      );
    }
  }
  for (let j = 0; j + 1 < n; j++) {
    for (let i = 0; i + 1 < n; i++) {
      const a = vi[j * n + i] as number;
      const bb = vi[j * n + i + 1] as number;
      const c = vi[(j + 1) * n + i + 1] as number;
      const d = vi[(j + 1) * n + i] as number;
      // pembelahan diagonal berselang-seling agar tidak berpola
      if ((i + j) % 2 === 0) {
        b.tri(a, bb, c);
        b.tri(a, c, d);
      } else {
        b.tri(a, bb, d);
        b.tri(bb, c, d);
      }
    }
  }

  // Rok di tepi: strip vertikal ke bawah, normal menghadap keluar (kurang penting; dipakai warna tanah).
  const skirtColor = scaleRgb(DEFAULT_COLOR, 0.55);
  const edge = (pts: Vec[], outward: Vec): void => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const p = pts[k] as Vec;
      const q = pts[k + 1] as Vec;
      const a = b.vertex(p, outward, skirtColor);
      const bq = b.vertex(q, outward, skirtColor);
      const c = b.vertex([q[0], q[1], q[2] - SKIRT_DEPTH_M], outward, skirtColor);
      const d = b.vertex([p[0], p[1], p[2] - SKIRT_DEPTH_M], outward, skirtColor);
      // Gambar dua sisi agar terlihat dari luar maupun dalam (cull back-face aman).
      b.tri(a, bq, c);
      b.tri(a, c, d);
      b.tri(a, c, bq);
      b.tri(a, d, c);
    }
  };
  const south: Vec[] = [];
  const north: Vec[] = [];
  const west: Vec[] = [];
  const east: Vec[] = [];
  for (let k = 0; k < n; k++) {
    const t = Math.min(res - 1, k * stride);
    south.push([t * cell, 0, hAt(t, 0)]);
    north.push([t * cell, (res - 1) * cell, hAt(t, res - 1)]);
    west.push([0, t * cell, hAt(0, t)]);
    east.push([(res - 1) * cell, t * cell, hAt(res - 1, t)]);
  }
  edge(south, [0, -1, 0]);
  edge(north, [0, 1, 0]);
  edge(west, [-1, 0, 0]);
  edge(east, [1, 0, 0]);
  return b.build();
}

export function terrainSeed(id: { x: number; y: number }): number {
  return mixHash(hashString('terrain'), mixHash(id.x, id.y));
}

export { mixRgb };
