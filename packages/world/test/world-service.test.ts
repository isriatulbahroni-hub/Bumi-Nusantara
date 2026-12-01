import {
  CHUNK_SIZE_M,
  chunkAlam,
  chunkOrigin,
  chunkPermukiman,
  chunkTol,
  decodeHeights,
  type ChunkV1,
} from '@bumi/core';
import { describe, expect, it } from 'vitest';
import { makeHeightFn } from '../src/build-chunk';
import { pointInRing } from '../src/polygon';
import { WorldService } from '../src/world-service';

function centeredOn(chunk: ChunkV1): WorldService {
  const o = chunkOrigin(chunk.id);
  const svc = new WorldService({ x: o.x + CHUNK_SIZE_M / 2, y: o.y + CHUNK_SIZE_M / 2 });
  svc.addChunk(chunk);
  return svc;
}

describe('WorldService', () => {
  it('menyimpan dan membongkar chunk', () => {
    const svc = centeredOn(chunkTol);
    expect(svc.isChunkLoaded(chunkTol.id)).toBe(true);
    svc.removeChunk(chunkTol.id);
    expect(svc.isChunkLoaded(chunkTol.id)).toBe(false);
    expect(svc.sampleGround(0, 0)).toBeNull();
  });

  it('data tabrakan: grid tinggi dan posisi sudut barat daya', () => {
    const svc = centeredOn(chunkTol);
    const c = svc.getChunkCollisionData(chunkTol.id);
    expect(c).not.toBeNull();
    expect(c?.heights.length).toBe((c?.res ?? 0) * (c?.res ?? 0));
    expect(c?.sizeM).toBeCloseTo(CHUNK_SIZE_M, 6);
    expect(c?.originWorld.x).toBeCloseTo(-CHUNK_SIZE_M / 2, 3);
    expect(c?.originWorld.z).toBeCloseTo(CHUNK_SIZE_M / 2, 3);
    expect(svc.getChunkCollisionData({ z: 15, x: 1, y: 1 })).toBeNull();
  });

  it('sampleGround: tinggi medan di pusat chunk, null di luar chunk termuat', () => {
    const svc = centeredOn(chunkTol);
    const g = svc.sampleGround(0, 0);
    expect(g).not.toBeNull();
    expect(['asphalt', 'concrete', 'dirt', 'grass', 'sand', 'water']).toContain(g?.surface);
    if (g && g.surface !== 'asphalt') {
      const hf = makeHeightFn(decodeHeights(chunkTol.terrain), chunkTol.terrain.res, CHUNK_SIZE_M);
      expect(g.height).toBeCloseTo(hf(CHUNK_SIZE_M / 2, CHUNK_SIZE_M / 2), 4);
    }
    expect(svc.sampleGround(5 * CHUNK_SIZE_M, 0)).toBeNull();
  });

  it('getRoadSegments: satu segmen per jalan dengan titik dunia', () => {
    const svc = centeredOn(chunkTol);
    const segs = svc.getRoadSegments(chunkTol.id);
    expect(segs).toHaveLength(chunkTol.roads.length);
    for (const s of segs) expect(s.pts.length).toBeGreaterThanOrEqual(2);
  });

  it('buildingAt menemukan bangunan di dalam footprint', () => {
    const chunk = chunkPermukiman;
    const svc = centeredOn(chunk);
    const o = chunkOrigin(chunk.id);
    void o;
    const b = chunk.buildings.find((x) => {
      const cx = x.ring.reduce((s, p) => s + p[0], 0) / x.ring.length;
      const cy = x.ring.reduce((s, p) => s + p[1], 0) / x.ring.length;
      return pointInRing(cx, cy, x.ring);
    });
    if (!b) return;
    const cx = b.ring.reduce((s, p) => s + p[0], 0) / b.ring.length;
    const cy = b.ring.reduce((s, p) => s + p[1], 0) / b.ring.length;
    const info = svc.buildingAt(cx - CHUNK_SIZE_M / 2, -(cy - CHUNK_SIZE_M / 2));
    expect(info).not.toBeNull();
    expect(info?.areaM2 ?? 0).toBeGreaterThan(0);
  });

  it('buildingAt null di ruang kosong luar chunk', () => {
    const svc = centeredOn(chunkAlam);
    expect(svc.buildingAt(9 * CHUNK_SIZE_M, 0)).toBeNull();
  });

  it('poisNear menemukan POI pertama pada radius kecil', () => {
    const chunk = chunkPermukiman.pois.length > 0 ? chunkPermukiman : chunkTol;
    const svc = centeredOn(chunk);
    const p = chunk.pois[0];
    if (!p) return;
    const found = svc.poisNear(p.x - CHUNK_SIZE_M / 2, -(p.y - CHUNK_SIZE_M / 2), 5);
    expect(found.map((f) => f.id)).toContain(p.id);
  });

  it('footprint bangunan berupa cincin tertutup (CC-2)', () => {
    const svc = centeredOn(chunkPermukiman);
    const fps = svc.getChunkBuildingFootprints(chunkPermukiman.id);
    expect(fps).toHaveLength(chunkPermukiman.buildings.length);
    const first = fps[0];
    if (first) {
      expect(first.ring[0]).toEqual(first.ring[first.ring.length - 1]);
      expect(first.height).toBeGreaterThan(0);
    }
  });

  it('setFocus jauh memindahkan origin dan memberi tahu pelanggan (CC-4)', () => {
    const svc = centeredOn(chunkTol);
    const before = { ...svc.origin };
    const events: { sx: number; sz: number }[] = [];
    const off = svc.onRebase((e) => events.push({ sx: e.shift.x, sz: e.shift.z }));
    svc.setFocus({ x: 100, y: 0, z: 0 });
    expect(svc.origin).toEqual(before);
    expect(events).toHaveLength(0);
    svc.setFocus({ x: 3000, y: 5, z: 0 });
    expect(svc.origin.x).toBeCloseTo(before.x + 3000, 3);
    expect(events).toHaveLength(1);
    expect(events[0]?.sx).toBeCloseTo(-3000, 6);
    expect(svc.focus.x).toBe(0);
    off();
    svc.setFocus({ x: 0, y: 0, z: 4000 });
    expect(events).toHaveLength(1);
  });
});
