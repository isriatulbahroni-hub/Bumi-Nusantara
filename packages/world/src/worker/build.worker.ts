/// <reference lib="webworker" />
import type { ChunkV1 } from '@bumi/core';
import { buildChunk, builtTransferables } from '../build-chunk';

export interface BuildRequest {
  ticket: number;
  chunk: ChunkV1;
}
export type BuildResponse =
  | { ticket: number; ok: true; built: ReturnType<typeof buildChunk> }
  | { ticket: number; ok: false; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (ev: MessageEvent<BuildRequest>): void => {
  const { ticket, chunk } = ev.data;
  try {
    const built = buildChunk(chunk, () => performance.now());
    const msg: BuildResponse = { ticket, ok: true, built };
    scope.postMessage(msg, builtTransferables(built));
  } catch (err) {
    const msg: BuildResponse = {
      ticket,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    scope.postMessage(msg);
  }
};
