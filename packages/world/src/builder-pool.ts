import type { ChunkV1 } from '@bumi/core';
import { buildChunk, type BuiltChunk } from './build-chunk';
import type { BuildRequest, BuildResponse } from './worker/build.worker';

export interface ChunkBuilder {
  build(chunk: ChunkV1): Promise<BuiltChunk>;
  dispose(): void;
}

/** Membangun di thread yang sama (uji unit, Node, atau browser tanpa Worker). */
export class InlineBuilder implements ChunkBuilder {
  build(chunk: ChunkV1): Promise<BuiltChunk> {
    return new Promise((resolve, reject) => {
      try {
        resolve(buildChunk(chunk));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }
  dispose(): void {}
}

interface Pending {
  resolve: (b: BuiltChunk) => void;
  reject: (e: Error) => void;
  worker: Worker;
}

/** Kolam Web Worker: geometri dibangun di luar thread utama; hasil dikirim lewat transfer. */
export class WorkerPoolBuilder implements ChunkBuilder {
  private readonly workers: Worker[] = [];
  private readonly load = new Map<Worker, number>();
  private readonly pending = new Map<number, Pending>();
  private ticket = 0;

  constructor(size: number) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./worker/build.worker.ts', import.meta.url), {
        type: 'module',
      });
      w.onmessage = (ev: MessageEvent<BuildResponse>): void => {
        const msg = ev.data;
        const p = this.pending.get(msg.ticket);
        if (!p) return;
        this.pending.delete(msg.ticket);
        this.load.set(p.worker, (this.load.get(p.worker) ?? 1) - 1);
        if (msg.ok) p.resolve(msg.built);
        else p.reject(new Error(msg.error));
      };
      this.workers.push(w);
      this.load.set(w, 0);
    }
  }

  build(chunk: ChunkV1): Promise<BuiltChunk> {
    let best = this.workers[0] as Worker;
    for (const w of this.workers)
      if ((this.load.get(w) ?? 0) < (this.load.get(best) ?? 0)) best = w;
    const ticket = ++this.ticket;
    this.load.set(best, (this.load.get(best) ?? 0) + 1);
    return new Promise((resolve, reject) => {
      this.pending.set(ticket, { resolve, reject, worker: best });
      const req: BuildRequest = { ticket, chunk };
      best.postMessage(req);
    });
  }

  dispose(): void {
    for (const w of this.workers) w.terminate();
    for (const p of this.pending.values()) p.reject(new Error('Builder dihentikan'));
    this.pending.clear();
    this.workers.length = 0;
  }
}

export function createBuilder(): ChunkBuilder {
  if (typeof Worker === 'undefined') return new InlineBuilder();
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
  return new WorkerPoolBuilder(Math.max(1, Math.min(3, cores - 1)));
}
