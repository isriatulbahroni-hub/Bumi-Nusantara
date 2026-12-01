import type { ChunkId } from '@bumi/core';
import { mixHash } from './hash';

/** Gaya arsitektur kasar menurut wilayah (kotak sekitar 80 km). Deterministik dari ChunkId. */
export type RegionStyle = 'genteng' | 'panggung' | 'beton';

const STYLES: readonly RegionStyle[] = ['genteng', 'genteng', 'beton', 'panggung'];

export function regionStyle(id: ChunkId): RegionStyle {
  const h = mixHash(Math.floor(id.x / 64), Math.floor(id.y / 64));
  return STYLES[h % STYLES.length] ?? 'genteng';
}
