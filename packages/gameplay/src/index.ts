import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const GAMEPLAY_MODULE_KIND: ModuleKind = 'mock';

/** Stub gameplay: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A6. */
export function createGameplayModule(): GameModule {
  return {
    id: 'gameplay',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
