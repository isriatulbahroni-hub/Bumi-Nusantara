import {
  CHUNK_SIZE_M,
  LANDCOVER_CLASSES,
  chunkIdFromMercator,
  chunkKey,
  chunkOrigin,
  decodeHeights,
  mercatorToWorld,
  needsRebase,
  rebaseOrigin,
  worldToMercator,
  type BuildingInfo,
  type ChunkCollisionData,
  type ChunkId,
  type ChunkV1,
  type GroundSample,
  type IWorldService,
  type LandcoverClass,
  type Mercator,
  type PoiInfo,
  type RoadSegment,
  type SurfaceType,
  type Vec3,
} from '@bumi/core';
import { makeHeightFn } from './build-chunk';
import { NO_LANDCOVER, RASTER_RES, rasterizeLandcover } from './landcover';
import { pointInRing, polygonArea, ringBounds, type Bounds } from './polygon';
import { roadDims, samplePath, type PathPoint } from './road-path';
import { stitchEdgeHeights } from './terrain-stitch';

export interface RebaseEvent {
  /** Tambahkan ke posisi setiap objek dunia di luar world. */
  shift: Vec3;
  origin: Mercator;
}

export interface BuildingFootprint {
  id: string;
  /** Cincin tertutup (titik pertama diulang di akhir), koordinat dunia render. */
  ring: Vec3[];
  height: number;
}

interface Entry {
  id: ChunkId;
  chunk: ChunkV1;
  res: number;
  heights: Float32Array;
  heightAt: (x: number, y: number) => number;
  buildingBounds: Bounds[];
  paths: PathPoint[][] | null;
  roadBounds: Bounds[];
  raster: Uint8Array | null;
}

const LAND_SURFACE: Readonly<Record<LandcoverClass, SurfaceType>> = {
  forest: 'grass',
  shrub: 'grass',
  grass: 'grass',
  crop: 'dirt',
  paddy: 'dirt',
  oilpalm: 'dirt',
  water: 'water',
  urban: 'concrete',
  bare: 'dirt',
  mangrove: 'dirt',
};

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Implementasi IWorldService. Murni data (tanpa three), jadi bisa diuji di Node.
 * Modul render (module.ts) mengisinya lewat addChunk/removeChunk saat chunk dimuat/dibongkar.
 * Semua koordinat masukan/keluaran adalah dunia render relatif origin saat ini.
 */
export class WorldService implements IWorldService {
  private originValue: Mercator;
  private focusValue: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly entries = new Map<string, Entry>();
  private readonly rebaseListeners = new Set<(e: RebaseEvent) => void>();
  /** True setelah ada pihak lain yang memanggil setFocus; sebelum itu modul mengikuti kamera. */
  hasFocus = false;

  constructor(origin: Mercator) {
    this.originValue = { x: origin.x, y: origin.y };
  }

  get origin(): Mercator {
    return this.originValue;
  }

  get focus(): Vec3 {
    return this.focusValue;
  }

  setFocus(pos: Vec3): void {
    this.hasFocus = true;
    this.applyFocus(pos);
  }

  /** Ikuti posisi tanpa menandai bahwa fokus diatur dari luar (dipakai saat tidak ada pemain). */
  trackFocus(pos: Vec3): void {
    this.applyFocus(pos);
  }

  private applyFocus(pos: Vec3): void {
    if (needsRebase(pos)) {
      const r = rebaseOrigin(this.originValue, pos);
      this.originValue = r.origin;
      this.focusValue = { x: 0, y: pos.y, z: 0 };
      for (const cb of [...this.rebaseListeners]) cb({ shift: r.shift, origin: r.origin });
    } else {
      this.focusValue = { x: pos.x, y: pos.y, z: pos.z };
    }
  }

  /** CC-4: berlangganan pemindahan origin. Mengembalikan fungsi berhenti. */
  onRebase(cb: (e: RebaseEvent) => void): () => void {
    this.rebaseListeners.add(cb);
    return () => {
      this.rebaseListeners.delete(cb);
    };
  }

  // ---------- isi data ----------

