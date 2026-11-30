import type { ChunkId, LandcoverClass } from '@bumi/core';
import { hashChunkId, hashString, mixHash, unitFromHash } from './hash';
import { landcoverAt } from './landcover';
import { MeshBuilder, hexToLinear, type MeshData } from './mesh';

export type TreeShape = 'round' | 'cone' | 'palm' | 'bamboo' | 'tuft';

export interface Species {
  id: string;
  label: string;
  classes: readonly LandcoverClass[];
  shape: TreeShape;
  trunkColor: number;
  crownColor: number;
  /** Rentang tinggi (meter). */
  height: readonly [number, number];
  /** Radius tajuk pada tinggi rata-rata (meter). */
  crownRadius: number;
  /** Jumlah pohon per hektare pada kerapatan penuh. */
  perHectare: number;
}

/** Jenis khas Nusantara (docs/DESIGN.md bagian 3). Urutan tetap: menentukan hasil tebar deterministik. */
export const SPECIES: readonly Species[] = [
  { id: 'hutan', label: 'Pohon hutan hujan', classes: ['forest'], shape: 'round', trunkColor: 0x5b4630, crownColor: 0x2f6a2c, height: [12, 26], crownRadius: 4.2, perHectare: 70 },
  { id: 'jati', label: 'Jati', classes: ['forest', 'shrub'], shape: 'round', trunkColor: 0x6b5638, crownColor: 0x6f8a3a, height: [8, 15], crownRadius: 3.2, perHectare: 24 },
  { id: 'kelapa', label: 'Kelapa', classes: ['grass', 'crop', 'urban', 'bare'], shape: 'palm', trunkColor: 0x7a6a50, crownColor: 0x3f7d32, height: [10, 16], crownRadius: 3.4, perHectare: 5 },
  { id: 'sawit', label: 'Kelapa sawit', classes: ['oilpalm'], shape: 'palm', trunkColor: 0x5a4a38, crownColor: 0x2f6a2a, height: [7, 11], crownRadius: 3.6, perHectare: 130 },
  { id: 'bambu', label: 'Bambu', classes: ['shrub', 'grass'], shape: 'bamboo', trunkColor: 0x9aa84a, crownColor: 0x6f9a3a, height: [8, 12], crownRadius: 1.6, perHectare: 8 },
  { id: 'mangga', label: 'Mangga', classes: ['grass', 'crop', 'urban'], shape: 'round', trunkColor: 0x5a4632, crownColor: 0x3d7a34, height: [5, 9], crownRadius: 3.5, perHectare: 6 },
  { id: 'bakau', label: 'Bakau', classes: ['mangrove'], shape: 'round', trunkColor: 0x4a3c2c, crownColor: 0x3d5a3a, height: [4, 8], crownRadius: 2.2, perHectare: 150 },
  { id: 'padi', label: 'Rumpun padi', classes: ['paddy'], shape: 'tuft', trunkColor: 0x7a9a3a, crownColor: 0x8fc04a, height: [0.7, 1], crownRadius: 2.2, perHectare: 140 },
];

/** Sel tebar (meter): maksimal satu pohon per jenis per sel. */
export const VEG_CELL_M = 8;
/** Jumlah angka per instance pada `VegetationBatch.data`: x, y, h, skala, rotasi. */
export const INSTANCE_STRIDE = 5;
const MAX_INSTANCES_PER_CHUNK = 24000;

export interface ScatterOptions {
  id: ChunkId;
  /** Raster tutupan lahan (lihat landcover.ts). */
  raster: Uint8Array;
  sizeM: number;
  heightAt: (x: number, y: number) => number;
  /** True bila titik tidak boleh ditanami (jalan, bangunan, POI). */
  blocked?: (x: number, y: number) => boolean;
  /** Pengali kerapatan (1 = penuh). */
  density: number;
}

export interface VegetationBatch {
  species: string;
  count: number;
  /** INSTANCE_STRIDE angka per instance, koordinat lokal chunk (ENU). */
  data: Float32Array;
}

function refHeight(sp: Species): number {
  return (sp.height[0] + sp.height[1]) / 2;
}

/**
 * Tebar vegetasi deterministik dari tutupan lahan. Hasil hanya bergantung pada ChunkId, raster,
 * dan kerapatan, sehingga sama untuk semua pemain (docs/ARCHITECTURE.md bagian 5).
 */
