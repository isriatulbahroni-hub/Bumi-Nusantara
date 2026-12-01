import type { ChunkV1, LandcoverClass, LocalPoint } from '@bumi/core';
import type { RGB } from './types';
import { rgb } from './builder';

export const LANDCOVER_COLOR: Readonly<Record<LandcoverClass, RGB>> = {
  forest: rgb(0x2f5d34),
  shrub: rgb(0x5f7a3a),
  grass: rgb(0x6fa04a),
  crop: rgb(0x9bb04f),
  paddy: rgb(0x86b848),
  oilpalm: rgb(0x4a6b2f),
  water: rgb(0x2f6f9f),
  urban: rgb(0x8f8f88),
  bare: rgb(0xb59f7a),
  mangrove: rgb(0x3d6b4a),
};

export function pointInRing(x: number, y: number, ring: readonly LocalPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0])
      inside = !inside;
  }
  return inside;
}

interface Poly {
  cls: LandcoverClass;
  ring: readonly LocalPoint[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Pencari kelas tutupan lahan di titik lokal chunk. Poligon belakangan menimpa yang awal. */
export function makeLandcoverLookup(chunk: ChunkV1): (x: number, y: number) => LandcoverClass {
  const polys: Poly[] = chunk.landcover.map((l) => {
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of l.ring) {
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
    return { cls: l.cls, ring: l.ring, minX, maxX, minY, maxY };
  });
  return (x, y) => {
    for (let i = polys.length - 1; i >= 0; i--) {
      const p = polys[i];
      if (!p || x < p.minX || x > p.maxX || y < p.minY || y > p.maxY) continue;
      if (pointInRing(x, y, p.ring)) return p.cls;
    }
    return 'grass';
  };
}
