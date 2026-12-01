import type { GameContext, GameModule, ModuleKind } from '@bumi/core';
import {
  DirectionalLight,
  HemisphereLight,
  AmbientLight,
  Mesh,
  PlaneGeometry,
  type Material,
  type Scene,
} from 'three';
import { SkyController } from './sky';
import { WorldService, type WorldServiceOptions } from './service';

export {
  WorldService,
  START_CHUNK,
  START_LOCAL,
  type WorldStats,
  type WorldServiceOptions,
} from './service';
export { computeSky, type SkyState, type Weather } from './atmosphere';
export { buildChunkGeometry } from './chunk-build';
export {
  DefaultChunkSource,
  fetchChunk,
  createChunkBuilder,
  type ChunkSource,
  type ChunkBuilder,
} from './loader';
export type { ChunkGeometry, LodTier } from './types';

/** Status modul untuk layar muat. */
export const WORLD_MODULE_KIND: ModuleKind = 'real';

/**
 * Hapus placeholder dari composition root (A1): bidang tanah/jalan (PlaneGeometry) dan lampu bawaan.
 * Mobil kotak dan kamera tidak disentuh. Usulan: A1 menghapus ini dari `buildScene` (CC-4).
 */
function removeFoundationPlaceholders(scene: Scene): void {
  for (const child of [...scene.children]) {
    if (child instanceof Mesh && child.geometry instanceof PlaneGeometry) {
      scene.remove(child);
      child.geometry.dispose();
      (child.material as Material).dispose();
    } else if (
      child instanceof AmbientLight ||
      child instanceof DirectionalLight ||
      child instanceof HemisphereLight
    ) {
      scene.remove(child);
    }
  }
}

/** Modul dunia: memuat chunk di sekitar fokus, menggambarnya, dan menggantikan `ctx.world` dengan layanan asli. */
export function createWorldModule(opts: WorldServiceOptions = {}): GameModule {
  let service: WorldService | null = null;
  let sky: SkyController | null = null;
  let offTick: (() => void) | null = null;
  let clockT = 1;
  let ctxRef: GameContext | null = null;

  return {
    id: 'world',
    async init(ctx: GameContext): Promise<void> {
      ctxRef = ctx;
      removeFoundationPlaceholders(ctx.scene);
      service = new WorldService(ctx.config, opts);
      ctx.scene.add(service.root);
      const s = new SkyController(ctx, service.assets, service.floorY);
      sky = s;
      service.setWeather = (w) => s.setWeather(w);
      ctx.world = service;
      offTick = ctx.bus.on('time:tick', ({ hour }) => s.setHour(hour));
      s.setHour(ctx.game.getClock().hour);
      await service.prime({ x: 0, y: 0, z: 0 });
    },
    update(dt: number): void {
      if (!service || !sky || !ctxRef) return;
      service.followCamera(ctxRef.camera.position);
      service.update(dt);
      clockT += dt;
      if (clockT >= 0.5) {
        clockT = 0;
        sky.setHour(ctxRef.game.getClock().hour);
      }
      sky.update(dt, ctxRef.camera.position);
    },
    dispose(): void {
      offTick?.();
      sky?.dispose();
      service?.dispose();
      service = null;
      sky = null;
      ctxRef = null;
    },
  };
}
