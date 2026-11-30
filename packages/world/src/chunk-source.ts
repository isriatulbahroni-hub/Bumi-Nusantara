import { fixtureChunks, validateChunk, type ChunkId, type ChunkV1 } from '@bumi/core';
import { mixHash } from './hash';

/** Sumber chunk: mengembalikan null bila chunk memang tidak ada (mis. 404). */
export interface ChunkSource {
  load(id: ChunkId, signal?: AbortSignal): Promise<ChunkV1 | null>;
}

/** Hanya tiga chunk fixture bawaan core, pada ChunkId aslinya. */
export class FixtureChunkSource implements ChunkSource {
  load(id: ChunkId): Promise<ChunkV1 | null> {
    const hit = fixtureChunks.find((c) => c.id.x === id.x && c.id.y === id.y);
    return Promise.resolve(hit ?? null);
  }
}

/**
 * Fixture dipakai berulang untuk SEMUA ChunkId (untuk pengembangan dan harness). Chunk bawaan dikembalikan
 * pada id aslinya; id lain memakai salah satu fixture menurut hash. Tepi antar chunk tidak menyambung.
 */
export class TiledFixtureChunkSource implements ChunkSource {
  load(id: ChunkId): Promise<ChunkV1 | null> {
    const exact = fixtureChunks.find((c) => c.id.x === id.x && c.id.y === id.y);
    if (exact) return Promise.resolve(exact);
    const pick = fixtureChunks[mixHash(id.x, id.y) % fixtureChunks.length];
    if (!pick) return Promise.resolve(null);
    return Promise.resolve({ ...pick, id: { z: 15, x: id.x, y: id.y } });
  }
}

async function gunzip(buf: ArrayBuffer): Promise<string> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** Mengambil `{base}/{z}/{x}/{y}.json.gz` dari URL statis/CDN dan memvalidasinya. */
export class HttpChunkSource implements ChunkSource {
  private readonly base: string;
  private readonly fetchFn: typeof fetch;

  constructor(baseUrl: string, fetchFn?: typeof fetch) {
    this.base = baseUrl.replace(/\/+$/, '');
    this.fetchFn = fetchFn ?? ((input, init) => fetch(input, init));
  }

  async load(id: ChunkId, signal?: AbortSignal): Promise<ChunkV1 | null> {
    const url = `${this.base}/${id.z}/${id.x}/${id.y}.json.gz`;
    const res = await this.fetchFn(url, signal ? { signal } : undefined);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Chunk ${id.z}/${id.x}/${id.y}: HTTP ${res.status}`);
    const raw = await res.arrayBuffer();
    const bytes = new Uint8Array(raw);
    // Bila server sudah mengirim Content-Encoding: gzip, peramban menguraikannya sendiri.
    const text =
      bytes[0] === 0x1f && bytes[1] === 0x8b ? await gunzip(raw) : new TextDecoder().decode(bytes);
    const parsed = validateChunk(JSON.parse(text));
    if (!parsed.ok) {
      throw new Error(`Chunk ${id.z}/${id.x}/${id.y} tidak valid: ${parsed.errors[0] ?? '?'}`);
    }
    return parsed.chunk;
  }
}

/** Coba sumber utama dulu; bila null atau gagal, pakai sumber cadangan. */
export class FallbackChunkSource implements ChunkSource {
  constructor(
    private readonly primary: ChunkSource,
    private readonly fallback: ChunkSource,
  ) {}

  async load(id: ChunkId, signal?: AbortSignal): Promise<ChunkV1 | null> {
    try {
      const first = await this.primary.load(id, signal);
      if (first) return first;
    } catch (err) {
      if (signal?.aborted) throw err;
    }
    return this.fallback.load(id, signal);
  }
}
