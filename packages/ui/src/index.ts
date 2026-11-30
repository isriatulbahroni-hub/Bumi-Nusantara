import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const UI_MODULE_KIND: ModuleKind = 'mock';

/** Stub UI: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A7. */
export function createUiModule(): GameModule {
  return {
    id: 'ui',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
