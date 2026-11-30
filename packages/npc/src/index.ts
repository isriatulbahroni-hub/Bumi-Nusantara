import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const NPC_MODULE_KIND: ModuleKind = 'mock';

/** Stub NPC: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A8. */
export function createNpcModule(): GameModule {
  return {
    id: 'npc',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
