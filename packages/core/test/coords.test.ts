import { describe, expect, it } from 'vitest';
import {
  CHUNK_SIZE_M,
  chunkIdFromMercator,
  chunkLocalToMercator,
  chunkOrigin,
  latLngToMercator,
  mercatorToLatLng,
  mercatorToWorld,
  needsRebase,
  rebaseOrigin,
  worldToMercator,
} from '../src';

const SAMPLES = [
  { lat: -6.2, lng: 106.8 }, // Jakarta
  { lat: 5.55, lng: 95.32 }, // Banda Aceh
  { lat: -8.49, lng: 140.4 }, // Merauke
  { lat: 0, lng: 0 },
];

describe('latLng <-> Mercator', () => {
  it('bolak-balik mempertahankan koordinat', () => {
    for (const p of SAMPLES) {
      const back = mercatorToLatLng(latLngToMercator(p));
      expect(back.lat).toBeCloseTo(p.lat, 9);
      expect(back.lng).toBeCloseTo(p.lng, 9);
    }
  });

  it('(0,0) berada di origin Mercator', () => {
    const m = latLngToMercator({ lat: 0, lng: 0 });
    expect(m.x).toBeCloseTo(0, 6);
    expect(m.y).toBeCloseTo(0, 6);
  });

  it('cocok dengan nilai acuan EPSG:3857 yang dikenal', () => {
    // Setengah keliling bumi Web Mercator = 20037508.342789244 m (bujur 180).
    expect(latLngToMercator({ lat: 0, lng: 180 }).x).toBeCloseTo(20037508.342789244, 3);
    // Lintang 45 derajat: y = R * ln(tan(67.5 derajat)) = 5621521.486 m.
    expect(latLngToMercator({ lat: 45, lng: 0 }).y).toBeCloseTo(5621521.486, 2);
  });
});

describe('dunia render <-> Mercator (rebase origin)', () => {
  const origin = latLngToMercator({ lat: -6.37, lng: 106.9 });

  it('sumbu: timur = +X, utara = -Z', () => {
    const east = mercatorToWorld(origin, { x: origin.x + 10, y: origin.y });
    const north = mercatorToWorld(origin, { x: origin.x, y: origin.y + 10 });
    expect(east.x).toBe(10);
    expect(east.z === 0).toBe(true);
    expect(north.z).toBe(-10);
  });

  it('bolak-balik world <-> Mercator', () => {
    const m = { x: origin.x + 123.4, y: origin.y - 567.8 };
    const back = worldToMercator(origin, mercatorToWorld(origin, m, 12));
    expect(back.x).toBeCloseTo(m.x, 9);
    expect(back.y).toBeCloseTo(m.y, 9);
  });

  it('rebase menjaga posisi global yang sama', () => {
    const m = { x: origin.x + 2500, y: origin.y + 100 };
    const w1 = mercatorToWorld(origin, m);
    expect(needsRebase(w1)).toBe(true);
    const { origin: next, shift } = rebaseOrigin(origin, w1);
    const w2 = mercatorToWorld(next, m);
    expect(w2.x).toBeCloseTo(0, 9);
    expect(w2.z + 0).toBeCloseTo(0, 9);
    expect(w1.x + shift.x).toBeCloseTo(w2.x, 9);
    expect(w1.z + shift.z).toBeCloseTo(w2.z, 9);
    expect(needsRebase(w2)).toBe(false);
  });

  it('tidak rebase di dalam ambang 2 km', () => {
    expect(needsRebase({ x: 1500, y: 0, z: 1000 })).toBe(false);
  });
});

describe('chunk', () => {
  it('lebar chunk z15 sekitar 1,2 km', () => {
    expect(CHUNK_SIZE_M).toBeGreaterThan(1200);
    expect(CHUNK_SIZE_M).toBeLessThan(1250);
  });

  it('id chunk dari Mercator lalu kembali ke origin yang memuat titik itu', () => {
    for (const p of SAMPLES) {
      const m = latLngToMercator(p);
      const id = chunkIdFromMercator(m);
      const o = chunkOrigin(id);
      expect(m.x >= o.x && m.x < o.x + CHUNK_SIZE_M).toBe(true);
      expect(m.y >= o.y && m.y < o.y + CHUNK_SIZE_M).toBe(true);
    }
  });

  it('chunk bersebelahan berbatasan persis', () => {
    const a = chunkOrigin({ z: 15, x: 26114, y: 16965 });
    const east = chunkOrigin({ z: 15, x: 26115, y: 16965 });
    const north = chunkOrigin({ z: 15, x: 26114, y: 16964 });
    expect(east.x - a.x).toBeCloseTo(CHUNK_SIZE_M, 6);
    expect(north.y - a.y).toBeCloseTo(CHUNK_SIZE_M, 6);
    expect(east.y).toBeCloseTo(a.y, 6);
  });

  it('titik lokal chunk menjadi Mercator dari sudut barat daya', () => {
    const id = { z: 15 as const, x: 26114, y: 16965 };
    const o = chunkOrigin(id);
    const m = chunkLocalToMercator(id, [100, 200]);
    expect(m.x).toBeCloseTo(o.x + 100, 9);
    expect(m.y).toBeCloseTo(o.y + 200, 9);
  });
});
