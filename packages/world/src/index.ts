import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat module.ts (WorldService) sudah masuk. */
export const WORLD_MODULE_KIND: ModuleKind = 'mock';

/** Stub render dunia sementara: belum melakukan apa pun. Pemilik: A3. */
export function createWorldModule(): GameModule {
  return {
    id: 'world',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}

export {
  sunState,
  weatherAt,
  weatherTarget,
  skyColors,
  type Weather,
  type SunState,
} from './atmosphere-model';
export { buildChunk, makeHeightFn, type BuiltChunk } from './build-chunk';
export {
  FallbackChunkSource,
  FixtureChunkSource,
  HttpChunkSource,
  TiledFixtureChunkSource,
  type ChunkSource,
} from './chunk-source';
export { InlineBuilder, createBuilder, type ChunkBuilder } from './builder-pool';
export { lodConfig, type LodConfig } from './lod';
export { roadDims, samplePath } from './road-path';
export { scatterVegetation, SPECIES, type Species } from './vegetation';
export { regionStyle, type RegionStyle } from './region';
