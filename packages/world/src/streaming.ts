import {
  CHUNK_SIZE_M,
  CHUNK_ZOOM,
  MERCATOR_HALF_WORLD_M,
  worldToMercator,
  type ChunkId,
  type Mercator,
  type Vec3,
} from '@bumi/core';

/** Posisi fokus dalam satuan chunk (kontinu): x ke timur, y ke selatan (sama arah dengan indeks tile). */
export function focusInChunks(origin: Mercator, focus: Vec3): { fx: number; fy: number } {
  const m = worldToMercator(origin, focus);
  return {
    fx: (m.x + MERCATOR_HALF_WORLD_M) / CHUNK_SIZE_M,
    fy: (MERCATOR_HALF_WORLD_M - m.y) / CHUNK_SIZE_M,
  };
}

/** Jarak (satuan chunk) dari fokus ke pusat chunk. */
export function chunkDistance(origin: Mercator, focus: Vec3, id: ChunkId): number {
  const { fx, fy } = focusInChunks(origin, focus);
  return Math.hypot(id.x + 0.5 - fx, id.y + 0.5 - fy);
}

export interface WantedChunk {
  id: ChunkId;
  dist: number;
}

/** Semua chunk yang jarak pusatnya <= radius, diurutkan dari yang terdekat. */
export function chunksAround(origin: Mercator, focus: Vec3, radius: number): WantedChunk[] {
  const { fx, fy } = focusInChunks(origin, focus);
  const span = Math.ceil(radius) + 1;
  const cx = Math.floor(fx);
  const cy = Math.floor(fy);
  const out: WantedChunk[] = [];
  for (let y = cy - span; y <= cy + span; y++) {
    for (let x = cx - span; x <= cx + span; x++) {
      const dist = Math.hypot(x + 0.5 - fx, y + 0.5 - fy);
      if (dist <= radius) out.push({ id: { z: CHUNK_ZOOM, x, y }, dist });
    }
  }
  return out.sort((a, b) => a.dist - b.dist);
}

/** Histeresis: chunk dibongkar hanya bila lebih jauh dari radius + 1 agar tidak bolak-balik di tepi. */
export function shouldUnload(dist: number, radius: number): boolean {
  return dist > radius + 1;
}
