import { decodeHeights, type ChunkV1 } from '@bumi/core';
import { buildBuildings } from './buildings';
import { makeLandcoverLookup } from './landcover';
import { buildPois } from './pois';
import { buildRoads } from './roads';
import { buildTerrain, makeHeightSampler } from './terrain';
import type { BuildOptions, ChunkGeometry, MeshData } from './types';
import { scatterVegetation } from './vegetation';

const STEP_BY_TIER = { 0: 1, 1: 2, 2: 4 } as const;

/** Murni dan tanpa DOM: dijalankan di Web Worker atau di thread utama bila worker tidak ada. */
export function buildChunkGeometry(chunk: ChunkV1, opts: BuildOptions): ChunkGeometry {
  const { baseH, tier, sizeM } = opts;
  const res = chunk.terrain.res;
  const heights = decodeHeights(chunk.terrain);
  const heightAt = makeHeightSampler(heights, res, sizeM);
  const classAt = makeLandcoverLookup(chunk);

  const terrain = buildTerrain(heights, res, sizeM, baseH, STEP_BY_TIER[tier], classAt);
  const { roads, marks, lamps } = buildRoads(chunk.roads, heightAt, baseH, tier);
  const buildings = buildBuildings(chunk.buildings, heightAt, baseH, tier);
  const pois = tier === 2 ? emptyMesh() : buildPois(chunk.pois, heightAt, baseH);
  const instances = [
    ...scatterVegetation(chunk, sizeM, heightAt, baseH, tier, opts.maxTrees),
    ...lamps,
  ];

  const tris = [terrain, roads, marks, buildings, pois].reduce(
    (n, m) => n + m.indices.length / 3,
    0,
  );
  return { terrain, roads, marks, buildings, pois, instances, triangles: tris };
}

function emptyMesh(): MeshData {
  return {
    positions: new Float32Array(0),
    normals: new Float32Array(0),
    colors: new Float32Array(0),
    indices: new Uint32Array(0),
  };
}

/** Semua ArrayBuffer di hasil, untuk transfer tanpa salin dari worker. */
export function transferables(g: ChunkGeometry): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  for (const m of [g.terrain, g.roads, g.marks, g.buildings, g.pois]) {
    out.push(
      m.positions.buffer as ArrayBuffer,
      m.normals.buffer as ArrayBuffer,
      m.colors.buffer as ArrayBuffer,
      m.indices.buffer as ArrayBuffer,
    );
  }
  for (const i of g.instances) out.push(i.data.buffer as ArrayBuffer);
  return out;
}
