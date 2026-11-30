import type { ChunkV1 } from '@bumi/core';
import { buildChunk, type BuiltChunk } from './build-chunk';
import type { BuildRequest, BuildResponse } from './worker/build.worker';

/** Pembangun geometri chunk. Implementasi asli berjalan di Web Worker. */
export interface ChunkBuilder {
  build(chunk: ChunkV1): Promise<BuiltChunk>;
  dispose(): void;
}

/** Membangun di thread pemanggil (Node/uji, atau peramban tanpa Worker). */
export class InlineBuilder implements ChunkBuilder {
  build(chunk: ChunkV1): Promise<BuiltChunk> {
    return new Promise((resolve, reject) => {
      try {
        resolve(buildChunk(chunk, () => performance.now()));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  dispose(): void {
    // tidak ada sumber daya yang perlu dilepas
  }
}

interface Job {
  ticket: number;
  chunk: ChunkV1;
  resolve: (b: BuiltChunk) => void;
  reject: (e: Error) => void;
}

interface Slot {
  worker: Worker;
  job: Job | null;
}

class WorkerBuilder implements ChunkBuilder {
  private readonly slots: Slot[] = [];
  private readonly queue: Job[] = [];
  private ticket = 0;

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const worker = new Worker(new URL('./worker/build.worker.ts', import.meta.url), {
        type: 'module',
      });
      const slot: Slot = { worker, job: null };
      worker.onmessage = (ev: MessageEvent<BuildResponse>): void => this.finish(slot, ev.data);
      worker.onerror = (ev: ErrorEvent): void => this.crash(slot, ev.message);
      this.slots.push(slot);
    }
  }

  build(chunk: ChunkV1): Promise<BuiltChunk> {
    return new Promise((resolve, reject) => {
      this.queue.push({ ticket: this.ticket++, chunk, resolve, reject });
      this.pump();
    });
  }

  dispose(): void {
    for (const s of this.slots) {
      s.worker.terminate();
      s.job?.reject(new Error('Builder dihentikan'));
      s.job = null;
    }
    for (const j of this.queue) j.reject(new Error('Builder dihentikan'));
    this.queue.length = 0;
    this.slots.length = 0;
  }

  private pump(): void {
    for (const slot of this.slots) {
      if (slot.job) continue;
      const job = this.queue.shift();
      if (!job) return;
      slot.job = job;
      const req: BuildRequest = { ticket: job.ticket, chunk: job.chunk };
      slot.worker.postMessage(req);
    }
  }

  private finish(slot: Slot, msg: BuildResponse): void {
    const job = slot.job;
    if (!job || job.ticket !== msg.ticket) return;
    slot.job = null;
    if (msg.ok) job.resolve(msg.built);
    else job.reject(new Error(msg.error));
    this.pump();
  }

  private crash(slot: Slot, message: string): void {
    const job = slot.job;
    slot.job = null;
    job?.reject(new Error(`Worker gagal: ${message}`));
    this.pump();
  }
}

/** Pool Web Worker bila tersedia; bila tidak (atau gagal dibuat), pembangun inline. */
export function createBuilder(workers = 2): ChunkBuilder {
  if (typeof Worker === 'undefined') return new InlineBuilder();
  try {
    return new WorkerBuilder(Math.max(1, workers));
  } catch {
    return new InlineBuilder();
  }
}
