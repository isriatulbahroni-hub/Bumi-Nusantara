import { LANDCOVER_CLASSES, type ChunkV1, type LandcoverClass } from '@bumi/core';
import { hashString, mixHash, mulberry32, hashChunkId } from './hash';
import { NO_LANDCOVER, RASTER_RES } from './landcover';
import { pointInRing, polygonArea, ringBounds } from './polygon';
import { roadDims, samplePath } from './road-path';
import type { PathPoint } from './road-path';

export const SPECIES = [
  'hutan',
  'jati',
  'bambu',
  'mangga',
  'kelapa',
  'sawit',
  'bakau',
  'padi',
] as const;
export type Species = (typeof SPECIES)[number];

/** Pohon per m2 dan campuran jenis per kelas tutupan lahan. */
const RULES: Readonly<
  Partial<
    Record<
      LandcoverClass,
      { density: number; mix: readonly (readonly [Species, number])[]; scale?: number }
    >
  >
> = {
  forest: {
    density: 1 / 110,
    mix: [
      ['hutan', 0.65],
      ['jati', 0.15],
      ['bambu', 0.2],
    ],
  },
  shrub: { density: 1 / 220, mix: [['hutan', 1]], scale: 0.55 },
  grass: {
    density: 1 / 900,
    mix: [
      ['mangga', 0.5],
      ['kelapa', 0.5],
    ],
  },
  urban: {
    density: 1 / 700,
    mix: [
      ['mangga', 0.5],
      ['kelapa', 0.35],
      ['jati', 0.15],
    ],
  },
  crop: {
    density: 1 / 420,
    mix: [
      ['kelapa', 0.7],
      ['mangga', 0.3],
    ],
  },
  oilpalm: { density: 1 / 70, mix: [['sawit', 1]] },
  mangrove: { density: 1 / 45, mix: [['bakau', 1]] },
  paddy: { density: 1 / 60, mix: [['padi', 1]] },
};

export const MAX_INSTANCES_PER_POLYGON = 9000;
/** Float per instance: x, y (utara), tinggi dasar, rotasi, skala. */
export const INSTANCE_STRIDE = 5;

export interface VegetationData {
  /** Per jenis: data instans, urutan acak sehingga pemotongan `count` menipiskan secara merata. */
  bySpecies: Partial<Record<Species, Float32Array>>;
  total: number;
}

const BLOCK_RES = 305;

/** Grid 4 m yang menandai jalan dan bangunan agar vegetasi tidak tumbuh di atasnya. */
export function buildBlockedGrid(
  chunk: ChunkV1,
  sizeM: number,
  paths: readonly PathPoint[][],
): Uint8Array {
  const grid = new Uint8Array(BLOCK_RES * BLOCK_RES);
  const cell = sizeM / BLOCK_RES;
  const stamp = (x: number, y: number, r: number): void => {
    const c0 = Math.max(0, Math.floor((x - r) / cell));
    const c1 = Math.min(BLOCK_RES - 1, Math.floor((x + r) / cell));
    const r0 = Math.max(0, Math.floor((y - r) / cell));
    const r1 = Math.min(BLOCK_RES - 1, Math.floor((y + r) / cell));
    for (let j = r0; j <= r1; j++) {
      for (let i = c0; i <= c1; i++) {
        const dx = (i + 0.5) * cell - x;
        const dy = (j + 0.5) * cell - y;
        if (dx * dx + dy * dy <= r * r) grid[j * BLOCK_RES + i] = 1;
      }
    }
  };
  chunk.roads.forEach((road, idx) => {
    const d = roadDims(road);
    const r = d.width / 2 + d.shoulder + 2.5;
    const path = paths[idx] ?? [];
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i] as PathPoint;
      const b = path[i + 1] as PathPoint;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.ceil(len / 2));
      for (let k = 0; k <= n; k++)
        stamp(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n, r);
    }
  });
  for (const b of chunk.buildings) {
    const bb = ringBounds(b.ring);
    const m = 2;
    const c0 = Math.max(0, Math.floor((bb.minX - m) / cell));
    const c1 = Math.min(BLOCK_RES - 1, Math.floor((bb.maxX + m) / cell));
    const r0 = Math.max(0, Math.floor((bb.minY - m) / cell));
    const r1 = Math.min(BLOCK_RES - 1, Math.floor((bb.maxY + m) / cell));
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) grid[j * BLOCK_RES + i] = 1;
  }
  return grid;
}

