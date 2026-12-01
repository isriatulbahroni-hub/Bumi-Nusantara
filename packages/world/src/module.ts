import {
  CHUNK_SIZE_M,
  chunkKey,
  chunkOrigin,
  chunkTol,
  type ChunkId,
  type ChunkV1,
  type GameConfig,
  type GameContext,
  type GameModule,
  type Mercator,
} from '@bumi/core';
import { Group, PCFSoftShadowMap } from 'three';
import { Atmosphere } from './atmosphere';
import type { BuiltChunk } from './build-chunk';
import { createBuilder, type ChunkBuilder } from './builder-pool';
import {
  FallbackChunkSource,
  FixtureChunkSource,
  HttpChunkSource,
  type ChunkSource,
} from './chunk-source';
import { ChunkView, buildVegProtos, disposeVegProtos, type VegProtos } from './chunk-view';
import { lodConfig, type LodConfig } from './lod';
import { WorldMaterials, makeDetailTexture } from './materials';
import { planQualityChange } from './quality-change';
import { chunkDistance, chunksAround, shouldUnload } from './streaming';
import { WorldService } from './world-service';

export interface WorldModuleOptions {
  /** Sumber chunk. Bawaan: HTTP dari config.chunkBaseUrl, cadangan fixture di luar produksi. */
  source?: ChunkSource;
  builder?: ChunkBuilder;
  /** Origin awal (Mercator). Bawaan: pusat chunk fixture tol. */
  startOrigin?: Mercator;
  /** Batas chunk yang diunduh dan dibangun bersamaan. */
  maxConcurrent?: number;
}

const STREAM_INTERVAL_S = 0.2;
const LOD_INTERVAL_S = 0.25;
const MAX_ATTACH_PER_FRAME = 2;
const RETRY_MS = 5000;
const TICK_FRESH_MS = 1500;

interface Slot {
  id: ChunkId;
  token: number;
  status: 'loading' | 'built' | 'ready' | 'empty' | 'error';
  abort: AbortController;
  view: ChunkView | null;
  retryAt: number;
}

interface Ready {
  key: string;
  token: number;
  chunk: ChunkV1;
  built: BuiltChunk;
}

function defaultOrigin(): Mercator {
  const o = chunkOrigin(chunkTol.id);
  return { x: o.x + CHUNK_SIZE_M / 2, y: o.y + CHUNK_SIZE_M / 2 };
}

function defaultSource(config: GameConfig): ChunkSource {
  const http = new HttpChunkSource(config.chunkBaseUrl);
  return config.env === 'production' ? http : new FallbackChunkSource(http, new FixtureChunkSource());
}

/**
 * Modul render dunia (A3). Sekaligus pemilik `IWorldService`: memasang diri ke `ctx.world` saat init
 * (pola yang sama dengan CC-3 untuk kendaraan), jadi muat modul ini sebelum kendaraan dan gameplay.
 */
export class WorldRuntime implements GameModule {
  readonly id = 'world';
  readonly service: WorldService;

  private ctx: GameContext | null = null;
  private lod: LodConfig | null = null;
  private quality: GameConfig['quality'] | null = null;
  private source: ChunkSource | null = null;
  private builder: ChunkBuilder | null = null;
  private materials: WorldMaterials | null = null;
  private protos: VegProtos | null = null;
  private atmosphere: Atmosphere | null = null;
  private readonly root = new Group();
  private readonly slots = new Map<string, Slot>();
  private readonly queue: Ready[] = [];
  private readonly unsubs: (() => void)[] = [];
  private tick: { day: number; hour: number; at: number } | null = null;
  private inflight = 0;
  private seq = 0;
  private streamTimer = 0;
  private lodTimer = 0;

  constructor(private readonly options: WorldModuleOptions = {}) {
    this.service = new WorldService(options.startOrigin ?? defaultOrigin());
  }

