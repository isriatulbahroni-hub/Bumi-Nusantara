import {
  CHUNK_ZOOM,
  EARTH_RADIUS_M,
  FLOATING_ORIGIN_REBASE_M,
  MERCATOR_HALF_WORLD_M,
} from './constants';
import type { ChunkId, LatLng, Mercator, Vec3 } from './types';

const DEG = Math.PI / 180;
const MAX_LAT = 85.0511287798066;

/** Lebar satu chunk (tile z15) dalam meter Mercator. */
export const CHUNK_SIZE_M = (2 * MERCATOR_HALF_WORLD_M) / 2 ** CHUNK_ZOOM;

export function latLngToMercator(p: LatLng): Mercator {
  const lat = Math.max(-MAX_LAT, Math.min(MAX_LAT, p.lat));
  return {
    x: EARTH_RADIUS_M * p.lng * DEG,
    y: EARTH_RADIUS_M * Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2)),
  };
}

export function mercatorToLatLng(m: Mercator): LatLng {
  return {
    lat: (2 * Math.atan(Math.exp(m.y / EARTH_RADIUS_M)) - Math.PI / 2) / DEG,
    lng: m.x / EARTH_RADIUS_M / DEG,
  };
}

/** Mercator -> dunia render relatif origin: (Mx-Mx0, tinggi, -(My-My0)). */
export function mercatorToWorld(origin: Mercator, m: Mercator, height = 0): Vec3 {
  return { x: m.x - origin.x, y: height, z: -(m.y - origin.y) };
}

export function worldToMercator(origin: Mercator, w: Vec3): Mercator {
  return { x: w.x + origin.x, y: -w.z + origin.y };
}

export function chunkIdFromMercator(m: Mercator): ChunkId {
  return {
    z: CHUNK_ZOOM,
    x: Math.floor((m.x + MERCATOR_HALF_WORLD_M) / CHUNK_SIZE_M),
    y: Math.floor((MERCATOR_HALF_WORLD_M - m.y) / CHUNK_SIZE_M),
  };
}

/** Sudut barat daya chunk dalam Mercator (titik asal koordinat lokal chunk). */
export function chunkOrigin(id: ChunkId): Mercator {
  return {
    x: id.x * CHUNK_SIZE_M - MERCATOR_HALF_WORLD_M,
    y: MERCATOR_HALF_WORLD_M - (id.y + 1) * CHUNK_SIZE_M,
  };
}

export function chunkKey(id: ChunkId): string {
  return `${id.z}/${id.x}/${id.y}`;
}

/** Titik lokal chunk (meter dari sudut barat daya; x timur, y utara) -> Mercator. */
export function chunkLocalToMercator(id: ChunkId, local: readonly [number, number]): Mercator {
  const o = chunkOrigin(id);
  return { x: o.x + local[0], y: o.y + local[1] };
}

/** True bila posisi dunia sudah cukup jauh dari origin sehingga origin perlu dipindah. */
export function needsRebase(worldPos: Vec3): boolean {
  return Math.hypot(worldPos.x, worldPos.z) > FLOATING_ORIGIN_REBASE_M;
}

export interface RebaseResult {
  origin: Mercator;
  /** Geser yang harus ditambahkan ke setiap objek dunia: posisiBaru = posisiLama + shift. */
  shift: Vec3;
}

/** Pindahkan origin ke `focus` (posisi dunia saat ini). Semua objek digeser bersamaan oleh pemanggil. */
export function rebaseOrigin(origin: Mercator, focus: Vec3): RebaseResult {
  const next = worldToMercator(origin, { x: focus.x, y: 0, z: focus.z });
  return { origin: next, shift: { x: -focus.x, y: 0, z: -focus.z } };
}
