import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const API_MODULE_KIND: ModuleKind = 'mock';

/** Stub klien API: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A5. */
export function createApiModule(): GameModule {
  return {
    id: 'api',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
