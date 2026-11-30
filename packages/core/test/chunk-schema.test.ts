import { describe, expect, it } from 'vitest';
import {
  chunkAlam,
  chunkPermukiman,
  chunkTol,
  decodeHeights,
  encodeHeights,
  fixtureChunks,
  validateChunk,
} from '../src';

describe('fixtures', () => {
  it('3 chunk contoh valid menurut skema v1', () => {
    expect(fixtureChunks).toHaveLength(3);
    for (const c of fixtureChunks) {
      const r = validateChunk(JSON.parse(JSON.stringify(c)));
      expect(r.ok).toBe(true);
    }
  });

  it('isi sesuai permintaan: tol+SPBU, permukiman+pasar, alam', () => {
    expect(chunkTol.roads.some((r) => r.toll)).toBe(true);
    expect(chunkTol.pois.some((p) => p.kind === 'spbu')).toBe(true);
    expect(chunkTol.pois.some((p) => p.kind === 'gerbang_tol')).toBe(true);
    expect(chunkPermukiman.buildings.some((b) => b.use === 'house')).toBe(true);
    expect(chunkPermukiman.pois.some((p) => p.kind === 'pasar')).toBe(true);
    expect(chunkAlam.landcover.some((l) => l.cls === 'forest')).toBe(true);
    expect(chunkAlam.landcover.some((l) => l.cls === 'paddy')).toBe(true);
  });
});

describe('validateChunk', () => {
  const clone = () => JSON.parse(JSON.stringify(chunkTol)) as Record<string, unknown>;

  it('menolak masukan bukan objek', () => {
    expect(validateChunk(null).ok).toBe(false);
    expect(validateChunk('x').ok).toBe(false);
  });

  it('menolak versi salah', () => {
    const c = clone();
    c.v = 2;
    expect(validateChunk(c).ok).toBe(false);
  });

  it('menolak panjang heights yang salah', () => {
    const c = clone();
    (c.terrain as { heights: string }).heights = 'AAAA';
    const r = validateChunk(c);
    expect(r.ok).toBe(false);
  });

  it('menolak kelas jalan tak dikenal dan ring terlalu pendek', () => {
    const c = clone();
    const road = (c.roads as { cls: string }[])[0];
    const building = (c.buildings as { ring: number[][] }[])[0];
    if (!road || !building) throw new Error('fixture tanpa jalan atau bangunan');
    road.cls = 'jalan_tikus';
    building.ring = [[0, 0], [1, 1]];
    const r = validateChunk(c);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThan(1);
  });
});

describe('heights', () => {
  it('encode lalu decode mempertahankan nilai (resolusi desimeter)', () => {
    const src = Array.from({ length: 25 }, (_, i) => (i - 6) * 1.7);
    const back = decodeHeights({ res: 5, minH: 0, maxH: 0, heights: encodeHeights(src) });
    expect(back).toHaveLength(25);
    src.forEach((v, i) => expect(back[i]).toBeCloseTo(v, 1));
  });
});
