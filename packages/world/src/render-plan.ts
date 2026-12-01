import type { BuiltChunk } from './build-chunk';
import {
  vegBandBudget,
  vegBandMaxSpecies,
  vegetationFraction,
  visibleParts,
  type LodConfig,
  type VegBand,
} from './lod';
import type { MeshData } from './mesh';
import { INSTANCE_STRIDE, SPECIES, type Species } from './vegetation';
import { buildSpeciesBillboard, buildSpeciesNear } from './vegetation-protos';

/**
 * Perencana render murni (tanpa three): menghitung draw call dan segitiga satu chunk pada jarak tertentu
 * dari aturan yang sama dengan `ChunkView`. Dipakai ChunkView (jumlah instans vegetasi) dan uji anggaran
 * (angka draw call dan segitiga), jadi uji mengukur apa yang benar-benar digambar.
 */

/** Objek tetap di luar chunk: kubah langit dan hujan (LineSegments, hanya saat hujan). */
export const FIXED_DRAW_CALLS = 2;
/** Setengah lebar kotak bayangan matahari (m). Harus sama dengan SHADOW_HALF di atmosphere.ts. */
export const SHADOW_HALF_M = 160;

export type VegProtoTris = Record<Species, { nearTris: number; billboardTris: number }>;

let protoCache: VegProtoTris | null = null;

/** Segitiga per instans tiap jenis (model dekat dan billboard). Sama dengan yang dihitung buildVegProtos. */
export function vegProtoTriangles(): VegProtoTris {
  if (protoCache) return protoCache;
  const out = {} as VegProtoTris;
  for (const sp of SPECIES) {
    out[sp] = {
      nearTris: buildSpeciesNear(sp).indices.length / 3,
      billboardTris: buildSpeciesBillboard(sp).indices.length / 3,
    };
  }
  protoCache = out;
  return out;
}

export interface VegInstancePlan {
  species: Species;
  /** Jumlah instans yang digambar (sudah dipotong oleh anggaran segitiga). */
  count: number;
  triPerInstance: number;
}

/**
 * Jenis dan jumlah instans vegetasi yang digambar pada satu pita. Hanya `vegSpecies*` jenis terbanyak
 * yang dipertahankan; anggaran segitiga pita dibagi rata ke instans jenis yang dipertahankan.
 */
export function planVegetation(
  vegetation: BuiltChunk['vegetation'],
  protoTris: VegProtoTris,
  band: VegBand,
  lod: LodConfig,
): VegInstancePlan[] {
  const full = band === 'near';
  const present = SPECIES.map((species, order) => ({
    species,
    order,
    available: (vegetation[species]?.length ?? 0) / INSTANCE_STRIDE,
    tris: full ? protoTris[species].nearTris : protoTris[species].billboardTris,
  })).filter((s) => s.available > 0);
  const kept = [...present]
    .sort((a, b) => b.available - a.available || a.order - b.order)
    .slice(0, Math.max(0, vegBandMaxSpecies(band, lod)))
    .sort((a, b) => a.order - b.order);
  const frac = vegetationFraction(
    kept.map((s) => s.available),
    kept.map((s) => s.tris),
    vegBandBudget(band, lod),
  );
  const out: VegInstancePlan[] = [];
  for (const s of kept) {
    const count = Math.floor(s.available * frac);
    if (count > 0) out.push({ species: s.species, count, triPerInstance: s.tris });
  }
  return out;
}

export interface PartCounts {
  terrain: number;
  roads: number;
  lamps: number;
  buildings: number;
  pois: number;
  vegetation: number;
  total: number;
}

export interface ChunkRenderPlan {
  /** Lintasan utama: satu draw call per Mesh atau InstancedMesh yang terlihat. */
  drawCalls: PartCounts;
  triangles: PartCounts;
  /** Biaya tambahan lintasan bayangan bila chunk berada di kotak bayangan: dinding dan atap (hanya saat bayangan aktif). */
  shadow: { drawCalls: number; triangles: number };
  vegetation: VegInstancePlan[];
}

const tris = (m: MeshData): number => m.indices.length / 3;
const calls = (m: MeshData): number => (m.indices.length > 0 ? 1 : 0);

function totalOf(p: Omit<PartCounts, 'total'>): PartCounts {
  return {
    ...p,
    total: p.terrain + p.roads + p.lamps + p.buildings + p.pois + p.vegetation,
  };
}

/** Rencana render satu chunk pada jarak `distance` (satuan chunk dari fokus ke pusat chunk). */
export function planChunk(
  built: BuiltChunk,
  protoTris: VegProtoTris,
  lod: LodConfig,
  distance: number,
): ChunkRenderPlan {
  const parts = visibleParts(distance, lod);
  const terrainMesh = built.terrain[parts.terrain];
  const walls = built.buildingWalls;
  const roofs = built.buildingRoofs;
  const veg = planVegetation(built.vegetation, protoTris, parts.vegetation, lod);

  const drawCalls = totalOf({
    terrain: terrainMesh ? calls(terrainMesh) : 0,
    roads: parts.roads ? calls(built.roads) : 0,
    lamps: parts.lamps ? calls(built.lamps) : 0,
    buildings: parts.buildings ? calls(walls) + calls(roofs) : 0,
    pois: parts.pois ? calls(built.pois) : 0,
    vegetation: veg.length,
  });
  const triangles = totalOf({
    terrain: terrainMesh ? tris(terrainMesh) : 0,
    roads: parts.roads ? tris(built.roads) : 0,
    lamps: parts.lamps ? tris(built.lamps) : 0,
    buildings: parts.buildings ? tris(walls) + tris(roofs) : 0,
    pois: parts.pois ? tris(built.pois) : 0,
    vegetation: veg.reduce((s, v) => s + v.count * v.triPerInstance, 0),
  });
  const shadow =
    lod.shadows && parts.buildings
      ? { drawCalls: calls(walls) + calls(roofs), triangles: tris(walls) + tris(roofs) }
      : { drawCalls: 0, triangles: 0 };
  return { drawCalls, triangles, shadow, vegetation: veg };
}
