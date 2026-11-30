import { QUALITY_BUDGETS, type QualityPreset } from '@bumi/core';

/** Pengaturan LOD dan streaming per preset kualitas (anggaran: docs/DESIGN.md bagian 11). */
export interface LodConfig {
  /** Jari-jari streaming dalam chunk. */
  viewChunks: number;
  /** Jarak chunk (Chebyshev) terjauh yang masih memakai stride medan 1. */
  stride1Max: number;
  /** Jarak chunk terjauh yang masih memakai stride medan 2; lebih jauh memakai stride 4. */
  stride2Max: number;
  buildingsMax: number;
  propsMax: number;
  vegetationMax: number;
  /** Pengali kerapatan vegetasi (1 = penuh). */
  vegetationDensity: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Setengah lebar kotak bayangan di sekitar kamera (meter). */
  shadowExtent: number;
  maxConcurrentLoads: number;
  rainDrops: number;
}

const CONFIGS: Readonly<Record<QualityPreset, LodConfig>> = {
  low: {
    viewChunks: QUALITY_BUDGETS.low.viewChunks,
    stride1Max: 0,
    stride2Max: 1,
    buildingsMax: 2,
    propsMax: 2,
    vegetationMax: 1,
    vegetationDensity: 0.35,
    shadows: false,
    shadowMapSize: 512,
    shadowExtent: 60,
    maxConcurrentLoads: 1,
    rainDrops: 500,
  },
  medium: {
    viewChunks: QUALITY_BUDGETS.medium.viewChunks,
    stride1Max: 1,
    stride2Max: 2,
    buildingsMax: 3,
    propsMax: 3,
    vegetationMax: 2,
    vegetationDensity: 0.7,
    shadows: true,
    shadowMapSize: 1024,
    shadowExtent: 90,
    maxConcurrentLoads: 2,
    rainDrops: 1000,
  },
  high: {
    viewChunks: QUALITY_BUDGETS.high.viewChunks,
    stride1Max: 2,
    stride2Max: 4,
    buildingsMax: 6,
    propsMax: 5,
    vegetationMax: 4,
    vegetationDensity: 1,
    shadows: true,
    shadowMapSize: 2048,
    shadowExtent: 140,
    maxConcurrentLoads: 3,
    rainDrops: 2000,
  },
};

export function lodConfig(quality: QualityPreset): LodConfig {
  return CONFIGS[quality];
}

/** Stride medan untuk chunk pada jarak `dist` chunk (Chebyshev) dari chunk fokus. */
export function terrainStrideFor(dist: number, cfg: LodConfig): 1 | 2 | 4 {
  if (dist <= cfg.stride1Max) return 1;
  if (dist <= cfg.stride2Max) return 2;
  return 4;
}
