import { CHUNK_SIZE_M, decodeHeights, type ChunkV1 } from '@bumi/core';
import { buildBuildings } from './building-builder';
import { rasterizeLandcover } from './landcover';
import { meshTransferables, type MeshData } from './mesh';
import { buildPois } from './poi-builder';
import { buildRoads } from './road-builder';
import { samplePath } from './road-path';
import { TERRAIN_STRIDES, buildTerrainLod, terrainSeed } from './terrain-builder';
import { stitchEdgeHeights } from './terrain-stitch';
import { buildBlockedGrid, scatterVegetation, type Species } from './vegetation';

/** Hasil pembangunan satu chunk: semua buffer siap ditempel ke three (tanpa objek three). */
export interface BuiltChunk {
  /** Mesh medan untuk stride 1, 2, 4 (urut sesuai TERRAIN_STRIDES). */
  terrain: MeshData[];
  roads: MeshData;
  lamps: MeshData;
  buildingWalls: MeshData;
  buildingRoofs: MeshData;
  pois: MeshData;
  /** Instans vegetasi per jenis (stride 5 float: x, y, tinggi, rotasi, skala). */
  vegetation: Partial<Record<Species, Float32Array>>;
  stats: {
    terrainTriangles: number;
    roadTriangles: number;
    buildingTriangles: number;
    poiTriangles: number;
    buildings: number;
    pois: number;
    lamps: number;
    vegetationInstances: number;
    buildMs: number;
  };
}

/** Ambang tinggi bilinear dari grid medan (x timur, y utara, meter lokal chunk). */
export function makeHeightFn(
  heights: Float32Array,
  res: number,
  sizeM: number,
): (x: number, y: number) => number {
  const cell = sizeM / (res - 1);
  return (x, y) => {
    const fx = Math.min(res - 1, Math.max(0, x / cell));
    const fy = Math.min(res - 1, Math.max(0, y / cell));
    const c = Math.min(res - 2, Math.floor(fx));
    const r = Math.min(res - 2, Math.floor(fy));
    const tx = fx - c;
    const ty = fy - r;
    const h00 = heights[r * res + c] as number;
    const h10 = heights[r * res + c + 1] as number;
    const h01 = heights[(r + 1) * res + c] as number;
    const h11 = heights[(r + 1) * res + c + 1] as number;
    return h00 * (1 - tx) * (1 - ty) + h10 * tx * (1 - ty) + h01 * (1 - tx) * ty + h11 * tx * ty;
  };
}

const triangles = (m: MeshData): number => m.indices.length / 3;

/** Fungsi murni (aman di Web Worker dan Node): ChunkV1 -> buffer geometri. */
export function buildChunk(chunk: ChunkV1, now: () => number = () => Date.now()): BuiltChunk {
  const t0 = now();
  const sizeM = CHUNK_SIZE_M;
  const res = chunk.terrain.res;
  // Tepi dijahit ke profil stride terkasar agar semua LOD dan kedua sisi batas chunk berimpit (tanpa celah).
  const heights = stitchEdgeHeights(decodeHeights(chunk.terrain), res);
  const heightAt = makeHeightFn(heights, res, sizeM);
  const raster = rasterizeLandcover(chunk, sizeM);
  const seed = terrainSeed(chunk.id);

  const terrain = TERRAIN_STRIDES.map((stride) =>
    buildTerrainLod(heights, res, sizeM, raster, seed, stride),
  );
  const roads = buildRoads(chunk, heightAt);
  const buildings = buildBuildings(chunk, heightAt);
  const pois = buildPois(chunk, heightAt);
  const paths = chunk.roads.map((r) => samplePath(r, heightAt));
  const blocked = buildBlockedGrid(chunk, sizeM, paths);
  const veg = scatterVegetation(chunk, sizeM, raster, heightAt, blocked);

  return {
    terrain,
    roads: roads.solid,
    lamps: roads.lamps,
    buildingWalls: buildings.walls,
    buildingRoofs: buildings.roofs,
    pois: pois.mesh,
    vegetation: veg.bySpecies,
    stats: {
      terrainTriangles: triangles(terrain[0] as MeshData),
      roadTriangles: triangles(roads.solid),
      buildingTriangles: triangles(buildings.walls) + triangles(buildings.roofs),
      poiTriangles: triangles(pois.mesh),
      buildings: buildings.count,
      pois: pois.count,
      lamps: roads.lampCount,
      vegetationInstances: veg.total,
      buildMs: now() - t0,
    },
  };
}

/** Semua ArrayBuffer di hasil, untuk transfer tanpa salin dari worker. */
export function builtTransferables(b: BuiltChunk): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  for (const m of [...b.terrain, b.roads, b.lamps, b.buildingWalls, b.buildingRoofs, b.pois])
    out.push(...meshTransferables(m));
  for (const arr of Object.values(b.vegetation)) if (arr) out.push(arr.buffer as ArrayBuffer);
  return out;
}
