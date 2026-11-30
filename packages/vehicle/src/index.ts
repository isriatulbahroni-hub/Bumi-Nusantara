import type { GameContext, GameModule, ModuleKind } from '@bumi/core';

/** Status modul untuk layar muat. Ganti ke 'real' saat implementasi asli menggantikan stub. */
export const VEHICLE_MODULE_KIND: ModuleKind = 'mock';

/** Stub kendaraan: belum melakukan apa pun dan memakai layanan mock dari `@bumi/core`. Pemilik: A4. */
export function createVehicleModule(): GameModule {
  return {
    id: 'vehicle',
    async init(_ctx: GameContext): Promise<void> {},
    update(_dt: number): void {},
    dispose(): void {},
  };
}