  addChunk(chunk: ChunkV1): void {
    // Tinggi yang sama dengan mesh medan (tepi dijahit), supaya fisika kendaraan tidak menyimpang dari tampilan.
    const heights = stitchEdgeHeights(decodeHeights(chunk.terrain), chunk.terrain.res);
    this.entries.set(chunkKey(chunk.id), {
      id: { z: chunk.id.z, x: chunk.id.x, y: chunk.id.y },
      chunk,
      res: chunk.terrain.res,
      heights,
      heightAt: makeHeightFn(heights, chunk.terrain.res, CHUNK_SIZE_M),
      buildingBounds: chunk.buildings.map((b) => ringBounds(b.ring)),
      paths: null,
      roadBounds: [],
      raster: null,
    });
  }

  removeChunk(id: ChunkId): void {
    this.entries.delete(chunkKey(id));
  }

  loadedIds(): ChunkId[] {
    return [...this.entries.values()].map((e) => ({ ...e.id }));
  }

  isChunkLoaded(id: ChunkId): boolean {
    return this.entries.has(chunkKey(id));
  }

  // ---------- koordinat ----------

  /** Posisi dunia sudut barat daya chunk (y = 0). */
  chunkSouthWest(id: ChunkId): Vec3 {
    return mercatorToWorld(this.originValue, chunkOrigin(id), 0);
  }

  chunkIdAt(x: number, z: number): ChunkId {
    return chunkIdFromMercator(worldToMercator(this.originValue, { x, y: 0, z }));
  }

  private locate(x: number, z: number): { e: Entry; lx: number; ly: number } | null {
    const m = worldToMercator(this.originValue, { x, y: 0, z });
    const id = chunkIdFromMercator(m);
    const e = this.entries.get(chunkKey(id));
    if (!e) return null;
    const o = chunkOrigin(id);
    return { e, lx: m.x - o.x, ly: m.y - o.y };
  }

  private toWorld(e: Entry, lx: number, ly: number, h: number): Vec3 {
    const sw = this.chunkSouthWest(e.id);
    return { x: sw.x + lx, y: h, z: sw.z - ly };
  }

  // ---------- IWorldService ----------

  sampleGround(x: number, z: number): GroundSample | null {
    const hit = this.locate(x, z);
    if (!hit) return null;
    const { e, lx, ly } = hit;
    const road = this.roadAt(e, lx, ly);
    if (road) return { height: road.bridge ? road.h : e.heightAt(lx, ly), surface: 'asphalt' };
    return { height: e.heightAt(lx, ly), surface: this.landSurface(e, lx, ly) };
  }

  getChunkCollisionData(id: ChunkId): ChunkCollisionData | null {
    const e = this.entries.get(chunkKey(id));
    if (!e) return null;
    return {
      id: { ...e.id },
      res: e.res,
      heights: e.heights,
      originWorld: this.chunkSouthWest(e.id),
      sizeM: CHUNK_SIZE_M,
    };
  }

  getRoadSegments(id: ChunkId): RoadSegment[] {
    const e = this.entries.get(chunkKey(id));
    if (!e) return [];
    const paths = this.pathsOf(e);
    return e.chunk.roads.map((r, i) => ({
      id: r.id,
      cls: r.cls,
      lanes: roadDims(r).lanes,
      toll: r.toll,
      bridge: r.bridge,
      tunnel: r.tunnel,
      pts: (paths[i] ?? []).map((p) => this.toWorld(e, p.x, p.y, p.h)),
    }));
  }

  buildingAt(x: number, z: number): BuildingInfo | null {
    const hit = this.locate(x, z);
    if (!hit) return null;
    const { e, lx, ly } = hit;
    for (let i = 0; i < e.chunk.buildings.length; i++) {
      const b = e.chunk.buildings[i];
      const bb = e.buildingBounds[i];
      if (!b || !bb) continue;
      if (lx < bb.minX || lx > bb.maxX || ly < bb.minY || ly > bb.maxY) continue;
      if (!pointInRing(lx, ly, b.ring)) continue;
      return { id: b.id, addr: b.addr, use: b.use, height: b.h, areaM2: polygonArea(b.ring) };
    }
    return null;
  }

