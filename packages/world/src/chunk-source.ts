import { chunkKey, fixtureChunks, validateChunk, type ChunkId, type ChunkV1 } from '@bumi/core';

export interface ChunkSource {
  /** null bila chunk tidak ada (mis. di luar area data); melempar bila gagal jaringan/format. */
  load(id: ChunkId, signal?: AbortSignal): Promise<ChunkV1 | null>;
}

async function gunzip(buf: ArrayBuffer): Promise<string> {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** Muat `{base}/{z}/{x}/{y}.json.gz`. Server boleh mengirim sudah didekompresi (Content-Encoding) atau gzip mentah. */
export class HttpChunkSource implements ChunkSource {
  constructor(private readonly baseUrl: string) {}

  async load(id: ChunkId, signal?: AbortSignal): Promise<ChunkV1 | null> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/${chunkKey(id)}.json.gz`;
    const res = await fetch(url, { signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Chunk ${chunkKey(id)}: HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
    const text = isGzip ? await gunzip(buf) : new TextDecoder().decode(buf);
    const parsed = validateChunk(JSON.parse(text));
    if (!parsed.ok)
      throw new Error(`Chunk ${chunkKey(id)} tidak valid: ${parsed.errors.slice(0, 3).join('; ')}`);
    return parsed.chunk;
  }
}

/** Chunk contoh dari `@bumi/core/fixtures`. Persis id fixture dikembalikan apa adanya. */
export class FixtureChunkSource implements ChunkSource {
  protected readonly byKey = new Map<string, ChunkV1>();
  constructor(chunks: readonly ChunkV1[] = fixtureChunks) {
    for (const c of chunks) this.byKey.set(chunkKey(c.id), c);
  }
  load(id: ChunkId): Promise<ChunkV1 | null> {
    return Promise.resolve(this.byKey.get(chunkKey(id)) ?? null);
  }
}

/**
 * Untuk harness: setiap id yang diminta dijawab dengan salah satu fixture (dipilih dari id)
 * dengan `id` diganti, sehingga streaming, LOD, dan pembongkaran bisa diuji di area luas.
 * Tepi medan antar-fixture tidak selaras, jadi hanya untuk uji, bukan untuk tampilan akhir.
 */
export class TiledFixtureChunkSource extends FixtureChunkSource {
  override load(id: ChunkId): Promise<ChunkV1 | null> {
    const list = [...this.byKey.values()];
    const pick = list[Math.abs(id.x * 7 + id.y * 13) % list.length];
    return Promise.resolve(pick ? { ...pick, id: { ...id } } : null);
  }
}

/** Coba sumber utama; bila null atau gagal, jatuh ke sumber cadangan (dipakai saat pengembangan). */
export class FallbackChunkSource implements ChunkSource {
  constructor(
    private readonly primary: ChunkSource,
    private readonly fallback: ChunkSource,
  ) {}
  async load(id: ChunkId, signal?: AbortSignal): Promise<ChunkV1 | null> {
    try {
      const c = await this.primary.load(id, signal);
      if (c) return c;
    } catch {
      /* jatuh ke cadangan */
    }
    return this.fallback.load(id, signal);
  }
}