  async init(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    this.source = this.options.source ?? defaultSource(ctx.config);
    this.builder = this.options.builder ?? createBuilder();
    this.materials = new WorldMaterials(makeDetailTexture());
    this.protos = buildVegProtos();
    this.root.name = 'dunia';
    ctx.scene.add(this.root);
    this.setupQuality(ctx);
    ctx.world = this.service;
    this.unsubs.push(
      ctx.bus.on('time:tick', (t) => {
        this.tick = { day: t.day, hour: t.hour, at: performance.now() };
      }),
      ctx.bus.on('player:moved', (p) => this.service.setFocus(p.pos)),
      this.service.onRebase(() => this.replaceAll()),
    );
    this.stream();
  }

  update(dt: number): void {
    const ctx = this.ctx;
    const atmosphere = this.atmosphere;
    if (!ctx || !atmosphere) return;
    if (ctx.config.quality !== this.quality) this.applyQuality(ctx);

    const fresh = this.tick && performance.now() - this.tick.at < TICK_FRESH_MS;
    const clock = fresh && this.tick ? this.tick : ctx.game.getClock();
    this.atmosphere?.setClock(clock.day, clock.hour);
    this.atmosphere?.update(dt);

    if (!this.service.hasFocus) this.service.trackFocus(ctx.camera.position);

    this.streamTimer += dt;
    if (this.streamTimer >= STREAM_INTERVAL_S) {
      this.streamTimer = 0;
      this.stream();
    }
    this.attachReady();
    this.lodTimer += dt;
    if (this.lodTimer >= LOD_INTERVAL_S) {
      this.lodTimer = 0;
      this.refreshLod();
    }
  }

  dispose(): void {
    for (const off of this.unsubs) off();
    this.unsubs.length = 0;
    this.unloadAll();
    this.queue.length = 0;
    this.atmosphere?.dispose();
    this.atmosphere = null;
    this.builder?.dispose();
    this.builder = null;
    if (this.protos) disposeVegProtos(this.protos);
    this.protos = null;
    this.materials?.dispose();
    this.materials = null;
    this.ctx?.scene.remove(this.root);
    this.ctx = null;
  }

  /** Statistik ringan untuk harness dan layar muat. */
  stats(): { loaded: number; loading: number; queued: number } {
    let loaded = 0;
    let loading = 0;
    for (const s of this.slots.values()) {
      if (s.status === 'ready') loaded++;
      else if (s.status === 'loading') loading++;
    }
    return { loaded, loading, queued: this.queue.length };
  }

  // ---------- kualitas ----------

  private setupQuality(ctx: GameContext): void {
    this.quality = ctx.config.quality;
    this.lod = lodConfig(ctx.config.quality);
    ctx.renderer.shadowMap.enabled = this.lod.shadows;
    ctx.renderer.shadowMap.type = PCFSoftShadowMap;
    this.atmosphere?.dispose();
    if (this.materials) {
      this.atmosphere = new Atmosphere(ctx.scene, ctx.camera, this.lod, this.materials);
      this.materials.refresh();
    }
  }

  /**
   * Ganti preset tanpa memuat ulang chunk. Geometri hasil worker tidak bergantung pada preset, jadi chunk
   * di dalam radius baru dipertahankan (view yang sama, tanpa unduh dan bangun ulang) dan hanya LOD,
   * bayangan, serta pita vegetasi yang anggarannya berbeda yang disesuaikan. Chunk di luar radius baru
   * dibongkar; chunk baru (radius membesar) dimuat oleh streaming biasa.
   */
  private applyQuality(ctx: GameContext): void {
    this.setupQuality(ctx);
    const next = this.lod;
    if (!next) return;
    const origin = this.service.origin;
    const focus = this.service.focus;
    const plan = planQualityChange(
      [...this.slots].map(([key, slot]) => ({
        key,
        dist: chunkDistance(origin, focus, slot.id),
        ready: slot.view !== null,
      })),
      next,
    );
    for (const key of plan.unload) this.unload(key);
    for (const key of plan.restyle) {
      const slot = this.slots.get(key);
      if (!slot?.view) continue;
      slot.view.applyLod(next, chunkDistance(origin, focus, slot.id));
    }
    this.stream();
  }

  // ---------- streaming ----------

