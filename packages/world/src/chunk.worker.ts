/// <reference lib="webworker" />
import type { ChunkV1 } from '@bumi/core';
import { buildChunkGeometry, transferables } from './chunk-build';
import type { BuildOptions, ChunkGeometry } from './types';

export interface BuildRequest {
  id: number;
  chunk: ChunkV1;
  opts: BuildOptions;
}
export type BuildResponse =
  { id: number; ok: true; geometry: ChunkGeometry } | { id: number; ok: false; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (e: MessageEvent<BuildRequest>): void => {
  const { id, chunk, opts } = e.data;
  try {
    const geometry = buildChunkGeometry(chunk, opts);
    const msg: BuildResponse = { id, ok: true, geometry };
    scope.postMessage(msg, transferables(geometry));
  } catch (err) {
    const msg: BuildResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    scope.postMessage(msg);
  }
};
