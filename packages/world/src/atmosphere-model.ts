import { mixHash, unitFromHash } from './hash';
import { mixRgb, type Rgb } from './mesh';

/**
 * Model suasana murni (tanpa three): matahari, cuaca, dan warna langit menurut jam game.
 * Kerangka arah: x timur, y atas, z selatan (sama dengan dunia render).
 */
export type WeatherKind = 'cerah' | 'mendung' | 'hujan';

export interface Weather {
  kind: WeatherKind;
  /** Tutupan awan 0..1. */
  cloud: number;
  /** Intensitas hujan 0..1. */
  rain: number;
}

export interface SunState {
  /** Arah menuju matahari (vektor satuan). */
  dir: readonly [number, number, number];
  /** Sudut elevasi dalam radian (negatif = di bawah cakrawala). */
  elevation: number;
  /** 0 (malam) .. 1 (siang penuh). */
  daylight: number;
  night: number;
  /** Puncak 1 saat matahari tepat di cakrawala (fajar dan senja). */
  twilight: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** Matahari terbit pukul 06.00 di timur dan terbenam pukul 18.00 di barat (dekat khatulistiwa). */
export function sunState(hour: number): SunState {
  const h = ((hour % 24) + 24) % 24;
  const a = ((h - 6) / 24) * Math.PI * 2;
  const s = Math.sin(a);
  const x = Math.cos(a);
  const z = -0.2;
  const len = Math.hypot(x, s, z);
  const daylight = smoothstep(-0.08, 0.3, s);
  return {
    dir: [x / len, s / len, z / len],
    elevation: Math.asin(s / len),
    daylight,
    night: 1 - daylight,
    twilight: clamp01(1 - Math.abs(s) / 0.25),
  };
}

const BLOCK_HOURS = 3;
const BLOCKS_PER_DAY = 24 / BLOCK_HOURS;

function kindOf(cloud: number, rain: number): WeatherKind {
  if (rain >= 0.35) return 'hujan';
  if (cloud >= 0.5) return 'mendung';
  return 'cerah';
}

function blockWeather(day: number, block: number, seed: number): Weather {
  const u = unitFromHash(mixHash(mixHash(seed, day), block));
  const v = unitFromHash(mixHash(mixHash(seed ^ 0x9e37, day), block + 100));
  // Hujan lebih sering pada sore hari (12.00 sampai 18.00).
  const afternoon = block === 4 || block === 5 ? 0.12 : 0;
  const pRain = 0.1 + afternoon;
  const pCloud = 0.3;
  if (u < pRain) {
    const rain = 0.4 + 0.6 * v;
    return { kind: kindOf(0.9, rain), cloud: 0.9, rain };
  }
  if (u < pRain + pCloud) {
    const cloud = 0.55 + 0.35 * v;
    return { kind: kindOf(cloud, 0), cloud, rain: 0 };
  }
  const cloud = 0.05 + 0.2 * v;
  return { kind: kindOf(cloud, 0), cloud, rain: 0 };
}

/** Cuaca sasaran untuk blok 3 jam yang memuat jam ini. Deterministik dari hari dan seed. */
export function weatherTarget(day: number, hour: number, seed = 0): Weather {
  const h = ((hour % 24) + 24) % 24;
  return blockWeather(day, Math.min(BLOCKS_PER_DAY - 1, Math.floor(h / BLOCK_HOURS)), seed);
}

/** Cuaca saat ini: peralihan halus dari blok sebelumnya selama satu jam pertama blok baru. */
export function weatherAt(day: number, hour: number, seed = 0): Weather {
  const h = ((hour % 24) + 24) % 24;
  const block = Math.min(BLOCKS_PER_DAY - 1, Math.floor(h / BLOCK_HOURS));
  const frac = (h - block * BLOCK_HOURS) / BLOCK_HOURS;
  const cur = blockWeather(day, block, seed);
  const prev =
    block === 0
      ? blockWeather(day - 1, BLOCKS_PER_DAY - 1, seed)
      : blockWeather(day, block - 1, seed);
  const t = smoothstep(0, 1 / 3, frac);
  const cloud = lerp(prev.cloud, cur.cloud, t);
  const rain = lerp(prev.rain, cur.rain, t);
  return { kind: kindOf(cloud, rain), cloud, rain };
}

export interface SkyColors {
  sky: Rgb;
  fog: Rgb;
  sunColor: Rgb;
  sunIntensity: number;
  hemiSky: Rgb;
  hemiGround: Rgb;
  hemiIntensity: number;
  fogNear: number;
  fogFar: number;
}

const SKY_DAY: Rgb = [0.45, 0.68, 0.92];
const SKY_NIGHT: Rgb = [0.01, 0.02, 0.06];
const SKY_OVERCAST: Rgb = [0.56, 0.59, 0.63];
const SKY_TWILIGHT: Rgb = [0.95, 0.55, 0.35];
const SUN_NOON: Rgb = [1, 0.96, 0.88];
const SUN_LOW: Rgb = [1, 0.62, 0.35];
const GROUND_DAY: Rgb = [0.32, 0.3, 0.25];

export function skyColors(sun: SunState, weather: Weather, viewDistanceM: number): SkyColors {
  const dayCol = mixRgb(SKY_DAY, SKY_OVERCAST, weather.cloud * 0.75);
  let sky = mixRgb(SKY_NIGHT, dayCol, sun.daylight);
  sky = mixRgb(sky, SKY_TWILIGHT, sun.twilight * 0.45 * (1 - weather.cloud * 0.5));
  const fog = mixRgb(sky, [0.8, 0.85, 0.9], 0.25 * sun.daylight);
  const lowSun = clamp01(1 - sun.elevation / 0.6);
  const sunColor = mixRgb(SUN_NOON, SUN_LOW, Math.max(0, lowSun) * sun.daylight);
  const fogFar = viewDistanceM * (1 - 0.55 * weather.rain - 0.2 * weather.cloud);
  return {
    sky,
    fog,
    sunColor,
    sunIntensity: 2.6 * sun.daylight * (1 - 0.65 * weather.cloud),
    hemiSky: mixRgb([0.04, 0.06, 0.14], dayCol, sun.daylight),
    hemiGround: mixRgb([0.03, 0.03, 0.04], GROUND_DAY, sun.daylight),
    hemiIntensity: 0.18 + 0.6 * sun.daylight * (1 - 0.3 * weather.cloud),
    fogNear: fogFar * 0.22,
    fogFar,
  };
}