  private stream(): void {
    const lod = this.lod;
    if (!lod || !this.source || !this.builder) return;
    const origin = this.service.origin;
    const focus = this.service.focus;
    for (const [key, slot] of [...this.slots]) {
      if (shouldUnload(chunkDistance(origin, focus, slot.id), lod.radius)) this.unload(key);
    }
    const max = this.options.maxConcurrent ?? 3;
    const now = performance.now();
    for (const w of chunksAround(origin, focus, lod.radius)) {
      const key = chunkKey(w.id);
      const slot = this.slots.get(key);
      if (slot && !(slot.status === 'error' && now >= slot.retryAt)) continue;
      if (this.inflight >= max) break;
      this.begin(w.id, key);
    }
  }

  private begin(id: ChunkId, key: string): void {
    const token = ++this.seq;
    const abort = new AbortController();
    this.slots.set(key, { id, token, status: 'loading', abort, view: null, retryAt: 0 });
    this.inflight++;
    void this.load(id, key, token, abort.signal).finally(() => {
      this.inflight--;
    });
  }

  private current(key: string, token: number): Slot | null {
    const s = this.slots.get(key);
    return s && s.token === token ? s : null;
  }

  private async load(id: ChunkId, key: string, token: number, signal: AbortSignal): Promise<void> {
    const source = this.source;
    const builder = this.builder;
    if (!source || !builder) return;
    try {
      const chunk = await source.load(id, signal);
      let slot = this.current(key, token);
      if (!slot) return;
      if (!chunk) {
        slot.status = 'empty';
        return;
      }
      const built = await builder.build(chunk);
      slot = this.current(key, token);
      if (!slot) return;
      slot.status = 'built';
      this.queue.push({ key, token, chunk, built });
    } catch (err) {
      const slot = this.current(key, token);
      if (!slot) return;
      slot.status = 'error';
      slot.retryAt = performance.now() + RETRY_MS;
      console.warn(`Chunk ${key} gagal dimuat`, err);
    }
  }

  private attachReady(): void {
    const ctx = this.ctx;
    const lod = this.lod;
    const materials = this.materials;
    const protos = this.protos;
    if (!ctx || !lod || !materials || !protos || this.queue.length === 0) return;
    const origin = this.service.origin;
    const focus = this.service.focus;
    this.queue.sort(
      (a, b) =>
        chunkDistance(origin, focus, a.chunk.id) - chunkDistance(origin, focus, b.chunk.id),
    );
    let n = 0;
    while (n < MAX_ATTACH_PER_FRAME) {
      const item = this.queue.shift();
      if (!item) break;
      const slot = this.current(item.key, item.token);
      if (!slot) continue;
      const id = slot.id;
      const view = new ChunkView(
        id,
        item.built,
        materials,
        protos,
        lod,
        chunkDistance(origin, focus, id),
      );
      view.place(this.service.chunkSouthWest(id));
      this.root.add(view.group);
      this.service.addChunk(item.chunk);
      slot.view = view;
      slot.status = 'ready';
      ctx.bus.emit('chunk:loaded', { id: { ...id } });
      n++;
    }
  }

  private unload(key: string): void {
    const slot = this.slots.get(key);
    if (!slot) return;
    slot.abort.abort();
    this.slots.delete(key);
    const wasReady = slot.view !== null;
    if (slot.view) {
      this.root.remove(slot.view.group);
      slot.view.dispose();
    }
    this.service.removeChunk(slot.id);
    if (wasReady) this.ctx?.bus.emit('chunk:unloaded', { id: { ...slot.id } });
  }

  private unloadAll(): void {
    for (const key of [...this.slots.keys()]) this.unload(key);
  }

  private refreshLod(): void {
    const origin = this.service.origin;
    const focus = this.service.focus;
    for (const slot of this.slots.values()) {
      slot.view?.setDistance(chunkDistance(origin, focus, slot.id));
    }
  }

  /** Setelah origin dipindah: posisi dunia setiap chunk berubah, geometri lokal tetap. */
  private replaceAll(): void {
    for (const slot of this.slots.values()) {
      slot.view?.place(this.service.chunkSouthWest(slot.id));
    }
  }
}
