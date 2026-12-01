import type { LodConfig } from './lod';

export interface QualitySlot {
  key: string;
  /** Jarak fokus ke pusat chunk (satuan chunk). */
  dist: number;
  /** True bila ChunkView sudah terpasang. */
  ready: boolean;
}

export interface QualityChangePlan {
  /** Chunk di luar radius baru: dibongkar (atau unduhan dibatalkan). */
  unload: string[];
  /** Chunk siap yang tetap: geometri dipertahankan, hanya LOD dan vegetasi yang disesuaikan. */
  restyle: string[];
}

/**
 * Rencana pergantian preset kualitas. Geometri hasil worker (BuiltChunk) tidak bergantung pada preset
 * (semua LOD medan dan semua instans vegetasi dibangun sekali), jadi chunk di dalam radius baru tidak
 * dimuat ulang dan tidak dibangun ulang. Chunk baru (radius membesar) dimuat oleh streaming biasa.
 */
export function planQualityChange(
  slots: readonly QualitySlot[],
  next: Pick<LodConfig, 'radius'>,
): QualityChangePlan {
  const unload: string[] = [];
  const restyle: string[] = [];
  for (const s of slots) {
    if (s.dist > next.radius) unload.push(s.key);
    else if (s.ready) restyle.push(s.key);
  }
  return { unload, restyle };
}
