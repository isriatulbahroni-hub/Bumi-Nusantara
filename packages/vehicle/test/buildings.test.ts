import { describe, expect, it } from 'vitest';
import { buildWallMesh, readFootprints } from '../src/buildings';

const square = (s: number, y = 0) => [
  { x: 0, y, z: 0 },
  { x: s, y, z: 0 },
  { x: s, y, z: -s },
  { x: 0, y, z: -s },
];

describe('buildWallMesh', () => {
  it('membuat 2 segitiga per sisi dan 2n titik', () => {
    const m = buildWallMesh([{ ring: square(10), height: 12 }]);
    expect(m).not.toBeNull();
    expect(m!.vertices.length / 3).toBe(8);
    expect(m!.indices.length / 3).toBe(8);
  });

  it('membuang titik penutup duplikat', () => {
    const ring = [...square(10), { x: 0, y: 0, z: 0 }];
    const m = buildWallMesh([{ ring, height: 5 }]);
    expect(m!.vertices.length / 3).toBe(8);
  });

  it('dinding naik dari sedikit di bawah tanah sampai tinggi bangunan', () => {
    const m = buildWallMesh([{ ring: square(10, 3), height: 12 }])!;
    const ys = Array.from({ length: m.vertices.length / 3 }, (_, i) => m.vertices[i * 3 + 1]!);
    expect(Math.min(...ys)).toBeCloseTo(2);
    expect(Math.max(...ys)).toBeCloseTo(15);
  });

  it('menggabungkan beberapa bangunan dengan indeks yang benar', () => {
    const m = buildWallMesh([
      { ring: square(10), height: 5 },
      { ring: square(4), height: 5 },
    ])!;
    expect(m.vertices.length / 3).toBe(16);
    expect(Math.max(...m.indices)).toBe(15);
  });

  it('melewati bangunan tak valid', () => {
    expect(buildWallMesh([])).toBeNull();
    expect(buildWallMesh([{ ring: square(10), height: 0 }])).toBeNull();
    expect(buildWallMesh([{ ring: square(10), height: Number.NaN }])).toBeNull();
    expect(buildWallMesh([{ ring: square(10).slice(0, 2), height: 5 }])).toBeNull();
    expect(buildWallMesh([{ ring: [{ x: Number.NaN, y: 0, z: 0 }, ...square(10)], height: 5 }])!.vertices.length / 3).toBe(8);
  });
});

describe('readFootprints', () => {
  it('kosong bila dunia tidak punya metodenya atau metode gagal', () => {
    expect(readFootprints({}, { x: 0, y: 0 })).toEqual([]);
    expect(
      readFootprints(
        {
          getChunkBuildingFootprints: () => {
            throw new Error('x');
          },
        },
        { x: 0, y: 0 },
      ),
    ).toEqual([]);
    expect(readFootprints({ getChunkBuildingFootprints: () => null }, { x: 0, y: 0 })).toEqual([]);
  });

  it('memanggil metode dengan this yang benar', () => {
    const world = {
      tag: 'w',
      getChunkBuildingFootprints(this: { tag: string }) {
        return this.tag === 'w' ? [{ ring: square(5), height: 3 }] : [];
      },
    };
    expect(readFootprints(world, { x: 1, y: 2 })).toHaveLength(1);
  });
});
