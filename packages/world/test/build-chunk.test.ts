import { fixtureChunks } from '@bumi/core';
import { describe, expect, it } from 'vitest';
import { buildChunk, makeHeightFn } from '../src/build-chunk';
import type { MeshData } from '../src/mesh';
import { SPECIES } from '../src/vegetation';
import { TiledFixtureChunkSource } from '../src/chunk-source';

function expectValidMesh(m: MeshData): void {
  const verts = m.positions.length / 3;
  expect(m.positions.length % 3).toBe(0);
  expect(m.normals.length).toBe(m.positions.length);
  expect(m.colors.length).toBe(m.positions.length);
  expect(m.uvs.length).toBe(verts * 2);
  expect(m.indices.length % 3).toBe(0);
  for (let i = 0; i < m.indices.length; i++) {
    expect(m.indices[i] ?? 0).toBeLessThan(verts);
  }
  for (let i = 0; i < m.positions.length; i++) expect(Number.isFinite(m.positions[i])).toBe(true);
}

describe('buildChunk (fixture)', () => {
  it('menghasilkan mesh valid untuk semua fixture', () => {
    for (const chunk of fixtureChunks) {
      const b = buildChunk(chunk);
      expect(b.terrain).toHaveLength(3);
      for (const m of [...b.terrain, b.roads, b.lamps, b.buildingWalls, b.buildingRoofs, b.pois]) {
        expectValidMesh(m);
      }
      expect(b.stats.terrainTriangles).toBeGreaterThan(0);
    }
  });

  it('LOD medan makin kasar: segitiga stride 1 >= stride 2 >= stride 4', () => {
    const b = buildChunk(fixtureChunks[0] ?? (undefined as never));
    const t = b.terrain.map((m) => m.indices.length);
    expect(t[0] ?? 0).toBeGreaterThanOrEqual(t[1] ?? 0);
    expect(t[1] ?? 0).toBeGreaterThanOrEqual(t[2] ?? 0);
  });

  it('vegetasi deterministik: dua kali bangun menghasilkan data identik', () => {
    for (const chunk of fixtureChunks) {
      const a = buildChunk(chunk);
      const b = buildChunk(chunk);
      expect(a.stats.vegetationInstances).toBe(b.stats.vegetationInstances);
      for (const sp of SPECIES) {
        const x = a.vegetation[sp];
        const y = b.vegetation[sp];
        expect(Boolean(x)).toBe(Boolean(y));
        if (x && y) expect(Array.from(x)).toEqual(Array.from(y));
      }
    }
  });

  it('instans vegetasi berada di dalam chunk', () => {
    for (const chunk of fixtureChunks) {
      const b = buildChunk(chunk);
      for (const sp of SPECIES) {
        const arr = b.vegetation[sp];
        if (!arr) continue;
        for (let i = 0; i < arr.length; i += 5) {
          expect(arr[i] ?? 0).toBeGreaterThanOrEqual(0);
          expect(arr[i + 1] ?? 0).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});

describe('makeHeightFn', () => {
  it('grid datar mengembalikan tinggi yang sama di mana saja', () => {
    const res = 5;
    const f = makeHeightFn(new Float32Array(res * res).fill(7), res, 100);
    expect(f(0, 0)).toBe(7);
    expect(f(50, 50)).toBeCloseTo(7, 6);
    expect(f(100, 100)).toBeCloseTo(7, 6);
  });

  it('interpolasi bilinear di tengah sel', () => {
    const res = 2;
    const f = makeHeightFn(new Float32Array([0, 10, 20, 30]), res, 10);
    expect(f(5, 5)).toBeCloseTo(15, 6);
  });
});

describe('TiledFixtureChunkSource', () => {
  it('mengganti id fixture dengan id yang diminta', async () => {
    const s = new TiledFixtureChunkSource();
    const c = await s.load({ z: 15, x: 123, y: 456 });
    expect(c?.id).toEqual({ z: 15, x: 123, y: 456 });
  });
});
