import { describe, expect, it } from 'vitest';
import type { ChunkId } from '@bumi/core';
import { buildWallMesh, readFootprints } from '../src/buildings';
import type { WallMesh } from '../src/buildings';

const square = (s: number, y = 0) => [
  { x: 0, y, z: 0 },
  { x: s, y, z: 0 },
  { x: s, y, z: -s },
  { x: 0, y, z: -s },
];

/** `z` pada ChunkId bertipe literal 15 (lihat packages/core/src/types.ts). */
const CHUNK: ChunkId = { x: 0, y: 0, z: 15 };

/** Ambil mesh atau gagalkan uji (tanpa non-null assertion, dilarang ESLint strict). */
function mesh(items: Parameters<typeof buildWallMesh>[0]): WallMesh {
  const m = buildWallMesh(items);
  if (!m) throw new Error('mesh dinding tidak dibuat');
  return m;
}

describe('buildWallMesh', () => {
  it('membuat 2 segitiga per sisi dan 2n titik', () => {
    const m = mesh([{ ring: square(10), height: 12 }]);
    expect(m.vertices.length / 3).toBe(8);
    expect(m.indices.length / 3).toBe(8);
  });

  it('membuang titik penutup duplikat', () => {
    const ring = [...square(10), { x: 0, y: 0, z: 0 }];
    expect(mesh([{ ring, height: 5 }]).vertices.length / 3).toBe(8);
  });

  it('dinding naik dari sedikit di bawah tanah sampai tinggi bangunan', () => {
    const m = mesh([{ ring: square(10, 3), height: 12 }]);
    const ys = Array.from({ length: m.vertices.length / 3 }, (_, i) => m.vertices[i * 3 + 1] ?? 0);
    expect(Math.min(...ys)).toBeCloseTo(2);
    expect(Math.max(...ys)).toBeCloseTo(15);
  });

  it('menggabungkan beberapa bangunan dengan indeks yang benar', () => {
    const m = mesh([
      { ring: square(10), height: 5 },
      { ring: square(4), height: 5 },
    ]);
    expect(m.vertices.length / 3).toBe(16);
    expect(Math.max(...Array.from(m.indices))).toBe(15);
  });

  it('melewati bangunan tak valid', () => {
    expect(buildWallMesh([])).toBeNull();
    expect(buildWallMesh([{ ring: square(10), height: 0 }])).toBeNull();
    expect(buildWallMesh([{ ring: square(10), height: Number.NaN }])).toBeNull();
    expect(buildWallMesh([{ ring: square(10).slice(0, 2), height: 5 }])).toBeNull();
    const withNaN = mesh([{ ring: [{ x: Number.NaN, y: 0, z: 0 }, ...square(10)], height: 5 }]);
    expect(withNaN.vertices.length / 3).toBe(8);
  });
});

describe('readFootprints', () => {
  it('kosong bila dunia tidak punya metodenya atau metode gagal', () => {
    expect(readFootprints({}, CHUNK)).toEqual([]);
    expect(
      readFootprints(
        {
          getChunkBuildingFootprints: () => {
            throw new Error('x');
          },
        },
        CHUNK,
      ),
    ).toEqual([]);
    expect(readFootprints({ getChunkBuildingFootprints: () => null }, CHUNK)).toEqual([]);
  });

  it('memanggil metode dengan this yang benar', () => {
    const world = {
      tag: 'w',
      getChunkBuildingFootprints(this: { tag: string }) {
        return this.tag === 'w' ? [{ ring: square(5), height: 3 }] : [];
      },
    };
    expect(readFootprints(world, CHUNK)).toHaveLength(1);
  });
});
