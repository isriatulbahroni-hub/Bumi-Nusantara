import { CHUNK_SIZE_M } from '../coords';
import { TERRAIN_RES } from '../constants';
import { encodeHeights, type ChunkV1, type LocalPoint } from '../chunk-schema';
import type { ChunkId } from '../types';

/** Persegi panjang sumbu-sejajar sebagai ring tertutup implisit (tanpa titik penutup). */
export function rect(x: number, y: number, w: number, h: number): LocalPoint[] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

/** Medan landai deterministik: base + amplitudo * gelombang sinus; baris dari selatan. */
export function terrain(base: number, amp: number): ChunkV1['terrain'] {
  const metres = new Float32Array(TERRAIN_RES * TERRAIN_RES);
  let min = Infinity;
  let max = -Infinity;
  for (let r = 0; r < TERRAIN_RES; r++) {
    for (let c = 0; c < TERRAIN_RES; c++) {
      const h = base + amp * (Math.sin(c / 9) + Math.cos(r / 11));
      const q = Math.round(h * 10) / 10;
      metres[r * TERRAIN_RES + c] = q;
      min = Math.min(min, q);
      max = Math.max(max, q);
    }
  }
  return { res: TERRAIN_RES, minH: min, maxH: max, heights: encodeHeights(metres) };
}

export const chunkId = (x: number, y: number): ChunkId => ({ z: 15, x, y });
export const SIZE = CHUNK_SIZE_M;
