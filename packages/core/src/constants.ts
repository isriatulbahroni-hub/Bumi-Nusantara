import type { QualityPreset } from './types';

export const CHUNK_ZOOM = 15;
export const TERRAIN_RES = 65;
export const TOLL_LANE_WIDTH_M = 4.5;
export const FLOATING_ORIGIN_REBASE_M = 2000;
export const GAME_DAY_REAL_MINUTES = 60;

/** Jari-jari bumi Web Mercator (meter). */
export const EARTH_RADIUS_M = 6378137;
/** Setengah keliling bumi pada Web Mercator (meter). */
export const MERCATOR_HALF_WORLD_M = Math.PI * EARTH_RADIUS_M;

export interface QualityBudget {
  readonly maxDrawCalls: number;
  readonly maxTriangles: number;
  /** Jarak pandang dalam jumlah chunk. */
  readonly viewChunks: number;
}

/** Anggaran performa menurut docs/DESIGN.md bagian 11. */
export const QUALITY_BUDGETS: Readonly<Record<QualityPreset, QualityBudget>> = {
  low: { maxDrawCalls: 400, maxTriangles: 300_000, viewChunks: 3 },
  medium: { maxDrawCalls: 900, maxTriangles: 1_000_000, viewChunks: 5 },
  high: { maxDrawCalls: 1500, maxTriangles: 2_000_000, viewChunks: 8 },
};
