import { hashString, mixHash, unitFromHash } from './hash';

export type Weather = 'cerah' | 'mendung' | 'hujan';

export interface SunState {
  /** Arah ke matahari (satuan) di dunia render: X timur, Y atas, Z selatan. */
  dir: readonly [number, number, number];
  /** Ketinggian matahari di atas horizon (radian), negatif di malam hari. */
  elevation: number;
  /** 0 (malam) .. 1 (siang penuh), halus di sekitar fajar/senja. */
  daylight: number;
  /** 1 - daylight. */
  night: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * Matahari di khatulistiwa: terbit timur pukul 06.00, puncak 12.00, terbenam barat 18.00.
 * Sedikit miring ke utara-selatan agar bayangan tidak persis lurus.
 */
export function sunState(hour: number): SunState {
  const h = ((hour % 24) + 24) % 24;
  const angle = ((h - 6) / 12) * Math.PI; // 0 timur, PI/2 zenit, PI barat
  const el = Math.sin(angle) * 1.25; // puncak ~72 derajat
  const horiz = Math.cos(el);
  const dir: [number, number, number] = [Math.cos(angle) * horiz, Math.sin(el), 0.28 * horiz];
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const elevation = Math.asin(dir[1] / len);
  const daylight = smooth(-0.08, 0.28, elevation);
  return {
    dir: [dir[0] / len, dir[1] / len, dir[2] / len],
    elevation,
    daylight,
    night: 1 - daylight,
  };
}

/**
 * Cuaca deterministik dari hari dan jam game (blok 3 jam), sama untuk semua pemain.
 * Kira-kira 60% cerah, 25% mendung, 15% hujan.
 */
export function weatherAt(day: number, hour: number): Weather {
  const block = Math.floor((((hour % 24) + 24) % 24) / 3);
  const u = unitFromHash(mixHash(hashString('cuaca'), mixHash(day, block)));
  if (u < 0.6) return 'cerah';
  if (u < 0.85) return 'mendung';
  return 'hujan';
}

export interface WeatherTarget {
  cloud: number;
  rain: number;
  /** Pengali jarak kabut. */
  fogScale: number;
}

export function weatherTarget(w: Weather): WeatherTarget {
  switch (w) {
    case 'cerah':
      return { cloud: 0.1, rain: 0, fogScale: 1 };
    case 'mendung':
      return { cloud: 0.7, rain: 0, fogScale: 0.8 };
    case 'hujan':
      return { cloud: 1, rain: 1, fogScale: 0.55 };
  }
}

export type RgbTuple = readonly [number, number, number];

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpRgb = (a: RgbTuple, b: RgbTuple, t: number): [number, number, number] => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

const ZENITH_DAY: RgbTuple = [0.2, 0.45, 0.85];
const HORIZON_DAY: RgbTuple = [0.62, 0.78, 0.95];
const ZENITH_NIGHT: RgbTuple = [0.01, 0.02, 0.06];
const HORIZON_NIGHT: RgbTuple = [0.04, 0.06, 0.12];
const OVERCAST_DAY: RgbTuple = [0.52, 0.56, 0.6];
const DUSK: RgbTuple = [0.95, 0.5, 0.25];

export interface SkyColors {
  zenith: [number, number, number];
  horizon: [number, number, number];
  fog: [number, number, number];
  sunColor: [number, number, number];
  sunIntensity: number;
  hemiIntensity: number;
}

/** Warna langit dan kabut menurut posisi matahari dan tutupan awan (0..1). */
export function skyColors(sun: SunState, cloud: number): SkyColors {
  const d = sun.daylight;
  let zenith = lerpRgb(ZENITH_NIGHT, ZENITH_DAY, d);
  let horizon = lerpRgb(HORIZON_NIGHT, HORIZON_DAY, d);
  // semburat fajar/senja saat matahari rendah
  const twilight = clamp01(1 - Math.abs(sun.elevation) / 0.25) * (d > 0.02 ? 1 : 0.4);
  horizon = lerpRgb(horizon, DUSK, twilight * 0.55 * (1 - cloud * 0.6));
  const grey = lerpRgb(OVERCAST_DAY, [0.02, 0.025, 0.035], 1 - d);
  zenith = lerpRgb(zenith, grey, cloud * 0.85);
  horizon = lerpRgb(horizon, grey, cloud * 0.8);
  const fog = lerpRgb(horizon, zenith, 0.1);
  const sunColor = lerpRgb([1, 0.62, 0.35], [1, 0.97, 0.9], smooth(0.05, 0.5, sun.elevation));
  return {
    zenith,
    horizon,
    fog,
    sunColor,
    sunIntensity: 2.6 * d * (1 - cloud * 0.75),
    hemiIntensity: lerp(0.08, 0.9, d) * (1 - cloud * 0.25),
  };
}