export function isBlocked(grid: Uint8Array, sizeM: number, x: number, y: number): boolean {
  const cell = sizeM / BLOCK_RES;
  const i = Math.min(BLOCK_RES - 1, Math.max(0, Math.floor(x / cell)));
  const j = Math.min(BLOCK_RES - 1, Math.max(0, Math.floor(y / cell)));
  return grid[j * BLOCK_RES + i] === 1;
}

function pickSpecies(mix: readonly (readonly [Species, number])[], u: number): Species {
  let acc = 0;
  for (const [sp, w] of mix) {
    acc += w;
    if (u < acc) return sp;
  }
  return (mix[mix.length - 1] as readonly [Species, number])[0];
}

/**
 * Tebar vegetasi menurut tutupan lahan. Deterministik: seed = hash(ChunkId) campur indeks poligon,
 * sehingga semua pemain melihat pohon yang sama (ARCHITECTURE.md bagian 5).
 */
export function scatterVegetation(
  chunk: ChunkV1,
  sizeM: number,
  raster: Uint8Array,
  heightAt: (x: number, y: number) => number,
  blocked: Uint8Array,
): VegetationData {
  const lists: Record<string, number[]> = {};
  const baseSeed = hashChunkId(chunk.id);
  const step = sizeM / (RASTER_RES - 1);
  let total = 0;

  chunk.landcover.forEach((lc, polyIndex) => {
    const rule = RULES[lc.cls];
    if (!rule) return;
    const area = polygonArea(lc.ring);
    const want = Math.min(MAX_INSTANCES_PER_POLYGON, Math.round(area * rule.density));
    if (want <= 0) return;
    const rnd = mulberry32(mixHash(baseSeed, mixHash(polyIndex, hashString(lc.cls))));
    const b = ringBounds(lc.ring);
    const code = LANDCOVER_CLASSES.indexOf(lc.cls);
    const grid = lc.cls === 'oilpalm';
    const spacing = Math.sqrt(1 / rule.density);
    let made = 0;
    let attempts = 0;
    const accept = (x: number, y: number): void => {
      if (x < 0 || y < 0 || x > sizeM || y > sizeM) return;
      if (!pointInRing(x, y, lc.ring)) return;
      const rc = raster[Math.round(y / step) * RASTER_RES + Math.round(x / step)] ?? NO_LANDCOVER;
      if (rc !== code) return; // poligon lain menimpa titik ini
      if (isBlocked(blocked, sizeM, x, y)) return;
      const sp = pickSpecies(rule.mix, rnd());
      const arr = (lists[sp] ??= []);
      const scale = (rule.scale ?? 1) * (0.8 + rnd() * 0.5);
      arr.push(x, y, heightAt(x, y), rnd() * Math.PI * 2, scale);
      made++;
      total++;
    };
    if (grid) {
      for (let y = b.minY; y <= b.maxY && made < want; y += spacing) {
        for (let x = b.minX; x <= b.maxX && made < want; x += spacing) {
          accept(x + (rnd() - 0.5) * spacing * 0.2, y + (rnd() - 0.5) * spacing * 0.2);
        }
      }
    } else {
      while (made < want && attempts++ < want * 6) {
        accept(b.minX + rnd() * (b.maxX - b.minX), b.minY + rnd() * (b.maxY - b.minY));
      }
    }
  });

  const bySpecies: VegetationData['bySpecies'] = {};
  for (const sp of SPECIES) {
    const list = lists[sp];
    if (list && list.length > 0) bySpecies[sp] = new Float32Array(list);
  }
  return { bySpecies, total };
}

export { samplePath };
