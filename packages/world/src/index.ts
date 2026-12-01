import type { GameModule, ModuleKind } from '@bumi/core';
import { WorldRuntime, type WorldModuleOptions } from './module';

/** Status modul untuk layar muat. */
export const WORLD_MODULE_KIND: ModuleKind = 'real';

/** Modul render dunia nyata. Pemilik: A3. Memasang `IWorldService` ke `ctx.world` saat init. */
export function createWorldModule(options: WorldModuleOptions = {}): GameModule {
  return new WorldRuntime(options);
}

export { WorldRuntime, type WorldModuleOptions } from './module';
export { WorldService, type BuildingFootprint, type RebaseEvent } from './world-service';
export { Atmosphere, type AtmosphereState } from './atmosphere';
export { ChunkView, buildVegProtos, geometryFrom } from './chunk-view';
export { WorldMaterials, makeDetailTexture } from './materials';
export { chunkDistance, chunksAround, shouldUnload, type WantedChunk } from './streaming';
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