  poisNear(x: number, z: number, radius: number): PoiInfo[] {
    const found: { poi: PoiInfo; d: number }[] = [];
    for (const e of this.entries.values()) {
      const sw = this.chunkSouthWest(e.id);
      // kotak chunk di dunia: x dari sw.x ke sw.x + size, z dari sw.z - size ke sw.z
      const dx = Math.max(sw.x - x, 0, x - (sw.x + CHUNK_SIZE_M));
      const dz = Math.max(sw.z - CHUNK_SIZE_M - z, 0, z - sw.z);
      if (Math.hypot(dx, dz) > radius) continue;
      for (const p of e.chunk.pois) {
        const pos = this.toWorld(e, p.x, p.y, e.heightAt(p.x, p.y));
        const d = Math.hypot(pos.x - x, pos.z - z);
        if (d <= radius) found.push({ poi: { id: p.id, kind: p.kind, name: p.name, pos }, d });
      }
    }
    return found.sort((a, b) => a.d - b.d).map((f) => f.poi);
  }

  /** CC-2 (usulan A4): footprint bangunan per chunk untuk collider kendaraan. */
  getChunkBuildingFootprints(id: ChunkId): BuildingFootprint[] {
    const e = this.entries.get(chunkKey(id));
    if (!e) return [];
    return e.chunk.buildings.map((b) => {
      const ring = b.ring.map((p) => this.toWorld(e, p[0], p[1], e.heightAt(p[0], p[1])));
      const first = ring[0];
      if (first) ring.push({ ...first });
      return { id: b.id, ring, height: b.h };
    });
  }

  // ---------- bantu ----------

  private pathsOf(e: Entry): PathPoint[][] {
    if (e.paths) return e.paths;
    const paths = e.chunk.roads.map((r) => samplePath(r, e.heightAt));
    e.roadBounds = paths.map((path, i) => {
      const road = e.chunk.roads[i];
      const pad = road ? roadDims(road).width / 2 + 1 : 1;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of path) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
    });
    e.paths = paths;
    return paths;
  }

  /** Jalan terdekat yang melingkupi titik; terowongan diabaikan (medan tidak dilubangi). */
  private roadAt(e: Entry, lx: number, ly: number): { h: number; bridge: boolean } | null {
    const paths = this.pathsOf(e);
    let best: { h: number; bridge: boolean } | null = null;
    for (let i = 0; i < paths.length; i++) {
      const road = e.chunk.roads[i];
      const path = paths[i];
      const bb = e.roadBounds[i];
      if (!road || !path || !bb || road.tunnel) continue;
      if (lx < bb.minX || lx > bb.maxX || ly < bb.minY || ly > bb.maxY) continue;
      const half = roadDims(road).width / 2;
      for (let k = 0; k + 1 < path.length; k++) {
        const a = path[k] as PathPoint;
        const b = path[k + 1] as PathPoint;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 > 0 ? clamp01(((lx - a.x) * dx + (ly - a.y) * dy) / len2) : 0;
        const ex = lx - (a.x + dx * t);
        const ey = ly - (a.y + dy * t);
        if (ex * ex + ey * ey <= half * half) {
          const h = a.h + (b.h - a.h) * t;
          if (!best || h > best.h) best = { h, bridge: road.bridge };
        }
      }
    }
    return best;
  }

  private landSurface(e: Entry, lx: number, ly: number): SurfaceType {
    e.raster ??= rasterizeLandcover(e.chunk, CHUNK_SIZE_M);
    const step = CHUNK_SIZE_M / (RASTER_RES - 1);
    const c = Math.min(RASTER_RES - 1, Math.max(0, Math.round(lx / step)));
    const r = Math.min(RASTER_RES - 1, Math.max(0, Math.round(ly / step)));
    const code = e.raster[r * RASTER_RES + c] ?? NO_LANDCOVER;
    if (code === NO_LANDCOVER) return 'grass';
    const cls = LANDCOVER_CLASSES[code];
    return cls ? LAND_SURFACE[cls] : 'grass';
  }
}
