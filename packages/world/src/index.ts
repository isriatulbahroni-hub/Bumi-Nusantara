import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const WORLD_MODULE_KIND: ModuleKind = 'mock';

/** Stub render dunia: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A3. */
export function createWorldModule(): GameModule {
  return {
    id: 'world',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
