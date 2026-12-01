import { CHUNK_SIZE_M, chunkOrigin, chunkTol } from '@bumi/core';
import { describe, expect, it } from 'vitest';
import { chunkDistance, chunksAround, shouldUnload } from '../src/streaming';

const o = chunkOrigin(chunkTol.id);
const origin = { x: o.x + CHUNK_SIZE_M / 2, y: o.y + CHUNK_SIZE_M / 2 };
const focus = { x: 0, y: 0, z: 0 };

describe('streaming', () => {
  it('jarak ke chunk tempat fokus berada hampir nol', () => {
    expect(chunkDistance(origin, focus, chunkTol.id)).toBeCloseTo(0, 5);
  });

  it('radius kecil hanya memuat chunk fokus', () => {
    const list = chunksAround(origin, focus, 0.4);
    expect(list).toHaveLength(1);
    expect(list[0]?.id.x).toBe(chunkTol.id.x);
    expect(list[0]?.id.y).toBe(chunkTol.id.y);
  });

  it('radius 1,01 memuat chunk fokus dan empat tetangga, terdekat lebih dulu', () => {
    const list = chunksAround(origin, focus, 1.01);
    expect(list).toHaveLength(5);
    expect(list[0]?.id).toEqual(chunkTol.id);
    for (let i = 1; i < list.length; i++) {
      expect((list[i]?.dist ?? 0) >= (list[i - 1]?.dist ?? 0)).toBe(true);
    }
  });

  it('jumlah chunk bertambah menurut radius preset', () => {
    const n3 = chunksAround(origin, focus, 3).length;
    const n5 = chunksAround(origin, focus, 5).length;
    const n8 = chunksAround(origin, focus, 8).length;
    expect(n3).toBeLessThan(n5);
    expect(n5).toBeLessThan(n8);
  });

  it('histeresis pembongkaran', () => {
    expect(shouldUnload(3.5, 3)).toBe(false);
    expect(shouldUnload(4.2, 3)).toBe(true);
  });
});
