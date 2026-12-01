import { LANDCOVER_CLASSES, type ChunkV1, type LandcoverClass, type SurfaceType } from '@bumi/core';
import { pointInRing, ringBounds } from './polygon';

/** Raster tutupan lahan: RASTER_RES x RASTER_RES titik, dua kali rapat dari grid medan (65 -> 129). */
export const RASTER_RES = 129;
/** Nilai raster untuk titik tanpa poligon tutupan lahan. */
export const NO_LANDCOVER = 255;

/** Poligon yang muncul belakangan menimpa yang sebelumnya (sama seperti urutan gambar peta). */
export function rasterizeLandcover(chunk: ChunkV1, sizeM: number): Uint8Array {
  const out = new Uint8Array(RASTER_RES * RASTER_RES).fill(NO_LANDCOVER);
  const step = sizeM / (RASTER_RES - 1);
  for (const lc of chunk.landcover) {
    const code = LANDCOVER_CLASSES.indexOf(lc.cls);
    const b = ringBounds(lc.ring);
    const c0 = Math.max(0, Math.floor(b.minX / step));
    const c1 = Math.min(RASTER_RES - 1, Math.ceil(b.maxX / step));
    const r0 = Math.max(0, Math.floor(b.minY / step));
    const r1 = Math.min(RASTER_RES - 1, Math.ceil(b.maxY / step));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (pointInRing(c * step, r * step, lc.ring)) out[r * RASTER_RES + c] = code;
      }
    }
  }
  return out;
}

export function landcoverAt(
  raster: Uint8Array,
  sizeM: number,
  x: number,
  y: number,
): LandcoverClass | null {
  const step = sizeM / (RASTER_RES - 1);
  const c = Math.min(RASTER_RES - 1, Math.max(0, Math.round(x / step)));
  const r = Math.min(RASTER_RES - 1, Math.max(0, Math.round(y / step)));
  const code = raster[r * RASTER_RES + c] ?? NO_LANDCOVER;
  return code === NO_LANDCOVER ? null : (LANDCOVER_CLASSES[code] ?? null);
}

export function surfaceForLandcover(cls: LandcoverClass | null): SurfaceType {
  switch (cls) {
    case 'water':
      return 'water';
    case 'urban':
      return 'concrete';
    case 'bare':
    case 'crop':
    case 'paddy':
    case 'mangrove':
      return 'dirt';
    default:
      return 'grass';
  }
}
