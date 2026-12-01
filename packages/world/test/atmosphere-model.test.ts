import { describe, expect, it } from 'vitest';
import { skyColors, sunState, weatherAt, weatherTarget, type Weather } from '../src/atmosphere-model';
import { lodConfig, terrainBand, vegBand, vegetationFraction } from '../src/lod';

describe('sunState', () => {
  it('siang hari: matahari tinggi dan terang penuh', () => {
    const s = sunState(12);
    expect(s.elevation).toBeGreaterThan(1.2);
    expect(s.daylight).toBeCloseTo(1, 5);
  });

  it('tengah malam: gelap penuh', () => {
    const s = sunState(0);
    expect(s.elevation).toBeLessThan(0);
    expect(s.night).toBeCloseTo(1, 5);
  });

  it('terbit di timur (06.00) dan terbenam di barat (18.00)', () => {
    expect(sunState(6).dir[0]).toBeGreaterThan(0.5);
    expect(sunState(18).dir[0]).toBeLessThan(-0.5);
    const dawn = sunState(6).daylight;
    expect(dawn).toBeGreaterThan(0);
    expect(dawn).toBeLessThan(1);
  });

  it('arah matahari satuan', () => {
    for (const h of [0, 5, 9, 12, 15, 19, 23.5]) {
      const d = sunState(h).dir;
      expect(Math.hypot(d[0], d[1], d[2])).toBeCloseTo(1, 6);
    }
  });
});

describe('weather', () => {
  it('deterministik untuk hari dan jam yang sama', () => {
    for (let day = 0; day < 20; day++) {
      for (const h of [0, 5, 11, 17, 23]) expect(weatherAt(day, h)).toBe(weatherAt(day, h));
    }
  });

  it('ketiga jenis cuaca muncul pada rentang panjang', () => {
    const seen = new Set<Weather>();
    for (let day = 0; day < 400; day++) for (let b = 0; b < 8; b++) seen.add(weatherAt(day, b * 3));
    expect(seen.has('cerah')).toBe(true);
    expect(seen.has('mendung')).toBe(true);
    expect(seen.has('hujan')).toBe(true);
  });

  it('target hujan: awan penuh, hujan penuh, kabut lebih dekat', () => {
    const t = weatherTarget('hujan');
    expect(t.rain).toBe(1);
    expect(t.cloud).toBe(1);
    expect(t.fogScale).toBeLessThan(weatherTarget('cerah').fogScale);
  });
});

describe('skyColors', () => {
  it('malam tanpa sinar matahari; siang cerah paling terang; mendung meredam', () => {
    expect(skyColors(sunState(0), 0).sunIntensity).toBeCloseTo(0, 6);
    const clear = skyColors(sunState(12), 0).sunIntensity;
    const cloudy = skyColors(sunState(12), 1).sunIntensity;
    expect(clear).toBeGreaterThan(2);
    expect(cloudy).toBeLessThan(clear);
  });
});

describe('lod', () => {
  it('radius mengikuti anggaran preset', () => {
    expect(lodConfig('low').radius).toBe(3);
    expect(lodConfig('medium').radius).toBe(5);
    expect(lodConfig('high').radius).toBe(8);
  });

  it('band medan dan vegetasi menurut jarak', () => {
    const c = lodConfig('medium');
    expect(terrainBand(0.1, c)).toBe(0);
    expect(terrainBand(c.terrainNear + 0.1, c)).toBe(1);
    expect(terrainBand(c.terrainMid + 0.1, c)).toBe(2);
    expect(vegBand(0.1, c)).toBe('near');
    expect(vegBand(c.vegNearDist + 0.1, c)).toBe('mid');
    expect(vegBand(c.vegMidDist + 0.1, c)).toBe('far');
  });

  it('pecahan vegetasi mematuhi anggaran segitiga', () => {
    expect(vegetationFraction([100], [10], 500)).toBeCloseTo(0.5, 6);
    expect(vegetationFraction([100], [10], 5000)).toBe(1);
    expect(vegetationFraction([], [], 100)).toBe(0);
  });
});
