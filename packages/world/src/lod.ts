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
  /**
   * Batas jumlah jenis pohon yang digambar per chunk pada tiap pita. Satu jenis = satu InstancedMesh
   * = satu draw call, jadi tanpa batas ini chunk hutan campuran (8 jenis) menghabiskan draw call.
   * Jenis yang dipertahankan adalah yang paling banyak instansnya.
   */
  vegSpeciesNear: number;
  vegSpeciesMid: number;
  vegSpeciesFar: number;
  shadows: boolean;
  shadowMapSize: number;
  rainDrops: number;
}

/*
 * Penyetelan anggaran (docs/DESIGN.md bagian 11), batas atas dari geometri radius, bukan hasil ukur:
 * tanpa batas jenis, draw call preset tinggi di radius 8 bisa mencapai ~2079 (anggaran 1500) bila tiap
 * chunk punya 8 jenis pohon. Dengan batas jenis di bawah, batas atas utama menjadi ~184 / ~448 / ~1069
 * (rendah / sedang / tinggi) sebelum lintasan bayangan dan 2 objek tetap (langit, hujan).
 * Uji `budget.test.ts` mengukur angka sebenarnya pada chunk fixture dan menggagalkan uji bila melebihi.
 */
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
    vegSpeciesNear: 8,
    vegSpeciesMid: 3,
    vegSpeciesFar: 2,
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
    vegSpeciesNear: 8,
    vegSpeciesMid: 4,
    vegSpeciesFar: 2,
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
    vegSpeciesNear: 8,
    vegSpeciesMid: 4,
    vegSpeciesFar: 2,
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

/** Anggaran segitiga vegetasi per chunk untuk satu pita. */
export function vegBandBudget(band: VegBand, c: LodConfig): number {
  return band === 'near' ? c.vegTrisNear : band === 'mid' ? c.vegTrisMid : c.vegTrisFar;
}

/** Batas jumlah jenis pohon per chunk untuk satu pita. */
export function vegBandMaxSpecies(band: VegBand, c: LodConfig): number {
  return band === 'near' ? c.vegSpeciesNear : band === 'mid' ? c.vegSpeciesMid : c.vegSpeciesFar;
}

/** Bagian chunk yang digambar pada jarak tertentu. Satu-satunya aturan visibilitas (dipakai ChunkView dan uji anggaran). */
export interface VisibleParts {
  terrain: TerrainBand;
  roads: boolean;
  lamps: boolean;
  buildings: boolean;
  pois: boolean;
  vegetation: VegBand;
}

export function visibleParts(d: number, c: LodConfig): VisibleParts {
  return {
    terrain: terrainBand(d, c),
    roads: d < c.terrainMid,
    lamps: d < c.lampDist,
    buildings: d < c.buildingDist,
    pois: d < c.poiDist,
    vegetation: vegBand(d, c),
  };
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
