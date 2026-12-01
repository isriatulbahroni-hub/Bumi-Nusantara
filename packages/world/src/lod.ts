import { QUALITY_BUDGETS, type QualityBudget, type QualityPreset } from '@bumi/core';

/** Parameter LOD per preset. Jarak dalam satuan chunk dari titik fokus ke pusat chunk. */
export interface LodConfig {
  budget: QualityBudget;
  /** Radius streaming (chunk). Sama dengan viewChunks. */
  radius: number;
  /** Batas jarak untuk stride medan 1, lalu 2; di luarnya stride 4. */
  terrainNear: number;
  terrainMid: number;
  /** Bangunan, POI, dan lampu hanya digambar di dalam jarak ini. */
  buildingDist: number;
  poiDist: number;
  lampDist: number;
  /** Vegetasi model penuh di dalam vegNearDist; billboard di luarnya. */
  vegNearDist: number;
  vegMidDist: number;
  /** Anggaran segitiga vegetasi per chunk pada pita dekat, tengah, dan jauh. */
  vegTrisNear: number;
  vegTrisMid: number;
  vegTrisFar: number;
  shadows: boolean;
  shadowMapSize: number;
  rainDrops: number;
}

const BY_PRESET: Readonly<Record<QualityPreset, Omit<LodConfig, 'budget' | 'radius'>>> = {
  low: {
    terrainNear: 1.2,
    terrainMid: 2.2,
    buildingDist: 1.7,
    poiDist: 1.9,
    lampDist: 1.2,
    vegNearDist: 0.9,
    vegMidDist: 2,
    vegTrisNear: 12_000,
    vegTrisMid: 2_000,
    vegTrisFar: 800,
    shadows: false,
    shadowMapSize: 0,
    rainDrops: 600,
  },
  medium: {
    terrainNear: 1.6,
    terrainMid: 3.2,
    buildingDist: 2.8,
    poiDist: 3.2,
    lampDist: 2,
    vegNearDist: 1.1,
    vegMidDist: 3,
    vegTrisNear: 30_000,
    vegTrisMid: 5_000,
    vegTrisFar: 2_000,
    shadows: true,
    shadowMapSize: 1024,
    rainDrops: 1200,
  },
  high: {
    terrainNear: 2.2,
    terrainMid: 4.5,
    buildingDist: 4.5,
    poiDist: 5,
    lampDist: 3,
    vegNearDist: 1.4,
    vegMidDist: 4.5,
    vegTrisNear: 50_000,
    vegTrisMid: 6_000,
    vegTrisFar: 2_000,
    shadows: true,
    shadowMapSize: 2048,
    rainDrops: 2500,
  },
};

export function lodConfig(q: QualityPreset): LodConfig {
  const budget = QUALITY_BUDGETS[q];
  return { budget, radius: budget.viewChunks, ...BY_PRESET[q] };
}

export type TerrainBand = 0 | 1 | 2;
export type VegBand = 'near' | 'mid' | 'far';

export function terrainBand(d: number, c: LodConfig): TerrainBand {
  return d < c.terrainNear ? 0 : d < c.terrainMid ? 1 : 2;
}

export function vegBand(d: number, c: LodConfig): VegBand {
  return d < c.vegNearDist ? 'near' : d < c.vegMidDist ? 'mid' : 'far';
}

/**
 * Berapa banyak instans (dari urutan acak) yang digambar agar total segitiga <= anggaran.
 * `triPerInstance` per jenis; `counts` jumlah instans tersedia per jenis. Mengembalikan pecahan seragam.
 */
export function vegetationFraction(
  counts: readonly number[],
  triPerInstance: readonly number[],
  budgetTris: number,
): number {
  let total = 0;
  for (let i = 0; i < counts.length; i++) total += (counts[i] ?? 0) * (triPerInstance[i] ?? 0);
  if (total <= 0) return 0;
  return Math.min(1, budgetTris / total);
}
