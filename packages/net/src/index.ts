import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const NET_MODULE_KIND: ModuleKind = 'mock';

/** Stub multiplayer: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A8. */
export function createNetModule(): GameModule {
  return {
    id: 'net',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
