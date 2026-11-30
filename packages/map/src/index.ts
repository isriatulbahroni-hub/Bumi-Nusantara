import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const MAP_MODULE_KIND: ModuleKind = 'mock';

/** Stub peta: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A7. */
export function createMapModule(): GameModule {
  return {
    id: 'map',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
