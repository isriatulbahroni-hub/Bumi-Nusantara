import type { ChunkId, Vec3 } from '@bumi/core';

/** Footprint satu bangunan: cincin tertutup (koordinat dunia render) dan tinggi ekstrusi. */
export interface Footprint {
  id?: unknown;
  ring: readonly Vec3[];
  height: number;
}

export interface WallMesh {
  vertices: Float32Array;
  indices: Uint32Array;
}

/** Dinding ditanam sedikit ke bawah tanah agar tidak ada celah di lereng. */
const SINK_M = 1;
const MAX_HEIGHT_M = 500;

const finite = (p: Vec3): boolean => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

/**
 * Gabungkan dinding semua bangunan satu chunk menjadi satu trimesh (satu collider per chunk).
 * Hanya dinding (tanpa atap): kendaraan tidak pernah di atas atap, dan sinar kamera tetap terhalang.
 * Mengembalikan null bila tidak ada bangunan yang valid.
 */
export function buildWallMesh(items: readonly Footprint[]): WallMesh | null {
  const verts: number[] = [];
  const idx: number[] = [];
  for (const b of items) {
    if (!Number.isFinite(b.height) || b.height <= 0) continue;
    const ring = b.ring.filter(finite);
    const first = ring[0];
    const last = ring[ring.length - 1];
    // Buang titik penutup yang sama dengan titik awal.
    if (first && last && ring.length > 1 && Math.hypot(first.x - last.x, first.z - last.z) < 1e-6) ring.pop();
    const n = ring.length;
    if (n < 3) continue;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of ring) {
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const base = minY - SINK_M;
    const top = maxY + Math.min(b.height, MAX_HEIGHT_M);
    const o = verts.length / 3;
    for (const p of ring) verts.push(p.x, base, p.z);
    for (const p of ring) verts.push(p.x, top, p.z);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      idx.push(o + i, o + j, o + n + j, o + i, o + n + j, o + n + i);
    }
  }
  if (idx.length === 0) return null;
  return { vertices: new Float32Array(verts), indices: new Uint32Array(idx) };
}

/**
 * Ambil footprint dari layanan dunia. `getChunkBuildingFootprints` belum ada di kontrak `IWorldService`
 * (CC-2), tetapi `WorldService` milik A3 sudah menyediakannya; bila tidak ada, hasilnya kosong.
 */
export function readFootprints(world: unknown, id: ChunkId): Footprint[] {
  const fn = (world as { getChunkBuildingFootprints?: (c: ChunkId) => Footprint[] | null | undefined })
    .getChunkBuildingFootprints;
  if (typeof fn !== 'function') return [];
  try {
    return fn.call(world, id) ?? [];
  } catch {
    return [];
  }
}