export function scatterVegetation(o: ScatterOptions): VegetationBatch[] {
  const seed = mixHash(hashString('vegetasi'), hashChunkId(o.id));
  const cells = Math.floor(o.sizeM / VEG_CELL_M);
  const buckets: number[][] = SPECIES.map(() => []);
  let total = 0;
  const cellArea = VEG_CELL_M * VEG_CELL_M;
  for (let cy = 0; cy < cells && total < MAX_INSTANCES_PER_CHUNK; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const hBase = mixHash(seed, cy * cells + cx);
      for (let s = 0; s < SPECIES.length; s++) {
        const sp = SPECIES[s];
        const bucket = buckets[s];
        if (!sp || !bucket) continue;
        const p = Math.min(1, (sp.perHectare * o.density * cellArea) / 10000);
        if (unitFromHash(mixHash(hBase, 10 + s)) >= p) continue;
        const x = (cx + unitFromHash(mixHash(hBase, 300 + s))) * VEG_CELL_M;
        const y = (cy + unitFromHash(mixHash(hBase, 400 + s))) * VEG_CELL_M;
        const cls = landcoverAt(o.raster, o.sizeM, x, y);
        if (cls === null || !sp.classes.includes(cls)) continue;
        if (o.blocked?.(x, y)) continue;
        const v = unitFromHash(mixHash(hBase, 100 + s));
        const height = sp.height[0] + (sp.height[1] - sp.height[0]) * v;
        bucket.push(
          x,
          y,
          o.heightAt(x, y),
          height / refHeight(sp),
          unitFromHash(mixHash(hBase, 200 + s)) * Math.PI * 2,
        );
        total++;
      }
    }
  }
  const out: VegetationBatch[] = [];
  for (let s = 0; s < SPECIES.length; s++) {
    const sp = SPECIES[s];
    const bucket = buckets[s];
    if (!sp || !bucket || bucket.length === 0) continue;
    out.push({ species: sp.id, count: bucket.length / INSTANCE_STRIDE, data: Float32Array.from(bucket) });
  }
  return out;
}

/** Mesh satu pohon pada tinggi rata-rata, berpusat di (0,0,0). Dipakai bersama oleh semua instance. */
export function speciesMesh(sp: Species): MeshData {
  const b = new MeshBuilder();
  const trunk = hexToLinear(sp.trunkColor);
  const crown = hexToLinear(sp.crownColor);
  const ref = refHeight(sp);
  const r = sp.crownRadius;
  switch (sp.shape) {
    case 'round':
      b.cylinder(0, 0, 0, ref * 0.58, r * 0.14, 5, trunk);
      b.ellipsoid(0, 0, ref * 0.74, r, r, ref * 0.28, 7, 4, crown);
      break;
    case 'cone':
      b.cylinder(0, 0, 0, ref * 0.3, r * 0.12, 5, trunk);
      b.cone(0, 0, ref * 0.25, ref, r, 7, crown);
      break;
    case 'palm': {
      b.cylinder(0, 0, 0, ref, 0.16, 5, trunk);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        const tip: [number, number, number] = [dx * r, dy * r, ref - r * 0.35];
        const mid = [dx * r * 0.55, dy * r * 0.55, ref + 0.25] as const;
        b.flatTri([0, 0, ref], [mid[0] - dy * 0.5, mid[1] + dx * 0.5, mid[2]], tip, crown);
        b.flatTri([0, 0, ref], tip, [mid[0] + dy * 0.5, mid[1] - dx * 0.5, mid[2]], crown);
      }
      break;
    }
    case 'bamboo': {
      const offsets: readonly (readonly [number, number, number])[] = [
        [0.5, 0, 1],
        [-0.5, 0.1, 0.85],
        [0, 0.5, 1.1],
        [0.1, -0.5, 0.9],
      ];
      for (const [ox, oy, k] of offsets) {
        b.cylinder(ox, oy, 0, ref * k, 0.1, 4, trunk);
        b.ellipsoid(ox, oy, ref * k * 0.9, r * 0.6, r * 0.6, ref * 0.14, 5, 3, crown);
      }
      break;
    }
    case 'tuft':
      for (const [ox, oy] of [[0, 0], [0.6, 0.4], [-0.5, 0.5]] as const) {
        b.cone(ox, oy, 0, ref, r * 0.45, 5, crown);
      }
      b.cylinder(0, 0, 0, ref * 0.3, 0.03, 3, trunk);
      break;
  }
  return b.build();
}
